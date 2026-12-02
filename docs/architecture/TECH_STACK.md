# Technology Stack

## Validated stack (v0.1.0)
| Layer | Choice | Responsibility | Validation status |
|---|---|---|---|
| Desktop | Tauri (`2.13.0`) | Native Linux app, strict CSP (`object-src 'none'`), narrow commands | Verified on Arch Linux `x86_64` Wayland; `.deb`/AppImage built |
| Backend | Rust (`1.99.1`) | Path containment, UTF-8 atomic writes, search, export, SHA-256 | Unit + integration suites verified offline |
| UI | React `19.3.1` + TypeScript `5.9.3` + Vite `8.4.0` | UI presentation, keyboard navigation, manual chunk splitting | Unit/UI tests, `tsc`, `eslint`, and production build pass |
| Graph | PixiJS (`8.23.0`) | WebGL/WebGPU canvas rendering + SVG fallback + LOD note labels | Canvas + SVG fallback verified in Vitest and Wayland launch |
| Layout | `d3-force` (`3.0.1`) | Deterministic static settled positioning with adaptive ticks | Benchmarked to 1,000+ nodes in Vitest (`Phase8Quality.test.tsx`) |
| UI motion | CSS transitions (`tokens.css`) | Calm `cubic-bezier(0.22, 1, 0.36, 1)` transitions & `prefers-reduced-motion` | Framer Motion omitted (`D-024`) per minimal-package rules |
| Editor | CodeMirror 6 + `marked` + `DOMPurify` | Markdown editing + offline sanitized preview + `[[wikilink]]` highlights | Contrast-checked gutters; XSS/URL sanitization verified |
| State | Zustand (`5.1.0`) | Separate `workspace`, `graph`, `editor`, `search`, `ui` stores | Store/UI integration tests pass |
| Watcher | Rust `notify` (`8.2.0` / `8.2.2` locked) | Debounced recursive filesystem watching + overflow rescan | Symlink filtering, conflict preservation & overflow tested |
| Drag/drop | `@dnd-kit` (`6.3.1` / `10.0.0`) | Accessible brainstorm cards paired with select/button controls | Keyboard move + malformed-JSON recovery verified |

Verification scope covers unit/integration suites and Arch Linux `x86_64` Wayland packaging; native Debian/Ubuntu `.deb` install (`dpkg -i`) and GPU/X11 hardware variants remain tracked in `KNOWN_ISSUES.md` and `ENVIRONMENT.md`.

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
