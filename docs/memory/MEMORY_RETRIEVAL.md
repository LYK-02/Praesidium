# Application State Retrieval

## Purpose
Load app preferences, not note content or semantic memories.

## Startup sequence
1. Read app-owned preferences.
2. Parse and validate schema version.
3. Apply defaults for missing/invalid optional fields.
4. Check previous workspace availability.
5. Scan workspace if accessible.
6. Restore camera/selection only if referenced entity exists.
7. Restore panel layout within current window bounds.
8. If workspace is unavailable, show workspace selection and preserve path for recovery.

## Fallback
Missing preferences → defaults. Malformed preferences → preserve recoverable copy where practical, then defaults. Unsupported newer schema → do not rewrite automatically. Missing workspace → choose another folder. Missing selected note → clear selection.

## Performance
Do not load all note bodies just to restore preferences. Load note content on demand.

## Related
`MEMORY_SYSTEM.md`, `MEMORY_UPDATE.md`, `STATE_MANAGEMENT.md`, `DATA_FLOW.md`.
