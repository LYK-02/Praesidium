import { create } from "zustand";
import {
  refreshWorkspace,
  selectWorkspace,
  scanWorkspace,
} from "../features/workspace/workspaceClient";
import type {
  AppError,
  GraphEdge,
  GraphNode,
  ScanWarning,
  WorkspaceDescriptor,
  WorkspaceScanResult,
} from "../features/workspace/types";

export type ScanStatus = "idle" | "selecting" | "scanning" | "ready" | "error";

interface WorkspaceStoreState {
  workspace: WorkspaceDescriptor | null;
  scanStatus: ScanStatus;
  nodes: GraphNode[];
  edges: GraphEdge[];
  warnings: ScanWarning[];
  totalFolders: number;
  totalNotes: number;
  scannedAt: number | null;
  error: AppError | null;
  scanRequestSeq: number;
  chooseWorkspace: () => Promise<WorkspaceScanResult | null>;
  refresh: () => Promise<WorkspaceScanResult | null>;
  loadScanResult: (result: WorkspaceScanResult) => void;
  clearError: () => void;
  reset: () => void;
}

const INITIAL_DATA = {
  workspace: null,
  scanStatus: "idle" as ScanStatus,
  nodes: [] as GraphNode[],
  edges: [] as GraphEdge[],
  warnings: [] as ScanWarning[],
  totalFolders: 0,
  totalNotes: 0,
  scannedAt: null,
  error: null as AppError | null,
  scanRequestSeq: 0,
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

  refresh: async () => {
    const current = get().workspace;
    if (!current) {
      return null;
    }
    const reqId = get().scanRequestSeq + 1;
    set({ scanRequestSeq: reqId, scanStatus: "scanning", error: null });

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
      warnings: result.warnings,
      totalFolders: result.totalFolders,
      totalNotes: result.totalNotes,
      scannedAt: result.scannedAt,
      error: null,
    });
  },

  clearError: () => set({ error: null }),

  reset: () => set({ ...INITIAL_DATA }),
}));
