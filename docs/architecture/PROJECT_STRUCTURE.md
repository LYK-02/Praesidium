# Project Structure

## Proposed repository layout
```text
Praesidium/
├── README.md
├── AGENTS.md
├── CHANGELOG.md
├── TASK_TRACKER.md
├── .env.example
├── docs/{planning,architecture,design,development,memory,project-management,quality,operations,delivery}/
├── src/
│   ├── app/
│   ├── components/
│   ├── features/{workspace,graph,notes,brainstorm,wikilinks,search,command-palette,export,productivity}/
│   ├── state/
│   ├── styles/
│   └── main.tsx
├── src-tauri/
│   ├── src/{commands,workspace,notes,brainstorm,wikilinks,search,export,watcher}/
│   ├── capabilities/
│   └── tauri.conf.json
└── tests/{unit,integration,fixtures}/
```

This is a proposal, not an instruction to disrupt a valid existing repository. Inspect current code and update this document if the repository already has a sound structure.

## Frontend boundaries
`features/` owns feature logic. Graph owns graph model/layout/rendering. Notes owns editor lifecycle and preview. Brainstorm owns cards and board validation. State contains shared Zustand stores. Styles contain design tokens.

## Rust boundaries
Commands are thin Tauri handlers. Workspace owns path validation and scanning. Notes owns Markdown read/write. Brainstorm owns JSON validation/persistence. Wikilinks owns parsing and resolution. Search owns plain-text querying and target revalidation. Export owns deterministic merged Markdown composition and safe writes. Watcher owns lifecycle, debounce, and event mapping.

## Fixtures
Include empty workspace, nested hierarchy, duplicate note titles, valid/missing wikilinks, hidden folders, malformed JSON, external modifications, and a large synthetic workspace.

## Naming
Rust uses `snake_case`; React components use `PascalCase`; hooks use `useX`; CSS uses semantic tokens. Avoid giant utility modules.

## Related
`SYSTEM_ARCHITECTURE.md`, `CODING_STANDARDS.md`, `TESTING_STRATEGY.md`.
