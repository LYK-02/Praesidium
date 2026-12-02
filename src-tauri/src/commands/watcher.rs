use std::sync::Arc;

use tauri::{AppHandle, State};

use crate::watcher::models::WatcherStatusEvent;
use crate::watcher::service::{TauriWatchEventSink, WatchEventSink, WatcherState};
use crate::workspace::models::WorkspaceState;

/// Return current workspace watcher health status.
#[tauri::command]
pub fn get_watcher_status(watcher: State<'_, WatcherState>) -> WatcherStatusEvent {
    watcher.current_status()
}

/// Restart or reattach filesystem watching on the currently active workspace.
#[tauri::command]
pub fn restart_watcher(
    workspace_id: String,
    app: AppHandle,
    workspace_state: State<'_, WorkspaceState>,
    watcher: State<'_, WatcherState>,
) -> WatcherStatusEvent {
    let Ok(active_ws) = workspace_state.get_active(&workspace_id) else {
        return watcher.current_status();
    };
    let sink: Arc<dyn WatchEventSink> = Arc::new(TauriWatchEventSink::new(app));
    watcher.start_watching(active_ws, sink, true)
}
