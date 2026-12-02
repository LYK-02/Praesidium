use std::collections::{BTreeMap, BTreeSet, VecDeque};
use std::fs::{self, OpenOptions};
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};

use crate::brainstorm::models::{
    BrainstormBoard, BrainstormCard, BrainstormColumn, BRAINSTORM_FILE_NAME, MAX_BRAINSTORM_BYTES,
};
use crate::brainstorm::validator::parse_and_validate_brainstorm_bytes;
use crate::error::AppError;
use crate::export::models::{
    ExportDestinationSelection, ExportFileSection, ExportIncludedFile, ExportSubjectInput,
    ExportSubjectResult, SubjectExportPreview, SubjectExportPreviewInput,
};
use crate::notes::service::{read_note_from_root, sanitize_note_title};
use crate::wikilinks::models::LinkResolutionStatus;
use crate::workspace::models::{ScanWarning, WorkspaceDescriptor};
use crate::workspace::path_safety::{
    relative_posix_path, resolve_contained_path, validate_workspace_root,
};
use crate::workspace::scanner::{
    is_ignored_name, is_markdown_file, scan_workspace_root, MAX_SCAN_DEPTH,
};

static EXPORT_TEMP_COUNTER: AtomicU64 = AtomicU64::new(0);

struct SubjectExportDir {
    subject_abs: PathBuf,
    subject_rel: String,
    subject_name: String,
}

struct PendingSubjectDir {
    abs_path: PathBuf,
    depth: usize,
}

fn validate_subject_dir(
    canonical_root: &Path,
    subject_relative_path: &str,
) -> Result<SubjectExportDir, AppError> {
    let verified_root = validate_workspace_root(canonical_root)?;
    let trimmed = subject_relative_path.trim();
    if trimmed.is_empty() {
        return Err(AppError::new(
            "INVALID_EXPORT_SUBJECT",
            "Select a subject folder rather than the workspace root to export.",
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
            "INVALID_EXPORT_SUBJECT",
            "Subject export cannot target hidden or ignored folders.",
            Some(subject_rel),
            false,
            None,
        ));
    }

    let meta = fs::symlink_metadata(&subject_abs).map_err(|err| match err.kind() {
        ErrorKind::NotFound => AppError::new(
            "PATH_NOT_FOUND",
            "Selected subject folder does not exist on disk.",
            Some(subject_rel.clone()),
            true,
            Some("reload"),
        ),
        ErrorKind::PermissionDenied => AppError::new(
            "WORKSPACE_ACCESS_DENIED",
            "Permission denied when accessing the subject folder.",
            Some(subject_rel.clone()),
            true,
            Some("retry"),
        ),
        _ => AppError::new(
            "WORKSPACE_ACCESS_DENIED",
            format!("Unable to inspect subject folder: {err}"),
            Some(subject_rel.clone()),
            true,
            Some("retry"),
        ),
    })?;

    if meta.file_type().is_symlink() {
        return Err(AppError::new(
            "PATH_OUTSIDE_WORKSPACE",
            "Symbolic link folders cannot be exported directly.",
            Some(subject_rel),
            false,
            None,
        ));
    }
    if !meta.is_dir() {
        return Err(AppError::new(
            "INVALID_EXPORT_SUBJECT",
            "Export target must be a workspace directory.",
            Some(subject_rel),
            false,
            None,
        ));
    }

    let subject_name = subject_abs
        .file_name()
        .and_then(|s| s.to_str())
        .filter(|s| !s.is_empty())
        .unwrap_or(&subject_rel)
        .to_string();

    Ok(SubjectExportDir {
        subject_abs,
        subject_rel,
        subject_name,
    })
}

pub fn suggested_export_file_name(subject_name: &str) -> String {
    match sanitize_note_title(&format!("{subject_name}-export")) {
        Ok((_, file_name)) => file_name,
        Err(_) => "subject-export.md".to_string(),
    }
}

fn is_under_subject_folder(rel_path: &str, subject_rel: &str) -> bool {
    rel_path == subject_rel || rel_path.starts_with(&format!("{subject_rel}/"))
}

struct CollectedSubjectNotes {
    notes: Vec<(String, String)>,
    warnings: Vec<ScanWarning>,
}

fn collect_subject_notes(verified_root: &Path, subject_abs: &Path) -> CollectedSubjectNotes {
    let mut notes = Vec::new();
    let mut warnings = Vec::new();
    let mut queue = VecDeque::new();
    queue.push_back(PendingSubjectDir {
        abs_path: subject_abs.to_path_buf(),
        depth: 0,
    });

    while let Some(current) = queue.pop_front() {
        let entries_iter = match fs::read_dir(&current.abs_path) {
            Ok(iter) => iter,
            Err(err) => {
                let rel = relative_posix_path(verified_root, &current.abs_path).ok();
                let code = if err.kind() == ErrorKind::PermissionDenied {
                    "CHILD_ACCESS_DENIED"
                } else {
                    "CHILD_READ_FAILED"
                };
                warnings.push(ScanWarning {
                    code: code.to_string(),
                    message: format!("Skipped unreadable subfolder during export: {err}"),
                    relative_path: rel,
                });
                continue;
            }
        };

        let mut named_entries: Vec<(String, PathBuf)> = Vec::new();
        for entry_res in entries_iter {
            let Ok(entry) = entry_res else {
                continue;
            };
            let os_name = entry.file_name();
            let Some(name) = os_name.to_str() else {
                continue;
            };
            named_entries.push((name.to_string(), entry.path()));
        }

        named_entries
            .sort_by(|(a, _), (b, _)| a.to_lowercase().cmp(&b.to_lowercase()).then(a.cmp(b)));

        for (name, abs_path) in named_entries {
            if name.starts_with('.') {
                continue;
            }
            let Ok(meta) = fs::symlink_metadata(&abs_path) else {
                continue;
            };
            let Ok(rel_path) = relative_posix_path(verified_root, &abs_path) else {
                continue;
            };

            if meta.file_type().is_symlink() {
                warnings.push(ScanWarning {
                    code: "SYMLINK_SKIPPED".to_string(),
                    message: "Skipped symbolic link while collecting subject export notes."
                        .to_string(),
                    relative_path: Some(rel_path),
                });
                continue;
            }

            if meta.is_dir() {
                if is_ignored_name(&name, true) {
                    continue;
                }
                if current.depth >= MAX_SCAN_DEPTH {
                    warnings.push(ScanWarning {
                        code: "DEPTH_LIMIT_REACHED".to_string(),
                        message: format!(
                            "Skipped subfolder beyond maximum scan depth ({MAX_SCAN_DEPTH})."
                        ),
                        relative_path: Some(rel_path),
                    });
                    continue;
                }
                queue.push_back(PendingSubjectDir {
                    abs_path,
                    depth: current.depth + 1,
                });
            } else if meta.is_file() && is_markdown_file(&abs_path, &name) {
                let title = abs_path
                    .file_stem()
                    .and_then(|s| s.to_str())
                    .unwrap_or(&name)
                    .to_string();
                notes.push((rel_path, title));
            }
        }
    }

    notes.sort_by(|(a_rel, _), (b_rel, _)| {
        a_rel
            .to_lowercase()
            .cmp(&b_rel.to_lowercase())
            .then(a_rel.cmp(b_rel))
    });

    CollectedSubjectNotes { notes, warnings }
}

fn load_optional_brainstorm_for_export(
    subject_abs: &Path,
    subject_rel: &str,
) -> (Option<BrainstormBoard>, Vec<ScanWarning>) {
    let board_abs = subject_abs.join(BRAINSTORM_FILE_NAME);
    let board_rel = format!("{subject_rel}/{BRAINSTORM_FILE_NAME}");
    let mut warnings = Vec::new();

    match fs::symlink_metadata(&board_abs) {
        Ok(meta) => {
            if meta.file_type().is_symlink() {
                warnings.push(ScanWarning {
                    code: "PATH_OUTSIDE_WORKSPACE".to_string(),
                    message: "Skipped symbolic link brainstorm.json during subject export."
                        .to_string(),
                    relative_path: Some(board_rel),
                });
                return (None, warnings);
            }
            if !meta.is_file() {
                return (None, warnings);
            }
            if meta.len() > MAX_BRAINSTORM_BYTES {
                warnings.push(ScanWarning {
                    code: "BRAINSTORM_TOO_LARGE".to_string(),
                    message: "Skipped oversized brainstorm.json during export.".to_string(),
                    relative_path: Some(board_rel),
                });
                return (None, warnings);
            }
            match fs::read(&board_abs) {
                Ok(bytes) => match parse_and_validate_brainstorm_bytes(&bytes, &board_rel) {
                    Ok(board) => (Some(board), warnings),
                    Err(err) => {
                        warnings.push(ScanWarning {
                            code: err.code,
                            message: err.message,
                            relative_path: Some(board_rel),
                        });
                        (None, warnings)
                    }
                },
                Err(err) => {
                    warnings.push(ScanWarning {
                        code: "CHILD_ACCESS_DENIED".to_string(),
                        message: format!("Unable to read brainstorm.json for export: {err}"),
                        relative_path: Some(board_rel),
                    });
                    (None, warnings)
                }
            }
        }
        Err(err) if err.kind() == ErrorKind::NotFound => (None, warnings),
        Err(err) => {
            warnings.push(ScanWarning {
                code: "CHILD_ACCESS_DENIED".to_string(),
                message: format!("Unable to inspect brainstorm.json during export: {err}"),
                relative_path: Some(board_rel),
            });
            (None, warnings)
        }
    }
}

struct CollectedExportPlan {
    subject_rel: String,
    subject_name: String,
    suggested_file_name: String,
    files: Vec<ExportIncludedFile>,
    brainstorm_board: Option<BrainstormBoard>,
    warnings: Vec<ScanWarning>,
}

fn build_export_plan(
    canonical_root: &Path,
    subject_relative_path: &str,
    include_linked_notes: bool,
    include_brainstorm: bool,
) -> Result<CollectedExportPlan, AppError> {
    let verified_root = validate_workspace_root(canonical_root)?;
    let subject = validate_subject_dir(&verified_root, subject_relative_path)?;
    let collected = collect_subject_notes(&verified_root, &subject.subject_abs);
    let subject_notes = collected.notes;
    let mut warnings = collected.warnings;

    let mut files: Vec<ExportIncludedFile> = subject_notes
        .iter()
        .map(|(relative_path, title)| ExportIncludedFile {
            relative_path: relative_path.clone(),
            title: title.clone(),
            section: ExportFileSection::SubjectNote,
            linked_from: Vec::new(),
        })
        .collect();

    if include_linked_notes && !subject_notes.is_empty() {
        let subject_set: BTreeSet<String> =
            subject_notes.iter().map(|(rel, _)| rel.clone()).collect();
        let scan = scan_workspace_root(&verified_root, "", "", &mut |_, _| {})?;
        let mut external_sources: BTreeMap<String, (String, BTreeSet<String>)> = BTreeMap::new();

        for link in scan.wikilinks {
            if link.status != LinkResolutionStatus::Resolved {
                continue;
            }
            if !subject_set.contains(&link.source_relative_path) {
                continue;
            }
            let Some(target_rel) = link.target_relative_path else {
                continue;
            };
            if subject_set.contains(&target_rel)
                || is_under_subject_folder(&target_rel, &subject.subject_rel)
            {
                continue;
            }
            let target_title = link.target_title.unwrap_or_else(|| {
                Path::new(&target_rel)
                    .file_stem()
                    .and_then(|s| s.to_str())
                    .unwrap_or("Note")
                    .to_string()
            });
            let entry = external_sources
                .entry(target_rel)
                .or_insert_with(|| (target_title, BTreeSet::new()));
            entry.1.insert(link.source_relative_path);
        }

        let mut external_entries: Vec<(String, String, Vec<String>)> = external_sources
            .into_iter()
            .map(|(rel, (title, sources))| (rel, title, sources.into_iter().collect()))
            .collect();
        external_entries.sort_by(|(a_rel, _, _), (b_rel, _, _)| {
            a_rel
                .to_lowercase()
                .cmp(&b_rel.to_lowercase())
                .then(a_rel.cmp(b_rel))
        });

        for (relative_path, title, linked_from) in external_entries {
            files.push(ExportIncludedFile {
                relative_path,
                title,
                section: ExportFileSection::LinkedExternalNote,
                linked_from,
            });
        }
    }

    let brainstorm_board = if include_brainstorm {
        let (board_opt, board_warnings) =
            load_optional_brainstorm_for_export(&subject.subject_abs, &subject.subject_rel);
        warnings.extend(board_warnings);
        board_opt
    } else {
        None
    };

    Ok(CollectedExportPlan {
        subject_rel: subject.subject_rel,
        subject_name: subject.subject_name.clone(),
        suggested_file_name: suggested_export_file_name(&subject.subject_name),
        files,
        brainstorm_board,
        warnings,
    })
}

/// Preview eligible files and inclusion counts for a subject export without writing anything.
pub fn preview_subject_export_in_root(
    canonical_root: &Path,
    input: &SubjectExportPreviewInput,
) -> Result<SubjectExportPreview, AppError> {
    let plan = build_export_plan(
        canonical_root,
        &input.subject_relative_path,
        input.include_linked_notes,
        input.include_brainstorm,
    )?;

    let (has_brainstorm_board, brainstorm_card_count) = match &plan.brainstorm_board {
        Some(board) => (true, board.cards.len()),
        None => (false, 0),
    };

    Ok(SubjectExportPreview {
        subject_relative_path: plan.subject_rel,
        subject_name: plan.subject_name,
        suggested_file_name: plan.suggested_file_name,
        files: plan.files,
        has_brainstorm_board,
        brainstorm_card_count,
        warnings: plan.warnings,
    })
}

/// Non-destructively inspect a user-chosen export file destination before writing (`E-25`).
pub fn inspect_export_destination(
    workspace: &WorkspaceDescriptor,
    raw_destination: &Path,
) -> Result<ExportDestinationSelection, AppError> {
    let normalized = normalize_picker_markdown_path(raw_destination);
    let display = normalized.to_string_lossy().to_string();
    let verified_root = validate_workspace_root(Path::new(&workspace.root_path))?;

    let already_exists = match fs::symlink_metadata(&normalized) {
        Ok(meta) => {
            if meta.file_type().is_symlink() {
                return Err(AppError::new(
                    "EXPORT_UNSAFE_DESTINATION",
                    "Export destination cannot be a symbolic link.",
                    Some(display),
                    false,
                    None,
                ));
            }
            if !meta.is_file() {
                return Err(AppError::new(
                    "INVALID_EXPORT_TARGET",
                    "Export destination cannot point to an existing directory.",
                    Some(display),
                    true,
                    None,
                ));
            }
            true
        }
        Err(err) if err.kind() == ErrorKind::NotFound => false,
        Err(err) => {
            return Err(AppError::new(
                "WORKSPACE_ACCESS_DENIED",
                format!("Unable to inspect export destination: {err}"),
                Some(display),
                true,
                Some("retry"),
            ));
        }
    };

    let inside_workspace = normalized
        .parent()
        .and_then(|parent| fs::canonicalize(parent).ok())
        .is_some_and(|canon_parent| canon_parent.starts_with(&verified_root));

    Ok(ExportDestinationSelection {
        destination_path: display,
        already_exists,
        inside_workspace,
    })
}

fn normalize_picker_markdown_path(raw_path: &Path) -> PathBuf {
    let has_md = raw_path
        .extension()
        .and_then(|ext| ext.to_str())
        .is_some_and(|ext| ext.eq_ignore_ascii_case("md"));
    if has_md {
        raw_path.to_path_buf()
    } else {
        let mut os = raw_path.as_os_str().to_os_string();
        os.push(".md");
        PathBuf::from(os)
    }
}

fn validate_export_destination_for_write(
    verified_root: &Path,
    raw_destination: &str,
    protected_rel_paths: &BTreeSet<String>,
    allow_overwrite: bool,
) -> Result<(PathBuf, PathBuf, String), AppError> {
    let trimmed = raw_destination.trim();
    if trimmed.is_empty() || trimmed.contains('\0') {
        return Err(AppError::new(
            "INVALID_EXPORT_TARGET",
            "Choose a valid export file destination.",
            None,
            true,
            None,
        ));
    }

    let dest_path = PathBuf::from(trimmed);
    let is_md = dest_path
        .extension()
        .and_then(|ext| ext.to_str())
        .is_some_and(|ext| ext.eq_ignore_ascii_case("md"));
    if !is_md {
        return Err(AppError::new(
            "INVALID_EXPORT_TARGET",
            "Subject export files must end with `.md`.",
            Some(trimmed.to_string()),
            true,
            None,
        ));
    }

    let file_name = dest_path
        .file_name()
        .and_then(|s| s.to_str())
        .filter(|s| !s.is_empty() && !s.starts_with('.'))
        .ok_or_else(|| {
            AppError::new(
                "INVALID_EXPORT_TARGET",
                "Export filename cannot be empty or hidden.",
                Some(trimmed.to_string()),
                true,
                None,
            )
        })?
        .to_string();

    let parent = dest_path.parent().ok_or_else(|| {
        AppError::new(
            "INVALID_EXPORT_TARGET",
            "Export destination must include a parent directory.",
            Some(trimmed.to_string()),
            true,
            None,
        )
    })?;

    let parent_meta = fs::symlink_metadata(parent).map_err(|err| match err.kind() {
        ErrorKind::NotFound => AppError::new(
            "PATH_NOT_FOUND",
            "Export destination directory does not exist.",
            Some(trimmed.to_string()),
            true,
            None,
        ),
        ErrorKind::PermissionDenied => AppError::new(
            "WORKSPACE_ACCESS_DENIED",
            "Permission denied accessing export destination directory.",
            Some(trimmed.to_string()),
            true,
            Some("retry"),
        ),
        _ => AppError::new(
            "DISK_WRITE_FAILED",
            format!("Unable to inspect export directory: {err}"),
            Some(trimmed.to_string()),
            true,
            Some("retry"),
        ),
    })?;

    if parent_meta.file_type().is_symlink() {
        return Err(AppError::new(
            "EXPORT_UNSAFE_DESTINATION",
            "Export destination folder cannot be a symbolic link.",
            Some(trimmed.to_string()),
            false,
            None,
        ));
    }
    if !parent_meta.is_dir() {
        return Err(AppError::new(
            "INVALID_EXPORT_TARGET",
            "Export parent path is not a directory.",
            Some(trimmed.to_string()),
            true,
            None,
        ));
    }
    if parent_meta.permissions().readonly() {
        return Err(AppError::new(
            "WORKSPACE_ACCESS_DENIED",
            "Export destination directory is read-only; source workspace files remain untouched.",
            Some(trimmed.to_string()),
            true,
            Some("retry"),
        ));
    }

    let canon_parent = fs::canonicalize(parent).map_err(|err| {
        AppError::new(
            "DISK_WRITE_FAILED",
            format!("Unable to resolve export directory: {err}"),
            Some(trimmed.to_string()),
            true,
            Some("retry"),
        )
    })?;
    let safe_dest = canon_parent.join(&file_name);
    let safe_display = safe_dest.to_string_lossy().to_string();

    if let Ok(rel_inside) = relative_posix_path(verified_root, &safe_dest) {
        if protected_rel_paths.contains(&rel_inside) {
            return Err(AppError::new(
                "EXPORT_SOURCE_CONFLICT",
                "Export destination cannot overwrite one of the included workspace source notes.",
                Some(safe_display),
                true,
                None,
            ));
        }
        if safe_dest
            .file_name()
            .and_then(|s| s.to_str())
            .is_some_and(|name| name == BRAINSTORM_FILE_NAME)
        {
            return Err(AppError::new(
                "EXPORT_SOURCE_CONFLICT",
                "Export destination cannot overwrite a brainstorm.json file.",
                Some(safe_display),
                true,
                None,
            ));
        }
    }

    match fs::symlink_metadata(&safe_dest) {
        Ok(meta) => {
            if meta.file_type().is_symlink() {
                return Err(AppError::new(
                    "EXPORT_UNSAFE_DESTINATION",
                    "Export destination cannot be a symbolic link.",
                    Some(safe_display),
                    false,
                    None,
                ));
            }
            if !meta.is_file() {
                return Err(AppError::new(
                    "INVALID_EXPORT_TARGET",
                    "Export destination points to a directory rather than a Markdown file.",
                    Some(safe_display),
                    true,
                    None,
                ));
            }
            if meta.permissions().readonly() {
                return Err(AppError::new(
                    "WORKSPACE_ACCESS_DENIED",
                    "Export destination file is read-only.",
                    Some(safe_display),
                    true,
                    Some("retry"),
                ));
            }
            if !allow_overwrite {
                return Err(AppError::new(
                    "FILE_ALREADY_EXISTS",
                    "Export destination already exists. Confirm overwrite before replacing it.",
                    Some(safe_display),
                    true,
                    Some("confirm_overwrite"),
                ));
            }
        }
        Err(err) if err.kind() == ErrorKind::NotFound => {}
        Err(err) => {
            return Err(AppError::new(
                "DISK_WRITE_FAILED",
                format!("Unable to inspect export destination: {err}"),
                Some(safe_display),
                true,
                Some("retry"),
            ));
        }
    }

    Ok((canon_parent, safe_dest, safe_display))
}

fn column_heading(column: BrainstormColumn) -> &'static str {
    match column {
        BrainstormColumn::Raw => "Raw",
        BrainstormColumn::Exploring => "Exploring",
        BrainstormColumn::Decided => "Decided",
        BrainstormColumn::Done => "Done",
    }
}

fn compose_merged_markdown(
    workspace_name: &str,
    plan: &CollectedExportPlan,
    loaded_subject_notes: &[(&ExportIncludedFile, String)],
    loaded_external_notes: &[(&ExportIncludedFile, String)],
) -> String {
    let mut out = String::new();
    let total_notes = loaded_subject_notes.len() + loaded_external_notes.len();

    out.push_str(&format!("# {} — Subject Export\n\n", plan.subject_name));
    out.push_str(&format!("- Workspace: `{workspace_name}`\n"));
    out.push_str(&format!("- Subject path: `{}`\n", plan.subject_rel));
    out.push_str(&format!("- Included notes: {total_notes}\n\n"));

    if !loaded_subject_notes.is_empty() || !loaded_external_notes.is_empty() {
        out.push_str("## Contents\n\n");
        for (meta, _) in loaded_subject_notes {
            out.push_str(&format!("- {} (`{}`)\n", meta.title, meta.relative_path));
        }
        for (meta, _) in loaded_external_notes {
            out.push_str(&format!(
                "- {} (`{}` — linked external)\n",
                meta.title, meta.relative_path
            ));
        }
        out.push('\n');
    }

    for (meta, body) in loaded_subject_notes {
        out.push_str("---\n\n");
        out.push_str(&format!("## {}\n\n", meta.title));
        out.push_str(&format!("> Source: `{}`\n\n", meta.relative_path));
        let trimmed_body = body.trim_end_matches(['\r', '\n']);
        if !trimmed_body.is_empty() {
            out.push_str(trimmed_body);
            out.push_str("\n\n");
        }
    }

    if !loaded_external_notes.is_empty() {
        out.push_str("---\n\n");
        out.push_str("## Linked External Notes\n\n");
        for (meta, body) in loaded_external_notes {
            out.push_str(&format!("### {}\n\n", meta.title));
            out.push_str(&format!("> Source: `{}`", meta.relative_path));
            if !meta.linked_from.is_empty() {
                out.push_str(&format!(
                    " · Linked from `{}`",
                    meta.linked_from.join("`, `")
                ));
            }
            out.push_str("\n\n");
            let trimmed_body = body.trim_end_matches(['\r', '\n']);
            if !trimmed_body.is_empty() {
                out.push_str(trimmed_body);
                out.push_str("\n\n");
            }
        }
    }

    if let Some(board) = &plan.brainstorm_board {
        out.push_str("---\n\n");
        out.push_str("## Brainstorm Board\n\n");
        for col in [
            BrainstormColumn::Raw,
            BrainstormColumn::Exploring,
            BrainstormColumn::Decided,
            BrainstormColumn::Done,
        ] {
            let mut cards: Vec<&BrainstormCard> =
                board.cards.iter().filter(|c| c.column == col).collect();
            cards.sort_by(|a, b| a.order.total_cmp(&b.order).then(a.id.cmp(&b.id)));
            out.push_str(&format!("### {}\n\n", column_heading(col)));
            if cards.is_empty() {
                out.push_str("- _No cards_\n\n");
                continue;
            }
            for card in cards {
                let single_line = card.text.replace('\n', " / ");
                out.push_str(&format!("- {single_line}"));
                if !card.tags.is_empty() {
                    out.push_str(&format!(" (`#{}`)", card.tags.join("`, `#")));
                }
                if let Some(promoted) = &card.promoted_note_path {
                    out.push_str(&format!(" -> `{promoted}`"));
                }
                out.push('\n');
            }
            out.push('\n');
        }
    }

    out
}

fn write_export_atomically(
    parent_dir: &Path,
    dest_path: &Path,
    dest_display: &str,
    markdown: &str,
) -> Result<(), AppError> {
    let seq = EXPORT_TEMP_COUNTER.fetch_add(1, Ordering::Relaxed);
    let stem = dest_path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("subject");
    let tmp_name = format!(".praesidium-export.{stem}.{}-{seq}.tmp", std::process::id());
    let tmp_path = parent_dir.join(tmp_name);

    let write_outcome: Result<(), AppError> = (|| {
        let mut file = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&tmp_path)
            .map_err(|err| {
                AppError::new(
                    "DISK_WRITE_FAILED",
                    format!("Failed to create temporary export file: {err}"),
                    Some(dest_display.to_string()),
                    true,
                    Some("retry"),
                )
            })?;
        file.write_all(markdown.as_bytes()).map_err(|err| {
            AppError::new(
                "DISK_WRITE_FAILED",
                format!("Failed to write export data: {err}"),
                Some(dest_display.to_string()),
                true,
                Some("retry"),
            )
        })?;
        file.sync_all().map_err(|err| {
            AppError::new(
                "DISK_WRITE_FAILED",
                format!("Failed to flush export file to disk: {err}"),
                Some(dest_display.to_string()),
                true,
                Some("retry"),
            )
        })?;
        Ok(())
    })();

    if let Err(err) = write_outcome {
        let _ = fs::remove_file(&tmp_path);
        return Err(err);
    }

    if let Err(err) = fs::rename(&tmp_path, dest_path) {
        let _ = fs::remove_file(&tmp_path);
        return Err(AppError::new(
            "DISK_WRITE_FAILED",
            format!("Failed to finalize export file on disk: {err}"),
            Some(dest_display.to_string()),
            true,
            Some("retry"),
        ));
    }

    Ok(())
}

/// Export a subject's deterministic Markdown notes (and optional external links/board) atomically (`D-022`, `E-25`, `E-26`).
pub fn export_subject_in_root(
    canonical_root: &Path,
    workspace_name: &str,
    input: &ExportSubjectInput,
) -> Result<ExportSubjectResult, AppError> {
    let verified_root = validate_workspace_root(canonical_root)?;
    let plan = build_export_plan(
        &verified_root,
        &input.subject_relative_path,
        input.include_linked_notes,
        input.include_brainstorm,
    )?;

    let board_card_count = plan
        .brainstorm_board
        .as_ref()
        .map_or(0, |board| board.cards.len());
    if plan.files.is_empty() && board_card_count == 0 {
        return Err(AppError::new(
            "EXPORT_EMPTY_SUBJECT",
            "Selected subject has no Markdown notes to export.",
            Some(plan.subject_rel),
            true,
            None,
        ));
    }

    let protected_paths: BTreeSet<String> = plan
        .files
        .iter()
        .map(|item| item.relative_path.clone())
        .collect();

    let (parent_dir, dest_path, dest_display) = validate_export_destination_for_write(
        &verified_root,
        &input.destination_path,
        &protected_paths,
        input.allow_overwrite,
    )?;

    // Read every source file strictly into memory BEFORE opening any output file (`E-26`).
    let mut loaded_subject_notes = Vec::new();
    let mut loaded_external_notes = Vec::new();
    for item in &plan.files {
        let doc = read_note_from_root(&verified_root, &item.relative_path)?;
        match item.section {
            ExportFileSection::SubjectNote => loaded_subject_notes.push((item, doc.content)),
            ExportFileSection::LinkedExternalNote => {
                loaded_external_notes.push((item, doc.content))
            }
        }
    }

    let composed = compose_merged_markdown(
        workspace_name,
        &plan,
        &loaded_subject_notes,
        &loaded_external_notes,
    );

    write_export_atomically(&parent_dir, &dest_path, &dest_display, &composed)?;

    Ok(ExportSubjectResult {
        destination_path: dest_display,
        exported_note_count: loaded_subject_notes.len(),
        linked_external_count: loaded_external_notes.len(),
        included_brainstorm: plan.brainstorm_board.is_some(),
        byte_length: composed.len() as u64,
        warnings: plan.warnings,
    })
}
