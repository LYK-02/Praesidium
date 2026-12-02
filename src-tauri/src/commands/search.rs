use tauri::State;

use crate::error::AppError;
use crate::search::models::{RevalidatePathResult, SearchWorkspaceInput, SearchWorkspaceResult};
use crate::search::service::{revalidate_search_target_in_root, search_workspace_in_root};
use crate::workspace::models::WorkspaceState;

/// Search notes and folders locally using derived plain-text matching (`D-021`).
#[tauri::command]
pub async fn search_workspace(
    workspace_id: String,
    input: SearchWorkspaceInput,
    state: State<'_, WorkspaceState>,
) -> Result<SearchWorkspaceResult, AppError> {
    let active_ws = state.get_active(&workspace_id)?;
    let root = active_ws.canonical_root;

    tauri::async_runtime::spawn_blocking(move || search_workspace_in_root(&root, &input))
        .await
        .map_err(|err| {
            AppError::new(
                "WORKSPACE_SEARCH_FAILED",
                format!("Workspace search worker failed unexpectedly: {err}"),
                None,
                true,
                Some("retry"),
            )
        })?
}

/// Revalidate a search result path on disk before navigating (`E-24`).
#[tauri::command]
pub async fn revalidate_search_target(
    workspace_id: String,
    relative_path: String,
    state: State<'_, WorkspaceState>,
) -> Result<RevalidatePathResult, AppError> {
    let active_ws = state.get_active(&workspace_id)?;
    let root = active_ws.canonical_root;

    tauri::async_runtime::spawn_blocking(move || {
        revalidate_search_target_in_root(&root, &relative_path)
    })
    .await
    .map_err(|err| {
        AppError::new(
            "WORKSPACE_SEARCH_FAILED",
            format!("Search target revalidation worker failed unexpectedly: {err}"),
            None,
            true,
            Some("retry"),
        )
    })?
}
