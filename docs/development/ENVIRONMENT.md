# Development Environment

## Verified host & targets
- **Verified development host:** Arch Linux (`x86_64`, rolling), Wayland session (`wayland-1`), `13th Gen Intel(R) Core(TM) i9-13900H` (20 CPUs).
- **Release packaging targets (`x86_64` / `amd64`):** `Praesidium_0.1.0_amd64.deb` (`4.07 MiB`) and `Praesidium_0.1.0_amd64.AppImage` (`102.01 MiB`) built via `npx tauri build` after seeding Tauri bundler helper tools (`appimagetool`, `linuxdeploy`, `AppRun-x86_64`, `libgsttauriasset-x86_64.so`) into `~/.cache/tauri`. Native `dpkg -i` / `apt` installation on Ubuntu/Debian targets remains unverified on target OS (`KNOWN_ISSUES.md`).

## Verified toolchain
| Tool | Verified version | Notes |
|---|---|---|
| Rust / Cargo | `rustc 1.99.1`, `cargo 1.99.1` | `rustfmt 1.10.0-stable`, `clippy 0.1.99` |
| Node.js / npm | `v26.13.1`, `npm 12.2.3` | Lockfiles: `package-lock.json`, `src-tauri/Cargo.lock` |
| Tauri Linux libs | `webkit2gtk-4.1 2.54.3`, `gtk+-3.0 3.24.52`, `libsoup-3.0 3.8.1`, `javascriptcoregtk-4.1 2.54.3`, `openssl 4.1.0` | Verified via `pkg-config` |

## Established verification commands
- **Frontend format check:** `npm run format:check` (`prettier --check`)
- **Frontend type check:** `npm run typecheck` (`tsc --noEmit`)
- **Frontend lint:** `npm run lint` (`eslint .`)
- **Frontend unit tests:** `npm test` (`vitest run`)
- **Frontend build:** `npm run build` (`tsc --noEmit && vite build`)
- **Rust format check:** `cargo fmt --manifest-path src-tauri/Cargo.toml --check`
- **Rust lint:** `cargo clippy --manifest-path src-tauri/Cargo.toml --offline --all-targets -- -D warnings`
- **Rust unit tests:** `cargo test --manifest-path src-tauri/Cargo.toml --offline`
- **Desktop binary build:** `npx tauri build --no-bundle -- --offline` (produces `src-tauri/target/release/praesidium`)

## Setup principles
1. Inspect the existing repository first.
2. Follow lockfiles (`package-lock.json`, `src-tauri/Cargo.lock`).
3. Separate system dependencies from project dependencies.
4. Keep personal notes outside the source tree.
5. No API keys or secrets are expected.
6. `.env.example` contains only documented non-secret settings, or remains minimal.

## Checklist
- [x] Rust/Cargo installed (`1.99.1`).
- [x] Node/package manager installed (`v26.13.1` / `npm 12.2.3`).
- [x] Tauri prerequisites installed (`webkit2gtk-4.1`, `gtk+-3.0`, `libsoup-3.0`, `javascriptcoregtk-4.1`, `openssl`).
- [x] Dependencies installed from lockfiles (`package-lock.json`, `src-tauri/Cargo.lock`).
- [x] Frontend builds (`vite build`) and passes unit tests (`vitest run`).
- [x] Desktop window binary launches (`./src-tauri/target/release/praesidium` verified on Wayland).
- [x] Rust tests pass (`cargo test`).
- [x] Type check/lint pass (`tsc --noEmit`, `eslint .`, `cargo clippy`).
- [x] Fixture workspace available (`tests/fixtures/{empty,nested,duplicate-labels}` plus dynamic unreadable/symlink tests).
- [x] Core workflows work offline (Phases 0–9 offline workspace scan, graph, note editing/conflict detection, wikilinks, brainstorm CRUD/recovery, promotion, search, and subject export verified on temporary workspaces without network calls).

## Troubleshooting
Check WebView/runtime, system libraries, Rust target, Node version, filesystem permissions, Wayland/X11 rendering, watcher limits, `~/.cache/tauri` bundler helpers, or `APPIMAGE_EXTRACT_AND_RUN=1` when running AppImages without `libfuse`.
