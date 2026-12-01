# Application State Persistence System

## Important distinction
Praesidium has no AI memory or semantic memory engine. `MEMORY_*` documents describe ordinary application-state persistence only.

## Persistable preferences
Last workspace path; graph camera position/zoom; panel layout; last selected entity if it still exists; reduced-motion preference; implemented UI preferences.

## Not stored here
Markdown bodies, brainstorm content, duplicate workspace hierarchy, credentials, API keys, AI conversation history, or inferred user profiles.

## Storage
Use a small versioned local configuration file in the platform-appropriate app config directory. Exact path is selected during implementation. Do not place preferences in the notes workspace by default.

## Lifecycle
Load and validate at startup. Check whether the previous workspace still exists. Restore camera/selection only after scan and only if the entity exists. Persist changes safely with debounce. Invalid preferences fall back to defaults.

## Requirements
Version schema; validate values; keep file small; avoid sensitive content; use safe writes; provide reset-to-defaults. Workspace data remains authoritative and separate.

## Related
`MEMORY_UPDATE.md`, `MEMORY_RETRIEVAL.md`, `MEMORY_PRIVACY.md`, `STATE_MANAGEMENT.md`.
