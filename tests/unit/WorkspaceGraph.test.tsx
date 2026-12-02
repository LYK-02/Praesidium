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
import { computeStaticGraphLayout } from "../../src/features/graph/graphLayout";
import type { WorkspaceScanResult } from "../../src/features/workspace/types";
import { useEditorStore } from "../../src/state/editorStore";
import { useGraphStore } from "../../src/state/graphStore";
import { useUiStore } from "../../src/state/uiStore";
import { useWorkspaceStore } from "../../src/state/workspaceStore";

const invokeMock = vi.fn();

vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => invokeMock(...args),
}));

const NESTED_RESULT: WorkspaceScanResult = {
  workspace: {
    id: "ws-001",
    name: "Study-Notes",
    rootPath: "/tmp/Study-Notes",
  },
  nodes: [
    {
      id: "root",
      relativePath: "",
      name: "Study-Notes",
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
      id: "dir:Semester-1/Cpp",
      relativePath: "Semester-1/Cpp",
      name: "Cpp",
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
      id: "note:Semester-1/Cpp/Introduction.md",
      relativePath: "Semester-1/Cpp/Introduction.md",
      name: "Introduction",
      type: "note",
      parentId: "dir:Semester-1/Cpp",
      modifiedAt: 1733070000000,
      duplicateTitle: true,
    },
    {
      id: "note:Semester-2/Introduction.md",
      relativePath: "Semester-2/Introduction.md",
      name: "Introduction",
      type: "note",
      parentId: "dir:Semester-2",
      modifiedAt: 1733070001000,
      duplicateTitle: true,
    },
  ],
  edges: [
    {
      id: "e1",
      sourceId: "root",
      targetId: "dir:Semester-1",
      type: "hierarchy",
    },
    {
      id: "e2",
      sourceId: "dir:Semester-1",
      targetId: "dir:Semester-1/Cpp",
      type: "hierarchy",
    },
    {
      id: "e3",
      sourceId: "root",
      targetId: "dir:Semester-2",
      type: "hierarchy",
    },
    {
      id: "e4",
      sourceId: "dir:Semester-1/Cpp",
      targetId: "note:Semester-1/Cpp/Introduction.md",
      type: "hierarchy",
    },
    {
      id: "e5",
      sourceId: "dir:Semester-2",
      targetId: "note:Semester-2/Introduction.md",
      type: "hierarchy",
    },
  ],
  warnings: [
    {
      code: "SYMLINK_SKIPPED",
      message: "Skipped symbolic link (symlinks are not followed by default).",
      relativePath: "Semester-1/OutsideLink",
    },
  ],
  totalFolders: 3,
  totalNotes: 2,
  scannedAt: 1733070002000,
};

const EMPTY_RESULT: WorkspaceScanResult = {
  workspace: {
    id: "ws-empty",
    name: "Empty-Notes",
    rootPath: "/tmp/Empty-Notes",
  },
  nodes: [
    {
      id: "root",
      relativePath: "",
      name: "Empty-Notes",
      type: "root",
      duplicateTitle: false,
    },
  ],
  edges: [],
  warnings: [],
  totalFolders: 0,
  totalNotes: 0,
  scannedAt: 1733070003000,
};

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

describe("Phase 1 Workspace Graph", () => {
  it("computes deterministic finite layout coordinates and neighbor map", () => {
    const layout = computeStaticGraphLayout(
      NESTED_RESULT.nodes,
      NESTED_RESULT.edges,
    );
    expect(layout.nodes).toHaveLength(6);
    expect(layout.edges).toHaveLength(5);
    for (const n of layout.nodes) {
      expect(Number.isFinite(n.x)).toBe(true);
      expect(Number.isFinite(n.y)).toBe(true);
    }
    expect(layout.neighborsById.get("root")?.has("dir:Semester-1")).toBe(true);
    expect(
      layout.neighborsById
        .get("dir:Semester-1/Cpp")
        ?.has("note:Semester-1/Cpp/Introduction.md"),
    ).toBe(true);
  });

  it("selects workspace, scans nested hierarchy, synchronizes graph/sidebar, and displays duplicate disambiguation + warnings", async () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
    invokeMock.mockImplementation(async (cmd: string) => {
      if (cmd === "get_shell_info") {
        return {
          appName: "Praesidium",
          version: "0.1.0",
          platform: "linux",
          arch: "x86_64",
          offlineMode: true,
          workspaceLoaded: false,
        };
      }
      if (cmd === "select_workspace") {
        return NESTED_RESULT.workspace;
      }
      if (cmd === "scan_workspace") {
        return NESTED_RESULT;
      }
      if (cmd === "read_note") {
        return {
          relativePath: "Semester-1/Cpp/Introduction.md",
          title: "Introduction",
          content: "# Introduction\n",
          revision: "sha256:intro-v1",
          modifiedAt: 1733070000000,
          byteLength: 15,
          lineCount: 2,
        };
      }
      throw new Error(`Unexpected command ${cmd}`);
    });

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("Tauri desktop")).toBeInTheDocument();
    });

    const [chooseBtn] = screen.getAllByRole("button", {
      name: "Choose workspace",
    });
    expect(chooseBtn).toBeDefined();
    if (chooseBtn) {
      fireEvent.click(chooseBtn);
    }

    await waitFor(() => {
      expect(screen.getByText("Study-Notes · 2 notes")).toBeInTheDocument();
    });

    // Graph toolbar displays tabular zoom percentage and updates cleanly.
    expect(screen.getByLabelText("Zoom level")).toHaveTextContent("100%");
    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    expect(screen.getByLabelText("Zoom level")).not.toHaveTextContent("100%");
    fireEvent.click(screen.getByRole("button", { name: "Reset view" }));
    expect(screen.getByLabelText("Zoom level")).toHaveTextContent("100%");

    // Partial scan warning banner appears non-blockingly.
    expect(screen.getByText(/Partial scan notice \(1\):/i)).toBeInTheDocument();
    expect(screen.getByText("SYMLINK_SKIPPED")).toBeInTheDocument();

    // Duplicate-title disambiguation hints appear inside the sidebar tree.
    const treeNav = screen.getByRole("navigation", { name: "Workspace tree" });
    expect(within(treeNav).getByText("Semester-1/Cpp")).toBeInTheDocument();
    expect(within(treeNav).getAllByText("Semester-2")).toHaveLength(2);

    // Graph fallback renders accessible nodes (jsdom lacks WebGL) and synchronizes with inspector.
    const fallbackHost = await screen.findByTestId("graph-fallback-host");
    const introButtons = within(fallbackHost).getAllByRole("button", {
      name: "Select note Introduction",
    });
    expect(introButtons).toHaveLength(2);
    const firstIntro = introButtons[0];
    expect(firstIntro).toBeDefined();
    if (firstIntro) {
      fireEvent.click(firstIntro);
    }

    expect(
      screen.getByText(
        /Duplicate note title detected; identified uniquely by relative path/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Semester-1/Cpp/Introduction.md"),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId("note-save-status")).toHaveTextContent("Saved");
    });
  });

  it("handles picker cancellation cleanly without error", async () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
    invokeMock.mockImplementation(async (cmd: string) => {
      if (cmd === "get_shell_info") {
        return {
          appName: "Praesidium",
          version: "0.1.0",
          platform: "linux",
          arch: "x86_64",
          offlineMode: true,
          workspaceLoaded: false,
        };
      }
      if (cmd === "select_workspace") {
        return null;
      }
      return null;
    });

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
      expect(invokeMock).toHaveBeenCalledWith("select_workspace");
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Praesidium" }),
    ).toBeInTheDocument();
  });

  it("renders helpful empty state for valid empty workspace and keeps last good graph on refresh failure", async () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
    invokeMock.mockImplementation(async (cmd: string) => {
      if (cmd === "get_shell_info") {
        return {
          appName: "Praesidium",
          version: "0.1.0",
          platform: "linux",
          arch: "x86_64",
          offlineMode: true,
          workspaceLoaded: false,
        };
      }
      if (cmd === "select_workspace") {
        return EMPTY_RESULT.workspace;
      }
      if (cmd === "scan_workspace") {
        return EMPTY_RESULT;
      }
      if (cmd === "refresh_workspace") {
        throw {
          code: "WORKSPACE_NOT_FOUND",
          message: "Workspace moved externally.",
          recoverable: true,
          action: "choose_workspace",
        };
      }
      return null;
    });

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
      expect(
        screen.getByRole("heading", {
          name: "No Markdown notes found in this folder yet",
        }),
      ).toBeInTheDocument();
    });

    act(() => {
      useWorkspaceStore.getState().loadScanResult(NESTED_RESULT);
      useUiStore.getState().seedExpandedDefaults(NESTED_RESULT.nodes);
      useGraphStore.getState().selectNode("root");
    });

    const refreshBtn = screen.getByRole("button", { name: "Refresh" });
    fireEvent.click(refreshBtn);

    await waitFor(() => {
      expect(screen.getByText("WORKSPACE_NOT_FOUND")).toBeInTheDocument();
    });
    expect(useWorkspaceStore.getState().nodes).toHaveLength(6);
  });

  it("ignores stale scan results when a newer workspace selection supersedes an in-flight scan", async () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};

    let resolveFirstScan: ((res: WorkspaceScanResult) => void) | undefined;
    let scanCall = 0;

    invokeMock.mockImplementation((cmd: string) => {
      if (cmd === "select_workspace") {
        scanCall += 1;
        return Promise.resolve(
          scanCall === 1 ? NESTED_RESULT.workspace : EMPTY_RESULT.workspace,
        );
      }
      if (cmd === "scan_workspace") {
        if (scanCall === 1) {
          return new Promise<WorkspaceScanResult>((resolve) => {
            resolveFirstScan = resolve;
          });
        }
        return Promise.resolve(EMPTY_RESULT);
      }
      return Promise.resolve(null);
    });

    const firstPromise = useWorkspaceStore.getState().chooseWorkspace();
    await waitFor(() => {
      expect(resolveFirstScan).toBeDefined();
    });

    const secondPromise = useWorkspaceStore.getState().chooseWorkspace();
    await secondPromise;
    expect(useWorkspaceStore.getState().workspace?.id).toBe("ws-empty");

    // Now resolve the older superseded scan; state must stay on ws-empty.
    resolveFirstScan?.(NESTED_RESULT);
    await firstPromise;
    expect(useWorkspaceStore.getState().workspace?.id).toBe("ws-empty");
  });
});
