# Error Handling

## Principles
Errors are explicit, actionable, and non-destructive. Expected filesystem failures are normal outcomes, not panics. Preserve user-entered content. Mark data saved only after backend confirmation. Do not show raw stack traces in normal UI.

## Categories
Workspace missing/inaccessible; invalid/outside-root path; read/encoding error; write conflict/collision/disk failure; malformed brainstorm JSON; watcher failure/overflow; stale graph/index; export failure; runtime/packaging incompatibility.

## Error envelope
Use stable code, safe message, optional relative path, recoverability flag, and suggested action. Keep diagnostics privacy-safe.

## UI mapping
- Inline field errors for validation.
- Toast for brief success/non-blocking warning.
- Persistent banner for unresolved conflicts or unavailable workspace.
- Retry for transient failures.
- Keep last known good graph on refresh failure.
- Do not repeat identical watcher warnings continuously.

## Recovery
Save failure: retain buffer and retry. External conflict: compare/reload/keep-local after confirmation. Malformed board: preserve file and guide recovery. Watcher failure: manual refresh/rescan. Missing workspace: choose another folder.

## Logging
Do not log note bodies or brainstorm text. Prefer error codes and safe relative paths. Logs are local and bounded.
