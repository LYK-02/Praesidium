use serde::Serialize;

/// Canonical note document loaded from disk for the CodeMirror editor and preview.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct NoteDocument {
    pub relative_path: String,
    pub title: String,
    pub content: String,
    pub revision: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub modified_at: Option<u64>,
    pub byte_length: u64,
    pub line_count: usize,
}

/// Safe write acknowledgement returning updated revision fingerprint and file metadata.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct WriteNoteResult {
    pub relative_path: String,
    pub revision: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub modified_at: Option<u64>,
    pub byte_length: u64,
    pub line_count: usize,
}

/// Result returned when creating a brand-new Markdown note without overwriting existing files.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CreateNoteResult {
    pub document: NoteDocument,
    pub node_id: String,
}
