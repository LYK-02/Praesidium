# Known Issues and Unresolved Decisions

## Documentation-stage limitation
This documentation describes intended behaviour. It does not prove that features exist in code. Inspect and test the repository before claiming implementation status.

## Product decisions
1. Should non-Markdown attachments appear in graph?
2. Are semester/subject labels inferred by depth or configured?
3. Do brainstorm cards appear in graph?
4. What happens to a card after promotion? _(Resolved in `D-020`: card stays in `Done` with `promotedNotePath`, board stays open with `Open note`.)_
5. Are tags YAML frontmatter, inline, or both?
6. Is search filename-only or full-text? _(Resolved in `D-021`: title/path + UTF-8 full-text snippets with `All` / `Titles` scope toggle.)_
7. Does subject export include linked notes outside subject? _(Resolved in `D-022`: subject notes by default with optional external resolved `[[wikilink]]` notes and brainstorm summary toggles.)_

## Technical decisions
1. Supported Linux distributions/architectures.
2. Tauri/Rust/Node versions.
3. Symlink and hidden-folder policy.
4. Safe/atomic write approach per filesystem.
5. Duplicate-title link-resolution UX.
6. Watcher overflow thresholds/recovery.
7. Large-workspace performance budgets.
8. GPU/WebView fallback.
9. App preference storage location.

## Risks
Large force layouts may be expensive. Watcher semantics vary. Raw Markdown HTML can create preview risk. Duplicate titles create ambiguous links. External edits require careful conflict handling. Packaging compatibility depends on target matrix.

## Resolution
Record choices in `DECISIONS.md`, then update requirements, contracts, tests, and implementation plan. Do not silently decide behaviour that risks user data.
