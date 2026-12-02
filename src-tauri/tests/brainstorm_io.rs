use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

use notify::event::{CreateKind, DataChange, ModifyKind};
use notify::{Event, EventKind};
use praesidium_lib::brainstorm::models::{
    BrainstormBoard, BrainstormCard, BrainstormColumn, BrainstormRecoveryMode,
    BRAINSTORM_SCHEMA_VERSION,
};
use praesidium_lib::brainstorm::service::{
    load_brainstorm_from_root, recover_brainstorm_in_root, save_brainstorm_in_root,
};
use praesidium_lib::brainstorm::validator::is_valid_rfc3339_timestamp;
use praesidium_lib::watcher::classifier::{requires_workspace_rescan, DebounceBatcher};
use praesidium_lib::watcher::models::WatchChangeKind;
use praesidium_lib::workspace::path_safety::validate_workspace_root;

fn make_temp_workspace(label: &str) -> PathBuf {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .expect("clock after epoch")
        .as_nanos();
    let dir = std::env::temp_dir().join(format!("praesidium-brainstorm-{label}-{nanos}"));
    fs::create_dir_all(dir.join("Semester-1/Cpp")).expect("create nested dirs");
    dir
}

fn sample_card(id: &str, text: &str, column: BrainstormColumn, order: f64) -> BrainstormCard {
    BrainstormCard {
        id: id.to_string(),
        text: text.to_string(),
        column,
        tags: vec!["cpp".to_string()],
        order,
        created_at: "2026-12-01T12:00:00Z".to_string(),
        updated_at: "2026-12-01T12:00:00Z".to_string(),
        promoted_note_path: None,
    }
}

#[test]
fn missing_file_loads_empty_and_save_reload_round_trips_all_columns() {
    let raw_root = make_temp_workspace("roundtrip");
    let root = validate_workspace_root(&raw_root).expect("valid root");

    let initial = load_brainstorm_from_root(&root, "Semester-1/Cpp").expect("load missing");
    assert!(!initial.exists_on_disk);
    assert_eq!(initial.revision, None);
    assert_eq!(initial.board.schema_version, BRAINSTORM_SCHEMA_VERSION);
    assert!(initial.board.cards.is_empty());
    assert!(!root.join("Semester-1/Cpp/brainstorm.json").exists());

    let board = BrainstormBoard {
        schema_version: 1,
        cards: vec![
            sample_card("c-raw-2", "Second raw", BrainstormColumn::Raw, 5.0),
            sample_card("c-raw-1", "First raw", BrainstormColumn::Raw, 1.0),
            sample_card(
                "c-exp-1",
                "Compare smart pointers",
                BrainstormColumn::Exploring,
                0.0,
            ),
            sample_card(
                "c-dec-1",
                "Use RAII pattern",
                BrainstormColumn::Decided,
                0.0,
            ),
            BrainstormCard {
                promoted_note_path: Some("Semester-1/Cpp/Pointers.md".to_string()),
                ..sample_card(
                    "c-done-1",
                    "Pointer arithmetic",
                    BrainstormColumn::Done,
                    0.0,
                )
            },
        ],
    };

    let saved = save_brainstorm_in_root(&root, "Semester-1/Cpp", board, None, false)
        .expect("save initial board");
    assert!(saved.revision.starts_with("sha256:"));
    assert_eq!(saved.board.cards.len(), 5);
    // Ordering within Raw should place c-raw-1 (order 1.0 -> 0) before c-raw-2 (order 5.0 -> 1).
    let raw_ids: Vec<&str> = saved
        .board
        .cards
        .iter()
        .filter(|c| c.column == BrainstormColumn::Raw)
        .map(|c| c.id.as_str())
        .collect();
    assert_eq!(raw_ids, vec!["c-raw-1", "c-raw-2"]);

    let reloaded = load_brainstorm_from_root(&root, "Semester-1/Cpp").expect("reload board");
    assert!(reloaded.exists_on_disk);
    assert_eq!(reloaded.revision.as_deref(), Some(saved.revision.as_str()));
    assert_eq!(reloaded.board, saved.board);

    let _ = fs::remove_dir_all(raw_root);
}

#[test]
fn external_conflict_and_delete_are_detected_without_silent_overwrite() {
    let raw_root = make_temp_workspace("conflict");
    let root = validate_workspace_root(&raw_root).expect("valid root");
    let board_path = root.join("Semester-1/Cpp/brainstorm.json");

    let first = save_brainstorm_in_root(
        &root,
        "Semester-1/Cpp",
        BrainstormBoard {
            schema_version: 1,
            cards: vec![sample_card("c-1", "Initial", BrainstormColumn::Raw, 0.0)],
        },
        None,
        false,
    )
    .expect("initial save");

    // External tool overwrites brainstorm.json.
    let external_json = r#"{
  "schemaVersion": 1,
  "cards": [
    {
      "id": "ext-1",
      "text": "External card",
      "column": "decided",
      "tags": ["external"],
      "order": 0,
      "createdAt": "2026-12-01T12:00:00Z",
      "updatedAt": "2026-12-01T12:00:00Z",
      "promotedNotePath": null
    }
  ]
}
"#;
    fs::write(&board_path, external_json).expect("external edit");

    let err = save_brainstorm_in_root(
        &root,
        "Semester-1/Cpp",
        BrainstormBoard {
            schema_version: 1,
            cards: vec![sample_card(
                "local-1",
                "Local edit",
                BrainstormColumn::Raw,
                0.0,
            )],
        },
        Some(&first.revision),
        false,
    )
    .expect_err("stale revision must fail with FILE_CONFLICT");
    assert_eq!(err.code, "FILE_CONFLICT");
    assert_eq!(
        fs::read_to_string(&board_path).expect("external preserved"),
        external_json
    );

    // Explicit None expected_revision when file already exists must also reject with FILE_CONFLICT.
    let create_conflict = save_brainstorm_in_root(
        &root,
        "Semester-1/Cpp",
        BrainstormBoard::default(),
        None,
        false,
    )
    .expect_err("saving with None over existing file must conflict");
    assert_eq!(create_conflict.code, "FILE_CONFLICT");

    // External delete triggers PATH_NOT_FOUND unless allow_recreate_missing is true.
    fs::remove_file(&board_path).expect("delete board externally");
    let missing_err = save_brainstorm_in_root(
        &root,
        "Semester-1/Cpp",
        BrainstormBoard::default(),
        Some(&first.revision),
        false,
    )
    .expect_err("deleted file without recreate flag fails");
    assert_eq!(missing_err.code, "PATH_NOT_FOUND");

    let recreated = save_brainstorm_in_root(
        &root,
        "Semester-1/Cpp",
        BrainstormBoard {
            schema_version: 1,
            cards: vec![sample_card(
                "rec-1",
                "Recovered",
                BrainstormColumn::Raw,
                0.0,
            )],
        },
        Some(&first.revision),
        true,
    )
    .expect("recreate with explicit flag succeeds");
    assert_eq!(recreated.board.cards[0].id, "rec-1");

    let _ = fs::remove_dir_all(raw_root);
}

#[test]
fn malformed_json_and_duplicate_ids_preserve_original_and_recover_safely() {
    let raw_root = make_temp_workspace("malformed");
    let root = validate_workspace_root(&raw_root).expect("valid root");
    let board_path = root.join("Semester-1/Cpp/brainstorm.json");

    // Read malformed fixture directly from tests/fixtures/malformed-brainstorm.
    let fixture_malformed = fs::read_to_string(
        Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../tests/fixtures/malformed-brainstorm/Semester-1/Cpp/brainstorm.json"),
    )
    .expect("read malformed fixture");
    fs::write(&board_path, &fixture_malformed).expect("seed malformed");

    let malformed_err =
        load_brainstorm_from_root(&root, "Semester-1/Cpp").expect_err("reject malformed JSON");
    assert_eq!(malformed_err.code, "BRAINSTORM_INVALID_JSON");
    assert_eq!(
        fs::read_to_string(&board_path).expect("malformed file preserved"),
        fixture_malformed
    );

    let reset_res = recover_brainstorm_in_root(
        &root,
        "Semester-1/Cpp",
        BrainstormRecoveryMode::BackupAndReset,
    )
    .expect("backup and reset succeeds");
    assert!(reset_res
        .backup_relative_path
        .starts_with("Semester-1/Cpp/brainstorm.corrupt-"));
    assert_eq!(
        fs::read_to_string(root.join(&reset_res.backup_relative_path)).expect("read backup"),
        fixture_malformed
    );
    assert!(reset_res.document.board.cards.is_empty());

    // Duplicate IDs (`E-18`) preserved and repairable with backup.
    let dup_json = r#"{
  "schemaVersion": 1,
  "cards": [
    {
      "id": "dup-1",
      "text": "First idea",
      "column": "raw",
      "tags": [],
      "order": 0,
      "createdAt": "2026-12-01T12:00:00Z",
      "updatedAt": "2026-12-01T12:00:00Z",
      "promotedNotePath": null
    },
    {
      "id": "dup-1",
      "text": "Second idea",
      "column": "exploring",
      "tags": ["dsa"],
      "order": 0,
      "createdAt": "2026-12-01T12:05:00Z",
      "updatedAt": "2026-12-01T12:05:00Z",
      "promotedNotePath": null
    }
  ]
}
"#;
    fs::write(&board_path, dup_json).expect("seed duplicate IDs");
    let dup_err =
        load_brainstorm_from_root(&root, "Semester-1/Cpp").expect_err("reject duplicate IDs");
    assert_eq!(dup_err.code, "BRAINSTORM_DUPLICATE_ID");
    assert_eq!(
        fs::read_to_string(&board_path).expect("duplicate file untouched"),
        dup_json
    );

    let repaired = recover_brainstorm_in_root(
        &root,
        "Semester-1/Cpp",
        BrainstormRecoveryMode::BackupAndRepairDuplicates,
    )
    .expect("repair duplicate IDs");
    assert_eq!(repaired.document.board.cards.len(), 2);
    assert_ne!(
        repaired.document.board.cards[0].id,
        repaired.document.board.cards[1].id
    );
    assert_eq!(
        fs::read_to_string(root.join(&repaired.backup_relative_path)).expect("dup backup"),
        dup_json
    );

    let _ = fs::remove_dir_all(raw_root);
}

#[test]
fn unsupported_schema_version_is_never_rewritten_and_validation_enforces_safety() {
    let raw_root = make_temp_workspace("schema-and-safety");
    let outside_raw = make_temp_workspace("outside");
    let root = validate_workspace_root(&raw_root).expect("valid root");
    let outside = validate_workspace_root(&outside_raw).expect("valid outside");
    let board_path = root.join("Semester-1/Cpp/brainstorm.json");

    // E-17: Unsupported schemaVersion must never be rewritten even by recovery.
    let v2_json = r#"{"schemaVersion": 2, "cards": [{"futureField": true}]}"#;
    fs::write(&board_path, v2_json).expect("write v2");
    let v2_err = load_brainstorm_from_root(&root, "Semester-1/Cpp").expect_err("reject v2");
    assert_eq!(v2_err.code, "BRAINSTORM_SCHEMA_UNSUPPORTED");

    let recover_v2_err = recover_brainstorm_in_root(
        &root,
        "Semester-1/Cpp",
        BrainstormRecoveryMode::BackupAndReset,
    )
    .expect_err("refuse to rewrite unsupported schema version");
    assert_eq!(recover_v2_err.code, "BRAINSTORM_SCHEMA_UNSUPPORTED");
    assert_eq!(
        fs::read_to_string(&board_path).expect("v2 untouched"),
        v2_json
    );
    let _ = fs::remove_file(&board_path);

    // Invalid UTF-8 preserved untouched.
    let bad_bytes = vec![0xff, 0xfe, b'{', b'}'];
    fs::write(&board_path, &bad_bytes).expect("write invalid utf8");
    let utf8_err = load_brainstorm_from_root(&root, "Semester-1/Cpp").expect_err("reject utf8");
    assert_eq!(utf8_err.code, "INVALID_UTF8");
    assert_eq!(fs::read(&board_path).expect("bytes untouched"), bad_bytes);
    let _ = fs::remove_file(&board_path);

    // Timestamp & path traversal validation.
    assert!(is_valid_rfc3339_timestamp("2024-02-29T23:59:59Z"));
    assert!(is_valid_rfc3339_timestamp("2026-12-01T12:00:00.250+05:30"));
    assert!(!is_valid_rfc3339_timestamp("2025-02-29T12:00:00Z"));
    assert!(!is_valid_rfc3339_timestamp("not-a-timestamp"));

    let mut bad_promo = sample_card("p-1", "Idea", BrainstormColumn::Decided, 0.0);
    bad_promo.promoted_note_path = Some("../outside/Leak.md".to_string());
    let promo_err = save_brainstorm_in_root(
        &root,
        "Semester-1/Cpp",
        BrainstormBoard {
            schema_version: 1,
            cards: vec![bad_promo],
        },
        None,
        false,
    )
    .expect_err("reject unsafe promotedNotePath");
    assert_eq!(promo_err.code, "BRAINSTORM_INVALID_JSON");

    // Path traversal, root, hidden folder, symlink rejection.
    assert_eq!(
        load_brainstorm_from_root(&root, "")
            .expect_err("reject empty subject")
            .code,
        "INVALID_BRAINSTORM_SUBJECT"
    );
    assert_eq!(
        load_brainstorm_from_root(&root, "../outside")
            .expect_err("reject traversal")
            .code,
        "PATH_OUTSIDE_WORKSPACE"
    );
    assert_eq!(
        load_brainstorm_from_root(&root, ".hidden")
            .expect_err("reject hidden")
            .code,
        "INVALID_BRAINSTORM_SUBJECT"
    );

    #[cfg(unix)]
    {
        std::os::unix::fs::symlink(outside.join("Semester-1/Cpp"), root.join("Semester-1/Link"))
            .expect("create symlink dir");
        assert_eq!(
            load_brainstorm_from_root(&root, "Semester-1/Link")
                .expect_err("reject symlink subject")
                .code,
            "PATH_OUTSIDE_WORKSPACE"
        );
    }

    let _ = fs::remove_dir_all(raw_root);
    let _ = fs::remove_dir_all(outside_raw);
}

#[cfg(unix)]
#[test]
fn read_only_subject_folder_rejects_save_without_leaving_temp_files() {
    use std::os::unix::fs::PermissionsExt;

    let raw_root = make_temp_workspace("readonly");
    let root = validate_workspace_root(&raw_root).expect("valid root");
    let subject_dir = root.join("Semester-1/Cpp");

    let mut perms = fs::metadata(&subject_dir).expect("meta").permissions();
    perms.set_mode(0o555);
    fs::set_permissions(&subject_dir, perms).expect("set read-only");

    let err = save_brainstorm_in_root(
        &root,
        "Semester-1/Cpp",
        BrainstormBoard {
            schema_version: 1,
            cards: vec![sample_card(
                "c-1",
                "Cannot save",
                BrainstormColumn::Raw,
                0.0,
            )],
        },
        None,
        false,
    )
    .expect_err("readonly subject must fail cleanly");
    assert_eq!(err.code, "WORKSPACE_ACCESS_DENIED");

    let mut restore = fs::metadata(&subject_dir).expect("meta").permissions();
    restore.set_mode(0o755);
    fs::set_permissions(&subject_dir, restore).expect("restore writable");

    let entries: Vec<String> = fs::read_dir(&subject_dir)
        .expect("read_dir")
        .filter_map(|e| e.ok())
        .map(|e| e.file_name().to_string_lossy().to_string())
        .collect();
    assert!(entries.is_empty(), "no stray files left: {entries:?}");

    let _ = fs::remove_dir_all(raw_root);
}

#[test]
fn watcher_classifier_tracks_brainstorm_json_without_triggering_graph_rescan() {
    let raw_root = make_temp_workspace("watcher-brainstorm");
    let root = validate_workspace_root(&raw_root).expect("valid root");
    let board_path = root.join("Semester-1/Cpp/brainstorm.json");
    fs::write(&board_path, r#"{"schemaVersion":1,"cards":[]}"#).expect("seed board");

    let mut batcher = DebounceBatcher::default();
    let mut create_ev = Event::new(EventKind::Create(CreateKind::File));
    create_ev.paths.push(board_path.clone());
    batcher.ingest_event(&root, &create_ev);

    let mut modify_ev = Event::new(EventKind::Modify(ModifyKind::Data(DataChange::Content)));
    modify_ev.paths.push(board_path);
    batcher.ingest_event(&root, &modify_ev);

    let (changes, overflow, _) = batcher.drain_batch();
    assert!(!overflow);
    assert_eq!(changes.len(), 1);
    assert_eq!(changes[0].relative_path, "Semester-1/Cpp/brainstorm.json");
    assert_eq!(changes[0].kind, WatchChangeKind::Created);
    assert!(changes[0].is_brainstorm);
    assert!(!changes[0].is_markdown);
    assert!(!requires_workspace_rescan(&changes, overflow));

    let _ = fs::remove_dir_all(raw_root);
}
