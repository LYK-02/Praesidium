use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

use serde::Serialize;

use crate::error::AppError;
use crate::wikilinks::models::NoteLinkItem;

/// Entity classification matching `docs/architecture/DATABASE_SCHEMA.md`.
#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum NodeType {
    Root,
    Semester,
    Subject,
    Note,
}

/// Edge classification distinguishing folder containment from wikilinks.
#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum EdgeType {
    Hierarchy,
    Wikilink,
}

/// Summary descriptor returned when a workspace folder is selected.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceDescriptor {
    pub id: String,
    pub name: String,
    pub root_path: String,
}

/// Derived graph node backed by an authoritative filesystem folder or `.md` file.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct GraphNode {
    pub id: String,
    pub relative_path: String,
    pub name: String,
    #[serde(rename = "type")]
    pub node_type: NodeType,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub parent_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub modified_at: Option<u64>,
    pub duplicate_title: bool,
}

/// Derived graph edge between two node IDs.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct GraphEdge {
    pub id: String,
    pub source_id: String,
    pub target_id: String,
    #[serde(rename = "type")]
    pub edge_type: EdgeType,
}

/// Non-fatal traversal warning emitted for skipped symlinks, permission denials, or depth caps.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ScanWarning {
    pub code: String,
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub relative_path: Option<String>,
}

/// Complete workspace projection returned by `scan_workspace` and `refresh_workspace`.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceScanResult {
    pub workspace: WorkspaceDescriptor,
    pub nodes: Vec<GraphNode>,
    pub edges: Vec<GraphEdge>,
    pub wikilinks: Vec<NoteLinkItem>,
    pub warnings: Vec<ScanWarning>,
    pub total_folders: usize,
    pub total_notes: usize,
    pub scanned_at: u64,
}

/// Progress event payload streamed while scanning directories.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ScanProgressEvent {
    pub workspace_id: String,
    pub folders_scanned: usize,
    pub notes_found: usize,
}

/// Canonical active workspace tracked exclusively inside Rust.
#[derive(Debug, Clone)]
pub struct ActiveWorkspace {
    pub id: String,
    pub name: String,
    pub canonical_root: PathBuf,
}

/// Managed Tauri state keeping the currently authorized workspace root.
#[derive(Debug, Default)]
pub struct WorkspaceState {
    pub active: Mutex<Option<ActiveWorkspace>>,
}

impl WorkspaceState {
    /// Clone the active workspace snapshot only if `workspace_id` matches the authorized root.
    pub fn get_active(&self, workspace_id: &str) -> Result<ActiveWorkspace, AppError> {
        let active_ws = {
            let guard = self.active.lock().map_err(|_| {
                AppError::new(
                    "WORKSPACE_STATE_LOCKED",
                    "Unable to read active workspace state.",
                    None,
                    true,
                    Some("retry"),
                )
            })?;
            guard.clone().ok_or_else(|| {
                AppError::new(
                    "WORKSPACE_NOT_FOUND",
                    "No workspace folder is currently selected.",
                    None,
                    true,
                    Some("choose_workspace"),
                )
            })?
        };

        if active_ws.id != workspace_id {
            return Err(AppError::new(
                "WORKSPACE_NOT_FOUND",
                "Requested workspace ID is no longer active.",
                None,
                true,
                Some("choose_workspace"),
            ));
        }

        Ok(active_ws)
    }
}

/// Convert `SystemTime` into integer Unix epoch milliseconds cleanly.
pub fn system_time_millis(time: SystemTime) -> Option<u64> {
    time.duration_since(UNIX_EPOCH)
        .ok()
        .and_then(|d| u64::try_from(d.as_millis()).ok())
}

/// Compute a stable deterministic FNV-1a identifier for a canonical workspace path.
pub fn workspace_id_for_path(canonical_root: &std::path::Path) -> String {
    let mut hash: u64 = 0xcbf29ce484222325;
    for byte in canonical_root.to_string_lossy().as_bytes() {
        hash ^= u64::from(*byte);
        hash = hash.wrapping_mul(0x100000001b3);
    }
    format!("ws-{hash:016x}")
}
