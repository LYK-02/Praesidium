use serde::Serialize;

/// Structured IPC error envelope aligned with `docs/architecture/API_SPECIFICATION.md`.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AppError {
    pub code: String,
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub path: Option<String>,
    pub recoverable: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub action: Option<String>,
}

impl AppError {
    pub fn new(
        code: impl Into<String>,
        message: impl Into<String>,
        path: Option<String>,
        recoverable: bool,
        action: Option<&str>,
    ) -> Self {
        Self {
            code: code.into(),
            message: message.into(),
            path,
            recoverable,
            action: action.map(ToString::to_string),
        }
    }
}
