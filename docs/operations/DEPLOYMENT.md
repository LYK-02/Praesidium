# Deployment

## Model
Local Linux desktop app. No server, database service, cloud account, or runtime API key.

## Artifacts
AppImage and `.deb`. Supported distributions/architectures must be declared after compatibility testing.

## Build/release workflow
1. Verify source and lockfiles.
2. Install documented prerequisites.
3. Run formatter, lint, type check, unit/integration tests.
4. Build frontend and Tauri app.
5. Package AppImage and `.deb`.
6. Test clean installation/launch on target environments.
7. Verify folder picker, scan, note save, board persistence.
8. Test with networking disabled.
9. Record version, artifact hashes, known issues, and release notes.

Use official Tauri packaging guidance for the selected version; do not rely on unverified commands.

## Data separation
Binaries and user notes remain separate. Do not package personal workspace paths or note content. Uninstall/upgrade must not delete user notes.

## v0.1.0 Artifacts & SHA-256 Checksums (`x86_64` / `amd64`)
- `src-tauri/target/release/bundle/deb/Praesidium_0.1.0_amd64.deb` (`4.07 MiB`, SHA-256: `dc17b0d9229256ed49c04698e78015163090094306f27d2f9b720f2a6eefced6`)
- `src-tauri/target/release/bundle/appimage/Praesidium_0.1.0_amd64.AppImage` (`102.01 MiB`, SHA-256: `53fd609d9ec04424475e8ff9d250749b288e59e6fcd91d297bfa3cb0fbd775ad`)

## Checklist
- [x] Version/changelog updated.
- [x] Tests pass (`cargo fmt/clippy/test`, `prettier`, `tsc`, `eslint`, `vitest`, `vite build`).
- [x] AppImage smoke-tested (`APPIMAGE_EXTRACT_AND_RUN=1` Wayland launch + `.desktop` validation + extraction inspection).
- [ ] `.deb` smoke-tested (`dpkg -i` on Ubuntu/Debian target hardware pending; `.deb` archive structure, `control`, `ldd`, `desktop-file-validate`, extracted `/usr/bin/praesidium` Wayland launch, and isolated removal note preservation verified on Arch Linux).
- [x] Offline core verified.
- [x] No personal notes packaged (verified inside `.deb` and extracted `.AppImage` file lists).
- [x] Known issues and checksums recorded.
