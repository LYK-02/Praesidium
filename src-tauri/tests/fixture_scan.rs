use std::fs;
use std::path::PathBuf;

use praesidium_lib::workspace::models::{workspace_id_for_path, NodeType};
use praesidium_lib::workspace::path_safety::validate_workspace_root;
use praesidium_lib::workspace::scanner::scan_workspace_root;

fn fixture_dir(name: &str) -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../tests/fixtures")
        .join(name)
}

#[test]
fn fixture_empty_workspace_scans_cleanly() {
    let root = validate_workspace_root(&fixture_dir("empty")).expect("empty fixture valid");
    let id = workspace_id_for_path(&root);
    let res = scan_workspace_root(&root, &id, "empty", &mut |_, _| {}).expect("scan ok");
    assert_eq!(res.total_folders, 0);
    assert_eq!(res.total_notes, 0);
    assert_eq!(res.nodes.len(), 1);
    assert_eq!(res.nodes[0].node_type, NodeType::Root);
    assert!(res.warnings.is_empty());
}

#[test]
fn fixture_nested_workspace_preserves_files_and_hierarchy() {
    let nested_dir = fixture_dir("nested");
    let target_note = nested_dir.join("Semester-1/Cpp/Pointers.md");
    let before = fs::read_to_string(&target_note).expect("read pointer note");

    let root = validate_workspace_root(&nested_dir).expect("nested fixture valid");
    let id = workspace_id_for_path(&root);
    let res = scan_workspace_root(&root, &id, "nested", &mut |_, _| {}).expect("scan ok");

    assert_eq!(res.total_folders, 5); // Semester-1, Cpp, Mathematics, Semester-2, DSA
    assert_eq!(res.total_notes, 4); // Variables, Pointers, Linear-Algebra, Arrays
    assert_eq!(res.edges.len(), 9);
    assert!(res.warnings.is_empty());

    let after = fs::read_to_string(&target_note).expect("re-read pointer note");
    assert_eq!(before, after);
}

#[test]
fn fixture_duplicate_labels_keeps_both_notes_with_distinct_ids() {
    let root =
        validate_workspace_root(&fixture_dir("duplicate-labels")).expect("dup fixture valid");
    let id = workspace_id_for_path(&root);
    let res = scan_workspace_root(&root, &id, "duplicate-labels", &mut |_, _| {}).expect("scan ok");

    let intros: Vec<_> = res
        .nodes
        .iter()
        .filter(|n| n.node_type == NodeType::Note && n.name == "Introduction")
        .collect();
    assert_eq!(intros.len(), 2);
    assert!(intros.iter().all(|n| n.duplicate_title));
    assert_ne!(intros[0].id, intros[1].id);
    assert!(res
        .nodes
        .iter()
        .any(|n| n.node_type == NodeType::Note && n.name == "Graphs" && !n.duplicate_title));
}
