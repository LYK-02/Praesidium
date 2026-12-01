# Technology Stack

## Proposed stack
| Layer | Choice | Responsibility | Validation |
|---|---|---|---|
| Desktop | Tauri | Native Linux app | Version/capabilities |
| Backend | Rust | Filesystem safety and persistence | Async boundaries |
| UI | React + TypeScript + Vite | Application UI | Accessibility/state |
| Graph | PixiJS | Canvas rendering | Node-count benchmark |
| Layout | d3-force | Node positioning | Stability/performance |
| UI motion | Framer Motion | Panel transitions | Reduced motion |
| Editor | CodeMirror 6 | Markdown editing | Large-file behaviour |
| State | Zustand | Shared UI state | Store boundaries |
| Watcher | Rust `notify` | External file changes | Event semantics |
| Drag/drop | dnd-kit | Board cards | Keyboard alternative |

These are intended choices, not claims of implementation or benchmark success.

## Rationale
Tauri/Rust provides a native boundary and safe filesystem layer. React/TypeScript supports structured UI. PixiJS is intended for animated graph rendering; d3-force supplies a force model. CodeMirror provides a mature editor. Native watching belongs in Rust.

## Validation before commitment
1. Verify compatible current Tauri, Rust, Node, and package-manager versions.
2. Build a minimal desktop shell on the target Linux environment.
3. Test PixiJS under the target Wayland/X11/WebView setup.
4. Benchmark graph sizes representative of the notes folder.
5. Verify CodeMirror keyboard shortcuts and large-note behaviour.
6. Test watcher create/modify/rename/delete/overflow.
7. Verify AppImage and `.deb` packaging.

## Dependency rules
Avoid unnecessary packages. Check maintenance, license, security advisories, and platform support. Do not add AI SDKs, cloud SDKs, database clients, authentication frameworks, or Git integration.

## Related
`TRD.md`, `SYSTEM_ARCHITECTURE.md`, `DEPENDENCIES.md`, `ENVIRONMENT.md`, `PERFORMANCE_BUDGET.md`.
