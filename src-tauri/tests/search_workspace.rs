use std::fs;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

use praesidium_lib::search::models::{SearchMatchKind, SearchScope, SearchWorkspaceInput};
use praesidium_lib::search::service::{revalidate_search_target_in_root, search_workspace_in_root};
use praesidium_lib::workspace::path_safety::validate_workspace_root;

fn make_temp_workspace(label: &str) -> PathBuf {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .expect("clock after epoch")
        .as_nanos();
    let dir = std::env::temp_dir().join(format!("praesidium-search-{label}-{nanos}"));
    fs::create_dir_all(dir.join("Semester-1/Algorithms")).expect("create sem1/algo");
    fs::create_dir_all(dir.join("Semester-2/Rendering")).expect("create sem2/render");
    dir
}

#[test]
fn search_ranks_title_and_path_ahead_of_content_and_respects_scopes() {
    let raw_root = make_temp_workspace("ranking");
    let root = validate_workspace_root(&raw_root).expect("valid root");

    fs::write(
        root.join("Semester-1/Algorithms/Graph.md"),
        "# Graph\nBasics of traversal.\n",
    )
    .expect("write exact title note");
    fs::write(
        root.join("Semester-1/Algorithms/Graph Theory.md"),
        "# Graph Theory\nTrees and cycles.\n",
    )
    .expect("write prefix title note");
    fs::write(
        root.join("Semester-2/Rendering/Shaders.md"),
        "# Shaders\nSee how a graph pipeline binds textures.\n",
    )
    .expect("write body match note");

    let empty = search_workspace_in_root(
        &root,
        &SearchWorkspaceInput {
            query: "   ".to_string(),
            scope: SearchScope::All,
            limit: None,
        },
    )
    .expect("empty search succeeds");
    assert!(empty.matches.is_empty());
    assert_eq!(empty.total_matches, 0);

    let all_res = search_workspace_in_root(
        &root,
        &SearchWorkspaceInput {
            query: "graph".to_string(),
            scope: SearchScope::All,
            limit: Some(50),
        },
    )
    .expect("all scope search succeeds");

    assert_eq!(all_res.total_matches, 3);
    assert_eq!(
        all_res.matches[0].relative_path,
        "Semester-1/Algorithms/Graph.md"
    );
    assert_eq!(all_res.matches[0].match_kind, SearchMatchKind::Title);

    assert_eq!(
        all_res.matches[1].relative_path,
        "Semester-1/Algorithms/Graph Theory.md"
    );
    assert_eq!(all_res.matches[1].match_kind, SearchMatchKind::Title);

    assert_eq!(
        all_res.matches[2].relative_path,
        "Semester-2/Rendering/Shaders.md"
    );
    assert_eq!(all_res.matches[2].match_kind, SearchMatchKind::Content);
    assert_eq!(all_res.matches[2].line_number, Some(2));
    assert!(all_res.matches[2]
        .snippet
        .as_deref()
        .is_some_and(|s| s.contains("graph pipeline")));

    let titles_only = search_workspace_in_root(
        &root,
        &SearchWorkspaceInput {
            query: "graph".to_string(),
            scope: SearchScope::Titles,
            limit: None,
        },
    )
    .expect("titles scope search succeeds");
    assert_eq!(titles_only.total_matches, 2);
    assert!(!titles_only
        .matches
        .iter()
        .any(|m| m.relative_path == "Semester-2/Rendering/Shaders.md"));

    // Folder/path match works in Titles scope too.
    let folder_hit = search_workspace_in_root(
        &root,
        &SearchWorkspaceInput {
            query: "rendering".to_string(),
            scope: SearchScope::Titles,
            limit: None,
        },
    )
    .expect("folder search succeeds");
    assert!(
        folder_hit
            .matches
            .iter()
            .any(|m| m.node_id == "dir:Semester-2/Rendering"
                && m.match_kind == SearchMatchKind::Title)
    );

    let _ = fs::remove_dir_all(raw_root);
}

#[test]
fn search_uses_plain_text_matching_and_skips_symlinks_invalid_utf8_and_hidden() {
    let raw_root = make_temp_workspace("safety");
    let raw_outside = make_temp_workspace("outside");
    let root = validate_workspace_root(&raw_root).expect("valid root");
    let outside = validate_workspace_root(&raw_outside).expect("valid outside");

    fs::create_dir_all(root.join(".hidden")).expect("create hidden");
    fs::write(
        root.join(".hidden/Secret.md"),
        "Contains literal [[Regex*Pattern]]",
    )
    .expect("write hidden");
    fs::write(
        outside.join("External.md"),
        "External secret [[Regex*Pattern]]",
    )
    .expect("write outside");

    #[cfg(unix)]
    std::os::unix::fs::symlink(&outside, root.join("Semester-1/link-out")).expect("create symlink");

    // Multi-byte UTF-8 content + regex/wikilink characters treated literally.
    let long_prefix = "α → ".repeat(25);
    fs::write(
        root.join("Semester-1/Algorithms/Literals.md"),
        format!("# Literals\n{long_prefix}Look for [[Regex*Pattern]] here.\n"),
    )
    .expect("write literal match");

    // Non-UTF-8 file must warn without halting search.
    fs::write(
        root.join("Semester-1/Algorithms/BrokenUtf8.md"),
        [0xff_u8, 0xfe, 0x80],
    )
    .expect("write invalid utf8");

    let res = search_workspace_in_root(
        &root,
        &SearchWorkspaceInput {
            query: "[[Regex*Pattern]]".to_string(),
            scope: SearchScope::All,
            limit: None,
        },
    )
    .expect("literal search completes");

    assert_eq!(res.matches.len(), 1);
    assert_eq!(
        res.matches[0].relative_path,
        "Semester-1/Algorithms/Literals.md"
    );
    assert!(res.matches[0]
        .snippet
        .as_deref()
        .is_some_and(|s| s.contains("[[Regex*Pattern]]")));
    assert!(res.warnings.iter().any(|w| w.code == "INVALID_UTF8"));
    #[cfg(unix)]
    assert!(res.warnings.iter().any(|w| w.code == "SYMLINK_SKIPPED"));

    let _ = fs::remove_dir_all(raw_root);
    let _ = fs::remove_dir_all(raw_outside);
}

#[test]
fn revalidate_search_target_detects_missing_and_blocks_traversal() {
    let raw_root = make_temp_workspace("revalidate");
    let root = validate_workspace_root(&raw_root).expect("valid root");
    let note_rel = "Semester-1/Algorithms/Temp.md";
    let note_abs = root.join(note_rel);
    fs::write(&note_abs, "# Temp\n").expect("write note");

    let valid = revalidate_search_target_in_root(&root, note_rel).expect("revalidate existing");
    assert!(valid.exists);
    assert!(valid.is_markdown);
    assert_eq!(
        valid.node_id.as_deref(),
        Some("note:Semester-1/Algorithms/Temp.md")
    );

    let dir_valid =
        revalidate_search_target_in_root(&root, "Semester-1/Algorithms").expect("revalidate dir");
    assert!(dir_valid.exists);
    assert!(dir_valid.is_dir);
    assert_eq!(
        dir_valid.node_id.as_deref(),
        Some("dir:Semester-1/Algorithms")
    );

    // Delete file to simulate stale search entry (`E-24`).
    fs::remove_file(&note_abs).expect("remove note");
    let stale = revalidate_search_target_in_root(&root, note_rel).expect("revalidate missing");
    assert!(!stale.exists);
    assert!(stale.node_id.is_none());

    let traversal_err =
        revalidate_search_target_in_root(&root, "../etc/passwd").expect_err("traversal must fail");
    assert_eq!(traversal_err.code, "PATH_OUTSIDE_WORKSPACE");

    let _ = fs::remove_dir_all(raw_root);
}
