# Performance Budget

## Purpose
Define measurement method before setting hard targets. Numeric budgets remain TBD until measured on declared target hardware.

| Area | Metric | Target |
|---|---|---|
| Startup | Time to interactive | TBD |
| Scan | Time for 100/1k/5k/10k notes | Measure baseline |
| Memory | Idle and loaded workspace | TBD |
| Graph | Frame rate at defined node counts | Aim for 60 FPS where practical |
| Interaction | Selection/camera latency | TBD |
| Editor | Typing latency for typical/large notes | TBD |
| Search | Query latency | TBD |
| Watcher | Change-to-refresh latency | TBD |
| Export | Subject export duration | TBD |

## Benchmark fixtures
Use non-personal synthetic workspaces at 100, 1,000, 5,000, and 10,000+ notes where hardware allows. Include deep trees, duplicate titles, and many links.

## Optimisation priorities
Keep scan/parse off UI thread; batch graph updates; avoid React rerendering all graph objects; reuse Pixi display objects; stop force simulation after settling; debounce search/watcher; load note bodies on demand.

## Graceful degradation
Retain sidebar/search if graph is large. Offer focus/filter views, reduce animation, use viewport culling/LOD where useful. Never silently omit underlying notes.

## Reporting
Record machine, OS, GPU/runtime, dataset size, build mode, method, and results. Never claim a target is met without measurement.
