# Local Diagnostics and Observability

## Scope
No hosted telemetry. Observability means local, privacy-safe diagnostics.

## Useful signals
Workspace scan duration/counts; unreadable-path count; watcher status; last refresh; save failures by stable code; graph node/edge counts; app/runtime version.

## Privacy
Never log note bodies or brainstorm text. Avoid absolute paths unless needed for local diagnostics. Do not transmit logs or add analytics. Keep logs bounded and local.

## User-facing status
Show workspace availability, scan progress, watcher health, unsaved changes, save failures, and conflicts.

## Developer diagnostics
Structured local logs with timestamp, severity, component, error code, and safe context. Avoid per-frame logging. Debug metrics belong in development builds unless a privacy-safe panel is explicitly approved.

## Failure
Logging failure must never block core note operations. Saving notes cannot depend on diagnostics.
