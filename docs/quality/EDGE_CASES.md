# Edge Cases

| ID | Scenario | Expected behaviour / recovery |
|---|---|---|
| E-01 | Empty workspace | Helpful empty state and create action |
| E-02 | Empty subject | Show subject; offer note/idea creation |
| E-03 | Workspace deleted | Mark unavailable; choose another folder |
| E-04 | Child permission denied | Partial scan with warning |
| E-05 | Symlink outside root | Do not follow by default |
| E-06 | Deep tree | Iterative traversal and safe limits |
| E-07 | Large workspace | Progress and incremental processing |
| E-08 | Duplicate note titles | Mark wikilink ambiguous |
| E-09 | Missing link target | Show unresolved reference |
| E-10 | External rename | Refresh index and re-resolve links |
| E-11 | Note deleted while open | Preserve buffer; offer save-as/recovery |
| E-12 | External edit during local edit | Conflict; no silent overwrite |
| E-13 | Disk full | Preserve buffer and report failure |
| E-14 | Read-only workspace | Explain writes unavailable |
| E-15 | Invalid UTF-8 | Do not silently corrupt |
| E-16 | Malformed brainstorm JSON | Preserve original; offer recovery |
| E-17 | Unsupported schema version | Do not rewrite |
| E-18 | Duplicate card IDs | Reject/repair only through recovery |
| E-19 | Promotion filename collision | Ask for another title |
| E-20 | Promotion retry | Avoid duplicate note |
| E-21 | Duplicate watcher events | Debounce/idempotent update |
| E-22 | Watcher overflow | Full rescan and status warning |
| E-23 | Workspace switch with dirty note | Save/discard/cancel choice |
| E-24 | Stale search result | Revalidate path before open |
| E-25 | Export destination exists | Confirm before overwrite |
| E-26 | Partial export failure | Preserve source; clean/retry output safely |
| E-27 | Tiny window | Collapse panels, retain navigation |
| E-28 | Reduced motion | Reduce nonessential transitions |
| E-29 | GPU/WebGL issue | Avoid crash; fallback if validated |
| E-30 | App closes during write | Safe write and conservative temp-file recovery |

Each implemented case needs a test or documented platform limitation.
