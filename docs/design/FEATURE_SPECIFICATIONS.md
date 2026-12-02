# Feature Specifications

## F-01 Workspace scan
**Why:** make nested study folders explorable. **What:** select root and scan folders/Markdown. **How:** Rust validates/scans and returns typed nodes/edges; UI renders graph/sidebar. **Failures:** cancellation, permission errors, empty folder, unreadable child. **Acceptance:** accurate projection; no files modified.

## F-02 Graph
**Why:** visual overview and navigation. **What:** pan, zoom, select, focus hierarchy and link edges. **How:** PixiJS renderer with layout adapter. **Failures:** large graph, stale nodes, unstable layout. **Acceptance:** graph and sidebar select same entity.

## F-03 Notes
**Why:** edit portable content in-app. **What:** Markdown editor and preview. **How:** CodeMirror buffer plus Rust safe read/write and revision checks. **Failures:** conflict, permission, missing file, invalid encoding, disk full. **Acceptance:** save/reopen round trip; failed save preserves buffer.

## F-04 Wikilinks
**Why:** connect notes across folders. **What:** `[[target]]`, graph edges, backlinks. **How:** parse, resolve, index. **Failures:** missing/duplicate target. **Acceptance:** ambiguous targets never resolve arbitrarily.

## F-05 Brainstorm
**Why:** separate raw thinking from formal notes. **What:** four-column subject board. **How:** validated JSON persistence. **Failures:** malformed JSON, read-only folder, duplicate IDs. **Acceptance:** board survives restart; bad data preserved.

## F-06 Promote
**Why:** turn a mature idea into a durable note. **What:** create Markdown from card. **How:** choose title/destination, collision check (`create_new`), safe create with rollback on failed board write, move card to `Done` and record `promotedNotePath`, stay on board with `Open note` action and silent graph/sidebar refresh. **Acceptance:** no overwrite; retry idempotent (`D-020`).

## F-07 Search
**Why:** locate notes quickly. **What:** local plain-text search and navigation (`D-021`). **How:** derived Rust search (`search_workspace`) with `All` vs `Titles` scope toggle, ranking titles and paths ahead of UTF-8 content snippets, plus `revalidate_search_target` before navigation (`E-24`). **Acceptance:** result opens correct entity; stale hits refresh without opening missing files.

## F-08 Productivity
`Ctrl+K` command palette filtering only currently available commands and workspace entities, `Ctrl+N` quick capture defaulting to the active/first subject folder, graph cluster focus mode (`PR-042`), and subject export (`D-022`). Shortcuts respect active text-editing inputs (CodeMirror and form fields) and dialogs restore focus on close. Export merges subject `.md` notes deterministically with optional external `[[wikilink]]` notes and brainstorm summaries, guards existing files (`E-25`), writes atomically (`E-26`), and never modifies source files.

## Related
`FEATURE_WHY_WHAT_HOW.md`, `USER_FLOWS.md`, `API_SPECIFICATION.md`, `TESTING_STRATEGY.md`.
