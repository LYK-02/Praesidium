# Application State Update Rules

This is not an AI memory pipeline. It defines updates to persisted UI preferences.

## Updateable fields
Last workspace path, graph camera/zoom, panel layout, last selected entity, and implemented accessibility preferences.

## Workflow
User action → frontend validation → persistence validation → safe write → persisted-state confirmation. If write fails, keep current session state and tell the user it may not survive restart.

## Validation
Workspace path is checked on next startup. Camera values must be finite and bounded. Panel dimensions are clamped. Enum values must be known. Unknown schema versions are not overwritten automatically.

## Conflict and rollback
Initial design assumes one app instance. If concurrent instances are supported, add revision/lock handling. Failed writes preserve last valid preferences and use in-memory state for the session.

## User control
Resetting preferences must never alter Markdown notes or brainstorm boards.

## Related
`MEMORY_SYSTEM.md`, `MEMORY_RETRIEVAL.md`, `MEMORY_PRIVACY.md`, `UPDATE_WORKFLOW.md`.
