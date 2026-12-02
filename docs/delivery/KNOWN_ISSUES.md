# Known Issues and Unresolved Decisions

## Release verification scope (`v0.1.0`)
Core v0.1.0 functionality is implemented and verified offline on Arch Linux (`x86_64`, Wayland) via unit/integration test suites (`cargo test`, `vitest`), release synthetic benchmarks, static analysis, and extracted `.deb` / `.AppImage` smoke launches. Items noted below remain open platform-matrix checks or intentional post-v0.1.0 scope choices.

## Product decisions
1. Should non-Markdown attachments appear in graph? _(v0.1.0: only `.md` notes appear in workspace scan/graph per `scanner.rs`; non-Markdown asset tracking deferred post-v0.1.0.)_
2. Are semester/subject labels inferred by depth or configured? _(v0.1.0 infers `root/semester/subject` by depth per `D-004`/`D-013`; configurable overrides remain post-v0.1.0.)_
3. Do brainstorm cards appear in graph? _(v0.1.0 keeps brainstorm cards on per-subject `brainstorm.json` boards and reflects promoted notes in the graph; card-node projection remains post-v0.1.0.)_
4. What happens to a card after promotion? _(Resolved in `D-020`: card stays in `Done` with `promotedNotePath`, board stays open with `Open note`.)_
5. Are tags YAML frontmatter, inline, or both? _(v0.1.0 brainstorm cards store plain string tags in `brainstorm.json`; YAML frontmatter parsing and `#tag` note extraction remain deferred post-v0.1.0.)_
6. Is search filename-only or full-text? _(Resolved in `D-021`: title/path + UTF-8 full-text snippets with `All` / `Titles` scope toggle.)_
7. Does subject export include linked notes outside subject? _(Resolved in `D-022`: subject notes by default with optional external resolved `[[wikilink]]` notes and brainstorm summary toggles.)_

## Known release limitations & technical status
1. **Debian/Ubuntu `.deb` native installation unverified on target OS:** `Praesidium_0.1.0_amd64.deb` (`4.07 MiB`) was built on Arch Linux `x86_64`, and its archive metadata (`Depends: libwebkit2gtk-4.1-0, libgtk-3-0`), `desktop-file-validate`, `ldd`, and extracted binary launch on Wayland were verified cleanly. Actual `dpkg -i` / `apt` installation and launch tests on Ubuntu 24.04+ / Debian 12+/13+ (and X11/RPM targets) remain unrun until tested on target OS hardware.
2. **Tauri AppImage bundler plugin fallback & FUSE requirement:** During offline AppImage bundling, Tauri logged `Download of AppImage plugin failed. Using older built-in version instead` before producing `Praesidium_0.1.0_amd64.AppImage` (`102.01 MiB`). Running AppImages on hosts without `libfuse2`/`fuse3` requires `APPIMAGE_EXTRACT_AND_RUN=1` or `--appimage-extract`.
3. **Offline vulnerability advisory checks (`cargo-audit` / `npm audit`):** Local license/dependency review inspected all `312` npm packages and `418` Cargo lockfile entries cleanly, but `cargo-audit` was absent on the offline host and `npm audit` requires outbound network queries in CI before public release.
4. **Live GPU FPS & long-session RSS telemetry:** Backend `100`–`5,000` note benchmarks (`perf_benchmark.rs`) and `1,000`-node JS layout / `200`-node LOD tests (`Phase8Quality.test.tsx`) are measured, whereas multi-hour GPU frame pacing and RSS memory profiling across Intel/AMD/NVIDIA X11/Wayland WebKitGTK configurations remain open.
5. **Settled v0.1.0 technical decisions:** Tauri/Rust/Node versions (`D-012`), symlink & hidden-folder scan/watcher policy (`D-013`, `D-017`), pure-Rust atomic writes & SHA-256 revisions (`D-015`), duplicate-title wikilink disambiguation UX (`D-018`), overflow `Flag::Rescan` recovery (`D-017`), PixiJS/SVG fallback & LOD thresholds (`D-014`, `D-024`), and local runtime app-state boundaries (`MEMORY_SYSTEM.md`).

## Risks
Large force layouts degrade cleanly via adaptive ticks and LOD label culling, but real low-spec GPU WebView rendering should be validated on target hardware. Watcher `inotify` sysctl limits can overflow on massive workspaces (handled via full rescan). Packaging compatibility across Debian/Ubuntu point releases depends on `libwebkit2gtk-4.1-0` SONAME availability.

## Resolution
Record choices in `DECISIONS.md`, then update requirements, contracts, tests, and implementation plan. Do not silently decide behaviour that risks user data.
