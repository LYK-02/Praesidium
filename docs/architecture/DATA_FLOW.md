# Data Flow

## Workspace scan
User chooses folder → native picker → Rust canonicalizes and validates root → scanner reads folders/Markdown → typed workspace model and warnings → Zustand → PixiJS graph and sidebar. Scanning does not modify files.

## Note read/edit
Selection → `read_note(relativePath)` → Rust containment check → filesystem read → text and revision fingerprint → CodeMirror buffer.

## Note save
Editor buffer → `write_note(path, content, expectedFingerprint)` → Rust validates path and compares revision → safe write → new fingerprint → UI marks saved. If revision changed, return conflict; never silently overwrite external edits.

## Brainstorm
Subject selection → load/validate JSON → board state → card action → schema validation → safe write → persisted revision. Missing file means empty board. Malformed file is preserved.

## Wikilinks
Markdown text → parser → target strings → resolver → resolved/unresolved/ambiguous results → link index → graph edges and backlinks.

## Watcher
`notify` event → debounce/normalise → canonical path check → classify → refresh affected index/model → emit event. On overflow, rescan.

## Export
User selects subject and destination → collect eligible notes → deterministic ordering → compose export → write destination → report. Source files remain unchanged. Inclusion of linked notes outside subject is an open decision.

## State categories
- Durable workspace: Markdown and brainstorm JSON.
- Derived: graph, backlinks, search index.
- Persistent app preferences: last workspace, camera, panel layout.
- Transient UI: dialogs, hover, animation, selection.
- Unsaved: editor/board buffers.

## Consistency
Filesystem writes are authoritative. Failed refreshes do not erase last good state. Workspace switching must resolve dirty buffers. Watcher events must be idempotent.

## Related
`SYSTEM_ARCHITECTURE.md`, `API_SPECIFICATION.md`, `STATE_MANAGEMENT.md`, `MEMORY_SYSTEM.md`, `ERROR_HANDLING.md`.
