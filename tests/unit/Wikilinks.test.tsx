import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/app/App";
import { renderSafeMarkdownHtml } from "../../src/features/notes/markdownPreview";
import { MarkdownPreview } from "../../src/features/notes/MarkdownPreview";
import {
  parseWikilinkInner,
  resolvePreviewWikilink,
} from "../../src/features/wikilinks/wikilinkResolver";
import type {
  GraphEdge,
  GraphNode,
  NoteLinkItem,
  WorkspaceScanResult,
} from "../../src/features/workspace/types";
import { useEditorStore } from "../../src/state/editorStore";
import { useGraphStore } from "../../src/state/graphStore";
import { useUiStore } from "../../src/state/uiStore";
import { useWorkspaceStore } from "../../src/state/workspaceStore";

const invokeMock = vi.fn();

vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => invokeMock(...args),
}));

const FIXTURE_NODES: GraphNode[] = [
  {
    id: "root",
    relativePath: "",
    name: "Study",
    type: "root",
    duplicateTitle: false,
  },
  {
    id: "dir:Semester-1",
    relativePath: "Semester-1",
    name: "Semester-1",
    type: "semester",
    parentId: "root",
    duplicateTitle: false,
  },
  {
    id: "dir:Semester-1/Mathematics",
    relativePath: "Semester-1/Mathematics",
    name: "Mathematics",
    type: "subject",
    parentId: "dir:Semester-1",
    duplicateTitle: false,
  },
  {
    id: "dir:Semester-2",
    relativePath: "Semester-2",
    name: "Semester-2",
    type: "semester",
    parentId: "root",
    duplicateTitle: false,
  },
  {
    id: "dir:Semester-2/DSA",
    relativePath: "Semester-2/DSA",
    name: "DSA",
    type: "subject",
    parentId: "dir:Semester-2",
    duplicateTitle: false,
  },
  {
    id: "note:Semester-1/Mathematics/Overview.md",
    relativePath: "Semester-1/Mathematics/Overview.md",
    name: "Overview",
    type: "note",
    parentId: "dir:Semester-1/Mathematics",
    modifiedAt: 1733070000000,
    duplicateTitle: false,
  },
  {
    id: "note:Semester-1/Mathematics/Linear-Algebra.md",
    relativePath: "Semester-1/Mathematics/Linear-Algebra.md",
    name: "Linear-Algebra",
    type: "note",
    parentId: "dir:Semester-1/Mathematics",
    modifiedAt: 1733070000000,
    duplicateTitle: false,
  },
  {
    id: "note:Semester-1/Mathematics/Introduction.md",
    relativePath: "Semester-1/Mathematics/Introduction.md",
    name: "Introduction",
    type: "note",
    parentId: "dir:Semester-1/Mathematics",
    modifiedAt: 1733070000000,
    duplicateTitle: true,
  },
  {
    id: "note:Semester-2/DSA/Introduction.md",
    relativePath: "Semester-2/DSA/Introduction.md",
    name: "Introduction",
    type: "note",
    parentId: "dir:Semester-2/DSA",
    modifiedAt: 1733070000000,
    duplicateTitle: true,
  },
  {
    id: "note:Semester-2/DSA/Arrays.md",
    relativePath: "Semester-2/DSA/Arrays.md",
    name: "Arrays",
    type: "note",
    parentId: "dir:Semester-2/DSA",
    modifiedAt: 1733070000000,
    duplicateTitle: false,
  },
];

function buildScanResult(files: Map<string, string>): WorkspaceScanResult {
  const baseHierarchy: GraphEdge[] = [
    {
      id: "h1",
      sourceId: "root",
      targetId: "dir:Semester-1",
      type: "hierarchy",
    },
    {
      id: "h2",
      sourceId: "dir:Semester-1",
      targetId: "dir:Semester-1/Mathematics",
      type: "hierarchy",
    },
    {
      id: "h3",
      sourceId: "root",
      targetId: "dir:Semester-2",
      type: "hierarchy",
    },
    {
      id: "h4",
      sourceId: "dir:Semester-2",
      targetId: "dir:Semester-2/DSA",
      type: "hierarchy",
    },
    ...FIXTURE_NODES.filter((n) => n.type === "note").map((n): GraphEdge => ({
      id: `hier:${n.parentId}->${n.id}`,
      sourceId: n.parentId ?? "root",
      targetId: n.id,
      type: "hierarchy",
    })),
  ];

  const wikilinks: NoteLinkItem[] = [];
  const edgeSet = new Set<string>();
  const wlEdges: GraphEdge[] = [];

  for (const source of FIXTURE_NODES.filter((n) => n.type === "note")) {
    const content = files.get(source.relativePath) ?? "";
    const lines = content.split("\n");
    lines.forEach((lineText, idx) => {
      const regex = /\[\[([^[\]\r\n]*)\]\]/g;
      let m: RegExpExecArray | null;
      while ((m = regex.exec(lineText)) !== null) {
        const parsed = parseWikilinkInner(m[1] ?? "");
        const resolved = resolvePreviewWikilink(
          parsed.targetNote,
          FIXTURE_NODES,
        );
        if (resolved.status === "resolved" && resolved.resolvedNode) {
          if (resolved.resolvedNode.id !== source.id) {
            const key = `${source.id}->${resolved.resolvedNode.id}`;
            if (!edgeSet.has(key)) {
              edgeSet.add(key);
              wlEdges.push({
                id: `wl:${key}`,
                sourceId: source.id,
                targetId: resolved.resolvedNode.id,
                type: "wikilink",
              });
            }
          }
          wikilinks.push({
            sourceNodeId: source.id,
            sourceRelativePath: source.relativePath,
            sourceTitle: source.name,
            rawTarget: parsed.rawTarget,
            displayLabel: parsed.displayLabel,
            heading: parsed.heading,
            line: idx + 1,
            status: "resolved",
            targetNodeId: resolved.resolvedNode.id,
            targetRelativePath: resolved.resolvedNode.relativePath,
            targetTitle: resolved.resolvedNode.name,
          });
        } else if (resolved.status === "ambiguous") {
          wikilinks.push({
            sourceNodeId: source.id,
            sourceRelativePath: source.relativePath,
            sourceTitle: source.name,
            rawTarget: parsed.rawTarget,
            displayLabel: parsed.displayLabel,
            heading: parsed.heading,
            line: idx + 1,
            status: "ambiguous",
            candidates: resolved.candidates.map((c) => ({
              nodeId: c.id,
              relativePath: c.relativePath,
              title: c.name,
            })),
          });
        } else {
          wikilinks.push({
            sourceNodeId: source.id,
            sourceRelativePath: source.relativePath,
            sourceTitle: source.name,
            rawTarget: parsed.rawTarget,
            displayLabel: parsed.displayLabel,
            heading: parsed.heading,
            line: idx + 1,
            status: "unresolved",
          });
        }
      }
    });
  }

  return {
    workspace: { id: "ws-wl", name: "Study", rootPath: "/tmp/Study" },
    nodes: FIXTURE_NODES,
    edges: [...baseHierarchy, ...wlEdges],
    wikilinks,
    warnings: [],
    totalFolders: 4,
    totalNotes: 5,
    scannedAt: Date.now(),
  };
}

afterEach(() => {
  cleanup();
  invokeMock.mockReset();
  useEditorStore.getState().reset();
  useWorkspaceStore.getState().reset();
  useGraphStore.getState().resetCamera();
  useGraphStore.getState().selectNode(null);
  useUiStore.setState({
    sidebarOpen: true,
    contextOpen: true,
    warningsDismissed: false,
  });
  delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
});

describe("Phase 4 Wikilinks, Typed Edges & Backlinks", () => {
  it("resolves unique, missing, and duplicate candidates deterministically without arbitrary resolution", () => {
    const exact = resolvePreviewWikilink("Arrays", FIXTURE_NODES);
    expect(exact.status).toBe("resolved");
    expect(exact.resolvedNode?.id).toBe("note:Semester-2/DSA/Arrays.md");

    const dup = resolvePreviewWikilink("Introduction", FIXTURE_NODES);
    expect(dup.status).toBe("ambiguous");
    expect(dup.resolvedNode).toBeUndefined();
    expect(dup.candidates.map((c) => c.relativePath)).toEqual([
      "Semester-1/Mathematics/Introduction.md",
      "Semester-2/DSA/Introduction.md",
    ]);

    const qualified = resolvePreviewWikilink(
      "Semester-1/Mathematics/Introduction.md",
      FIXTURE_NODES,
    );
    expect(qualified.status).toBe("resolved");
    expect(qualified.resolvedNode?.id).toBe(
      "note:Semester-1/Mathematics/Introduction.md",
    );

    const missing = resolvePreviewWikilink("DoesNotExist", FIXTURE_NODES);
    expect(missing.status).toBe("unresolved");

    const empty = resolvePreviewWikilink("   ", FIXTURE_NODES);
    expect(empty.status).toBe("unresolved");
  });

  it("renders wikilinks in sanitized preview safely, routes resolved links, and disambiguates duplicates", () => {
    const onNavigate = vi.fn();
    const onCreate = vi.fn();

    const unsafeHtml = renderSafeMarkdownHtml(
      'See [[Linear-Algebra|LA Notes]], [[Introduction]], [[MissingNote]], `[[CodeIgnored]]`, and [["><script>alert(1)</script>]]',
      FIXTURE_NODES,
    );
    expect(unsafeHtml).toContain("LA Notes");
    expect(unsafeHtml).toContain("is-resolved");
    expect(unsafeHtml).toContain("is-ambiguous");
    expect(unsafeHtml).toContain("is-unresolved");
    expect(unsafeHtml).toContain("<code>[[CodeIgnored]]</code>");
    expect(unsafeHtml.toLowerCase()).not.toContain("<script");

    render(
      <MarkdownPreview
        content="Go to [[Arrays|DSA Arrays]], choose [[Introduction]], or create [[NewTopic]]."
        nodes={FIXTURE_NODES}
        onNavigateToNode={onNavigate}
        onCreateMissingNote={onCreate}
      />,
    );

    // Resolved wikilink navigates straight to target node.
    fireEvent.click(screen.getByRole("link", { name: "DSA Arrays" }));
    expect(onNavigate).toHaveBeenCalledWith("note:Semester-2/DSA/Arrays.md");

    // Ambiguous wikilink presents candidate picker without picking arbitrarily.
    fireEvent.click(screen.getByRole("link", { name: "Introduction" }));
    const banner = screen.getByTestId("preview-link-banner");
    expect(banner).toHaveTextContent("Ambiguous wikilink [[Introduction]]");
    fireEvent.click(
      within(banner).getByRole("button", {
        name: "Semester-2/DSA/Introduction.md",
      }),
    );
    expect(onNavigate).toHaveBeenCalledWith(
      "note:Semester-2/DSA/Introduction.md",
    );

    // Unresolved wikilink offers Create note CTA.
    fireEvent.click(screen.getByRole("link", { name: "NewTopic" }));
    const missingBanner = screen.getByTestId("preview-link-banner");
    expect(missingBanner).toHaveTextContent(
      "Unresolved wikilink: [[NewTopic]]",
    );
    fireEvent.click(
      within(missingBanner).getByRole("button", { name: "Create note" }),
    );
    expect(onCreate).toHaveBeenCalledWith("NewTopic");
  });

  it("displays typed wikilink graph edges, backlinks, ambiguous/unresolved issues, and updates edges on save", async () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};

    const files = new Map<string, string>([
      [
        "Semester-1/Mathematics/Overview.md",
        "# Overview\nSee [[Linear-Algebra]], [[Introduction]], and [[MissingTopic]].\n",
      ],
      [
        "Semester-1/Mathematics/Linear-Algebra.md",
        "# Linear Algebra\nRefers to [[Overview]].\n",
      ],
      [
        "Semester-1/Mathematics/Introduction.md",
        "# Introduction\nMath intro.\n",
      ],
      ["Semester-2/DSA/Introduction.md", "# Introduction\nDSA intro.\n"],
      ["Semester-2/DSA/Arrays.md", "# Arrays\nRefers to [[Overview]].\n"],
    ]);

    let rev = 1;
    invokeMock.mockImplementation(
      async (cmd: string, args?: Record<string, unknown>) => {
        if (cmd === "get_shell_info") {
          return {
            appName: "Praesidium",
            version: "0.1.0",
            platform: "linux",
            arch: "x86_64",
            offlineMode: true,
            workspaceLoaded: true,
          };
        }
        if (cmd === "select_workspace") {
          return { id: "ws-wl", name: "Study", rootPath: "/tmp/Study" };
        }
        if (cmd === "scan_workspace" || cmd === "refresh_workspace") {
          return buildScanResult(files);
        }
        if (cmd === "read_note") {
          const rel = String(args?.relativePath ?? "");
          const text = files.get(rel) ?? "";
          return {
            relativePath: rel,
            title: rel.split("/").pop()?.replace(/\.md$/, "") ?? "Note",
            content: text,
            revision: `sha256:r${rev}`,
            modifiedAt: Date.now(),
            byteLength: text.length,
            lineCount: text.split("\n").length,
          };
        }
        if (cmd === "write_note") {
          const rel = String(args?.relativePath ?? "");
          const content = String(args?.content ?? "");
          files.set(rel, content);
          rev += 1;
          return {
            relativePath: rel,
            revision: `sha256:r${rev}`,
            modifiedAt: Date.now(),
            byteLength: content.length,
            lineCount: content.split("\n").length,
          };
        }
        throw new Error(`Unexpected command ${cmd}`);
      },
    );

    render(<App />);
    await waitFor(() => {
      expect(screen.getByText("Tauri desktop")).toBeInTheDocument();
    });

    const [chooseBtn] = screen.getAllByRole("button", {
      name: "Choose workspace",
    });
    if (chooseBtn) {
      fireEvent.click(chooseBtn);
    }

    await waitFor(() => {
      expect(screen.getByText("Study · 5 notes")).toBeInTheDocument();
    });

    // Graph fallback renders distinct wikilink edges alongside hierarchy edges.
    const fallback = await screen.findByTestId("graph-fallback-host");
    const svg = within(fallback).getByRole("img", {
      name: "Workspace knowledge graph",
    });
    const wikilinkLines = svg.querySelectorAll(
      'line[data-edge-type="wikilink"]',
    );
    const hierarchyLines = svg.querySelectorAll(
      'line[data-edge-type="hierarchy"]',
    );
    expect(wikilinkLines.length).toBe(3); // Overview->LA, LA->Overview, Arrays->Overview
    expect(hierarchyLines.length).toBe(9);

    // Open Overview and inspect Backlinks + Ambiguous + Unresolved sections.
    const treeNav = screen.getByRole("navigation", { name: "Workspace tree" });
    fireEvent.click(within(treeNav).getByRole("button", { name: "Overview" }));
    await waitFor(() => {
      expect(screen.getByTestId("note-save-status")).toHaveTextContent("Saved");
    });

    const connections = screen.getByTestId("note-connections");
    expect(connections).toHaveTextContent("2 backlinks");
    const backlinksGroup = within(connections).getByTestId(
      "connections-backlinks",
    );
    expect(
      within(backlinksGroup).getByRole("button", { name: /Linear-Algebra/i }),
    ).toBeInTheDocument();
    expect(
      within(backlinksGroup).getByRole("button", { name: /Arrays/i }),
    ).toBeInTheDocument();

    const outgoingGroup = within(connections).getByTestId(
      "connections-outgoing",
    );
    expect(
      within(outgoingGroup).getByRole("button", { name: /Linear-Algebra/i }),
    ).toBeInTheDocument();

    const ambigGroup = within(connections).getByTestId("connections-ambiguous");
    expect(ambigGroup).toHaveTextContent("[[Introduction]]");
    expect(
      within(ambigGroup).getByRole("button", {
        name: "Semester-2/DSA/Introduction.md",
      }),
    ).toBeInTheDocument();

    const unresGroup = within(connections).getByTestId(
      "connections-unresolved",
    );
    expect(unresGroup).toHaveTextContent("[[MissingTopic]]");

    // Navigate by clicking backlink "Arrays".
    fireEvent.click(
      within(backlinksGroup).getByRole("button", { name: /Arrays/i }),
    );
    await waitFor(() => {
      expect(screen.getByText("Semester-2/DSA/Arrays.md")).toBeInTheDocument();
    });

    // Edit Arrays to add a new wikilink [[Linear-Algebra]] and save -> graph gains edge cleanly.
    act(() => {
      useEditorStore
        .getState()
        .setBuffer(
          "# Arrays\nRefers to [[Overview]] and [[Linear-Algebra]].\n",
        );
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(
        svg.querySelectorAll('line[data-edge-type="wikilink"]').length,
      ).toBe(4);
    });
  });
});
