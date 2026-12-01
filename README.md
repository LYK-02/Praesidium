# Praesidium

> A local-first, graph-based knowledge and notes workspace for Linux.

Praesidium turns an existing folder hierarchy into an explorable knowledge graph. It is designed for one person who wants to organise study material by semester and subject, write durable Markdown notes, connect related concepts, and develop rough thoughts on subject-specific brainstorm boards.

## Project status

**Stage:** Product definition and documentation  
**Implementation:** Not started by this documentation batch  
**Project type:** Personal Linux desktop application  
**Delivery model:** Local application; no hosted service required

## Product at a glance

- Choose a root notes folder.
- Visualise `Root → Semester → Subject → Note` as an interactive node graph.
- Keep Markdown files on disk as the canonical source of note content.
- Create `[[wikilinks]]` between notes; show graph connections and backlinks.
- Open and edit notes in an integrated Markdown editor with preview.
- Maintain a brainstorm board inside each subject, with `Raw → Exploring → Decided → Done` columns.
- Promote a brainstorm card into a Markdown note.
- Search and navigate the workspace, capture a note quickly, and export a subject as a merged Markdown file.
- Watch the selected folder for external changes and refresh the application view.

## Core product principles

1. **Local-first:** the selected notes folder is the user's data store. Core features work offline.
2. **Files remain portable:** notes are ordinary `.md` files, not records trapped in a proprietary database.
3. **Filesystem is authoritative:** the graph is a derived view of folders, files, and note links.
4. **Predictable changes:** destructive actions require clear confirmation; external edits must not be silently overwritten.
5. **Calm visual design:** restrained grey-and-black surfaces, clear hierarchy, and purposeful motion.
6. **Personal scope:** one local user; no account system, collaboration, cloud sync, AI features, or Git integration in the product scope.

## Documentation index

The first documentation batch is in `docs/planning/`.

| Document | Purpose |
|---|---|
| [PRD.md](docs/planning/PRD.md) | Product goals, requirements, success measures |
| [TRD.md](docs/planning/TRD.md) | Technical requirements and constraints |
| [SCOPE.md](docs/planning/SCOPE.md) | MVP boundary, exclusions, release increments |
| [USER_PERSONAS.md](docs/planning/USER_PERSONAS.md) | Primary user, needs, context, accessibility |
| [USER_FLOWS.md](docs/planning/USER_FLOWS.md) | Task journeys and expected outcomes |
| [APP_FLOW.md](docs/planning/APP_FLOW.md) | Screen structure, navigation, and application states |

The remaining architecture, design, development, state-persistence, quality, and operations documents will be added in subsequent batches. The full 47-document inventory is maintained in the project documentation plan.

## Proposed workspace layout

This is an example of a folder selected by the user; Praesidium does not require these exact names.

```text
My-Notes/
├── Semester-1/
│   ├── C++/
│   │   ├── Variables.md
│   │   ├── Pointers.md
│   │   └── brainstorm.json
│   └── Mathematics/
│       └── Linear-Algebra.md
└── Semester-2/
    ├── DSA/
    │   ├── Arrays.md
    │   └── brainstorm.json
    └── Electronics/
        └── Logic-Gates.md
```

Praesidium interprets directory levels as semantic groupings for display. It should not force users to rename or rearrange an existing folder hierarchy without an explicit user action.

## Proposed technology direction

| Layer | Proposed choice |
|---|---|
| Desktop shell and native capabilities | Tauri with Rust |
| UI | React, TypeScript, Vite |
| Graph rendering | PixiJS with a force-layout approach using d3-force |
| Interface transitions | Framer Motion |
| Markdown editing | CodeMirror 6 |
| UI state | Zustand |
| Filesystem watching | Rust `notify` crate |
| Board drag-and-drop | dnd-kit |

These are the currently preferred choices, not proof that every dependency has been integrated or performance-tested. Architecture documents will define boundaries and validation before implementation.

## Local data and privacy

Praesidium is intended to operate on a user-selected local folder. Note text and brainstorm data remain in that folder. The app should not transmit note content to a server. No analytics or telemetry service is part of the current product requirements.

The application may keep small local application preferences, such as the last opened workspace and graph camera position. These are application state, not AI memory. Their exact storage location and recovery behaviour will be specified in the state-persistence documentation.

## Keyboard shortcuts (proposed)

| Shortcut | Action |
|---|---|
| `Ctrl+K` | Open command palette |
| `Ctrl+N` | Quick-capture a note |
| `Ctrl+S` | Save the current note, where manual save is applicable |
| `Esc` | Close the topmost transient panel or dialog |

Shortcut conflicts with the desktop environment and text editor must be checked during implementation. Shortcuts must not intercept normal typing inside editor inputs.

## Development approach

Praesidium is a solo, AI-assisted personal project with no fixed deadline. Development is planned in verifiable increments:

1. Establish the Tauri + React application shell and design tokens.
2. Select a root folder, scan it safely, and render a static graph.
3. Open and edit Markdown notes.
4. Add filesystem watching and external-change handling.
5. Parse wikilinks and show graph connections and backlinks.
6. Add subject brainstorm boards and promote-card-to-note.
7. Add graph motion, camera transitions, and interaction polish.
8. Add command palette, quick capture, export, and Linux packaging.

Do not treat this sequence as permission to implement every feature in one large change. Each increment needs tests and acceptance checks.

## Running the project

Implementation setup instructions will be added in `docs/development/ENVIRONMENT.md` and `docs/operations/DEPLOYMENT.md` once the repository structure and exact toolchain versions are established. This README intentionally does not invent commands for an implementation that has not yet been verified.

## Contributing and coding-agent entry point

Before changing code, read `AGENTS.md` (to be created in the AI-development documentation batch), then the relevant product, architecture, design, and feature documents. Keep documentation and implementation aligned. Do not claim a feature works until it has been run and verified.

## Current assumptions and open decisions

- The first supported platform is Linux; the initial packaging targets are AppImage and `.deb`.
- The user chooses one root folder as a workspace.
- Markdown files are canonical note content; `brainstorm.json` is canonical brainstorm-board content.
- The graph is derived from directory structure and wikilinks.
- The app is offline-first and has no required network service.
- Exact behaviour for symlinks, ignored folders, duplicate note titles, file conflicts, and very large workspaces must be settled in architecture and edge-case documents.
- The app's minimum supported Linux distributions, Tauri version, and packaging toolchain remain to be verified.

## Documentation status

This batch establishes the project foundation. It is not a claim that all 47 documents or application features already exist.
