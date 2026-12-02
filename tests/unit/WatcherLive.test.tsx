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
import type { NoteDocument } from "../../src/features/notes/types";
import type {
  WatcherStatusEvent,
  WorkspaceChangedEvent,
} from "../../src/features/watcher/types";
import type {
  GraphEdge,
  GraphNode,
  WorkspaceScanResult,
} from "../../src/features/workspace/types";
import { useEditorStore } from "../../src/state/editorStore";
import { useGraphStore } from "../../src/state/graphStore";
import { useUiStore } from "../../src/state/uiStore";
import { useWorkspaceStore } from "../../src/state/workspaceStore";

const invokeMock = vi.fn();
const eventListeners = new Map<
  string,
  Set<(event: { payload: unknown }) => void>
>();

vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => invokeMock(...args),
}));

vi.mock("@tauri-apps/api/event", () => ({
  listen: async (
    eventName: string,
    handler: (event: { payload: unknown }) => void,
  ) => {
    let set = eventListeners.get(eventName);
    if (!set) {
      set = new Set();
      eventListeners.set(eventName, set);
    }
    set.add(handler);
    return () => {
      set?.delete(handler);
    };
  },
}));

function emitTauriEvent(eventName: string, payload: unknown) {
  const set = eventListeners.get(eventName);
  if (!set) {
    return;
  }
  for (const fn of set) {
    fn({ payload });
  }
}

function makeScan(noteNames: string[]): WorkspaceScanResult {
  const nodes: GraphNode[] = [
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
    ...noteNames.map((name): GraphNode => ({
      id: `note:Semester-1/Cpp/${name}.md`,
      relativePath: `Semester-1/Cpp/${name}.md`,
      name,
      type: "note",
      parentId: "dir:Semester-1/Cpp",
      modifiedAt: 1733070000000,
      duplicateTitle: false,
    })),
  ];

  const edges: GraphEdge[] = [
    {
      id: "e-root-sem1",
      sourceId: "root",
      targetId: "dir:Semester-1",
      type: "hierarchy",
    },
    {
      id: "e-sem1-cpp",
      sourceId: "dir:Semester-1",
      targetId: "dir:Semester-1/Cpp",
      type: "hierarchy",
    },
    ...noteNames.map((name): GraphEdge => ({
      id: `e-cpp-${name}`,
      sourceId: "dir:Semester-1/Cpp",
      targetId: `note:Semester-1/Cpp/${name}.md`,
      type: "hierarchy",
    })),
  ];

  return {
    workspace: {
      id: "ws-watch-1",
      name: "Study-Notes",
      rootPath: "/tmp/Study-Notes",
    },
    nodes,
    edges,
    warnings: [],
    totalFolders: 2,
    totalNotes: noteNames.length,
    scannedAt: Date.now(),
  };
}

afterEach(() => {
  cleanup();
  invokeMock.mockReset();
  eventListeners.clear();
  useEditorStore.getState().reset();
  useWorkspaceStore.getState().reset();
  useGraphStore.getState().resetCamera();
  useGraphStore.getState().selectNode(null);
  useUiStore.setState({
    sidebarOpen: true,
    contextOpen: true,
    expandedIds: { root: true },
    warningsDismissed: false,
  });
  delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
});

describe("Phase 3 Live Workspace Watcher Integration", () => {
  it("applies live external create, self-echo no-op, dirty conflict, and clean auto-reload cleanly", async () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};

    const files = new Map<string, { content: string; revision: string }>([
      [
        "Semester-1/Cpp/Variables.md",
        { content: "# Variables\nV1", revision: "sha256:rev-1" },
      ],
    ]);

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
          return makeScan(["Variables"]).workspace;
        }
        if (cmd === "scan_workspace") {
          return makeScan(["Variables"]);
        }
        if (cmd === "get_watcher_status") {
          const st: WatcherStatusEvent = {
            workspaceId: "ws-watch-1",
            health: "active",
            updatedAt: Date.now(),
          };
          return st;
        }
        if (cmd === "read_note") {
          const rel = String(args?.relativePath ?? "");
          const entry = files.get(rel);
          if (!entry) {
            throw {
              code: "PATH_NOT_FOUND",
              message: "Missing note.",
              path: rel,
              recoverable: true,
            };
          }
          const doc: NoteDocument = {
            relativePath: rel,
            title: rel.split("/").pop()?.replace(/\.md$/, "") ?? "Note",
            content: entry.content,
            revision: entry.revision,
            modifiedAt: Date.now(),
            byteLength: entry.content.length,
            lineCount: entry.content.split("\n").length,
          };
          return doc;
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
    expect(chooseBtn).toBeDefined();
    if (chooseBtn) {
      fireEvent.click(chooseBtn);
    }

    await waitFor(() => {
      expect(screen.getByTestId("watcher-health")).toHaveTextContent(
        "Live watch: active",
      );
    });

    // Open Variables.md cleanly.
    const treeNav = screen.getByRole("navigation", { name: "Workspace tree" });
    fireEvent.click(within(treeNav).getByRole("button", { name: "Variables" }));
    await waitFor(() => {
      expect(screen.getByTestId("note-save-status")).toHaveTextContent("Saved");
    });

    // 1. Live external note creation refreshes tree & graph without dropping open note.
    files.set("Semester-1/Cpp/Pointers.md", {
      content: "# Pointers",
      revision: "sha256:ptr-1",
    });
    const createdEvent: WorkspaceChangedEvent = {
      workspaceId: "ws-watch-1",
      changes: [
        {
          kind: "created",
          relativePath: "Semester-1/Cpp/Pointers.md",
          isMarkdown: true,
          isDir: false,
        },
      ],
      overflowRescan: false,
      workspaceMissing: false,
      scan: makeScan(["Variables", "Pointers"]),
      timestamp: Date.now(),
    };
    act(() => {
      emitTauriEvent("workspace_changed", createdEvent);
    });
    await waitFor(() => {
      expect(
        within(treeNav).getByRole("button", { name: "Pointers" }),
      ).toBeInTheDocument();
    });

    // 2. Self-write echo (disk revision == active revision) produces NO conflict or reload notice.
    const selfEchoEvent: WorkspaceChangedEvent = {
      workspaceId: "ws-watch-1",
      changes: [
        {
          kind: "modified",
          relativePath: "Semester-1/Cpp/Variables.md",
          isMarkdown: true,
          isDir: false,
        },
      ],
      overflowRescan: false,
      workspaceMissing: false,
      timestamp: Date.now(),
    };
    await act(async () => {
      emitTauriEvent("workspace_changed", selfEchoEvent);
    });
    expect(
      screen.queryByTestId("note-conflict-banner"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("note-external-notice"),
    ).not.toBeInTheDocument();

    // 3. Clean open note + genuine external edit auto-reloads seamlessly.
    files.set("Semester-1/Cpp/Variables.md", {
      content: "# Variables\nExternal V2 clean",
      revision: "sha256:rev-2",
    });
    await act(async () => {
      emitTauriEvent("workspace_changed", selfEchoEvent);
    });
    await waitFor(() => {
      expect(useEditorStore.getState().buffer).toBe(
        "# Variables\nExternal V2 clean",
      );
    });
    expect(screen.getByTestId("note-external-notice")).toHaveTextContent(
      "Reloaded external change from disk.",
    );

    // 4. Dirty open note + external edit raises live FILE_CONFLICT without overwriting buffer.
    act(() => {
      useEditorStore.getState().setBuffer("# Variables\nUnsaved user prose");
    });
    files.set("Semester-1/Cpp/Variables.md", {
      content: "# Variables\nExternal V3 conflict",
      revision: "sha256:rev-3",
    });
    await act(async () => {
      emitTauriEvent("workspace_changed", selfEchoEvent);
    });
    const banner = await screen.findByTestId("note-conflict-banner");
    expect(banner).toHaveTextContent("FILE_CONFLICT");
    expect(useEditorStore.getState().buffer).toBe(
      "# Variables\nUnsaved user prose",
    );
    fireEvent.click(
      within(banner).getByRole("button", { name: "Compare disk" }),
    );
    expect(screen.getByTestId("conflict-compare")).toHaveTextContent(
      "External V3 conflict",
    );
  });

  it("handles external renames, overflow rescans, missing workspace, and watcher recovery", async () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};

    const files = new Map<string, { content: string; revision: string }>([
      [
        "Semester-1/Cpp/Variables.md",
        { content: "# Variables", revision: "sha256:rev-1" },
      ],
    ]);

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
          return makeScan(["Variables"]).workspace;
        }
        if (cmd === "scan_workspace") {
          return makeScan(["Variables"]);
        }
        if (cmd === "get_watcher_status") {
          return {
            workspaceId: "ws-watch-1",
            health: "active",
            updatedAt: Date.now(),
          };
        }
        if (cmd === "restart_watcher") {
          return {
            workspaceId: "ws-watch-1",
            health: "active",
            updatedAt: Date.now(),
          };
        }
        if (cmd === "read_note") {
          const rel = String(args?.relativePath ?? "");
          const entry = files.get(rel);
          if (!entry) {
            throw {
              code: "PATH_NOT_FOUND",
              message: "Missing note.",
              path: rel,
              recoverable: true,
            };
          }
          return {
            relativePath: rel,
            title: rel.split("/").pop()?.replace(/\.md$/, "") ?? "Note",
            content: entry.content,
            revision: entry.revision,
            modifiedAt: Date.now(),
            byteLength: entry.content.length,
            lineCount: 1,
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
    expect(chooseBtn).toBeDefined();
    if (chooseBtn) {
      fireEvent.click(chooseBtn);
    }
    await waitFor(() => {
      expect(screen.getByText("Study-Notes · 1 notes")).toBeInTheDocument();
    });

    // Open Variables cleanly.
    const treeNav = screen.getByRole("navigation", { name: "Workspace tree" });
    fireEvent.click(within(treeNav).getByRole("button", { name: "Variables" }));
    await waitFor(() => {
      expect(screen.getByTestId("note-save-status")).toHaveTextContent("Saved");
    });

    // Dirty note + external rename preserves buffer and offers "Open moved note".
    act(() => {
      useEditorStore.getState().setBuffer("# Variables\nLocal dirty draft");
    });
    files.delete("Semester-1/Cpp/Variables.md");
    files.set("Semester-1/Cpp/TypedVariables.md", {
      content: "# Typed Variables",
      revision: "sha256:rev-moved",
    });

    await act(async () => {
      emitTauriEvent("workspace_changed", {
        workspaceId: "ws-watch-1",
        changes: [
          {
            kind: "renamed",
            relativePath: "Semester-1/Cpp/TypedVariables.md",
            previousRelativePath: "Semester-1/Cpp/Variables.md",
            isMarkdown: true,
            isDir: false,
          },
        ],
        overflowRescan: false,
        workspaceMissing: false,
        scan: makeScan(["TypedVariables"]),
        timestamp: Date.now(),
      } satisfies WorkspaceChangedEvent);
    });

    const missingBanner = await screen.findByTestId("note-missing-banner");
    expect(missingBanner).toHaveTextContent("TypedVariables.md");
    expect(useEditorStore.getState().buffer).toBe(
      "# Variables\nLocal dirty draft",
    );

    fireEvent.click(
      within(missingBanner).getByRole("button", { name: "Open moved note" }),
    );
    await waitFor(() => {
      expect(
        screen.getByText("Semester-1/Cpp/TypedVariables.md"),
      ).toBeInTheDocument();
    });

    // Watcher unavailable banner + retry recovery.
    act(() => {
      emitTauriEvent("watcher_status_changed", {
        workspaceId: "ws-watch-1",
        health: "unavailable",
        code: "WATCHER_UNAVAILABLE",
        message: "inotify watch limit reached.",
        updatedAt: Date.now(),
      } satisfies WatcherStatusEvent);
    });
    const watcherBanner = await screen.findByTestId("watcher-banner");
    expect(watcherBanner).toHaveTextContent("WATCHER_UNAVAILABLE");
    fireEvent.click(
      within(watcherBanner).getByRole("button", { name: "Retry watcher" }),
    );
    await waitFor(() => {
      expect(invokeMock).toHaveBeenCalledWith("restart_watcher", {
        workspaceId: "ws-watch-1",
      });
    });
    await waitFor(() => {
      expect(screen.queryByTestId("watcher-banner")).not.toBeInTheDocument();
    });

    // Overflow rescan surfaces WATCHER_OVERFLOW banner non-destructively.
    await act(async () => {
      emitTauriEvent("workspace_changed", {
        workspaceId: "ws-watch-1",
        changes: [],
        overflowRescan: true,
        workspaceMissing: false,
        scan: makeScan(["TypedVariables"]),
        timestamp: Date.now(),
      } satisfies WorkspaceChangedEvent);
    });
    expect(await screen.findByTestId("watcher-banner")).toHaveTextContent(
      "WATCHER_OVERFLOW",
    );

    // Deleted workspace root triggers WORKSPACE_NOT_FOUND while keeping dirty buffer safe.
    act(() => {
      useEditorStore.getState().setBuffer("# Survives root removal");
    });
    await act(async () => {
      emitTauriEvent("workspace_changed", {
        workspaceId: "ws-watch-1",
        changes: [],
        overflowRescan: false,
        workspaceMissing: true,
        timestamp: Date.now(),
      } satisfies WorkspaceChangedEvent);
    });
    expect(screen.getByText("WORKSPACE_NOT_FOUND")).toBeInTheDocument();
    expect(useEditorStore.getState().buffer).toBe("# Survives root removal");
  });
});
