# State Management

## Categories
**Backend-authoritative:** Markdown, folders, brainstorm JSON, file fingerprints.  
**Derived:** graph, backlinks, search index.  
**Persistent app preferences:** last workspace, camera, panel layout, reduced-motion preference.  
**Transient UI:** hover, dialogs, palette query, toasts, animations.  
**Unsaved:** editor and board buffers.

## Suggested Zustand stores
- `workspaceStore`: workspace descriptor, scan status, warnings.
- `graphStore`: graph projection, camera, selected node, cluster focus (`focusedClusterNodeId`).
- `editorStore`: open note, buffer, dirty/saving/conflict.
- `brainstormStore`: active subject, cards, dirty/save status.
- `searchStore`: sidebar plain-text query, `all`/`titles` scope, derived results, stale notice, request sequence guard.
- `uiStore`: panels, command palette open state, dialogs, notifications.

Do not duplicate all file content in multiple stores. Use stable IDs and selectors.

## Lifecycle
Load preferences → validate previous workspace → scan → populate graph/sidebar from one model → load note/board on demand → persist through backend → update UI after success. Resolve dirty buffers before workspace switch.

## Concurrency
Use request IDs/cancellation for overlapping scans. Ignore stale results from old workspace. Use revision fingerprints for conflicts. Watcher updates must not overwrite dirty editor buffers. Debounce board writes and show status.

## Recovery
Malformed preferences fall back to defaults. Derived indexes rebuild. Malformed durable workspace files are not overwritten automatically.

## Related
`MEMORY_SYSTEM.md`, `MEMORY_UPDATE.md`, `MEMORY_RETRIEVAL.md`, `MEMORY_PRIVACY.md`, `DATA_FLOW.md`.
