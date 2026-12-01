---
trigger: always_on
description: Always read MEMORY.md before starting work and prepend a verified newest-first entry to MEMORY.md after every completed or paused task.
---

## MEMORY.md

`MEMORY.md` at the repository root tracks Praesidium's **development task memory**. Do not confuse it with `docs/memory/MEMORY_SYSTEM.md`, which specifies Praesidium's local application-state preferences persistence.

### Before starting
1. Read `MEMORY.md` (at least the newest entries below `---`) alongside `AGENTS.md` to load prior decisions, verified state, gotchas, and next tasks.

### After every completed or paused task or code change
1. **Newest first:** Prepend one entry directly below the `---` divider under `## Entry template` in `MEMORY.md`. Never alter or remove older entries unless fixing a factual error.
2. **Exact template fields:**
   - Heading: `## YYYY-MM-DD HH:MM TZ — <Task ID or short title>` (always include an explicit timestamp with timezone, e.g. `IST (+0530)`).
   - `- **Status:** done | in-progress | blocked`
   - `- **Who / Tool:** <teammate / AI agent + human-readable model name / loaded skills>`
   - `- **What:** <what was built or changed; exact file paths>`
   - `- **Why:** <goal, root cause fixed, or decision ID (e.g. D-002, D-007)>`
   - `- **How:** <implementation approach, architecture choices, constraints>`
   - `- **Verification:** <commands/tests/checks run AFTER the final edit and real observed output, or "not run" + reason>`
   - `- **Gotchas / Next:** <open questions, edge cases, what the next session should know>`
3. **Verified facts only:** Record only files you actually read or edited and command outputs you directly observed in this session (`gravitas` invariant). Never claim passing checks that were not re-run after your last edit.
4. **No secrets or PII:** **Never** write API keys, `.env` values, raw personal note contents, prompts/completions, tokens, or personal data into `MEMORY.md`.
5. **Accompanying updates & granular commits:**
   - Also update affected docs, `CHANGELOG.md` (newest first), `TASK_TRACKER.md` (when task status or verified evidence changes), and `docs/project-management/DECISIONS.md` (for significant architecture or scope decisions).
   - Never stage secrets or run `git add .` or `git add -A`; verify `git diff` has no secrets, commit specific files cleanly in granular logical commits, and **ask the user before running `git push`**.
