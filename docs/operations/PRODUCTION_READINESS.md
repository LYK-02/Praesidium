# Production Readiness

## Product
- [x] Workspace scan reliable.
- [x] Notes save safely and detect conflicts.
- [x] Brainstorm schema validates and recovers.
- [x] Wikilink ambiguity handled.
- [x] Empty/loading/success/error states complete.
- [x] Graph, sidebar, and keyboard navigation work together.

## Security/privacy
- [x] Tauri capabilities reviewed (`["core:default"]` + tightened `tauri.conf.json` CSP).
- [x] Path containment tests pass.
- [x] Markdown preview sanitisation reviewed (`marked` + `DOMPurify` + XSS/URL tests).
- [x] No network calls in core workflows.
- [x] No telemetry or note-content logging.
- [x] Dependencies/licenses reviewed offline (`312` npm, `418` Cargo lockfile entries; online `cargo-audit`/`npm audit` noted as CI follow-up).

## Reliability
- [x] Safe writes tested.
- [x] Malformed JSON preserved.
- [x] Watcher overflow triggers rescan.
- [x] Dirty buffers protected on workspace switch.
- [x] Large workspace benchmarked (`100` / `1,000` / `5,000` notes in `perf_benchmark.rs` + `1,000`-node layout in `Phase8Quality.test.tsx`).
- [x] Restart persistence tested.

## Accessibility/design
- [x] Focus order/indicators checked (`PromoteCardModal` focus restore, visible `:focus-visible`, modal Esc/focus tests).
- [x] Keyboard alternatives to drag/drop (`column select`, Up/Down arrows, focus controls).
- [x] Reduced-motion behaviour verified (`@media (prefers-reduced-motion: reduce)` + static settled layout).
- [x] Contrast checked (WCAG AA `>= 4.5:1` across tokens, including `--grey`/`--light` CodeMirror gutters).
- [ ] Desktop window sizes tested _(automated JSDOM/shell layout + Arch Wayland launch verified; manual interactive multi-resolution desktop resizing audit not recorded)_.

## Delivery
- [x] Linux targets declared (`x86_64` / `amd64` `.AppImage` + `.deb`; verified on Arch Linux Wayland; Debian/Ubuntu target test matrix documented in `KNOWN_ISSUES.md`).
- [ ] AppImage and `.deb` smoke-tested _(Arch Linux Wayland extracted `.deb` binary + `AppImage` launch verified; native Debian/Ubuntu `dpkg -i` install remains pending target OS)_.
- [x] Upgrade/uninstall preserve notes _(separate workspace folder preserved across isolated binary tree removal)_.
- [x] Release notes and known issues prepared.

A checkbox requires evidence; do not mark complete by assumption.
