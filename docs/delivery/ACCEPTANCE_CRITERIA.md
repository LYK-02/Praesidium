# Acceptance Criteria

## Workspace
- [x] Select valid local folder.
- [x] Invalid/inaccessible root shows actionable error.
- [x] Scan finds supported folders and Markdown.
- [x] Scan never modifies user content.
- [x] Empty/partially readable workspace states are useful.

## Graph
- [x] Root/folder/note hierarchy correct.
- [x] Graph and sidebar share entity identity.
- [x] Pan, zoom, selection work.
- [x] Focus retains context.
- [x] Tested workspace sizes remain usable.

## Notes
- [x] Correct content opens.
- [x] Save updates intended `.md`.
- [x] Save/reopen preserves content.
- [x] Failed save preserves buffer.
- [x] External edit is not silently overwritten.
- [x] Create does not overwrite existing file.

## Wikilinks
- [x] Unique link creates edge.
- [x] Backlink appears.
- [x] Missing link is unresolved.
- [x] Duplicate title is ambiguous.

## Brainstorm
- [x] Subject board loads empty/existing.
- [x] Four columns exist.
- [x] Cards create/edit/delete/move.
- [x] Board survives restart.
- [x] Malformed JSON is preserved.
- [x] Keyboard move alternative exists.

## Promotion
- [x] Choose title/destination.
- [x] No silent overwrite.
- [x] Retry does not duplicate.
- [x] Outcome visible.

## Privacy/delivery
- [x] Core features work offline.
- [x] No note content transmitted.
- [x] No telemetry or account required.
- [ ] AppImage and `.deb` install/launch on declared targets. _(Partial: Arch Linux `x86_64` Wayland launch verified for `Praesidium_0.1.0_amd64.AppImage` and extracted `.deb` binary + `desktop-file-validate`; native Ubuntu/Debian `dpkg -i` install remains pending target OS test.)_
- [x] Upgrade/uninstall preserve notes.
