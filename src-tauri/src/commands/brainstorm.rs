use tauri::State;

use crate::brainstorm::models::{
    BrainstormBoard, BrainstormDocument, BrainstormRecoveryMode, RecoverBrainstormResult,
    SaveBrainstormResult,
};
use crate::brainstorm::service::{
    load_brainstorm_from_root, recover_brainstorm_in_root, save_brainstorm_in_root,
};
use crate::error::AppError;
use crate::workspace::models::WorkspaceState;

/// Load and validate `<subject>/brainstorm.json` inside the active workspace without mutating malformed files.
#[tauri::command]
pub async fn load_brainstorm(
    workspace_id: String,
    subject_relative_path: String,
    state: State<'_, WorkspaceState>,
) -> Result<BrainstormDocument, AppError> {
    let active_ws = state.get_active(&workspace_id)?;
    let root = active_ws.canonical_root;

    tauri::async_runtime::spawn_blocking(move || {
        load_brainstorm_from_root(&root, &subject_relative_path)
    })
    .await
    .map_err(|err| {
        AppError::new(
            "BRAINSTORM_READ_FAILED",
            format!("Brainstorm load worker failed unexpectedly: {err}"),
            None,
            true,
            Some("retry"),
        )
    })?
}

/// Validate and atomically persist a subject brainstorm board with revision conflict protection.
#[tauri::command]
pub async fn save_brainstorm(
    workspace_id: String,
    subject_relative_path: String,
    board: BrainstormBoard,
    expected_revision: Option<String>,
    allow_recreate_missing: Option<bool>,
    state: State<'_, WorkspaceState>,
) -> Result<SaveBrainstormResult, AppError> {
    let active_ws = state.get_active(&workspace_id)?;
    let root = active_ws.canonical_root;
    let recreate = allow_recreate_missing.unwrap_or(false);

    tauri::async_runtime::spawn_blocking(move || {
        save_brainstorm_in_root(
            &root,
            &subject_relative_path,
            board,
            expected_revision.as_deref(),
            recreate,
        )
    })
    .await
    .map_err(|err| {
        AppError::new(
            "DISK_WRITE_FAILED",
            format!("Brainstorm write worker failed unexpectedly: {err}"),
            None,
            true,
            Some("retry"),
        )
    })?
}

/// Explicitly back up a malformed or duplicate-ID `brainstorm.json` before resetting or repairing it.
#[tauri::command]
pub async fn recover_brainstorm(
    workspace_id: String,
    subject_relative_path: String,
    mode: BrainstormRecoveryMode,
    state: State<'_, WorkspaceState>,
) -> Result<RecoverBrainstormResult, AppError> {
    let active_ws = state.get_active(&workspace_id)?;
    let root = active_ws.canonical_root;

    tauri::async_runtime::spawn_blocking(move || {
        recover_brainstorm_in_root(&root, &subject_relative_path, mode)
    })
    .await
    .map_err(|err| {
        AppError::new(
            "DISK_WRITE_FAILED",
            format!("Brainstorm recovery worker failed unexpectedly: {err}"),
            None,
            true,
            Some("retry"),
        )
    })?
}
