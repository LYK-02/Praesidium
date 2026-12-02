# Performance Budget

## Purpose
Baseline benchmarks recorded on real host hardware alongside optimization budgets and measured safety thresholds (`D-024`).

| Area | Metric | Measured baseline / target |
|---|---|---|
| Startup | Release Wayland binary & bundle init | Frontend bundle builds in `<1 s`; entry `index` `277.10 kB` (`81.45 kB` gzip), largest split chunk `codemirror-core` `496.12 kB` (`172.05 kB` gzip), `0` Vite size warnings; native binary & AppImage launch cleanly within 2.5s smoke window |
| Scan | `100` / `1,000` / `5,000` synthetic notes (`scan_workspace`) | Measured release: `7.50 ms` (`100`), `42.48 ms` (`1,000`), `270.68 ms` (`5,000`); `10,000+` real-hardware soak TBD |
| Memory | Idle and loaded workspace RSS | Real multi-hour desktop RSS soak not yet profiled separately |
| Graph | Layout settling & large-node rendering | Adaptive `d3-force` ticks (`150` at `>=300` nodes, `90` at `>=1,000` nodes in `graphLayout.ts`) + PixiJS LOD note-label culling above `180` nodes below `0.85x` zoom (`GraphCanvas.tsx`); live Wayland GPU FPS telemetry not profiled |
| Interaction | Cluster focus, selection & zoom | Graph updates only on scan/watcher delta (`no ticker loop`); focus views filter neighbors without omitting nodes |
| Editor | CodeMirror 6 load & typing isolation | Separate `codemirror-core` / `codemirror-lang` manual chunks; note bodies loaded on demand via `load_note` |
| Search | `search_workspace` (`Titles` / `All` plain-text) | Measured release: `1.64 ms` / `7.08 ms` (`100` notes), `4.62 ms` / `45.20 ms` (`1,000` notes), `24.38 ms` / `234.85 ms` (`5,000` notes) |
| Watcher | `notify` coalesce & overflow recovery | `220 ms` debounce (`900 ms` max batch cap), `isBrainstorm` delta skips full graph rescans, overflow triggers full rescan |
| Export | `export_subject` single-subject merge | Measured release (one subject subset): `11.98 ms` (`100`), `47.52 ms` (`1,000`), `320.76 ms` (`5,000`) |

## Measured baseline run (`src-tauri/tests/perf_benchmark.rs`)
- **Machine & OS:** Arch Linux (`x86_64`, rolling), `13th Gen Intel(R) Core(TM) i9-13900H` (20 CPUs), Rust `1.99.1`, `release` profile (`cargo test --manifest-path src-tauri/Cargo.toml --offline --release --test perf_benchmark -- --ignored --nocapture`).
- **Fixture generator:** Non-personal synthetic workspace (`3` semesters, `36` subjects, cross-note `[[wikilink]]` edges) created cleanly inside system temp storage and removed after measurement:
  - `100` notes (`136` nodes, `229` edges, `100` wikilinks): scan `7.50 ms`, `Titles` search `1.64 ms`, `All` search `7.08 ms`, subject export `11.98 ms`.
  - `1,000` notes (`1,036` nodes, `2,029` edges, `1,000` wikilinks): scan `42.48 ms`, `Titles` search `4.62 ms`, `All` search `45.20 ms`, subject export `47.52 ms`.
  - `5,000` notes (`5,036` nodes, `10,029` edges, `5,000` wikilinks): scan `270.68 ms`, `Titles` search `24.38 ms`, `All` search `234.85 ms`, subject export `320.76 ms`.

## Benchmark fixtures
Use non-personal synthetic workspaces at 100, 1,000, 5,000, and 10,000+ notes where hardware allows. Include deep trees, duplicate titles, and many links.

## Optimisation priorities
Keep scan/parse off UI thread; batch graph updates; avoid React rerendering all graph objects; reuse Pixi display objects; stop force simulation after settling; debounce search/watcher; load note bodies on demand.

## Graceful degradation
Retain sidebar/search if graph is large. Offer focus/filter views, reduce animation, use viewport culling/LOD where useful (`GraphCanvas.tsx` note labels hidden only while zoomed out on large graphs). Never silently omit underlying notes.

## Reporting
Record machine, OS, GPU/runtime, dataset size, build mode, method, and results. Never claim a target is met without measurement.
