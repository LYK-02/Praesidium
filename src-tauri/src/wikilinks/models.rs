use serde::Serialize;

/// Resolution outcome for a parsed `[[target]]` wikilink.
#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum LinkResolutionStatus {
    Resolved,
    Unresolved,
    Ambiguous,
}

/// Disambiguation candidate exposed when a bare wikilink title matches multiple notes.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct LinkCandidate {
    pub node_id: String,
    pub relative_path: String,
    pub title: String,
}

/// Raw parsed wikilink extracted from Markdown prose (excluding code spans/blocks).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParsedWikilink {
    pub raw_target: String,
    pub target_note: String,
    pub heading: Option<String>,
    pub display_label: String,
    pub line: usize,
}

/// Derived wikilink & backlink index record exposed to the frontend and graph.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct NoteLinkItem {
    pub source_node_id: String,
    pub source_relative_path: String,
    pub source_title: String,
    pub raw_target: String,
    pub display_label: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub heading: Option<String>,
    pub line: usize,
    pub status: LinkResolutionStatus,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub target_node_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub target_relative_path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub target_title: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub candidates: Vec<LinkCandidate>,
}
