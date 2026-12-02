use serde::{Deserialize, Serialize};

use crate::workspace::models::{NodeType, ScanWarning};

/// User-selected search boundary (`D-021`, `USER_FLOWS.md` §10).
#[derive(Debug, Clone, Copy, Default, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum SearchScope {
    #[default]
    All,
    Titles,
}

/// Which field matched first when ranking a workspace search hit.
#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum SearchMatchKind {
    Title,
    Path,
    Content,
}

/// Typed plain-text workspace search request.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchWorkspaceInput {
    pub query: String,
    #[serde(default)]
    pub scope: SearchScope,
    #[serde(default)]
    pub limit: Option<usize>,
}

/// Single deterministic search hit tied to canonical workspace entity identity.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SearchMatchItem {
    pub node_id: String,
    pub node_type: NodeType,
    pub title: String,
    pub relative_path: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub subject_name: Option<String>,
    pub match_kind: SearchMatchKind,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub snippet: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub line_number: Option<usize>,
}

/// Derived plain-text search response without mutating workspace files.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SearchWorkspaceResult {
    pub query: String,
    pub scope: SearchScope,
    pub matches: Vec<SearchMatchItem>,
    pub total_matches: usize,
    pub truncated: bool,
    pub warnings: Vec<ScanWarning>,
}

/// Result of revalidating a cached search hit against disk before navigation (`E-24`).
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct RevalidatePathResult {
    pub exists: bool,
    pub is_markdown: bool,
    pub is_dir: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub node_id: Option<String>,
}
