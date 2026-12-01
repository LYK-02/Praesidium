# Integration Specification

## Current integrations
| Integration | Purpose | Data |
|---|---|---|
| Tauri shell | Native window/command bridge | Typed commands/events |
| Local filesystem | Workspace and persistence | Paths, Markdown, JSON |
| OS folder picker | Choose workspace/export destination | User-selected directory |
| Filesystem watcher | Detect external changes | Path and event metadata |

No external web API, AI provider, cloud platform, auth provider, or database is in current scope.

## Tauri boundary
See `docs/architecture/API_SPECIFICATION.md`. Commands are typed, narrow, validated in Rust, and return structured errors.

## Filesystem
Workspace root is user-selected. Canonical paths are constrained to root. Markdown/JSON are read/written as files. Watcher events are hints; rescan is recovery. Export uses explicit destination.

## OS compatibility
Validate picker, permissions, watcher, WebView, shortcuts, and packaging on declared Linux targets. Wayland/X11 behaviour may differ.

## Future integrations
Any proposal must explain need, data access, network use, privacy, failure behaviour, and scope impact. Explicit owner approval is required.
