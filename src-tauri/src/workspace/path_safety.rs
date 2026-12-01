use std::fs;
use std::io::ErrorKind;
use std::path::{Component, Path, PathBuf};

use crate::error::AppError;

/// Validate and canonicalize a user-selected workspace directory.
pub fn validate_workspace_root(candidate: &Path) -> Result<PathBuf, AppError> {
    let display = candidate.to_string_lossy().to_string();
    let meta = fs::symlink_metadata(candidate).map_err(|err| match err.kind() {
        ErrorKind::NotFound => AppError::new(
            "WORKSPACE_NOT_FOUND",
            "Selected workspace directory does not exist.",
            Some(display.clone()),
            true,
            Some("choose_workspace"),
        ),
        ErrorKind::PermissionDenied => AppError::new(
            "WORKSPACE_ACCESS_DENIED",
            "Permission denied when inspecting the selected workspace.",
            Some(display.clone()),
            true,
            Some("choose_workspace"),
        ),
        _ => AppError::new(
            "WORKSPACE_ACCESS_DENIED",
            format!("Unable to access selected workspace: {err}"),
            Some(display.clone()),
            true,
            Some("choose_workspace"),
        ),
    })?;

    if meta.file_type().is_symlink() {
        // Resolve the root directory itself only if canonical target is a readable directory.
        let target_meta = fs::metadata(candidate).map_err(|err| {
            AppError::new(
                "WORKSPACE_ACCESS_DENIED",
                format!("Unable to resolve workspace directory: {err}"),
                Some(display.clone()),
                true,
                Some("choose_workspace"),
            )
        })?;
        if !target_meta.is_dir() {
            return Err(AppError::new(
                "WORKSPACE_NOT_FOUND",
                "Selected workspace path is not a directory.",
                Some(display),
                true,
                Some("choose_workspace"),
            ));
        }
    } else if !meta.is_dir() {
        return Err(AppError::new(
            "WORKSPACE_NOT_FOUND",
            "Selected workspace path is not a directory.",
            Some(display),
            true,
            Some("choose_workspace"),
        ));
    }

    let canonical = fs::canonicalize(candidate).map_err(|err| {
        AppError::new(
            "WORKSPACE_ACCESS_DENIED",
            format!("Failed to canonicalize workspace directory: {err}"),
            Some(display.clone()),
            true,
            Some("choose_workspace"),
        )
    })?;

    if !canonical.is_dir() {
        return Err(AppError::new(
            "WORKSPACE_NOT_FOUND",
            "Selected workspace path is not a directory.",
            Some(display),
            true,
            Some("choose_workspace"),
        ));
    }

    // Confirm root directory listing permission upfront.
    fs::read_dir(&canonical).map_err(|err| match err.kind() {
        ErrorKind::PermissionDenied => AppError::new(
            "WORKSPACE_ACCESS_DENIED",
            "Permission denied when reading the workspace folder.",
            Some(display),
            true,
            Some("choose_workspace"),
        ),
        _ => AppError::new(
            "WORKSPACE_ACCESS_DENIED",
            format!("Unable to read workspace folder: {err}"),
            Some(display),
            true,
            Some("choose_workspace"),
        ),
    })?;

    Ok(canonical)
}

/// Resolve a workspace-relative path strictly within `canonical_root`, rejecting traversal and symlinks.
pub fn resolve_contained_path(
    canonical_root: &Path,
    relative_path: &str,
) -> Result<PathBuf, AppError> {
    if relative_path.is_empty() || relative_path.contains('\0') {
        return Err(AppError::new(
            "PATH_OUTSIDE_WORKSPACE",
            "Relative path cannot be empty or contain null bytes.",
            Some(relative_path.to_string()),
            false,
            None,
        ));
    }

    let rel = Path::new(relative_path);
    if rel.is_absolute() || relative_path.starts_with('/') || relative_path.starts_with('\\') {
        return Err(AppError::new(
            "PATH_OUTSIDE_WORKSPACE",
            "Absolute paths are not permitted inside workspace commands.",
            Some(relative_path.to_string()),
            false,
            None,
        ));
    }

    let mut current = canonical_root.to_path_buf();
    let mut existing_prefix = canonical_root.to_path_buf();

    for component in rel.components() {
        match component {
            Component::Normal(part) => {
                current.push(part);
                match fs::symlink_metadata(&current) {
                    Ok(meta) => {
                        if meta.file_type().is_symlink() {
                            return Err(AppError::new(
                                "PATH_OUTSIDE_WORKSPACE",
                                "Symbolic links are not traversed inside workspaces by default.",
                                Some(relative_path.to_string()),
                                false,
                                None,
                            ));
                        }
                        existing_prefix = current.clone();
                    }
                    Err(err) if err.kind() == ErrorKind::NotFound => {
                        // Continue constructing non-existent suffix while anchored at `existing_prefix`.
                    }
                    Err(err) => {
                        return Err(AppError::new(
                            "WORKSPACE_ACCESS_DENIED",
                            format!("Unable to inspect workspace path: {err}"),
                            Some(relative_path.to_string()),
                            true,
                            Some("reload"),
                        ));
                    }
                }
            }
            Component::CurDir => {}
            Component::ParentDir | Component::RootDir | Component::Prefix(_) => {
                return Err(AppError::new(
                    "PATH_OUTSIDE_WORKSPACE",
                    "Path traversal outside the workspace root is prohibited.",
                    Some(relative_path.to_string()),
                    false,
                    None,
                ));
            }
        }
    }

    let canonical_existing = fs::canonicalize(&existing_prefix).map_err(|err| {
        AppError::new(
            "PATH_OUTSIDE_WORKSPACE",
            format!("Unable to verify workspace containment: {err}"),
            Some(relative_path.to_string()),
            false,
            None,
        )
    })?;

    if !canonical_existing.starts_with(canonical_root) {
        return Err(AppError::new(
            "PATH_OUTSIDE_WORKSPACE",
            "Resolved path escapes the workspace root.",
            Some(relative_path.to_string()),
            false,
            None,
        ));
    }

    Ok(current)
}

/// Convert a child path inside `root` into a normalized POSIX-style relative path string.
pub fn relative_posix_path(root: &Path, child: &Path) -> Result<String, AppError> {
    let rel = child.strip_prefix(root).map_err(|_| {
        AppError::new(
            "PATH_OUTSIDE_WORKSPACE",
            "Child path is outside the workspace root.",
            None,
            false,
            None,
        )
    })?;

    let mut segments = Vec::new();
    for component in rel.components() {
        match component {
            Component::Normal(part) => {
                let s = part.to_str().ok_or_else(|| {
                    AppError::new(
                        "NON_UTF8_FILENAME",
                        "Encountered a non-UTF-8 filename inside the workspace.",
                        None,
                        true,
                        None,
                    )
                })?;
                segments.push(s);
            }
            Component::CurDir => {}
            Component::ParentDir | Component::RootDir | Component::Prefix(_) => {
                return Err(AppError::new(
                    "PATH_OUTSIDE_WORKSPACE",
                    "Unexpected path component in relative workspace path.",
                    None,
                    false,
                    None,
                ));
            }
        }
    }
    Ok(segments.join("/"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn make_temp_dir(label: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("clock after epoch")
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("praesidium-{label}-{nanos}"));
        fs::create_dir_all(&dir).expect("create temp dir");
        dir
    }

    #[test]
    fn rejects_missing_and_non_directory_workspace_roots() {
        let missing = std::env::temp_dir().join("praesidium-does-not-exist-987654");
        let err = validate_workspace_root(&missing).expect_err("missing dir must fail");
        assert_eq!(err.code, "WORKSPACE_NOT_FOUND");

        let dir = make_temp_dir("file-root");
        let file = dir.join("note.md");
        fs::write(&file, "# hi").expect("write file");
        let err = validate_workspace_root(&file).expect_err("file as root must fail");
        assert_eq!(err.code, "WORKSPACE_NOT_FOUND");
        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn containment_rejects_traversal_absolute_null_and_symlinks() {
        let root_raw = make_temp_dir("contain");
        let outside_raw = make_temp_dir("outside");
        let root = validate_workspace_root(&root_raw).expect("root valid");
        let outside = validate_workspace_root(&outside_raw).expect("outside valid");

        fs::create_dir_all(root.join("Sem-1/CS")).expect("create nested dir");
        fs::write(root.join("Sem-1/CS/Intro.md"), "# Intro").expect("write note");
        fs::write(outside.join("Secret.md"), "secret").expect("write outside");

        let ok = resolve_contained_path(&root, "Sem-1/CS/Intro.md").expect("valid relative path");
        assert_eq!(ok, root.join("Sem-1/CS/Intro.md"));

        let new_file = resolve_contained_path(&root, "Sem-1/CS/NewNote.md")
            .expect("non-existent child inside valid folder should resolve");
        assert_eq!(new_file, root.join("Sem-1/CS/NewNote.md"));

        for bad in [
            "",
            "../outside",
            "Sem-1/../../etc/passwd",
            "/etc/passwd",
            "a\0b",
        ] {
            let err = resolve_contained_path(&root, bad).expect_err("unsafe path must be rejected");
            assert_eq!(err.code, "PATH_OUTSIDE_WORKSPACE", "failed on {bad}");
        }

        #[cfg(unix)]
        {
            std::os::unix::fs::symlink(&outside, root.join("Sem-1/escape-link"))
                .expect("create symlink");
            let err = resolve_contained_path(&root, "Sem-1/escape-link/Secret.md")
                .expect_err("symlink traversal must be rejected");
            assert_eq!(err.code, "PATH_OUTSIDE_WORKSPACE");
        }

        let _ = fs::remove_dir_all(root_raw);
        let _ = fs::remove_dir_all(outside_raw);
    }
}
