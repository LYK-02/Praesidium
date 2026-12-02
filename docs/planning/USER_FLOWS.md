# User Flows

## 1. Purpose

This document defines the primary task journeys in Praesidium. It focuses on what the user does, what the application does, and what feedback is required. Detailed screen layouts are in `APP_FLOW.md` and later UI/UX specifications.

## 2. Flow A: first launch and workspace selection

**Goal:** open an existing notes folder.

1. User launches Praesidium.
2. App checks whether a previously selected workspace is available.
3. If no workspace is configured, show a welcome/empty state explaining that the user should select a notes folder.
4. User activates **Choose workspace**.
5. Native folder picker opens.
6. User selects a directory.
7. Rust backend validates that the path exists and is a directory.
8. App scans supported folders and Markdown files.
9. Loading progress or a non-blocking scanning state is shown.
10. On success, graph and sidebar display the workspace.
11. On partial failure, show the usable results and a clear warning for unreadable paths.

**Failure paths**
- User cancels picker: remain on welcome screen; do not show an error.
- Invalid or inaccessible directory: explain the issue and allow another selection.
- Empty directory: show an empty workspace with a clear create/capture action.
- Scan fails: preserve the selected path, show retry and diagnostic details safe for normal users.

## 3. Flow B: navigate from semester to note

**Goal:** open a note using the graph.

1. User sees the workspace graph.
2. User selects a semester node.
3. App highlights the selected node and its related cluster.
4. User zooms or activates **Open / Focus**.
5. Graph camera eases toward the semester cluster.
6. User selects a subject node.
7. Subject details or subject actions appear in the side panel.
8. User selects a note node.
9. Note editor opens with the selected file content.
10. Sidebar selection and graph selection remain synchronised.

**Alternative:** user can use the sidebar tree or search instead of graph interaction. All routes should lead to the same selected note state.

## 4. Flow C: edit and save a note

**Goal:** change a Markdown note safely.

1. User opens a note.
2. App reads the file and shows its content in the editor.
3. User edits text.
4. UI marks the document as unsaved/dirty.
5. User saves explicitly or the configured autosave behaviour begins.
6. Backend validates the path and writes the content safely.
7. On success, UI shows Saved and updates modification metadata.
8. On failure, UI retains the editor buffer and shows an actionable error.

**External modification branch**
- If the file changes outside Praesidium while open, the app must not silently overwrite the external version.
- Show a conflict state and provide a documented resolution path, such as reload external version, keep local buffer and save after confirmation, or compare versions if implemented.
- The exact conflict-resolution UI is an open implementation detail.

## 5. Flow D: create a brainstorm idea

**Goal:** capture an early thought under a subject.

1. User selects a subject.
2. User opens **Brainstorm**.
3. If no `brainstorm.json` exists, app presents an empty board with the four columns.
4. User selects **Add idea** in the Raw column.
5. User enters idea text and optional tags.
6. User saves or confirms the card.
7. App validates the card and persists the board JSON.
8. UI shows the new card in Raw.

**Failure paths**
- Subject folder is read-only: keep the user's input visible and explain that it could not be saved.
- JSON file is malformed: do not overwrite it; show recovery guidance.
- Disk write fails: preserve the in-memory edit and expose retry.

## 6. Flow E: move an idea through the board

**Goal:** organise an idea as it develops.

1. User drags a card to another column or uses an accessible move action.
2. UI previews the destination.
3. On drop/confirmation, update the card's column and ordering.
4. Persist the updated board.
5. On success, keep the card in the destination column.
6. On failure, restore the last persisted position or clearly mark the board as unsaved.

The drag-and-drop interaction must not be the only way to change a card's column; provide a keyboard or menu alternative.

## 7. Flow F: promote an idea into a note

**Goal:** turn a developed idea into a durable Markdown note.

1. User chooses **Promote to note** on a card.
2. App asks for or proposes a note title and destination subject folder.
3. App validates the title and constructs a safe filename.
4. App checks whether the destination file already exists.
5. If it exists, do not overwrite it; ask the user to choose another name or cancel.
6. App creates the Markdown file using the card text.
7. App records the promotion outcome so retrying does not create duplicates.
8. The new note appears in the graph and sidebar after silent refresh.
9. Per `D-020`, the original brainstorm card remains on the board, moves to `Done`, records `promotedNotePath`, and exposes an `Open note` action while keeping the user on the Brainstorm board.

## 8. Flow G: create and follow a wikilink

**Goal:** connect two notes.

1. User edits a note and enters `[[Target Note]]`.
2. User saves the note.
3. Link parser scans the updated content.
4. Resolver searches for a unique target under the documented matching rules.
5. If unique, graph adds a wikilink edge.
6. Target note's backlinks list includes the source note.
7. If missing or ambiguous, show an unresolved/ambiguous reference state rather than inventing a connection.

## 9. Flow H: quick capture

**Goal:** create a note without navigating through the folder tree.

1. User presses `Ctrl+N`.
2. Quick-capture dialog opens.
3. User enters title/content and selects a destination subject.
4. App validates the destination and filename.
5. App creates the Markdown file without overwriting an existing file.
6. Graph and sidebar refresh and pan smoothly toward the newly created entity.
7. Newly created note opens automatically in the editor panel (`PR-041`).

`Ctrl+N` is ignored when typing inside form inputs or the CodeMirror editor so normal editing is never interrupted.

## 10. Flow I: search and navigate

1. User activates sidebar search or jumps via `Ctrl+K` Command Palette.
2. User enters a plain-text query and optionally toggles `All` (title, path, and full-text snippets) vs `Titles` (`D-021`).
3. App searches locally in Rust via `search_workspace`, ranking titles/paths ahead of UTF-8 body snippets.
4. Results show title, subject/path, match indicator, and bounded plain-text match preview.
5. User selects a result; app calls `revalidate_search_target` first (`E-24`). If missing on disk, app shows an inline stale notice and refreshes cleanly; if valid, graph camera and sidebar selection move to that entity.
6. Markdown note opens in the editor.

## 11. Flow J: filesystem changes while the app is open

1. Watcher reports a create, modify, rename, or delete event.
2. Backend normalises and debounces related events.
3. App checks that the affected path is inside the workspace.
4. Relevant index and graph projection are updated.
5. If an open note changed externally, the editor enters a conflict/reload state.
6. If the watcher overflows or becomes unreliable, app performs a safe rescan and informs the user if needed.

## 12. Flow completion principles

- Every successful write has visible confirmation.
- Every failed write preserves the user's unsaved input.
- Cancelling a picker or dialog does not mutate files.
- Destructive operations require confirmation.
- Empty states explain the next useful action.
- Graph and sidebar navigation always refer to the same underlying entity.
