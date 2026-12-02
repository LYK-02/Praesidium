use std::fs;
use std::path::PathBuf;
use std::sync::{Arc, Condvar, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use notify::event::{CreateKind, DataChange, Flag, ModifyKind, RemoveKind};
use notify::{Event, EventKind};
use praesidium_lib::watcher::classifier::{requires_workspace_rescan, DebounceBatcher};
use praesidium_lib::watcher::models::{
    WatchChangeKind, WatcherHealth, WatcherStatusEvent, WorkspaceChangedEvent,
};
use praesidium_lib::watcher::service::{
    flush_debounced_batch, StatusDeduplicator, WatchEventSink, WatcherState,
};
use praesidium_lib::workspace::models::{workspace_id_for_path, ActiveWorkspace};
use praesidium_lib::workspace::path_safety::validate_workspace_root;

#[derive(Default)]
struct RecordingSink {
    events: Mutex<Vec<WorkspaceChangedEvent>>,
    statuses: Mutex<Vec<WatcherStatusEvent>>,
    notify: Condvar,
}

impl RecordingSink {
    fn wait_for_change_matching<F>(&self, timeout: Duration, predicate: F) -> WorkspaceChangedEvent
    where
        F: Fn(&WorkspaceChangedEvent) -> bool,
    {
        let mut guard = self.events.lock().expect("lock events");
        let start = std::time::Instant::now();
        loop {
            if let Some(found) = guard.iter().rev().find(|e| predicate(e)).cloned() {
                return found;
            }
            let remaining = timeout.saturating_sub(start.elapsed());
            assert!(
                !remaining.is_zero(),
                "timed out waiting for expected workspace_changed event; seen: {:#?}",
                *guard
            );
            let (next_guard, wait_res) = self
                .notify
                .wait_timeout(guard, remaining)
                .expect("condvar wait");
            guard = next_guard;
            if wait_res.timed_out() {
                if let Some(found) = guard.iter().rev().find(|e| predicate(e)).cloned() {
                    return found;
                }
            }
        }
    }
}

impl WatchEventSink for RecordingSink {
    fn on_workspace_changed(&self, event: WorkspaceChangedEvent) {
        if let Ok(mut guard) = self.events.lock() {
            guard.push(event);
            self.notify.notify_all();
        }
    }

    fn on_watcher_status(&self, status: WatcherStatusEvent) {
        if let Ok(mut guard) = self.statuses.lock() {
            guard.push(status);
            self.notify.notify_all();
        }
    }
}

fn make_temp_workspace(label: &str) -> PathBuf {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .expect("clock after epoch")
        .as_nanos();
    let dir = std::env::temp_dir().join(format!("praesidium-watch-{label}-{nanos}"));
    fs::create_dir_all(dir.join("Semester-1/Cpp")).expect("create nested dirs");
    fs::write(dir.join("Semester-1/Cpp/Intro.md"), "# Intro\n").expect("seed note");
    dir
}

#[test]
fn real_notify_watcher_tracks_create_modify_rename_delete_with_debounce() {
    let raw_root = make_temp_workspace("lifecycle");
    let root = validate_workspace_root(&raw_root).expect("valid root");
    let ws_id = workspace_id_for_path(&root);
    let active = ActiveWorkspace {
        id: ws_id.clone(),
        name: "Lifecycle".to_string(),
        canonical_root: root.clone(),
    };

    let recorder = Arc::new(RecordingSink::default());
    let sink: Arc<dyn WatchEventSink> = recorder.clone();
    let state = WatcherState::with_debounce(Duration::from_millis(80));

    let status = state.start_watching(active, Arc::clone(&sink), false);
    assert_eq!(status.health, WatcherHealth::Active);

    // Give Linux inotify watches a tiny window to register recursively.
    std::thread::sleep(Duration::from_millis(80));

    // 1. External create -> emits Created + refreshed scan containing the new node.
    let heap_path = root.join("Semester-1/Cpp/Heap.md");
    fs::write(&heap_path, "# Heap\nV1\n").expect("create Heap.md");
    let created_evt = recorder.wait_for_change_matching(Duration::from_secs(4), |evt| {
        evt.scan.as_ref().is_some_and(|scan| {
            scan.nodes
                .iter()
                .any(|n| n.relative_path == "Semester-1/Cpp/Heap.md")
        })
    });
    assert!(!created_evt.workspace_missing);

    // 2. Rapid burst modify -> debounces cleanly without losing update.
    fs::write(&heap_path, "# Heap\nV2\n").expect("modify 1");
    fs::write(&heap_path, "# Heap\nV3\n").expect("modify 2");
    fs::write(&heap_path, "# Heap\nV4\n").expect("modify 3");
    recorder.wait_for_change_matching(Duration::from_secs(4), |evt| {
        evt.changes
            .iter()
            .any(|c| c.relative_path == "Semester-1/Cpp/Heap.md")
    });

    // 3. Rename Heap.md -> Stack.md refreshes workspace graph accurately.
    let stack_path = root.join("Semester-1/Cpp/Stack.md");
    fs::rename(&heap_path, &stack_path).expect("rename file");
    let renamed_evt = recorder.wait_for_change_matching(Duration::from_secs(4), |evt| {
        evt.scan.as_ref().is_some_and(|scan| {
            scan.nodes
                .iter()
                .any(|n| n.relative_path == "Semester-1/Cpp/Stack.md")
                && !scan
                    .nodes
                    .iter()
                    .any(|n| n.relative_path == "Semester-1/Cpp/Heap.md")
        })
    });
    assert!(renamed_evt.scan.is_some());

    // 4. Delete Stack.md -> emits Deleted + scan no longer lists Stack.md.
    fs::remove_file(&stack_path).expect("delete Stack.md");
    recorder.wait_for_change_matching(Duration::from_secs(4), |evt| {
        evt.changes.iter().any(|c| {
            c.relative_path == "Semester-1/Cpp/Stack.md" && c.kind == WatchChangeKind::Deleted
        }) && evt.scan.as_ref().is_some_and(|scan| {
            !scan
                .nodes
                .iter()
                .any(|n| n.relative_path == "Semester-1/Cpp/Stack.md")
        })
    });

    state.stop_watching(Some(&sink));
    assert_eq!(state.current_status().health, WatcherHealth::Stopped);
    let _ = fs::remove_dir_all(raw_root);
}

#[test]
fn watcher_ignores_hidden_temp_and_outside_symlink_changes() {
    let raw_root = make_temp_workspace("ignore-symlinks");
    let outside_raw = make_temp_workspace("outside-target");
    let root = validate_workspace_root(&raw_root).expect("valid root");
    let outside = validate_workspace_root(&outside_raw).expect("valid outside");

    #[cfg(unix)]
    std::os::unix::fs::symlink(&outside, root.join("Semester-1/OutsideLink"))
        .expect("create symlink");

    let active = ActiveWorkspace {
        id: workspace_id_for_path(&root),
        name: "IgnoreTest".to_string(),
        canonical_root: root.clone(),
    };

    let recorder = Arc::new(RecordingSink::default());
    let sink: Arc<dyn WatchEventSink> = recorder.clone();
    let state = WatcherState::with_debounce(Duration::from_millis(60));
    state.start_watching(active, Arc::clone(&sink), false);

    std::thread::sleep(Duration::from_millis(60));
    fs::write(root.join(".hidden.md"), "# hidden").expect("write hidden");
    fs::write(root.join("Semester-1/Cpp/.praesidium.tmp"), "tmp").expect("write tmp");
    fs::write(root.join("Semester-1/Cpp/note.md~"), "bak").expect("write tilde");
    fs::create_dir_all(root.join("node_modules/pkg")).expect("write ignored dir");
    fs::write(root.join("node_modules/pkg/Readme.md"), "# pkg").expect("write node_modules md");
    fs::write(outside.join("External.md"), "# secret").expect("write outside target");

    std::thread::sleep(Duration::from_millis(260));
    let events = recorder.events.lock().expect("lock events").clone();
    assert!(
        events.is_empty(),
        "ignored dotfiles, temps, node_modules, and symlinks must not trigger events; got: {events:#?}"
    );

    state.stop_watching(Some(&sink));
    let _ = fs::remove_dir_all(raw_root);
    let _ = fs::remove_dir_all(outside_raw);
}

#[test]
fn debounce_batcher_coalesces_duplicate_and_atomic_replace_sequences() {
    let raw_root = make_temp_workspace("batcher");
    let root = validate_workspace_root(&raw_root).expect("valid root");
    let note = root.join("Semester-1/Cpp/Intro.md");

    let mut batcher = DebounceBatcher::default();
    let mut modify_ev = Event::new(EventKind::Modify(ModifyKind::Data(DataChange::Content)));
    modify_ev.paths.push(note.clone());

    for _ in 0..5 {
        batcher.ingest_event(&root, &modify_ev);
    }

    let (changes, overflow, _) = batcher.drain_batch();
    assert!(!overflow);
    assert_eq!(changes.len(), 1);
    assert_eq!(changes[0].kind, WatchChangeKind::Modified);
    assert!(!requires_workspace_rescan(&changes, overflow));

    // Delete + Create inside same window normalizes to Modified replacement.
    let mut del_ev = Event::new(EventKind::Remove(RemoveKind::File));
    del_ev.paths.push(note.clone());
    let mut create_ev = Event::new(EventKind::Create(CreateKind::File));
    create_ev.paths.push(note.clone());
    batcher.ingest_event(&root, &del_ev);
    batcher.ingest_event(&root, &create_ev);

    let (replaced, _, _) = batcher.drain_batch();
    assert_eq!(replaced.len(), 1);
    assert_eq!(replaced[0].kind, WatchChangeKind::Modified);

    // Ephemeral Create + Delete cancels cleanly.
    let ephemeral = root.join("Semester-1/Cpp/Ephemeral.md");
    fs::write(&ephemeral, "# tmp").expect("seed ephemeral");
    let mut ep_create = Event::new(EventKind::Create(CreateKind::File));
    ep_create.paths.push(ephemeral.clone());
    batcher.ingest_event(&root, &ep_create);
    fs::remove_file(&ephemeral).expect("delete ephemeral");
    let mut ep_del = Event::new(EventKind::Remove(RemoveKind::File));
    ep_del.paths.push(ephemeral);
    batcher.ingest_event(&root, &ep_del);
    assert!(batcher.is_empty());

    let _ = fs::remove_dir_all(raw_root);
}

#[test]
fn overflow_triggers_full_rescan_recovery_and_deduplicates_identical_status() {
    let raw_root = make_temp_workspace("overflow");
    let root = validate_workspace_root(&raw_root).expect("valid root");
    let ws_id = workspace_id_for_path(&root);

    // Seed a note undetected by individual change entries to verify full overflow rescan picks it up.
    fs::write(
        root.join("Semester-1/Cpp/OverflowRecovered.md"),
        "# Recovered\n",
    )
    .expect("seed recovered note");

    let mut overflow_evt = Event::new(EventKind::Any).set_flag(Flag::Rescan);
    overflow_evt.paths.push(root.clone());

    let mut batcher = DebounceBatcher::default();
    batcher.ingest_event(&root, &overflow_evt);

    let recorder = Arc::new(RecordingSink::default());
    let sink: Arc<dyn WatchEventSink> = recorder.clone();
    let dedup = StatusDeduplicator::with_initial_active(&ws_id);

    // Identical repeated warnings emit strictly once.
    dedup.emit_if_changed(
        &sink,
        Some(ws_id.clone()),
        WatcherHealth::Degraded,
        Some("WATCHER_ERROR".to_string()),
        Some("Transient error".to_string()),
    );
    dedup.emit_if_changed(
        &sink,
        Some(ws_id.clone()),
        WatcherHealth::Degraded,
        Some("WATCHER_ERROR".to_string()),
        Some("Transient error".to_string()),
    );

    flush_debounced_batch(&ws_id, "Overflow", &root, &mut batcher, &sink, &dedup);

    let events = recorder.events.lock().expect("events").clone();
    assert_eq!(events.len(), 1);
    assert!(events[0].overflow_rescan);
    let scan = events[0]
        .scan
        .as_ref()
        .expect("full scan included on overflow");
    assert!(scan
        .nodes
        .iter()
        .any(|n| n.relative_path == "Semester-1/Cpp/OverflowRecovered.md"));

    let statuses = recorder.statuses.lock().expect("statuses").clone();
    // Should be: 1 deduplicated WATCHER_ERROR, 1 WATCHER_OVERFLOW (Degraded), 1 Active recovery.
    assert_eq!(statuses.len(), 3);
    assert_eq!(statuses[0].code.as_deref(), Some("WATCHER_ERROR"));
    assert_eq!(statuses[1].health, WatcherHealth::Degraded);
    assert_eq!(statuses[1].code.as_deref(), Some("WATCHER_OVERFLOW"));
    assert_eq!(statuses[2].health, WatcherHealth::Active);

    // Deleted workspace root emits workspace_missing cleanly (`E-03`).
    let _ = fs::remove_dir_all(&raw_root);
    let mut del_root_evt = Event::new(EventKind::Remove(RemoveKind::Folder));
    del_root_evt.paths.push(root.clone());
    batcher.ingest_event(&root, &del_root_evt);
    flush_debounced_batch(&ws_id, "Overflow", &root, &mut batcher, &sink, &dedup);

    let after_missing = recorder.events.lock().expect("events").clone();
    assert_eq!(after_missing.len(), 2);
    assert!(after_missing[1].workspace_missing);
}
