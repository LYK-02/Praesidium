# Backup and Recovery

## Backup model
The workspace folder is canonical. A backup is a copy of that folder using the user's preferred local backup method. Praesidium does not provide cloud backup or Git sync.

## Back up
All Markdown files, all `brainstorm.json` files, and user-managed attachments. Derived graph/search indexes can be rebuilt. App preferences are separate and optional.

## Safe backup
Wait for pending writes or close app before copying. Keep an independent copy. Verify Markdown files open as text. Do not treat cache as backup.

## Recovery scenarios
- Deleted/overwritten note: restore from user's backup; do not claim the app can reconstruct unknown content.
- Malformed board JSON: preserve original; restore safe backup or provide validation detail for manual repair.
- Corrupt preferences: reset to defaults; leave workspace untouched.
- Moved workspace: choose new root and rebuild graph/index.
- Interrupted write: use safe write patterns; handle temporary files conservatively.

## Tests
Restore workspace to a different path; rebuild graph; verify notes/boards; recover malformed preferences; simulate failed writes and verify prior content remains intact.
