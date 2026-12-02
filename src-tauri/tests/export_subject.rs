use std::fs;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

use praesidium_lib::export::models::{
    ExportFileSection, ExportSubjectInput, SubjectExportPreviewInput,
};
use praesidium_lib::export::service::{export_subject_in_root, preview_subject_export_in_root};
use praesidium_lib::workspace::path_safety::validate_workspace_root;

fn make_temp_workspace(label: &str) -> PathBuf {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .expect("clock after epoch")
        .as_nanos();
    let dir = std::env::temp_dir().join(format!("praesidium-export-{label}-{nanos}"));
    fs::create_dir_all(dir.join("Semester-1/Cpp")).expect("create sem1/cpp");
    fs::create_dir_all(dir.join("Semester-1/Math")).expect("create sem1/math");
    dir
}

#[test]
fn export_subject_deterministically_merges_notes_and_optional_inclusions() {
    let raw_root = make_temp_workspace("merge");
    let raw_out = make_temp_workspace("dest");
    let root = validate_workspace_root(&raw_root).expect("valid root");
    let out_dir = validate_workspace_root(&raw_out).expect("valid out dir");

    let intro_path = root.join("Semester-1/Cpp/01-Intro.md");
    let ptr_path = root.join("Semester-1/Cpp/02-Pointers.md");
    let math_path = root.join("Semester-1/Math/Matrices.md");

    fs::write(&intro_path, "# Intro\nBasics and [[Pointers]].\n").expect("write intro");
    fs::write(
        &ptr_path,
        "# Pointers\nSee [[Matrices]] for row-major indexing.\n",
    )
    .expect("write pointers");
    fs::write(&math_path, "# Matrices\n2D layout notes.\n").expect("write external math");

    let valid_board = serde_json::json!({
        "schemaVersion": 1,
        "cards": [
            {
                "id": "card-1",
                "text": "Review RAII lifetimes",
                "column": "decided",
                "tags": ["memory"],
                "order": 0,
                "createdAt": "2026-12-01T10:00:00Z",
                "updatedAt": "2026-12-01T10:00:00Z",
                "promotedNotePath": null
            }
        ]
    });
    let board_path = root.join("Semester-1/Cpp/brainstorm.json");
    fs::write(
        &board_path,
        serde_json::to_string_pretty(&valid_board).expect("serialize board"),
    )
    .expect("write board");

    let before_intro = fs::read_to_string(&intro_path).expect("read intro");
    let before_math = fs::read_to_string(&math_path).expect("read math");

    // 1. Preview without optional inclusions covers subject notes only.
    let preview_default = preview_subject_export_in_root(
        &root,
        &SubjectExportPreviewInput {
            subject_relative_path: "Semester-1/Cpp".to_string(),
            include_linked_notes: false,
            include_brainstorm: false,
        },
    )
    .expect("default preview");
    assert_eq!(preview_default.suggested_file_name, "Cpp-export.md");
    assert_eq!(preview_default.files.len(), 2);
    assert_eq!(
        preview_default.files[0].relative_path,
        "Semester-1/Cpp/01-Intro.md"
    );
    assert_eq!(
        preview_default.files[1].relative_path,
        "Semester-1/Cpp/02-Pointers.md"
    );
    assert!(!preview_default.has_brainstorm_board);

    // 2. Preview with linked notes + brainstorm appends external resolved note & counts board cards.
    let preview_full = preview_subject_export_in_root(
        &root,
        &SubjectExportPreviewInput {
            subject_relative_path: "Semester-1/Cpp".to_string(),
            include_linked_notes: true,
            include_brainstorm: true,
        },
    )
    .expect("full preview");
    assert_eq!(preview_full.files.len(), 3);
    assert_eq!(
        preview_full.files[2].section,
        ExportFileSection::LinkedExternalNote
    );
    assert_eq!(
        preview_full.files[2].relative_path,
        "Semester-1/Math/Matrices.md"
    );
    assert!(preview_full.has_brainstorm_board);
    assert_eq!(preview_full.brainstorm_card_count, 1);

    // 3. Export strictly subject notes by default.
    let subject_only_dest = out_dir.join("Cpp-only.md");
    let res_default = export_subject_in_root(
        &root,
        "Study-Notes",
        &ExportSubjectInput {
            subject_relative_path: "Semester-1/Cpp".to_string(),
            destination_path: subject_only_dest.to_string_lossy().to_string(),
            include_linked_notes: false,
            include_brainstorm: false,
            allow_overwrite: false,
        },
    )
    .expect("subject-only export");
    assert_eq!(res_default.exported_note_count, 2);
    assert_eq!(res_default.linked_external_count, 0);
    assert!(!res_default.included_brainstorm);

    let default_text = fs::read_to_string(&subject_only_dest).expect("read exported md");
    assert!(default_text.contains("# Cpp — Subject Export"));
    assert!(default_text.contains("## 01-Intro"));
    assert!(default_text.contains("## 02-Pointers"));
    assert!(!default_text.contains("## Linked External Notes"));
    assert!(!default_text.contains("## Brainstorm Board"));

    // 4. Export with optional linked external notes + brainstorm summary.
    let full_dest = out_dir.join("Cpp-full.md");
    let res_full = export_subject_in_root(
        &root,
        "Study-Notes",
        &ExportSubjectInput {
            subject_relative_path: "Semester-1/Cpp".to_string(),
            destination_path: full_dest.to_string_lossy().to_string(),
            include_linked_notes: true,
            include_brainstorm: true,
            allow_overwrite: false,
        },
    )
    .expect("full export");
    assert_eq!(res_full.exported_note_count, 2);
    assert_eq!(res_full.linked_external_count, 1);
    assert!(res_full.included_brainstorm);

    let full_text = fs::read_to_string(&full_dest).expect("read full exported md");
    assert!(full_text.contains("## Linked External Notes"));
    assert!(full_text.contains("### Matrices"));
    assert!(full_text.contains("## Brainstorm Board"));
    assert!(full_text.contains("Review RAII lifetimes (`#memory`)"));

    // Source files remain completely untouched.
    assert_eq!(
        fs::read_to_string(&intro_path).expect("after intro"),
        before_intro
    );
    assert_eq!(
        fs::read_to_string(&math_path).expect("after math"),
        before_math
    );

    let _ = fs::remove_dir_all(raw_root);
    let _ = fs::remove_dir_all(raw_out);
}

#[test]
fn export_subject_enforces_overwrite_confirmation_and_protects_sources() {
    let raw_root = make_temp_workspace("overwrite");
    let raw_out = make_temp_workspace("overwrite-dest");
    let root = validate_workspace_root(&raw_root).expect("valid root");
    let out_dir = validate_workspace_root(&raw_out).expect("valid out");

    let source_note = root.join("Semester-1/Cpp/Notes.md");
    fs::write(&source_note, "# Notes\nCanonical content.\n").expect("write source");

    let existing_dest = out_dir.join("Existing.md");
    fs::write(&existing_dest, "# Pre-existing file\nKeep me safe!\n").expect("write dest");

    // E-25: Existing destination fails unless allow_overwrite is true.
    let err = export_subject_in_root(
        &root,
        "Study-Notes",
        &ExportSubjectInput {
            subject_relative_path: "Semester-1/Cpp".to_string(),
            destination_path: existing_dest.to_string_lossy().to_string(),
            include_linked_notes: false,
            include_brainstorm: false,
            allow_overwrite: false,
        },
    )
    .expect_err("must require overwrite confirmation");
    assert_eq!(err.code, "FILE_ALREADY_EXISTS");
    assert_eq!(
        fs::read_to_string(&existing_dest).expect("read untouched dest"),
        "# Pre-existing file\nKeep me safe!\n"
    );

    // Explicit overwrite succeeds.
    export_subject_in_root(
        &root,
        "Study-Notes",
        &ExportSubjectInput {
            subject_relative_path: "Semester-1/Cpp".to_string(),
            destination_path: existing_dest.to_string_lossy().to_string(),
            include_linked_notes: false,
            include_brainstorm: false,
            allow_overwrite: true,
        },
    )
    .expect("explicit overwrite succeeds");
    assert!(fs::read_to_string(&existing_dest)
        .expect("read overwritten")
        .contains("Canonical content."));

    // Attempting to overwrite the exported source note itself must fail even with allow_overwrite.
    let conflict_err = export_subject_in_root(
        &root,
        "Study-Notes",
        &ExportSubjectInput {
            subject_relative_path: "Semester-1/Cpp".to_string(),
            destination_path: source_note.to_string_lossy().to_string(),
            include_linked_notes: false,
            include_brainstorm: false,
            allow_overwrite: true,
        },
    )
    .expect_err("cannot overwrite source note");
    assert_eq!(conflict_err.code, "EXPORT_SOURCE_CONFLICT");

    // Symlink destination is refused.
    #[cfg(unix)]
    {
        let symlink_dest = out_dir.join("symlink-export.md");
        std::os::unix::fs::symlink(out_dir.join("target.md"), &symlink_dest)
            .expect("create symlink");
        let sym_err = export_subject_in_root(
            &root,
            "Study-Notes",
            &ExportSubjectInput {
                subject_relative_path: "Semester-1/Cpp".to_string(),
                destination_path: symlink_dest.to_string_lossy().to_string(),
                include_linked_notes: false,
                include_brainstorm: false,
                allow_overwrite: true,
            },
        )
        .expect_err("symlink destination rejected");
        assert_eq!(sym_err.code, "EXPORT_UNSAFE_DESTINATION");
    }

    let _ = fs::remove_dir_all(raw_root);
    let _ = fs::remove_dir_all(raw_out);
}

#[test]
fn export_subject_handles_malformed_brainstorm_empty_subject_and_readonly_dest_safely() {
    let raw_root = make_temp_workspace("safety");
    let raw_out = make_temp_workspace("safety-out");
    let root = validate_workspace_root(&raw_root).expect("valid root");
    let out_dir = validate_workspace_root(&raw_out).expect("valid out");

    // Empty Math subject fails cleanly without creating destination.
    let empty_dest = out_dir.join("Math-export.md");
    let empty_err = export_subject_in_root(
        &root,
        "Study-Notes",
        &ExportSubjectInput {
            subject_relative_path: "Semester-1/Math".to_string(),
            destination_path: empty_dest.to_string_lossy().to_string(),
            include_linked_notes: false,
            include_brainstorm: false,
            allow_overwrite: false,
        },
    )
    .expect_err("empty subject fails");
    assert_eq!(empty_err.code, "EXPORT_EMPTY_SUBJECT");
    assert!(!empty_dest.exists());

    // Malformed brainstorm.json is never modified; export warns cleanly and still writes notes.
    fs::write(root.join("Semester-1/Cpp/Note.md"), "# Note\nBody.\n").expect("write note");
    let bad_board_path = root.join("Semester-1/Cpp/brainstorm.json");
    let bad_json = "{ broken json";
    fs::write(&bad_board_path, bad_json).expect("write malformed board");

    let safe_dest = out_dir.join("Cpp-with-warn.md");
    let res = export_subject_in_root(
        &root,
        "Study-Notes",
        &ExportSubjectInput {
            subject_relative_path: "Semester-1/Cpp".to_string(),
            destination_path: safe_dest.to_string_lossy().to_string(),
            include_linked_notes: false,
            include_brainstorm: true,
            allow_overwrite: false,
        },
    )
    .expect("export with malformed brainstorm still writes notes cleanly");
    assert!(!res.included_brainstorm);
    assert!(res
        .warnings
        .iter()
        .any(|w| w.code == "BRAINSTORM_INVALID_JSON"));
    assert_eq!(
        fs::read_to_string(&bad_board_path).expect("malformed board untouched"),
        bad_json
    );

    // E-26: Read-only existing destination fails cleanly leaving no temp files or corruption.
    let ro_dest = out_dir.join("ReadOnly.md");
    fs::write(&ro_dest, "Keep original export").expect("seed ro file");
    let mut perms = fs::metadata(&ro_dest).expect("ro meta").permissions();
    perms.set_readonly(true);
    fs::set_permissions(&ro_dest, perms).expect("set readonly");

    let ro_err = export_subject_in_root(
        &root,
        "Study-Notes",
        &ExportSubjectInput {
            subject_relative_path: "Semester-1/Cpp".to_string(),
            destination_path: ro_dest.to_string_lossy().to_string(),
            include_linked_notes: false,
            include_brainstorm: false,
            allow_overwrite: true,
        },
    )
    .expect_err("readonly target rejected");
    assert_eq!(ro_err.code, "WORKSPACE_ACCESS_DENIED");
    assert_eq!(
        fs::read_to_string(&ro_dest).expect("original readonly content preserved"),
        "Keep original export"
    );

    let leftover_tmps: Vec<_> = fs::read_dir(&out_dir)
        .expect("list out dir")
        .filter_map(|e| e.ok())
        .filter(|e| {
            e.file_name()
                .to_string_lossy()
                .contains(".praesidium-export.")
        })
        .collect();
    assert!(leftover_tmps.is_empty());

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&ro_dest, fs::Permissions::from_mode(0o644));
    }
    let _ = fs::remove_dir_all(raw_root);
    let _ = fs::remove_dir_all(raw_out);
}
