use std::sync::Arc;

use tauri::{AppHandle, Emitter, State};
use tauri_plugin_dialog::DialogExt;

use crate::error::AppError;
use crate::watcher::service::{TauriWatchEventSink, WatchEventSink, WatcherState};
use crate::workspace::models::{
    workspace_id_for_path, ActiveWorkspace, ScanProgressEvent, WorkspaceDescriptor,
    WorkspaceScanResult, WorkspaceState,
};
use crate::workspace::path_safety::validate_workspace_root;
use crate::workspace::scanner::scan_workspace_root;

fn workspace_display_name(canonical_root: &std::path::Path) -> String {
    canonical_root
        .file_name()
        .and_then(|n| n.to_str())
        .filter(|s| !s.is_empty())
        .unwrap_or("Workspace")
        .to_string()
}

/// Open the native OS directory picker, validate/canonicalize the folder, and store it in `WorkspaceState`.
/// Returns `Ok(None)` without error if the user cancels the dialog.
#[tauri::command]
pub async fn select_workspace(
    app: AppHandle,
    state: State<'_, WorkspaceState>,
    watcher: State<'_, WatcherState>,
) -> Result<Option<WorkspaceDescriptor>, AppError> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog()
        .file()
        .set_title("Choose Praesidium workspace")
        .pick_folder(move |picked| {
            let _ = tx.send(picked);
        });

    let picked = rx.await.map_err(|_| {
        AppError::new(
            "WORKSPACE_PICKER_FAILED",
            "Folder picker closed unexpectedly.",
            None,
            true,
            Some("choose_workspace"),
        )
    })?;

    let Some(file_path) = picked else {
        return Ok(None);
    };

    let raw_path = file_path.into_path().map_err(|err| {
        AppError::new(
            "WORKSPACE_ACCESS_DENIED",
            format!("Selected folder path could not be resolved locally: {err}"),
            None,
            true,
            Some("choose_workspace"),
        )
    })?;

    let canonical_root = validate_workspace_root(&raw_path)?;
    let id = workspace_id_for_path(&canonical_root);
    let name = workspace_display_name(&canonical_root);
    let descriptor = WorkspaceDescriptor {
        id: id.clone(),
        name: name.clone(),
        root_path: canonical_root.to_string_lossy().to_string(),
    };

    {
        let mut active = state.active.lock().map_err(|_| {
            AppError::new(
                "WORKSPACE_STATE_LOCKED",
                "Unable to update active workspace state.",
                None,
                true,
                Some("retry"),
            )
        })?;
        *active = Some(ActiveWorkspace {
            id,
            name,
            canonical_root,
        });
    }

    let sink: Arc<dyn WatchEventSink> = Arc::new(TauriWatchEventSink::new(app));
    watcher.stop_watching(Some(&sink));

    Ok(Some(descriptor))
}

async fn run_scan_for_active(
    workspace_id: String,
    app: AppHandle,
    state: State<'_, WorkspaceState>,
    watcher: State<'_, WatcherState>,
    force_restart_watcher: bool,
) -> Result<WorkspaceScanResult, AppError> {
    let active_ws = state.get_active(&workspace_id)?;

    let app_for_scan = app.clone();
    let ws_id = active_ws.id.clone();
    let ws_name = active_ws.name.clone();
    let root = active_ws.canonical_root.clone();

    let result = tauri::async_runtime::spawn_blocking(move || {
        scan_workspace_root(
            &root,
            &ws_id,
            &ws_name,
            &mut |folders_scanned, notes_found| {
                let _ = app_for_scan.emit(
                    "workspace_scan_progress",
                    ScanProgressEvent {
                        workspace_id: ws_id.clone(),
                        folders_scanned,
                        notes_found,
                    },
                );
            },
        )
    })
    .await
    .map_err(|err| {
        AppError::new(
            "SCAN_CANCELLED",
            format!("Workspace scan task failed to complete: {err}"),
            None,
            true,
            Some("retry"),
        )
    })??;

    for warning in &result.warnings {
        let _ = app.emit("workspace_warning", warning);
    }
    let _ = app.emit("workspace_scan_completed", &result.workspace);

    let sink: Arc<dyn WatchEventSink> = Arc::new(TauriWatchEventSink::new(app));
    watcher.start_watching(active_ws, sink, force_restart_watcher);

    Ok(result)
}

/// Safely scan the active workspace directory off the UI thread and return typed graph nodes/edges.
#[tauri::command]
pub async fn scan_workspace(
    workspace_id: String,
    app: AppHandle,
    state: State<'_, WorkspaceState>,
    watcher: State<'_, WatcherState>,
) -> Result<WorkspaceScanResult, AppError> {
    run_scan_for_active(workspace_id, app, state, watcher, false).await
}

/// Rescan the currently active workspace directory and ensure the watcher is attached.
#[tauri::command]
pub async fn refresh_workspace(
    workspace_id: String,
    app: AppHandle,
    state: State<'_, WorkspaceState>,
    watcher: State<'_, WatcherState>,
) -> Result<WorkspaceScanResult, AppError> {
    run_scan_for_active(workspace_id, app, state, watcher, true).await
}
