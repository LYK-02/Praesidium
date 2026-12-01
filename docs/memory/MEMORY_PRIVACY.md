# Application State Privacy

## Scope
Praesidium stores minimal local preferences only. It does not create AI memories, user profiles, analytics profiles, or remote behavioural records.

## Data minimisation
Persist only last workspace, graph view state, panel layout, and implemented accessibility preferences. Note bodies and brainstorm cards remain in the workspace, not app preferences.

## Local handling
No transmission of note content or preferences. Do not log note text. Avoid absolute paths in logs unless required for local diagnostics. No telemetry. Keep logs local and bounded.

## User control
Allow resetting UI preferences and choosing another workspace. Reset must not modify notes. Uninstall behaviour must not claim to remove user notes.

## Threat considerations
Preferences are not a secure secret store. Do not put passwords, tokens, or sensitive note content there. Rely on normal OS account file permissions.

## Related
`SECURITY.md`, `MEMORY_SYSTEM.md`, `BACKUP_RECOVERY.md`.
