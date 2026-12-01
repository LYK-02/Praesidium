# System Architecture

## Purpose
Praesidium is a local-first Linux desktop app. The selected notes folder is the durable content store. The graph, backlinks, and search index are derived views. No server, cloud service, account, AI provider, or database is required.

## Components
1. **Tauri shell:** native window, OS integration, narrowly scoped commands.
2. **Rust services:** workspace validation, scanning, Markdown I/O, brainstorm JSON I/O, wikilink indexing, filesystem watching, safe export.
3. **React + TypeScript:** screens, editor lifecycle, dialogs, navigation, feedback.
4. **PixiJS:** graph rendering, hit testing, camera transforms.
5. **d3-force:** graph layout and settling; validate against a hierarchical layout alternative.
6. **CodeMirror 6:** Markdown editing.
7. **Zustand:** transient and cached frontend state.
8. **Filesystem:** Markdown notes, folders, and subject-level `brainstorm.json`.

## Ownership
| Data | Authority | Rebuildable |
|---|---|---|
| Note body | `.md` file | No |
| Brainstorm cards | `brainstorm.json` | No |
| Folder hierarchy | Filesystem | No |
| Graph projection | Runtime model | Yes |
| Backlinks/search index | Parsed files | Yes |
| Camera/panel preferences | App config | Yes |
| Unsaved editor buffer | Frontend memory | Must be protected |

## Main flow
`User action → React → typed Tauri command → Rust validation/service → filesystem → result/event → Zustand → UI/graph`.

Watcher flow: `notify → debounce/normalise → workspace containment check → index update/rescan → event → UI refresh`.

## Trust boundaries
The frontend is not trusted to provide safe paths. Rust canonicalizes and validates every path. Do not expose unrestricted filesystem access to the webview. Do not build shell commands from user-controlled filenames.

## Failure containment
Failed reads must not crash the workspace. Failed writes preserve the editor buffer and prior file where possible. Malformed brainstorm JSON is retained for recovery. Watcher failure falls back to manual refresh/rescan.

## Related
See `TECH_STACK.md`, `DATABASE_SCHEMA.md`, `API_SPECIFICATION.md`, `PROJECT_STRUCTURE.md`, `DATA_FLOW.md`, `SECURITY.md`, and `ERROR_HANDLING.md`.
