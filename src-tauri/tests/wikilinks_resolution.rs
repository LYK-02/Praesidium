use std::fs;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

use praesidium_lib::wikilinks::models::LinkResolutionStatus;
use praesidium_lib::wikilinks::parser::extract_wikilinks;
use praesidium_lib::wikilinks::resolver::{resolve_workspace_wikilinks, NoteTargetEntry};
use praesidium_lib::workspace::models::{workspace_id_for_path, EdgeType};
use praesidium_lib::workspace::path_safety::validate_workspace_root;
use praesidium_lib::workspace::scanner::scan_workspace_root;

fn make_temp_dir(label: &str) -> PathBuf {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .expect("clock after epoch")
        .as_nanos();
    let dir = std::env::temp_dir().join(format!("praesidium-wl-{label}-{nanos}"));
    fs::create_dir_all(&dir).expect("create temp dir");
    dir
}

#[test]
fn parser_extracts_valid_wikilinks_and_ignores_code_escapes_and_embeds() {
    let md = "\
# Study
Link one [[Pointers|Ptrs]] and [[Arrays#Bounds|Index Bounds]].
Ignore inline `[[NotALink]]` and `` [[AlsoNotALink]] `` and escaped \\[[Escaped]].
Ignore image embed ![[Diagram.png]].
Empty [[   ]].
```rust
let s = \"[[FencedCode]]\";
```
~~~
[[TildeFence]]
~~~
After fence [[Variables]].
";

    let links = extract_wikilinks(md);
    let targets: Vec<&str> = links.iter().map(|l| l.target_note.as_str()).collect();
    assert_eq!(targets, vec!["Pointers", "Arrays", "", "Variables"]);
    assert_eq!(links[0].display_label, "Ptrs");
    assert_eq!(links[0].line, 2);
    assert_eq!(links[1].heading.as_deref(), Some("Bounds"));
    assert_eq!(links[1].display_label, "Index Bounds");
    assert_eq!(links[2].raw_target, "");
    assert_eq!(links[3].line, 12);
}

#[test]
fn resolver_distinguishes_resolved_unresolved_and_ambiguous_targets_deterministically() {
    let notes = vec![
        NoteTargetEntry {
            node_id: "note:Sem-1/Math/Intro.md".to_string(),
            relative_path: "Sem-1/Math/Intro.md".to_string(),
            stem_no_ext: "Sem-1/Math/Intro".to_string(),
            title: "Intro".to_string(),
            content: "Self [[Intro|Me]] vs explicit [[Sem-2/DSA/Intro.md]].".to_string(),
        },
        NoteTargetEntry {
            node_id: "note:Sem-2/DSA/Intro.md".to_string(),
            relative_path: "Sem-2/DSA/Intro.md".to_string(),
            stem_no_ext: "Sem-2/DSA/Intro".to_string(),
            title: "Intro".to_string(),
            content: "Points to [[Graphs]], [[MissingNote]], [[   ]], and [[Sem-1/Math/Intro]]."
                .to_string(),
        },
        NoteTargetEntry {
            node_id: "note:Sem-2/DSA/Graphs.md".to_string(),
            relative_path: "Sem-2/DSA/Graphs.md".to_string(),
            stem_no_ext: "Sem-2/DSA/Graphs".to_string(),
            title: "Graphs".to_string(),
            content: "Mentions [[Intro]] ambiguously, and [[Math/Intro]] uniquely.".to_string(),
        },
    ];

    let (edges, items) = resolve_workspace_wikilinks(&notes);

    // Directed resolved edges (never created for Ambiguous or Unresolved).
    let edge_ids: Vec<&str> = edges.iter().map(|e| e.id.as_str()).collect();
    assert_eq!(
        edge_ids,
        vec![
            "wl:note:Sem-1/Math/Intro.md->note:Sem-2/DSA/Intro.md",
            "wl:note:Sem-2/DSA/Graphs.md->note:Sem-1/Math/Intro.md",
            "wl:note:Sem-2/DSA/Intro.md->note:Sem-1/Math/Intro.md",
            "wl:note:Sem-2/DSA/Intro.md->note:Sem-2/DSA/Graphs.md",
        ]
    );

    // Self-referential bare `[[Intro|Me]]` still becomes Ambiguous when duplicate exists!
    assert_eq!(items[0].raw_target, "Intro");
    assert_eq!(items[0].status, LinkResolutionStatus::Ambiguous);
    assert_eq!(items[0].candidates.len(), 2);

    // Path-qualified link resolves cleanly.
    assert_eq!(items[1].status, LinkResolutionStatus::Resolved);
    assert_eq!(
        items[1].target_node_id.as_deref(),
        Some("note:Sem-2/DSA/Intro.md")
    );

    // Missing and empty targets stay Unresolved without edges.
    let missing = items
        .iter()
        .find(|i| i.raw_target == "MissingNote")
        .expect("missing recorded");
    assert_eq!(missing.status, LinkResolutionStatus::Unresolved);
    assert!(missing.target_node_id.is_none());

    let empty = items
        .iter()
        .find(|i| i.source_title == "Intro" && i.raw_target.is_empty())
        .expect("empty target recorded");
    assert_eq!(empty.status, LinkResolutionStatus::Unresolved);

    // Graphs -> [[Math/Intro]] resolves uniquely via path suffix while `[[Intro]]` remains Ambiguous.
    let graphs_ambig = items
        .iter()
        .find(|i| i.source_title == "Graphs" && i.raw_target == "Intro")
        .expect("graphs ambiguous intro");
    assert_eq!(graphs_ambig.status, LinkResolutionStatus::Ambiguous);
    assert_eq!(graphs_ambig.candidates.len(), 2);

    let graphs_disambig = items
        .iter()
        .find(|i| i.source_title == "Graphs" && i.raw_target == "Math/Intro")
        .expect("graphs path suffix disambiguates");
    assert_eq!(graphs_disambig.status, LinkResolutionStatus::Resolved);
    assert_eq!(
        graphs_disambig.target_node_id.as_deref(),
        Some("note:Sem-1/Math/Intro.md")
    );
}

#[test]
fn scanner_indexes_wikilink_fixture_typed_edges_backlinks_and_unreadable_utf8() {
    let fixture_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../tests/fixtures/wikilinks");
    let root = validate_workspace_root(&fixture_dir).expect("wikilinks fixture valid");
    let ws_id = workspace_id_for_path(&root);

    let res = scan_workspace_root(&root, &ws_id, "Wikilinks", &mut |_, _| {}).expect("scan ok");
    assert_eq!(res.total_notes, 5);
    assert!(res.warnings.is_empty());

    let wl_edges: Vec<_> = res
        .edges
        .iter()
        .filter(|e| e.edge_type == EdgeType::Wikilink)
        .collect();
    // Deduplicated edges:
    // Overview -> Linear-Algebra, Overview -> Arrays,
    // Linear-Algebra -> Overview, Linear-Algebra -> Math/Introduction,
    // Arrays -> Overview (deduplicated despite two [[Overview]] occurrences).
    assert_eq!(wl_edges.len(), 5);

    // Backlinks to Overview come from Linear-Algebra and Arrays.
    let overview_backlinks: Vec<&str> = res
        .wikilinks
        .iter()
        .filter(|l| {
            l.status == LinkResolutionStatus::Resolved
                && l.target_relative_path.as_deref() == Some("Semester-1/Mathematics/Overview.md")
        })
        .map(|l| l.source_title.as_str())
        .collect();
    assert_eq!(
        overview_backlinks,
        vec!["Linear-Algebra", "Arrays", "Arrays"]
    );

    // Overview's unresolved & ambiguous links are preserved accurately.
    assert!(res.wikilinks.iter().any(|l| {
        l.source_title == "Overview"
            && l.raw_target == "Introduction"
            && l.status == LinkResolutionStatus::Ambiguous
            && l.candidates.len() == 2
    }));
    assert!(res.wikilinks.iter().any(|l| {
        l.source_title == "Overview"
            && l.raw_target == "Unknown-Topic"
            && l.status == LinkResolutionStatus::Unresolved
    }));
    assert!(!res
        .wikilinks
        .iter()
        .any(|l| l.raw_target == "IgnoredInline" || l.raw_target == "FencedIgnored"));

    // Invalid UTF-8 note in temp copy still warns non-fatally without dropping valid notes.
    let tmp = make_temp_dir("utf8-scan");
    fs::create_dir_all(tmp.join("Sem-1/CS")).expect("mkdir");
    fs::write(tmp.join("Sem-1/CS/Good.md"), "Link to [[Corrupt]].").expect("write good");
    fs::write(tmp.join("Sem-1/CS/Corrupt.md"), [0xff, 0xfe, b'x']).expect("write corrupt");

    let tmp_root = validate_workspace_root(&tmp).expect("tmp root valid");
    let tmp_scan = scan_workspace_root(
        &tmp_root,
        &workspace_id_for_path(&tmp_root),
        "Tmp",
        &mut |_, _| {},
    )
    .expect("scan succeeds with warning");
    assert_eq!(tmp_scan.total_notes, 2);
    assert!(tmp_scan.warnings.iter().any(|w| w.code == "INVALID_UTF8"));
    assert!(tmp_scan
        .edges
        .iter()
        .any(|e| e.edge_type == EdgeType::Wikilink && e.target_id == "note:Sem-1/CS/Corrupt.md"));

    let _ = fs::remove_dir_all(tmp);
}
