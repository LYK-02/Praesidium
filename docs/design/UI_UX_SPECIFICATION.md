# UI/UX Specification

## Global layout
Three regions: collapsible sidebar, central graph canvas, contextual right panel. The graph is not the only navigation route; sidebar and search remain available.

## Welcome / workspace selection
Purpose: select or reopen a local folder. Show Praesidium identity, concise explanation, Choose Workspace, and recent workspace if persisted. States: first launch, scanning, empty folder, inaccessible/missing folder. Cancellation returns without error.

## Main workspace
Header: workspace name, search, graph controls. Sidebar: folder tree, search, quick actions, status. Main: graph with pan/zoom/selection/focus. Context panel: folder details, editor, or board. Refresh errors preserve last good graph.

## Note editor
Show title/path, editor, preview toggle, save state, and backlinks/tags when implemented. States: loading, clean, dirty, saving, failed, conflict, missing file. Never discard dirty text silently.

## Brainstorm board
Subject heading and four columns: Raw, Exploring, Decided, Done. Cards show text/tags and actions. Provide add/edit/delete/move/promote. Drag-and-drop is enhanced by accessible keyboard/menu movement. States include empty, loaded, saving, error, malformed JSON.

## Search
Query field, results with title/path/subject and match context, loading/no-results/error states. Selecting a result synchronises sidebar, graph, and editor.

## Command palette
Ctrl+K opens a filterable command list. Only available commands appear. Keyboard navigation and focus restoration are required. Do not intercept editor typing.

## Quick capture
Ctrl+N opens title, content, and destination subject fields. Validate title/path and collisions. Never overwrite existing files.

## Responsive desktop behaviour
Wide windows show all three regions. Medium windows may overlay the context panel. Narrow windows use collapsible panels while keeping graph access obvious. Mobile app support is not in scope.

## Motion and focus
Camera moves are interruptible. Dialog focus enters and returns correctly. Empty/loading/error/success states must be defined for every major surface. Reduced motion is supported where practical.

## Related
`DESIGN_SYSTEM.md`, `APP_FLOW.md`, `FEATURE_SPECIFICATIONS.md`, `VALIDATION_RULES.md`.
