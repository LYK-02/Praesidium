use std::fs::{self, OpenOptions};
use std::io::{ErrorKind, Write};
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};

use crate::error::AppError;
use crate::notes::fingerprint::revision_for_bytes;
use crate::notes::models::{CreateNoteResult, NoteDocument, WriteNoteResult};
use crate::workspace::models::system_time_millis;
use crate::workspace::path_safety::{
    relative_posix_path, resolve_contained_path, validate_workspace_root,
};

/// Upper bound on a single Markdown note size to avoid unbounded memory reads.
pub const MAX_NOTE_BYTES: u64 = 10 * 1024 * 1024;

static TEMP_COUNTER: AtomicU64 = AtomicU64::new(0);

fn count_lines(text: &str) -> usize {
    if text.is_empty() {
        1
    } else {
        text.split('\n').count()
    }
}

fn ensure_markdown_extension(relative_path: &str) -> Result<(), AppError> {
    let path = Path::new(relative_path);
    let is_md = path
        .extension()
        .and_then(|ext| ext.to_str())
        .is_some_and(|ext| ext.eq_ignore_ascii_case("md"));
    if !is_md {
        return Err(AppError::new(
            "INVALID_NOTE_TARGET",
            "Only `.md` Markdown files can be opened or saved as notes.",
            Some(relative_path.to_string()),
            false,
            None,
        ));
    }
    Ok(())
}

fn note_title_from_path(path: &Path) -> String {
    path.file_stem()
        .and_then(|s| s.to_str())
        .filter(|s| !s.is_empty())
        .unwrap_or("Untitled")
        .to_string()
}

/// Sanitize a user-provided note title into a safe `.md` filename while enforcing `VALIDATION_RULES.md`.
pub fn sanitize_note_title(raw_title: &str) -> Result<(String, String), AppError> {
    let trimmed = raw_title.trim();
    if trimmed.is_empty() || trimmed == "." || trimmed == ".." {
        return Err(AppError::new(
            "INVALID_NOTE_TITLE",
            "Note title is required and cannot be `.` or `..`.",
            None,
            true,
            None,
        ));
    }

    if trimmed.starts_with('.') {
        return Err(AppError::new(
            "INVALID_NOTE_TITLE",
            "Note titles cannot start with `.` because dot-files are skipped by workspace scans.",
            None,
            true,
            None,
        ));
    }

    let without_ext = trimmed
        .strip_suffix(".md")
        .or_else(|| trimmed.strip_suffix(".MD"))
        .unwrap_or(trimmed)
        .trim();

    if without_ext.is_empty() || without_ext == "." || without_ext == ".." {
        return Err(AppError::new(
            "INVALID_NOTE_TITLE",
            "Note title must include visible characters before `.md`.",
            None,
            true,
            None,
        ));
    }

    let mut clean = String::with_capacity(without_ext.len());
    for ch in without_ext.chars() {
        if matches!(
            ch,
            '/' | '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|' | '\0'
        ) || ch.is_control()
        {
            clean.push('-');
        } else {
            clean.push(ch);
        }
    }

    let safe_stem = clean.trim().to_string();
    if safe_stem.is_empty()
        || safe_stem == "."
        || safe_stem == ".."
        || safe_stem.starts_with('.')
        || safe_stem.ends_with('~')
    {
        return Err(AppError::new(
            "INVALID_NOTE_TITLE",
            "Note title contains only reserved characters.",
            None,
            true,
            None,
        ));
    }

    let file_name = format!("{safe_stem}.md");
    Ok((safe_stem, file_name))
}

fn map_write_io_error(err: &std::io::Error, rel_path: &str) -> AppError {
    match err.kind() {
        ErrorKind::PermissionDenied => AppError::new(
            "WORKSPACE_ACCESS_DENIED",
            "Permission denied when writing note to disk. Unsaved buffer preserved.",
            Some(rel_path.to_string()),
            true,
            Some("retry"),
        ),
        ErrorKind::NotFound => AppError::new(
            "PATH_NOT_FOUND",
            "Target path or parent folder no longer exists on disk. Unsaved buffer preserved.",
            Some(rel_path.to_string()),
            true,
            Some("resolve_conflict"),
        ),
        _ => AppError::new(
            "DISK_WRITE_FAILED",
            format!("Failed to write note to disk ({err}). Unsaved buffer preserved."),
            Some(rel_path.to_string()),
            true,
            Some("retry"),
        ),
    }
}

/// Safely read a `.md` note contained within `canonical_root` without silent UTF-8 loss or symlink escape.
pub fn read_note_from_root(
    canonical_root: &Path,
    relative_path: &str,
) -> Result<NoteDocument, AppError> {
    let verified_root = validate_workspace_root(canonical_root)?;
    ensure_markdown_extension(relative_path)?;
    let resolved = resolve_contained_path(&verified_root, relative_path)?;

    let meta = fs::symlink_metadata(&resolved).map_err(|err| match err.kind() {
        ErrorKind::NotFound => AppError::new(
            "PATH_NOT_FOUND",
            "Note file does not exist on disk.",
            Some(relative_path.to_string()),
            true,
            Some("reload"),
        ),
        ErrorKind::PermissionDenied => AppError::new(
            "WORKSPACE_ACCESS_DENIED",
            "Permission denied when reading note file.",
            Some(relative_path.to_string()),
            true,
            Some("retry"),
        ),
        _ => AppError::new(
            "WORKSPACE_ACCESS_DENIED",
            format!("Unable to inspect note file: {err}"),
            Some(relative_path.to_string()),
            true,
            Some("retry"),
        ),
    })?;

    if meta.file_type().is_symlink() {
        return Err(AppError::new(
            "PATH_OUTSIDE_WORKSPACE",
            "Symbolic link notes cannot be opened directly.",
            Some(relative_path.to_string()),
            false,
            None,
        ));
    }

    if !meta.is_file() {
        return Err(AppError::new(
            "INVALID_NOTE_TARGET",
            "Target path is not a regular Markdown file.",
            Some(relative_path.to_string()),
            false,
            None,
        ));
    }

    if meta.len() > MAX_NOTE_BYTES {
        return Err(AppError::new(
            "NOTE_TOO_LARGE",
            "Note exceeds the 10 MiB safety limit for in-app editing.",
            Some(relative_path.to_string()),
            false,
            None,
        ));
    }

    let bytes = fs::read(&resolved).map_err(|err| match err.kind() {
        ErrorKind::PermissionDenied => AppError::new(
            "WORKSPACE_ACCESS_DENIED",
            "Permission denied when reading note contents.",
            Some(relative_path.to_string()),
            true,
            Some("retry"),
        ),
        ErrorKind::NotFound => AppError::new(
            "PATH_NOT_FOUND",
            "Note file was deleted while attempting to open it.",
            Some(relative_path.to_string()),
            true,
            Some("reload"),
        ),
        _ => AppError::new(
            "NOTE_READ_FAILED",
            format!("Failed to read note contents: {err}"),
            Some(relative_path.to_string()),
            true,
            Some("retry"),
        ),
    })?;

    if (bytes.len() as u64) > MAX_NOTE_BYTES {
        return Err(AppError::new(
            "NOTE_TOO_LARGE",
            "Note exceeds the 10 MiB safety limit for in-app editing.",
            Some(relative_path.to_string()),
            false,
            None,
        ));
    }

    let content = String::from_utf8(bytes).map_err(|_| {
        AppError::new(
            "INVALID_UTF8",
            "Note contains invalid UTF-8 bytes and was left untouched to prevent corruption.",
            Some(relative_path.to_string()),
            false,
            None,
        )
    })?;

    let normalized_rel = relative_posix_path(&verified_root, &resolved)?;
    let revision = revision_for_bytes(content.as_bytes());
    let modified_at = meta.modified().ok().and_then(system_time_millis);
    let byte_length = content.len() as u64;
    let line_count = count_lines(&content);

    Ok(NoteDocument {
        relative_path: normalized_rel,
        title: note_title_from_path(&resolved),
        content,
        revision,
        modified_at,
        byte_length,
        line_count,
    })
}

/// Write `content` atomically using a temporary dotfile and `expected_revision` conflict check.
pub fn write_note_in_root(
    canonical_root: &Path,
    relative_path: &str,
    content: &str,
    expected_revision: &str,
    allow_recreate_missing: bool,
) -> Result<WriteNoteResult, AppError> {
    let verified_root = validate_workspace_root(canonical_root)?;
    ensure_markdown_extension(relative_path)?;

    if (content.len() as u64) > MAX_NOTE_BYTES {
        return Err(AppError::new(
            "NOTE_TOO_LARGE",
            "Note exceeds the 10 MiB safety limit.",
            Some(relative_path.to_string()),
            false,
            None,
        ));
    }

    let resolved = resolve_contained_path(&verified_root, relative_path)?;
    let normalized_rel = relative_posix_path(&verified_root, &resolved)?;
    let parent = resolved.parent().ok_or_else(|| {
        AppError::new(
            "PATH_OUTSIDE_WORKSPACE",
            "Note path must reside inside the workspace directory.",
            Some(normalized_rel.clone()),
            false,
            None,
        )
    })?;

    let parent_meta = fs::symlink_metadata(parent).map_err(|err| match err.kind() {
        ErrorKind::NotFound => AppError::new(
            "PATH_NOT_FOUND",
            "Parent folder no longer exists on disk. Use Save As in an existing folder.",
            Some(normalized_rel.clone()),
            true,
            Some("resolve_conflict"),
        ),
        ErrorKind::PermissionDenied => AppError::new(
            "WORKSPACE_ACCESS_DENIED",
            "Permission denied when accessing the note folder. Unsaved buffer preserved.",
            Some(normalized_rel.clone()),
            true,
            Some("retry"),
        ),
        _ => AppError::new(
            "DISK_WRITE_FAILED",
            format!("Unable to inspect parent folder: {err}"),
            Some(normalized_rel.clone()),
            true,
            Some("retry"),
        ),
    })?;

    if parent_meta.file_type().is_symlink() {
        return Err(AppError::new(
            "PATH_OUTSIDE_WORKSPACE",
            "Cannot write inside symbolic link directories.",
            Some(normalized_rel),
            false,
            None,
        ));
    }
    if !parent_meta.is_dir() {
        return Err(AppError::new(
            "INVALID_NOTE_TARGET",
            "Note parent path is not a directory.",
            Some(normalized_rel),
            false,
            None,
        ));
    }
    if parent_meta.permissions().readonly() {
        return Err(AppError::new(
            "WORKSPACE_ACCESS_DENIED",
            "Workspace folder is read-only; writes are unavailable. Unsaved buffer preserved.",
            Some(normalized_rel),
            true,
            Some("retry"),
        ));
    }

    match fs::symlink_metadata(&resolved) {
        Ok(meta) => {
            if meta.file_type().is_symlink() {
                return Err(AppError::new(
                    "PATH_OUTSIDE_WORKSPACE",
                    "Symbolic link notes cannot be overwritten.",
                    Some(normalized_rel),
                    false,
                    None,
                ));
            }
            if !meta.is_file() {
                return Err(AppError::new(
                    "INVALID_NOTE_TARGET",
                    "Target path is not a Markdown file.",
                    Some(normalized_rel),
                    false,
                    None,
                ));
            }
            if meta.permissions().readonly() {
                return Err(AppError::new(
                    "WORKSPACE_ACCESS_DENIED",
                    "Note file is read-only; writes are unavailable. Unsaved buffer preserved.",
                    Some(normalized_rel),
                    true,
                    Some("retry"),
                ));
            }

            let disk_bytes =
                fs::read(&resolved).map_err(|err| map_write_io_error(&err, &normalized_rel))?;
            let current_rev = revision_for_bytes(&disk_bytes);
            if current_rev != expected_revision {
                return Err(AppError::new(
                    "FILE_CONFLICT",
                    "The note changed externally on disk since it was opened. Compare or reload before overwriting.",
                    Some(normalized_rel),
                    true,
                    Some("resolve_conflict"),
                ));
            }
        }
        Err(err) if err.kind() == ErrorKind::NotFound => {
            if !allow_recreate_missing {
                return Err(AppError::new(
                    "PATH_NOT_FOUND",
                    "This note was moved or deleted externally since it was opened. Unsaved buffer preserved.",
                    Some(normalized_rel),
                    true,
                    Some("resolve_conflict"),
                ));
            }
        }
        Err(err) => return Err(map_write_io_error(&err, &normalized_rel)),
    }

    let seq = TEMP_COUNTER.fetch_add(1, Ordering::Relaxed);
    let stem = note_title_from_path(&resolved);
    let tmp_name = format!(".praesidium.{stem}.{}-{seq}.tmp", std::process::id());
    let tmp_path = parent.join(tmp_name);

    let write_outcome: Result<(), AppError> = (|| {
        let mut tmp_file = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&tmp_path)
            .map_err(|err| map_write_io_error(&err, &normalized_rel))?;
        tmp_file
            .write_all(content.as_bytes())
            .map_err(|err| map_write_io_error(&err, &normalized_rel))?;
        tmp_file
            .sync_all()
            .map_err(|err| map_write_io_error(&err, &normalized_rel))?;
        Ok(())
    })();

    if let Err(err) = write_outcome {
        let _ = fs::remove_file(&tmp_path);
        return Err(err);
    }

    if let Err(err) = fs::rename(&tmp_path, &resolved) {
        let _ = fs::remove_file(&tmp_path);
        return Err(map_write_io_error(&err, &normalized_rel));
    }

    let new_meta = fs::symlink_metadata(&resolved).ok();
    let modified_at = new_meta
        .and_then(|m| m.modified().ok())
        .and_then(system_time_millis);
    let revision = revision_for_bytes(content.as_bytes());
    let byte_length = content.len() as u64;
    let line_count = count_lines(content);

    Ok(WriteNoteResult {
        relative_path: normalized_rel,
        revision,
        modified_at,
        byte_length,
        line_count,
    })
}

/// Create a brand-new UTF-8 Markdown note inside `folder_relative_path` without overwriting existing files.
pub fn create_note_in_root(
    canonical_root: &Path,
    folder_relative_path: &str,
    title: &str,
    content: &str,
) -> Result<CreateNoteResult, AppError> {
    let verified_root = validate_workspace_root(canonical_root)?;
    let (clean_title, file_name) = sanitize_note_title(title)?;

    if (content.len() as u64) > MAX_NOTE_BYTES {
        return Err(AppError::new(
            "NOTE_TOO_LARGE",
            "Initial note content exceeds the 10 MiB safety limit.",
            None,
            false,
            None,
        ));
    }

    let trimmed_folder = folder_relative_path.trim();
    let (folder_abs, rel_prefix) = if trimmed_folder.is_empty() {
        (verified_root.clone(), String::new())
    } else {
        let abs = resolve_contained_path(&verified_root, trimmed_folder)?;
        let meta = fs::symlink_metadata(&abs).map_err(|err| match err.kind() {
            ErrorKind::NotFound => AppError::new(
                "PATH_NOT_FOUND",
                "Destination folder does not exist inside the workspace.",
                Some(trimmed_folder.to_string()),
                true,
                Some("reload"),
            ),
            ErrorKind::PermissionDenied => AppError::new(
                "WORKSPACE_ACCESS_DENIED",
                "Permission denied accessing destination folder.",
                Some(trimmed_folder.to_string()),
                true,
                Some("retry"),
            ),
            _ => AppError::new(
                "WORKSPACE_ACCESS_DENIED",
                format!("Unable to inspect destination folder: {err}"),
                Some(trimmed_folder.to_string()),
                true,
                Some("retry"),
            ),
        })?;
        if meta.file_type().is_symlink() {
            return Err(AppError::new(
                "PATH_OUTSIDE_WORKSPACE",
                "Notes cannot be created inside symbolic link folders.",
                Some(trimmed_folder.to_string()),
                false,
                None,
            ));
        }
        if !meta.is_dir() {
            return Err(AppError::new(
                "INVALID_NOTE_TARGET",
                "Destination path must be a folder.",
                Some(trimmed_folder.to_string()),
                true,
                None,
            ));
        }
        if meta.permissions().readonly() {
            return Err(AppError::new(
                "WORKSPACE_ACCESS_DENIED",
                "Destination folder is read-only; cannot create note.",
                Some(trimmed_folder.to_string()),
                true,
                None,
            ));
        }
        let rel = relative_posix_path(&verified_root, &abs)?;
        (abs, rel)
    };

    if trimmed_folder.is_empty() {
        let root_meta =
            fs::symlink_metadata(&folder_abs).map_err(|err| map_write_io_error(&err, ""))?;
        if root_meta.permissions().readonly() {
            return Err(AppError::new(
                "WORKSPACE_ACCESS_DENIED",
                "Workspace root folder is read-only; cannot create note.",
                None,
                true,
                None,
            ));
        }
    }

    let rel_note_path = if rel_prefix.is_empty() {
        file_name.clone()
    } else {
        format!("{rel_prefix}/{file_name}")
    };

    let target_abs = resolve_contained_path(&verified_root, &rel_note_path)?;
    if fs::symlink_metadata(&target_abs).is_ok() {
        return Err(AppError::new(
            "FILE_ALREADY_EXISTS",
            format!("A note named `{file_name}` already exists in this folder."),
            Some(rel_note_path),
            true,
            None,
        ));
    }

    let write_res: Result<(), AppError> = (|| {
        let mut file = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&target_abs)
            .map_err(|err| match err.kind() {
                ErrorKind::AlreadyExists => AppError::new(
                    "FILE_ALREADY_EXISTS",
                    format!("A note named `{file_name}` already exists in this folder."),
                    Some(rel_note_path.clone()),
                    true,
                    None,
                ),
                _ => map_write_io_error(&err, &rel_note_path),
            })?;
        if let Err(err) = file
            .write_all(content.as_bytes())
            .and_then(|()| file.sync_all())
        {
            drop(file);
            let _ = fs::remove_file(&target_abs);
            return Err(map_write_io_error(&err, &rel_note_path));
        }
        Ok(())
    })();

    write_res?;

    let meta = fs::symlink_metadata(&target_abs).ok();
    let modified_at = meta
        .and_then(|m| m.modified().ok())
        .and_then(system_time_millis);
    let revision = revision_for_bytes(content.as_bytes());
    let byte_length = content.len() as u64;
    let line_count = count_lines(content);

    Ok(CreateNoteResult {
        node_id: format!("note:{rel_note_path}"),
        document: NoteDocument {
            relative_path: rel_note_path,
            title: clean_title,
            content: content.to_string(),
            revision,
            modified_at,
            byte_length,
            line_count,
        },
    })
}
