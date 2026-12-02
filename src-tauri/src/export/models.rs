use serde::{Deserialize, Serialize};

use crate::workspace::models::ScanWarning;

/// Grouping label distinguishing notes inside the subject vs linked external notes (`D-022`).
#[derive(Debug, Clone, Copy, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ExportFileSection {
    SubjectNote,
    LinkedExternalNote,
}

/// Deterministic preview entry for one Markdown note included in a subject export.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ExportIncludedFile {
    pub relative_path: String,
    pub title: String,
    pub section: ExportFileSection,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub linked_from: Vec<String>,
}

/// Preview request computing exportable files under the active subject inclusion rules.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SubjectExportPreviewInput {
    pub subject_relative_path: String,
    #[serde(default)]
    pub include_linked_notes: bool,
    #[serde(default)]
    pub include_brainstorm: bool,
}

/// Non-destructive preview summary shown before picking an export destination.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SubjectExportPreview {
    pub subject_relative_path: String,
    pub subject_name: String,
    pub suggested_file_name: String,
    pub files: Vec<ExportIncludedFile>,
    pub has_brainstorm_board: bool,
    pub brainstorm_card_count: usize,
    pub warnings: Vec<ScanWarning>,
}

/// Destination selected through the OS save-file picker alongside safety metadata (`E-25`).
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ExportDestinationSelection {
    pub destination_path: String,
    pub already_exists: bool,
    pub inside_workspace: bool,
}

/// Execution payload for writing a merged Markdown export atomically (`D-022`, `E-25`, `E-26`).
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportSubjectInput {
    pub subject_relative_path: String,
    pub destination_path: String,
    #[serde(default)]
    pub include_linked_notes: bool,
    #[serde(default)]
    pub include_brainstorm: bool,
    #[serde(default)]
    pub allow_overwrite: bool,
}

/// Confirmation summary emitted after atomic export completion.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ExportSubjectResult {
    pub destination_path: String,
    pub exported_note_count: usize,
    pub linked_external_count: usize,
    pub included_brainstorm: bool,
    pub byte_length: u64,
    pub warnings: Vec<ScanWarning>,
}
