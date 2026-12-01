# Technical Requirements Document (TRD)

## 1. Purpose

This document converts the Praesidium product requirements into implementation-facing technical constraints. It describes required behaviour and quality attributes without claiming that the proposed stack has already been implemented or validated.

## 2. Runtime and platform

- **Initial target:** Linux desktop.
- **Desktop shell:** Tauri with a Rust native layer.
- **Frontend:** React + TypeScript, built with Vite.
- **Packaging targets:** AppImage and `.deb`, subject to validation against the chosen Tauri and Linux toolchain versions.
- **Network dependency:** none for core product operation.
- **User model:** one local user; no login or remote identity provider.

Minimum supported Linux distribution and architecture matrix are open decisions and must be documented before release.

## 3. Architectural constraints

1. The selected filesystem workspace is the authoritative store for note and brainstorm content.
2. The frontend must not receive unrestricted filesystem access. File operations should pass through narrowly scoped Tauri commands.
3. The Rust layer owns filesystem traversal, path validation, file reads/writes, and filesystem watching.
4. The UI owns presentation, editor interaction, graph interaction, and transient view state.
5. The graph is a derived projection. It must be rebuildable from the workspace and must never become the only copy of note content.
6. Long-running scans and watcher events must not block the UI thread.
7. The application must distinguish user-initiated edits from external filesystem changes.
8. File writes must be bounded to the selected workspace unless a specific export destination is explicitly selected by the user.

## 4. Functional technical requirements

### 4.1 Workspace scanning

- Accept a user-selected root directory.
- Validate that the selected path exists and is a directory.
- Traverse directories without following symlinks by default; final symlink policy must be explicit.
- Identify supported Markdown files and directory nodes.
- Record stable path-based identity for the current workspace session.
- Return structured scan results and per-path errors.
- Avoid treating transient editor files, application caches, or known generated folders as notes.
- Support cancellation or superseding of an outdated scan if the user changes workspace.

### 4.2 Graph projection

Each graph entity should have:
- A stable identifier within the workspace model.
- A canonical path or a documented non-file identity for virtual nodes.
- A node type.
- An optional parent identifier.
- A display label.
- Relevant metadata such as modification time.
- Explicit outgoing note links when parsed.

The initial node types are `root`, `semester`, `subject`, and `note`. `idea` may be shown as a board concept or a graph node only if that behaviour is deliberately specified; the initial graph requirement does not require brainstorm cards to clutter the main graph.

Edges must distinguish at least:
- Folder hierarchy edges.
- Wikilink edges.

The UI must not visually imply that a hierarchy edge and a wikilink have the same meaning.

### 4.3 Markdown operations

- Read a note as UTF-8 text; handle invalid encoding with a clear error rather than silently corrupting content.
- Write content to the selected note path after validating that it remains inside the workspace.
- Use safe write semantics, such as writing to a temporary sibling file and replacing the target where supported.
- Preserve the user's Markdown text; avoid automatic destructive reformatting.
- Detect stale editor content when an external change occurs.
- Define whether save is immediate, debounced, or explicit; the editor experience document must make this consistent.

### 4.4 Wikilinks and backlinks

- Parse the agreed syntax, initially `[[note title]]`.
- Resolve links deterministically.
- Treat unresolved links as unresolved references, not as existing note nodes.
- Avoid silently selecting an arbitrary target when duplicate titles exist.
- Build backlinks from the resolved link index.
- Rebuild or incrementally update the index after relevant file changes.

### 4.5 Brainstorm persistence

- Store board data in `brainstorm.json` within the corresponding subject folder.
- Validate JSON structure and version before loading.
- Use stable card IDs.
- Persist card text, column, tags, and ordering metadata where required.
- Handle missing file as an empty board.
- Handle malformed JSON by preserving the original file and offering a recovery path; do not silently replace it with an empty board.
- Write updates safely and prevent accidental duplicate promotion.

## 5. Proposed data contracts

These are conceptual contracts. Exact Rust and TypeScript definitions belong in the architecture and API specification documents.

```ts
type NodeType = "root" | "semester" | "subject" | "note";

type GraphNode = {
  id: string;
  path: string;
  name: string;
  type: NodeType;
  parentId?: string;
  modifiedAt?: number;
};

type GraphEdge = {
  id: string;
  sourceId: string;
  targetId: string;
  type: "hierarchy" | "wikilink";
};

type BrainstormColumn = "raw" | "exploring" | "decided" | "done";

type BrainstormCard = {
  id: string;
  text: string;
  column: BrainstormColumn;
  tags: string[];
  order: number;
  createdAt: string;
  updatedAt: string;
};
```

A future schema version may add fields, but changes must be backward-compatible or include an explicit migration/recovery strategy.

## 6. Quality attributes

### Reliability and data safety

- A failed scan must not modify workspace content.
- A failed note save must leave the prior file recoverable.
- A malformed brainstorm file must not be overwritten without user consent.
- Watcher events may be duplicated or coalesced; updates must be idempotent.
- The UI must show unsaved, saving, saved, and conflict/error states accurately.

### Performance

- Scanning, parsing, and filesystem watching must execute outside the UI render path.
- Graph rendering must avoid rebuilding all visual objects on every React state update.
- Large graph updates should be batched or incremental where practical.
- Animation must degrade gracefully when frame rate drops.
- Performance targets must be measured on the actual target machine and representative data; numeric budgets belong in `PERFORMANCE_BUDGET.md`.

### Security and privacy

- No remote service is required for core functionality.
- No note content is transmitted by the app.
- Tauri capabilities and command permissions must be least-privilege.
- Paths received from the frontend must be canonicalized and checked against the selected workspace.
- Do not execute shell commands built from user-controlled paths or filenames.
- Do not expose arbitrary filesystem access to the webview.

### Accessibility and usability

- Core actions must be available without graph dragging.
- Keyboard focus must remain visible.
- Motion should respect reduced-motion preferences where practical.
- Text contrast and hit targets must be tested against the design system.
- Errors must explain the affected file or operation and a recovery action.

## 7. Error handling requirements

Expected error classes include:
- Workspace missing, moved, or inaccessible.
- Permission denied during scan/read/write.
- Invalid path or path outside workspace.
- File deleted or renamed while open.
- Invalid UTF-8 or malformed Markdown metadata.
- Malformed or unsupported brainstorm JSON version.
- External modification conflict.
- Disk full or I/O failure.
- Watcher unavailable or event overflow.
- Packaging/runtime incompatibility.

Errors should be returned as structured results with a stable code, human-readable message, and safe recovery guidance. Do not expose raw stack traces in normal UI.

## 8. Test requirements

- Unit tests for path containment, file classification, parsers, link resolution, and JSON validation.
- Integration tests for scanning representative directory trees and safe note writes.
- UI tests for navigation, editor state, board operations, and error states.
- Regression tests for external file changes and save conflicts.
- Packaging smoke tests on each supported Linux target.
- Offline tests proving core workflows do not require network access.

## 9. Proposed stack and validation status

| Component | Proposed technology | Validation required |
|---|---|---|
| Desktop shell | Tauri | Version compatibility, permissions, Linux packaging |
| Native backend | Rust | Async/task boundaries, filesystem safety |
| UI | React + TypeScript + Vite | Build, accessibility, state boundaries |
| Graph | PixiJS + d3-force | Node count, interaction latency, GPU fallback |
| UI motion | Framer Motion | Reduced motion and transition consistency |
| Editor | CodeMirror 6 | Markdown behaviour, large-file responsiveness |
| State | Zustand | Separation of durable and transient state |
| Watcher | Rust `notify` | Duplicate events, overflow, rename semantics |
| Board drag/drop | dnd-kit | Keyboard operation and accessible alternatives |

Do not add a database, server, authentication framework, or AI SDK unless the product scope is explicitly changed.

## 10. Open technical decisions

- Exact Tauri major/minor version and Rust toolchain.
- Whether graph layout is fully force-directed or uses hierarchical positioning with force-based relaxation.
- Maximum tested workspace size and performance budgets.
- Supported Markdown extensions and frontmatter format.
- Atomic write strategy across supported filesystems.
- Watcher recovery strategy after event overflow.
- App settings storage location and schema versioning.
- AppImage and `.deb` build/release workflow.
