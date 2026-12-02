import { useEffect, useMemo, useRef, useState } from "react";
import { Application, Container, Graphics, Text, TextStyle } from "pixi.js";
import { MinusIcon, PlusIcon } from "../../components/BrandMark";
import type { GraphCamera } from "../../state/graphStore";
import type { GraphEdge, GraphNode, NodeType } from "../workspace/types";
import {
  computeStaticGraphLayout,
  type PositionedEdge,
  type PositionedNode,
} from "./graphLayout";

interface GraphCanvasProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  selectedNodeId: string | null;
  hoveredNodeId: string | null;
  focusedClusterNodeId?: string | null;
  camera: GraphCamera;
  onSelectNode: (nodeId: string) => void;
  onHoverNode: (nodeId: string | null) => void;
  onPanBy: (dx: number, dy: number) => void;
  onZoomBy: (factor: number) => void;
  onResetCamera: () => void;
  onFocusCluster?: (nodeId: string) => void;
  onClearFocusCluster?: () => void;
}

function computeClusterMembers(
  focusedId: string | null,
  nodes: GraphNode[],
  edges: GraphEdge[],
): Set<string> | null {
  if (!focusedId) {
    return null;
  }
  const byId = new Map(nodes.map((n) => [n.id, n]));
  if (!byId.has(focusedId)) {
    return null;
  }

  const subtree = new Set<string>([focusedId]);
  const childrenByParent = new Map<string, string[]>();
  for (const node of nodes) {
    if (node.parentId) {
      const list = childrenByParent.get(node.parentId) ?? [];
      list.push(node.id);
      childrenByParent.set(node.parentId, list);
    }
  }

  const queue = [focusedId];
  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) continue;
    for (const childId of childrenByParent.get(current) ?? []) {
      if (!subtree.has(childId)) {
        subtree.add(childId);
        queue.push(childId);
      }
    }
  }

  const members = new Set<string>(subtree);
  let ancestor = byId.get(focusedId)?.parentId;
  while (ancestor) {
    members.add(ancestor);
    ancestor = byId.get(ancestor)?.parentId;
  }

  for (const edge of edges) {
    if (edge.type === "wikilink") {
      if (subtree.has(edge.sourceId)) {
        members.add(edge.targetId);
      } else if (subtree.has(edge.targetId)) {
        members.add(edge.sourceId);
      }
    }
  }

  return members;
}

const LOD_NOTE_LABEL_NODE_THRESHOLD = 180;
const LOD_NOTE_LABEL_MIN_ZOOM = 0.85;

function shouldShowNodeLabel(
  node: GraphNode,
  nodeCount: number,
  zoom: number,
  isSelected: boolean,
  isHovered: boolean,
  clusterMembers: Set<string> | null,
): boolean {
  if (nodeCount <= LOD_NOTE_LABEL_NODE_THRESHOLD) {
    return true;
  }
  if (zoom >= LOD_NOTE_LABEL_MIN_ZOOM || node.type !== "note") {
    return true;
  }
  return isSelected || isHovered || Boolean(clusterMembers?.has(node.id));
}

const NODE_COLORS: Record<NodeType, number> = {
  root: 0xececf0,
  semester: 0xc9c9d0,
  subject: 0x8a8a93,
  note: 0x4a4a52,
};

const NODE_HEX: Record<NodeType, string> = {
  root: "#ececf0",
  semester: "#c9c9d0",
  subject: "#8a8a93",
  note: "#4a4a52",
};

const BG_HEX = 0x0a0a0b;
const SURFACE_HEX = 0x121214;
const BORDER_HEX = 0x26262a;
const ACCENT_HEX = 0x9db4ff;
const TEXT_HEX = 0xececf0;
const GREY_HEX = 0x8a8a93;

/**
 * Interactive graph surface backed by PixiJS v8 + settled d3-force layout,
 * with a non-crashing SVG fallback when WebGL/WebGPU is unavailable (EDGE_CASES E-29).
 */
export function GraphCanvas({
  nodes,
  edges,
  selectedNodeId,
  hoveredNodeId,
  focusedClusterNodeId = null,
  camera,
  onSelectNode,
  onHoverNode,
  onPanBy,
  onZoomBy,
  onResetCamera,
  onFocusCluster,
  onClearFocusCluster,
}: GraphCanvasProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<Container | null>(null);
  const nodeVisualsRef = useRef<
    Map<string, { container: Container; circle: Graphics; label: Text }>
  >(new Map());
  const edgeGraphicsRef = useRef<Graphics | null>(null);
  const appRef = useRef<Application | null>(null);
  const [fallbackMode, setFallbackMode] = useState(false);
  const [viewport, setViewport] = useState({ width: 720, height: 520 });
  const dragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });

  const layout = useMemo(
    () => computeStaticGraphLayout(nodes, edges),
    [nodes, edges],
  );

  const clusterMembers = useMemo(
    () => computeClusterMembers(focusedClusterNodeId, nodes, edges),
    [focusedClusterNodeId, nodes, edges],
  );

  const focusedClusterNode = useMemo(
    () =>
      focusedClusterNodeId
        ? (nodes.find((n) => n.id === focusedClusterNodeId) ?? null)
        : null,
    [focusedClusterNodeId, nodes],
  );

  const callbacksRef = useRef({ onSelectNode, onHoverNode });

  useEffect(() => {
    callbacksRef.current = { onSelectNode, onHoverNode };
  }, [onSelectNode, onHoverNode]);

  // Initialize PixiJS application once; fall back cleanly to SVG if renderer init fails.
  useEffect(() => {
    const containerEl = hostRef.current;
    const visualsMap = nodeVisualsRef.current;
    if (!containerEl || fallbackMode) {
      return;
    }

    let disposed = false;
    const app = new Application();
    const initPromise = app
      .init({
        background: BG_HEX,
        antialias: true,
        resizeTo: containerEl,
        resolution:
          typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1,
        autoDensity: true,
      })
      .then(() => {
        if (disposed) {
          app.destroy(
            { removeView: true, releaseGlobalResources: true },
            { children: true },
          );
          return;
        }
        appRef.current = app;
        app.canvas.style.display = "block";
        app.canvas.style.width = "100%";
        app.canvas.style.height = "100%";
        containerEl.innerHTML = "";
        containerEl.appendChild(app.canvas);

        const world = new Container();
        worldRef.current = world;
        app.stage.addChild(world);

        const edgeGfx = new Graphics();
        edgeGraphicsRef.current = edgeGfx;
        world.addChild(edgeGfx);

        setViewport({
          width: containerEl.clientWidth || 720,
          height: containerEl.clientHeight || 520,
        });
      })
      .catch(() => {
        if (!disposed) {
          setFallbackMode(true);
        }
      });

    const resizeObserver =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver((entries) => {
            const entry = entries[0];
            if (entry) {
              setViewport({
                width: entry.contentRect.width || 720,
                height: entry.contentRect.height || 520,
              });
            }
          })
        : null;
    resizeObserver?.observe(containerEl);

    return () => {
      disposed = true;
      resizeObserver?.disconnect();
      worldRef.current = null;
      edgeGraphicsRef.current = null;
      visualsMap.clear();
      void initPromise.finally(() => {
        if (appRef.current) {
          appRef.current.destroy(
            { removeView: true, releaseGlobalResources: true },
            { children: true },
          );
          appRef.current = null;
        }
      });
    };
  }, [fallbackMode]);

  // Build PixiJS display objects only when the workspace layout changes.
  useEffect(() => {
    const world = worldRef.current;
    const edgeGfx = edgeGraphicsRef.current;
    if (!world || !edgeGfx || fallbackMode) {
      return;
    }

    for (const entry of nodeVisualsRef.current.values()) {
      world.removeChild(entry.container);
      entry.container.destroy({ children: true });
    }
    nodeVisualsRef.current.clear();

    const labelStyle = new TextStyle({
      fontFamily: "Inter, system-ui, sans-serif",
      fontSize: 12,
      fill: GREY_HEX,
    });

    for (const node of layout.nodes) {
      const nodeGroup = new Container();
      nodeGroup.position.set(node.x, node.y);
      nodeGroup.eventMode = "static";
      nodeGroup.cursor = "pointer";

      const circle = new Graphics();
      const label = new Text({ text: node.name, style: labelStyle.clone() });
      label.anchor.set(0.5, 0);
      label.position.set(0, node.radius + 6);

      nodeGroup.on("pointertap", (evt) => {
        evt.stopPropagation();
        callbacksRef.current.onSelectNode(node.id);
      });
      nodeGroup.on("pointerover", () =>
        callbacksRef.current.onHoverNode(node.id),
      );
      nodeGroup.on("pointerout", () => callbacksRef.current.onHoverNode(null));

      nodeGroup.addChild(circle);
      nodeGroup.addChild(label);
      world.addChild(nodeGroup);
      nodeVisualsRef.current.set(node.id, {
        container: nodeGroup,
        circle,
        label,
      });
    }
  }, [layout, fallbackMode]);

  // Update visual selection/hover styling and camera transform without rebuilding scene graph.
  useEffect(() => {
    const world = worldRef.current;
    const edgeGfx = edgeGraphicsRef.current;
    if (!world || !edgeGfx || fallbackMode) {
      return;
    }

    world.position.set(
      viewport.width / 2 + camera.x,
      viewport.height / 2 + camera.y,
    );
    world.scale.set(camera.zoom);

    const activeFocusId = hoveredNodeId ?? selectedNodeId;
    const activeNeighbors = activeFocusId
      ? layout.neighborsById.get(activeFocusId)
      : undefined;
    const useClusterFilter = Boolean(clusterMembers && !hoveredNodeId);

    edgeGfx.clear();
    for (const edge of layout.edges) {
      const highlighted = useClusterFilter
        ? Boolean(
            clusterMembers?.has(edge.sourceId) &&
            clusterMembers.has(edge.targetId),
          )
        : activeFocusId !== null &&
          (edge.sourceId === activeFocusId || edge.targetId === activeFocusId);
      const dimmed = useClusterFilter
        ? !highlighted
        : activeFocusId !== null && !highlighted;
      const isWikilink = edge.type === "wikilink";
      const strokeColor = isWikilink
        ? highlighted
          ? ACCENT_HEX
          : 0x5c6d96
        : highlighted
          ? 0xc9c9d0
          : BORDER_HEX;
      const alpha = dimmed
        ? useClusterFilter
          ? 0.14
          : 0.3
        : highlighted
          ? 0.95
          : isWikilink
            ? 0.8
            : 0.72;
      const width = isWikilink ? 1.8 : 1.25;

      if (isWikilink) {
        const dx = edge.x2 - edge.x1;
        const dy = edge.y2 - edge.y1;
        const len = Math.hypot(dx, dy);
        if (len > 1) {
          const step = 7;
          const gap = 4;
          const ux = dx / len;
          const uy = dy / len;
          for (let d = 0; d < len; d += step + gap) {
            const end = Math.min(len, d + step);
            edgeGfx
              .moveTo(edge.x1 + ux * d, edge.y1 + uy * d)
              .lineTo(edge.x1 + ux * end, edge.y1 + uy * end)
              .stroke({ width, color: strokeColor, alpha });
          }
        }
      } else {
        edgeGfx.moveTo(edge.x1, edge.y1).lineTo(edge.x2, edge.y2).stroke({
          width,
          color: strokeColor,
          alpha,
        });
      }
    }

    for (const node of layout.nodes) {
      const vis = nodeVisualsRef.current.get(node.id);
      if (!vis) continue;
      const isSelected = node.id === selectedNodeId;
      const isHovered = node.id === hoveredNodeId;
      const isNeighbor = useClusterFilter
        ? Boolean(clusterMembers?.has(node.id))
        : activeNeighbors
          ? activeNeighbors.has(node.id)
          : true;
      const dimmed = useClusterFilter
        ? !isNeighbor
        : activeFocusId !== null && !isNeighbor;

      vis.circle.clear();
      if (isSelected) {
        vis.circle
          .circle(0, 0, node.radius + 5)
          .fill({ color: ACCENT_HEX, alpha: 0.16 });
      }
      vis.circle
        .circle(0, 0, node.radius)
        .fill({
          color: NODE_COLORS[node.type],
          alpha: dimmed ? (useClusterFilter ? 0.2 : 0.45) : 1,
        })
        .stroke({
          width: isSelected || isHovered ? 2 : 1.2,
          color: isSelected || isHovered ? ACCENT_HEX : SURFACE_HEX,
          alpha: dimmed ? (useClusterFilter ? 0.25 : 0.55) : 1,
        });

      vis.label.visible = shouldShowNodeLabel(
        node,
        layout.nodes.length,
        camera.zoom,
        isSelected,
        isHovered,
        clusterMembers,
      );
      vis.label.style.fill = isSelected || isHovered ? TEXT_HEX : GREY_HEX;
      vis.label.alpha = dimmed ? (useClusterFilter ? 0.24 : 0.55) : 1;
    }
  }, [
    layout,
    selectedNodeId,
    hoveredNodeId,
    clusterMembers,
    camera,
    viewport,
    fallbackMode,
  ]);

  const activeFocusId = hoveredNodeId ?? selectedNodeId;
  const activeNeighbors = activeFocusId
    ? layout.neighborsById.get(activeFocusId)
    : undefined;
  const useClusterFilter = Boolean(clusterMembers && !hoveredNodeId);

  return (
    <div className="graph-stage">
      <div className="graph-toolbar" role="toolbar" aria-label="Graph controls">
        {focusedClusterNode && (
          <>
            <span className="graph-focus-indicator mono">
              <span className="graph-focus-dot" aria-hidden="true" />
              <span>Focus: {focusedClusterNode.name}</span>
            </span>
            {onClearFocusCluster && (
              <button
                type="button"
                className="shell-button"
                onClick={onClearFocusCluster}
              >
                Show all
              </button>
            )}
          </>
        )}
        {!focusedClusterNode &&
          selectedNodeId &&
          selectedNodeId !== "root" &&
          onFocusCluster && (
            <button
              type="button"
              className="shell-button"
              onClick={() => onFocusCluster(selectedNodeId)}
            >
              Focus cluster
            </button>
          )}
        <button
          type="button"
          className="shell-button graph-toolbar-icon-btn"
          onClick={() => onZoomBy(1 / 1.18)}
          aria-label="Zoom out"
        >
          <MinusIcon size={14} />
        </button>
        <span className="graph-zoom-readout" aria-label="Zoom level">
          {Math.round(camera.zoom * 100)}%
        </span>
        <button
          type="button"
          className="shell-button graph-toolbar-icon-btn"
          onClick={() => onZoomBy(1.18)}
          aria-label="Zoom in"
        >
          <PlusIcon size={14} />
        </button>
        <button type="button" className="shell-button" onClick={onResetCamera}>
          Reset view
        </button>
      </div>

      {!fallbackMode ? (
        <div
          ref={hostRef}
          className="graph-pixi-host"
          data-testid="graph-pixi-host"
          onPointerDown={(e) => {
            dragRef.current = {
              active: true,
              lastX: e.clientX,
              lastY: e.clientY,
            };
          }}
          onPointerMove={(e) => {
            if (!dragRef.current.active) return;
            const dx = e.clientX - dragRef.current.lastX;
            const dy = e.clientY - dragRef.current.lastY;
            dragRef.current.lastX = e.clientX;
            dragRef.current.lastY = e.clientY;
            onPanBy(dx, dy);
          }}
          onPointerUp={() => {
            dragRef.current.active = false;
          }}
          onPointerLeave={() => {
            dragRef.current.active = false;
          }}
          onWheel={(e) => {
            e.preventDefault();
            onZoomBy(e.deltaY < 0 ? 1.1 : 1 / 1.1);
          }}
        />
      ) : (
        <div className="graph-fallback-host" data-testid="graph-fallback-host">
          <svg
            className="graph-fallback-svg"
            viewBox={`${-viewport.width / 2} ${-viewport.height / 2} ${viewport.width} ${viewport.height}`}
            role="img"
            aria-label="Workspace knowledge graph"
          >
            <g
              transform={`translate(${camera.x} ${camera.y}) scale(${camera.zoom})`}
            >
              {layout.edges.map((edge: PositionedEdge) => {
                const highlighted = useClusterFilter
                  ? Boolean(
                      clusterMembers?.has(edge.sourceId) &&
                      clusterMembers.has(edge.targetId),
                    )
                  : activeFocusId !== null &&
                    (edge.sourceId === activeFocusId ||
                      edge.targetId === activeFocusId);
                return (
                  <line
                    key={edge.id}
                    data-edge-type={edge.type}
                    x1={edge.x1}
                    y1={edge.y1}
                    x2={edge.x2}
                    y2={edge.y2}
                    stroke={
                      edge.type === "wikilink"
                        ? highlighted
                          ? "#9db4ff"
                          : "#697aa6"
                        : highlighted
                          ? "#c9c9d0"
                          : "#26262a"
                    }
                    strokeWidth={edge.type === "wikilink" ? 2 : 1.25}
                    strokeDasharray={
                      edge.type === "wikilink" ? "4 3" : undefined
                    }
                    opacity={
                      useClusterFilter
                        ? highlighted
                          ? 0.95
                          : 0.16
                        : activeFocusId && !highlighted
                          ? 0.35
                          : 0.9
                    }
                  />
                );
              })}

              {layout.nodes.map((node: PositionedNode) => {
                const isSelected = node.id === selectedNodeId;
                const isNeighbor = useClusterFilter
                  ? Boolean(clusterMembers?.has(node.id))
                  : activeNeighbors
                    ? activeNeighbors.has(node.id)
                    : true;
                return (
                  <g
                    key={node.id}
                    transform={`translate(${node.x} ${node.y})`}
                    opacity={
                      useClusterFilter
                        ? isNeighbor
                          ? 1
                          : 0.2
                        : activeFocusId && !isNeighbor
                          ? 0.5
                          : 1
                    }
                  >
                    <circle
                      r={node.radius}
                      fill={NODE_HEX[node.type]}
                      stroke={isSelected ? "#9db4ff" : "#121214"}
                      strokeWidth={isSelected ? 2.5 : 1.5}
                      style={{ cursor: "pointer" }}
                      tabIndex={0}
                      role="button"
                      aria-label={`Select ${node.type} ${node.name}`}
                      onClick={() => onSelectNode(node.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onSelectNode(node.id);
                        }
                      }}
                    />
                    {shouldShowNodeLabel(
                      node,
                      layout.nodes.length,
                      camera.zoom,
                      isSelected,
                      false,
                      clusterMembers,
                    ) && (
                      <text
                        y={node.radius + 14}
                        textAnchor="middle"
                        fill={isSelected ? "#ececf0" : "#8a8a93"}
                        fontSize="11"
                      >
                        {node.name}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          </svg>
        </div>
      )}
    </div>
  );
}
