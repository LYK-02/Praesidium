# Instructions for AI Coding Agents

You are working on Praesidium, a local-first Linux desktop notes and knowledge-graph application. These rules are mandatory.

## Read first
Read this file, `MEMORY.md` (at least the newest entries below `---`), `README.md`, the relevant PRD/scope/architecture/design/feature/quality documents, and inspect the actual repository before editing. Follow the always-on rules in `.agents/rules/` (`gravitas.md`, `skill-orchestrator.md`, `memory.md`). Check `TASK_TRACKER.md`, `CHANGELOG.md`, and `docs/project-management/DECISIONS.md`. Documentation is not proof that code exists.

## Product boundaries
Single-user Linux desktop; local-first/offline core. Markdown files are canonical notes; per-subject `brainstorm.json` is canonical board data. No AI features, cloud backend, accounts, authentication, Git/GitHub sync, collaboration, or database unless the owner explicitly changes scope.

## Architecture
Rust/Tauri owns filesystem access and validation. React/TypeScript owns presentation and interaction. Use narrow typed commands. Validate every path in Rust. Keep graph/search indexes derived. Never expose unrestricted filesystem access to the webview or invoke shell commands with user-controlled paths.

## Design
Follow `docs/design/DESIGN_SYSTEM.md`. Use grey/black tokens, calm purposeful motion, visible focus, and reduced-motion support. Graph dragging cannot be the only navigation method.

## Data safety
Never overwrite existing notes during create/promote without explicit confirmation. Never replace malformed brainstorm JSON automatically. Preserve unsaved text after failed writes. Detect external edits. Scanning must not move, rename, or delete files. Workspace writes stay within root except explicit export destination.

## Implementation discipline
Make small changes. Preserve working behaviour. Avoid unnecessary dependencies and unrelated refactors. Use explicit types and errors. Ask when a decision affects data safety or architecture.

## Verification
Add tests for new logic and failure paths. Run formatter, linter, type checker, tests, and relevant packaging checks. Use temporary fixture workspaces. Never claim success without execution evidence. Report exact checks and failures.

## Documentation
Update relevant docs with behaviour changes. Record significant decisions. Update changelog and task tracker. Prepend a verified, secret-free newest-first entry to root `MEMORY.md` after every completed or paused task per `.agents/rules/memory.md` (distinct from runtime application-state persistence in `docs/memory/MEMORY_SYSTEM.md`). Never add telemetry, network calls, or secret handling without approval.

## Completion report
State what changed, files changed, tests run, verification results, limitations, and documentation updates.
