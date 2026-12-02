# Praesidium Task Tracker

Documentation status is complete; implementation status is not implied. Update checkboxes only with evidence.

## Foundation
- [x] Inspect existing repository and record implementation state.
- [x] Confirm Linux targets and toolchain.
- [x] Establish format/lint/type-check/test commands.

## Phase 0 — Shell
- [x] Verify Tauri + React + TypeScript app.
- [x] Add design tokens and base layout.
- [x] Verify Linux launch.

## Phase 1 — Workspace graph
- [x] Folder picker and path validation.
- [x] Safe scan and warnings.
- [x] Graph model and sidebar.
- [x] Empty, nested, unreadable, duplicate-label fixtures.

## Phase 2 — Notes
- [x] Read command and CodeMirror.
- [x] Preview and safe write.
- [x] Revision fingerprint and conflict UI.
- [x] Save/reopen and failed-save tests.

## Phase 3 — Watcher
- [x] `notify`, debounce, create/modify/rename/delete.
- [x] External conflict detection.
- [x] Overflow recovery/rescan.

## Phase 4 — Wikilinks
- [x] Syntax, parser, resolver.
- [x] Backlinks and typed edges.
- [x] Missing/duplicate target tests.

## Phase 5 — Brainstorm
- [x] Versioned JSON schema.
- [x] CRUD, four columns, ordering.
- [x] Accessible movement.
- [x] Persistence and malformed-file recovery tests.

## Phase 6 — Promotion
- [x] Decide post-promotion behaviour.
- [x] Collision-safe creation.
- [x] Idempotent retry tests.

## Phase 7 — Productivity
- [x] Search, command palette, quick capture.
- [x] Subject export and inclusion rules.

## Phase 8/9 — Quality and release
- [x] Performance and accessibility.
- [x] Security/path review.
- [x] AppImage and `.deb`.
- [ ] Offline/install/upgrade smoke tests (partial: offline core tests, isolated binary removal note preservation, `.deb` archive/`desktop-file-validate`/`ldd` + extracted binary launch, and `AppImage` launch verified on Arch Linux `x86_64` Wayland; native Ubuntu/Debian `dpkg -i` install remains pending target OS).
- [x] Known issues and release notes.

## Documentation
- [x] 47 required Markdown documents generated.
- [x] Review every technical decision against repository and current toolchain (`D-024`, `D-025`; `ENVIRONMENT.md`, `DEPENDENCIES.md`, `TECH_STACK.md`, `PERFORMANCE_BUDGET.md`, `KNOWN_ISSUES.md`).
