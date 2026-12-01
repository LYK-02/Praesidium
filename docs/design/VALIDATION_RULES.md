# Validation Rules

## Paths
Root exists and is a directory. Canonical paths must remain inside root. Reject traversal. Do not follow symlinks outside root by default. Respect host filesystem case behaviour.

## Note creation
Title required and trimmed. Reject empty, `.` and `..`. Remove or safely encode path separators/reserved characters. Existing destination returns collision; never overwrite by default. Use `.md` and UTF-8.

## Note updates
Validate path and expected revision. External change returns conflict. Preserve editor buffer on failure. Do not rewrite user formatting/frontmatter automatically.

## Wikilinks
Initially parse `[[target]]`. Empty target is unresolved. Duplicate title candidates are ambiguous. Resolution is deterministic and documented. Unresolved references do not create false graph edges.

## Brainstorm
Card ID unique; text non-empty; column is `raw`, `exploring`, `decided`, or `done`; tags are strings; order finite; timestamps valid. Unknown schema version is not rewritten. Set text/card limits based on testing.

## Search/export
Search input is plain text, not a path or executable expression. Revalidate result paths before opening. Export destination is explicitly selected; existing destination requires confirmation; source notes remain unchanged.

## UI forms
Show inline errors, preserve valid input, and explain correction/recovery.

## Related
`DATABASE_SCHEMA.md`, `API_SPECIFICATION.md`, `ERROR_HANDLING.md`, `EDGE_CASES.md`.
