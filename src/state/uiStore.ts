import { create } from "zustand";
import type { GraphNode } from "../features/workspace/types";

export type SubjectContextTab = "details" | "brainstorm";

interface UiStoreState {
  sidebarOpen: boolean;
  contextOpen: boolean;
  commandPaletteOpen: boolean;
  subjectContextTab: SubjectContextTab;
  expandedIds: Record<string, boolean>;
  warningsDismissed: boolean;
  toggleSidebar: () => void;
  toggleContext: () => void;
  openCommandPalette: () => void;
  closeCommandPalette: () => void;
  toggleCommandPalette: () => void;
  setSubjectContextTab: (tab: SubjectContextTab) => void;
  toggleExpanded: (nodeId: string) => void;
  seedExpandedDefaults: (nodes: GraphNode[]) => void;
  mergeExpandedDefaults: (nodes: GraphNode[]) => void;
  expandAncestors: (nodeId: string, nodes: GraphNode[]) => void;
  dismissWarnings: () => void;
  resetWarningsDismissed: () => void;
}

export const useUiStore = create<UiStoreState>((set) => ({
  sidebarOpen: true,
  contextOpen: true,
  commandPaletteOpen: false,
  subjectContextTab: "details",
  expandedIds: { root: true },
  warningsDismissed: false,

  toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),

  toggleContext: () => set((state) => ({ contextOpen: !state.contextOpen })),

  openCommandPalette: () => set({ commandPaletteOpen: true }),

  closeCommandPalette: () => set({ commandPaletteOpen: false }),

  toggleCommandPalette: () =>
    set((state) => ({ commandPaletteOpen: !state.commandPaletteOpen })),

  setSubjectContextTab: (tab) => set({ subjectContextTab: tab }),

  toggleExpanded: (nodeId) =>
    set((state) => ({
      expandedIds: {
        ...state.expandedIds,
        [nodeId]: !(state.expandedIds[nodeId] ?? false),
      },
    })),

  seedExpandedDefaults: (nodes) =>
    set(() => {
      const next: Record<string, boolean> = { root: true };
      for (const node of nodes) {
        if (node.type === "semester" || node.type === "subject") {
          next[node.id] = true;
        }
      }
      return { expandedIds: next, warningsDismissed: false };
    }),

  mergeExpandedDefaults: (nodes) =>
    set((state) => {
      const next: Record<string, boolean> = {
        ...state.expandedIds,
        root: true,
      };
      for (const node of nodes) {
        if (
          (node.type === "semester" || node.type === "subject") &&
          next[node.id] === undefined
        ) {
          next[node.id] = true;
        }
      }
      return { expandedIds: next };
    }),

  expandAncestors: (nodeId, nodes) =>
    set((state) => {
      const byId = new Map(nodes.map((n) => [n.id, n]));
      const next = { ...state.expandedIds };
      let current = byId.get(nodeId);
      while (current?.parentId) {
        next[current.parentId] = true;
        current = byId.get(current.parentId);
      }
      return { expandedIds: next };
    }),

  dismissWarnings: () => set({ warningsDismissed: true }),

  resetWarningsDismissed: () => set({ warningsDismissed: false }),
}));
