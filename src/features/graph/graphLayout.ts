import {
  forceCenter,
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  type SimulationLinkDatum,
  type SimulationNodeDatum,
} from "d3-force";
import type {
  EdgeType,
  GraphEdge,
  GraphNode,
  NodeType,
} from "../workspace/types";

export interface PositionedNode extends GraphNode {
  x: number;
  y: number;
  radius: number;
}

export interface PositionedEdge {
  id: string;
  sourceId: string;
  targetId: string;
  type: EdgeType;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface StaticGraphLayout {
  nodes: PositionedNode[];
  edges: PositionedEdge[];
  neighborsById: Map<string, Set<string>>;
}

interface ForceSimNode extends SimulationNodeDatum {
  id: string;
  nodeType: NodeType;
  radius: number;
  x: number;
  y: number;
}

interface ForceSimLink extends SimulationLinkDatum<ForceSimNode> {
  id: string;
  edgeType: EdgeType;
}

export function radiusForNodeType(type: NodeType): number {
  switch (type) {
    case "root":
      return 20;
    case "semester":
      return 14;
    case "subject":
      return 11;
    case "note":
      return 7;
  }
}

/** Compute deterministic hierarchical + settled d3-force node positions for static Phase 1 rendering. */
export function computeStaticGraphLayout(
  rawNodes: GraphNode[],
  rawEdges: GraphEdge[],
): StaticGraphLayout {
  const neighborsById = new Map<string, Set<string>>();
  for (const n of rawNodes) {
    neighborsById.set(n.id, new Set([n.id]));
  }
  for (const e of rawEdges) {
    neighborsById.get(e.sourceId)?.add(e.targetId);
    neighborsById.get(e.targetId)?.add(e.sourceId);
  }

  if (rawNodes.length === 0) {
    return { nodes: [], edges: [], neighborsById };
  }

  // Seed initial coordinates radially by tree level so force settling converges cleanly without crossings.
  const childrenByParent = new Map<string, GraphNode[]>();
  for (const node of rawNodes) {
    const key = node.parentId ?? "";
    const bucket = childrenByParent.get(key) ?? [];
    bucket.push(node);
    childrenByParent.set(key, bucket);
  }

  const seeded = new Map<string, { x: number; y: number }>();
  const assignSeed = (
    node: GraphNode,
    depth: number,
    angleStart: number,
    angleEnd: number,
    parentX: number,
    parentY: number,
  ) => {
    const mid = (angleStart + angleEnd) / 2;
    const distance =
      depth === 0 ? 0 : depth === 1 ? 150 : depth === 2 ? 95 : 60;
    const x = depth === 0 ? 0 : parentX + Math.cos(mid) * distance;
    const y = depth === 0 ? 0 : parentY + Math.sin(mid) * distance;
    seeded.set(node.id, { x, y });

    const children = childrenByParent.get(node.id) ?? [];
    if (children.length === 0) {
      return;
    }
    const span = angleEnd - angleStart;
    children.forEach((child, idx) => {
      const a0 = angleStart + (span * idx) / children.length;
      const a1 = angleStart + (span * (idx + 1)) / children.length;
      assignSeed(child, depth + 1, a0, a1, x, y);
    });
  };

  const root = rawNodes.find((n) => n.type === "root") ?? rawNodes[0];
  if (root) {
    assignSeed(root, 0, 0, Math.PI * 2, 0, 0);
  }

  const simNodes: ForceSimNode[] = rawNodes.map((n, index) => {
    const pos = seeded.get(n.id) ?? {
      x: Math.cos(index * 0.8) * 120,
      y: Math.sin(index * 0.8) * 120,
    };
    return {
      id: n.id,
      nodeType: n.type,
      radius: radiusForNodeType(n.type),
      x: pos.x,
      y: pos.y,
      fx: n.type === "root" ? 0 : undefined,
      fy: n.type === "root" ? 0 : undefined,
    };
  });

  const simLinks: ForceSimLink[] = rawEdges
    .filter(
      (e) => neighborsById.has(e.sourceId) && neighborsById.has(e.targetId),
    )
    .map((e) => ({
      id: e.id,
      source: e.sourceId,
      target: e.targetId,
      edgeType: e.type,
    }));

  const simulation = forceSimulation<ForceSimNode>(simNodes)
    .force(
      "link",
      forceLink<ForceSimNode, ForceSimLink>(simLinks)
        .id((d) => d.id)
        .distance((link) => {
          if (link.edgeType === "wikilink") return 135;
          const target =
            typeof link.target === "object" ? link.target : undefined;
          if (target?.nodeType === "semester") return 145;
          if (target?.nodeType === "subject") return 95;
          return 62;
        })
        .strength((link) => (link.edgeType === "wikilink" ? 0.16 : 0.85)),
    )
    .force("charge", forceManyBody<ForceSimNode>().strength(-220))
    .force(
      "collide",
      forceCollide<ForceSimNode>((d) => d.radius + 18),
    )
    .force("center", forceCenter(0, 0))
    .stop();

  const tickCount =
    rawNodes.length >= 1000
      ? 90
      : rawNodes.length >= 300
        ? 150
        : Math.min(220, Math.max(80, rawNodes.length * 4));
  simulation.tick(tickCount);
  simulation.stop();

  const positionedById = new Map<string, PositionedNode>();
  const positionedNodes: PositionedNode[] = rawNodes.map((raw, idx) => {
    const sim = simNodes[idx];
    const x = Number.isFinite(sim?.x) ? (sim?.x ?? 0) : 0;
    const y = Number.isFinite(sim?.y) ? (sim?.y ?? 0) : 0;
    const p: PositionedNode = {
      ...raw,
      x,
      y,
      radius: radiusForNodeType(raw.type),
    };
    positionedById.set(p.id, p);
    return p;
  });

  const positionedEdges: PositionedEdge[] = [];
  for (const edge of rawEdges) {
    const s = positionedById.get(edge.sourceId);
    const t = positionedById.get(edge.targetId);
    if (!s || !t) continue;
    positionedEdges.push({
      id: edge.id,
      sourceId: edge.sourceId,
      targetId: edge.targetId,
      type: edge.type,
      x1: s.x,
      y1: s.y,
      x2: t.x,
      y2: t.y,
    });
  }

  return {
    nodes: positionedNodes,
    edges: positionedEdges,
    neighborsById,
  };
}
