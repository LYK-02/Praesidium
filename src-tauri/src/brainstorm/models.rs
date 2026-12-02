use serde::{Deserialize, Serialize, Serializer};

use crate::notes::models::CreateNoteResult;

/// Current canonical schema version for per-subject `brainstorm.json` files.
pub const BRAINSTORM_SCHEMA_VERSION: u32 = 1;

/// Canonical filename stored inside a subject directory.
pub const BRAINSTORM_FILE_NAME: &str = "brainstorm.json";

/// Upper bound on `brainstorm.json` file size (5 MiB) to guard against unbounded reads.
pub const MAX_BRAINSTORM_BYTES: u64 = 5 * 1024 * 1024;

/// Maximum number of cards allowed on a single subject brainstorm board.
pub const MAX_BRAINSTORM_CARDS: usize = 500;

/// Maximum Unicode character length of a single card's idea text.
pub const MAX_CARD_TEXT_CHARS: usize = 4_000;

/// Maximum number of tags allowed on a single card.
pub const MAX_CARD_TAGS: usize = 20;

/// Maximum Unicode character length of a single tag string.
pub const MAX_TAG_CHARS: usize = 48;

/// Four workflow columns matching `docs/architecture/DATABASE_SCHEMA.md`.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "lowercase")]
pub enum BrainstormColumn {
    Raw,
    Exploring,
    Decided,
    Done,
}

impl BrainstormColumn {
    pub const ALL: [Self; 4] = [Self::Raw, Self::Exploring, Self::Decided, Self::Done];

    pub fn rank(self) -> u8 {
        match self {
            Self::Raw => 0,
            Self::Exploring => 1,
            Self::Decided => 2,
            Self::Done => 3,
        }
    }
}

fn serialize_clean_order<S>(value: &f64, serializer: S) -> Result<S::Ok, S::Error>
where
    S: Serializer,
{
    if value.is_finite()
        && value.fract() == 0.0
        && *value >= (i64::MIN as f64)
        && *value <= (i64::MAX as f64)
    {
        serializer.serialize_i64(*value as i64)
    } else {
        serializer.serialize_f64(*value)
    }
}

/// Canonical brainstorm idea card persisted in `brainstorm.json`.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct BrainstormCard {
    pub id: String,
    pub text: String,
    pub column: BrainstormColumn,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(serialize_with = "serialize_clean_order")]
    pub order: f64,
    pub created_at: String,
    pub updated_at: String,
    #[serde(default)]
    pub promoted_note_path: Option<String>,
}

/// Versioned brainstorm board payload matching `docs/architecture/DATABASE_SCHEMA.md`.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct BrainstormBoard {
    pub schema_version: u32,
    pub cards: Vec<BrainstormCard>,
}

impl Default for BrainstormBoard {
    fn default() -> Self {
        Self {
            schema_version: BRAINSTORM_SCHEMA_VERSION,
            cards: Vec::new(),
        }
    }
}

/// Validated board load response returned by `load_brainstorm`.
#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct BrainstormDocument {
    pub subject_relative_path: String,
    pub board_relative_path: String,
    pub exists_on_disk: bool,
    pub board: BrainstormBoard,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub revision: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub modified_at: Option<u64>,
}

/// Safe write acknowledgement returned by `save_brainstorm`.
#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SaveBrainstormResult {
    pub subject_relative_path: String,
    pub board_relative_path: String,
    pub board: BrainstormBoard,
    pub revision: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub modified_at: Option<u64>,
}

/// Explicit recovery actions available only on user confirmation (`E-16`, `E-18`).
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum BrainstormRecoveryMode {
    BackupAndReset,
    BackupAndRepairDuplicates,
}

/// Result of backing up an unrecoverable or duplicate-ID `brainstorm.json` and creating a clean board.
#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct RecoverBrainstormResult {
    pub backup_relative_path: String,
    pub document: BrainstormDocument,
}

/// Request payload for promoting a brainstorm card into a durable Markdown note (`F-06`).
#[derive(Debug, Clone, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PromoteCardInput {
    pub subject_relative_path: String,
    pub card_id: String,
    pub destination_folder_relative_path: String,
    pub title: String,
    pub content: String,
    pub expected_board_revision: Option<String>,
}

/// Idempotent promotion outcome returning note link details and updated board state.
#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PromoteCardResult {
    pub already_promoted: bool,
    pub note_relative_path: String,
    pub note_node_id: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub created_note: Option<CreateNoteResult>,
    pub document: BrainstormDocument,
}
