# Testing Strategy

## Goals
Verify correctness, data safety, usability, offline operation, and Linux packaging. Filesystem safety and persistence receive highest priority.

## Unit tests
Rust: path containment, traversal, file classification, wikilink parsing/resolution, JSON schema, filename generation, revision conflicts, export ordering.  
TypeScript: store transitions, editor dirty/save state, board movement, search selection, dialog/focus/shortcut behaviour.

## Integration fixtures
Empty workspace; nested hierarchy; duplicate titles; valid/missing links; malformed JSON; read-only paths where supported; external modify/rename/delete; large synthetic workspace; outside-root path attempts.

## UI tests
First launch, folder selection, graph/sidebar sync, note save, save conflict, brainstorm CRUD/move, promotion collision, search navigation, keyboard focus.

## End-to-end offline journey
Launch → select fixture → open/edit/save note → add/move brainstorm card → restart → verify note and board.

## Performance
Measure scan duration, memory, graph frame rate, selection latency, editor responsiveness, search, and watcher refresh at defined sizes. Budgets belong in `PERFORMANCE_BUDGET.md`.

## Release
AppImage and `.deb` launch on declared targets; permissions are correct; offline workflows pass; upgrade/uninstall preserve notes.

## Completion
Compilation alone is not completion. Acceptance criteria and relevant tests must pass; limitations must be documented.
