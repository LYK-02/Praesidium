# Product and Architecture Decisions

Record each new decision with context, options, choice, consequences, date, and status. Decisions below reflect the project definition as of 2026-12-01; implementation verification is pending.

| ID | Decision | Status | Consequence |
|---|---|---|---|
| D-001 | Product name is Praesidium | Accepted | Use consistently |
| D-002 | Local-first Linux desktop using Tauri/Rust | Accepted | Native filesystem boundary |
| D-003 | Markdown files are canonical notes | Accepted | No note database |
| D-004 | Root → Semester → Subject → Notes | Accepted | Display hierarchy without forced renaming |
| D-005 | Per-subject `brainstorm.json` | Accepted | Versioned JSON validation/recovery |
| D-006 | Grey/black visual direction | Accepted | Follow DESIGN_SYSTEM.md |
| D-007 | AI features excluded | Accepted | No model SDK or network dependency |
| D-008 | Git/GitHub sync excluded from app | Accepted | No in-app Git integration |
| D-009 | No accounts/authentication | Accepted | Single local user |
| D-010 | No fixed development deadline | Accepted | Build in verified increments |
| D-011 | Visual identity: Bastion P mark and asset kit in `assets/brand/` | Accepted | Aligned with `DESIGN_SYSTEM.md` (`#0a0a0b`–`#ececf0`, `#9db4ff`), `src-tauri/icons/`, and `src/components/BrandMark.tsx` |
| D-012 | Phase 0 shell baseline: Tauri v2 (`2.13.0`), React 19, TypeScript `5.9.3`, Vite 8 with `core:default` capabilities and strict offline CSP | Accepted | Verified on Arch Linux `x86_64` Wayland; zero remote fonts or network requests |
| D-013 | Workspace scan policy: skip symlinks (`SYMLINK_SKIPPED`), skip dot-entries and `node_modules`/`target`, cap depth at `32`, classify depth `0/1/2+` as `root/semester/subject`, preserve duplicate note titles with unique path IDs | Accepted | Enforces `E-04`, `E-05`, `E-06`, `E-08` without modifying user files |
| D-014 | Phase 1 graph rendering: Zustand stores (`workspace`, `graph`, `ui`), settled `d3-force` static layout, and PixiJS v8 canvas with accessible SVG fallback (`E-29`) | Accepted | Separates model/layout/renderer cleanly; no perpetual ticker loop |
| D-015 | Note revision fingerprints and safe filesystem writes: pure-Rust FIPS 180-4 SHA-256 (`sha256:<hex>`), strict UTF-8 rejection (`INVALID_UTF8`), atomic dot-temp write + `sync_all` + `rename` with readonly/revision verification, and exclusive `create_new` creation (`create_note`) | Accepted | Prevents silent external-edit overwrites (`E-12`), partial writes (`E-13`/`E-30`), lossy UTF-8 corruption (`E-15`), and create collisions |
| D-016 | Markdown editor & sanitized preview: CodeMirror 6 wired to `DESIGN_SYSTEM.md` tokens alongside offline `marked` + `DOMPurify` HTML sanitization blocking scripts, unsafe URL schemes, remote images, and top-level WebView link navigation | Accepted | Preserves clean offline editing/preview without XSS or unintended network requests (`SECURITY.md`) |
| D-017 | Live workspace watcher (`notify 8.2.0` / `8.2.2` locked in `Cargo.lock` for MSRV `1.77.2`): 220 ms debounced coalescing (900 ms max batch cap), dot/temp/ignored-dir/symlink filtering aligned with `scanner.rs`, deduplicated status emissions, overflow `Flag::Rescan` full-rescan recovery, and revision-checked conflict/clean-reload handling | Accepted | Keeps graph and sidebar live without interrupting typing, leaking symlinks (`E-05`), or overwriting dirty note buffers (`E-10`–`E-12`, `E-21`–`E-22`) |
| D-018 | Deterministic Phase 4 wikilinks & disambiguation UX: parse `[[target]]` (with optional `|Alias`, `#Heading`, and workspace-relative paths) skipping code fences, inline code, escapes, and `![[embeds]]`; unique matches emit `EdgeType::Wikilink` (`wl:<source>-><target>`), empty/missing targets remain `Unresolved`, and duplicate titles remain `Ambiguous` with candidate paths shown in sanitized preview/Connections UI without arbitrary auto-linking | Accepted | Prevents silent mis-linking across identically named notes in different folders/subjects (`EDGE_CASES.md`, `FEATURE_SPECIFICATIONS.md`) while keeping resolution deterministic across Rust and preview |
| D-019 | Phase 5 Brainstorm schema v1 & safe recovery: per-subject `brainstorm.json` (`schemaVersion: 1`, `Raw`/`Exploring`/`Decided`/`Done`, strict RFC 3339 timestamps, 5 MiB / 500 cards / 4,000-char text / 20×48-char tag caps, safe `promotedNotePath` validation), SHA-256 revision conflict checks, non-destructive `recover_brainstorm` (`brainstorm.corrupt-*.json` backup first before reset or duplicate-ID repair while refusing to rewrite unsupported schema versions), watcher `isBrainstorm` delta tracking without full graph rescans, and `@dnd-kit/{core,sortable,utilities}` paired with column select + directional move controls | Accepted | Ensures board CRUD and ordering survive restarts while never silently overwriting malformed, external, or newer-version `brainstorm.json` files (`D-005`, `E-16`–`E-18`) and avoids drag-only accessibility gaps |
| D-020 | Phase 6 post-promotion card behavior & idempotency: promoting a card creates a collision-safe `.md` note (`create_new`), records workspace-relative `promotedNotePath`, moves the card to `Done`, and keeps the user on the Brainstorm board with an `Open note` action and silent graph/sidebar refresh; retrying promotion on an already-promoted card with an existing target note returns idempotently without creating duplicates (`E-19`, `E-20`), and failed board persistence rolls back the newly created note | Accepted | Resolves open post-promotion behavior cleanly while preserving card provenance, preventing duplicate notes on retry, and maintaining consistency across `.md` and `brainstorm.json` |

## Open decisions
- Supported Linux distributions/architectures.
- Exact Tauri/Rust/Node versions.
- Symlink and hidden-folder policy.
- Markdown extensions/frontmatter.
- Subject export inclusion rules.
- Large-workspace performance thresholds.
