# Implementation Plan

Praesidium has no fixed deadline. Build in small, verified increments.

## Phase 0 — Baseline
Inspect repository; confirm Rust/Tauri/Node toolchain; establish format/lint/type-check/test commands; create or verify minimal desktop shell and design tokens. **Exit:** app launches reproducibly.

## Phase 1 — Workspace scan and graph
Native folder picker; root validation; safe scan; typed nodes/edges; static graph and matching sidebar. **Exit:** nested fixtures render accurately and scanning never modifies files.

## Phase 2 — Notes
Read command; CodeMirror; preview; safe write; revision fingerprint; dirty/saved/error states. **Exit:** save/reopen passes and failed save preserves buffer.

## Phase 3 — Filesystem consistency
`notify`; debounce; create/modify/rename/delete; external edit conflicts; rescan fallback. **Exit:** watcher tests pass without replacing dirty buffers.

## Phase 4 — Wikilinks
Define syntax/resolution; parse; resolve unique targets; backlinks and typed graph edges. **Exit:** valid/missing/duplicate cases pass.

## Phase 5 — Brainstorm
Versioned JSON; load/save; CRUD; four columns; ordering; keyboard move alternative. **Exit:** persistence and malformed-file recovery pass.

## Phase 6 — Promotion
Decide post-promotion card behaviour; validate title/destination; collision-safe creation; idempotent retry. **Exit:** no overwrite or duplicate promotion.

## Phase 7 — Productivity
Search, Ctrl+K palette, Ctrl+N quick capture, subject export, focus mode. **Exit:** acceptance tests pass.

## Phase 8 — Polish
Tune graph/camera motion; reduced-motion support; accessibility review; benchmark representative workspaces. **Exit:** budgets met or limitations recorded.

## Phase 9 — Packaging
AppImage and `.deb`; target distribution smoke tests; offline test; release notes. **Exit:** install/launch/scan/save/board persistence verified.

If a phase reveals an architecture or data-safety problem, stop dependent work, document the decision, update docs/tests, then continue.
