use std::fs;
use std::path::{Path, PathBuf};
use std::time::{Instant, SystemTime, UNIX_EPOCH};

use praesidium_lib::export::models::ExportSubjectInput;
use praesidium_lib::export::service::export_subject_in_root;
use praesidium_lib::search::models::{SearchScope, SearchWorkspaceInput};
use praesidium_lib::search::service::search_workspace_in_root;
use praesidium_lib::workspace::models::workspace_id_for_path;
use praesidium_lib::workspace::path_safety::validate_workspace_root;
use praesidium_lib::workspace::scanner::scan_workspace_root;

struct TempDirGuard {
    path: PathBuf,
}

impl Drop for TempDirGuard {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.path);
    }
}

fn create_synthetic_workspace(label: &str, note_count: usize) -> (TempDirGuard, PathBuf) {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .expect("clock after epoch")
        .as_nanos();
    let raw_root = std::env::temp_dir().join(format!("praesidium-bench-{label}-{nanos}"));
    let raw_out = std::env::temp_dir().join(format!("praesidium-bench-out-{label}-{nanos}"));
    fs::create_dir_all(&raw_root).expect("create root");
    fs::create_dir_all(&raw_out).expect("create out");

    let semesters = 5usize;
    let subjects_per_sem = 4usize;

    for s in 1..=semesters {
        for sub in 1..=subjects_per_sem {
            let dir = if sub == 1 {
                raw_root
                    .join(format!("Semester-{s}"))
                    .join(format!("Subject-{sub}"))
                    .join("DeepTopic/SubModule")
            } else {
                raw_root
                    .join(format!("Semester-{s}"))
                    .join(format!("Subject-{sub}"))
            };
            fs::create_dir_all(&dir).expect("create synthetic subject dir");
        }
    }

    let board = serde_json::json!({
        "schemaVersion": 1,
        "cards": [
            {
                "id": "bench-card-1",
                "text": "Validate large graph LOD rendering",
                "column": "decided",
                "tags": ["perf"],
                "order": 0,
                "createdAt": "2026-12-01T10:00:00Z",
                "updatedAt": "2026-12-01T10:00:00Z",
                "promotedNotePath": null
            }
        ]
    });
    fs::write(
        raw_root.join("Semester-1/Subject-1/brainstorm.json"),
        serde_json::to_string(&board).expect("serialize board"),
    )
    .expect("write synthetic brainstorm");

    for idx in 0..note_count {
        let sem = (idx % semesters) + 1;
        let sub = ((idx / semesters) % subjects_per_sem) + 1;
        let base_dir = raw_root
            .join(format!("Semester-{sem}"))
            .join(format!("Subject-{sub}"));

        let file_path = if idx < semesters {
            // Intentional duplicate note titles across semesters.
            base_dir.join("Overview.md")
        } else if sub == 1 && idx % 7 == 0 {
            base_dir.join(format!("DeepTopic/SubModule/Note-{idx:05}.md"))
        } else {
            base_dir.join(format!("Note-{idx:05}.md"))
        };

        let link_target = if idx > semesters {
            format!("Note-{:05}", idx - 1)
        } else {
            "Semester-2/Subject-2/Overview".to_string()
        };
        let marker = if idx % 10 == 0 {
            "benchmark-anchor-token"
        } else {
            "standard study material"
        };

        let body = format!(
            "# Concept {idx}\n\nSynthetic knowledge entry covering {marker} and referencing [[{link_target}]].\n"
        );
        fs::write(&file_path, body).expect("write synthetic note");
    }

    let _guard_out = &raw_out;
    (TempDirGuard { path: raw_root }, _guard_out.to_path_buf())
}

fn measure_dataset(note_count: usize) {
    let (guard, out_dir) = create_synthetic_workspace(&format!("n{note_count}"), note_count);
    let root = validate_workspace_root(&guard.path).expect("valid synthetic root");
    let ws_id = workspace_id_for_path(&root);

    let t_scan = Instant::now();
    let scan = scan_workspace_root(&root, &ws_id, "Benchmark", &mut |_, _| {})
        .expect("scan synthetic workspace");
    let scan_ms = t_scan.elapsed().as_secs_f64() * 1000.0;

    assert_eq!(scan.total_notes, note_count);
    assert!(scan.warnings.is_empty());

    let t_search_titles = Instant::now();
    let titles_res = search_workspace_in_root(
        &root,
        &SearchWorkspaceInput {
            query: "Note-0001".to_string(),
            scope: SearchScope::Titles,
            limit: Some(50),
        },
    )
    .expect("titles search");
    let search_titles_ms = t_search_titles.elapsed().as_secs_f64() * 1000.0;
    assert!(!titles_res.matches.is_empty());

    let t_search_full = Instant::now();
    let full_res = search_workspace_in_root(
        &root,
        &SearchWorkspaceInput {
            query: "benchmark-anchor-token".to_string(),
            scope: SearchScope::All,
            limit: Some(50),
        },
    )
    .expect("fulltext search");
    let search_full_ms = t_search_full.elapsed().as_secs_f64() * 1000.0;
    assert_eq!(full_res.total_matches, note_count.div_ceil(10));

    let export_dest = out_dir.join(format!("Subject1-{note_count}.md"));
    let t_export = Instant::now();
    let export_res = export_subject_in_root(
        &root,
        "Benchmark",
        &ExportSubjectInput {
            subject_relative_path: "Semester-1/Subject-1".to_string(),
            destination_path: export_dest.to_string_lossy().to_string(),
            include_linked_notes: true,
            include_brainstorm: true,
            allow_overwrite: true,
        },
    )
    .expect("export synthetic subject");
    let export_ms = t_export.elapsed().as_secs_f64() * 1000.0;
    assert!(export_res.exported_note_count >= 1);
    assert!(export_res.included_brainstorm);

    println!(
        "BENCH_RESULT notes={note_count} nodes={} edges={} wikilinks={} scan_ms={scan_ms:.2} search_titles_ms={search_titles_ms:.2} search_full_ms={search_full_ms:.2} export_ms={export_ms:.2}",
        scan.nodes.len(),
        scan.edges.len(),
        scan.wikilinks.len()
    );

    let _ = Path::new(&out_dir);
    let _ = fs::remove_dir_all(out_dir);
}

#[test]
fn synthetic_100_notes_meets_scan_search_export_sanity() {
    measure_dataset(100);
}

#[test]
#[ignore = "Run explicitly in release mode to record PERFORMANCE_BUDGET.md metrics"]
fn benchmark_100_1000_5000_synthetic_workspaces() {
    for count in [100usize, 1_000, 5_000] {
        measure_dataset(count);
    }
}
