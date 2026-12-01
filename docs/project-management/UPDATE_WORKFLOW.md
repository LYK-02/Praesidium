# Update Workflow

## Change categories
Product requirement, UI/design, architecture/dependency, workspace format, app preference schema, bug fix, packaging/release.

## Standard process
1. Identify user problem and expected outcome.
2. Review PRD, scope, architecture, and decisions.
3. Identify affected features, commands, data formats, and tests.
4. Define acceptance criteria.
5. Implement the smallest safe change.
6. Add/update tests.
7. Run format, lint, type check, unit/integration tests, and relevant packaging checks.
8. Update docs and changelog.
9. Review migration/rollback impact.
10. Report verified results and limitations.

## Safety matrix
| Change | Validation | Failure | Rollback |
|---|---|---|---|
| Markdown edit | Path + revision | Preserve buffer | Restore backup/version if available |
| Board update | JSON schema + revision | Preserve old file | Restore prior JSON |
| Preferences | Schema + bounds | Defaults | Reset preferences |
| Graph index | Rebuild from files | Keep last good view | Rescan |
| Dependency | Build/test/license/security | Revert lockfile/code | Version-control revert |
| Package | Install/launch tests | Do not publish | Previous known-good release |

External changes require conflict detection. Watcher events are idempotent. Document all format changes and migrations.

## Related
`DECISIONS.md`, `TASK_TRACKER.md`, `CHANGELOG.md`, `TESTING_STRATEGY.md`.
