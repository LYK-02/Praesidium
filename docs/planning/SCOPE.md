# Product Scope

## 1. Scope statement

Praesidium is a single-user Linux desktop application for local study-note organisation. It visualises a selected folder hierarchy as a graph, edits portable Markdown notes, exposes explicit wikilinks, and provides a per-subject brainstorm board.

The project has no fixed deadline. Work should proceed in small, independently verifiable releases.

## 2. In-scope capabilities

### MVP: usable local knowledge workspace

- Select one root folder.
- Scan directories and Markdown files.
- Display the root → semester → subject → note hierarchy.
- Pan, zoom, select, and navigate graph nodes.
- Provide an alternative sidebar/tree navigation route.
- Open and edit Markdown files.
- Save changes to the correct file.
- Show a Markdown preview.
- Create and persist a subject brainstorm board in `brainstorm.json`.
- Add, edit, delete, and move idea cards through four columns.
- Display useful empty, loading, and error states.
- Operate offline.

### Follow-up release: knowledge relationships and reliability

- Watch for filesystem changes.
- Detect external edits to an open note.
- Parse `[[wikilinks]]`.
- Show link edges and backlinks.
- Search notes and navigate to a result.
- Create notes in a selected subject.
- Promote a brainstorm card into a note safely.

### Later polish and productivity

- Command palette (`Ctrl+K`).
- Quick capture (`Ctrl+N`).
- Focus mode for selected graph clusters.
- Subject export as merged Markdown.
- Refined graph pulses, hover effects, and camera transitions.
- AppImage and `.deb` packaging.

## 3. Explicitly out of scope

The following are not to be implemented unless the owner changes the product scope:

- AI assistant, model API integration, automatic summaries, embeddings, or AI-generated notes.
- ChatGPT app embedding or browser automation.
- Git, GitHub, commit, push, or repository sync features.
- Cloud backup, cloud sync, hosted APIs, or remote database.
- User accounts, login, passwords, roles, and multi-user access.
- Real-time collaboration or sharing.
- Mobile or browser-hosted version.
- Calendar, reminders, task scheduling, or a full task manager.
- Automatic semantic links inferred by a model.
- A proprietary database replacing Markdown files as the source of truth.

## 4. MVP acceptance boundary

The MVP is complete when all of the following are true:

1. The user can select a valid local folder.
2. Praesidium can scan it and display its supported folders and Markdown notes.
3. The graph and sidebar represent the same workspace structure.
4. Selecting a note opens its contents.
5. Editing and saving updates the intended Markdown file.
6. The user can create and manage a brainstorm board for a subject.
7. Board changes persist in that subject's `brainstorm.json`.
8. Permission and I/O failures are surfaced without data loss.
9. The core workflows work with networking disabled.
10. The app does not unexpectedly rename, move, or delete workspace files.

Wikilinks, watcher-based live refresh, promotion, command palette, export, and final packaging may be delivered in later increments unless the owner explicitly promotes them into the MVP.

## 5. Delivery increments

| Increment | Deliverable | Exit condition |
|---|---|---|
| 0. Foundation | App shell, theme tokens, navigation frame | App launches and base layout is verified |
| 1. Workspace graph | Folder picker, scan, graph projection | Representative folder tree renders correctly |
| 2. Notes | Editor, preview, safe save | Save/reopen round trip passes |
| 3. Filesystem consistency | Watcher, refresh, conflict handling | External change tests pass |
| 4. Relationships | Wikilinks, graph edges, backlinks | Valid, missing, and duplicate link cases are handled |
| 5. Brainstorm | Board CRUD, ordering, persistence | Board round-trip and recovery tests pass |
| 6. Promotion and productivity | Promote, search, palette, quick capture, export | Acceptance tests pass for each action |
| 7. Polish and packaging | Motion, accessibility, Linux packages | Smoke tests pass on declared targets |

## 6. Scope change policy

Any new feature must be evaluated against:
- The problem it solves.
- Whether it is required for personal study workflows.
- Its effect on local-first operation and file portability.
- Security and filesystem implications.
- Dependencies and maintenance cost.
- Whether it delays or destabilises an existing core feature.

A scope change must update the PRD, relevant feature and architecture documents, implementation plan, task tracker, and changelog as appropriate.

## 7. Deferred decisions

- Whether non-Markdown attachments appear as graph nodes.
- Whether users can create semester and subject folders from within Praesidium.
- Whether a subject export includes linked notes outside that subject.
- Whether brainstorm cards appear in the graph.
- Exact hidden-folder and ignore rules.
- Exact supported Linux distributions and architectures.
