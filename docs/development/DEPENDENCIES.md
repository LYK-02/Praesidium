# Dependencies

## Installed Phase 0 dependencies
| Package / Crate | Version | Area | Reason |
|---|---|---|---|
| `tauri` / `@tauri-apps/api` / `@tauri-apps/cli` | `2.13.0` | Desktop | Native Linux shell, strict CSP, and typed command bridge |
| `tauri-plugin-dialog` | `2.9.0` | Desktop | Native OS folder picker invoked from Rust (`select_workspace`) |
| `tokio` (`sync`) | `1.54.1` | Backend | Async `oneshot` handoff for non-blocking folder dialog |
| `tauri-build` | `2.8.0` | Build | Tauri build script and bundle config codegen |
| `serde` / `serde_json` | `1.0.229` / `1.0.154` | Backend | Typed IPC payload and error serialization |
| `notify` | `8.2.0` (`8.2.2` locked) | Backend | Recursive Linux `inotify` workspace watching (MSRV `1.77.2` compatible) |
| `react` / `react-dom` | `19.3.1` | UI | Component rendering |
| `zustand` | `5.1.0` | State | `workspaceStore`, `graphStore`, `editorStore`, and `uiStore` boundaries |
| `@codemirror/view` / `@codemirror/state` / `@codemirror/lang-markdown` / `@codemirror/commands` / `@codemirror/language` / `@codemirror/search` / `@lezer/highlight` | `6.44.2` / `6.7.6` / `6.5.3` / `6.11.2` / `6.13.1` / `6.7.3` / `1.2.5` | Editor | Local Markdown editing tied to `DESIGN_SYSTEM.md` tokens |
| `@dnd-kit/core` / `@dnd-kit/sortable` / `@dnd-kit/utilities` | `6.3.1` / `10.0.0` / `3.2.2` | Board | Drag-and-drop card reordering and column movement alongside accessible keyboard/button controls (MIT) |
| `marked` / `dompurify` | `18.4.0` / `3.5.0` | Preview | Offline Markdown rendering and strict HTML/URL XSS sanitization |
| `pixi.js` | `8.23.0` | Graph | WebGL/WebGPU canvas rendering |
| `d3-force` / `@types/d3-force` | `3.0.1` / `3.0.10` | Graph | Deterministic settled node positioning |
| `typescript` | `5.9.3` | UI | Strict TypeScript type checking (`eslint` peer compatibility) |
| `vite` / `@vitejs/plugin-react` | `8.4.0` / `6.3.0` | Build | Frontend bundling and dev server |
| `vitest` / `@testing-library/react` / `jsdom` | `5.1.2` / `16.3.3` / `31.0.1` | Testing | Frontend unit and shell IPC tests |
| `eslint` / `typescript-eslint` / `prettier` | `10.16.0` / `8.74.0` / `3.10.1` | Quality | Formatting and static linting |

## Omitted candidate dependencies
| Package / tool | Original phase | Decision | Reason |
|---|---|---|---|
| `Framer Motion` | Phase 8 | Omitted (`D-024`) | `src/styles/tokens.css` and `src/app/App.css` CSS transitions (`cubic-bezier(0.22, 1, 0.36, 1)`) plus `@media (prefers-reduced-motion: reduce)` satisfy calm motion without adding bundle overhead |

## Lockfile & license review (Phase 8/9)
- `package-lock.json` (`312` packages inspected offline): permissive and weak-copyleft licenses (`MIT: 234`, `Apache-2.0: 18`, `ISC: 16`, `Apache-2.0 OR MIT: 13`, `MPL-2.0: 12`, `BSD-2-Clause: 8`, `BSD-3-Clause: 5`, `BlueOak-1.0.0: 3`, `(MPL-2.0 OR Apache-2.0): 1`, `CC-BY-4.0: 1`, `0BSD: 1`).
- `src-tauri/Cargo.lock` (`418` package entries; `src-tauri/Cargo.toml` declares `tauri`, `tauri-plugin-dialog`, `serde`, `serde_json`, `tokio` `sync`, `notify`, and `tauri-build`; SHA-256 revision fingerprints are implemented in pure Rust without extra crypto crates).
- Advisory note: `cargo-audit` is not installed offline on the build host and `npm audit` requires network access; run online vulnerability advisory checks against committed lockfiles prior to public release.

## Policy
Before adding a package, identify the need, check existing capabilities, review maintenance/license/security/platform support, measure runtime cost, update lockfile/docs, and add tests.

## Excluded without scope approval
AI SDKs, cloud/sync SDKs, telemetry, authentication, database clients/ORMs, Git/GitHub libraries, and remote API clients.

## Versioning
Lockfiles (`package-lock.json` and `src-tauri/Cargo.lock`) are committed for reproducible offline builds.
