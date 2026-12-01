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

/// Read-only desktop shell identity and runtime metadata for Phase 0 verification.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ShellInfo {
    pub app_name: String,
    pub version: String,
    pub platform: String,
    pub arch: String,
    pub offline_mode: bool,
    pub workspace_loaded: bool,
}

impl ShellInfo {
    /// Construct shell metadata from Cargo compile-time constants.
    pub fn current() -> Self {
        Self {
            app_name: "Praesidium".to_string(),
            version: env!("CARGO_PKG_VERSION").to_string(),
            platform: std::env::consts::OS.to_string(),
            arch: std::env::consts::ARCH.to_string(),
            offline_mode: true,
            workspace_loaded: false,
        }
    }
}

/// Narrow typed command returning verified Phase 0 shell status.
#[tauri::command]
pub fn get_shell_info() -> Result<ShellInfo, AppError> {
    Ok(ShellInfo::current())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn shell_info_reports_local_offline_defaults() {
        let info = get_shell_info().expect("shell info should succeed");
        assert_eq!(info.app_name, "Praesidium");
        assert_eq!(info.version, env!("CARGO_PKG_VERSION"));
        assert!(info.offline_mode);
        assert!(!info.workspace_loaded);
        assert!(!info.platform.is_empty());
        assert!(!info.arch.is_empty());
    }

    #[test]
    fn app_error_serializes_with_expected_camel_case_shape() {
        let err = AppError {
            code: "WORKSPACE_NOT_FOUND".to_string(),
            message: "Selected workspace directory does not exist.".to_string(),
            path: None,
            recoverable: true,
            action: Some("choose_workspace".to_string()),
        };
        let json = serde_json::to_value(&err).expect("AppError should serialize");
        assert_eq!(json["code"], "WORKSPACE_NOT_FOUND");
        assert_eq!(json["recoverable"], true);
        assert_eq!(json["action"], "choose_workspace");
        assert!(json.get("path").is_none());
    }
}
