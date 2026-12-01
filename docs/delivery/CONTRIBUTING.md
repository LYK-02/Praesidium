# Contributing

Praesidium is currently a personal project. These rules apply to the owner and future contributors.

## Before changing code
Read `README.md`, `AGENTS.md`, relevant product/architecture/design/quality docs, inspect the repository, and check open tasks.

## Principles
Keep local-first/offline core, Markdown as canonical notes, and brainstorm JSON as board data. Do not add AI, cloud sync, accounts, in-app Git, or database without explicit scope change. Follow grey/black design system and protect user data.

## Workflow
1. Identify problem and expected behaviour.
2. Define acceptance criteria.
3. Check architecture and data-format implications.
4. Implement focused change.
5. Add success and failure tests.
6. Run format/lint/type-check/tests.
7. Update documentation.
8. Update task tracker and changelog.
9. Report verified results and limitations.

## Change summary
Include rationale, behaviour, files/modules, tests/results, UI screenshots when relevant, migration impact, and known limitations.

## Security/data-loss issues
Prioritise safety. Do not publish private note content or sensitive workspace paths. Use minimal sanitised fixtures.
