use std::collections::VecDeque;
use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};

use crate::error::AppError;
use crate::notes::service::MAX_NOTE_BYTES;
use crate::search::models::{
    RevalidatePathResult, SearchMatchItem, SearchMatchKind, SearchScope, SearchWorkspaceInput,
    SearchWorkspaceResult,
};
use crate::workspace::models::{NodeType, ScanWarning};
use crate::workspace::path_safety::{
    relative_posix_path, resolve_contained_path, validate_workspace_root,
};
use crate::workspace::scanner::{is_ignored_name, is_markdown_file, MAX_SCAN_DEPTH};

const DEFAULT_SEARCH_LIMIT: usize = 50;
const MAX_SEARCH_LIMIT: usize = 200;
const MAX_SNIPPET_CHARS: usize = 132;

struct PendingSearchDir {
    abs_path: PathBuf,
    rel_path: String,
    depth: usize,
}

#[derive(Debug)]
struct RankedMatch {
    rank: u8,
    node_weight: u8,
    item: SearchMatchItem,
}

fn subject_name_for_note(rel_path: &str) -> Option<String> {
    let parent = rel_path.rsplit_once('/').map(|(dir, _)| dir)?;
    let last_segment = parent.rsplit('/').next().unwrap_or(parent);
    if last_segment.is_empty() {
        None
    } else {
        Some(last_segment.to_string())
    }
}

fn truncate_utf8_snippet(text: &str, max_chars: usize) -> String {
    let trimmed = text.trim();
    let total_chars = trimmed.chars().count();
    if total_chars <= max_chars {
        return trimmed.to_string();
    }
    let prefix: String = trimmed.chars().take(max_chars.saturating_sub(1)).collect();
    format!("{prefix}…")
}

fn build_centered_snippet(line: &str, match_char_start: usize, match_chars_len: usize) -> String {
    let trimmed = line.trim();
    let total_chars = trimmed.chars().count();
    if total_chars <= MAX_SNIPPET_CHARS {
        return trimmed.to_string();
    }

    let leading_trimmed = line.chars().take_while(|c| c.is_whitespace()).count();
    let adjusted_start = match_char_start.saturating_sub(leading_trimmed);
    let context_before = 36usize;
    let window_start = adjusted_start.saturating_sub(context_before);
    let window_end = (window_start + MAX_SNIPPET_CHARS.max(match_chars_len + 16)).min(total_chars);
    let slice: String = trimmed
        .chars()
        .skip(window_start)
        .take(window_end - window_start)
        .collect();

    match (window_start > 0, window_end < total_chars) {
        (true, true) => format!("…{slice}…"),
        (true, false) => format!("…{slice}"),
        (false, true) => format!("{slice}…"),
        (false, false) => slice,
    }
}

fn find_content_snippet(content: &str, needle_lower: &str) -> Option<(usize, String)> {
    for (idx, line) in content.lines().enumerate() {
        let lower = line.to_lowercase();
        if let Some(byte_idx) = lower.find(needle_lower) {
            let char_idx = if lower.is_char_boundary(byte_idx) {
                lower[..byte_idx].chars().count()
            } else {
                0
            };
            let needle_chars = needle_lower.chars().count();
            return Some((
                idx + 1,
                build_centered_snippet(line, char_idx, needle_chars),
            ));
        }
    }
    None
}

fn match_title_or_path(
    title: &str,
    rel_path: &str,
    needle_lower: &str,
) -> Option<(u8, SearchMatchKind)> {
    let title_lower = title.to_lowercase();
    if title_lower == needle_lower {
        return Some((0, SearchMatchKind::Title));
    }
    if title_lower.starts_with(needle_lower) {
        return Some((1, SearchMatchKind::Title));
    }
    if title_lower.contains(needle_lower) {
        return Some((2, SearchMatchKind::Title));
    }
    if rel_path.to_lowercase().contains(needle_lower) {
        return Some((3, SearchMatchKind::Path));
    }
    None
}

fn node_type_weight(node_type: NodeType) -> u8 {
    match node_type {
        NodeType::Note => 0,
        NodeType::Subject => 1,
        NodeType::Semester => 2,
        NodeType::Root => 3,
    }
}

/// Perform plain-text local workspace search without modifying files or interpreting queries as regex/paths.
pub fn search_workspace_in_root(
    canonical_root: &Path,
    input: &SearchWorkspaceInput,
) -> Result<SearchWorkspaceResult, AppError> {
    let verified_root = validate_workspace_root(canonical_root)?;
    let trimmed_query = input.query.trim().to_string();
    let limit = input
        .limit
        .unwrap_or(DEFAULT_SEARCH_LIMIT)
        .clamp(1, MAX_SEARCH_LIMIT);

    if trimmed_query.is_empty() {
        return Ok(SearchWorkspaceResult {
            query: trimmed_query,
            scope: input.scope,
            matches: Vec::new(),
            total_matches: 0,
            truncated: false,
            warnings: Vec::new(),
        });
    }

    let needle_lower = trimmed_query.to_lowercase();
    let mut warnings = Vec::new();
    let mut ranked = Vec::new();
    let mut queue = VecDeque::new();
    queue.push_back(PendingSearchDir {
        abs_path: verified_root.clone(),
        rel_path: String::new(),
        depth: 0,
    });

    while let Some(current) = queue.pop_front() {
        let entries_iter = match fs::read_dir(&current.abs_path) {
            Ok(iter) => iter,
            Err(err) => {
                let code = if err.kind() == ErrorKind::PermissionDenied {
                    "CHILD_ACCESS_DENIED"
                } else {
                    "CHILD_READ_FAILED"
                };
                warnings.push(ScanWarning {
                    code: code.to_string(),
                    message: format!("Skipped unreadable directory during search: {err}"),
                    relative_path: if current.rel_path.is_empty() {
                        None
                    } else {
                        Some(current.rel_path)
                    },
                });
                continue;
            }
        };

        let mut named_entries: Vec<(String, PathBuf)> = Vec::new();
        for entry_res in entries_iter {
            let entry = match entry_res {
                Ok(e) => e,
                Err(_) => continue,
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
            let Ok(rel_path) = relative_posix_path(&verified_root, &abs_path) else {
                continue;
            };

            if meta.file_type().is_symlink() {
                warnings.push(ScanWarning {
                    code: "SYMLINK_SKIPPED".to_string(),
                    message: "Skipped symbolic link during search.".to_string(),
                    relative_path: Some(rel_path),
                });
                continue;
            }

            if meta.is_dir() {
                if is_ignored_name(&name, true) {
                    continue;
                }
                if current.depth >= MAX_SCAN_DEPTH {
                    continue;
                }

                let node_type = if current.depth == 0 {
                    NodeType::Semester
                } else {
                    NodeType::Subject
                };

                if let Some((rank, match_kind)) =
                    match_title_or_path(&name, &rel_path, &needle_lower)
                {
                    ranked.push(RankedMatch {
                        rank,
                        node_weight: node_type_weight(node_type),
                        item: SearchMatchItem {
                            node_id: format!("dir:{rel_path}"),
                            node_type,
                            title: name.clone(),
                            relative_path: rel_path.clone(),
                            subject_name: subject_name_for_note(&rel_path),
                            match_kind,
                            snippet: None,
                            line_number: None,
                        },
                    });
                }

                queue.push_back(PendingSearchDir {
                    abs_path,
                    rel_path,
                    depth: current.depth + 1,
                });
            } else if meta.is_file() && is_markdown_file(&abs_path, &name) {
                let title = abs_path
                    .file_stem()
                    .and_then(|s| s.to_str())
                    .unwrap_or(&name)
                    .to_string();

                let header_match = match_title_or_path(&title, &rel_path, &needle_lower);
                if input.scope == SearchScope::Titles {
                    if let Some((rank, match_kind)) = header_match {
                        ranked.push(RankedMatch {
                            rank,
                            node_weight: node_type_weight(NodeType::Note),
                            item: SearchMatchItem {
                                node_id: format!("note:{rel_path}"),
                                node_type: NodeType::Note,
                                title,
                                relative_path: rel_path.clone(),
                                subject_name: subject_name_for_note(&rel_path),
                                match_kind,
                                snippet: None,
                                line_number: None,
                            },
                        });
                    }
                    continue;
                }

                // In `All` scope, check UTF-8 content either to upgrade with snippet or match body text.
                let content_hit = if meta.len() > MAX_NOTE_BYTES {
                    warnings.push(ScanWarning {
                        code: "NOTE_TOO_LARGE".to_string(),
                        message: "Skipped full-text search for note exceeding 10 MiB limit."
                            .to_string(),
                        relative_path: Some(rel_path.clone()),
                    });
                    None
                } else {
                    match fs::read(&abs_path) {
                        Ok(bytes) => match String::from_utf8(bytes) {
                            Ok(text) => find_content_snippet(&text, &needle_lower).or_else(|| {
                                header_match.and_then(|_| {
                                    text.lines()
                                        .find(|l| !l.trim().is_empty())
                                        .map(|l| (1, truncate_utf8_snippet(l, MAX_SNIPPET_CHARS)))
                                })
                            }),
                            Err(_) => {
                                warnings.push(ScanWarning {
                                    code: "INVALID_UTF8".to_string(),
                                    message: "Skipped non-UTF-8 note during full-text search."
                                        .to_string(),
                                    relative_path: Some(rel_path.clone()),
                                });
                                None
                            }
                        },
                        Err(err) => {
                            let code = if err.kind() == ErrorKind::PermissionDenied {
                                "CHILD_ACCESS_DENIED"
                            } else {
                                "CHILD_READ_FAILED"
                            };
                            warnings.push(ScanWarning {
                                code: code.to_string(),
                                message: format!("Unable to read note during search: {err}"),
                                relative_path: Some(rel_path.clone()),
                            });
                            None
                        }
                    }
                };

                if let Some((rank, match_kind)) = header_match {
                    let (line_number, snippet) = match content_hit {
                        Some((line, text)) => (Some(line), Some(text)),
                        None => (None, None),
                    };
                    ranked.push(RankedMatch {
                        rank,
                        node_weight: node_type_weight(NodeType::Note),
                        item: SearchMatchItem {
                            node_id: format!("note:{rel_path}"),
                            node_type: NodeType::Note,
                            title,
                            relative_path: rel_path.clone(),
                            subject_name: subject_name_for_note(&rel_path),
                            match_kind,
                            snippet,
                            line_number,
                        },
                    });
                } else if let Some((line, snippet)) = content_hit {
                    ranked.push(RankedMatch {
                        rank: 4,
                        node_weight: node_type_weight(NodeType::Note),
                        item: SearchMatchItem {
                            node_id: format!("note:{rel_path}"),
                            node_type: NodeType::Note,
                            title,
                            relative_path: rel_path.clone(),
                            subject_name: subject_name_for_note(&rel_path),
                            match_kind: SearchMatchKind::Content,
                            snippet: Some(snippet),
                            line_number: Some(line),
                        },
                    });
                }
            }
        }
    }

    ranked.sort_by(|a, b| {
        a.rank
            .cmp(&b.rank)
            .then(a.node_weight.cmp(&b.node_weight))
            .then(
                a.item
                    .relative_path
                    .to_lowercase()
                    .cmp(&b.item.relative_path.to_lowercase()),
            )
            .then(a.item.relative_path.cmp(&b.item.relative_path))
    });

    let total_matches = ranked.len();
    let truncated = total_matches > limit;
    let matches = ranked
        .into_iter()
        .take(limit)
        .map(|entry| entry.item)
        .collect();

    Ok(SearchWorkspaceResult {
        query: trimmed_query,
        scope: input.scope,
        matches,
        total_matches,
        truncated,
        warnings,
    })
}

/// Revalidate that a previously returned search target still exists safely inside `canonical_root` (`E-24`).
pub fn revalidate_search_target_in_root(
    canonical_root: &Path,
    relative_path: &str,
) -> Result<RevalidatePathResult, AppError> {
    let verified_root = validate_workspace_root(canonical_root)?;
    if relative_path.is_empty() {
        return Ok(RevalidatePathResult {
            exists: true,
            is_markdown: false,
            is_dir: true,
            node_id: Some("root".to_string()),
        });
    }

    let resolved = resolve_contained_path(&verified_root, relative_path)?;
    let rel = relative_posix_path(&verified_root, &resolved)?;

    match fs::symlink_metadata(&resolved) {
        Ok(meta) => {
            if meta.file_type().is_symlink() {
                return Err(AppError::new(
                    "PATH_OUTSIDE_WORKSPACE",
                    "Symbolic link targets cannot be opened directly.",
                    Some(rel),
                    false,
                    None,
                ));
            }
            if meta.is_dir() {
                return Ok(RevalidatePathResult {
                    exists: true,
                    is_markdown: false,
                    is_dir: true,
                    node_id: Some(format!("dir:{rel}")),
                });
            }
            let file_name = resolved.file_name().and_then(|s| s.to_str()).unwrap_or("");
            if meta.is_file() && is_markdown_file(&resolved, file_name) {
                return Ok(RevalidatePathResult {
                    exists: true,
                    is_markdown: true,
                    is_dir: false,
                    node_id: Some(format!("note:{rel}")),
                });
            }
            Ok(RevalidatePathResult {
                exists: false,
                is_markdown: false,
                is_dir: false,
                node_id: None,
            })
        }
        Err(err) if err.kind() == ErrorKind::NotFound => Ok(RevalidatePathResult {
            exists: false,
            is_markdown: false,
            is_dir: false,
            node_id: None,
        }),
        Err(err) => Err(AppError::new(
            "WORKSPACE_ACCESS_DENIED",
            format!("Unable to verify search result on disk: {err}"),
            Some(rel),
            true,
            Some("retry"),
        )),
    }
}
