# MEMORY

Task-by-task coding and engineering memory for developers and AI agents working on Praesidium.
Newest entries first. Update this file **after every completed or paused task** per `.agents/rules/memory.md`.

> [!NOTE]
> This file tracks **development task memory** (what was done, why, how, when, and verified checks).
> For Praesidium's **application runtime state persistence** specification (last workspace, camera, panel layout), see [docs/memory/MEMORY_SYSTEM.md](docs/memory/MEMORY_SYSTEM.md).

## Rules
1. Prepend one entry directly below the `---` divider after completing or pausing any task.
2. Always include an explicit timestamp with timezone (`YYYY-MM-DD HH:MM TZ`).
3. Only record verified facts: exact files read or changed, commands actually run, and observed output.
4. **Never** write secrets, API keys, `.env` values, raw user notes, prompts/completions, tokens, or PII here.

## Entry template
```markdown
## YYYY-MM-DD HH:MM TZ — <Task ID or short title>
- **Status:** done | in-progress | blocked
- **Who / Tool:** <teammate / AI agent + human-readable model name / loaded skills>
- **What:** <what was built or changed; exact file paths>
- **Why:** <goal, problem solved, or decision ID (e.g. D-002)>
- **How:** <implementation approach, architecture choices, constraints>
- **Verification:** <commands/tests/checks run AFTER the final edit and real observed output, or "not run" + reason>
- **Gotchas / Next:** <open questions, edge cases, what the next session should know>
```

---

## 2026-12-01 23:11 IST (+0530) — Phase 7 Brand Kit (`Bastion P`), Foundation & Phase 0 Desktop Shell
- **Status:** done
- **Who / Tool:** Antigravity coding agent (Gemini 4 Hydrogen; `gravitas`, `logo-design`, `frontend-developer`, `frontend-security-coder`, `backend-architect`, `backend-security-coder`, `architecture-patterns`, `error-handling-patterns`, `test-automator`, `unslop`, `code-review-excellence`)
- **What:** Generated approved **Concept A (Bastion P)** Phase 7 kit under `assets/brand/{symbol,lockups,elements,icons}` and `assets/brand/BRAND_GUIDELINES.md`; scaffolded Tauri v2 (`2.13.0`) + React `19.3.1` + TypeScript `5.9.3` + Vite `8.4.0` desktop shell (`package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `eslint.config.js`, `.prettierrc`, `.gitignore`, `index.html`, `public/`, `src/{main.tsx,styles/*,app/*,components/*,features/workspace/shellClient.ts}`, `src-tauri/{Cargo.toml,Cargo.lock,build.rs,tauri.conf.json,capabilities/default.json,icons/*,src/*}`, `tests/unit/*`); updated `TASK_TRACKER.md` (`Foundation` and `Phase 0 — Shell` checked), `docs/development/{ENVIRONMENT,DEPENDENCIES}.md`, `docs/project-management/DECISIONS.md` (`D-011`, `D-012`), and `CHANGELOG.md`.
- **Why:** Complete Phase 7 brand/icon/UI-element delivery for Concept A and execute `TASK_TRACKER.md` **Foundation** and **Phase 0 — Shell** (`D-002`, `D-006`, `D-011`, `D-012`).
- **How:** Derived dark-surface optical Bastion P variants (`#ececf0` thinned ~3% on `#121214`/`#0a0a0b` plus `#26262a` rim and `#9db4ff` accent), exported Tauri/Linux icons via `rsvg-convert`/`render_png.py`, built 6 matching `45°`-chamfered UI element glyphs (`node-{root,semester,subject,note}`, `wikilink-edge`, `empty-workspace`), configured strict offline CSP + `core:default` capabilities in Tauri, exposed narrow `get_shell_info` + `AppError` command, and used `vite` `loadEnv` + system font stacks for zero external network dependencies. Pinned TypeScript `5.9.3` for `typescript-eslint@8.74.0` peer compatibility.
- **Verification:** `svg_audit.py` scored `100/100` (`no issues found`) on `symbol/` + `elements/` + lockups (`99/100` `[extra-wide]` INFO on wordmark-only); visually inspected `phase7-preview.png`, `icon.png`, and `32x32.png`; ran `npm run format:check`, `npm run typecheck`, `npm run lint`, `npm test` (`5 passed`), `npm run build` (`vite build`), `cargo fmt --check`, `cargo clippy --offline --all-targets -- -D warnings`, `cargo test --offline` (`2 passed`), `npx tauri build --no-bundle -- --offline`, and verified Wayland startup launch of `./src-tauri/target/release/praesidium` (`Status: RUNNING`, empty error log). Full post-`MEMORY.md` check re-run immediately after this edit.
- **Gotchas / Next:** Packaging tools `appimagetool`, `dpkg-deb`, `patchelf`, and `linuxdeploy` are not installed on this Arch Linux host (needed later for Phase 9 bundles). Next phase per `TASK_TRACKER.md`: **Phase 1 — Workspace graph** (folder picker, path canonicalization/containment, safe scan, derived graph model, and fixtures). No `git push` run.

## 2026-12-01 22:47 IST (+0530) — Install `logo-design` skill & Praesidium Phase 6 Concept Checkpoint
- **Status:** in-progress (skill installed; awaiting user direction pick A/B/C before Phase 7 app-icon & UI-element kit generation)
- **Who / Tool:** Antigravity coding agent (Gemini 4 Hydrogen; `gravitas`, `logo-design`, `code-review-excellence`)
- **What:** Cloned and installed `kaankiziltug/logo-design-skill` (`e9eaddc`, MIT license) into `.agents/skills/logo-design/`; updated `.agents/rules/skill-orchestrator.md` and `.agents/skills/skill-orchestrator/SKILL.md` (`34/34` skills covered); created and refined Praesidium's three Phase 4–6 SVG concepts (`assets/brand/concepts/concept-{a,b,c}-{symbol,lockup}.svg`) plus greyscale overview (`assets/brand/concepts/concepts.{svg,png}`); updated `CHANGELOG.md`.
- **Why:** Fulfill request to install `logo-design-skill` and use its structured branding workflow (`SKILL.md` Phases 1–6) to generate Praesidium's logo concepts ahead of Tauri app icon and UI element generation while obeying `DESIGN_SYSTEM.md` (`D-006`) and `logo-design`'s mandatory Concept Checkpoint.
- **How:** Researched developer-tools / shield / node / bracket / book conventions in `search_library.py` (`1,432` reference marks); avoided cliché blue discs, 6-node webs, and curved heater shields; constructed 3 distinct pure-path marks (`A: Bastion P` letterform, `B: Wikilink Keep` abstract, `C: Keystone Folio` emblem/pictorial) and an outlined geometric sans `PRAESIDIUM` wordmark (zero `<text>`, exact `60°`/`75°`/`45°` angles, `fill-rule="evenodd"` cutouts); ran 3 iterative visual refinement passes (`v1`→`v2`→`v3`) via `rsvg-convert` (`render_png.py`, `concept_sheet.py`) and visual inspection, catching and fixing `M`/`R` angle/vertex geometry and symbol balance. Note: headless Chrome PNG rendering of `preview-v2.html` stalled in sandbox (`task-177` killed); `rsvg-convert` rendered cleanly.
- **Verification:** `svg_audit.py` scored `100/100` (`no issues found`) on all 6 SVGs (`concept-{a,b,c}-{symbol,lockup}.svg`); visually inspected `concepts.png` and `lockup-a-v3.png`; re-ran skill-coverage, rules, and hygiene checks after editing `MEMORY.md`.
- **Gotchas / Next:** Present `concepts.png` and Concepts A/B/C at Phase 6 checkpoint; once user chooses a direction (or requests tweaks), run Phase 7 (`export_variants.py` + `DESIGN_SYSTEM.md` `#0a0a0b` / `#121214` / `#ececf0` / `#9db4ff` palette, Tauri app icon sizes `32/128/256/512` + `.ico`, small-size 16 px cut if needed, monochrome UI elements, and brand guidelines).

## 2026-12-01 22:37 IST (+0530) — Install `.agents/` skills, rules, skill-orchestrator, and `MEMORY.md`
- **Status:** done
- **Who / Tool:** Antigravity coding agent (Gemini 4 Hydrogen; `gravitas`, `code-review-excellence`)
- **What:** Installed all 33 skills into `.agents/skills/`; added three `trigger: always_on` rules in `.agents/rules/gravitas.md`, `.agents/rules/skill-orchestrator.md`, and `.agents/rules/memory.md`; authored Praesidium-specific `.agents/skills/skill-orchestrator/SKILL.md`; created root `MEMORY.md`; updated `AGENTS.md` (cross-referencing `MEMORY.md` and `.agents/rules/`) and `CHANGELOG.md`.
- **Why:** Establish repeatable engineering reliability (`gravitas`), automatic task-to-skill routing (`skill-orchestrator`), and persistent task memory (`MEMORY.md`) tailored to Praesidium's local-first, non-AI boundaries (`D-002`–`D-009`, `AGENTS.md`, `SCOPE.md`).
- **How:** Copied the 33 verified skills from `/home/laik/VeriSynth/.agents/skills/` into `.agents/skills/`, audited every `SKILL.md` (`name` and `description`), built a Praesidium-specific routing matrix covering all 11 `TASK_TRACKER.md` sections and all 33 installed skills (marking the 10 AI/auth/secrets skills `Standby` per `D-007`/`D-009`/`D-002` and restricting `git-advanced-workflows` to repo maintenance per `D-008`), kept `unslop` scoped to Polish mode under `docs/design/DESIGN_SYSTEM.md`, and clarified in `.agents/rules/memory.md` and `MEMORY.md` that task memory is distinct from `docs/memory/MEMORY_SYSTEM.md` application-state persistence.
- **Verification:** Audited all 33 skill folders and `SKILL.md` frontmatters; ran `node --check` on `.agents/skills/unslop/scripts/{snapshot,story,story-path}.mjs` (exit 0); ran `python3 -m py_compile` on `.agents/skills/gravitas/scripts/{detect_project,doctor,verify}.py` and `bash -n` on `{run-checks,verify}.sh` (exit 0, cleaned `__pycache__`); verified `33/33` skill coverage, `11/11` `TASK_TRACKER.md` section coverage, `trigger: always_on` on all 3 `.agents/rules/*.md` files, and `0` forbidden references across `.agents/`, `AGENTS.md`, `CHANGELOG.md`, and `TASK_TRACKER.md`. (Final post-`MEMORY.md` validation and secret scan executed immediately after writing this file.)
- **Gotchas / Next:** Repository currently contains the 47-document baseline (partially uncommitted in `git status` prior to this session) and no `src/` or `src-tauri/` implementation yet (`node v26.13.1`, `npm 12.2.3`, `cargo 1.99.1` observed). Next task per `TASK_TRACKER.md`: **Foundation** (inspect/confirm Linux Tauri prerequisites and establish format/lint/type-check/test commands) and **Phase 0 — Shell**. No `git push` run.
