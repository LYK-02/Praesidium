---
trigger: always_on
description: Automatically select and load task-appropriate skills from .agents/skills/ before starting any task in Praesidium.
---

# Task Skill Orchestrator

Before implementing, debugging, reviewing, or modifying anything in Praesidium, match the active task to `.agents/skills/` and read every relevant `SKILL.md` (alongside `.agents/skills/gravitas/SKILL.md` and `MEMORY.md` per `.agents/rules/memory.md`). The complete `TASK_TRACKER.md` task matrix and full 34-skill inventory live in `.agents/skills/skill-orchestrator/SKILL.md`.

## Automatic Routing Table

| Task / File Pattern | Required `.agents/skills/` to Load | Project Guardrails |
|---|---|---|
| **Any task (always)** | `gravitas`, `code-review-excellence` | Obey `AGENTS.md` and `MEMORY.md`; emit Policy & Decision records; verify with real commands before `VERDICT: PASS` |
| **Frontend UI, Graph, Editor & Board (`src/**`, `docs/design/**`)** | `frontend-developer`, `frontend-security-coder`, `unslop`, `test-automator` | Strictly enforce `docs/design/DESIGN_SYSTEM.md` grey/black tokens, calm motion, reduced-motion, and keyboard navigation (`unslop` runs in Polish mode only); sanitize untrusted Markdown preview; no `any` |
| **Branding, Logos, App Icons & Vector Marks (`assets/brand/**`, `src-tauri/icons/**`)** | `logo-design`, `unslop`, `frontend-developer` | Enforce `docs/design/DESIGN_SYSTEM.md` grey/black palette (`#0a0a0b`–`#ececf0`, `#9db4ff`), clean SVG paths (`<text>` outlined, zero filters/rasters), 16 px clarity, and Phase 6 Concept Checkpoint before full icon kit |
| **Rust / Tauri Commands, Filesystem & State (`src-tauri/**`, `docs/architecture/**`)** | `backend-architect`, `api-design-principles`, `architecture-patterns`, `error-handling-patterns`, `backend-security-coder`, `test-automator` | Local-first filesystem authority (`D-002`, `D-003`, `D-005`; no database); `api-design-principles` applies to narrow typed Tauri commands & `AppError` envelopes (no HTTP server); canonicalize/contain all paths in Rust |
| **AI / LLM / RAG / Vector Requests** | **Standby / Excluded** (`ai-engineer`, `embedding-strategies`, `langchain-architecture`, `llm-evaluation`, `ml-engineer`, `prompt-engineering-patterns`, `rag-implementation`, `vector-database-engineer`) | Explicitly prohibited by `D-007`, `AGENTS.md`, and `docs/planning/SCOPE.md` §3 unless the owner formally amends product scope in `DECISIONS.md` |
| **Security, Path Safety, Dependencies & Packaging (`src-tauri/capabilities/**`, `docs/quality/SECURITY.md`, AppImage/`.deb`)** | `backend-security-coder`, `frontend-security-coder`, `sast-configuration`, `security-auditor`, `security-scanning-security-dependencies`, `security-scanning-security-hardening`, `threat-modeling-expert` | Zero telemetry, network calls, or runtime secrets (`auth-implementation-patterns` & `secrets-management` on Standby per `D-009`); never overwrite notes silently or replace malformed `brainstorm.json`; never pass user paths to shell commands |
| **Bugfix, Refactoring, Docs & Repo Git** | `debugger`, `test-automator`, `code-refactoring-refactor-clean`, `find-docs`, `context7-cli`, `context7-mcp`, `git-advanced-workflows` | Never exact-retry a failed approach without material change; verify library docs (Tauri, PixiJS, d3-force, CodeMirror 6, `notify`, dnd-kit) before coding; `git-advanced-workflows` is for developer repo maintenance only (`D-008` bans in-app Git sync) |

## Resolution Protocol
1. **Identify scope & load memory:** Identify the active task (`TASK_TRACKER.md` phase/item or file scope) and read `MEMORY.md` alongside `AGENTS.md` (`.agents/rules/memory.md`).
2. **Load matching skills:** Read `.agents/skills/gravitas/SKILL.md` plus every matching active skill's `SKILL.md` before mutating files (leave excluded/Standby skills unloaded unless scope changes).
3. **Enforce project precedence:** Resolve any conflict in favor of `AGENTS.md`, `docs/design/DESIGN_SYSTEM.md`, `docs/project-management/DECISIONS.md`, `docs/planning/SCOPE.md`, and `docs/quality/SECURITY.md` (project rules always win over generic skill advice).
4. **Verify & record:** Run real formatting, linting, type-checking, unit/integration, and packaging checks after the final edit, inspect diffs with `code-review-excellence`, and prepend a verified entry to `MEMORY.md` alongside `CHANGELOG.md` and `TASK_TRACKER.md` updates (`.agents/rules/memory.md`).
