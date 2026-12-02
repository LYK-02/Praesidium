use std::path::PathBuf;

use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;

use crate::error::AppError;
use crate::export::models::{
    ExportDestinationSelection, ExportSubjectInput, ExportSubjectResult, SubjectExportPreview,
    SubjectExportPreviewInput,
};
use crate::export::service::{
    export_subject_in_root, inspect_export_destination, preview_subject_export_in_root,
};
use crate::workspace::models::{WorkspaceDescriptor, WorkspaceState};

/// Compute deterministic included files and warnings for a subject export before selecting a destination.
#[tauri::command]
pub async fn preview_subject_export(
    workspace_id: String,
    input: SubjectExportPreviewInput,
    state: State<'_, WorkspaceState>,
) -> Result<SubjectExportPreview, AppError> {
    let active_ws = state.get_active(&workspace_id)?;
    let root = active_ws.canonical_root;

    tauri::async_runtime::spawn_blocking(move || preview_subject_export_in_root(&root, &input))
        .await
        .map_err(|err| {
            AppError::new(
                "EXPORT_PREVIEW_FAILED",
                format!("Subject export preview worker failed unexpectedly: {err}"),
                None,
                true,
                Some("retry"),
            )
        })?
}

/// Open the native OS save-file picker for a `.md` export destination without mutating disk (`E-25`).
#[tauri::command]
pub async fn pick_export_destination(
    workspace_id: String,
    suggested_file_name: String,
    app: AppHandle,
    state: State<'_, WorkspaceState>,
) -> Result<Option<ExportDestinationSelection>, AppError> {
    let active_ws = state.get_active(&workspace_id)?;
    let workspace = WorkspaceDescriptor {
        id: active_ws.id,
        name: active_ws.name,
        root_path: active_ws.canonical_root.to_string_lossy().to_string(),
    };

    let safe_file_name = PathBuf::from(&suggested_file_name)
        .file_name()
        .and_then(|s| s.to_str())
        .filter(|s| !s.is_empty() && !s.starts_with('.'))
        .unwrap_or("subject-export.md")
        .to_string();

    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog()
        .file()
        .set_title("Export subject as Markdown")
        .set_file_name(&safe_file_name)
        .add_filter("Markdown", &["md"])
        .save_file(move |picked| {
            let _ = tx.send(picked);
        });

    let picked = rx.await.map_err(|_| {
        AppError::new(
            "EXPORT_PICKER_FAILED",
            "Save dialog closed unexpectedly.",
            None,
            true,
            Some("retry"),
        )
    })?;

    let Some(file_path) = picked else {
        return Ok(None);
    };

    let raw_path = file_path.into_path().map_err(|err| {
        AppError::new(
            "INVALID_EXPORT_TARGET",
            format!("Selected export path could not be resolved locally: {err}"),
            None,
            true,
            Some("retry"),
        )
    })?;

    tauri::async_runtime::spawn_blocking(move || inspect_export_destination(&workspace, &raw_path))
        .await
        .map_err(|err| {
            AppError::new(
                "EXPORT_PICKER_FAILED",
                format!("Export destination inspection failed unexpectedly: {err}"),
                None,
                true,
                Some("retry"),
            )
        })?
        .map(Some)
}

/// Write a merged Markdown subject export atomically without altering any workspace source files (`D-022`).
#[tauri::command]
pub async fn export_subject(
    workspace_id: String,
    input: ExportSubjectInput,
    state: State<'_, WorkspaceState>,
) -> Result<ExportSubjectResult, AppError> {
    let active_ws = state.get_active(&workspace_id)?;
    let root = active_ws.canonical_root;
    let ws_name = active_ws.name;

    tauri::async_runtime::spawn_blocking(move || export_subject_in_root(&root, &ws_name, &input))
        .await
        .map_err(|err| {
            AppError::new(
                "DISK_WRITE_FAILED",
                format!("Subject export worker failed unexpectedly: {err}"),
                None,
                true,
                Some("retry"),
            )
        })?
}
