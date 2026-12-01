# Data Schema (Filesystem-First)

## Principle
Praesidium has no database. This document defines filesystem formats that serve as the canonical data model. Markdown files and subject `brainstorm.json` files are user-owned data.

## Workspace example
```text
My-Notes/
├── Semester-1/
│   ├── C++/
│   │   ├── Variables.md
│   │   └── brainstorm.json
│   └── Mathematics/
└── Semester-2/
    └── DSA/
        └── Arrays.md
```
Folder names are user-defined. Do not require renaming to a fixed convention.

## Markdown note
A note is a UTF-8 `.md` file. Its relative path is its durable identity. Frontmatter is not required initially. Derived metadata may include title, relative path, parent folder, modified time, tags (only after tag syntax is decided), parsed links, and backlinks. Derived metadata must be rebuildable and must not rewrite note content.

## Brainstorm JSON v1
```json
{
  "schemaVersion": 1,
  "cards": [{
    "id": "stable-unique-id",
    "text": "Understand pointers",
    "column": "raw",
    "tags": ["cpp"],
    "order": 0,
    "createdAt": "2026-12-01T12:00:00Z",
    "updatedAt": "2026-12-01T12:00:00Z",
    "promotedNotePath": null
  }]
}
```
Validate schema version, unique IDs, non-empty text, allowed column (`raw`, `exploring`, `decided`, `done`), string tags, finite ordering, timestamps, and workspace-relative promotion path.

## Derived graph model
`GraphNode`: stable runtime ID, relative path, label, type (`root`, `semester`, `subject`, `note`), optional parent ID, modified time.  
`GraphEdge`: source ID, target ID, type (`hierarchy` or `wikilink`).

## Identity and collisions
Paths distinguish same-named files in different folders. Display titles are not unique. Wikilink resolution must report ambiguous targets rather than selecting arbitrarily. Promoted notes need idempotency metadata.

## Recovery
Never silently overwrite malformed or newer-version JSON. Preserve the original and explain recovery. Schema changes require migration code and tests. Notes must remain readable without app metadata.

## Related
`API_SPECIFICATION.md`, `DATA_FLOW.md`, `MEMORY_SYSTEM.md`, `BACKUP_RECOVERY.md`, `VALIDATION_RULES.md`.
