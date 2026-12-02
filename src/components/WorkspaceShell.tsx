import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BastionMark,
  BastionWordmark,
  EmptyWorkspaceEmblem,
} from "./BrandMark";
import {
  CommandPaletteModal,
  type PaletteCommand,
} from "../features/command-palette/CommandPaletteModal";
import { ExportSubjectModal } from "../features/export/ExportSubjectModal";
import { computeStaticGraphLayout } from "../features/graph/graphLayout";
import { isTextEditingTarget } from "../features/productivity/shortcuts";
import { SidebarSearch } from "../features/search/SidebarSearch";
import { revalidateSearchTarget } from "../features/search/searchClient";
import type { SearchMatchItem } from "../features/search/types";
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
import { useGraphStore } from "../state/graphStore";
import { useSearchStore } from "../state/searchStore";
import { useUiStore } from "../state/uiStore";
import { useWorkspaceStore } from "../state/workspaceStore";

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
  const [exportSubjectTarget, setExportSubjectTarget] =
    useState<GraphNode | null>(null);
  const [pendingBoardNav, setPendingBoardNav] =
    useState<PendingNavigation | null>(null);
  const quickCaptureHandlerRef = useRef<() => void>(() => {});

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
  const focusedClusterNodeId = useGraphStore((s) => s.focusedClusterNodeId);
  const camera = useGraphStore((s) => s.camera);
  const selectNode = useGraphStore((s) => s.selectNode);
  const setHoveredNode = useGraphStore((s) => s.setHoveredNode);
  const focusCluster = useGraphStore((s) => s.focusCluster);
  const setCamera = useGraphStore((s) => s.setCamera);
  const panBy = useGraphStore((s) => s.panBy);
  const zoomBy = useGraphStore((s) => s.zoomBy);
  const resetCamera = useGraphStore((s) => s.resetCamera);

  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const contextOpen = useUiStore((s) => s.contextOpen);
  const commandPaletteOpen = useUiStore((s) => s.commandPaletteOpen);
  const subjectContextTab = useUiStore((s) => s.subjectContextTab);
  const expandedIds = useUiStore((s) => s.expandedIds);
  const warningsDismissed = useUiStore((s) => s.warningsDismissed);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const toggleContext = useUiStore((s) => s.toggleContext);
  const closeCommandPalette = useUiStore((s) => s.closeCommandPalette);
  const toggleCommandPalette = useUiStore((s) => s.toggleCommandPalette);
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
      const hasModifier = event.ctrlKey || event.metaKey;
      if (!hasModifier) {
        return;
      }
      const key = event.key.toLowerCase();

      if (key === "s") {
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
        return;
      }

      if (event.altKey || event.shiftKey || isTextEditingTarget(event.target)) {
        return;
      }

      const blockingModalOpen =
        createModal.open ||
        Boolean(exportSubjectTarget) ||
        Boolean(pendingNavigation) ||
        Boolean(pendingBoardNav);

      if (key === "k" && !blockingModalOpen) {
        event.preventDefault();
        toggleCommandPalette();
        return;
      }

      if (
        key === "n" &&
        !blockingModalOpen &&
        !useUiStore.getState().commandPaletteOpen &&
        useWorkspaceStore.getState().workspace
      ) {
        event.preventDefault();
        quickCaptureHandlerRef.current();
      }
    };
    window.addEventListener("keydown", onWindowKeyDown);
    return () => window.removeEventListener("keydown", onWindowKeyDown);
  }, [
    handleRefresh,
    createModal.open,
    exportSubjectTarget,
    pendingNavigation,
    pendingBoardNav,
    toggleCommandPalette,
  ]);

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
      useSearchStore.getState().reset();
      setExportSubjectTarget(null);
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

  const defaultQuickCaptureFolder = useMemo(() => {
    if (defaultCreateFolder) {
      return defaultCreateFolder;
    }
    const firstSubject = [...folderNodes]
      .filter((n) => n.type === "subject")
      .sort((a, b) => a.relativePath.localeCompare(b.relativePath))[0];
    if (firstSubject) {
      return firstSubject.relativePath;
    }
    const firstFolder = [...folderNodes].sort((a, b) =>
      a.relativePath.localeCompare(b.relativePath),
    )[0];
    return firstFolder?.relativePath ?? "";
  }, [defaultCreateFolder, folderNodes]);

  const openCreateModal = useCallback(
    (overrides?: Partial<CreateModalDraft>) => {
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
    },
    [defaultCreateFolder, requestCreateNote],
  );

  const openQuickCaptureModal = useCallback(() => {
    openCreateModal({
      heading: "Quick capture note",
      folderRelativePath: defaultQuickCaptureFolder,
    });
  }, [openCreateModal, defaultQuickCaptureFolder]);

  useEffect(() => {
    quickCaptureHandlerRef.current = openQuickCaptureModal;
  }, [openQuickCaptureModal]);

  const focusCameraOnNode = useCallback(
    (nodeId: string) => {
      const currentNodes = useWorkspaceStore.getState().nodes;
      const currentEdges = useWorkspaceStore.getState().edges;
      const layout = computeStaticGraphLayout(currentNodes, currentEdges);
      const pos = layout.nodes.find((n) => n.id === nodeId);
      if (!pos) {
        return;
      }
      const nextZoom = Math.max(useGraphStore.getState().camera.zoom, 1.15);
      setCamera({
        x: -pos.x * nextZoom,
        y: -pos.y * nextZoom,
        zoom: nextZoom,
      });
    },
    [setCamera],
  );

  const handleSelectSearchMatch = async (item: SearchMatchItem) => {
    if (!workspace) {
      return;
    }
    try {
      const check = await revalidateSearchTarget(
        workspace.id,
        item.relativePath,
      );
      if (!check.exists || !check.nodeId) {
        const notice = `Search target "${item.title}" no longer exists on disk. Workspace refreshed.`;
        useSearchStore.getState().setStaleNotice(notice);
        await handleRefresh({ silent: true });
        const activeQuery = useSearchStore.getState().query.trim();
        if (activeQuery) {
          await useSearchStore.getState().runSearch(workspace.id, activeQuery);
          useSearchStore.getState().setStaleNotice(notice);
        }
        return;
      }

      if (
        !useWorkspaceStore.getState().nodes.some((n) => n.id === check.nodeId)
      ) {
        await handleRefresh({ silent: true });
      }
      useSearchStore.getState().setStaleNotice(null);
      handleSelectNode(check.nodeId);
      focusCameraOnNode(check.nodeId);
    } catch (err) {
      const appErr = err as { message?: string };
      useSearchStore
        .getState()
        .setStaleNotice(
          appErr?.message ?? "Unable to open search result on disk.",
        );
    }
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
    focusCameraOnNode(created.nodeId);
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

  const paletteCommands: PaletteCommand[] = (() => {
    const cmds: PaletteCommand[] = [];
    if (workspace && scanStatus !== "scanning") {
      cmds.push({
        id: "cmd:quick-capture",
        label: "Quick capture note",
        detail: "Create a Markdown note in a chosen subject",
        shortcut: "Ctrl+N",
        group: "command",
        onExecute: openQuickCaptureModal,
      });
      cmds.push({
        id: "cmd:search-sidebar",
        label: "Search notes in sidebar",
        detail: "Jump cursor to local workspace search",
        group: "command",
        onExecute: () => {
          if (!useUiStore.getState().sidebarOpen) {
            toggleSidebar();
          }
          window.requestAnimationFrame(() => {
            document.getElementById("praesidium-sidebar-search")?.focus();
          });
        },
      });
    }
    if (workspace && canHaveBrainstorm && selectedNode) {
      cmds.push({
        id: "cmd:open-brainstorm",
        label: `Open brainstorm board (${selectedNode.name})`,
        detail: selectedNode.relativePath,
        group: "command",
        onExecute: () => {
          setSubjectContextTab("brainstorm");
          if (!useUiStore.getState().contextOpen) {
            toggleContext();
          }
        },
      });
      cmds.push({
        id: "cmd:export-subject",
        label: `Export subject as Markdown (${selectedNode.name})`,
        detail: selectedNode.relativePath,
        group: "command",
        onExecute: () => setExportSubjectTarget(selectedNode),
      });
    }
    if (
      hasGraphData &&
      selectedNode &&
      selectedNode.id !== "root" &&
      focusedClusterNodeId !== selectedNode.id
    ) {
      cmds.push({
        id: "cmd:focus-cluster",
        label: `Focus graph cluster (${selectedNode.name})`,
        detail: "Emphasize subtree and connected wikilinks",
        group: "command",
        onExecute: () => {
          focusCluster(selectedNode.id);
          focusCameraOnNode(selectedNode.id);
        },
      });
    }
    if (hasGraphData && focusedClusterNodeId) {
      cmds.push({
        id: "cmd:clear-focus-cluster",
        label: "Show all graph nodes",
        detail: "Clear cluster focus filter",
        group: "command",
        onExecute: () => focusCluster(null),
      });
    }
    if (workspace && selectedNodeId !== "root") {
      cmds.push({
        id: "cmd:go-root",
        label: "Go to workspace root",
        detail: workspace.name,
        group: "command",
        onExecute: () => {
          handleSelectNode("root");
          resetCamera();
        },
      });
    }
    if (hasGraphData) {
      cmds.push({
        id: "cmd:reset-view",
        label: "Reset graph view",
        detail: "Restore default zoom, pan, and cluster focus",
        group: "command",
        onExecute: resetCamera,
      });
    }
    if (workspace && scanStatus !== "scanning") {
      cmds.push({
        id: "cmd:refresh-workspace",
        label: "Refresh workspace",
        detail: "Rescan folders, notes, and wikilinks",
        group: "command",
        onExecute: () => void handleRefresh(),
      });
    }
    if (
      workspace &&
      activeRelativePath &&
      editorBuffer !== savedContent &&
      editorStatus !== "saving" &&
      editorStatus !== "conflict" &&
      editorStatus !== "missing"
    ) {
      cmds.push({
        id: "cmd:save-note",
        label: `Save current note (${activeTitle ?? activeRelativePath})`,
        detail: activeRelativePath,
        shortcut: "Ctrl+S",
        group: "command",
        onExecute: () => {
          void useEditorStore
            .getState()
            .saveNote()
            .then((ok) => {
              if (ok) {
                void handleRefresh({ silent: true });
              }
            });
        },
      });
    }
    if (workspace && isNoteSelected) {
      cmds.push({
        id: "cmd:toggle-preview",
        label: "Toggle note preview",
        detail: "Switch between Markdown editor and preview",
        group: "command",
        onExecute: () => {
          const ed = useEditorStore.getState();
          ed.setViewMode(ed.viewMode === "preview" ? "edit" : "preview");
        },
      });
    }
    cmds.push({
      id: "cmd:toggle-sidebar",
      label: sidebarOpen ? "Hide sidebar" : "Show sidebar",
      group: "command",
      onExecute: toggleSidebar,
    });
    cmds.push({
      id: "cmd:toggle-context",
      label: contextOpen ? "Hide context panel" : "Show context panel",
      group: "command",
      onExecute: toggleContext,
    });
    if (scanStatus !== "selecting" && scanStatus !== "scanning") {
      cmds.push({
        id: "cmd:choose-workspace",
        label: workspace ? "Change workspace folder" : "Choose workspace",
        group: "command",
        onExecute: () => void handleChooseWorkspace(),
      });
    }
    return cmds;
  })();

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
          <span className="shell-wordmark">
            <BastionWordmark className="shell-wordmark-svg" />
          </span>
          <span className="shell-workspace-meta" role="status">
            {scanStatus === "scanning"
              ? "Scanning…"
              : workspace
                ? `${workspace.name} · ${totalNotes} notes`
                : "No workspace"}
          </span>
        </div>

        <div className="shell-actions">
          <button
            type="button"
            className="shell-button"
            title="Command palette (Ctrl+K)"
            onClick={toggleCommandPalette}
          >
            Commands
          </button>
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
                    <span
                      className={`live-watch-dot is-${watcherStatus?.health ?? "stopped"}`}
                      aria-hidden="true"
                    />
                    <span>Live watch: </span>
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
                    Select a root notes folder to build the workspace tree and
                    graph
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

            {workspace && (
              <SidebarSearch
                workspaceId={workspace.id}
                onSelectMatch={handleSelectSearchMatch}
              />
            )}

            {nodes.length > 0 && (
              <section className="panel-section panel-tree">
                <div className="row-between">
                  <h2 className="section-heading">Hierarchy</h2>
                  <span className="search-summary mono">
                    {totalNotes} {totalNotes === 1 ? "note" : "notes"}
                  </span>
                </div>
                <SidebarTree
                  nodes={nodes}
                  selectedNodeId={selectedNodeId}
                  expandedIds={expandedIds}
                  onSelectNode={handleSelectNode}
                  onToggleExpand={toggleExpanded}
                />
              </section>
            )}

            <section className="panel-section panel-shortcuts-footer">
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
                Local-first Markdown notes, brainstorm boards, and wikilinks
                mapped into one knowledge graph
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
                Reading folders and Markdown files safely from disk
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
              focusedClusterNodeId={focusedClusterNodeId}
              camera={camera}
              onSelectNode={handleSelectNode}
              onHoverNode={setHoveredNode}
              onPanBy={panBy}
              onZoomBy={zoomBy}
              onResetCamera={resetCamera}
              onFocusCluster={(nodeId) => {
                focusCluster(nodeId);
                focusCameraOnNode(nodeId);
              }}
              onClearFocusCluster={() => focusCluster(null)}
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
                    <>
                      <button
                        type="button"
                        className="primary-button full-width"
                        onClick={() => setSubjectContextTab("brainstorm")}
                      >
                        Open brainstorm
                      </button>
                      <button
                        type="button"
                        className="shell-button full-width"
                        onClick={() => setExportSubjectTarget(selectedNode)}
                      >
                        Export subject
                      </button>
                    </>
                  )}
                  {selectedNode.id !== "root" && (
                    <button
                      type="button"
                      className="shell-button full-width"
                      onClick={() => {
                        if (focusedClusterNodeId === selectedNode.id) {
                          focusCluster(null);
                        } else {
                          focusCluster(selectedNode.id);
                          focusCameraOnNode(selectedNode.id);
                        }
                      }}
                    >
                      {focusedClusterNodeId === selectedNode.id
                        ? "Show all graph nodes"
                        : "Focus graph cluster"}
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

      {exportSubjectTarget && workspace && (
        <ExportSubjectModal
          key={`${workspace.id}:${exportSubjectTarget.relativePath}`}
          open={Boolean(exportSubjectTarget)}
          workspaceId={workspace.id}
          subjectNode={exportSubjectTarget}
          onClose={() => setExportSubjectTarget(null)}
        />
      )}

      {commandPaletteOpen && (
        <CommandPaletteModal
          open={commandPaletteOpen}
          commands={paletteCommands}
          nodes={nodes}
          hasWorkspace={Boolean(workspace)}
          onClose={closeCommandPalette}
          onSelectNode={(nodeId) => {
            handleSelectNode(nodeId);
            focusCameraOnNode(nodeId);
          }}
          onSearchNotesQuery={(nextQuery) => {
            if (!workspace) {
              return;
            }
            if (!useUiStore.getState().sidebarOpen) {
              toggleSidebar();
            }
            useSearchStore.getState().setQuery(nextQuery);
            void useSearchStore.getState().runSearch(workspace.id, nextQuery);
            window.requestAnimationFrame(() => {
              document.getElementById("praesidium-sidebar-search")?.focus();
            });
          }}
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
