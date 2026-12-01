# Feature Rationale: WHY / WHAT / HOW

## Graph
**WHY:** a folder tree gives limited visual overview. **WHAT:** root → semester → subject → note graph. **HOW:** Rust scans directories; frontend builds graph projection and PixiJS renders it. **Flow:** choose workspace, scan, select node. **Edge cases:** unreadable folders, symlinks, duplicate labels, large graph. **Acceptance:** hierarchy matches disk without modifying it.

## Markdown editor
**WHY:** keep notes portable and editable. **WHAT:** open/edit/preview/save `.md`. **HOW:** CodeMirror buffer, Rust file operations, revision fingerprint. **Flow:** open, edit, save, confirm. **Edge cases:** external change, read-only path, disk full, moved file. **Acceptance:** exact save/reopen and safe conflict behaviour.

## Wikilinks
**WHY:** connect concepts beyond folder hierarchy. **WHAT:** `[[note]]`, graph edges, backlinks. **HOW:** parser and deterministic resolver. **Edge cases:** missing/duplicate/renamed target. **Acceptance:** no false or arbitrary edge.

## Brainstorm
**WHY:** collect early ideas separately. **WHAT:** Raw → Exploring → Decided → Done board. **HOW:** per-subject `brainstorm.json`, stable IDs, safe persistence. **Edge cases:** malformed JSON, write failure, duplicate ID. **Acceptance:** persistence and recovery verified.

## Promote
**WHY:** turn useful ideas into durable notes. **WHAT:** collision-safe Markdown creation. **HOW:** title/destination validation, safe create, promotion record. **Edge cases:** collision and retry. **Acceptance:** never overwrite and no duplicate promotion.

## Search/productivity
**WHY:** reduce navigation steps. **WHAT:** local search, palette, quick capture, export. **HOW:** derived index and typed actions. **Edge cases:** stale path, no result, shortcut conflict, export collision. **Acceptance:** correct navigation and no accidental data loss.

## Related
`FEATURE_SPECIFICATIONS.md`, `USER_FLOWS.md`, `VALIDATION_RULES.md`, `EDGE_CASES.md`.
