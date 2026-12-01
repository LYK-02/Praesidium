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

## Checklist
- [ ] Version/changelog updated.
- [ ] Tests pass.
- [ ] AppImage smoke-tested.
- [ ] `.deb` smoke-tested.
- [ ] Offline core verified.
- [ ] No personal notes packaged.
- [ ] Known issues and checksums recorded.
