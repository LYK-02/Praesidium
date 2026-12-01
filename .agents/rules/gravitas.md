---
trigger: always_on
description: Always read and follow the gravitas skill (.agents/skills/gravitas/SKILL.md) before starting any task.
---

## gravitas

Before starting any coding, debugging, refactoring, review, or repository-changing task:
1. Read `.agents/skills/gravitas/SKILL.md` (and any relevant files in `.agents/skills/gravitas/references/`).
2. Ground before mutating: read target files, callers, tests, `AGENTS.md`, `MEMORY.md`, and relevant `docs/` contracts before editing.
3. Emit a Policy Record (for multi-file or risky work) and Decision Record (for non-trivial edits) calibrated to blast radius (`direct`, `compact`, `deep`).
4. Stay inside declared task scope (`AGENTS.md`, `docs/planning/SCOPE.md`, and `TASK_TRACKER.md`).
5. Never exact-retry a failed approach without changing something material.
6. Verify with executable evidence (formatter, linter, type checker, Cargo/frontend unit and integration tests, or packaging smoke checks) after the final edit and report `VERDICT: PASS` or `VERDICT: FAIL` based strictly on observed output.
