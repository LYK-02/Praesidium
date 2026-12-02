use std::fs;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

use praesidium_lib::notes::service::{
    create_note_in_root, read_note_from_root, sanitize_note_title, write_note_in_root,
};
use praesidium_lib::workspace::path_safety::validate_workspace_root;

fn make_temp_workspace(label: &str) -> PathBuf {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .expect("clock after epoch")
        .as_nanos();
    let dir = std::env::temp_dir().join(format!("praesidium-notes-{label}-{nanos}"));
    fs::create_dir_all(dir.join("Semester-1/Cpp")).expect("create nested dirs");
    dir
}

#[test]
fn save_and_reopen_round_trip_preserves_formatting_and_updates_revision() {
    let raw_root = make_temp_workspace("roundtrip");
    let root = validate_workspace_root(&raw_root).expect("valid root");
    let created = create_note_in_root(
        &root,
        "Semester-1/Cpp",
        "Memory Layout",
        "---\ntags: [cpp]\n---\n\n# Memory Layout\n\nLine 1\n  Indented line\n",
    )
    .expect("create note");

    assert_eq!(
        created.document.relative_path,
        "Semester-1/Cpp/Memory Layout.md"
    );
    assert_eq!(created.node_id, "note:Semester-1/Cpp/Memory Layout.md");

    let opened =
        read_note_from_root(&root, &created.document.relative_path).expect("read created note");
    assert_eq!(opened.revision, created.document.revision);
    assert_eq!(
        opened.content,
        "---\ntags: [cpp]\n---\n\n# Memory Layout\n\nLine 1\n  Indented line\n"
    );

    let updated_text = "---\ntags: [cpp]\n---\n\n# Memory Layout\n\nUpdated paragraph.\n";
    let written = write_note_in_root(
        &root,
        &opened.relative_path,
        updated_text,
        &opened.revision,
        false,
    )
    .expect("write note");
    assert_ne!(written.revision, opened.revision);

    let reopened = read_note_from_root(&root, &opened.relative_path).expect("reopen saved note");
    assert_eq!(reopened.content, updated_text);
    assert_eq!(reopened.revision, written.revision);

    let _ = fs::remove_dir_all(raw_root);
}

#[test]
fn external_edit_conflict_never_overwrites_silently() {
    let raw_root = make_temp_workspace("conflict");
    let root = validate_workspace_root(&raw_root).expect("valid root");
    let target = root.join("Semester-1/Cpp/Pointers.md");
    fs::write(&target, "# Pointers\nInitial\n").expect("seed file");

    let doc = read_note_from_root(&root, "Semester-1/Cpp/Pointers.md").expect("initial read");

    // External tool edits the file on disk while buffer is open locally.
    fs::write(&target, "# Pointers\nExternal edit\n").expect("external write");

    let err = write_note_in_root(
        &root,
        "Semester-1/Cpp/Pointers.md",
        "# Pointers\nLocal edit\n",
        &doc.revision,
        false,
    )
    .expect_err("stale revision must trigger FILE_CONFLICT");
    assert_eq!(err.code, "FILE_CONFLICT");
    assert_eq!(err.action.as_deref(), Some("resolve_conflict"));

    // External content remains intact on disk.
    let disk_after_conflict = fs::read_to_string(&target).expect("read disk");
    assert_eq!(disk_after_conflict, "# Pointers\nExternal edit\n");

    // Re-reading exposes latest revision; explicit overwrite with inspected revision succeeds.
    let inspected = read_note_from_root(&root, "Semester-1/Cpp/Pointers.md").expect("inspect disk");
    let resolved = write_note_in_root(
        &root,
        "Semester-1/Cpp/Pointers.md",
        "# Pointers\nMerged local edit\n",
        &inspected.revision,
        false,
    )
    .expect("save with inspected disk revision");
    assert_ne!(resolved.revision, inspected.revision);
    assert_eq!(
        fs::read_to_string(&target).expect("read resolved"),
        "# Pointers\nMerged local edit\n"
    );

    let _ = fs::remove_dir_all(raw_root);
}

#[test]
fn deleted_note_on_disk_requires_explicit_recreate_confirmation() {
    let raw_root = make_temp_workspace("deleted-open");
    let root = validate_workspace_root(&raw_root).expect("valid root");
    let created = create_note_in_root(&root, "Semester-1/Cpp", "DeletedSoon", "# Draft\n")
        .expect("create note");
    let target = root.join(&created.document.relative_path);
    fs::remove_file(&target).expect("external delete");

    let err = write_note_in_root(
        &root,
        &created.document.relative_path,
        "# Draft\nUnsaved edits\n",
        &created.document.revision,
        false,
    )
    .expect_err("saving to missing file without recreate must fail cleanly");
    assert_eq!(err.code, "PATH_NOT_FOUND");
    assert_eq!(err.action.as_deref(), Some("resolve_conflict"));
    assert!(!target.exists());

    // Explicit recreate recovers safely.
    write_note_in_root(
        &root,
        &created.document.relative_path,
        "# Draft\nUnsaved edits\n",
        "",
        true,
    )
    .expect("explicit recreate succeeds");
    assert_eq!(
        fs::read_to_string(&target).expect("read recreated"),
        "# Draft\nUnsaved edits\n"
    );

    let _ = fs::remove_dir_all(raw_root);
}

#[test]
fn create_note_never_overwrites_existing_and_validates_titles() {
    let raw_root = make_temp_workspace("create-collision");
    let root = validate_workspace_root(&raw_root).expect("valid root");
    let existing = root.join("Semester-1/Cpp/Variables.md");
    fs::write(&existing, "# Original Variables\n").expect("seed existing");

    let err = create_note_in_root(&root, "Semester-1/Cpp", "Variables", "# Replacement\n")
        .expect_err("creating duplicate filename must fail");
    assert_eq!(err.code, "FILE_ALREADY_EXISTS");
    assert_eq!(
        fs::read_to_string(&existing).expect("read original"),
        "# Original Variables\n"
    );

    for bad_title in ["", "   ", ".", "..", ".hidden", ".md"] {
        let title_err = sanitize_note_title(bad_title).expect_err("invalid title must be rejected");
        assert_eq!(title_err.code, "INVALID_NOTE_TITLE", "title={bad_title:?}");
    }

    let (display, filename) = sanitize_note_title("  Week 1/2 Notes.md ").expect("valid title");
    assert_eq!(display, "Week 1-2 Notes");
    assert_eq!(filename, "Week 1-2 Notes.md");

    let _ = fs::remove_dir_all(raw_root);
}

#[test]
fn rejects_invalid_utf8_non_markdown_and_symlink_or_traversal_paths() {
    let raw_root = make_temp_workspace("security");
    let outside_raw = make_temp_workspace("outside");
    let root = validate_workspace_root(&raw_root).expect("valid root");
    let outside = validate_workspace_root(&outside_raw).expect("valid outside");

    let bad_utf8 = root.join("Semester-1/Cpp/Corrupt.md");
    let raw_bytes = vec![0xff, 0xfe, 0x00, b'a'];
    fs::write(&bad_utf8, &raw_bytes).expect("write invalid utf8");
    let utf8_err = read_note_from_root(&root, "Semester-1/Cpp/Corrupt.md")
        .expect_err("invalid UTF-8 must fail without lossy conversion");
    assert_eq!(utf8_err.code, "INVALID_UTF8");
    assert_eq!(fs::read(&bad_utf8).expect("raw bytes preserved"), raw_bytes);

    let non_md_err =
        read_note_from_root(&root, "Semester-1/Cpp/brainstorm.json").expect_err("reject non-md");
    assert_eq!(non_md_err.code, "INVALID_NOTE_TARGET");

    for bad in ["../outside/Secret.md", "/etc/passwd.md", "a\0b.md"] {
        let err = read_note_from_root(&root, bad).expect_err("reject unsafe read path");
        assert_eq!(err.code, "PATH_OUTSIDE_WORKSPACE");
        let write_err = write_note_in_root(&root, bad, "x", "sha256:0", false)
            .expect_err("reject unsafe write path");
        assert_eq!(write_err.code, "PATH_OUTSIDE_WORKSPACE");
    }

    #[cfg(unix)]
    {
        fs::write(outside.join("Secret.md"), "# Secret\n").expect("seed outside");
        std::os::unix::fs::symlink(
            outside.join("Secret.md"),
            root.join("Semester-1/Cpp/Leak.md"),
        )
        .expect("create symlink note");
        let sym_read = read_note_from_root(&root, "Semester-1/Cpp/Leak.md")
            .expect_err("reject symlink note read");
        assert_eq!(sym_read.code, "PATH_OUTSIDE_WORKSPACE");

        let sym_write = write_note_in_root(&root, "Semester-1/Cpp/Leak.md", "x", "sha256:0", false)
            .expect_err("reject symlink note write");
        assert_eq!(sym_write.code, "PATH_OUTSIDE_WORKSPACE");
        assert_eq!(
            fs::read_to_string(outside.join("Secret.md")).expect("outside untouched"),
            "# Secret\n"
        );
    }

    let _ = fs::remove_dir_all(raw_root);
    let _ = fs::remove_dir_all(outside_raw);
}

#[cfg(unix)]
#[test]
fn read_only_note_fails_safely_without_stray_temp_files() {
    use std::os::unix::fs::PermissionsExt;

    let raw_root = make_temp_workspace("readonly");
    let root = validate_workspace_root(&raw_root).expect("valid root");
    let created = create_note_in_root(&root, "Semester-1/Cpp", "Locked", "# Original\n")
        .expect("create note");
    let target = root.join(&created.document.relative_path);

    let mut perms = fs::metadata(&target).expect("meta").permissions();
    perms.set_mode(0o444);
    fs::set_permissions(&target, perms).expect("set read-only");

    let err = write_note_in_root(
        &root,
        &created.document.relative_path,
        "# Modified\n",
        &created.document.revision,
        false,
    )
    .expect_err("read-only note must fail cleanly");
    assert_eq!(err.code, "WORKSPACE_ACCESS_DENIED");
    assert_eq!(
        fs::read_to_string(&target).expect("disk intact"),
        "# Original\n"
    );

    let parent_entries: Vec<String> = fs::read_dir(root.join("Semester-1/Cpp"))
        .expect("read dir")
        .filter_map(|e| e.ok())
        .map(|e| e.file_name().to_string_lossy().to_string())
        .collect();
    assert_eq!(parent_entries, vec!["Locked.md".to_string()]);

    let mut restore = fs::metadata(&target).expect("meta").permissions();
    restore.set_mode(0o644);
    let _ = fs::set_permissions(&target, restore);
    let _ = fs::remove_dir_all(raw_root);
}

#[test]
fn reads_nested_fixture_note_non_destructively() {
    let nested_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../tests/fixtures/nested");
    let root = validate_workspace_root(&nested_dir).expect("nested fixture valid");
    let doc = read_note_from_root(&root, "Semester-1/Cpp/Variables.md").expect("read fixture note");
    assert_eq!(doc.title, "Variables");
    assert!(!doc.content.is_empty());
    assert!(doc.revision.starts_with("sha256:"));
}
