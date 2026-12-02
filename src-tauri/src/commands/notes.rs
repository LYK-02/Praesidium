use tauri::State;

use crate::error::AppError;
use crate::notes::models::{CreateNoteResult, NoteDocument, WriteNoteResult};
use crate::notes::service::{create_note_in_root, read_note_from_root, write_note_in_root};
use crate::workspace::models::WorkspaceState;

/// Read a Markdown note inside the active workspace alongside its revision fingerprint.
#[tauri::command]
pub async fn read_note(
    workspace_id: String,
    relative_path: String,
    state: State<'_, WorkspaceState>,
) -> Result<NoteDocument, AppError> {
    let active_ws = state.get_active(&workspace_id)?;
    let root = active_ws.canonical_root;

    tauri::async_runtime::spawn_blocking(move || read_note_from_root(&root, &relative_path))
        .await
        .map_err(|err| {
            AppError::new(
                "NOTE_READ_FAILED",
                format!("Note read worker failed unexpectedly: {err}"),
                None,
                true,
                Some("retry"),
            )
        })?
}

/// Safely write an updated Markdown note after verifying path containment and expected revision.
#[tauri::command]
pub async fn write_note(
    workspace_id: String,
    relative_path: String,
    content: String,
    expected_revision: String,
    allow_recreate_missing: Option<bool>,
    state: State<'_, WorkspaceState>,
) -> Result<WriteNoteResult, AppError> {
    let active_ws = state.get_active(&workspace_id)?;
    let root = active_ws.canonical_root;
    let recreate = allow_recreate_missing.unwrap_or(false);

    tauri::async_runtime::spawn_blocking(move || {
        write_note_in_root(
            &root,
            &relative_path,
            &content,
            &expected_revision,
            recreate,
        )
    })
    .await
    .map_err(|err| {
        AppError::new(
            "DISK_WRITE_FAILED",
            format!("Note write worker failed unexpectedly: {err}"),
            None,
            true,
            Some("retry"),
        )
    })?
}

/// Create a new Markdown note inside a validated workspace folder without overwriting existing files.
#[tauri::command]
pub async fn create_note(
    workspace_id: String,
    folder_relative_path: String,
    title: String,
    content: String,
    state: State<'_, WorkspaceState>,
) -> Result<CreateNoteResult, AppError> {
    let active_ws = state.get_active(&workspace_id)?;
    let root = active_ws.canonical_root;

    tauri::async_runtime::spawn_blocking(move || {
        create_note_in_root(&root, &folder_relative_path, &title, &content)
    })
    .await
    .map_err(|err| {
        AppError::new(
            "DISK_WRITE_FAILED",
            format!("Note creation worker failed unexpectedly: {err}"),
            None,
            true,
            Some("retry"),
        )
    })?
}
