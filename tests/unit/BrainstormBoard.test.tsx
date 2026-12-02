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
import {
  addCardToBoard,
  buildPromotedNoteContent,
  deleteCardFromBoard,
  getCardsForColumn,
  moveCardByStep,
  moveCardInBoard,
  parseTagsInput,
  suggestNoteTitleFromCard,
  updateCardInBoard,
} from "../../src/features/brainstorm/boardOperations";
import type {
  BrainstormBoard,
  BrainstormDocument,
  BrainstormRecoveryMode,
  PromoteCardInput,
  PromoteCardResult,
  RecoverBrainstormResult,
  SaveBrainstormResult,
} from "../../src/features/brainstorm/types";
import type { NoteDocument } from "../../src/features/notes/types";
import type { WorkspaceChangedEvent } from "../../src/features/watcher/types";
import type { WorkspaceScanResult } from "../../src/features/workspace/types";
import { useBrainstormStore } from "../../src/state/brainstormStore";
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

const FIXTURE_SCAN: WorkspaceScanResult = {
  workspace: {
    id: "ws-brainstorm-1",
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
      id: "note:Semester-1/Cpp/Pointers.md",
      relativePath: "Semester-1/Cpp/Pointers.md",
      name: "Pointers",
      type: "note",
      parentId: "dir:Semester-1/Cpp",
      modifiedAt: 1733070000000,
      duplicateTitle: false,
    },
  ],
  edges: [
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
    {
      id: "e-cpp-ptr",
      sourceId: "dir:Semester-1/Cpp",
      targetId: "note:Semester-1/Cpp/Pointers.md",
      type: "hierarchy",
    },
  ],
  warnings: [],
  totalFolders: 2,
  totalNotes: 1,
  scannedAt: 1733070001000,
};

afterEach(() => {
  cleanup();
  invokeMock.mockReset();
  eventListeners.clear();
  useBrainstormStore.getState().reset();
  useEditorStore.getState().reset();
  useWorkspaceStore.getState().reset();
  useGraphStore.getState().resetCamera();
  useGraphStore.getState().selectNode(null);
  useUiStore.setState({
    sidebarOpen: true,
    contextOpen: true,
    subjectContextTab: "details",
    expandedIds: { root: true },
    warningsDismissed: false,
  });
  delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
});

describe("Phase 5 Brainstorm pure operations", () => {
  it("parses tags deduplicated case-insensitively and enforces CRUD/reordering", () => {
    expect(parseTagsInput(" #cpp, memory, CPP ,  raii , ")).toEqual([
      "cpp",
      "memory",
      "raii",
    ]);

    expect(() => addCardToBoard([], "   ", [])).toThrow(
      "Idea text cannot be empty.",
    );

    let cards = addCardToBoard(
      [],
      "First idea",
      ["cpp"],
      "raw",
      "2026-12-01T12:00:00Z",
    );
    cards = addCardToBoard(
      cards,
      "Second idea",
      ["memory"],
      "raw",
      "2026-12-01T12:01:00Z",
    );
    expect(getCardsForColumn(cards, "raw").map((c) => c.text)).toEqual([
      "First idea",
      "Second idea",
    ]);

    const secondId = cards[1]?.id ?? "";
    expect(secondId).not.toBe("");
    cards = moveCardByStep(cards, secondId, "up", "2026-12-01T12:02:00Z");
    expect(getCardsForColumn(cards, "raw").map((c) => c.text)).toEqual([
      "Second idea",
      "First idea",
    ]);
    expect(getCardsForColumn(cards, "raw").map((c) => c.order)).toEqual([0, 1]);

    cards = moveCardByStep(cards, secondId, "right", "2026-12-01T12:03:00Z");
    expect(getCardsForColumn(cards, "exploring").map((c) => c.text)).toEqual([
      "Second idea",
    ]);

    cards = moveCardInBoard(cards, secondId, "done", 0, "2026-12-01T12:04:00Z");
    expect(getCardsForColumn(cards, "done")[0]?.text).toBe("Second idea");

    cards = updateCardInBoard(
      cards,
      secondId,
      "Updated RAII idea",
      ["raii"],
      "2026-12-01T12:05:00Z",
    );
    expect(getCardsForColumn(cards, "done")[0]?.text).toBe("Updated RAII idea");

    cards = deleteCardFromBoard(cards, secondId);
    expect(cards).toHaveLength(1);
    expect(cards[0]?.text).toBe("First idea");

    expect(suggestNoteTitleFromCard("## RAII / Smart: Pointers?")).toBe(
      "RAII Smart Pointers",
    );
    expect(suggestNoteTitleFromCard("...")).toBe("Promoted Idea");
    expect(
      buildPromotedNoteContent("RAII Smart Pointers", {
        text: "RAII owns resources cleanly.",
        tags: ["cpp", "memory"],
      }),
    ).toBe(
      "# RAII Smart Pointers\n\nRAII owns resources cleanly.\n\nTags: cpp, memory\n",
    );
  });
});

describe("Phase 5 Brainstorm Board UI & Persistence", () => {
  it("loads an empty subject board, supports CRUD, four columns, accessible movement, and persistence", async () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};

    let diskRev = 0;
    const diskState: { board: BrainstormBoard | null } = { board: null };

    invokeMock.mockImplementation(
      async (cmd: string, args?: Record<string, unknown>) => {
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
          return FIXTURE_SCAN.workspace;
        }
        if (cmd === "scan_workspace" || cmd === "refresh_workspace") {
          return FIXTURE_SCAN;
        }
        if (cmd === "get_watcher_status") {
          return {
            workspaceId: FIXTURE_SCAN.workspace.id,
            health: "active",
            updatedAt: Date.now(),
          };
        }
        if (cmd === "load_brainstorm") {
          const subjectPath = String(args?.subjectRelativePath ?? "");
          const doc: BrainstormDocument = {
            subjectRelativePath: subjectPath,
            boardRelativePath: `${subjectPath}/brainstorm.json`,
            existsOnDisk: diskState.board !== null,
            board: diskState.board ?? { schemaVersion: 1, cards: [] },
            revision: diskState.board ? `sha256:rev-${diskRev}` : undefined,
          };
          return doc;
        }
        if (cmd === "save_brainstorm") {
          diskRev += 1;
          const nextBoard = args?.board as BrainstormBoard;
          diskState.board = nextBoard;
          const res: SaveBrainstormResult = {
            subjectRelativePath: String(args?.subjectRelativePath ?? ""),
            boardRelativePath: `${String(args?.subjectRelativePath ?? "")}/brainstorm.json`,
            board: nextBoard,
            revision: `sha256:rev-${diskRev}`,
            modifiedAt: Date.now(),
          };
          return res;
        }
        throw new Error(`Unexpected command ${cmd}`);
      },
    );

    render(<App />);
    const chooseBtn = screen.getAllByRole("button", {
      name: "Choose workspace",
    })[0];
    if (!chooseBtn) {
      throw new Error("Choose workspace button missing");
    }
    fireEvent.click(chooseBtn);

    await waitFor(() => {
      expect(screen.getByText("Cpp")).toBeInTheDocument();
    });

    const treeNav = screen.getByRole("navigation", { name: "Workspace tree" });
    fireEvent.click(within(treeNav).getByRole("button", { name: "Cpp" }));

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Open brainstorm" }),
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Open brainstorm" }));

    await waitFor(() => {
      expect(screen.getByTestId("board-save-status")).toHaveTextContent(
        "Empty board",
      );
    });
    expect(
      screen.getByText("Capture an idea to start this subject's board."),
    ).toBeInTheDocument();
    expect(screen.getByTestId("board-column-raw")).toBeInTheDocument();
    expect(screen.getByTestId("board-column-exploring")).toBeInTheDocument();
    expect(screen.getByTestId("board-column-decided")).toBeInTheDocument();
    expect(screen.getByTestId("board-column-done")).toBeInTheDocument();

    // Create first card in Raw.
    fireEvent.click(
      within(screen.getByTestId("board-column-raw")).getByRole("button", {
        name: "Add idea",
      }),
    );
    fireEvent.change(screen.getByLabelText("New idea in Raw"), {
      target: { value: "Understand unique_ptr" },
    });
    fireEvent.change(screen.getByLabelText("Tags for new idea in Raw"), {
      target: { value: "cpp, memory" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add card" }));

    await waitFor(() => {
      expect(screen.getByTestId("board-save-status")).toHaveTextContent(
        "Saved",
      );
    });
    expect(screen.getByText("Understand unique_ptr")).toBeInTheDocument();
    expect(diskState.board?.cards).toHaveLength(1);
    expect(diskState.board?.cards[0]?.column).toBe("raw");
    expect(diskState.board?.cards[0]?.tags).toEqual(["cpp", "memory"]);
    expect(diskState.board?.cards[0]?.promotedNotePath).toBeNull();

    // Create second card in Raw.
    fireEvent.click(screen.getByRole("button", { name: "Add idea in Raw" }));
    fireEvent.change(screen.getByLabelText("New idea in Raw"), {
      target: { value: "Compare shared_ptr cycles" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add card" }));

    await waitFor(() => {
      expect(diskState.board?.cards).toHaveLength(2);
    });

    // Accessible reorder up in Raw (`Compare shared_ptr cycles` -> index 0).
    fireEvent.click(
      screen.getByRole("button", {
        name: "Move Compare shared_ptr cycles up",
      }),
    );

    await waitFor(() => {
      expect(diskState.board?.cards[0]?.text).toBe("Compare shared_ptr cycles");
      expect(diskState.board?.cards[0]?.order).toBe(0);
      expect(diskState.board?.cards[1]?.text).toBe("Understand unique_ptr");
      expect(diskState.board?.cards[1]?.order).toBe(1);
    });

    // Accessible movement: button right -> Exploring, select -> Decided, button right -> Done.
    fireEvent.click(
      screen.getByRole("button", {
        name: "Move Compare shared_ptr cycles right",
      }),
    );
    await waitFor(() => {
      const exploring = screen.getByTestId("board-column-exploring");
      expect(
        within(exploring).getByText("Compare shared_ptr cycles"),
      ).toBeInTheDocument();
    });

    fireEvent.change(
      screen.getByLabelText("Column for Compare shared_ptr cycles"),
      { target: { value: "decided" } },
    );
    await waitFor(() => {
      const decided = screen.getByTestId("board-column-decided");
      expect(
        within(decided).getByText("Compare shared_ptr cycles"),
      ).toBeInTheDocument();
    });

    // Drag handle exists for pointer/keyboard dragging.
    expect(
      screen.getByRole("button", {
        name: "Drag idea: Compare shared_ptr cycles",
      }),
    ).toBeInTheDocument();

    // Edit card text & tags.
    fireEvent.click(
      screen.getByRole("button", {
        name: "Edit idea: Compare shared_ptr cycles",
      }),
    );
    fireEvent.change(screen.getByLabelText("Edit idea text"), {
      target: { value: "Use weak_ptr to break cycles" },
    });
    fireEvent.change(screen.getByLabelText("Edit idea tags"), {
      target: { value: "cpp, ownership" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(
        screen.getByText("Use weak_ptr to break cycles"),
      ).toBeInTheDocument();
    });

    // Two-step delete confirmation.
    fireEvent.click(
      screen.getByRole("button", {
        name: "Delete idea: Understand unique_ptr",
      }),
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: "Confirm delete idea: Understand unique_ptr",
      }),
    );

    await waitFor(() => {
      expect(
        screen.queryByText("Understand unique_ptr"),
      ).not.toBeInTheDocument();
      expect(diskState.board?.cards).toHaveLength(1);
    });
  });

  it("handles malformed JSON, duplicate card IDs, and unsupported schema recovery without silent overwrites", async () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};

    let mode: "malformed" | "duplicate" | "v2" | "clean" = "malformed";

    invokeMock.mockImplementation(
      async (cmd: string, args?: Record<string, unknown>) => {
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
          return FIXTURE_SCAN.workspace;
        }
        if (cmd === "scan_workspace") {
          return FIXTURE_SCAN;
        }
        if (cmd === "get_watcher_status") {
          return {
            workspaceId: FIXTURE_SCAN.workspace.id,
            health: "active",
            updatedAt: Date.now(),
          };
        }
        if (cmd === "load_brainstorm") {
          if (mode === "malformed") {
            throw {
              code: "BRAINSTORM_INVALID_JSON",
              message: "Malformed JSON at line 4, column 2.",
              path: "Semester-1/Cpp/brainstorm.json",
              recoverable: true,
              action: "resolve_conflict",
            };
          }
          if (mode === "duplicate") {
            throw {
              code: "BRAINSTORM_DUPLICATE_ID",
              message: "Duplicate card ID `dup-1` found in brainstorm.json.",
              path: "Semester-1/Cpp/brainstorm.json",
              recoverable: true,
              action: "resolve_conflict",
            };
          }
          if (mode === "v2") {
            throw {
              code: "BRAINSTORM_SCHEMA_UNSUPPORTED",
              message:
                "Unsupported brainstorm schemaVersion 2. Original brainstorm.json was preserved.",
              path: "Semester-1/Cpp/brainstorm.json",
              recoverable: true,
              action: "resolve_conflict",
            };
          }
          return {
            subjectRelativePath: "Semester-1/Cpp",
            boardRelativePath: "Semester-1/Cpp/brainstorm.json",
            existsOnDisk: true,
            board: { schemaVersion: 1, cards: [] },
            revision: "sha256:clean-1",
          } satisfies BrainstormDocument;
        }
        if (cmd === "recover_brainstorm") {
          const recMode = args?.mode as BrainstormRecoveryMode;
          mode = "clean";
          const res: RecoverBrainstormResult = {
            backupRelativePath:
              "Semester-1/Cpp/brainstorm.corrupt-1733070000.json",
            document: {
              subjectRelativePath: "Semester-1/Cpp",
              boardRelativePath: "Semester-1/Cpp/brainstorm.json",
              existsOnDisk: true,
              board: {
                schemaVersion: 1,
                cards:
                  recMode === "backup_and_repair_duplicates"
                    ? [
                        {
                          id: "dup-1",
                          text: "First",
                          column: "raw",
                          tags: [],
                          order: 0,
                          createdAt: "2026-12-01T12:00:00Z",
                          updatedAt: "2026-12-01T12:00:00Z",
                          promotedNotePath: null,
                        },
                        {
                          id: "dup-1-dup-1",
                          text: "Second",
                          column: "exploring",
                          tags: [],
                          order: 0,
                          createdAt: "2026-12-01T12:05:00Z",
                          updatedAt: "2026-12-01T12:05:00Z",
                          promotedNotePath: null,
                        },
                      ]
                    : [],
              },
              revision: "sha256:recovered-1",
            },
          };
          return res;
        }
        throw new Error(`Unexpected command ${cmd}`);
      },
    );

    render(<App />);
    const chooseBtn = screen.getAllByRole("button", {
      name: "Choose workspace",
    })[0];
    if (!chooseBtn) {
      throw new Error("Choose workspace button missing");
    }
    fireEvent.click(chooseBtn);
    await waitFor(() => {
      expect(screen.getByText("Cpp")).toBeInTheDocument();
    });

    const treeNav = screen.getByRole("navigation", { name: "Workspace tree" });
    fireEvent.click(within(treeNav).getByRole("button", { name: "Cpp" }));
    fireEvent.click(screen.getByRole("button", { name: "Open brainstorm" }));

    // 1. Malformed JSON shows recovery panel and two-step backup+reset.
    await waitFor(() => {
      expect(
        screen.getByTestId("brainstorm-recovery-panel"),
      ).toBeInTheDocument();
    });
    expect(screen.getByText("BRAINSTORM_INVALID_JSON")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Back up & reset board" }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Confirm backup & reset board" }),
    );

    await waitFor(() => {
      expect(
        screen.getByTestId("brainstorm-external-notice"),
      ).toHaveTextContent("brainstorm.corrupt-1733070000.json");
    });

    // 2. Duplicate IDs offer backup & repair duplicates.
    mode = "duplicate";
    fireEvent.click(screen.getByRole("button", { name: "Reload" }));
    await waitFor(() => {
      expect(screen.getByText("BRAINSTORM_DUPLICATE_ID")).toBeInTheDocument();
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Back up & repair duplicate IDs" }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Confirm backup & repair IDs" }),
    );
    await waitFor(() => {
      expect(screen.getByText("First")).toBeInTheDocument();
      expect(screen.getByText("Second")).toBeInTheDocument();
    });

    // 3. Unsupported schema version (`E-17`) never exposes reset/rewrite action.
    mode = "v2";
    fireEvent.click(screen.getByRole("button", { name: "Reload" }));
    await waitFor(() => {
      expect(
        screen.getByText("BRAINSTORM_SCHEMA_UNSUPPORTED"),
      ).toBeInTheDocument();
    });
    expect(
      screen.queryByRole("button", { name: /Back up & reset/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/Unsupported schema versions are never rewritten/i),
    ).toBeInTheDocument();
  });

  it("preserves failed writes, detects external conflicts via watcher, and guards unsaved navigation", async () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};

    let rejectWrite = true;
    let diskBoard: BrainstormBoard = { schemaVersion: 1, cards: [] };
    let diskRev = "sha256:initial";

    invokeMock.mockImplementation(
      async (cmd: string, args?: Record<string, unknown>) => {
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
          return FIXTURE_SCAN.workspace;
        }
        if (cmd === "scan_workspace") {
          return FIXTURE_SCAN;
        }
        if (cmd === "get_watcher_status") {
          return {
            workspaceId: FIXTURE_SCAN.workspace.id,
            health: "active",
            updatedAt: Date.now(),
          };
        }
        if (cmd === "load_brainstorm") {
          return {
            subjectRelativePath: "Semester-1/Cpp",
            boardRelativePath: "Semester-1/Cpp/brainstorm.json",
            existsOnDisk: true,
            board: diskBoard,
            revision: diskRev,
          } satisfies BrainstormDocument;
        }
        if (cmd === "save_brainstorm") {
          if (rejectWrite) {
            throw {
              code: "WORKSPACE_ACCESS_DENIED",
              message: "Subject folder is read-only.",
              path: "Semester-1/Cpp/brainstorm.json",
              recoverable: true,
              action: "retry",
            };
          }
          const expected = args?.expectedRevision;
          if (expected !== diskRev) {
            throw {
              code: "FILE_CONFLICT",
              message: "brainstorm.json changed externally on disk.",
              path: "Semester-1/Cpp/brainstorm.json",
              recoverable: true,
              action: "resolve_conflict",
            };
          }
          diskBoard = args?.board as BrainstormBoard;
          diskRev = "sha256:saved-2";
          return {
            subjectRelativePath: "Semester-1/Cpp",
            boardRelativePath: "Semester-1/Cpp/brainstorm.json",
            board: diskBoard,
            revision: diskRev,
          } satisfies SaveBrainstormResult;
        }
        throw new Error(`Unexpected command ${cmd}`);
      },
    );

    render(<App />);
    const chooseBtn = screen.getAllByRole("button", {
      name: "Choose workspace",
    })[0];
    if (!chooseBtn) {
      throw new Error("Choose workspace button missing");
    }
    fireEvent.click(chooseBtn);
    await waitFor(() => {
      expect(screen.getByText("Cpp")).toBeInTheDocument();
    });

    const treeNav = screen.getByRole("navigation", { name: "Workspace tree" });
    fireEvent.click(within(treeNav).getByRole("button", { name: "Cpp" }));
    fireEvent.click(screen.getByRole("button", { name: "Open brainstorm" }));

    await waitFor(() => {
      expect(screen.getByTestId("board-save-status")).toHaveTextContent(
        "Saved",
      );
    });

    // Write fails (read-only): local card preserved and status shows Save failed.
    fireEvent.click(screen.getByRole("button", { name: "Add idea in Raw" }));
    fireEvent.change(screen.getByLabelText("New idea in Raw"), {
      target: { value: "Preserved offline idea" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add card" }));

    await waitFor(() => {
      expect(screen.getByTestId("brainstorm-error-banner")).toBeInTheDocument();
    });
    expect(screen.getByText("Preserved offline idea")).toBeInTheDocument();
    expect(screen.getByTestId("board-save-status")).toHaveTextContent(
      "Save failed (unsaved)",
    );

    // Clicking a note while board has unsaved changes prompts UnsavedChangesModal.
    fireEvent.click(within(treeNav).getByRole("button", { name: "Pointers" }));
    await waitFor(() => {
      expect(
        screen.getByText("Unsaved brainstorm edits in Cpp"),
      ).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    // External modification emits watcher event while board is unsaved -> FILE_CONFLICT without losing local card.
    diskBoard = {
      schemaVersion: 1,
      cards: [
        {
          id: "ext-1",
          text: "External disk card",
          column: "decided",
          tags: [],
          order: 0,
          createdAt: "2026-12-01T12:00:00Z",
          updatedAt: "2026-12-01T12:00:00Z",
          promotedNotePath: null,
        },
      ],
    };
    diskRev = "sha256:external-rev";

    const watchEvt: WorkspaceChangedEvent = {
      workspaceId: FIXTURE_SCAN.workspace.id,
      changes: [
        {
          kind: "modified",
          relativePath: "Semester-1/Cpp/brainstorm.json",
          isMarkdown: false,
          isBrainstorm: true,
          isDir: false,
        },
      ],
      overflowRescan: false,
      workspaceMissing: false,
      timestamp: Date.now(),
    };
    act(() => {
      emitTauriEvent("workspace_changed", watchEvt);
    });

    await waitFor(() => {
      expect(
        screen.getByTestId("brainstorm-conflict-banner"),
      ).toBeInTheDocument();
    });
    expect(screen.getByText("Preserved offline idea")).toBeInTheDocument();

    // Two-step overwrite persists local board using latest disk revision.
    rejectWrite = false;
    fireEvent.click(
      screen.getByRole("button", { name: "Keep local & overwrite" }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Confirm overwrite disk" }),
    );

    await waitFor(() => {
      expect(screen.getByTestId("board-save-status")).toHaveTextContent(
        "Saved",
      );
    });
    expect(diskBoard.cards).toHaveLength(1);
    expect(diskBoard.cards[0]?.text).toBe("Preserved offline idea");
  });

  it("promotes a card collision-safely, moves it to Done, supports idempotent retry, and opens the promoted note", async () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};

    const notes = new Map<string, string>([
      ["Semester-1/Cpp/Pointers.md", "# Pointers\nOriginal note.\n"],
    ]);
    let diskRev = "sha256:board-1";
    let promoteCalls = 0;
    let diskBoard: BrainstormBoard = {
      schemaVersion: 1,
      cards: [
        {
          id: "card-prom-1",
          text: "Unique ownership with unique_ptr",
          column: "decided",
          tags: ["cpp", "memory"],
          order: 0,
          createdAt: "2026-12-01T12:00:00Z",
          updatedAt: "2026-12-01T12:00:00Z",
          promotedNotePath: null,
        },
      ],
    };

    const currentScan = (): WorkspaceScanResult => {
      const dynamicNoteNodes = Array.from(notes.keys())
        .filter((p) => p !== "Semester-1/Cpp/Pointers.md")
        .map((relPath) => ({
          id: `note:${relPath}`,
          relativePath: relPath,
          name: relPath.split("/").pop()?.replace(/\.md$/, "") ?? "Note",
          type: "note" as const,
          parentId: "dir:Semester-1/Cpp",
          modifiedAt: 1733070005000,
          duplicateTitle: false,
        }));
      const dynamicEdges = dynamicNoteNodes.map((n) => ({
        id: `e-cpp-${n.id}`,
        sourceId: "dir:Semester-1/Cpp",
        targetId: n.id,
        type: "hierarchy" as const,
      }));
      return {
        ...FIXTURE_SCAN,
        nodes: [...FIXTURE_SCAN.nodes, ...dynamicNoteNodes],
        edges: [...FIXTURE_SCAN.edges, ...dynamicEdges],
        totalNotes: FIXTURE_SCAN.totalNotes + dynamicNoteNodes.length,
      };
    };

    invokeMock.mockImplementation(
      async (cmd: string, args?: Record<string, unknown>) => {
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
          return FIXTURE_SCAN.workspace;
        }
        if (cmd === "scan_workspace" || cmd === "refresh_workspace") {
          return currentScan();
        }
        if (cmd === "get_watcher_status") {
          return {
            workspaceId: FIXTURE_SCAN.workspace.id,
            health: "active",
            updatedAt: Date.now(),
          };
        }
        if (cmd === "load_brainstorm") {
          return {
            subjectRelativePath: "Semester-1/Cpp",
            boardRelativePath: "Semester-1/Cpp/brainstorm.json",
            existsOnDisk: true,
            board: diskBoard,
            revision: diskRev,
          } satisfies BrainstormDocument;
        }
        if (cmd === "promote_brainstorm_card") {
          promoteCalls += 1;
          const input = args?.input as PromoteCardInput;
          const card = diskBoard.cards.find((c) => c.id === input.cardId);
          if (!card) {
            throw {
              code: "BRAINSTORM_CARD_NOT_FOUND",
              message: "Card missing.",
              recoverable: true,
            };
          }
          if (card.promotedNotePath && notes.has(card.promotedNotePath)) {
            return {
              alreadyPromoted: true,
              noteRelativePath: card.promotedNotePath,
              noteNodeId: `note:${card.promotedNotePath}`,
              document: {
                subjectRelativePath: "Semester-1/Cpp",
                boardRelativePath: "Semester-1/Cpp/brainstorm.json",
                existsOnDisk: true,
                board: diskBoard,
                revision: diskRev,
              },
            } satisfies PromoteCardResult;
          }

          const targetPath = input.destinationFolderRelativePath
            ? `${input.destinationFolderRelativePath}/${input.title}.md`
            : `${input.title}.md`;

          if (notes.has(targetPath)) {
            throw {
              code: "FILE_ALREADY_EXISTS",
              message: `A note named \`${input.title}.md\` already exists in this folder.`,
              path: targetPath,
              recoverable: true,
            };
          }

          notes.set(targetPath, input.content);
          diskRev = "sha256:board-2";
          diskBoard = {
            schemaVersion: 1,
            cards: diskBoard.cards.map((c) =>
              c.id === card.id
                ? {
                    ...c,
                    column: "done",
                    order: 0,
                    promotedNotePath: targetPath,
                  }
                : c,
            ),
          };
          return {
            alreadyPromoted: false,
            noteRelativePath: targetPath,
            noteNodeId: `note:${targetPath}`,
            document: {
              subjectRelativePath: "Semester-1/Cpp",
              boardRelativePath: "Semester-1/Cpp/brainstorm.json",
              existsOnDisk: true,
              board: diskBoard,
              revision: diskRev,
            },
          } satisfies PromoteCardResult;
        }
        if (cmd === "read_note") {
          const rel = String(args?.relativePath ?? "");
          const content = notes.get(rel);
          if (content === undefined) {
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
            content,
            revision: "sha256:note-1",
            byteLength: content.length,
            lineCount: content.split("\n").length,
          } satisfies NoteDocument;
        }
        throw new Error(`Unexpected command ${cmd}`);
      },
    );

    render(<App />);
    const chooseBtn = screen.getAllByRole("button", {
      name: "Choose workspace",
    })[0];
    if (!chooseBtn) {
      throw new Error("Choose workspace button missing");
    }
    fireEvent.click(chooseBtn);
    await waitFor(() => {
      expect(screen.getByText("Cpp")).toBeInTheDocument();
    });

    const treeNav = screen.getByRole("navigation", { name: "Workspace tree" });
    fireEvent.click(within(treeNav).getByRole("button", { name: "Cpp" }));
    fireEvent.click(screen.getByRole("button", { name: "Open brainstorm" }));

    await waitFor(() => {
      expect(
        screen.getByText("Unique ownership with unique_ptr"),
      ).toBeInTheDocument();
    });

    // Open Promote modal on the Decided card.
    fireEvent.click(
      screen.getByRole("button", {
        name: "Promote idea: Unique ownership with unique_ptr",
      }),
    );
    expect(screen.getByTestId("promote-card-modal")).toBeInTheDocument();

    // 1. Collision (`Pointers.md` exists): modal stays open with FILE_ALREADY_EXISTS error.
    fireEvent.change(screen.getByLabelText("Promoted note title"), {
      target: { value: "Pointers" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Promote to note" }));

    await waitFor(() => {
      expect(screen.getByTestId("promote-error-box")).toHaveTextContent(
        "FILE_ALREADY_EXISTS",
      );
    });
    expect(notes.get("Semester-1/Cpp/Pointers.md")).toBe(
      "# Pointers\nOriginal note.\n",
    );
    expect(screen.getByTestId("promote-card-modal")).toBeInTheDocument();

    // 2. Rename to unique title -> promotes cleanly, stays on board, moves card to Done, refreshes tree.
    fireEvent.change(screen.getByLabelText("Promoted note title"), {
      target: { value: "Smart Pointers" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Promote to note" }));

    await waitFor(() => {
      expect(
        screen.queryByTestId("promote-card-modal"),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByTestId("brainstorm-promoted-banner")).toHaveTextContent(
      "Semester-1/Cpp/Smart Pointers.md",
    );

    const doneCol = screen.getByTestId("board-column-done");
    expect(
      within(doneCol).getByText("Unique ownership with unique_ptr"),
    ).toBeInTheDocument();
    expect(
      within(doneCol).getByText("Promoted: Semester-1/Cpp/Smart Pointers.md"),
    ).toBeInTheDocument();
    expect(within(treeNav).getByText("Smart Pointers")).toBeInTheDocument();

    // 3. Idempotent retry via store returns alreadyPromoted without creating a duplicate note.
    const retryHolder: { res: PromoteCardResult | null } = { res: null };
    await act(async () => {
      retryHolder.res = await useBrainstormStore
        .getState()
        .promoteCard(
          "card-prom-1",
          "Semester-1/Cpp",
          "Duplicate Copy",
          "# Duplicate",
        );
    });
    expect(retryHolder.res?.alreadyPromoted).toBe(true);
    expect(retryHolder.res?.noteRelativePath).toBe(
      "Semester-1/Cpp/Smart Pointers.md",
    );
    expect(notes.has("Semester-1/Cpp/Duplicate Copy.md")).toBe(false);
    expect(promoteCalls).toBe(3);

    // 4. Clicking "Open note" on the card opens the promoted note in NotePanel.
    fireEvent.click(
      within(doneCol).getByRole("button", {
        name: "Open promoted note for Unique ownership with unique_ptr",
      }),
    );
    await waitFor(() => {
      expect(screen.getByTestId("note-save-status")).toHaveTextContent("Saved");
    });
    expect(
      screen.getByText("Semester-1/Cpp/Smart Pointers.md"),
    ).toBeInTheDocument();
  });
});
