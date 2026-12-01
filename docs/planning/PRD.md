# Product Requirements Document (PRD)

## 1. Product summary

**Praesidium** is a personal, local-first Linux desktop application for organising study notes and ideas. A user selects a root folder. Praesidium interprets its directory hierarchy as a set of connected entities—root workspace, semesters, subjects, and Markdown notes—and presents that structure as an interactive animated graph.

The product combines three experiences:

1. **Knowledge map:** see how a workspace is organised and navigate it visually.
2. **Note workspace:** create, read, and edit portable Markdown files.
3. **Subject brainstorming:** collect rough ideas, move them through a lightweight workflow, and promote mature ideas into notes.

## 2. Problem statement

Study material can become fragmented across nested folders and individual files. A conventional file tree is useful for locating files but gives limited visual context about the overall structure or relationships between concepts. Separately, early thoughts often need a place to be collected and sorted before they are ready to become formal notes.

Praesidium addresses these problems by making the folder hierarchy explorable, exposing explicit note-to-note links, and providing a brainstorm board within each subject.

## 3. Product vision

Create a calm, visually engaging knowledge workspace where the user can understand the shape of their notes, move naturally between subjects and concepts, and turn unstructured thinking into durable written knowledge—without surrendering ownership of their files.

## 4. Target user and usage context

- One primary user: the person building and using Praesidium.
- Primary context: personal study and knowledge organisation across academic semesters and subjects.
- Primary device: Linux desktop or laptop.
- Usage mode: local and offline; no account or shared workspace.
- Technical comfort: the user is comfortable learning and using developer-oriented tools, but the interface should remain understandable without requiring command-line operations for routine tasks.

There is no multi-user persona or collaboration requirement in the current scope.

## 5. Goals

### Product goals

- Convert a selected folder hierarchy into an understandable visual graph.
- Preserve the user's existing Markdown files and directory structure.
- Make opening, editing, and creating notes straightforward.
- Show explicit relationships created with `[[wikilinks]]`.
- Provide one brainstorm board per subject.
- Make the application feel smooth and polished without sacrificing readability or performance.
- Work without an internet connection after installation.

### User outcomes

The user should be able to:
- Identify a semester and subject quickly.
- See the notes belonging to a subject.
- open a note from either the graph or the sidebar.
- understand which notes link to the current note.
- capture an idea before it is ready to become a formal note.
- move an idea through the board and promote it to a Markdown note.
- trust that saving in Praesidium updates the expected file on disk.

## 6. Non-goals

The current product does not include:
- AI generation, AI chat, or automatic AI note creation.
- ChatGPT or other model-provider integration.
- Git commands, GitHub sync, or source-control UI.
- Cloud storage, hosted backend, or cross-device sync.
- User accounts, authentication, roles, or collaboration.
- A proprietary database as the canonical store of notes.
- Mobile applications.
- A full project-management suite or calendar.
- Automatic semantic inference of relationships that the user has not explicitly represented.

## 7. Core requirements

Priority definitions:
- **P0:** required for a useful first release.
- **P1:** important follow-up capability.
- **P2:** polish or convenience; can follow core workflows.

### Workspace and filesystem

| ID | Priority | Requirement |
|---|---|---|
| PR-001 | P0 | User can select a local root folder as a workspace. |
| PR-002 | P0 | App scans supported folders and Markdown files under that root. |
| PR-003 | P0 | App represents root, semester-like folders, subject-like folders, and notes as graph entities. |
| PR-004 | P0 | App does not silently move, rename, or delete user files during scanning. |
| PR-005 | P1 | App watches for external filesystem changes and refreshes affected views. |
| PR-006 | P1 | App handles unreadable paths and scan errors without crashing the workspace. |

### Graph navigation

| ID | Priority | Requirement |
|---|---|---|
| PR-010 | P0 | User can pan and zoom the graph. |
| PR-011 | P0 | User can select a node and inspect or open the corresponding entity. |
| PR-012 | P0 | Folder hierarchy is represented by parent-child relationships. |
| PR-013 | P1 | User can focus or zoom into a semester or subject cluster. |
| PR-014 | P1 | User can search for a node and navigate to it. |
| PR-015 | P1 | `[[wikilinks]]` create additional graph edges between notes. |
| PR-016 | P1 | Selected-note view shows backlinks. |
| PR-017 | P2 | Graph interactions include restrained hover emphasis, connection highlighting, and new-node feedback. |

### Notes

| ID | Priority | Requirement |
|---|---|---|
| PR-020 | P0 | User can open a Markdown note from the graph or sidebar. |
| PR-021 | P0 | User can edit and save Markdown content to the corresponding `.md` file. |
| PR-022 | P0 | App provides a readable Markdown preview. |
| PR-023 | P1 | User can create a note in a selected subject folder. |
| PR-024 | P1 | User can view and manage note tags if tags are supported by the chosen Markdown convention. |
| PR-025 | P1 | User can export a subject's notes into one merged Markdown document. |

### Brainstorm boards

| ID | Priority | Requirement |
|---|---|---|
| PR-030 | P0 | Each subject can have a brainstorm board. |
| PR-031 | P0 | Board contains `Raw`, `Exploring`, `Decided`, and `Done` columns. |
| PR-032 | P0 | User can create, edit, and delete idea cards. |
| PR-033 | P0 | User can move cards between columns. |
| PR-034 | P0 | Board data is saved in `brainstorm.json` in the subject folder. |
| PR-035 | P1 | User can promote an idea card into a Markdown note. |
| PR-036 | P1 | Promotion preserves the idea's text and avoids duplicate note creation on retry. |

### Productivity and polish

| ID | Priority | Requirement |
|---|---|---|
| PR-040 | P1 | `Ctrl+K` opens a command palette. |
| PR-041 | P1 | `Ctrl+N` starts quick capture and lets the user choose a destination subject. |
| PR-042 | P2 | User can focus the graph on a selected cluster. |
| PR-043 | P2 | UI motion is consistent with the grey-and-black design system and can be reduced where appropriate. |

## 8. Experience requirements

- The interface uses a dark grey/black palette with restrained contrast and a clear type hierarchy.
- Motion communicates navigation, selection, and change; it must not obstruct reading or editing.
- The graph must remain usable with keyboard and sidebar navigation; graph interaction cannot be the only way to reach content.
- Empty workspaces and empty subjects must provide clear next actions.
- File errors and save conflicts must be visible and recoverable.
- The app must not imply that a note is saved when the filesystem write has failed.

## 9. Success measures

For a personal project, success is evaluated through task completion and reliability rather than commercial metrics.

| Measure | Acceptance signal |
|---|---|
| Workspace discovery | A representative notes folder scans and renders without losing or modifying files. |
| Navigation | User can reach a known subject and note using graph or sidebar. |
| Note durability | Save, close, and reopen returns the saved Markdown content. |
| Link correctness | A valid wikilink creates the expected edge and backlink. |
| Brainstorm durability | Board changes survive app restart because they are persisted to the subject's `brainstorm.json`. |
| Promotion safety | Promoting an idea creates one note and does not silently overwrite an existing note. |
| Offline operation | Core workspace, graph, notes, and board features work with networking disabled. |
| Responsiveness | Graph and editor remain usable on the intended personal machine and representative workspace sizes; numeric budgets are defined in the performance document. |

## 10. Release approach

1. **Foundation:** workspace selection, scan, graph, basic navigation.
2. **Notes:** editor, preview, create, save.
3. **Consistency:** filesystem watcher, external-change detection, error handling.
4. **Knowledge links:** wikilink parsing and backlinks.
5. **Brainstorm:** board CRUD, drag-and-drop, persistence, promotion.
6. **Productivity:** search, command palette, quick capture, export.
7. **Polish and delivery:** animation refinement, accessibility checks, packaging.

## 11. Constraints and assumptions

- Local filesystem access is required.
- Markdown is the canonical format for note content.
- JSON is the initial canonical format for brainstorm boards.
- The application is single-user and local-only.
- No fixed development deadline exists; build at the user's pace.
- Exact file conflict policy, supported Markdown syntax, ignored directories, symlink handling, and large-workspace thresholds remain to be specified.

## 12. Open product decisions

These decisions must be resolved before the relevant implementation:
- Which Markdown extensions are supported beyond standard Markdown and `[[wikilinks]]`?
- Are tags parsed from YAML frontmatter, inline syntax, or both?
- How should duplicate note titles be resolved when parsing wikilinks?
- Should non-Markdown files appear in the graph, and if so, which types?
- What is the default ignore policy for hidden folders and common generated directories?
- Should a brainstorm card preserve a stable ID and provenance link after promotion?
- What is the expected behaviour when the same note is modified externally while open in the editor?
