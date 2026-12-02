import { useCallback, useEffect, useMemo, useState } from "react";
import { BastionMark, EmptyWorkspaceEmblem } from "./BrandMark";
import {
  fetchShellInfo,
  type ShellConnectionResult,
} from "../features/workspace/shellClient";
import type { GraphNode } from "../features/workspace/types";
import { SidebarTree } from "../features/workspace/SidebarTree";
import { GraphCanvas } from "../features/graph/GraphCanvas";
import { CreateNoteModal } from "../features/notes/CreateNoteModal";
import { NotePanel } from "../features/notes/NotePanel";
import { UnsavedChangesModal } from "../features/notes/UnsavedChangesModal";
import { BrainstormBoard } from "../features/brainstorm/BrainstormBoard";
import {
  getWatcherStatus,
  restartWatcher,
  subscribeToWorkspaceWatcher,
} from "../features/watcher/watcherClient";
import { useBrainstormStore } from "../state/brainstormStore";
import { useEditorStore, type PendingNavigation } from "../state/editorStore";
import { useWorkspaceStore } from "../state/workspaceStore";
import { useGraphStore } from "../state/graphStore";
import { useUiStore } from "../state/uiStore";

const SHORTCUTS = [
  { keys: "Ctrl+K", label: "Command palette" },
  { keys: "Ctrl+N", label: "Quick capture" },
  { keys: "Ctrl+S", label: "Save note" },
  { keys: "Esc", label: "Close panel" },
] as const;

interface CreateModalDraft {
  open: boolean;
  folderRelativePath: string;
  initialTitle: string;
  initialContent: string;
  heading: string;
}

const CLOSED_CREATE_MODAL: CreateModalDraft = {
  open: false,
  folderRelativePath: "",
  initialTitle: "",
  initialContent: "",
  heading: "New Markdown note",
};

function formatModified(epochMs?: number): string {
  if (!epochMs) {
    return "Unknown";
  }
  return new Date(epochMs).toLocaleString();
}

function parentDirectoryOfNote(relativePath: string): string {
  const parts = relativePath.split("/");
  if (parts.length <= 1) {
    return "";
  }
  return parts.slice(0, -1).join("/");
}

/** Three-region desktop shell integrating workspace tree, graph, Markdown editor, and recovery flows. */
export function WorkspaceShell() {
  const [shellState, setShellState] = useState<ShellConnectionResult | null>(
    null,
  );
  const [createModal, setCreateModal] =
    useState<CreateModalDraft>(CLOSED_CREATE_MODAL);
  const [pendingBoardNav, setPendingBoardNav] =
    useState<PendingNavigation | null>(null);

  const workspace = useWorkspaceStore((s) => s.workspace);
  const scanStatus = useWorkspaceStore((s) => s.scanStatus);
  const nodes = useWorkspaceStore((s) => s.nodes);
  const edges = useWorkspaceStore((s) => s.edges);
  const wikilinks = useWorkspaceStore((s) => s.wikilinks);
  const warnings = useWorkspaceStore((s) => s.warnings);
  const totalFolders = useWorkspaceStore((s) => s.totalFolders);
  const totalNotes = useWorkspaceStore((s) => s.totalNotes);
  const error = useWorkspaceStore((s) => s.error);
  const watcherStatus = useWorkspaceStore((s) => s.watcherStatus);
  const watcherBanner = useWorkspaceStore((s) => s.watcherBanner);
  const chooseWorkspace = useWorkspaceStore((s) => s.chooseWorkspace);
  const refresh = useWorkspaceStore((s) => s.refresh);
  const setWatcherStatus = useWorkspaceStore((s) => s.setWatcherStatus);
  const dismissWatcherBanner = useWorkspaceStore((s) => s.dismissWatcherBanner);

  const selectedNodeId = useGraphStore((s) => s.selectedNodeId);
  const hoveredNodeId = useGraphStore((s) => s.hoveredNodeId);
  const camera = useGraphStore((s) => s.camera);
  const selectNode = useGraphStore((s) => s.selectNode);
  const setHoveredNode = useGraphStore((s) => s.setHoveredNode);
  const panBy = useGraphStore((s) => s.panBy);
  const zoomBy = useGraphStore((s) => s.zoomBy);
  const resetCamera = useGraphStore((s) => s.resetCamera);

  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const contextOpen = useUiStore((s) => s.contextOpen);
  const subjectContextTab = useUiStore((s) => s.subjectContextTab);
  const expandedIds = useUiStore((s) => s.expandedIds);
  const warningsDismissed = useUiStore((s) => s.warningsDismissed);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const toggleContext = useUiStore((s) => s.toggleContext);
  const setSubjectContextTab = useUiStore((s) => s.setSubjectContextTab);
  const toggleExpanded = useUiStore((s) => s.toggleExpanded);
  const seedExpandedDefaults = useUiStore((s) => s.seedExpandedDefaults);
  const mergeExpandedDefaults = useUiStore((s) => s.mergeExpandedDefaults);
  const expandAncestors = useUiStore((s) => s.expandAncestors);
  const dismissWarnings = useUiStore((s) => s.dismissWarnings);

  const brainstormSubjectPath = useBrainstormStore(
    (s) => s.subjectRelativePath,
  );
  const brainstormStatus = useBrainstormStore((s) => s.status);
  const resetBrainstorm = useBrainstormStore((s) => s.reset);

  const activeRelativePath = useEditorStore((s) => s.activeRelativePath);
  const activeTitle = useEditorStore((s) => s.activeTitle);
  const editorStatus = useEditorStore((s) => s.status);
  const savedContent = useEditorStore((s) => s.savedContent);
  const editorBuffer = useEditorStore((s) => s.buffer);
  const pendingNavigation = useEditorStore((s) => s.pendingNavigation);
  const openNote = useEditorStore((s) => s.openNote);
  const createNewNote = useEditorStore((s) => s.createNewNote);
  const requestWorkspaceSwitch = useEditorStore(
    (s) => s.requestWorkspaceSwitch,
  );
  const requestCreateNote = useEditorStore((s) => s.requestCreateNote);
  const clearPendingNavigation = useEditorStore(
    (s) => s.clearPendingNavigation,
  );
  const discardAndExecutePending = useEditorStore(
    (s) => s.discardAndExecutePending,
  );
  const saveAndExecutePending = useEditorStore((s) => s.saveAndExecutePending);
  const resetEditor = useEditorStore((s) => s.reset);

  const hasUnsavedDraft =
    Boolean(activeRelativePath) &&
    (editorBuffer !== savedContent ||
      (editorStatus === "missing" &&
        (editorBuffer.length > 0 || savedContent.length > 0)));

  useEffect(() => {
    let active = true;
    void fetchShellInfo().then((result) => {
      if (active) {
        setShellState(result);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const syncWatcherStatus = useCallback(() => {
    void getWatcherStatus()
      .then((status) => {
        if (status) {
          setWatcherStatus(status);
        }
      })
      .catch(() => null);
  }, [setWatcherStatus]);

  const handleRefresh = useCallback(
    async (options?: { silent?: boolean }) => {
      const res = await refresh(options);
      if (res) {
        if (options?.silent) {
          mergeExpandedDefaults(res.nodes);
        } else {
          seedExpandedDefaults(res.nodes);
          syncWatcherStatus();
        }
      }
    },
    [refresh, mergeExpandedDefaults, seedExpandedDefaults, syncWatcherStatus],
  );

  useEffect(() => {
    const onWindowKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        const editorState = useEditorStore.getState();
        if (editorState.activeRelativePath) {
          event.preventDefault();
          void editorState.saveNote().then((ok) => {
            if (ok) {
              void handleRefresh({ silent: true });
            }
          });
          return;
        }
        const boardState = useBrainstormStore.getState();
        if (
          useUiStore.getState().subjectContextTab === "brainstorm" &&
          boardState.subjectRelativePath &&
          boardState.hasUnsavedChanges()
        ) {
          event.preventDefault();
          void boardState.retrySave();
        }
      }
    };
    window.addEventListener("keydown", onWindowKeyDown);
    return () => window.removeEventListener("keydown", onWindowKeyDown);
  }, [handleRefresh]);

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    let active = true;

    void subscribeToWorkspaceWatcher({
      onWorkspaceChanged: (event) => {
        useWorkspaceStore.getState().applyWatcherEvent(event);
        if (event.scan) {
          useUiStore.getState().mergeExpandedDefaults(event.scan.nodes);
        }
        void useEditorStore
          .getState()
          .applyExternalWorkspaceChanges(event)
          .then((renamedNodeId) => {
            if (renamedNodeId) {
              useGraphStore.getState().selectNode(renamedNodeId);
              useUiStore
                .getState()
                .expandAncestors(
                  renamedNodeId,
                  useWorkspaceStore.getState().nodes,
                );
            }
          });
        void useBrainstormStore
          .getState()
          .applyExternalWorkspaceChanges(event)
          .then((renamedDirId) => {
            if (renamedDirId) {
              useGraphStore.getState().selectNode(renamedDirId);
              useUiStore
                .getState()
                .expandAncestors(
                  renamedDirId,
                  useWorkspaceStore.getState().nodes,
                );
            }
          });
      },
      onWatcherStatusChanged: (status) => {
        useWorkspaceStore.getState().setWatcherStatus(status);
      },
    }).then((unlisten) => {
      if (active) {
        cleanup = unlisten;
      } else {
        unlisten();
      }
    });

    return () => {
      active = false;
      cleanup?.();
    };
  }, []);

  const performChooseWorkspace = useCallback(async () => {
    const res = await chooseWorkspace();
    if (res) {
      resetEditor();
      resetBrainstorm();
      setSubjectContextTab("details");
      seedExpandedDefaults(res.nodes);
      selectNode("root");
      resetCamera();
      syncWatcherStatus();
    }
  }, [
    chooseWorkspace,
    resetEditor,
    resetBrainstorm,
    setSubjectContextTab,
    seedExpandedDefaults,
    selectNode,
    resetCamera,
    syncWatcherStatus,
  ]);

  const handleChooseWorkspace = async () => {
    if (!requestWorkspaceSwitch()) {
      return;
    }
    if (useBrainstormStore.getState().hasUnsavedChanges()) {
      setPendingBoardNav({ kind: "switch_workspace" });
      return;
    }
    await performChooseWorkspace();
  };

  const handleRestartWatcher = useCallback(async () => {
    if (!workspace) {
      return;
    }
    try {
      const next = await restartWatcher(workspace.id);
      if (next) {
        setWatcherStatus(next);
      }
    } catch {
      // Leave current watcher banner actionable for manual Refresh.
    }
  }, [workspace, setWatcherStatus]);

  const executeSelectNode = (nodeId: string) => {
    const node = nodes.find((n) => n.id === nodeId);
    if (node?.type === "note" && workspace) {
      const editorState = useEditorStore.getState();
      const sameActiveNote =
        editorState.workspaceId === workspace.id &&
        editorState.activeRelativePath === node.relativePath &&
        editorState.status !== "idle" &&
        editorState.status !== "error";

      if (!sameActiveNote && editorState.hasUnsavedChanges()) {
        void openNote(workspace.id, node.relativePath, node.id);
        return;
      }

      selectNode(nodeId);
      expandAncestors(nodeId, nodes);
      if (!useUiStore.getState().contextOpen) {
        toggleContext();
      }
      void openNote(workspace.id, node.relativePath, node.id);
      return;
    }

    selectNode(nodeId);
    expandAncestors(nodeId, nodes);
  };

  const handleSelectNode = (nodeId: string) => {
    const node = nodes.find((n) => n.id === nodeId);
    const boardState = useBrainstormStore.getState();
    const leavingDirtyBoard =
      boardState.hasUnsavedChanges() &&
      boardState.subjectRelativePath !== null &&
      (node?.type === "note" ||
        node?.relativePath !== boardState.subjectRelativePath);

    if (leavingDirtyBoard && workspace) {
      setPendingBoardNav({
        kind: "open_note",
        workspaceId: workspace.id,
        targetRelativePath: node?.relativePath ?? "",
        targetNodeId: nodeId,
      });
      return;
    }

    executeSelectNode(nodeId);
  };

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId],
  );

  const folderNodes = useMemo(
    () => nodes.filter((n) => n.type === "semester" || n.type === "subject"),
    [nodes],
  );

  const defaultCreateFolder = useMemo(() => {
    if (!selectedNode) {
      return "";
    }
    if (selectedNode.type === "semester" || selectedNode.type === "subject") {
      return selectedNode.relativePath;
    }
    if (selectedNode.type === "note") {
      return parentDirectoryOfNote(selectedNode.relativePath);
    }
    return "";
  }, [selectedNode]);

  const openCreateModal = (overrides?: Partial<CreateModalDraft>) => {
    const targetFolder = overrides?.folderRelativePath ?? defaultCreateFolder;
    const isSaveAsRecovery = Boolean(overrides?.initialContent);
    if (!isSaveAsRecovery && !requestCreateNote(targetFolder)) {
      return;
    }
    if (
      !isSaveAsRecovery &&
      useBrainstormStore.getState().hasUnsavedChanges()
    ) {
      setPendingBoardNav({
        kind: "create_note",
        folderRelativePath: targetFolder,
      });
      return;
    }
    setCreateModal({
      open: true,
      folderRelativePath: targetFolder,
      initialTitle: overrides?.initialTitle ?? "",
      initialContent: overrides?.initialContent ?? "",
      heading: overrides?.heading ?? "New Markdown note",
    });
  };

  const handleCreateNoteSubmit = async (
    folderRelativePath: string,
    title: string,
    content: string,
  ) => {
    if (!workspace) {
      return;
    }
    const created = await createNewNote(
      workspace.id,
      folderRelativePath,
      title,
      content,
    );
    setCreateModal(CLOSED_CREATE_MODAL);
    const refreshed = await refresh();
    if (refreshed) {
      seedExpandedDefaults(refreshed.nodes);
      expandAncestors(created.nodeId, refreshed.nodes);
    }
    selectNode(created.nodeId);
    if (!useUiStore.getState().contextOpen) {
      toggleContext();
    }
  };

  const finishPendingNavigation = async (
    completed: Awaited<ReturnType<typeof saveAndExecutePending>>,
  ) => {
    if (!completed) {
      return;
    }
    if (completed.kind === "open_note") {
      selectNode(completed.targetNodeId);
      expandAncestors(completed.targetNodeId, nodes);
      if (!contextOpen) {
        toggleContext();
      }
    } else if (completed.kind === "switch_workspace") {
      await performChooseWorkspace();
    } else if (completed.kind === "create_note") {
      setCreateModal({
        open: true,
        folderRelativePath: completed.folderRelativePath,
        initialTitle: "",
        initialContent: "",
        heading: "New Markdown note",
      });
    }
  };

  const handleSaveAndContinuePending = async () => {
    if (pendingBoardNav) {
      const ok = await useBrainstormStore.getState().retrySave();
      if (!ok) {
        return;
      }
      const next = pendingBoardNav;
      setPendingBoardNav(null);
      if (next.kind === "open_note") {
        executeSelectNode(next.targetNodeId);
      } else if (next.kind === "switch_workspace") {
        await performChooseWorkspace();
      } else if (next.kind === "create_note") {
        setCreateModal({
          open: true,
          folderRelativePath: next.folderRelativePath,
          initialTitle: "",
          initialContent: "",
          heading: "New Markdown note",
        });
      }
      return;
    }
    await finishPendingNavigation(await saveAndExecutePending());
  };

  const handleDiscardAndContinuePending = async () => {
    if (pendingBoardNav) {
      const next = pendingBoardNav;
      setPendingBoardNav(null);
      resetBrainstorm();
      if (next.kind === "open_note") {
        executeSelectNode(next.targetNodeId);
      } else if (next.kind === "switch_workspace") {
        await performChooseWorkspace();
      } else if (next.kind === "create_note") {
        setCreateModal({
          open: true,
          folderRelativePath: next.folderRelativePath,
          initialTitle: "",
          initialContent: "",
          heading: "New Markdown note",
        });
      }
      return;
    }
    await finishPendingNavigation(await discardAndExecutePending());
  };

  const handleReturnToEditedNote = () => {
    if (!activeRelativePath) {
      return;
    }
    const noteNode = nodes.find(
      (n) => n.type === "note" && n.relativePath === activeRelativePath,
    );
    if (noteNode) {
      selectNode(noteNode.id);
      expandAncestors(noteNode.id, nodes);
    }
  };

  const childCount = useMemo(() => {
    if (!selectedNode) return 0;
    return nodes.filter((n) => n.parentId === selectedNode.id).length;
  }, [nodes, selectedNode]);

  const isEmptyWorkspace =
    Boolean(workspace) &&
    scanStatus === "ready" &&
    totalNotes === 0 &&
    totalFolders === 0;
  const hasGraphData =
    Boolean(workspace) && nodes.length > 0 && !isEmptyWorkspace;

  const effectiveNoteNode: GraphNode | null = useMemo(() => {
    if (!workspace) {
      return null;
    }
    if (selectedNode?.type === "note") {
      return selectedNode;
    }
    if (
      !selectedNode &&
      activeRelativePath &&
      selectedNodeId === `note:${activeRelativePath}`
    ) {
      return {
        id: selectedNodeId,
        relativePath: activeRelativePath,
        name:
          activeTitle ??
          activeRelativePath.split("/").pop()?.replace(/\.md$/i, "") ??
          "Note",
        type: "note",
        duplicateTitle: false,
      };
    }
    return null;
  }, [
    workspace,
    selectedNode,
    activeRelativePath,
    selectedNodeId,
    activeTitle,
  ]);

  const isNoteSelected = Boolean(effectiveNoteNode);

  const canHaveBrainstorm = useMemo(() => {
    if (!workspace || !selectedNode) {
      return false;
    }
    if (selectedNode.type === "subject") {
      return true;
    }
    if (selectedNode.type === "semester") {
      return !nodes.some(
        (n) =>
          n.parentId === selectedNode.id &&
          (n.type === "subject" || n.type === "semester"),
      );
    }
    return false;
  }, [workspace, selectedNode, nodes]);

  const subjectChildNotes = useMemo(() => {
    if (!selectedNode) {
      return [];
    }
    return nodes.filter(
      (n) => n.parentId === selectedNode.id && n.type === "note",
    );
  }, [nodes, selectedNode]);

  const isBoardActive = Boolean(
    canHaveBrainstorm && subjectContextTab === "brainstorm" && !isNoteSelected,
  );

  const effectiveModalPending = pendingNavigation ?? pendingBoardNav;
  const modalSourceKind: "note" | "board" = pendingNavigation
    ? "note"
    : "board";
  const modalSubjectTitle =
    brainstormSubjectPath?.split("/").pop() ?? "subject";
  const modalBoardStatus =
    brainstormStatus === "conflict"
      ? "conflict"
      : brainstormStatus === "missing"
        ? "missing"
        : brainstormStatus === "saving"
          ? "saving"
          : "dirty";

  return (
    <div className="shell-root">
      <header className="shell-header">
        <div className="shell-brand">
          <BastionMark size={18} />
          <span className="shell-wordmark">PRAESIDIUM</span>
          <span className="shell-status-pill" role="status">
            {scanStatus === "scanning"
              ? "Scanning…"
              : workspace
                ? `${workspace.name} · ${totalNotes} notes`
                : "No workspace"}
          </span>
        </div>

        <div className="shell-actions">
          {workspace && (
            <>
              <button
                type="button"
                className="shell-button"
                disabled={scanStatus === "scanning"}
                onClick={() => openCreateModal()}
              >
                New note
              </button>
              <button
                type="button"
                className="shell-button"
                disabled={scanStatus === "scanning"}
                onClick={() => void handleRefresh()}
              >
                Refresh
              </button>
            </>
          )}
          <button
            type="button"
            className="shell-button"
            aria-expanded={sidebarOpen}
            aria-controls="praesidium-sidebar"
            onClick={toggleSidebar}
          >
            {sidebarOpen ? "Hide sidebar" : "Show sidebar"}
          </button>
          <button
            type="button"
            className="shell-button"
            aria-expanded={contextOpen}
            aria-controls="praesidium-context-panel"
            onClick={toggleContext}
          >
            {contextOpen
              ? isNoteSelected
                ? "Hide editor"
                : isBoardActive
                  ? "Hide board"
                  : "Hide details"
              : isNoteSelected
                ? "Show editor"
                : isBoardActive
                  ? "Show board"
                  : "Show details"}
          </button>
        </div>
      </header>

      {error && (
        <div className="banner-bar banner-error" role="alert">
          <div>
            <strong className="error-code">{error.code}</strong>
            <span>{error.message}</span>
          </div>
          <div className="banner-actions">
            {workspace && (
              <button
                type="button"
                className="shell-button"
                onClick={() => void handleRefresh()}
              >
                Retry scan
              </button>
            )}
            <button
              type="button"
              className="shell-button"
              onClick={() => void handleChooseWorkspace()}
            >
              Choose folder
            </button>
          </div>
        </div>
      )}

      {watcherBanner && (
        <div
          className={`banner-bar ${
            watcherBanner.kind === "error" ? "banner-error" : "banner-warning"
          }`}
          role={watcherBanner.kind === "error" ? "alert" : "status"}
          data-testid="watcher-banner"
        >
          <div>
            <strong className="error-code">{watcherBanner.code}</strong>
            <span>{watcherBanner.message}</span>
          </div>
          <div className="banner-actions">
            {workspace && watcherBanner.code === "WATCHER_UNAVAILABLE" && (
              <button
                type="button"
                className="shell-button"
                onClick={() => void handleRestartWatcher()}
              >
                Retry watcher
              </button>
            )}
            <button
              type="button"
              className="shell-button"
              onClick={dismissWatcherBanner}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {warnings.length > 0 && !warningsDismissed && (
        <div className="banner-bar banner-warning" role="status">
          <div>
            <strong>Partial scan notice ({warnings.length}):</strong>{" "}
            <span>
              {warnings[0]?.message}
              {warnings[0]?.relativePath
                ? ` (${warnings[0].relativePath})`
                : ""}
              {warnings.length > 1 ? ` +${warnings.length - 1} more` : ""}
            </span>
          </div>
          <button
            type="button"
            className="shell-button"
            onClick={dismissWarnings}
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="shell-body">
        {sidebarOpen && (
          <aside
            id="praesidium-sidebar"
            className="shell-sidebar"
            aria-label="Workspace sidebar"
          >
            <section className="panel-section">
              <h2 className="section-heading">Workspace</h2>
              {workspace ? (
                <>
                  <p className="mono path-caption" title={workspace.rootPath}>
                    {workspace.name}
                  </p>
                  <p
                    className="watcher-status-line"
                    data-testid="watcher-health"
                  >
                    Live watch:{" "}
                    <span className="mono">
                      {watcherStatus?.health ?? "stopped"}
                    </span>
                  </p>
                  <button
                    type="button"
                    className="shell-button full-width"
                    disabled={scanStatus === "scanning"}
                    onClick={() => void handleChooseWorkspace()}
                  >
                    Change workspace
                  </button>
                </>
              ) : (
                <>
                  <p className="muted-copy">
                    Select a root notes folder to build the tree and knowledge
                    graph.
                  </p>
                  <button
                    type="button"
                    className="primary-button full-width"
                    disabled={
                      scanStatus === "selecting" || scanStatus === "scanning"
                    }
                    onClick={() => void handleChooseWorkspace()}
                  >
                    {scanStatus === "selecting"
                      ? "Waiting for folder…"
                      : "Choose workspace"}
                  </button>
                </>
              )}
            </section>

            {nodes.length > 0 && (
              <section className="panel-section panel-tree">
                <h2 className="section-heading">Hierarchy</h2>
                <SidebarTree
                  nodes={nodes}
                  selectedNodeId={selectedNodeId}
                  expandedIds={expandedIds}
                  onSelectNode={handleSelectNode}
                  onToggleExpand={toggleExpanded}
                />
              </section>
            )}

            <section className="panel-section">
              <h2 className="section-heading">Shortcuts</h2>
              <ul className="shortcut-list">
                {SHORTCUTS.map((item) => (
                  <li key={item.keys} className="shortcut-row">
                    <span>{item.label}</span>
                    <kbd className="keycap">{item.keys}</kbd>
                  </li>
                ))}
              </ul>
            </section>
          </aside>
        )}

        <main className="shell-canvas" aria-label="Knowledge graph canvas">
          {!workspace && (
            <div className="welcome-card">
              <EmptyWorkspaceEmblem size={88} />
              <h1 className="welcome-title">Praesidium</h1>
              <p className="welcome-copy">
                A local-first Linux workspace turning folders, Markdown notes,
                and wikilinks into a calm knowledge graph.
              </p>
              <div className="welcome-actions">
                <button
                  type="button"
                  className="primary-button"
                  disabled={
                    scanStatus === "selecting" || scanStatus === "scanning"
                  }
                  onClick={() => void handleChooseWorkspace()}
                >
                  Choose workspace
                </button>
              </div>
            </div>
          )}

          {workspace && scanStatus === "scanning" && nodes.length === 0 && (
            <div className="welcome-card" role="status">
              <h1 className="welcome-title">Scanning workspace…</h1>
              <p className="welcome-copy">
                Reading folders and Markdown files safely without modifying
                disk.
              </p>
            </div>
          )}

          {isEmptyWorkspace && (
            <div className="welcome-card">
              <EmptyWorkspaceEmblem size={80} />
              <h1 className="welcome-title">
                No Markdown notes found in this folder yet
              </h1>
              <p className="welcome-copy">
                Selected folder <span className="mono">{workspace?.name}</span>{" "}
                has no visible subfolders or `.md` notes. Choose another folder
                or add Markdown files and refresh.
              </p>
              <div className="welcome-actions row-actions">
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => openCreateModal({ folderRelativePath: "" })}
                >
                  Create first note
                </button>
                <button
                  type="button"
                  className="shell-button"
                  onClick={() => void handleChooseWorkspace()}
                >
                  Choose another folder
                </button>
                <button
                  type="button"
                  className="shell-button"
                  onClick={() => void handleRefresh()}
                >
                  Refresh
                </button>
              </div>
            </div>
          )}

          {hasGraphData && (
            <GraphCanvas
              nodes={nodes}
              edges={edges}
              selectedNodeId={selectedNodeId}
              hoveredNodeId={hoveredNodeId}
              camera={camera}
              onSelectNode={handleSelectNode}
              onHoverNode={setHoveredNode}
              onPanBy={panBy}
              onZoomBy={zoomBy}
              onResetCamera={resetCamera}
            />
          )}
        </main>

        {contextOpen && (
          <aside
            id="praesidium-context-panel"
            className={`shell-context${
              isNoteSelected
                ? " is-note-active"
                : isBoardActive
                  ? " is-board-active"
                  : ""
            }`}
            aria-label={
              isNoteSelected
                ? "Note editor panel"
                : isBoardActive
                  ? "Subject brainstorm board"
                  : "Context inspector"
            }
          >
            {effectiveNoteNode ? (
              <NotePanel
                selectedNode={effectiveNoteNode}
                nodes={nodes}
                wikilinks={wikilinks}
                onRefreshWorkspace={handleRefresh}
                onNavigateToNode={handleSelectNode}
                onSelectNodeId={(nextNodeId) => {
                  selectNode(nextNodeId);
                  expandAncestors(
                    nextNodeId,
                    useWorkspaceStore.getState().nodes,
                  );
                }}
                onCreateMissingNote={(missingTitle) =>
                  openCreateModal({ initialTitle: missingTitle })
                }
                onOpenSaveAs={(suggestedTitle, currentContent) =>
                  openCreateModal({
                    heading: "Save note as new file",
                    folderRelativePath: parentDirectoryOfNote(
                      effectiveNoteNode.relativePath,
                    ),
                    initialTitle: suggestedTitle,
                    initialContent: currentContent,
                  })
                }
              />
            ) : selectedNode ? (
              isBoardActive && workspace ? (
                <div className="subject-board-container">
                  <div className="subject-tab-bar">
                    <div
                      className="segmented-control"
                      role="tablist"
                      aria-label="Subject view mode"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={false}
                        className="segment-button"
                        onClick={() => setSubjectContextTab("details")}
                      >
                        Details
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={true}
                        className="segment-button is-active"
                        onClick={() => setSubjectContextTab("brainstorm")}
                      >
                        Brainstorm
                      </button>
                    </div>
                  </div>
                  <BrainstormBoard
                    key={`${workspace.id}:${selectedNode.relativePath}`}
                    workspaceId={workspace.id}
                    subjectNode={selectedNode}
                    folders={folderNodes}
                    onBackToDetails={() => setSubjectContextTab("details")}
                    onNotePromoted={async () => {
                      await handleRefresh({ silent: true });
                    }}
                    onOpenPromotedNote={(noteRelativePath) => {
                      const targetNodeId = `note:${noteRelativePath}`;
                      selectNode(targetNodeId);
                      expandAncestors(
                        targetNodeId,
                        useWorkspaceStore.getState().nodes,
                      );
                      if (!useUiStore.getState().contextOpen) {
                        toggleContext();
                      }
                      void openNote(
                        workspace.id,
                        noteRelativePath,
                        targetNodeId,
                      );
                    }}
                  />
                </div>
              ) : (
                <section className="panel-section">
                  {canHaveBrainstorm && (
                    <div className="subject-tab-bar-inline">
                      <div
                        className="segmented-control"
                        role="tablist"
                        aria-label="Subject view mode"
                      >
                        <button
                          type="button"
                          role="tab"
                          aria-selected={true}
                          className="segment-button is-active"
                          onClick={() => setSubjectContextTab("details")}
                        >
                          Details
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={false}
                          className="segment-button"
                          onClick={() => setSubjectContextTab("brainstorm")}
                        >
                          Brainstorm
                        </button>
                      </div>
                    </div>
                  )}
                  <h2 className="section-heading">Selected entity</h2>
                  {hasUnsavedDraft && (
                    <div className="inline-notice row-between" role="status">
                      <span>Unsaved edits in {activeTitle ?? "note"}</span>
                      <button
                        type="button"
                        className="shell-button"
                        onClick={handleReturnToEditedNote}
                      >
                        Resume note
                      </button>
                    </div>
                  )}
                  <dl className="meta-list">
                    <div className="meta-row">
                      <dt>Name</dt>
                      <dd>{selectedNode.name}</dd>
                    </div>
                    <div className="meta-row">
                      <dt>Type</dt>
                      <dd className="mono">{selectedNode.type}</dd>
                    </div>
                    <div className="meta-row">
                      <dt>Path</dt>
                      <dd className="mono">
                        {selectedNode.relativePath || "/"}
                      </dd>
                    </div>
                    <div className="meta-row">
                      <dt>Children</dt>
                      <dd className="mono">{childCount}</dd>
                    </div>
                    <div className="meta-row">
                      <dt>Modified</dt>
                      <dd>{formatModified(selectedNode.modifiedAt)}</dd>
                    </div>
                  </dl>
                  {canHaveBrainstorm && (
                    <button
                      type="button"
                      className="primary-button full-width"
                      onClick={() => setSubjectContextTab("brainstorm")}
                    >
                      Open brainstorm
                    </button>
                  )}
                  {workspace && (
                    <button
                      type="button"
                      className="shell-button full-width"
                      onClick={() =>
                        openCreateModal({
                          folderRelativePath:
                            selectedNode.type === "root"
                              ? ""
                              : selectedNode.relativePath,
                        })
                      }
                    >
                      New note in {selectedNode.name}
                    </button>
                  )}
                  {canHaveBrainstorm && subjectChildNotes.length > 0 && (
                    <div className="subject-notes-summary">
                      <h3 className="connections-subheading">
                        Notes in {selectedNode.name} ({subjectChildNotes.length}
                        )
                      </h3>
                      <ul className="connections-list">
                        {subjectChildNotes.map((noteNode) => (
                          <li key={noteNode.id} className="connections-row">
                            <button
                              type="button"
                              className="connection-link-btn"
                              onClick={() => handleSelectNode(noteNode.id)}
                            >
                              <span>{noteNode.name}</span>
                              <span className="mono connection-meta">.md</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {selectedNode.duplicateTitle && (
                    <p className="inline-notice">
                      Duplicate note title detected; identified uniquely by
                      relative path.
                    </p>
                  )}
                </section>
              )
            ) : (
              <section className="panel-section">
                <h2 className="section-heading">Shell status</h2>
                {shellState === null && (
                  <p className="muted-copy">Checking local runtime…</p>
                )}
                {shellState?.mode === "error" && (
                  <div className="error-box" role="alert">
                    <strong className="error-code">
                      {shellState.error.code}
                    </strong>
                    <p>{shellState.error.message}</p>
                  </div>
                )}
                {shellState && shellState.mode !== "error" && (
                  <dl className="meta-list">
                    <div className="meta-row">
                      <dt>Runtime</dt>
                      <dd>
                        {shellState.mode === "tauri"
                          ? "Tauri desktop"
                          : "Browser preview"}
                      </dd>
                    </div>
                    <div className="meta-row">
                      <dt>Version</dt>
                      <dd className="mono">{shellState.info.version}</dd>
                    </div>
                    <div className="meta-row">
                      <dt>Target</dt>
                      <dd className="mono">
                        {shellState.info.platform}/{shellState.info.arch}
                      </dd>
                    </div>
                    <div className="meta-row">
                      <dt>Network</dt>
                      <dd>
                        {shellState.info.offlineMode
                          ? "Offline local-first"
                          : "Online"}
                      </dd>
                    </div>
                  </dl>
                )}
              </section>
            )}

            {warnings.length > 0 && (
              <section className="panel-section">
                <h2 className="section-heading">
                  Scan warnings ({warnings.length})
                </h2>
                <ul className="warning-list">
                  {warnings.map((w, index) => (
                    <li
                      key={`${w.code}-${w.relativePath ?? index}`}
                      className="warning-item"
                    >
                      <span className="error-code">{w.code}</span>
                      <span>
                        {w.relativePath ? `${w.relativePath}: ` : ""}
                        {w.message}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </aside>
        )}
      </div>

      {createModal.open && (
        <CreateNoteModal
          folders={folderNodes}
          defaultFolderRelativePath={createModal.folderRelativePath}
          initialTitle={createModal.initialTitle}
          initialContent={createModal.initialContent}
          heading={createModal.heading}
          onCancel={() => setCreateModal(CLOSED_CREATE_MODAL)}
          onSubmit={handleCreateNoteSubmit}
        />
      )}

      <UnsavedChangesModal
        pending={effectiveModalPending}
        noteTitle={pendingNavigation ? activeTitle : modalSubjectTitle}
        editorStatus={pendingNavigation ? editorStatus : modalBoardStatus}
        sourceKind={modalSourceKind}
        onSaveAndContinue={handleSaveAndContinuePending}
        onDiscardAndContinue={handleDiscardAndContinuePending}
        onCancel={() => {
          if (pendingBoardNav) {
            setPendingBoardNav(null);
          } else {
            clearPendingNavigation();
          }
        }}
      />
    </div>
  );
}
