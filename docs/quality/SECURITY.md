# Security Requirements

## Threat model
Praesidium reads and writes user-selected local files. Main risks: path traversal, unintended modification, overly broad webview capabilities, unsafe Markdown rendering, and accidental disclosure.

## Filesystem
Canonicalize root and candidate paths. Ensure workspace operations stay inside root. Reject traversal. Do not follow outside-root symlinks by default. Avoid shell commands. Never overwrite during create/promote without confirmation. Use safe writes and revision checks.

## Tauri
Use least-privilege capabilities and narrow commands. Validate every argument in Rust. Do not grant broad filesystem access to the webview. Core app should not load remote content.

## Markdown
Treat Markdown as untrusted. Sanitise raw HTML if enabled. Prevent script execution in preview. Test malicious links and embedded HTML.

## Privacy
No telemetry, analytics, AI, cloud sync, or note-content transmission. Do not log note text. No secrets are expected. Keep local diagnostics minimal.

## Supply chain
Review licenses and transitive dependencies, keep lockfiles, run available audits, use trusted toolchains, and avoid unreviewed install scripts.

## Acceptance
Traversal tests pass; symlink policy tested; malicious preview cannot execute scripts; create/promote cannot silently overwrite; core workflows make no network calls.
