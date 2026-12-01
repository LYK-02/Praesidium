# Application Flow and Screen Map

## 1. Application structure

Praesidium uses a desktop workspace layout with three persistent regions:

```text
┌────────────────┬─────────────────────────────────────┬──────────────────┐
│ Sidebar        │ Graph canvas                        │ Context panel    │
│                │                                     │                  │
│ Workspace tree │ Nodes, links, navigation            │ Note editor,     │
│ Search         │ Pan, zoom, focus, selection          │ preview, subject │
│ Quick actions  │                                     │ details, board   │
└────────────────┴─────────────────────────────────────┴──────────────────┘
```

The graph is the main visual overview, not the only navigation method. The sidebar provides a predictable tree route, and the context panel displays details for the current selection.

## 2. Screen inventory

### A. Welcome / workspace selection

**Purpose:** help the user select or reopen a local notes folder.

**Main elements**
- Praesidium identity and short product explanation.
- **Choose workspace** primary action.
- Recent workspace entry if local app-state persistence is implemented.
- Error state for unavailable previous workspace.

**States**
- First launch: no workspace.
- Loading: validating and scanning selected folder.
- Empty: valid folder contains no supported notes yet.
- Error: permission denied, missing folder, or scan failure.

### B. Main workspace

**Purpose:** provide the main graph-based navigation surface.

**Regions**
- Sidebar: workspace name, folder tree, search entry, quick actions.
- Graph canvas: root/semester/subject/note nodes and typed edges.
- Context panel: selected entity details or editor/board content.
- Toolbar: graph controls, focus/reset view, and workspace actions.

**Primary actions**
- Select node.
- Pan and zoom.
- Search.
- Open selected note.
- Open subject brainstorm board.
- Create a note where supported.

### C. Note editor panel

**Purpose:** read and edit a Markdown file.

**Elements**
- Note title/path.
- Editable Markdown surface.
- Preview mode or split preview.
- Save status.
- Tags/backlinks area when implemented.
- Conflict or error banner when necessary.

**States**
- Loading note.
- Clean/saved.
- Dirty/unsaved.
- Saving.
- Save failed.
- External modification conflict.
- File removed or moved externally.

### D. Subject details and brainstorm board

**Purpose:** organise a subject's notes and rough ideas.

**Elements**
- Subject name and folder location.
- Subject note list or summary.
- Four board columns: Raw, Exploring, Decided, Done.
- Idea cards with text and tags.
- Add idea and promote-to-note actions.

**States**
- New subject with no board.
- Empty board.
- Loaded board.
- Saving changes.
- Read-only or persistence error.
- Malformed board data requiring recovery.

### E. Search

**Purpose:** locate a note and navigate to it.

**Elements**
- Search input.
- Results with title, subject/path, and match context.
- Empty-results state.
- Loading/indexing state.

Search may initially be a sidebar interaction rather than a separate full-screen route.

### F. Command palette

**Purpose:** expose common actions from the keyboard.

**Proposed trigger:** `Ctrl+K`.

**Initial commands**
- Open workspace.
- Search notes.
- Go to root.
- Reset graph view.
- Create note, if available.
- Open settings, if settings exist.

Only commands that are implemented and enabled should appear.

### G. Quick capture

**Purpose:** create a note quickly in a chosen subject.

**Proposed trigger:** `Ctrl+N`.

**Elements**
- Title.
- Content.
- Destination subject selector.
- Create and cancel actions.
- Filename collision feedback.

### H. Settings

A minimal settings screen may be needed for application preferences such as theme details, reduced motion, and workspace behaviour. Do not create speculative settings that have no implemented behaviour. Exact settings and storage are deferred to the state-management and design documents.

## 3. Navigation model

- Workspace selection enters the main workspace.
- Sidebar and graph selections are synchronised.
- Selecting a folder-like node changes the context to that folder/subject.
- Selecting a note opens the note editor.
- Selecting a subject's Brainstorm action opens its board in the context panel.
- Closing a context panel returns attention to the graph without losing the workspace.
- Search results navigate to the same entity used by the graph and sidebar.
- Modal dialogs sit above the workspace and must not unexpectedly change selection.

## 4. Application states

### Global states
- No workspace.
- Workspace loading.
- Workspace ready.
- Workspace unavailable.
- Workspace partially readable.
- Background rescan in progress.

### Selection states
- Nothing selected.
- Root selected.
- Semester selected.
- Subject selected.
- Note selected.
- Search result selected.

### Persistence states
- Clean.
- Dirty.
- Saving.
- Saved.
- Save failed.
- External conflict.

These states should be explicit in the UI state model. Do not infer "saved" merely because a save button was clicked.

## 5. Responsive behaviour

The initial target is desktop Linux. The layout should adapt to different desktop window sizes:
- At wide widths, show sidebar, graph, and context panel together.
- At medium widths, allow the context panel to overlay or replace part of the graph.
- At narrow widths, use collapsible panels and preserve a clear route back to the graph.
- Do not define a mobile app requirement; narrow-window adaptation is for desktop usability.

## 6. Motion and transitions

- Workspace load: subtle fade-in or staged appearance; avoid delaying access to content.
- Graph focus: smooth camera interpolation toward the selected cluster.
- Node hover: restrained scale/highlight and related-edge emphasis.
- Context panel: short slide/fade transition.
- New note/node: brief ripple or highlight to help locate the new entity.
- Board card move: clear spatial transition that preserves the user's sense of position.

Motion must be interruptible, must not block input, and should respect reduced-motion settings. The exact durations and easing curves belong in `DESIGN_SYSTEM.md`.

## 7. Keyboard and focus behaviour

- `Ctrl+K`: command palette.
- `Ctrl+N`: quick capture.
- `Esc`: close the topmost dialog or transient panel where safe.
- Focus must move into a newly opened dialog and return to the initiating control when it closes.
- Shortcuts must not override normal text entry in the editor or inputs.
- Every drag-only operation must have a keyboard-accessible alternative.

## 8. Empty, loading, error, and success states

Every major surface must define:
- **Empty:** explain what belongs here and offer the next action.
- **Loading:** show progress or a lightweight busy indicator without freezing the app.
- **Error:** explain what failed and what the user can do next.
- **Success:** confirm meaningful persistence or navigation outcomes.

Examples:
- Empty workspace: "No Markdown notes found in this folder yet" with a create/capture action.
- Empty brainstorm: "Capture an idea to start this subject's board."
- Save failure: retain editor text and show retry.
- Missing workspace: offer Choose another folder.
- Unresolved wikilink: show that no unique target was found.

## 9. Navigation and data safety invariants

- Changing screens does not discard unsaved editor or board changes.
- Closing a dialog does not imply confirmation of a destructive operation.
- A graph node is a view of a filesystem entity, not an independent copy of its content.
- Sidebar, graph, search, and editor must use consistent entity identity.
- A failed refresh must not erase the last known good UI state without explanation.
