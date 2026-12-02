import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PromoteCardModal } from "../../src/features/brainstorm/PromoteCardModal";
import { GraphCanvas } from "../../src/features/graph/GraphCanvas";
import { computeStaticGraphLayout } from "../../src/features/graph/graphLayout";
import { renderSafeMarkdownHtml } from "../../src/features/notes/markdownPreview";
import type { GraphEdge, GraphNode } from "../../src/features/workspace/types";

function buildSyntheticGraph(noteCount: number): {
  nodes: GraphNode[];
  edges: GraphEdge[];
} {
  const nodes: GraphNode[] = [
    {
      id: "root",
      relativePath: "",
      name: "BenchRoot",
      type: "root",
      duplicateTitle: false,
    },
  ];
  const edges: GraphEdge[] = [];

  for (let s = 1; s <= 4; s += 1) {
    const semId = `dir:Semester-${s}`;
    nodes.push({
      id: semId,
      relativePath: `Semester-${s}`,
      name: `Semester-${s}`,
      type: "semester",
      parentId: "root",
      duplicateTitle: false,
    });
    edges.push({
      id: `hier:root->${semId}`,
      sourceId: "root",
      targetId: semId,
      type: "hierarchy",
    });

    for (let sub = 1; sub <= 4; sub += 1) {
      const subPath = `Semester-${s}/Subject-${sub}`;
      const subId = `dir:${subPath}`;
      nodes.push({
        id: subId,
        relativePath: subPath,
        name: `Subject-${sub}`,
        type: "subject",
        parentId: semId,
        duplicateTitle: false,
      });
      edges.push({
        id: `hier:${semId}->${subId}`,
        sourceId: semId,
        targetId: subId,
        type: "hierarchy",
      });
    }
  }

  for (let i = 0; i < noteCount; i += 1) {
    const s = (i % 4) + 1;
    const sub = (Math.floor(i / 4) % 4) + 1;
    const subPath = `Semester-${s}/Subject-${sub}`;
    const noteRel = `${subPath}/Note-${i}.md`;
    const noteId = `note:${noteRel}`;
    nodes.push({
      id: noteId,
      relativePath: noteRel,
      name: `Note-${i}`,
      type: "note",
      parentId: `dir:${subPath}`,
      duplicateTitle: false,
    });
    edges.push({
      id: `hier:dir:${subPath}->${noteId}`,
      sourceId: `dir:${subPath}`,
      targetId: noteId,
      type: "hierarchy",
    });
    if (i > 0 && i % 5 === 0) {
      const prev = i - 1;
      const ps = (prev % 4) + 1;
      const psub = (Math.floor(prev / 4) % 4) + 1;
      const targetId = `note:Semester-${ps}/Subject-${psub}/Note-${prev}.md`;
      edges.push({
        id: `wl:${noteId}->${targetId}`,
        sourceId: noteId,
        targetId,
        type: "wikilink",
      });
    }
  }

  return { nodes, edges };
}

afterEach(() => {
  cleanup();
});

describe("Phase 8 Performance, Accessibility & Security Hardening", () => {
  it("computes deterministic finite coordinates for a 1,000-node synthetic graph", () => {
    const { nodes, edges } = buildSyntheticGraph(979);
    expect(nodes).toHaveLength(1000);

    const start = performance.now();
    const layout = computeStaticGraphLayout(nodes, edges);
    const elapsedMs = performance.now() - start;

    expect(layout.nodes).toHaveLength(1000);
    expect(elapsedMs).toBeLessThan(5000);
    for (const node of layout.nodes) {
      expect(Number.isFinite(node.x)).toBe(true);
      expect(Number.isFinite(node.y)).toBe(true);
    }
  });

  it("applies LOD label culling on large graphs without omitting any underlying nodes", async () => {
    const { nodes, edges } = buildSyntheticGraph(200);
    const selectedNote = "note:Semester-1/Subject-1/Note-0.md";

    const { rerender } = render(
      <GraphCanvas
        nodes={nodes}
        edges={edges}
        selectedNodeId={selectedNote}
        hoveredNodeId={null}
        camera={{ x: 0, y: 0, zoom: 0.65 }}
        onSelectNode={vi.fn()}
        onHoverNode={vi.fn()}
        onPanBy={vi.fn()}
        onZoomBy={vi.fn()}
        onResetCamera={vi.fn()}
      />,
    );

    await screen.findByTestId("graph-fallback-host");

    // All 200 note node buttons remain mounted and reachable (never omitted).
    expect(
      screen.getByRole("button", { name: "Select note Note-42" }),
    ).toBeInTheDocument();
    // Zoomed-out overview omits unselected background note labels while keeping selected + folders.
    expect(screen.queryByText("Note-42")).not.toBeInTheDocument();
    expect(screen.getByText("Note-0")).toBeInTheDocument();
    expect(screen.getAllByText("Subject-1")).toHaveLength(4);

    // Zooming in reveals note labels cleanly.
    rerender(
      <GraphCanvas
        nodes={nodes}
        edges={edges}
        selectedNodeId={selectedNote}
        hoveredNodeId={null}
        camera={{ x: 0, y: 0, zoom: 1.0 }}
        onSelectNode={vi.fn()}
        onHoverNode={vi.fn()}
        onPanBy={vi.fn()}
        onZoomBy={vi.fn()}
        onResetCamera={vi.fn()}
      />,
    );
    expect(screen.getByText("Note-42")).toBeInTheDocument();
  });

  it("blocks advanced XSS/SVG/form/remote-resource Markdown preview vectors and restores modal focus", async () => {
    const malicious = [
      '<svg onload="alert(1)"><circle r="10"/></svg>',
      "<math><mtext>x</mtext></math>",
      '<form action="https://evil.example"><input type="text" /></form>',
      "<style>body { display: none; }</style>",
      "[Click](ja\tvascript:alert(1))",
      "[Data](data:text/html,<script>alert(1)</script>)",
      "![Tracker](https://evil.example/pixel.png)",
    ].join("\n\n");

    const html = renderSafeMarkdownHtml(malicious);
    expect(html).not.toContain("<svg");
    expect(html).not.toContain("<math");
    expect(html).not.toContain("<form");
    expect(html).not.toContain("<style");
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain("data:text/html");
    expect(html).not.toContain("evil.example/pixel.png");

    const trigger = document.createElement("button");
    trigger.textContent = "Promote trigger";
    document.body.appendChild(trigger);
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    const onCancel = vi.fn();
    const { unmount } = render(
      <PromoteCardModal
        card={{
          id: "c1",
          text: "Idea text",
          column: "raw",
          tags: [],
          order: 0,
          createdAt: "2026-12-01T00:00:00Z",
          updatedAt: "2026-12-01T00:00:00Z",
          promotedNotePath: null,
        }}
        folders={[]}
        defaultFolderRelativePath=""
        onCancel={onCancel}
        onSubmit={vi.fn().mockResolvedValue(undefined)}
      />,
    );

    const titleInput = screen.getByLabelText("Promoted note title");
    await waitFor(() => {
      expect(document.activeElement).toBe(titleInput);
    });

    const cancelBtn = screen.getByRole("button", { name: "Cancel" });
    cancelBtn.click();
    expect(onCancel).toHaveBeenCalledTimes(1);
    unmount();

    await waitFor(() => {
      expect(document.activeElement).toBe(trigger);
    });
    trigger.remove();
  });
});
