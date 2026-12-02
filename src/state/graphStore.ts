import { create } from "zustand";

export interface GraphCamera {
  x: number;
  y: number;
  zoom: number;
}

interface GraphStoreState {
  selectedNodeId: string | null;
  hoveredNodeId: string | null;
  focusedClusterNodeId: string | null;
  camera: GraphCamera;
  selectNode: (nodeId: string | null) => void;
  setHoveredNode: (nodeId: string | null) => void;
  focusCluster: (nodeId: string | null) => void;
  setCamera: (camera: GraphCamera) => void;
  panBy: (dx: number, dy: number) => void;
  zoomBy: (factor: number) => void;
  resetCamera: () => void;
}

const DEFAULT_CAMERA: GraphCamera = { x: 0, y: 0, zoom: 1 };

export const MIN_ZOOM = 0.35;
export const MAX_ZOOM = 2.6;

export function clampZoom(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}

export const useGraphStore = create<GraphStoreState>((set) => ({
  selectedNodeId: null,
  hoveredNodeId: null,
  focusedClusterNodeId: null,
  camera: { ...DEFAULT_CAMERA },

  selectNode: (nodeId) => set({ selectedNodeId: nodeId }),

  setHoveredNode: (nodeId) => set({ hoveredNodeId: nodeId }),

  focusCluster: (nodeId) =>
    set({
      focusedClusterNodeId: nodeId === "root" ? null : nodeId,
    }),

  setCamera: (camera) =>
    set({
      camera: {
        x: camera.x,
        y: camera.y,
        zoom: clampZoom(camera.zoom),
      },
    }),

  panBy: (dx, dy) =>
    set((state) => ({
      camera: {
        ...state.camera,
        x: state.camera.x + dx,
        y: state.camera.y + dy,
      },
    })),

  zoomBy: (factor) =>
    set((state) => ({
      camera: {
        ...state.camera,
        zoom: clampZoom(state.camera.zoom * factor),
      },
    })),

  resetCamera: () =>
    set({
      camera: { ...DEFAULT_CAMERA },
      focusedClusterNodeId: null,
    }),
}));
