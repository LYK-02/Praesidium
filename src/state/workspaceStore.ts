import { create } from "zustand";
import {
  refreshWorkspace,
  selectWorkspace,
  scanWorkspace,
} from "../features/workspace/workspaceClient";
import type {
  WatcherStatusEvent,
  WorkspaceChangedEvent,
} from "../features/watcher/types";
import type {
  AppError,
  GraphEdge,
  GraphNode,
  NoteLinkItem,
  ScanWarning,
  WorkspaceDescriptor,
  WorkspaceScanResult,
} from "../features/workspace/types";

export type ScanStatus = "idle" | "selecting" | "scanning" | "ready" | "error";

export interface WatcherBannerNotice {
  code: string;
  message: string;
  kind: "warning" | "error";
}

interface WorkspaceStoreState {
  workspace: WorkspaceDescriptor | null;
  scanStatus: ScanStatus;
  nodes: GraphNode[];
  edges: GraphEdge[];
  wikilinks: NoteLinkItem[];
  warnings: ScanWarning[];
  totalFolders: number;
  totalNotes: number;
  scannedAt: number | null;
  error: AppError | null;
  scanRequestSeq: number;
  watcherStatus: WatcherStatusEvent | null;
  watcherBanner: WatcherBannerNotice | null;
  chooseWorkspace: () => Promise<WorkspaceScanResult | null>;
  refresh: (options?: {
    silent?: boolean;
  }) => Promise<WorkspaceScanResult | null>;
  loadScanResult: (result: WorkspaceScanResult) => void;
  applyWatcherEvent: (event: WorkspaceChangedEvent) => void;
  setWatcherStatus: (status: WatcherStatusEvent) => void;
  dismissWatcherBanner: () => void;
  clearError: () => void;
  reset: () => void;
}

const INITIAL_DATA = {
  workspace: null,
  scanStatus: "idle" as ScanStatus,
  nodes: [] as GraphNode[],
  edges: [] as GraphEdge[],
  wikilinks: [] as NoteLinkItem[],
  warnings: [] as ScanWarning[],
  totalFolders: 0,
  totalNotes: 0,
  scannedAt: null,
  error: null as AppError | null,
  scanRequestSeq: 0,
  watcherStatus: null as WatcherStatusEvent | null,
  watcherBanner: null as WatcherBannerNotice | null,
};

export const useWorkspaceStore = create<WorkspaceStoreState>((set, get) => ({
  ...INITIAL_DATA,

  chooseWorkspace: async () => {
    const prevStatus = get().workspace ? "ready" : "idle";
    set({ scanStatus: "selecting", error: null });

    let descriptor: WorkspaceDescriptor | null;
    try {
      descriptor = await selectWorkspace();
    } catch (err) {
      set({
        scanStatus: get().workspace ? "ready" : "error",
        error: err as AppError,
      });
      return null;
    }

    // User cancelled picker: restore prior state without reporting an error.
    if (!descriptor) {
      set({ scanStatus: prevStatus });
      return null;
    }

    const reqId = get().scanRequestSeq + 1;
    set({
      scanRequestSeq: reqId,
      scanStatus: "scanning",
      workspace: descriptor,
      error: null,
    });

    try {
      const result = await scanWorkspace(descriptor.id);
      if (get().scanRequestSeq !== reqId) {
        return null;
      }
      get().loadScanResult(result);
      return result;
    } catch (err) {
      if (get().scanRequestSeq !== reqId) {
        return null;
      }
      set({
        scanStatus: "error",
        error: err as AppError,
      });
      return null;
    }
  },

  refresh: async (options) => {
    const current = get().workspace;
    if (!current) {
      return null;
    }
    const reqId = get().scanRequestSeq + 1;
    set({
      scanRequestSeq: reqId,
      scanStatus: options?.silent ? get().scanStatus : "scanning",
      error: null,
    });

    try {
      const result = await refreshWorkspace(current.id);
      if (get().scanRequestSeq !== reqId) {
        return null;
      }
      get().loadScanResult(result);
      return result;
    } catch (err) {
      if (get().scanRequestSeq !== reqId) {
        return null;
      }
      // Keep last known good graph nodes/edges on refresh failure per ERROR_HANDLING.md.
      set({
        scanStatus: get().nodes.length > 0 ? "ready" : "error",
        error: err as AppError,
      });
      return null;
    }
  },

  loadScanResult: (result) => {
    set({
      workspace: result.workspace,
      scanStatus: "ready",
      nodes: result.nodes,
      edges: result.edges,
      wikilinks: result.wikilinks ?? [],
      warnings: result.warnings,
      totalFolders: result.totalFolders,
      totalNotes: result.totalNotes,
      scannedAt: result.scannedAt,
      error: null,
    });
  },

  applyWatcherEvent: (event) => {
    const current = get().workspace;
    if (!current || current.id !== event.workspaceId) {
      return;
    }

    if (event.workspaceMissing) {
      set({
        error: {
          code: "WORKSPACE_NOT_FOUND",
          message:
            "The active workspace directory was moved or deleted externally.",
          recoverable: true,
          action: "choose_workspace",
        },
        watcherBanner: null,
      });
      return;
    }

    if (event.scan) {
      get().loadScanResult(event.scan);
    }

    if (event.overflowRescan) {
      set({
        watcherBanner: {
          code: "WATCHER_OVERFLOW",
          message:
            "Large burst of external filesystem changes triggered a full workspace rescan.",
          kind: "warning",
        },
      });
    }
  },

  setWatcherStatus: (status) => {
    const current = get().workspace;
    if (status.workspaceId && current && status.workspaceId !== current.id) {
      return;
    }

    const prevBanner = get().watcherBanner;
    let nextBanner = prevBanner;

    if (status.health === "unavailable") {
      if (
        status.code === "WORKSPACE_NOT_FOUND" &&
        get().error?.code === "WORKSPACE_NOT_FOUND"
      ) {
        nextBanner = null;
      } else {
        nextBanner = {
          code: status.code ?? "WATCHER_UNAVAILABLE",
          message:
            status.message ??
            "Live file watcher is unavailable; use Refresh to detect external changes.",
          kind: "error",
        };
      }
    } else if (status.health === "degraded" && status.code) {
      nextBanner = {
        code: status.code,
        message:
          status.message ??
          "Filesystem watcher experienced a transient issue; rescanning.",
        kind: "warning",
      };
    } else if (
      status.health === "active" &&
      prevBanner &&
      (prevBanner.code === "WATCHER_UNAVAILABLE" ||
        prevBanner.code === "WATCHER_ERROR")
    ) {
      nextBanner = null;
    }

    set({
      watcherStatus: status,
      watcherBanner: nextBanner,
    });
  },

  dismissWatcherBanner: () => set({ watcherBanner: null }),

  clearError: () => set({ error: null }),

  reset: () => set({ ...INITIAL_DATA }),
}));
