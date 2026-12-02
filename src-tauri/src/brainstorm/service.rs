use std::fs::{self, OpenOptions};
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

use crate::brainstorm::models::{
    BrainstormBoard, BrainstormColumn, BrainstormDocument, BrainstormRecoveryMode,
    PromoteCardInput, PromoteCardResult, RecoverBrainstormResult, SaveBrainstormResult,
    BRAINSTORM_FILE_NAME, MAX_BRAINSTORM_BYTES,
};
use crate::brainstorm::validator::{
    is_valid_rfc3339_timestamp, normalize_board_for_save, parse_and_validate_brainstorm_bytes,
    repair_duplicate_card_ids,
};
use crate::error::AppError;
use crate::notes::fingerprint::revision_for_bytes;
use crate::notes::service::create_note_in_root;
use crate::workspace::models::system_time_millis;
use crate::workspace::path_safety::{
    relative_posix_path, resolve_contained_path, validate_workspace_root,
};

static TEMP_COUNTER: AtomicU64 = AtomicU64::new(0);

struct SubjectBoardPaths {
    subject_abs: PathBuf,
    subject_rel: String,
    board_abs: PathBuf,
    board_rel: String,
    subject_readonly: bool,
}

fn map_write_io_error(err: &std::io::Error, rel_path: &str) -> AppError {
    match err.kind() {
        ErrorKind::PermissionDenied => AppError::new(
            "WORKSPACE_ACCESS_DENIED",
            "Permission denied when writing brainstorm.json. Unsaved board edits preserved.",
            Some(rel_path.to_string()),
            true,
            Some("retry"),
        ),
        ErrorKind::NotFound => AppError::new(
            "PATH_NOT_FOUND",
            "Subject folder no longer exists on disk. Unsaved board edits preserved.",
            Some(rel_path.to_string()),
            true,
            Some("resolve_conflict"),
        ),
        _ => AppError::new(
            "DISK_WRITE_FAILED",
            format!("Failed to write brainstorm.json ({err}). Unsaved board edits preserved."),
            Some(rel_path.to_string()),
            true,
            Some("retry"),
        ),
    }
}

fn resolve_subject_board_paths(
    canonical_root: &Path,
    subject_relative_path: &str,
) -> Result<SubjectBoardPaths, AppError> {
    let verified_root = validate_workspace_root(canonical_root)?;
    let trimmed = subject_relative_path.trim();
    if trimmed.is_empty() {
        return Err(AppError::new(
            "INVALID_BRAINSTORM_SUBJECT",
            "Select a subject folder rather than the workspace root for brainstorm boards.",
            None,
            false,
            None,
        ));
    }

    let subject_abs = resolve_contained_path(&verified_root, trimmed)?;
    let subject_rel = relative_posix_path(&verified_root, &subject_abs)?;
    if subject_rel.is_empty()
        || subject_rel
            .split('/')
            .any(|seg| seg.starts_with('.') || seg == "node_modules" || seg == "target")
    {
        return Err(AppError::new(
            "INVALID_BRAINSTORM_SUBJECT",
            "Brainstorm boards cannot target hidden or ignored folders.",
            Some(subject_rel),
            false,
            None,
        ));
    }

    let subject_meta = fs::symlink_metadata(&subject_abs).map_err(|err| match err.kind() {
        ErrorKind::NotFound => AppError::new(
            "PATH_NOT_FOUND",
            "Subject folder does not exist on disk.",
            Some(trimmed.to_string()),
            true,
            Some("reload"),
        ),
        ErrorKind::PermissionDenied => AppError::new(
            "WORKSPACE_ACCESS_DENIED",
            "Permission denied when accessing subject folder.",
            Some(trimmed.to_string()),
            true,
            Some("retry"),
        ),
        _ => AppError::new(
            "WORKSPACE_ACCESS_DENIED",
            format!("Unable to inspect subject folder: {err}"),
            Some(trimmed.to_string()),
            true,
            Some("retry"),
        ),
    })?;

    if subject_meta.file_type().is_symlink() {
        return Err(AppError::new(
            "PATH_OUTSIDE_WORKSPACE",
            "Symbolic link folders cannot host brainstorm boards.",
            Some(trimmed.to_string()),
            false,
            None,
        ));
    }

    if !subject_meta.is_dir() {
        return Err(AppError::new(
            "INVALID_BRAINSTORM_SUBJECT",
            "Brainstorm board target must be a folder inside the workspace.",
            Some(trimmed.to_string()),
            false,
            None,
        ));
    }

    let board_rel = format!("{subject_rel}/{BRAINSTORM_FILE_NAME}");
    let board_abs = resolve_contained_path(&verified_root, &board_rel)?;

    Ok(SubjectBoardPaths {
        subject_abs,
        subject_rel,
        board_abs,
        board_rel,
        subject_readonly: subject_meta.permissions().readonly(),
    })
}

fn write_atomic_board_bytes(
    parent: &Path,
    target: &Path,
    bytes: &[u8],
    board_rel: &str,
) -> Result<(), AppError> {
    let seq = TEMP_COUNTER.fetch_add(1, Ordering::Relaxed);
    let tmp_name = format!(".praesidium.brainstorm.{}-{seq}.tmp", std::process::id());
    let tmp_path = parent.join(tmp_name);

    let write_outcome: Result<(), AppError> = (|| {
        let mut tmp_file = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&tmp_path)
            .map_err(|err| map_write_io_error(&err, board_rel))?;
        tmp_file
            .write_all(bytes)
            .map_err(|err| map_write_io_error(&err, board_rel))?;
        tmp_file
            .sync_all()
            .map_err(|err| map_write_io_error(&err, board_rel))?;
        Ok(())
    })();

    if let Err(err) = write_outcome {
        let _ = fs::remove_file(&tmp_path);
        return Err(err);
    }

    if let Err(err) = fs::rename(&tmp_path, target) {
        let _ = fs::remove_file(&tmp_path);
        return Err(map_write_io_error(&err, board_rel));
    }

    Ok(())
}

fn create_unique_corrupt_backup(
    subject_abs: &Path,
    subject_rel: &str,
    raw_bytes: &[u8],
    board_rel: &str,
) -> Result<String, AppError> {
    let epoch_secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);

    for attempt in 0..100u32 {
        let file_name = if attempt == 0 {
            format!("brainstorm.corrupt-{epoch_secs}.json")
        } else {
            let seq = TEMP_COUNTER.fetch_add(1, Ordering::Relaxed);
            format!("brainstorm.corrupt-{epoch_secs}-{seq}.json")
        };
        let backup_abs = subject_abs.join(&file_name);
        match OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&backup_abs)
        {
            Ok(mut file) => {
                if let Err(err) = file.write_all(raw_bytes).and_then(|()| file.sync_all()) {
                    drop(file);
                    let _ = fs::remove_file(&backup_abs);
                    return Err(map_write_io_error(&err, board_rel));
                }
                return Ok(format!("{subject_rel}/{file_name}"));
            }
            Err(err) if err.kind() == ErrorKind::AlreadyExists => continue,
            Err(err) => return Err(map_write_io_error(&err, board_rel)),
        }
    }

    Err(AppError::new(
        "DISK_WRITE_FAILED",
        "Unable to allocate a unique backup filename for corrupt brainstorm.json.",
        Some(board_rel.to_string()),
        true,
        Some("retry"),
    ))
}

fn serialize_board_pretty(board: &BrainstormBoard, board_rel: &str) -> Result<Vec<u8>, AppError> {
    let mut json = serde_json::to_string_pretty(board).map_err(|err| {
        AppError::new(
            "BRAINSTORM_SERIALIZE_FAILED",
            format!("Failed to serialize brainstorm board: {err}"),
            Some(board_rel.to_string()),
            true,
            Some("retry"),
        )
    })?;
    json.push('\n');
    Ok(json.into_bytes())
}

/// Safely load a subject's `brainstorm.json`, returning an empty board if missing and preserving malformed files untouched.
pub fn load_brainstorm_from_root(
    canonical_root: &Path,
    subject_relative_path: &str,
) -> Result<BrainstormDocument, AppError> {
    let paths = resolve_subject_board_paths(canonical_root, subject_relative_path)?;

    let meta = match fs::symlink_metadata(&paths.board_abs) {
        Ok(m) => m,
        Err(err) if err.kind() == ErrorKind::NotFound => {
            return Ok(BrainstormDocument {
                subject_relative_path: paths.subject_rel,
                board_relative_path: paths.board_rel,
                exists_on_disk: false,
                board: BrainstormBoard::default(),
                revision: None,
                modified_at: None,
            });
        }
        Err(err) if err.kind() == ErrorKind::PermissionDenied => {
            return Err(AppError::new(
                "WORKSPACE_ACCESS_DENIED",
                "Permission denied when inspecting brainstorm.json.",
                Some(paths.board_rel),
                true,
                Some("retry"),
            ));
        }
        Err(err) => {
            return Err(AppError::new(
                "WORKSPACE_ACCESS_DENIED",
                format!("Unable to inspect brainstorm.json: {err}"),
                Some(paths.board_rel),
                true,
                Some("retry"),
            ));
        }
    };

    if meta.file_type().is_symlink() {
        return Err(AppError::new(
            "PATH_OUTSIDE_WORKSPACE",
            "Symbolic link brainstorm.json files cannot be opened directly.",
            Some(paths.board_rel),
            false,
            None,
        ));
    }
    if !meta.is_file() {
        return Err(AppError::new(
            "BRAINSTORM_INVALID_JSON",
            "brainstorm.json path exists on disk but is not a regular file.",
            Some(paths.board_rel),
            false,
            None,
        ));
    }
    if meta.len() > MAX_BRAINSTORM_BYTES {
        return Err(AppError::new(
            "BRAINSTORM_TOO_LARGE",
            "brainstorm.json exceeds the 5 MiB safety limit.",
            Some(paths.board_rel),
            false,
            None,
        ));
    }

    let bytes = fs::read(&paths.board_abs).map_err(|err| match err.kind() {
        ErrorKind::PermissionDenied => AppError::new(
            "WORKSPACE_ACCESS_DENIED",
            "Permission denied when reading brainstorm.json.",
            Some(paths.board_rel.clone()),
            true,
            Some("retry"),
        ),
        ErrorKind::NotFound => AppError::new(
            "PATH_NOT_FOUND",
            "brainstorm.json disappeared while reading.",
            Some(paths.board_rel.clone()),
            true,
            Some("reload"),
        ),
        _ => AppError::new(
            "BRAINSTORM_READ_FAILED",
            format!("Failed to read brainstorm.json: {err}"),
            Some(paths.board_rel.clone()),
            true,
            Some("retry"),
        ),
    })?;

    let board = parse_and_validate_brainstorm_bytes(&bytes, &paths.board_rel)?;
    let revision = revision_for_bytes(&bytes);
    let modified_at = meta.modified().ok().and_then(system_time_millis);

    Ok(BrainstormDocument {
        subject_relative_path: paths.subject_rel,
        board_relative_path: paths.board_rel,
        exists_on_disk: true,
        board,
        revision: Some(revision),
        modified_at,
    })
}

/// Validate and atomically save `board` into `<subject>/brainstorm.json`, checking revision conflicts safely.
pub fn save_brainstorm_in_root(
    canonical_root: &Path,
    subject_relative_path: &str,
    board: BrainstormBoard,
    expected_revision: Option<&str>,
    allow_recreate_missing: bool,
) -> Result<SaveBrainstormResult, AppError> {
    let paths = resolve_subject_board_paths(canonical_root, subject_relative_path)?;

    if paths.subject_readonly {
        return Err(AppError::new(
            "WORKSPACE_ACCESS_DENIED",
            "Subject folder is read-only; cannot save brainstorm.json. Unsaved board edits preserved.",
            Some(paths.board_rel),
            true,
            Some("retry"),
        ));
    }

    let normalized_board = normalize_board_for_save(board, &paths.board_rel)?;

    match fs::symlink_metadata(&paths.board_abs) {
        Ok(meta) => {
            if meta.file_type().is_symlink() {
                return Err(AppError::new(
                    "PATH_OUTSIDE_WORKSPACE",
                    "Symbolic link brainstorm.json files cannot be overwritten.",
                    Some(paths.board_rel),
                    false,
                    None,
                ));
            }
            if !meta.is_file() {
                return Err(AppError::new(
                    "BRAINSTORM_INVALID_JSON",
                    "brainstorm.json target is not a regular file.",
                    Some(paths.board_rel),
                    false,
                    None,
                ));
            }
            if meta.permissions().readonly() {
                return Err(AppError::new(
                    "WORKSPACE_ACCESS_DENIED",
                    "brainstorm.json is read-only; writes are unavailable. Unsaved board edits preserved.",
                    Some(paths.board_rel),
                    true,
                    Some("retry"),
                ));
            }

            let disk_bytes = fs::read(&paths.board_abs)
                .map_err(|err| map_write_io_error(&err, &paths.board_rel))?;
            let current_rev = revision_for_bytes(&disk_bytes);

            match expected_revision {
                None => {
                    return Err(AppError::new(
                        "FILE_CONFLICT",
                        "A brainstorm.json file was created externally on disk. Inspect or reload before overwriting.",
                        Some(paths.board_rel),
                        true,
                        Some("resolve_conflict"),
                    ));
                }
                Some(exp) if exp != current_rev => {
                    return Err(AppError::new(
                        "FILE_CONFLICT",
                        "brainstorm.json changed externally on disk since it was loaded. Reload or confirm overwrite.",
                        Some(paths.board_rel),
                        true,
                        Some("resolve_conflict"),
                    ));
                }
                Some(_) => {}
            }
        }
        Err(err) if err.kind() == ErrorKind::NotFound => {
            if expected_revision.is_some() && !allow_recreate_missing {
                return Err(AppError::new(
                    "PATH_NOT_FOUND",
                    "brainstorm.json was deleted externally since it was opened. Unsaved board edits preserved.",
                    Some(paths.board_rel),
                    true,
                    Some("resolve_conflict"),
                ));
            }
        }
        Err(err) => return Err(map_write_io_error(&err, &paths.board_rel)),
    }

    let out_bytes = serialize_board_pretty(&normalized_board, &paths.board_rel)?;
    write_atomic_board_bytes(
        &paths.subject_abs,
        &paths.board_abs,
        &out_bytes,
        &paths.board_rel,
    )?;

    let new_meta = fs::symlink_metadata(&paths.board_abs).ok();
    let modified_at = new_meta
        .and_then(|m| m.modified().ok())
        .and_then(system_time_millis);
    let revision = revision_for_bytes(&out_bytes);

    Ok(SaveBrainstormResult {
        subject_relative_path: paths.subject_rel,
        board_relative_path: paths.board_rel,
        board: normalized_board,
        revision,
        modified_at,
    })
}

/// Explicitly back up an invalid/duplicate-ID `brainstorm.json` first and then replace with a clean or repaired v1 board (`E-16`, `E-18`).
/// Refuses to rewrite `BRAINSTORM_SCHEMA_UNSUPPORTED` (`E-17`).
pub fn recover_brainstorm_in_root(
    canonical_root: &Path,
    subject_relative_path: &str,
    mode: BrainstormRecoveryMode,
) -> Result<RecoverBrainstormResult, AppError> {
    let paths = resolve_subject_board_paths(canonical_root, subject_relative_path)?;

    if paths.subject_readonly {
        return Err(AppError::new(
            "WORKSPACE_ACCESS_DENIED",
            "Subject folder is read-only; cannot back up or recover brainstorm.json.",
            Some(paths.board_rel),
            true,
            Some("retry"),
        ));
    }

    let meta = fs::symlink_metadata(&paths.board_abs).map_err(|err| match err.kind() {
        ErrorKind::NotFound => AppError::new(
            "PATH_NOT_FOUND",
            "brainstorm.json does not exist on disk to recover.",
            Some(paths.board_rel.clone()),
            true,
            Some("reload"),
        ),
        _ => map_write_io_error(&err, &paths.board_rel),
    })?;

    if meta.file_type().is_symlink() {
        return Err(AppError::new(
            "PATH_OUTSIDE_WORKSPACE",
            "Symbolic link brainstorm.json files cannot be recovered.",
            Some(paths.board_rel),
            false,
            None,
        ));
    }
    if !meta.is_file() {
        return Err(AppError::new(
            "BRAINSTORM_INVALID_JSON",
            "brainstorm.json path is not a regular file.",
            Some(paths.board_rel),
            false,
            None,
        ));
    }
    if meta.permissions().readonly() {
        return Err(AppError::new(
            "WORKSPACE_ACCESS_DENIED",
            "brainstorm.json is read-only; cannot replace file after backup.",
            Some(paths.board_rel),
            true,
            Some("retry"),
        ));
    }
    if meta.len() > MAX_BRAINSTORM_BYTES {
        return Err(AppError::new(
            "BRAINSTORM_TOO_LARGE",
            "brainstorm.json exceeds the 5 MiB safety limit.",
            Some(paths.board_rel),
            false,
            None,
        ));
    }

    let raw_bytes =
        fs::read(&paths.board_abs).map_err(|err| map_write_io_error(&err, &paths.board_rel))?;

    match parse_and_validate_brainstorm_bytes(&raw_bytes, &paths.board_rel) {
        Ok(_) => {
            return Err(AppError::new(
                "BRAINSTORM_ALREADY_VALID",
                "brainstorm.json is already valid; reload the board instead of resetting.",
                Some(paths.board_rel),
                true,
                Some("reload"),
            ));
        }
        Err(err) if err.code == "BRAINSTORM_SCHEMA_UNSUPPORTED" => {
            return Err(err);
        }
        Err(_) => {}
    }

    let replacement_board = match mode {
        BrainstormRecoveryMode::BackupAndReset => BrainstormBoard::default(),
        BrainstormRecoveryMode::BackupAndRepairDuplicates => {
            let repaired = repair_duplicate_card_ids(&raw_bytes, &paths.board_rel)?;
            normalize_board_for_save(repaired, &paths.board_rel)?
        }
    };

    let backup_relative_path = create_unique_corrupt_backup(
        &paths.subject_abs,
        &paths.subject_rel,
        &raw_bytes,
        &paths.board_rel,
    )?;

    let out_bytes = serialize_board_pretty(&replacement_board, &paths.board_rel)?;
    write_atomic_board_bytes(
        &paths.subject_abs,
        &paths.board_abs,
        &out_bytes,
        &paths.board_rel,
    )?;

    let new_meta = fs::symlink_metadata(&paths.board_abs).ok();
    let modified_at = new_meta
        .and_then(|m| m.modified().ok())
        .and_then(system_time_millis);
    let revision = revision_for_bytes(&out_bytes);

    Ok(RecoverBrainstormResult {
        backup_relative_path,
        document: BrainstormDocument {
            subject_relative_path: paths.subject_rel,
            board_relative_path: paths.board_rel,
            exists_on_disk: true,
            board: replacement_board,
            revision: Some(revision),
            modified_at,
        },
    })
}

fn now_utc_rfc3339() -> String {
    let total_secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let days = (total_secs / 86_400) as i64;
    let day_secs = total_secs % 86_400;
    let hour = day_secs / 3_600;
    let minute = (day_secs % 3_600) / 60;
    let second = day_secs % 60;

    // Howard Hinnant civil-from-days algorithm in pure Rust (zero external time crate).
    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64;
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let y = (yoe as i64) + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let day = doy - (153 * mp + 2) / 5 + 1;
    let month = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = if month <= 2 { y + 1 } else { y };

    format!("{year:04}-{month:02}-{day:02}T{hour:02}:{minute:02}:{second:02}Z")
}

/// Promote a brainstorm card into a collision-safe Markdown note, move the card to `Done`,
/// and record `promotedNotePath` idempotently (`F-06`, `D-020`, `E-19`, `E-20`).
pub fn promote_card_in_root(
    canonical_root: &Path,
    input: PromoteCardInput,
) -> Result<PromoteCardResult, AppError> {
    let verified_root = validate_workspace_root(canonical_root)?;
    let paths = resolve_subject_board_paths(&verified_root, &input.subject_relative_path)?;

    if paths.subject_readonly {
        return Err(AppError::new(
            "WORKSPACE_ACCESS_DENIED",
            "Subject folder is read-only; cannot update brainstorm.json during promotion.",
            Some(paths.board_rel),
            true,
            Some("retry"),
        ));
    }

    let board_doc = load_brainstorm_from_root(&verified_root, &input.subject_relative_path)?;

    if board_doc.exists_on_disk {
        let board_meta = fs::symlink_metadata(&paths.board_abs)
            .map_err(|err| map_write_io_error(&err, &paths.board_rel))?;
        if board_meta.permissions().readonly() {
            return Err(AppError::new(
                "WORKSPACE_ACCESS_DENIED",
                "brainstorm.json is read-only; cannot record card promotion.",
                Some(paths.board_rel),
                true,
                Some("retry"),
            ));
        }
    }

    let card_index = board_doc
        .board
        .cards
        .iter()
        .position(|c| c.id == input.card_id)
        .ok_or_else(|| {
            AppError::new(
                "BRAINSTORM_CARD_NOT_FOUND",
                format!(
                    "Brainstorm card `{}` no longer exists on this board.",
                    input.card_id
                ),
                Some(paths.board_rel.clone()),
                true,
                Some("reload"),
            )
        })?;

    // Idempotent retry check: if `promotedNotePath` is already recorded and that note exists on disk,
    // return cleanly without creating a duplicate note (`E-20`, `PR-036`).
    if let Some(existing_rel) = board_doc.board.cards[card_index].promoted_note_path.clone() {
        let existing_abs = resolve_contained_path(&verified_root, &existing_rel)?;
        match fs::symlink_metadata(&existing_abs) {
            Ok(meta) if !meta.file_type().is_symlink() && meta.is_file() => {
                return Ok(PromoteCardResult {
                    already_promoted: true,
                    note_node_id: format!("note:{existing_rel}"),
                    note_relative_path: existing_rel,
                    created_note: None,
                    document: board_doc,
                });
            }
            Ok(_) => {
                return Err(AppError::new(
                    "PATH_OUTSIDE_WORKSPACE",
                    "Recorded promoted note path is not a regular contained Markdown file.",
                    Some(existing_rel),
                    false,
                    None,
                ));
            }
            Err(err) if err.kind() == ErrorKind::NotFound => {
                // Previously promoted note was removed externally; fall through to revision check
                // and collision-safe re-promotion to the user-specified title/folder.
            }
            Err(err) => {
                return Err(AppError::new(
                    "WORKSPACE_ACCESS_DENIED",
                    format!("Unable to verify previously promoted note: {err}"),
                    Some(existing_rel),
                    true,
                    Some("retry"),
                ));
            }
        }
    }

    // Verify expected board revision before touching disk so stale concurrent board edits fail cleanly.
    if input.expected_board_revision.as_deref() != board_doc.revision.as_deref() {
        return Err(AppError::new(
            "FILE_CONFLICT",
            "brainstorm.json changed externally on disk. Reload the board before promoting.",
            Some(paths.board_rel),
            true,
            Some("resolve_conflict"),
        ));
    }

    // Create the Markdown note collision-safely (`FILE_ALREADY_EXISTS` if destination exists, `E-19`).
    let created = create_note_in_root(
        &verified_root,
        &input.destination_folder_relative_path,
        &input.title,
        &input.content,
    )?;

    let mut next_board = board_doc.board.clone();
    let max_done_order = next_board
        .cards
        .iter()
        .filter(|c| c.column == BrainstormColumn::Done && c.id != input.card_id)
        .map(|c| c.order)
        .fold(-1.0_f64, f64::max);

    let now_ts = now_utc_rfc3339();
    let valid_ts = if is_valid_rfc3339_timestamp(&now_ts) {
        now_ts
    } else {
        "1970-01-01T00:00:00Z".to_string()
    };

    if let Some(card) = next_board.cards.get_mut(card_index) {
        if card.column != BrainstormColumn::Done {
            card.column = BrainstormColumn::Done;
            card.order = max_done_order + 1.0;
        }
        card.promoted_note_path = Some(created.document.relative_path.clone());
        card.updated_at = valid_ts;
    }

    let save_res = match save_brainstorm_in_root(
        &verified_root,
        &input.subject_relative_path,
        next_board,
        board_doc.revision.as_deref(),
        false,
    ) {
        Ok(res) => res,
        Err(err) => {
            // Roll back the brand-new note we exclusively created so partial failures never leave orphan files.
            let created_abs = verified_root.join(&created.document.relative_path);
            let _ = fs::remove_file(created_abs);
            return Err(err);
        }
    };

    Ok(PromoteCardResult {
        already_promoted: false,
        note_relative_path: created.document.relative_path.clone(),
        note_node_id: created.node_id.clone(),
        created_note: Some(created),
        document: BrainstormDocument {
            subject_relative_path: save_res.subject_relative_path,
            board_relative_path: save_res.board_relative_path,
            exists_on_disk: true,
            board: save_res.board,
            revision: Some(save_res.revision),
            modified_at: save_res.modified_at,
        },
    })
}
