use serde::Serialize;

use crate::workspace::models::WorkspaceScanResult;

/// Classification of a normalized filesystem change within the workspace root.
#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum WatchChangeKind {
    Created,
    Modified,
    Renamed,
    Deleted,
}

/// Coalesced filesystem change item safe to forward to the UI layer.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceChangeItem {
    pub kind: WatchChangeKind,
    pub relative_path: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub previous_relative_path: Option<String>,
    pub is_markdown: bool,
    pub is_brainstorm: bool,
    pub is_dir: bool,
}

/// Event payload emitted on `"workspace_changed"` after debouncing and normalization.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceChangedEvent {
    pub workspace_id: String,
    pub changes: Vec<WorkspaceChangeItem>,
    pub overflow_rescan: bool,
    pub workspace_missing: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub scan: Option<WorkspaceScanResult>,
    pub timestamp: u64,
}

/// Lifecycle state of the workspace filesystem watcher.
#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum WatcherHealth {
    Stopped,
    Active,
    Degraded,
    Unavailable,
}

/// Status payload emitted on `"watcher_status_changed"` and returned by `get_watcher_status`.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct WatcherStatusEvent {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub workspace_id: Option<String>,
    pub health: WatcherHealth,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub code: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
    pub updated_at: u64,
}
