use std::collections::{HashMap, VecDeque};
use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use crate::error::AppError;
use crate::notes::service::MAX_NOTE_BYTES;
use crate::wikilinks::resolver::{
    normalize_link_query, resolve_workspace_wikilinks, NoteTargetEntry,
};
use crate::workspace::models::{
    EdgeType, GraphEdge, GraphNode, NodeType, ScanWarning, WorkspaceDescriptor, WorkspaceScanResult,
};
use crate::workspace::path_safety::{relative_posix_path, validate_workspace_root};

/// Maximum directory nesting depth traversed safely without overflowing memory.
pub const MAX_SCAN_DEPTH: usize = 32;

const IGNORED_DIRS: [&str; 2] = ["node_modules", "target"];

struct PendingDir {
    abs_path: PathBuf,
    rel_path: String,
    parent_id: String,
    depth: usize,
}

fn system_time_millis(time: SystemTime) -> Option<u64> {
    time.duration_since(UNIX_EPOCH)
        .ok()
        .and_then(|d| u64::try_from(d.as_millis()).ok())
}

fn now_millis() -> u64 {
    system_time_millis(SystemTime::now()).unwrap_or(0)
}

pub(crate) fn is_ignored_name(name: &str, is_dir: bool) -> bool {
    if name.starts_with('.') {
        return true;
    }
    if is_dir && IGNORED_DIRS.contains(&name) {
        return true;
    }
    false
}

pub(crate) fn is_markdown_file(path: &Path, name: &str) -> bool {
    if name.ends_with('~') || name.ends_with(".swp") || name.ends_with(".tmp") {
        return false;
    }
    path.extension()
        .and_then(|ext| ext.to_str())
        .is_some_and(|ext| ext.eq_ignore_ascii_case("md"))
}

/// Safely scan a validated workspace root without modifying any files or following symlinks.
pub fn scan_workspace_root(
    canonical_root: &Path,
    workspace_id: &str,
    workspace_name: &str,
    on_progress: &mut dyn FnMut(usize, usize),
) -> Result<WorkspaceScanResult, AppError> {
    let verified_root = validate_workspace_root(canonical_root)?;
    let root_meta = fs::symlink_metadata(&verified_root).ok();

    let mut nodes = vec![GraphNode {
        id: "root".to_string(),
        relative_path: String::new(),
        name: workspace_name.to_string(),
        node_type: NodeType::Root,
        parent_id: None,
        modified_at: root_meta
            .and_then(|m| m.modified().ok())
            .and_then(system_time_millis),
        duplicate_title: false,
    }];
    let mut edges = Vec::new();
    let mut warnings = Vec::new();
    let mut note_targets: Vec<NoteTargetEntry> = Vec::new();

    let mut queue = VecDeque::new();
    queue.push_back(PendingDir {
        abs_path: verified_root.clone(),
        rel_path: String::new(),
        parent_id: "root".to_string(),
        depth: 0,
    });

    let mut total_folders: usize = 0;
    let mut total_notes: usize = 0;
    let mut visited_count: usize = 0;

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
                    message: format!("Skipped unreadable directory: {err}"),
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
                Err(err) => {
                    warnings.push(ScanWarning {
                        code: "CHILD_READ_FAILED".to_string(),
                        message: format!("Failed to read directory entry: {err}"),
                        relative_path: if current.rel_path.is_empty() {
                            None
                        } else {
                            Some(current.rel_path.clone())
                        },
                    });
                    continue;
                }
            };

            let os_name = entry.file_name();
            let Some(name) = os_name.to_str() else {
                warnings.push(ScanWarning {
                    code: "NON_UTF8_FILENAME".to_string(),
                    message: "Skipped entry with non-UTF-8 filename.".to_string(),
                    relative_path: if current.rel_path.is_empty() {
                        None
                    } else {
                        Some(current.rel_path.clone())
                    },
                });
                continue;
            };

            named_entries.push((name.to_string(), entry.path()));
        }

        // Sort deterministically across filesystems.
        named_entries
            .sort_by(|(a, _), (b, _)| a.to_lowercase().cmp(&b.to_lowercase()).then(a.cmp(b)));

        for (name, abs_path) in named_entries {
            if name.starts_with('.') {
                continue;
            }

            let meta = match fs::symlink_metadata(&abs_path) {
                Ok(m) => m,
                Err(err) => {
                    let rel = relative_posix_path(&verified_root, &abs_path).ok();
                    warnings.push(ScanWarning {
                        code: "CHILD_ACCESS_DENIED".to_string(),
                        message: format!("Unable to inspect entry '{name}': {err}"),
                        relative_path: rel,
                    });
                    continue;
                }
            };

            let rel_path = match relative_posix_path(&verified_root, &abs_path) {
                Ok(r) => r,
                Err(err) => {
                    warnings.push(ScanWarning {
                        code: err.code,
                        message: err.message,
                        relative_path: None,
                    });
                    continue;
                }
            };

            if meta.file_type().is_symlink() {
                warnings.push(ScanWarning {
                    code: "SYMLINK_SKIPPED".to_string(),
                    message: "Skipped symbolic link (symlinks are not followed by default)."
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
                            "Skipped directory beyond maximum scan depth ({MAX_SCAN_DEPTH})."
                        ),
                        relative_path: Some(rel_path),
                    });
                    continue;
                }

                let node_type = if current.depth == 0 {
                    NodeType::Semester
                } else {
                    NodeType::Subject
                };
                let node_id = format!("dir:{rel_path}");
                let modified_at = meta.modified().ok().and_then(system_time_millis);

                nodes.push(GraphNode {
                    id: node_id.clone(),
                    relative_path: rel_path.clone(),
                    name,
                    node_type,
                    parent_id: Some(current.parent_id.clone()),
                    modified_at,
                    duplicate_title: false,
                });
                edges.push(GraphEdge {
                    id: format!("hier:{}->{node_id}", current.parent_id),
                    source_id: current.parent_id.clone(),
                    target_id: node_id.clone(),
                    edge_type: EdgeType::Hierarchy,
                });

                total_folders += 1;
                visited_count += 1;
                if visited_count % 25 == 0 {
                    on_progress(total_folders, total_notes);
                }

                queue.push_back(PendingDir {
                    abs_path,
                    rel_path,
                    parent_id: node_id,
                    depth: current.depth + 1,
                });
            } else if meta.is_file() && is_markdown_file(&abs_path, &name) {
                let stem = abs_path
                    .file_stem()
                    .and_then(|s| s.to_str())
                    .unwrap_or(&name)
                    .to_string();
                let node_id = format!("note:{rel_path}");
                let modified_at = meta.modified().ok().and_then(system_time_millis);

                nodes.push(GraphNode {
                    id: node_id.clone(),
                    relative_path: rel_path.clone(),
                    name: stem.clone(),
                    node_type: NodeType::Note,
                    parent_id: Some(current.parent_id.clone()),
                    modified_at,
                    duplicate_title: false,
                });
                edges.push(GraphEdge {
                    id: format!("hier:{}->{node_id}", current.parent_id),
                    source_id: current.parent_id.clone(),
                    target_id: node_id.clone(),
                    edge_type: EdgeType::Hierarchy,
                });

                let note_content = if meta.len() > MAX_NOTE_BYTES {
                    warnings.push(ScanWarning {
                        code: "NOTE_TOO_LARGE".to_string(),
                        message: "Skipped wikilink parsing for note exceeding 10 MiB limit."
                            .to_string(),
                        relative_path: Some(rel_path.clone()),
                    });
                    String::new()
                } else {
                    match fs::read(&abs_path) {
                        Ok(bytes) => match String::from_utf8(bytes) {
                            Ok(text) => text,
                            Err(_) => {
                                warnings.push(ScanWarning {
                                    code: "INVALID_UTF8".to_string(),
                                    message: "Skipped wikilink parsing for non-UTF-8 note file."
                                        .to_string(),
                                    relative_path: Some(rel_path.clone()),
                                });
                                String::new()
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
                                message: format!("Unable to read note for wikilinks: {err}"),
                                relative_path: Some(rel_path.clone()),
                            });
                            String::new()
                        }
                    }
                };

                note_targets.push(NoteTargetEntry {
                    node_id,
                    relative_path: rel_path.clone(),
                    stem_no_ext: normalize_link_query(&rel_path),
                    title: stem,
                    content: note_content,
                });

                total_notes += 1;
                visited_count += 1;
                if visited_count % 25 == 0 {
                    on_progress(total_folders, total_notes);
                }
            }
        }
    }

    // Mark duplicate note display titles while keeping distinct path-based IDs.
    let mut title_counts: HashMap<String, usize> = HashMap::new();
    for node in &nodes {
        if node.node_type == NodeType::Note {
            *title_counts.entry(node.name.clone()).or_insert(0) += 1;
        }
    }
    for node in &mut nodes {
        if node.node_type == NodeType::Note
            && title_counts.get(&node.name).copied().unwrap_or(0) > 1
        {
            node.duplicate_title = true;
        }
    }

    let (wikilink_edges, wikilinks) = resolve_workspace_wikilinks(&note_targets);
    edges.extend(wikilink_edges);

    on_progress(total_folders, total_notes);

    Ok(WorkspaceScanResult {
        workspace: WorkspaceDescriptor {
            id: workspace_id.to_string(),
            name: workspace_name.to_string(),
            root_path: verified_root.to_string_lossy().to_string(),
        },
        nodes,
        edges,
        wikilinks,
        warnings,
        total_folders,
        total_notes,
        scanned_at: now_millis(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::workspace::models::workspace_id_for_path;

    fn make_temp_dir(label: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("clock after epoch")
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("praesidium-scan-{label}-{nanos}"));
        fs::create_dir_all(&dir).expect("create temp dir");
        dir
    }

    #[test]
    fn scans_empty_workspace_without_errors() {
        let dir = make_temp_dir("empty");
        let canonical = validate_workspace_root(&dir).expect("valid root");
        let id = workspace_id_for_path(&canonical);
        let mut progress_calls = 0;

        let res = scan_workspace_root(&canonical, &id, "Empty", &mut |_, _| {
            progress_calls += 1;
        })
        .expect("empty scan succeeds");

        assert_eq!(res.total_folders, 0);
        assert_eq!(res.total_notes, 0);
        assert_eq!(res.nodes.len(), 1);
        assert_eq!(res.nodes[0].node_type, NodeType::Root);
        assert!(res.edges.is_empty());
        assert!(res.warnings.is_empty());
        assert!(progress_calls >= 1);

        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn scans_nested_hierarchy_ignores_hidden_and_never_modifies_files() {
        let dir = make_temp_dir("nested");
        fs::create_dir_all(dir.join("Semester-1/Cpp")).expect("create sem1/cpp");
        fs::create_dir_all(dir.join("Semester-1/.obsidian")).expect("create hidden dir");
        fs::create_dir_all(dir.join("node_modules/pkg")).expect("create ignored dir");
        let note_path = dir.join("Semester-1/Cpp/Pointers.md");
        fs::write(&note_path, "# Pointers\nMemory").expect("write note");
        fs::write(dir.join("Semester-1/.obsidian/app.md"), "ignored").expect("write hidden");
        fs::write(dir.join("Semester-1/Cpp/brainstorm.json"), "{}").expect("write board");

        let before_content = fs::read_to_string(&note_path).expect("read before");
        let before_mtime = fs::metadata(&note_path)
            .expect("meta before")
            .modified()
            .expect("mtime");

        let canonical = validate_workspace_root(&dir).expect("valid root");
        let id = workspace_id_for_path(&canonical);
        let res = scan_workspace_root(&canonical, &id, "Study", &mut |_, _| {})
            .expect("nested scan succeeds");

        assert_eq!(res.total_folders, 2);
        assert_eq!(res.total_notes, 1);
        assert!(res.warnings.is_empty());
        assert!(res
            .nodes
            .iter()
            .any(|n| n.node_type == NodeType::Semester && n.name == "Semester-1"));
        assert!(res
            .nodes
            .iter()
            .any(|n| n.node_type == NodeType::Subject && n.name == "Cpp"));
        assert!(res
            .nodes
            .iter()
            .any(|n| n.node_type == NodeType::Note && n.name == "Pointers" && !n.duplicate_title));
        assert!(!res
            .nodes
            .iter()
            .any(|n| n.name == ".obsidian" || n.name == "node_modules"));

        let after_content = fs::read_to_string(&note_path).expect("read after");
        let after_mtime = fs::metadata(&note_path)
            .expect("meta after")
            .modified()
            .expect("mtime");
        assert_eq!(before_content, after_content);
        assert_eq!(before_mtime, after_mtime);

        let _ = fs::remove_dir_all(dir);
    }

    #[test]
    fn flags_duplicate_titles_across_subjects_with_unique_ids() {
        let dir = make_temp_dir("dups");
        fs::create_dir_all(dir.join("Sem-1/Math")).expect("create math");
        fs::create_dir_all(dir.join("Sem-2/DSA")).expect("create dsa");
        fs::write(dir.join("Sem-1/Math/Introduction.md"), "math").expect("write math intro");
        fs::write(dir.join("Sem-2/DSA/Introduction.md"), "dsa").expect("write dsa intro");
        fs::write(dir.join("Sem-2/DSA/Graphs.md"), "graphs").expect("write graphs");

        let canonical = validate_workspace_root(&dir).expect("valid root");
        let id = workspace_id_for_path(&canonical);
        let res = scan_workspace_root(&canonical, &id, "Dups", &mut |_, _| {})
            .expect("duplicate scan succeeds");

        let intros: Vec<&GraphNode> = res
            .nodes
            .iter()
            .filter(|n| n.node_type == NodeType::Note && n.name == "Introduction")
            .collect();
        assert_eq!(intros.len(), 2);
        assert!(intros.iter().all(|n| n.duplicate_title));
        assert_ne!(intros[0].id, intros[1].id);

        let graphs = res
            .nodes
            .iter()
            .find(|n| n.node_type == NodeType::Note && n.name == "Graphs")
            .expect("graphs note present");
        assert!(!graphs.duplicate_title);

        let _ = fs::remove_dir_all(dir);
    }

    #[cfg(unix)]
    #[test]
    fn handles_unreadable_child_directories_and_outside_symlinks_with_warnings() {
        use std::os::unix::fs::PermissionsExt;

        let dir = make_temp_dir("warnings");
        let outside = make_temp_dir("outside-target");
        fs::create_dir_all(dir.join("Sem-1/Readable")).expect("create readable");
        fs::create_dir_all(dir.join("Sem-1/Locked")).expect("create locked");
        fs::write(dir.join("Sem-1/Readable/Ok.md"), "ok").expect("write ok");
        fs::write(dir.join("Sem-1/Locked/HiddenSecret.md"), "locked").expect("write locked");
        fs::write(outside.join("External.md"), "external").expect("write external");

        std::os::unix::fs::symlink(&outside, dir.join("Sem-1/OutsideLink")).expect("symlink dir");
        std::os::unix::fs::symlink(
            outside.join("External.md"),
            dir.join("Sem-1/Readable/ExternalFile.md"),
        )
        .expect("symlink file");

        fs::set_permissions(dir.join("Sem-1/Locked"), fs::Permissions::from_mode(0o000))
            .expect("chmod 000");

        let canonical = validate_workspace_root(&dir).expect("valid root");
        let id = workspace_id_for_path(&canonical);
        let res = scan_workspace_root(&canonical, &id, "Warnings", &mut |_, _| {})
            .expect("partial scan must succeed");

        // Restore permissions before assertions so cleanup always succeeds.
        let _ = fs::set_permissions(dir.join("Sem-1/Locked"), fs::Permissions::from_mode(0o755));

        assert!(res
            .nodes
            .iter()
            .any(|n| n.node_type == NodeType::Note && n.name == "Ok"));
        assert!(!res
            .nodes
            .iter()
            .any(|n| n.name == "External" || n.name == "ExternalFile"));
        assert!(res.warnings.iter().any(|w| w.code == "SYMLINK_SKIPPED"
            && w.relative_path.as_deref() == Some("Sem-1/OutsideLink")));
        assert!(res.warnings.iter().any(|w| w.code == "SYMLINK_SKIPPED"
            && w.relative_path.as_deref() == Some("Sem-1/Readable/ExternalFile.md")));

        // Note: root user in containers ignores chmod 000, so check non-root UID before asserting CHILD_ACCESS_DENIED.
        let is_non_root = fs::read_to_string("/proc/self/status")
            .ok()
            .and_then(|s| {
                s.lines()
                    .find(|l| l.starts_with("Uid:"))
                    .and_then(|l| l.split_whitespace().nth(1))
                    .map(|uid| uid != "0")
            })
            .unwrap_or(true);
        if is_non_root {
            assert!(res.warnings.iter().any(|w| w.code == "CHILD_ACCESS_DENIED"
                && w.relative_path.as_deref() == Some("Sem-1/Locked")));
            assert!(!res.nodes.iter().any(|n| n.name == "HiddenSecret"));
        }

        let _ = fs::remove_dir_all(dir);
        let _ = fs::remove_dir_all(outside);
    }
}
