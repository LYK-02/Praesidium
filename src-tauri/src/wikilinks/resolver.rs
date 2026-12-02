use std::collections::{BTreeSet, HashMap};

use crate::wikilinks::models::{LinkCandidate, LinkResolutionStatus, NoteLinkItem};
use crate::wikilinks::parser::extract_wikilinks;
use crate::workspace::models::{EdgeType, GraphEdge};

/// Canonical note metadata available as a resolution target.
#[derive(Debug, Clone)]
pub struct NoteTargetEntry {
    pub node_id: String,
    pub relative_path: String,
    pub stem_no_ext: String,
    pub title: String,
    pub content: String,
}

fn strip_md_suffix(raw: &str) -> &str {
    raw.strip_suffix(".md")
        .or_else(|| raw.strip_suffix(".MD"))
        .or_else(|| raw.strip_suffix(".Md"))
        .or_else(|| raw.strip_suffix(".mD"))
        .unwrap_or(raw)
}

pub fn normalize_link_query(raw: &str) -> String {
    let unified = raw.trim().replace('\\', "/");
    let stripped = unified.trim_start_matches("./").trim_start_matches('/');
    strip_md_suffix(stripped).trim().to_string()
}

fn to_candidate(entry: &NoteTargetEntry) -> LinkCandidate {
    LinkCandidate {
        node_id: entry.node_id.clone(),
        relative_path: entry.relative_path.clone(),
        title: entry.title.clone(),
    }
}

/// Deterministically resolve all `[[wikilinks]]` across scanned workspace notes.
///
/// Resolution rules (`D-018`):
/// 1. Empty target -> `Unresolved`.
/// 2. Path-qualified (`Folder/Note` or `Folder/Note.md`) -> exact relative stem match first, then unique suffix `/{query}`.
/// 3. Bare title (`Note`) -> exact title match (`Respect host filesystem case behaviour`); `>1` matches stay `Ambiguous`.
/// 4. Ambiguous/unresolved targets never create graph edges.
pub fn resolve_workspace_wikilinks(
    notes: &[NoteTargetEntry],
) -> (Vec<GraphEdge>, Vec<NoteLinkItem>) {
    let mut by_title: HashMap<&str, Vec<&NoteTargetEntry>> = HashMap::new();
    let mut by_stem: HashMap<&str, Vec<&NoteTargetEntry>> = HashMap::new();

    for note in notes {
        by_title.entry(note.title.as_str()).or_default().push(note);
        by_stem
            .entry(note.stem_no_ext.as_str())
            .or_default()
            .push(note);
    }

    let mut items = Vec::new();
    let mut edge_keys: BTreeSet<(String, String)> = BTreeSet::new();

    for source in notes {
        let parsed = extract_wikilinks(&source.content);
        for link in parsed {
            let query = normalize_link_query(&link.target_note);
            if query.is_empty() {
                items.push(NoteLinkItem {
                    source_node_id: source.node_id.clone(),
                    source_relative_path: source.relative_path.clone(),
                    source_title: source.title.clone(),
                    raw_target: link.raw_target,
                    display_label: link.display_label,
                    heading: link.heading,
                    line: link.line,
                    status: LinkResolutionStatus::Unresolved,
                    target_node_id: None,
                    target_relative_path: None,
                    target_title: None,
                    candidates: Vec::new(),
                });
                continue;
            }

            let matches: Vec<&NoteTargetEntry> = if query.contains('/') {
                if let Some(exact) = by_stem.get(query.as_str()) {
                    exact.clone()
                } else {
                    let suffix = format!("/{query}");
                    notes
                        .iter()
                        .filter(|n| n.stem_no_ext.ends_with(&suffix))
                        .collect()
                }
            } else {
                by_title.get(query.as_str()).cloned().unwrap_or_default()
            };

            match matches.len() {
                0 => {
                    items.push(NoteLinkItem {
                        source_node_id: source.node_id.clone(),
                        source_relative_path: source.relative_path.clone(),
                        source_title: source.title.clone(),
                        raw_target: link.raw_target,
                        display_label: link.display_label,
                        heading: link.heading,
                        line: link.line,
                        status: LinkResolutionStatus::Unresolved,
                        target_node_id: None,
                        target_relative_path: None,
                        target_title: None,
                        candidates: Vec::new(),
                    });
                }
                1 => {
                    let target = matches[0];
                    if source.node_id != target.node_id {
                        edge_keys.insert((source.node_id.clone(), target.node_id.clone()));
                    }
                    items.push(NoteLinkItem {
                        source_node_id: source.node_id.clone(),
                        source_relative_path: source.relative_path.clone(),
                        source_title: source.title.clone(),
                        raw_target: link.raw_target,
                        display_label: link.display_label,
                        heading: link.heading,
                        line: link.line,
                        status: LinkResolutionStatus::Resolved,
                        target_node_id: Some(target.node_id.clone()),
                        target_relative_path: Some(target.relative_path.clone()),
                        target_title: Some(target.title.clone()),
                        candidates: Vec::new(),
                    });
                }
                _ => {
                    let mut candidates: Vec<LinkCandidate> =
                        matches.into_iter().map(to_candidate).collect();
                    candidates.sort_by(|a, b| a.relative_path.cmp(&b.relative_path));
                    items.push(NoteLinkItem {
                        source_node_id: source.node_id.clone(),
                        source_relative_path: source.relative_path.clone(),
                        source_title: source.title.clone(),
                        raw_target: link.raw_target,
                        display_label: link.display_label,
                        heading: link.heading,
                        line: link.line,
                        status: LinkResolutionStatus::Ambiguous,
                        target_node_id: None,
                        target_relative_path: None,
                        target_title: None,
                        candidates,
                    });
                }
            }
        }
    }

    let edges = edge_keys
        .into_iter()
        .map(|(source_id, target_id)| GraphEdge {
            id: format!("wl:{source_id}->{target_id}"),
            source_id,
            target_id,
            edge_type: EdgeType::Wikilink,
        })
        .collect();

    (edges, items)
}
