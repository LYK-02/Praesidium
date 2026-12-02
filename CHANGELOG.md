# Changelog

This file tracks project/documentation changes, not proof of shipped application features.

## [0.1.0] — Phase 8/9: Quality, Security Hardening, Linux Packaging & Decision Audit
- **Performance, bundle splitting & graph LOD (`vite.config.ts`, `src/features/graph/{graphLayout.ts,GraphCanvas.tsx}`, `src-tauri/tests/perf_benchmark.rs`, `tests/unit/Phase8Quality.test.tsx`)**:
  - Split Vite production bundle into explicit vendor/editor/graph chunks (`codemirror-core`, `codemirror-lang`, `markdown-sanitizer`, `graph-layout`, `board-dnd`, `react-vendor`), eliminating Vite chunk-size warnings (`index` `277.10 kB` / `81.45 kB` gzip; `codemirror-core` `496.12 kB` / `172.05 kB` gzip).
  - Added adaptive `d3-force` settling iterations (`150` at `>=300` nodes, `90` at `>=1,000` nodes) and non-omitting PixiJS LOD note-label culling (`LOD_NOTE_LABEL_NODE_THRESHOLD = 180`, `LOD_NOTE_LABEL_MIN_ZOOM = 0.85`).
  - Added synthetic `100` / `1,000` / `5,000`-note Rust release benchmarks (`scan_ms=7.50 / 42.48 / 270.68`, `search_titles_ms=1.64 / 4.62 / 24.38`, `search_full_ms=7.08 / 45.20 / 234.85`, `export_ms=11.98 / 47.52 / 320.76`) and frontend 1,000-node/200-node LOD tests.
- **Accessibility & security hardening (`src/features/notes/CodeMirrorEditor.tsx`, `src/features/brainstorm/PromoteCardModal.tsx`, `src-tauri/tauri.conf.json`)**:
  - Raised CodeMirror line-number gutter contrast to `--grey` (`#8a8a93`, `5.47:1` on `--surface`) and active line gutter to `--light` (`#c9c9d0`, `10.54:1` on `--raised`), matching WCAG AA contrast across all UI text tokens; restored trigger element focus when cancelling or pressing `Escape` in `PromoteCardModal`.
  - Tightened `tauri.conf.json` CSP (`default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'`), verified zero network APIs/shell commands/`unsafe` blocks, reviewed `312` npm and `418` Cargo lockfile entries, and tested extended XSS/SVG/form Markdown preview sanitization.
- **Linux `.deb` & `AppImage` builds and decision audit (`src-tauri/tauri.conf.json`, `docs/`, `TASK_TRACKER.md`)**:
  - Built `Praesidium_0.1.0_amd64.deb` (`4.07 MiB`, SHA-256 `dc17b0d9229256ed49c04698e78015163090094306f27d2f9b720f2a6eefced6`) and `Praesidium_0.1.0_amd64.AppImage` (`102.01 MiB`, SHA-256 `53fd609d9ec04424475e8ff9d250749b288e59e6fcd91d297bfa3cb0fbd775ad`); smoke-tested extracted `.deb` binary and `AppImage` launch on Arch Linux `x86_64` Wayland alongside `desktop-file-validate`, `ldd`, and note preservation (`dpkg -i` on Ubuntu/Debian targets documented as pending target OS).
  - Audited technical decisions against code/toolchain (`D-024`, `D-025`), omitting `Framer Motion` in favor of existing CSS transitions, and updated `PERFORMANCE_BUDGET.md`, `ACCEPTANCE_CRITERIA.md`, `KNOWN_ISSUES.md`, `DEPLOYMENT.md`, `PRODUCTION_READINESS.md`, `ENVIRONMENT.md`, `DEPENDENCIES.md`, and `TECH_STACK.md`.

## Unreleased — UI Polish (/unslop): Bastion wordmark, 4px rhythm, semantic tokens & architectural SVG icons (`8100f0f`)
- **Wordmark & UI icons (`src/components/BrandMark.tsx`, `WorkspaceShell.tsx`, `SidebarTree.tsx`, `GraphCanvas.tsx`, `BrainstormCardItem.tsx`, `BrainstormColumn.tsx`)**:
  - Replaced tracked uppercase header text (`PRAESIDIUM`) with the outlined geometric `BastionWordmark` SVG matching `assets/brand/lockups/praesidium-wordmark-dark.svg` and replaced the bordered header status pill with quiet divider-separated tabular metadata.
  - Replaced raw Unicode chevrons, arrows, and `+`/`-` control characters with crisp `1.5`-stroke geometric SVG glyphs (`ChevronRightIcon`, `PlusIcon`, `MinusIcon`, `ArrowDirectionIcon`), added a quiet `live-watch-dot` status indicator and right-aligned tabular note count in `Hierarchy`, and added a live zoom percentage readout (`100%`) in `GraphCanvas`.
- **Spacing, radii, semantic color & motion (`src/styles/tokens.css`, `src/app/App.css`, `src/features/notes/`)**:
  - Aligned sidebar/panel padding, row heights (`32px` tree rows, `32px` standard inputs/buttons, `24px` board compact actions), tree indents (`12px` steps), and nested corner radii (`--radius-lg` `12px` → `--radius-md` `8px` → `--radius-xs` `4px`) to a 4px grid.
  - Added toned `--positive`, `--warning`, `--danger`, and `--border-subtle` tokens so `--accent` (`#9db4ff`) remains exclusive to selection, focus, and wikilinks while conflicts, warnings, and destructive actions stay legible; enforced `tabular-nums`, refined placeholder contrast, unified calm `cubic-bezier(0.22, 1, 0.36, 1)` transitions (respecting `prefers-reduced-motion`), and removed trailing periods from non-test short captions.
- **Tests & design governance**:
  - Extended `tests/unit/WorkspaceShell.test.tsx` and `tests/unit/WorkspaceGraph.test.tsx` to verify the outlined wordmark SVG and tabular zoom toolbar controls; updated `docs/design/DESIGN_SYSTEM.md` and recorded `D-023` in `docs/project-management/DECISIONS.md`.

## Unreleased — Phase 7: Search, command palette, quick capture & subject export
- **Search & Export inclusion decisions (`D-021`, `D-022`)**:
  - Resolved `KNOWN_ISSUES.md` #6/#7 and closed the `Subject export inclusion rules` open decision in `docs/project-management/DECISIONS.md`.
  - Documented plain-text full-text + title/path search scope (`All` / `Titles`) with stale-target revalidation (`E-24`), and deterministic subject Markdown export with optional external `[[wikilink]]` notes and brainstorm summaries plus explicit overwrite confirmation (`E-25`, `E-26`).
- **Rust search & subject export services**:
  - Added `src-tauri/src/search/{mod,models,service}.rs` and `src-tauri/src/commands/search.rs` (`search_workspace`, `revalidate_search_target`), plus `src-tauri/src/export/{mod,models,service}.rs` and `src-tauri/src/commands/export.rs` (`preview_subject_export`, `pick_export_destination`, `export_subject`) registered in `src-tauri/src/lib.rs`.
  - Shared scanner ignore/Markdown helpers cleanly from `src-tauri/src/workspace/scanner.rs`; added integration suites `src-tauri/tests/search_workspace.rs` and `src-tauri/tests/export_subject.rs`.
- **Frontend productivity surfaces, shortcuts, cluster focus & tests**:
  - Added `src/features/search/{types,searchClient,SidebarSearch}.*`, `src/features/command-palette/CommandPaletteModal.tsx`, `src/features/export/{types,exportClient,ExportSubjectModal}.*`, `src/features/productivity/shortcuts.ts`, and `src/state/searchStore.ts`.
  - Extended `graphStore.ts`, `uiStore.ts`, `GraphCanvas.tsx`, `graphLayout.ts`, `CreateNoteModal.tsx`, `WorkspaceShell.tsx`, and `App.css` with `Ctrl+K` Command Palette, `Ctrl+N` Quick Capture (respecting active text inputs/CodeMirror and restoring focus), Graph Cluster Focus mode (`PR-042`), and `Export subject` workflows, plus UI integration tests in `tests/unit/ProductivityPhase7.test.tsx`.

## Unreleased — Phase 6: Card-to-note promotion, collision safety & idempotent retries
- **Post-promotion behavior decision (`D-020`)**:
  - Decided and documented post-promotion behavior in `docs/project-management/DECISIONS.md`, `FEATURE_SPECIFICATIONS.md`, `USER_FLOWS.md`, and `TASK_TRACKER.md`: keep the brainstorm card with `promotedNotePath`, move it to `Done`, stay on the Brainstorm board with an `Open note` action, and silently refresh the graph/sidebar.
- **Rust atomic/idempotent promotion command**:
  - Added `PromoteCardInput` / `PromoteCardResult` in `src-tauri/src/brainstorm/models.rs`, `promote_card_in_root` in `src-tauri/src/brainstorm/service.rs`, and `promote_brainstorm_card` in `src-tauri/src/commands/brainstorm.rs` registered in `src-tauri/src/lib.rs`.
  - Checks `promotedNotePath` existence first for idempotent retries (`alreadyPromoted: true` without creating duplicates, even across stale pre-promotion revision retries), validates board revision conflicts before touching disk, uses collision-safe `create_note_in_root` (`FILE_ALREADY_EXISTS`, `E-19`), and rolls back newly created `.md` notes if saving `brainstorm.json` fails.
  - Added Rust integration tests in `src-tauri/tests/brainstorm_io.rs` covering idempotent retries, filename collision preservation, stale revision conflicts, and read-only board rollback.
- **Frontend promotion modal, card provenance & tests**:
  - Added `promoteBrainstormCard` in `src/features/brainstorm/brainstormClient.ts`, `suggestNoteTitleFromCard` / `buildPromotedNoteContent` in `src/features/brainstorm/boardOperations.ts`, `src/features/brainstorm/PromoteCardModal.tsx`, and `promoteCard` / `lastPromotedOutcome` in `src/state/brainstormStore.ts`.
  - Wired `Promote` and `Open note` actions in `BrainstormCardItem.tsx`, `BrainstormColumn.tsx`, `BrainstormBoard.tsx`, `WorkspaceShell.tsx`, and `App.css`, plus unit and UI tests in `tests/unit/BrainstormBoard.test.tsx`.

## Unreleased — Phase 5: Per-subject brainstorm boards, persistence & recovery
- **Rust brainstorm schema, persistence & recovery**:
  - Added `src-tauri/src/brainstorm/{mod,models,validator,service}.rs` and `src-tauri/src/commands/brainstorm.rs` (`load_brainstorm`, `save_brainstorm`, `recover_brainstorm`) registered in `src-tauri/src/lib.rs`.
  - Implemented strict `schemaVersion: 1` JSON validation (RFC 3339 timestamps, unique card IDs, non-empty bounded text/tags, finite ordering, safe workspace-relative `.md` `promotedNotePath` check), SHA-256 revision conflict detection, atomic dot-temp writes, and explicit `brainstorm.corrupt-*.json` backup recovery while refusing to rewrite unsupported schema versions (`E-16`, `E-17`, `E-18`).
  - Extended `src-tauri/src/watcher/{models,classifier}.rs` with `is_brainstorm` change tracking so external edits/removals of `brainstorm.json` emit `workspace_changed` without triggering full graph rescans.
  - Added malformed fixture `tests/fixtures/malformed-brainstorm/Semester-1/Cpp/brainstorm.json` and Rust integration tests in `src-tauri/tests/brainstorm_io.rs`.
- **Frontend brainstorm board UI, store & accessible movement**:
  - Installed `@dnd-kit/core@6.3.1`, `@dnd-kit/sortable@10.0.0`, and `@dnd-kit/utilities@3.2.2` (MIT) and built `src/features/brainstorm/{types,brainstormClient,boardOperations,BrainstormBoard,BrainstormColumn,BrainstormCardItem}.*`, `src/state/brainstormStore.ts`, and `src/state/uiStore.ts` (`subjectContextTab`).
  - Integrated four-column board (`Raw`, `Exploring`, `Decided`, `Done`) with drag-and-drop plus accessible column `<select>` and directional move buttons (`←`/`↑`/`↓`/`→`), two-step delete/recovery confirmations, conflict/missing/read-only preservation, and unsaved-board navigation guards across `WorkspaceShell.tsx`, `UnsavedChangesModal.tsx`, and `App.css`.
  - Added Vitest unit and UI tests in `tests/unit/BrainstormBoard.test.tsx`.
- **Governance & tracker**:
  - Recorded `D-019` in `docs/project-management/DECISIONS.md`; updated `docs/development/DEPENDENCIES.md`, `docs/architecture/API_SPECIFICATION.md`, `docs/design/VALIDATION_RULES.md`, `TASK_TRACKER.md`, and `MEMORY.md`.

## Unreleased — Phase 4: Wikilinks parser, resolver, typed graph edges & backlinks
- **Rust wikilink parser & resolver (`c395e7c`)**:
  - Added deterministic Markdown wikilink parser and resolver under `src-tauri/src/wikilinks/` (`[[target]]`, `|Alias`, `#Heading`, workspace-relative paths) skipping fenced code blocks, inline code spans, backslash escapes, and `![[embeds]]`.
  - Integrated deduplicated `EdgeType::Wikilink` (`wl:source->target`) graph edge emission and indexed `wikilinks` metadata into workspace scans (`src-tauri/src/workspace/`), plus quiet graph/backlink refresh on external Markdown modifications (`src-tauri/src/watcher/service.rs`).
  - Added wikilink resolution fixture workspace under `tests/fixtures/wikilinks/` and Rust integration tests in `src-tauri/tests/wikilinks_resolution.rs`.
- **Frontend typed edges, preview navigation & Connections panel (`c4c918f`)**:
  - Updated workspace types and store (`src/features/workspace/types.ts`, `src/state/workspaceStore.ts`) with wikilink items and silent refresh support.
  - Updated graph layout and rendering (`src/features/graph/graphLayout.ts`, `src/features/graph/GraphCanvas.tsx`) with distinct dashed/accented styling for wikilink edges vs structural hierarchy edges.
  - Added `src/features/wikilinks/ConnectionsPanel.tsx` and `src/features/wikilinks/wikilinkResolver.ts`, plus sanitized Markdown preview link routing, duplicate-target candidate picking, and missing-target handling in `src/features/notes/markdownPreview.ts`, `MarkdownPreview.tsx`, `NotePanel.tsx`, and `WorkspaceShell.tsx`.
  - Added Vitest tests in `tests/unit/Wikilinks.test.tsx`.
- **Governance & tracker**:
  - Recorded `D-018` in `docs/project-management/DECISIONS.md` (and closed duplicate wikilink resolution UX open decision); checked off all Phase 4 items in `TASK_TRACKER.md`.

## Unreleased — Phase 3: Live filesystem watcher, debounce & external conflict detection
### Added
- Installed `notify` (`8.2.0` / `8.2.2` locked, CC0-1.0) preserving MSRV `1.77.2` and added Rust watcher services (`src-tauri/src/watcher/{mod,models,classifier,service}.rs`) plus thin Tauri commands (`src-tauri/src/commands/watcher.rs`: `get_watcher_status`, `restart_watcher`) wired into workspace selection, scan, refresh, and clean shutdown (`src-tauri/src/commands/workspace.rs`, `src-tauri/src/lib.rs`).
- Implemented debounced event normalization (`220 ms` window, `900 ms` max batch cap) classifying create, modify, rename (`From`/`To`/`Both`), and delete operations while enforcing workspace path containment, skipping symlinks/dotfiles/temps/`node_modules`/`target`, coalescing duplicate and atomic replace sequences, deduplicating `watcher_status_changed` notices, and recovering from `Flag::Rescan` queue overflows via full workspace rescans.
- Added frontend watcher bridge and live store handlers (`src/features/watcher/{types,watcherClient}.ts`, `src/state/{workspace,editor,ui}Store.ts`) plus UI recovery banners and synthetic missing-note fallback (`src/components/WorkspaceShell.tsx`, `src/features/notes/NotePanel.tsx`, `src/app/App.css`) ensuring self-writes match revisions cleanly, clean open notes auto-reload/follow renames, and dirty buffers never get overwritten (`FILE_CONFLICT`, `Open moved note`, `Retry watcher`, `WATCHER_OVERFLOW`, `WORKSPACE_NOT_FOUND`).
- Added Rust OS `notify` & batcher integration tests (`src-tauri/tests/watcher_integration.rs`: `4` tests) and Vitest live event integration tests (`tests/unit/WatcherLive.test.tsx`: `2` suites).
- Updated `TASK_TRACKER.md` (`Phase 3 — Watcher` checked), `DECISIONS.md` (`D-017`), and `DEPENDENCIES.md`.

## Unreleased — Phase 2: Notes editor, sanitized preview & conflict recovery
### Added
- Implemented Rust note I/O service and thin Tauri commands (`src-tauri/src/notes/{mod,models,fingerprint,service}.rs`, `src-tauri/src/commands/notes.rs`, `src-tauri/src/workspace/models.rs`) providing workspace-contained `read_note`, `write_note`, and collision-safe `create_note`.
- Added pure-Rust FIPS 180-4 SHA-256 revision fingerprinting (`sha256:<hex>`), strict UTF-8 validation (`INVALID_UTF8` without lossy replacement), read-only permission guards, atomic hidden `.tmp` write + `sync_all` + `rename`, exclusive `create_new` creation (`FILE_ALREADY_EXISTS`), and explicit deleted-file recreation (`allow_recreate_missing`).
- Installed CodeMirror 6 packages (`@codemirror/{state,view,commands,language,lang-markdown,search}`, `@lezer/highlight`), `marked`, and `dompurify`; built `CodeMirrorEditor` bound to `DESIGN_SYSTEM.md` tokens, `MarkdownPreview` with strict offline XSS/image/link sanitization, `useEditorStore`, `NotePanel`, `CreateNoteModal`, and `UnsavedChangesModal` integrated into `WorkspaceShell`.
- Added Rust integration/unit tests (`src-tauri/tests/notes_io.rs`, NIST SHA-256 vectors in `src-tauri/src/notes/fingerprint.rs`) and Vitest UI/unit tests (`tests/unit/NotesEditor.test.tsx`, jsdom `Range` setup in `tests/unit/setup.ts`) covering save/reopen, external conflicts + Compare view, missing-file recovery, failed-save buffer preservation, dirty navigation guards (`E-23`), collision rejection, and XSS sanitization.
- Updated `TASK_TRACKER.md` (`Phase 2 — Notes` checked), `DECISIONS.md` (`D-015`, `D-016`), and `DEPENDENCIES.md`.

## Unreleased — Phase 1: Workspace scan & static knowledge graph
### Added
- Added Rust workspace path validation and containment (`src-tauri/src/workspace/path_safety.rs`) rejecting missing/non-directory roots, `..` traversal, null bytes, absolute paths, and symlink traversal (`PATH_OUTSIDE_WORKSPACE`).
- Implemented iterative, non-destructive workspace scanner (`src-tauri/src/workspace/scanner.rs`) skipping symlinks (`SYMLINK_SKIPPED`), dot-hidden entries, and `node_modules`/`target`, surfacing unreadable child directories (`CHILD_ACCESS_DENIED`), bounding depth (`MAX_SCAN_DEPTH = 32`), and flagging duplicate note titles with unique path IDs.
- Exposed native folder picker and off-thread scan Tauri commands (`select_workspace`, `scan_workspace`, `refresh_workspace`) using `tauri-plugin-dialog` (`2.9.0`) without granting broad webview filesystem permissions.
- Added Zustand stores (`src/state/{workspace,graph,ui}Store.ts`), settled `d3-force` static layout (`src/features/graph/graphLayout.ts`), PixiJS v8 renderer with accessible SVG fallback (`src/features/graph/GraphCanvas.tsx`), and synchronized `SidebarTree` + `Context Inspector` in `src/components/WorkspaceShell.tsx`.
- Added fixture workspaces (`tests/fixtures/{empty,nested,duplicate-labels}`) and tests (`src-tauri/tests/fixture_scan.rs`, `tests/unit/WorkspaceGraph.test.tsx`).
- Updated `TASK_TRACKER.md` (`Phase 1 — Workspace graph` checked), `DECISIONS.md` (`D-013`, `D-014`), `DEPENDENCIES.md`, and `ENVIRONMENT.md`.

## Unreleased — Phase 7 Brand Kit, Foundation & Phase 0 Desktop Shell
### Added
- Delivered the approved **Concept A (Bastion P)** Phase 7 identity kit under `assets/brand/` (`symbol/`, `lockups/`, `elements/`, `icons/`, and `BRAND_GUIDELINES.md`) using `DESIGN_SYSTEM.md` tokens (`#0a0a0b`, `#121214`, `#26262a`, `#ececf0`, `#9db4ff`) and irradiation-thinned dark-mode variants.
- Scaffolded the Phase 0 Tauri v2 (`2.13.0`) + React `19.3.1` + TypeScript `5.9.3` + Vite `8.4.0` desktop shell (`src/`, `src-tauri/`, `tests/unit/`, `index.html`, `public/`), wired `src-tauri/icons/` from the Bastion P icon renders, enforced least-privilege `core:default` capabilities and offline CSP, and implemented the narrow typed `get_shell_info` command + `WorkspaceShell` three-region layout with `DESIGN_SYSTEM.md` tokens and reduced-motion support.
- Established and verified formatting, linting, type-checking, unit testing (`5` Vitest tests, `2` Cargo tests), standalone offline Tauri release build (`src-tauri/target/release/praesidium`), and Linux Wayland startup smoke launch.
- Updated `TASK_TRACKER.md` (`Foundation` and `Phase 0 — Shell` checked), `docs/development/ENVIRONMENT.md`, `docs/development/DEPENDENCIES.md`, and `docs/project-management/DECISIONS.md` (`D-011`, `D-012`).

## Unreleased — Logo design skill & Phase 1–6 concept checkpoint
### Added
- Installed `logo-design` skill (`kaankiziltug/logo-design-skill`, commit `e9eaddc`, MIT license) under `.agents/skills/logo-design/` and integrated it into `.agents/rules/skill-orchestrator.md` and `.agents/skills/skill-orchestrator/SKILL.md` (`34/34` skills covered).
- Generated and audited three Praesidium Phase 4–6 SVG symbol concepts (`Bastion P`, `Wikilink Keep`, `Keystone Folio`), pure-path outlined `PRAESIDIUM` lockups, and greyscale overview sheet in `assets/brand/concepts/` awaiting user direction choice before Phase 7 app-icon/element generation.

## Unreleased — Agent skills, rules, and task memory setup
### Added
- Installed 33 agent skills under `.agents/skills/` (including `gravitas`, `unslop`, `find-docs`, `context7-cli`, `context7-mcp`, `skill-orchestrator`, and 27 domain engineering/security/testing skills).
- Added three `trigger: always_on` workspace rules: `.agents/rules/gravitas.md`, `.agents/rules/skill-orchestrator.md`, and `.agents/rules/memory.md`.
- Tailored `.agents/skills/skill-orchestrator/SKILL.md` to Praesidium's `TASK_TRACKER.md` phases and local-first non-AI boundaries (`D-002`–`D-009`).
- Created root `MEMORY.md` for newest-first development task memory and cross-referenced `.agents/rules/` and `MEMORY.md` in `AGENTS.md`.

## Unreleased — Documentation baseline
### Added
- 47-file project documentation system.
- Product foundation, architecture, filesystem contracts, and Tauri command proposal.
- Grey/black design system and UI/UX specification.
- Feature rationale, state management, and validation rules.
- Agent instructions and phased implementation plan.
- Application-state persistence and privacy rules.
- Quality, security, testing, deployment, backup, and delivery guidance.

### Decisions
- Praesidium is a local-first Linux desktop app.
- Markdown and per-subject `brainstorm.json` are canonical workspace data.
- AI, cloud, accounts, authentication, and in-app Git sync are excluded.
- No fixed development deadline.

### Note
All requirements must be checked against the actual repository before implementation claims are made.
