---
name: skill-orchestrator
description: Task-to-skill routing orchestrator mapping every Praesidium phase in TASK_TRACKER.md and all 34 installed .agents/skills/ folders to concrete engineering workflows while enforcing local-first, non-AI product boundaries. Use at task kickoff or when planning multi-domain work across Tauri/Rust, React/TypeScript, PixiJS graph, Markdown editing, branding/icons, security, testing, and Linux packaging.
---

# Praesidium Skill Orchestrator

Maps every engineering phase in Praesidium (`TASK_TRACKER.md` + ad-hoc requests) to the 34 skills installed under `.agents/skills/` so specialized engineering, security, UI craft, branding, and verification practices load automatically without violating project scope.

## Precedence Contract
1. **Project rules always win:** `AGENTS.md`, `docs/design/DESIGN_SYSTEM.md`, `docs/project-management/DECISIONS.md`, `docs/planning/SCOPE.md`, and `docs/quality/SECURITY.md` strictly override generic skill templates:
   - `D-002` / `D-003` / `D-005`: Local-first Linux Tauri/Rust app; Markdown `.md` files and per-subject `brainstorm.json` are canonical (no database, no HTTP backend).
   - `D-006`: Grey/black tokens (`#0a0a0b`..`#9db4ff`), calm interruptible motion, visible focus, reduced-motion support, and non-graph keyboard/sidebar navigation.
   - `D-007` / `D-008` / `D-009`: No AI features, model SDKs, embeddings, RAG, cloud sync, accounts, authentication, or in-app Git integration.
2. **Ground before mutating:** Read `MEMORY.md`, relevant `docs/` specs, target files, and selected `.agents/skills/*/SKILL.md` files before editing (`.agents/rules/gravitas.md`, `.agents/rules/memory.md`).
3. **Combined verification:** Combine `gravitas` executable proof (formatter, linter, type check, Cargo/frontend tests, packaging checks) + `test-automator` fixture/failure-path coverage + `code-review-excellence` diff review + `unslop` visual craft audit (Polish mode inside `DESIGN_SYSTEM.md` only).

---

## Remaining Praesidium Task Routing (`TASK_TRACKER.md`)

| Phase / Remaining Task | Core Docs to Read | Auto-Loaded `.agents/skills/` |
|---|---|---|
| **Foundation** — Inspect repo & implementation state; confirm Linux targets/toolchain; establish format/lint/type-check/test commands | `AGENTS.md`, `README.md`, `docs/development/ENVIRONMENT.md`, `docs/development/DEPENDENCIES.md`, `docs/operations/DEPLOYMENT.md`, `docs/project-management/DECISIONS.md` | `gravitas`, `architecture-patterns`, `find-docs`, `sast-configuration`, `security-scanning-security-dependencies`, `code-review-excellence` |
| **Phase 0 — Shell** — Verify Tauri + React + TypeScript app; add design tokens & base layout; verify Linux launch | `docs/architecture/{TECH_STACK,PROJECT_STRUCTURE,SYSTEM_ARCHITECTURE}.md`, `docs/design/{DESIGN_SYSTEM,UI_UX_SPECIFICATION}.md`, `docs/planning/APP_FLOW.md` | `gravitas`, `frontend-developer`, `backend-architect`, `architecture-patterns`, `logo-design` (app icons & brand marks), `unslop` (Polish mode), `find-docs`, `test-automator`, `code-review-excellence` |
| **Phase 1 — Workspace graph** — Folder picker & path validation; safe scan & warnings; graph model & sidebar; empty/nested/unreadable/duplicate-label fixtures | `docs/architecture/{API_SPECIFICATION,DATABASE_SCHEMA,DATA_FLOW}.md`, `docs/design/FEATURE_SPECIFICATIONS.md` (F-01, F-02), `docs/quality/{SECURITY,EDGE_CASES,TESTING_STRATEGY}.md` | `gravitas`, `backend-architect`, `api-design-principles` (Tauri commands), `backend-security-coder`, `error-handling-patterns`, `frontend-developer`, `threat-modeling-expert`, `test-automator`, `code-review-excellence` |
| **Phase 2 — Notes** — Read command & CodeMirror; preview & safe write; revision fingerprint & conflict UI; save/reopen & failed-save tests | `docs/design/{FEATURE_SPECIFICATIONS,STATE_MANAGEMENT,VALIDATION_RULES}.md`, `docs/quality/{SECURITY,ERROR_HANDLING,EDGE_CASES}.md`, `docs/delivery/BACKUP_RECOVERY.md` | `gravitas`, `backend-architect`, `backend-security-coder`, `error-handling-patterns`, `frontend-developer`, `frontend-security-coder`, `unslop` (Polish mode), `test-automator`, `code-review-excellence` |
| **Phase 3 — Watcher** — `notify`, debounce, create/modify/rename/delete; external conflict detection; overflow recovery/rescan | `docs/architecture/{SYSTEM_ARCHITECTURE,DATA_FLOW,API_SPECIFICATION}.md`, `docs/quality/{ERROR_HANDLING,EDGE_CASES,TESTING_STRATEGY}.md` | `gravitas`, `backend-architect`, `error-handling-patterns`, `backend-security-coder`, `frontend-developer`, `debugger`, `find-docs`, `test-automator`, `code-review-excellence` |
| **Phase 4 — Wikilinks** — Syntax, parser, resolver; backlinks & typed edges; missing/duplicate target tests | `docs/architecture/DATABASE_SCHEMA.md`, `docs/design/{FEATURE_SPECIFICATIONS,VALIDATION_RULES}.md`, `docs/quality/EDGE_CASES.md` | `gravitas`, `backend-architect`, `architecture-patterns`, `frontend-developer`, `test-automator`, `code-review-excellence` |
| **Phase 5 — Brainstorm** — Versioned JSON schema; CRUD, four columns, ordering; accessible movement; persistence & malformed-file recovery tests | `docs/architecture/DATABASE_SCHEMA.md`, `docs/design/{FEATURE_SPECIFICATIONS,UI_UX_SPECIFICATION,VALIDATION_RULES}.md`, `docs/delivery/BACKUP_RECOVERY.md` | `gravitas`, `backend-architect`, `backend-security-coder`, `error-handling-patterns`, `frontend-developer`, `unslop` (Polish mode), `test-automator`, `code-review-excellence` |
| **Phase 6 — Promotion** — Decide post-promotion behaviour; collision-safe creation; idempotent retry tests | `docs/project-management/DECISIONS.md`, `docs/design/{FEATURE_SPECIFICATIONS,VALIDATION_RULES}.md`, `docs/quality/{SECURITY,EDGE_CASES}.md` | `gravitas`, `backend-architect`, `api-design-principles` (idempotency), `backend-security-coder`, `error-handling-patterns`, `frontend-developer`, `test-automator`, `code-review-excellence` |
| **Phase 7 — Productivity** — Search, command palette (`Ctrl+K`), quick capture (`Ctrl+N`); subject export & inclusion rules | `docs/design/{FEATURE_SPECIFICATIONS,UI_UX_SPECIFICATION,STATE_MANAGEMENT}.md`, `docs/quality/{SECURITY,TESTING_STRATEGY}.md` | `gravitas`, `backend-architect`, `backend-security-coder`, `frontend-developer`, `frontend-security-coder`, `unslop` (Polish mode), `test-automator`, `code-review-excellence` |
| **Phase 8/9 — Quality and release** — Performance & accessibility; security/path review; AppImage & `.deb`; offline/install/upgrade smoke tests; known issues & release notes | `docs/delivery/{PERFORMANCE_BUDGET,ACCEPTANCE_CRITERIA,KNOWN_ISSUES,OBSERVABILITY}.md`, `docs/operations/{DEPLOYMENT,PRODUCTION_READINESS}.md`, `docs/quality/SECURITY.md` | `gravitas`, `security-auditor`, `security-scanning-security-dependencies`, `security-scanning-security-hardening`, `threat-modeling-expert`, `sast-configuration`, `debugger`, `test-automator`, `code-review-excellence` |
| **Documentation** — Review every technical decision against repository & current toolchain | `docs/project-management/{DECISIONS,UPDATE_WORKFLOW}.md`, `docs/architecture/TECH_STACK.md`, `docs/development/{ENVIRONMENT,DEPENDENCIES}.md` | `gravitas`, `architecture-patterns`, `find-docs`, `code-review-excellence` |

---

## Full `.agents/skills/` Inventory (34 / 34 Installed Skills)

| Skill Folder | Category | Status | When Loaded / Praesidium Scope Note |
|---|---|---|---|
| `gravitas` | Core reliability | **Active** | **Every task** — grounding, Policy/Decision records, verification hierarchy (`VERDICT: PASS/FAIL`) |
| `code-review-excellence` | Review | **Active** | **Every non-trivial change** — diff review for correctness, safety, maintainability |
| `skill-orchestrator` | Routing | **Active** | Task kickoff & multi-domain planning across Praesidium phases |
| `logo-design` | Brand & app icons | **Active** | Designing, auditing, and exporting Praesidium SVG logo marks, Tauri app icons, favicons, and monochrome UI glyphs aligned with `DESIGN_SYSTEM.md` |
| `test-automator` | QA & testing | **Active** | Rust unit/integration tests, frontend/Vitest/UI tests, temporary fixture workspaces |
| `debugger` | Diagnostics | **Active** | Build errors, Tauri/WebView issues, PixiJS/watcher bugs, test failures |
| `frontend-developer` | Frontend UI | **Active** | React, TypeScript, Vite, Zustand, CodeMirror 6, PixiJS/d3-force, dnd-kit, accessibility |
| `frontend-security-coder` | Frontend security | **Active** | Untrusted Markdown preview HTML sanitization, XSS prevention, webview capability safety |
| `unslop` | UI craft | **Active (Polish mode)** | Visual spacing, typography, alignment, and contrast polish strictly preserving `DESIGN_SYSTEM.md` tokens |
| `backend-architect` | Rust / Tauri services | **Active** | `src-tauri/src/{commands,workspace,notes,brainstorm,watcher}/` boundaries & async non-blocking work |
| `api-design-principles` | IPC contracts | **Active (Tauri IPC)** | Narrow typed Tauri command/event contracts (`API_SPECIFICATION.md`), `AppError` envelopes, idempotency (no HTTP server) |
| `architecture-patterns` | Architecture | **Active** | Clean boundary separation between Rust filesystem authority and React presentation layer |
| `error-handling-patterns` | Resilience | **Active** | Explicit `AppError` mapping, no panics on I/O failures, unsaved buffer preservation, rescan fallback |
| `backend-security-coder` | Rust path security | **Active** | Root canonicalization, path traversal/symlink rejection, safe atomic writes, no shell execution |
| `sast-configuration` | Static analysis | **Active** | Clippy, rustfmt, ESLint, strict TypeScript checks, and security lint configuration |
| `security-auditor` | Security review | **Active** | Cross-layer Tauri capability, offline privacy (zero telemetry/network), and file-safety audits |
| `security-scanning-security-dependencies` | Supply chain | **Active** | Auditing `Cargo.lock` and `package-lock.json` advisories, transitive deps, and licenses |
| `security-scanning-security-hardening` | Hardening | **Active** | Least-privilege `src-tauri/capabilities/`, CSP, and AppImage/`.deb` packaging hardening |
| `threat-modeling-expert` | Threat modeling | **Active** | STRIDE review of filesystem scanning, outside-root symlinks, Markdown HTML, and export targets |
| `code-refactoring-refactor-clean` | Refactoring | **Active** | Safe small-slice cleanup, shared helper extraction, keeping modules focused (`CODING_STANDARDS.md`) |
| `find-docs` | Docs lookup | **Active** | Checking current Tauri, Rust `notify`, PixiJS, d3-force, CodeMirror 6, Zustand, Framer Motion, dnd-kit docs |
| `context7-cli` | Docs lookup | **Active** | Using `ctx7` CLI for library docs when invoked or configured |
| `context7-mcp` | Docs lookup | **Active** | Using Context7 MCP for library API references when enabled |
| `git-advanced-workflows` | Repo Git only | **Active (Repo only)** | Developer repository branching/history workflows (`D-008` excludes in-app Git/GitHub features) |
| `ai-engineer` | AI exclusion | **Standby (`D-007`)** | Excluded by `D-007` & `SCOPE.md` §3 (no AI assistant or LLM features) |
| `embedding-strategies` | AI exclusion | **Standby (`D-007`)** | Excluded by `D-007` & `SCOPE.md` §3 (no embeddings or semantic search) |
| `langchain-architecture` | AI exclusion | **Standby (`D-007`)** | Excluded by `D-007` & `SCOPE.md` §3 (no LangChain or agent orchestration in app) |
| `llm-evaluation` | AI exclusion | **Standby (`D-007`)** | Excluded by `D-007` & `SCOPE.md` §3 (no LLM pipelines) |
| `ml-engineer` | AI exclusion | **Standby (`D-007`)** | Excluded by `D-007` & `SCOPE.md` §3 (no ML models/serving) |
| `prompt-engineering-patterns` | AI exclusion | **Standby (`D-007`)** | Excluded by `D-007` & `SCOPE.md` §3 (no model prompts) |
| `rag-implementation` | AI exclusion | **Standby (`D-007`)** | Excluded by `D-007` & `SCOPE.md` §3 (no RAG pipelines) |
| `vector-database-engineer` | DB/AI exclusion | **Standby (`D-007`, `D-003`)** | Excluded by `D-007` & `D-003` (no vector DB; Markdown + `brainstorm.json` only) |
| `auth-implementation-patterns` | Auth exclusion | **Standby (`D-009`)** | Excluded by `D-009` & `SCOPE.md` §3 (single local user; no accounts/auth) |
| `secrets-management` | Offline boundary | **Standby (`D-002`)** | No runtime API keys or secrets in Praesidium; reference only for zero-secret repo hygiene |
