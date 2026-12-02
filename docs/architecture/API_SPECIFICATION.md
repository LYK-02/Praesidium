# API Specification: Tauri Commands and Events

## Scope
There is no HTTP API. "API" means the typed React-to-Rust/Tauri boundary.

## Rules
- Commands perform one named operation.
- Rust validates all inputs, including paths.
- Prefer workspace-relative paths.
- Return structured results/errors.
- Long scans and exports must not block the UI.
- Retryable operations should be idempotent.

## Proposed commands
| Command | Input | Result |
|---|---|---|
| `select_workspace` | none; native picker | workspace descriptor or cancellation |
| `scan_workspace` | workspace ID/options | nodes, edges, warnings |
| `read_note` | workspace ID, relative path | text, metadata, revision |
| `write_note` | path, content, expected revision | saved revision or conflict |
| `create_note` | subject path, title, content | created path or collision |
| `load_brainstorm` | workspace ID, subject path | validated board or empty board result |
| `save_brainstorm` | workspace ID, subject path, board, expected revision, recreate flag | saved revision or conflict |
| `recover_brainstorm` | workspace ID, subject path, recovery mode (`backup_and_reset` \| `backup_and_repair_duplicates`) | backup path and recovered board |
| `promote_brainstorm_card` | workspace ID, `PromoteCardInput` (subject, card ID, destination folder, title, content, expected board revision) | idempotent `PromoteCardResult` (note path, `alreadyPromoted`, updated board) |
| `search_workspace` | query/options | local results |
| `export_subject` | subject path, chosen destination | export result |
| `refresh_workspace` | workspace ID | refreshed model |

Names and payload shapes must be frozen in shared Rust/TypeScript types before UI integration.

## Proposed events
- `workspace_scan_progress`
- `workspace_changed`
- `workspace_scan_completed`
- `workspace_warning`
- `watcher_status_changed`

Events are notifications, not the only source of truth. If events are missed or watcher state is uncertain, request a rescan.

## Error envelope
```ts
type AppError = {
  code: string;
  message: string;
  path?: string;
  recoverable: boolean;
  action?: "retry" | "reload" | "choose_workspace" | "resolve_conflict";
};
```

Expected codes include `WORKSPACE_NOT_FOUND`, `WORKSPACE_ACCESS_DENIED`, `PATH_OUTSIDE_WORKSPACE`, `PATH_NOT_FOUND`, `FILE_CONFLICT`, `FILE_ALREADY_EXISTS`, `BRAINSTORM_INVALID_JSON`, `BRAINSTORM_SCHEMA_UNSUPPORTED`, `BRAINSTORM_DUPLICATE_ID`, `BRAINSTORM_CARD_NOT_FOUND`, `DISK_WRITE_FAILED`, `WATCHER_UNAVAILABLE`, and `SCAN_CANCELLED`.

## Related
`SYSTEM_ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `DATA_FLOW.md`, `ERROR_HANDLING.md`, `SECURITY.md`.
