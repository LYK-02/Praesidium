use std::collections::BTreeMap;
use std::fs;
use std::path::Path;

use notify::event::{ModifyKind, RenameMode};
use notify::{Event, EventKind};

use crate::watcher::models::{WatchChangeKind, WorkspaceChangeItem};
use crate::workspace::path_safety::{relative_posix_path, resolve_contained_path};

const IGNORED_DIRS: [&str; 2] = ["node_modules", "target"];

fn is_ignored_relative_path(rel: &str) -> bool {
    if rel.is_empty() {
        return false;
    }

    let mut segments = rel.split('/').peekable();
    while let Some(seg) = segments.next() {
        if seg.is_empty() || seg.starts_with('.') {
            return true;
        }
        if segments.peek().is_some() && IGNORED_DIRS.contains(&seg) {
            return true;
        }
        if IGNORED_DIRS.contains(&seg) {
            return true;
        }
    }

    let file_name = rel.rsplit('/').next().unwrap_or(rel);
    file_name.ends_with('~') || file_name.ends_with(".swp") || file_name.ends_with(".tmp")
}

fn is_markdown_rel(rel: &str) -> bool {
    Path::new(rel)
        .extension()
        .and_then(|ext| ext.to_str())
        .is_some_and(|ext| ext.eq_ignore_ascii_case("md"))
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct NormalizedTarget {
    relative_path: String,
    is_markdown: bool,
    is_dir: bool,
}

fn normalize_watch_path(
    canonical_root: &Path,
    raw_path: &Path,
    allow_missing: bool,
) -> Option<NormalizedTarget> {
    // Root path events are checked via workspace availability rather than child item changes.
    if raw_path == canonical_root {
        return None;
    }

    let rel = relative_posix_path(canonical_root, raw_path).ok()?;
    if rel.is_empty() || is_ignored_relative_path(&rel) {
        return None;
    }

    // Re-verify containment without following symlinks outside `canonical_root`.
    let contained = resolve_contained_path(canonical_root, &rel).ok()?;

    match fs::symlink_metadata(&contained) {
        Ok(meta) => {
            if meta.file_type().is_symlink() {
                return None;
            }
            if meta.is_dir() {
                return Some(NormalizedTarget {
                    relative_path: rel,
                    is_markdown: false,
                    is_dir: true,
                });
            }
            if meta.is_file() && is_markdown_rel(&rel) {
                return Some(NormalizedTarget {
                    relative_path: rel,
                    is_markdown: true,
                    is_dir: false,
                });
            }
            None
        }
        Err(_) if allow_missing => {
            let is_md = is_markdown_rel(&rel);
            let looks_like_dir = Path::new(&rel).extension().is_none();
            if is_md || looks_like_dir {
                Some(NormalizedTarget {
                    relative_path: rel,
                    is_markdown: is_md,
                    is_dir: looks_like_dir && !is_md,
                })
            } else {
                None
            }
        }
        Err(_) => None,
    }
}

/// Stateful debounce accumulator merging rapid or duplicate `notify` events into clean workspace deltas.
#[derive(Debug, Default)]
pub struct DebounceBatcher {
    changes_by_path: BTreeMap<String, WorkspaceChangeItem>,
    pending_rename_from: Option<NormalizedTarget>,
    pub overflow_rescan: bool,
    pub root_touched_missing: bool,
}

impl DebounceBatcher {
    pub fn is_empty(&self) -> bool {
        self.changes_by_path.is_empty()
            && self.pending_rename_from.is_none()
            && !self.overflow_rescan
            && !self.root_touched_missing
    }

    /// Record a raw `notify::Event` inside this debounce window.
    pub fn ingest_event(&mut self, canonical_root: &Path, event: &Event) {
        if event.need_rescan() {
            self.overflow_rescan = true;
        }

        if event.paths.iter().any(|p| p == canonical_root)
            && matches!(event.kind, EventKind::Remove(_))
        {
            self.root_touched_missing = true;
        }

        match &event.kind {
            EventKind::Access(_) => {}
            EventKind::Create(_) => {
                for raw in &event.paths {
                    if let Some(target) = normalize_watch_path(canonical_root, raw, false) {
                        self.merge_change(WorkspaceChangeItem {
                            kind: WatchChangeKind::Created,
                            relative_path: target.relative_path,
                            previous_relative_path: None,
                            is_markdown: target.is_markdown,
                            is_dir: target.is_dir,
                        });
                    }
                }
            }
            EventKind::Remove(_) => {
                for raw in &event.paths {
                    if let Some(target) = normalize_watch_path(canonical_root, raw, true) {
                        self.merge_change(WorkspaceChangeItem {
                            kind: WatchChangeKind::Deleted,
                            relative_path: target.relative_path,
                            previous_relative_path: None,
                            is_markdown: target.is_markdown,
                            is_dir: target.is_dir,
                        });
                    }
                }
            }
            EventKind::Modify(ModifyKind::Name(rename_mode)) => {
                self.ingest_rename_event(canonical_root, *rename_mode, &event.paths);
            }
            EventKind::Modify(_) => {
                for raw in &event.paths {
                    if let Some(target) = normalize_watch_path(canonical_root, raw, false) {
                        if target.is_markdown {
                            self.merge_change(WorkspaceChangeItem {
                                kind: WatchChangeKind::Modified,
                                relative_path: target.relative_path,
                                previous_relative_path: None,
                                is_markdown: true,
                                is_dir: false,
                            });
                        }
                    }
                }
            }
            EventKind::Any | EventKind::Other => {
                for raw in &event.paths {
                    if let Some(target) = normalize_watch_path(canonical_root, raw, true) {
                        let exists = resolve_contained_path(canonical_root, &target.relative_path)
                            .map(|p| p.exists())
                            .unwrap_or(false);
                        let kind = if exists {
                            WatchChangeKind::Modified
                        } else {
                            WatchChangeKind::Deleted
                        };
                        self.merge_change(WorkspaceChangeItem {
                            kind,
                            relative_path: target.relative_path,
                            previous_relative_path: None,
                            is_markdown: target.is_markdown,
                            is_dir: target.is_dir,
                        });
                    }
                }
            }
        }
    }

    fn ingest_rename_event(
        &mut self,
        canonical_root: &Path,
        mode: RenameMode,
        paths: &[std::path::PathBuf],
    ) {
        match mode {
            RenameMode::Both => {
                if paths.len() >= 2 {
                    let from = normalize_watch_path(canonical_root, &paths[0], true);
                    let to = normalize_watch_path(canonical_root, &paths[1], false);
                    self.record_paired_rename(from, to);
                }
            }
            RenameMode::From => {
                if let Some(raw) = paths.first() {
                    if let Some(prev) = self.pending_rename_from.take() {
                        self.emit_unpaired_from(prev);
                    }
                    self.pending_rename_from = normalize_watch_path(canonical_root, raw, true);
                }
            }
            RenameMode::To => {
                if let Some(raw) = paths.first() {
                    let to = normalize_watch_path(canonical_root, raw, false);
                    let from = self.pending_rename_from.take();
                    self.record_paired_rename(from, to);
                }
            }
            RenameMode::Any | RenameMode::Other => {
                for raw in paths {
                    if let Some(target) = normalize_watch_path(canonical_root, raw, true) {
                        let exists = resolve_contained_path(canonical_root, &target.relative_path)
                            .map(|p| p.exists())
                            .unwrap_or(false);
                        let kind = if exists {
                            WatchChangeKind::Created
                        } else {
                            WatchChangeKind::Deleted
                        };
                        self.merge_change(WorkspaceChangeItem {
                            kind,
                            relative_path: target.relative_path,
                            previous_relative_path: None,
                            is_markdown: target.is_markdown,
                            is_dir: target.is_dir,
                        });
                    }
                }
            }
        }
    }

    fn record_paired_rename(
        &mut self,
        from: Option<NormalizedTarget>,
        to: Option<NormalizedTarget>,
    ) {
        match (from, to) {
            (Some(src), Some(dst)) => {
                // Atomic save patterns (e.g. `.tmp` skipped as `src`, valid `.md` as `dst`) map via (None, Some(dst)) instead.
                if src.relative_path == dst.relative_path {
                    self.merge_change(WorkspaceChangeItem {
                        kind: WatchChangeKind::Modified,
                        relative_path: dst.relative_path,
                        previous_relative_path: None,
                        is_markdown: dst.is_markdown,
                        is_dir: dst.is_dir,
                    });
                } else {
                    self.merge_change(WorkspaceChangeItem {
                        kind: WatchChangeKind::Renamed,
                        relative_path: dst.relative_path,
                        previous_relative_path: Some(src.relative_path),
                        is_markdown: dst.is_markdown,
                        is_dir: dst.is_dir,
                    });
                }
            }
            (Some(src), None) => {
                // Moved outside root, or renamed to an ignored/non-markdown filename.
                self.emit_unpaired_from(src);
            }
            (None, Some(dst)) => {
                // Atomic temp-file rename (`tmp` ignored -> `.md` target) or moved in from outside root.
                // Notice if `dst` already existed before atomic rename, coalescing handles modify vs create!
                self.merge_change(WorkspaceChangeItem {
                    kind: WatchChangeKind::Created,
                    relative_path: dst.relative_path,
                    previous_relative_path: None,
                    is_markdown: dst.is_markdown,
                    is_dir: dst.is_dir,
                });
            }
            (None, None) => {}
        }
    }

    fn emit_unpaired_from(&mut self, src: NormalizedTarget) {
        self.merge_change(WorkspaceChangeItem {
            kind: WatchChangeKind::Deleted,
            relative_path: src.relative_path,
            previous_relative_path: None,
            is_markdown: src.is_markdown,
            is_dir: src.is_dir,
        });
    }

    fn merge_change(&mut self, incoming: WorkspaceChangeItem) {
        let key = incoming.relative_path.clone();
        match (self.changes_by_path.get(&key).cloned(), incoming.kind) {
            (None, _) => {
                self.changes_by_path.insert(key, incoming);
            }
            (Some(existing), WatchChangeKind::Modified) => {
                if existing.kind == WatchChangeKind::Deleted
                    || existing.kind == WatchChangeKind::Modified
                {
                    self.changes_by_path.insert(key, incoming);
                }
                // Preserve `Created` or `Renamed` if modified right after creation/rename.
            }
            (Some(existing), WatchChangeKind::Created) => {
                // `Deleted` + `Created` on the same path (e.g. unlink + recreate / rename replacement) is a modification.
                if existing.kind == WatchChangeKind::Deleted {
                    self.changes_by_path.insert(
                        key,
                        WorkspaceChangeItem {
                            kind: WatchChangeKind::Modified,
                            ..incoming
                        },
                    );
                } else {
                    self.changes_by_path.insert(key, incoming);
                }
            }
            (Some(existing), WatchChangeKind::Deleted) => {
                if existing.kind == WatchChangeKind::Created {
                    // Ephemeral create+delete within debounce window cancels out.
                    self.changes_by_path.remove(&key);
                } else {
                    self.changes_by_path.insert(key, incoming);
                }
            }
            (Some(_), WatchChangeKind::Renamed) => {
                self.changes_by_path.insert(key, incoming);
            }
        }
    }

    /// Drain coalesced changes cleanly at the end of a debounce window.
    pub fn drain_batch(&mut self) -> (Vec<WorkspaceChangeItem>, bool, bool) {
        if let Some(pending) = self.pending_rename_from.take() {
            self.emit_unpaired_from(pending);
        }
        let changes = std::mem::take(&mut self.changes_by_path)
            .into_values()
            .collect();
        let overflow = std::mem::take(&mut self.overflow_rescan);
        let root_missing = std::mem::take(&mut self.root_touched_missing);
        (changes, overflow, root_missing)
    }
}

/// Returns true when any change in `changes` or `overflow_rescan` affects workspace graph structure.
pub fn requires_workspace_rescan(changes: &[WorkspaceChangeItem], overflow_rescan: bool) -> bool {
    if overflow_rescan {
        return true;
    }
    changes.iter().any(|item| {
        matches!(
            item.kind,
            WatchChangeKind::Created | WatchChangeKind::Renamed | WatchChangeKind::Deleted
        ) || item.is_dir
    })
}
