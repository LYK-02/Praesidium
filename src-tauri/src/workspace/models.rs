use std::path::PathBuf;
use std::sync::Mutex;

use serde::Serialize;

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

/// Compute a stable deterministic FNV-1a identifier for a canonical workspace path.
pub fn workspace_id_for_path(canonical_root: &std::path::Path) -> String {
    let mut hash: u64 = 0xcbf29ce484222325;
    for byte in canonical_root.to_string_lossy().as_bytes() {
        hash ^= u64::from(*byte);
        hash = hash.wrapping_mul(0x100000001b3);
    }
    format!("ws-{hash:016x}")
}
