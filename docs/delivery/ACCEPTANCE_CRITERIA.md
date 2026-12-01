# Acceptance Criteria

## Workspace
- [ ] Select valid local folder.
- [ ] Invalid/inaccessible root shows actionable error.
- [ ] Scan finds supported folders and Markdown.
- [ ] Scan never modifies user content.
- [ ] Empty/partially readable workspace states are useful.

## Graph
- [ ] Root/folder/note hierarchy correct.
- [ ] Graph and sidebar share entity identity.
- [ ] Pan, zoom, selection work.
- [ ] Focus retains context.
- [ ] Tested workspace sizes remain usable.

## Notes
- [ ] Correct content opens.
- [ ] Save updates intended `.md`.
- [ ] Save/reopen preserves content.
- [ ] Failed save preserves buffer.
- [ ] External edit is not silently overwritten.
- [ ] Create does not overwrite existing file.

## Wikilinks
- [ ] Unique link creates edge.
- [ ] Backlink appears.
- [ ] Missing link is unresolved.
- [ ] Duplicate title is ambiguous.

## Brainstorm
- [ ] Subject board loads empty/existing.
- [ ] Four columns exist.
- [ ] Cards create/edit/delete/move.
- [ ] Board survives restart.
- [ ] Malformed JSON is preserved.
- [ ] Keyboard move alternative exists.

## Promotion
- [ ] Choose title/destination.
- [ ] No silent overwrite.
- [ ] Retry does not duplicate.
- [ ] Outcome visible.

## Privacy/delivery
- [ ] Core features work offline.
- [ ] No note content transmitted.
- [ ] No telemetry or account required.
- [ ] AppImage and `.deb` install/launch on declared targets.
- [ ] Upgrade/uninstall preserve notes.
