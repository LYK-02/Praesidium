# Bug Tracking

## Report template
```text
Title:
Status: Open / Triaged / In Progress / Fixed / Cannot Reproduce / Deferred
Severity: Critical / High / Medium / Low
Area:
Environment:
Version/commit:
Steps to reproduce:
Expected:
Actual:
Frequency:
Redacted logs:
Data-safety impact:
Workaround:
```

## Severity
Critical: data loss/corruption, workspace escape, arbitrary code execution, app cannot launch.  
High: core note/board workflow broken without workaround.  
Medium: feature partially broken or major usability issue with workaround.  
Low: cosmetic/minor inconvenience.

## Triage
Reproduce using a copy or fixture, never the only copy of personal notes. Identify data risk, inspect recent changes/docs, add regression test, fix, verify on target Linux, update known issues and changelog.

## Privacy
Do not include note bodies, private folder names, or personal content in public bug reports. Use sanitised fixtures.
