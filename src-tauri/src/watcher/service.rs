use std::path::Path;
use std::sync::{mpsc, Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant, SystemTime};

use notify::{Config, Event, RecommendedWatcher, RecursiveMode, Watcher};
use tauri::{AppHandle, Emitter};

use crate::error::AppError;
use crate::watcher::classifier::{requires_workspace_rescan, DebounceBatcher};
use crate::watcher::models::{WatcherHealth, WatcherStatusEvent, WorkspaceChangedEvent};
use crate::workspace::models::{system_time_millis, ActiveWorkspace};
use crate::workspace::path_safety::validate_workspace_root;
use crate::workspace::scanner::scan_workspace_root;

pub const DEFAULT_DEBOUNCE_WINDOW: Duration = Duration::from_millis(220);
pub const MAX_BATCH_DELAY: Duration = Duration::from_millis(900);

fn now_millis() -> u64 {
    system_time_millis(SystemTime::now()).unwrap_or(0)
}

/// Sink receiving normalized debounced workspace deltas and deduplicated watcher status changes.
pub trait WatchEventSink: Send + Sync {
    fn on_workspace_changed(&self, event: WorkspaceChangedEvent);
    fn on_watcher_status(&self, status: WatcherStatusEvent);
}

/// Production Tauri sink emitting events to the desktop webview.
pub struct TauriWatchEventSink {
    app: AppHandle,
}

impl TauriWatchEventSink {
    pub fn new(app: AppHandle) -> Self {
        Self { app }
    }
}

impl WatchEventSink for TauriWatchEventSink {
    fn on_workspace_changed(&self, event: WorkspaceChangedEvent) {
        let _ = self.app.emit("workspace_changed", event);
    }

    fn on_watcher_status(&self, status: WatcherStatusEvent) {
        let _ = self.app.emit("watcher_status_changed", status);
    }
}

#[derive(Debug)]
enum WorkerMsg {
    Notify(notify::Result<Event>),
    Stop,
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct StatusSignature {
    workspace_id: Option<String>,
    health: WatcherHealth,
    code: Option<String>,
    message: Option<String>,
}

/// Thread-safe watcher status tracker avoiding duplicate consecutive warning emissions.
#[derive(Debug, Default)]
pub struct StatusDeduplicator {
    last_signature: Mutex<Option<StatusSignature>>,
}

impl StatusDeduplicator {
    pub fn with_initial_active(workspace_id: &str) -> Self {
        Self {
            last_signature: Mutex::new(Some(StatusSignature {
                workspace_id: Some(workspace_id.to_string()),
                health: WatcherHealth::Active,
                code: None,
                message: None,
            })),
        }
    }

    pub fn emit_if_changed(
        &self,
        sink: &Arc<dyn WatchEventSink>,
        workspace_id: Option<String>,
        health: WatcherHealth,
        code: Option<String>,
        message: Option<String>,
    ) {
        let sig = StatusSignature {
            workspace_id: workspace_id.clone(),
            health,
            code: code.clone(),
            message: message.clone(),
        };
        let changed = if let Ok(mut guard) = self.last_signature.lock() {
            let differs = guard.as_ref() != Some(&sig);
            if differs {
                *guard = Some(sig);
            }
            differs
        } else {
            true
        };
        if changed {
            sink.on_watcher_status(WatcherStatusEvent {
                workspace_id,
                health,
                code,
                message,
                updated_at: now_millis(),
            });
        }
    }
}

struct RunningWatcher {
    workspace_id: String,
    stop_tx: mpsc::Sender<WorkerMsg>,
    handle: Option<JoinHandle<()>>,
}

impl RunningWatcher {
    fn stop(mut self) {
        let _ = self.stop_tx.send(WorkerMsg::Stop);
        if let Some(join) = self.handle.take() {
            let _ = join.join();
        }
    }
}

/// Managed Tauri state owning the active filesystem watcher worker and status deduplication.
pub struct WatcherState {
    inner: Mutex<WatcherInner>,
}

struct WatcherInner {
    running: Option<RunningWatcher>,
    current_status: WatcherStatusEvent,
    last_signature: Option<StatusSignature>,
    debounce_window: Duration,
}

impl Default for WatcherState {
    fn default() -> Self {
        Self::with_debounce(DEFAULT_DEBOUNCE_WINDOW)
    }
}

impl WatcherState {
    pub fn with_debounce(debounce_window: Duration) -> Self {
        Self {
            inner: Mutex::new(WatcherInner {
                running: None,
                current_status: WatcherStatusEvent {
                    workspace_id: None,
                    health: WatcherHealth::Stopped,
                    code: None,
                    message: None,
                    updated_at: 0,
                },
                last_signature: None,
                debounce_window,
            }),
        }
    }

    pub fn current_status(&self) -> WatcherStatusEvent {
        self.inner
            .lock()
            .map(|g| g.current_status.clone())
            .unwrap_or(WatcherStatusEvent {
                workspace_id: None,
                health: WatcherHealth::Unavailable,
                code: Some("WATCHER_STATE_LOCKED".to_string()),
                message: Some("Watcher status temporarily unavailable.".to_string()),
                updated_at: now_millis(),
            })
    }

    pub fn stop_watching(&self, sink: Option<&Arc<dyn WatchEventSink>>) {
        let running = {
            let Ok(mut guard) = self.inner.lock() else {
                return;
            };
            guard.running.take()
        };
        if let Some(worker) = running {
            worker.stop();
        }
        self.record_and_emit_status(None, WatcherHealth::Stopped, None, None, sink);
    }

    /// Start watching `workspace` if not already active on that workspace, or restart if requested.
    /// Never fails callers fatally; watcher start errors degrade cleanly to `Unavailable`.
    pub fn start_watching(
        &self,
        workspace: ActiveWorkspace,
        sink: Arc<dyn WatchEventSink>,
        force_restart: bool,
    ) -> WatcherStatusEvent {
        let prev_worker = {
            let Ok(mut guard) = self.inner.lock() else {
                return self.current_status();
            };
            if !force_restart {
                if let Some(existing) = &guard.running {
                    if existing.workspace_id == workspace.id
                        && matches!(
                            guard.current_status.health,
                            WatcherHealth::Active | WatcherHealth::Degraded
                        )
                    {
                        return guard.current_status.clone();
                    }
                }
            }
            guard.running.take()
        };

        if let Some(worker) = prev_worker {
            worker.stop();
        }

        let debounce_window = self
            .inner
            .lock()
            .map(|g| g.debounce_window)
            .unwrap_or(DEFAULT_DEBOUNCE_WINDOW);

        let (msg_tx, msg_rx) = mpsc::channel::<WorkerMsg>();
        let notify_tx = msg_tx.clone();

        let watcher_result = RecommendedWatcher::new(
            move |res: notify::Result<Event>| {
                let _ = notify_tx.send(WorkerMsg::Notify(res));
            },
            Config::default(),
        );

        let mut watcher = match watcher_result {
            Ok(w) => w,
            Err(err) => {
                let msg = format!("Filesystem watcher could not initialize: {err}");
                return self.record_and_emit_status(
                    Some(workspace.id),
                    WatcherHealth::Unavailable,
                    Some("WATCHER_UNAVAILABLE".to_string()),
                    Some(msg),
                    Some(&sink),
                );
            }
        };

        if let Err(err) = watcher.watch(&workspace.canonical_root, RecursiveMode::Recursive) {
            let msg = format!(
                "Unable to watch workspace folder ({err}). Use Refresh to detect external changes."
            );
            return self.record_and_emit_status(
                Some(workspace.id),
                WatcherHealth::Unavailable,
                Some("WATCHER_UNAVAILABLE".to_string()),
                Some(msg),
                Some(&sink),
            );
        }

        let active_status = self.record_and_emit_status(
            Some(workspace.id.clone()),
            WatcherHealth::Active,
            None,
            None,
            Some(&sink),
        );

        let ws_id = workspace.id.clone();
        let ws_name = workspace.name.clone();
        let root = workspace.canonical_root.clone();
        let status_sink = Arc::clone(&sink);
        let msg_tx_clone = msg_tx.clone();

        // Maintain last deduplicated signature for worker thread emissions.
        let worker_status_state = Arc::new(StatusDeduplicator::with_initial_active(&ws_id));

        let handle = thread::Builder::new()
            .name(format!("praesidium-watch-{ws_id}"))
            .spawn(move || {
                let _kept_watcher = watcher;
                run_debounce_loop(
                    &ws_id,
                    &ws_name,
                    &root,
                    msg_rx,
                    debounce_window,
                    &status_sink,
                    &worker_status_state,
                );
            });

        match handle {
            Ok(join) => {
                if let Ok(mut guard) = self.inner.lock() {
                    guard.running = Some(RunningWatcher {
                        workspace_id: workspace.id,
                        stop_tx: msg_tx_clone,
                        handle: Some(join),
                    });
                }
                active_status
            }
            Err(err) => self.record_and_emit_status(
                Some(workspace.id),
                WatcherHealth::Unavailable,
                Some("WATCHER_UNAVAILABLE".to_string()),
                Some(format!("Failed to start watcher thread: {err}")),
                Some(&sink),
            ),
        }
    }

    fn record_and_emit_status(
        &self,
        workspace_id: Option<String>,
        health: WatcherHealth,
        code: Option<String>,
        message: Option<String>,
        sink: Option<&Arc<dyn WatchEventSink>>,
    ) -> WatcherStatusEvent {
        let sig = StatusSignature {
            workspace_id: workspace_id.clone(),
            health,
            code: code.clone(),
            message: message.clone(),
        };
        let status = WatcherStatusEvent {
            workspace_id,
            health,
            code,
            message,
            updated_at: now_millis(),
        };

        let should_emit = if let Ok(mut guard) = self.inner.lock() {
            guard.current_status = status.clone();
            let changed = guard.last_signature.as_ref() != Some(&sig);
            if changed {
                guard.last_signature = Some(sig);
            }
            changed
        } else {
            true
        };

        if should_emit {
            if let Some(s) = sink {
                s.on_watcher_status(status.clone());
            }
        }
        status
    }
}

impl Drop for WatcherState {
    fn drop(&mut self) {
        if let Ok(mut guard) = self.inner.lock() {
            if let Some(worker) = guard.running.take() {
                worker.stop();
            }
        }
    }
}

/// Process a batch of debounced events, performing full rescan on structural or overflow events.
pub fn flush_debounced_batch(
    workspace_id: &str,
    workspace_name: &str,
    canonical_root: &Path,
    batcher: &mut DebounceBatcher,
    sink: &Arc<dyn WatchEventSink>,
    dedup: &StatusDeduplicator,
) {
    if batcher.is_empty() {
        return;
    }

    let (changes, overflow_rescan, root_missing) = batcher.drain_batch();

    if root_missing || validate_workspace_root(canonical_root).is_err() {
        dedup.emit_if_changed(
            sink,
            Some(workspace_id.to_string()),
            WatcherHealth::Unavailable,
            Some("WORKSPACE_NOT_FOUND".to_string()),
            Some(
                "Workspace directory is no longer available on disk. Choose another folder."
                    .to_string(),
            ),
        );
        sink.on_workspace_changed(WorkspaceChangedEvent {
            workspace_id: workspace_id.to_string(),
            changes,
            overflow_rescan: false,
            workspace_missing: true,
            scan: None,
            timestamp: now_millis(),
        });
        return;
    }

    if changes.is_empty() && !overflow_rescan {
        return;
    }

    if overflow_rescan {
        dedup.emit_if_changed(
            sink,
            Some(workspace_id.to_string()),
            WatcherHealth::Degraded,
            Some("WATCHER_OVERFLOW".to_string()),
            Some("Filesystem event queue overflowed; running full workspace rescan.".to_string()),
        );
    }

    let should_rescan = requires_workspace_rescan(&changes, overflow_rescan)
        || changes.iter().any(|c| c.is_markdown);
    let scan = if should_rescan {
        match scan_workspace_root(canonical_root, workspace_id, workspace_name, &mut |_, _| {}) {
            Ok(res) => Some(res),
            Err(AppError { code, message, .. }) => {
                dedup.emit_if_changed(
                    sink,
                    Some(workspace_id.to_string()),
                    WatcherHealth::Unavailable,
                    Some(code),
                    Some(message),
                );
                sink.on_workspace_changed(WorkspaceChangedEvent {
                    workspace_id: workspace_id.to_string(),
                    changes,
                    overflow_rescan,
                    workspace_missing: true,
                    scan: None,
                    timestamp: now_millis(),
                });
                return;
            }
        }
    } else {
        None
    };

    sink.on_workspace_changed(WorkspaceChangedEvent {
        workspace_id: workspace_id.to_string(),
        changes,
        overflow_rescan,
        workspace_missing: false,
        scan,
        timestamp: now_millis(),
    });

    if overflow_rescan {
        dedup.emit_if_changed(
            sink,
            Some(workspace_id.to_string()),
            WatcherHealth::Active,
            None,
            None,
        );
    }
}

fn run_debounce_loop(
    workspace_id: &str,
    workspace_name: &str,
    canonical_root: &Path,
    rx: mpsc::Receiver<WorkerMsg>,
    debounce_window: Duration,
    sink: &Arc<dyn WatchEventSink>,
    dedup: &StatusDeduplicator,
) {
    let mut batcher = DebounceBatcher::default();
    let mut batch_started_at: Option<Instant> = None;

    loop {
        if batcher.is_empty() {
            batch_started_at = None;
            match rx.recv() {
                Ok(WorkerMsg::Stop) | Err(_) => break,
                Ok(WorkerMsg::Notify(res)) => {
                    ingest_notify_result(
                        workspace_id,
                        canonical_root,
                        res,
                        &mut batcher,
                        sink,
                        dedup,
                    );
                    if !batcher.is_empty() {
                        batch_started_at = Some(Instant::now());
                    }
                }
            }
            continue;
        }

        let elapsed_total = batch_started_at
            .map(|t| t.elapsed())
            .unwrap_or(Duration::ZERO);
        if elapsed_total >= MAX_BATCH_DELAY {
            flush_debounced_batch(
                workspace_id,
                workspace_name,
                canonical_root,
                &mut batcher,
                sink,
                dedup,
            );
            batch_started_at = None;
            continue;
        }

        let wait_time = debounce_window.min(MAX_BATCH_DELAY.saturating_sub(elapsed_total));
        match rx.recv_timeout(wait_time) {
            Ok(WorkerMsg::Stop) | Err(mpsc::RecvTimeoutError::Disconnected) => {
                flush_debounced_batch(
                    workspace_id,
                    workspace_name,
                    canonical_root,
                    &mut batcher,
                    sink,
                    dedup,
                );
                break;
            }
            Ok(WorkerMsg::Notify(res)) => {
                ingest_notify_result(workspace_id, canonical_root, res, &mut batcher, sink, dedup);
            }
            Err(mpsc::RecvTimeoutError::Timeout) => {
                flush_debounced_batch(
                    workspace_id,
                    workspace_name,
                    canonical_root,
                    &mut batcher,
                    sink,
                    dedup,
                );
                batch_started_at = None;
            }
        }
    }
}

fn ingest_notify_result(
    workspace_id: &str,
    canonical_root: &Path,
    res: notify::Result<Event>,
    batcher: &mut DebounceBatcher,
    sink: &Arc<dyn WatchEventSink>,
    dedup: &StatusDeduplicator,
) {
    match res {
        Ok(event) => {
            batcher.ingest_event(canonical_root, &event);
        }
        Err(err) => {
            let msg = format!("Filesystem watcher reported an error: {err}");
            dedup.emit_if_changed(
                sink,
                Some(workspace_id.to_string()),
                WatcherHealth::Degraded,
                Some("WATCHER_ERROR".to_string()),
                Some(msg),
            );
            // Trigger conservative rescan recovery on watch errors.
            batcher.overflow_rescan = true;
        }
    }
}
