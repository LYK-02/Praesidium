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
import type {
  ExportDestinationSelection,
  ExportSubjectInput,
  ExportSubjectResult,
  SubjectExportPreview,
  SubjectExportPreviewInput,
} from "../../src/features/export/types";
import type { NoteDocument } from "../../src/features/notes/types";
import type {
  RevalidatePathResult,
  SearchWorkspaceInput,
  SearchWorkspaceResult,
} from "../../src/features/search/types";
import type { WorkspaceScanResult } from "../../src/features/workspace/types";
import { useBrainstormStore } from "../../src/state/brainstormStore";
import { useEditorStore } from "../../src/state/editorStore";
import { useGraphStore } from "../../src/state/graphStore";
import { useSearchStore } from "../../src/state/searchStore";
import { useUiStore } from "../../src/state/uiStore";
import { useWorkspaceStore } from "../../src/state/workspaceStore";

const invokeMock = vi.fn();

vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => invokeMock(...args),
}));

vi.mock("@tauri-apps/api/event", () => ({
  listen: async () => () => {},
}));

const BASE_SCAN: WorkspaceScanResult = {
  workspace: {
    id: "ws-phase7",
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
      id: "dir:Semester-2/Math",
      relativePath: "Semester-2/Math",
      name: "Math",
      type: "subject",
      parentId: "dir:Semester-2",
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
    {
      id: "note:Semester-2/Math/Matrices.md",
      relativePath: "Semester-2/Math/Matrices.md",
      name: "Matrices",
      type: "note",
      parentId: "dir:Semester-2/Math",
      modifiedAt: 1733070001000,
      duplicateTitle: false,
    },
  ],
  edges: [
    {
      id: "hier:root->dir:Semester-1",
      sourceId: "root",
      targetId: "dir:Semester-1",
      type: "hierarchy",
    },
    {
      id: "hier:dir:Semester-1->dir:Semester-1/Cpp",
      sourceId: "dir:Semester-1",
      targetId: "dir:Semester-1/Cpp",
      type: "hierarchy",
    },
    {
      id: "hier:root->dir:Semester-2",
      sourceId: "root",
      targetId: "dir:Semester-2",
      type: "hierarchy",
    },
    {
      id: "hier:dir:Semester-2->dir:Semester-2/Math",
      sourceId: "dir:Semester-2",
      targetId: "dir:Semester-2/Math",
      type: "hierarchy",
    },
    {
      id: "hier:dir:Semester-1/Cpp->note:Semester-1/Cpp/Pointers.md",
      sourceId: "dir:Semester-1/Cpp",
      targetId: "note:Semester-1/Cpp/Pointers.md",
      type: "hierarchy",
    },
    {
      id: "hier:dir:Semester-2/Math->note:Semester-2/Math/Matrices.md",
      sourceId: "dir:Semester-2/Math",
      targetId: "note:Semester-2/Math/Matrices.md",
      type: "hierarchy",
    },
  ],
  wikilinks: [],
  warnings: [],
  totalFolders: 4,
  totalNotes: 2,
  scannedAt: 1733070002000,
};

afterEach(() => {
  cleanup();
  invokeMock.mockReset();
  useEditorStore.getState().reset();
  useBrainstormStore.getState().reset();
  useWorkspaceStore.getState().reset();
  useSearchStore.getState().reset();
  useGraphStore.getState().resetCamera();
  useGraphStore.getState().selectNode(null);
  useGraphStore.getState().setHoveredNode(null);
  useUiStore.setState({
    sidebarOpen: true,
    contextOpen: true,
    commandPaletteOpen: false,
    subjectContextTab: "details",
    expandedIds: { root: true },
    warningsDismissed: false,
  });
  delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
});

describe("Phase 7 Productivity — Search, Palette, Quick Capture, Export & Cluster Focus", () => {
  it("runs local search with scope toggle, validates stale results safely (E-24), and navigates to valid notes", async () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};

    let pointerExists = true;
    let searchCalls = 0;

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
        if (cmd === "get_watcher_status") {
          return {
            workspaceId: "ws-phase7",
            health: "active",
            active: true,
          };
        }
        if (cmd === "select_workspace") {
          return BASE_SCAN.workspace;
        }
        if (cmd === "scan_workspace") {
          return BASE_SCAN;
        }
        if (cmd === "refresh_workspace") {
          if (!pointerExists) {
            const removedId = "note:Semester-1/Cpp/Pointers.md";
            return {
              ...BASE_SCAN,
              nodes: BASE_SCAN.nodes.filter((n) => n.id !== removedId),
              edges: BASE_SCAN.edges.filter(
                (e) => e.sourceId !== removedId && e.targetId !== removedId,
              ),
              totalNotes: 1,
            };
          }
          return BASE_SCAN;
        }
        if (cmd === "search_workspace") {
          searchCalls += 1;
          const input = args?.input as SearchWorkspaceInput;
          if (input.query === "missing") {
            return {
              query: input.query,
              scope: input.scope,
              matches: [],
              totalMatches: 0,
              truncated: false,
              warnings: [],
            } satisfies SearchWorkspaceResult;
          }
          if (input.scope === "titles") {
            return {
              query: input.query,
              scope: "titles",
              matches: pointerExists
                ? [
                    {
                      nodeId: "note:Semester-1/Cpp/Pointers.md",
                      nodeType: "note",
                      title: "Pointers",
                      relativePath: "Semester-1/Cpp/Pointers.md",
                      subjectName: "Cpp",
                      matchKind: "title",
                    },
                  ]
                : [],
              totalMatches: pointerExists ? 1 : 0,
              truncated: false,
              warnings: [],
            } satisfies SearchWorkspaceResult;
          }
          return {
            query: input.query,
            scope: "all",
            matches: [
              ...(pointerExists
                ? [
                    {
                      nodeId: "note:Semester-1/Cpp/Pointers.md",
                      nodeType: "note" as const,
                      title: "Pointers",
                      relativePath: "Semester-1/Cpp/Pointers.md",
                      subjectName: "Cpp",
                      matchKind: "title" as const,
                      snippet:
                        "# Pointers — raw memory <script>safe text</script>",
                      lineNumber: 1,
                    },
                  ]
                : []),
              {
                nodeId: "note:Semester-2/Math/Matrices.md",
                nodeType: "note",
                title: "Matrices",
                relativePath: "Semester-2/Math/Matrices.md",
                subjectName: "Math",
                matchKind: "content",
                snippet: "Linear operators and pointer transforms",
                lineNumber: 3,
              },
            ],
            totalMatches: pointerExists ? 2 : 1,
            truncated: false,
            warnings: [],
          } satisfies SearchWorkspaceResult;
        }
        if (cmd === "revalidate_search_target") {
          const rel = args?.relativePath as string;
          if (rel === "Semester-1/Cpp/Pointers.md" && !pointerExists) {
            return {
              exists: false,
              isMarkdown: false,
              isDir: false,
            } satisfies RevalidatePathResult;
          }
          return {
            exists: true,
            isMarkdown: true,
            isDir: false,
            nodeId: `note:${rel}`,
          } satisfies RevalidatePathResult;
        }
        if (cmd === "read_note") {
          const rel = args?.relativePath as string;
          return {
            relativePath: rel,
            title: rel.includes("Matrices") ? "Matrices" : "Pointers",
            content: `# ${rel}\nBody text\n`,
            revision: "sha256:note-v1",
            modifiedAt: 1733070001000,
            byteLength: 24,
            lineCount: 2,
          } satisfies NoteDocument;
        }
        throw new Error(`Unexpected command ${cmd}`);
      },
    );

    render(<App />);
    const [chooseBtn] = screen.getAllByRole("button", {
      name: "Choose workspace",
    });
    if (chooseBtn) fireEvent.click(chooseBtn);

    await waitFor(() => {
      expect(screen.getByText("Study-Notes · 2 notes")).toBeInTheDocument();
    });

    const searchInput = screen.getByRole("searchbox", {
      name: "Search workspace",
    });
    fireEvent.change(searchInput, { target: { value: "missing" } });
    await waitFor(() => {
      expect(
        screen.getByText("No matching notes or folders"),
      ).toBeInTheDocument();
    });

    fireEvent.change(searchInput, { target: { value: "pointer" } });

    await waitFor(() => {
      expect(screen.getByText("2 results")).toBeInTheDocument();
    });
    expect(screen.getByText("L3")).toBeInTheDocument();

    // Switch scope to Titles only.
    fireEvent.click(screen.getByRole("button", { name: "Titles" }));
    await waitFor(() => {
      expect(screen.getByText("1 result")).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole("button", { name: "All" }));
    await waitFor(() => {
      expect(screen.getByText("2 results")).toBeInTheDocument();
    });

    // Simulate external deletion creating a stale search entry (E-24).
    pointerExists = false;
    const searchResultsList = screen.getByRole("list", {
      name: "Search results",
    });
    const staleBtn = within(searchResultsList).getByRole("button", {
      name: /Pointers/i,
    });
    fireEvent.click(staleBtn);

    await waitFor(() => {
      expect(
        screen.getByText(/no longer exists on disk\. Workspace refreshed\./i),
      ).toBeInTheDocument();
    });
    // Missing note must NOT be opened in editor.
    expect(useEditorStore.getState().activeRelativePath).toBeNull();

    // Selecting remaining valid note opens it in editor and synchronizes selection.
    const refreshedResultsList = screen.getByRole("list", {
      name: "Search results",
    });
    const validBtn = within(refreshedResultsList).getByRole("button", {
      name: /Matrices/i,
    });
    fireEvent.click(validBtn);

    await waitFor(() => {
      expect(useEditorStore.getState().activeRelativePath).toBe(
        "Semester-2/Math/Matrices.md",
      );
    });
    expect(useGraphStore.getState().selectedNodeId).toBe(
      "note:Semester-2/Math/Matrices.md",
    );

    // Shortcuts inside CodeMirror editor must never intercept typing.
    const cmHost = await screen.findByTestId("codemirror-host");
    const cmTextbox = within(cmHost).getByRole("textbox");
    fireEvent.keyDown(cmTextbox, { key: "k", ctrlKey: true });
    fireEvent.keyDown(cmTextbox, { key: "n", ctrlKey: true });
    expect(
      screen.queryByRole("dialog", { name: "Command palette" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("dialog", { name: "Quick capture note" }),
    ).not.toBeInTheDocument();

    expect(searchCalls).toBeGreaterThanOrEqual(4);
  });

  it("opens Ctrl+K palette & Ctrl+N quick capture outside inputs, respects editor typing, restores focus, and handles collisions", async () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};

    const notes = new Map<string, string>([
      ["Semester-1/Cpp/Pointers.md", "# Pointers\n"],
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
            workspaceLoaded: false,
          };
        }
        if (cmd === "get_watcher_status") {
          return { workspaceId: "ws-phase7", health: "active", active: true };
        }
        if (cmd === "select_workspace") {
          return BASE_SCAN.workspace;
        }
        if (cmd === "scan_workspace") {
          return BASE_SCAN;
        }
        if (cmd === "refresh_workspace") {
          const hasCaptured = notes.has("Semester-1/Cpp/RAII.md");
          return hasCaptured
            ? {
                ...BASE_SCAN,
                nodes: [
                  ...BASE_SCAN.nodes,
                  {
                    id: "note:Semester-1/Cpp/RAII.md",
                    relativePath: "Semester-1/Cpp/RAII.md",
                    name: "RAII",
                    type: "note" as const,
                    parentId: "dir:Semester-1/Cpp",
                    modifiedAt: 1733070005000,
                    duplicateTitle: false,
                  },
                ],
                totalNotes: 3,
              }
            : BASE_SCAN;
        }
        if (cmd === "read_note") {
          const rel = args?.relativePath as string;
          return {
            relativePath: rel,
            title: rel.split("/").pop()?.replace(/\.md$/, "") ?? "Note",
            content: notes.get(rel) ?? "",
            revision: "sha256:v1",
            modifiedAt: 1733070005000,
            byteLength: (notes.get(rel) ?? "").length,
            lineCount: 2,
          } satisfies NoteDocument;
        }
        if (cmd === "create_note") {
          const folder = args?.folderRelativePath as string;
          const title = args?.title as string;
          const content = args?.content as string;
          const rel = folder ? `${folder}/${title}.md` : `${title}.md`;
          if (notes.has(rel)) {
            throw {
              code: "FILE_ALREADY_EXISTS",
              message: `A note named \`${title}.md\` already exists in this folder.`,
              path: rel,
              recoverable: true,
            };
          }
          notes.set(rel, content);
          return {
            nodeId: `note:${rel}`,
            document: {
              relativePath: rel,
              title,
              content,
              revision: "sha256:created",
              modifiedAt: 1733070005000,
              byteLength: content.length,
              lineCount: 2,
            },
          };
        }
        throw new Error(`Unexpected command ${cmd}`);
      },
    );

    render(<App />);
    const [chooseBtn] = screen.getAllByRole("button", {
      name: "Choose workspace",
    });
    if (chooseBtn) fireEvent.click(chooseBtn);

    await waitFor(() => {
      expect(screen.getByText("Study-Notes · 2 notes")).toBeInTheDocument();
    });

    // Shortcuts must NOT intercept normal typing inside text inputs.
    const searchInput = screen.getByRole("searchbox", {
      name: "Search workspace",
    });
    searchInput.focus();
    fireEvent.keyDown(searchInput, { key: "k", ctrlKey: true });
    expect(
      screen.queryByRole("dialog", { name: "Command palette" }),
    ).not.toBeInTheDocument();

    // Focus trigger outside input and press Ctrl+K.
    const commandsBtn = screen.getByRole("button", { name: "Commands" });
    commandsBtn.focus();
    fireEvent.keyDown(commandsBtn, { key: "k", ctrlKey: true });

    const paletteDialog = await screen.findByRole("dialog", {
      name: "Command palette",
    });
    const paletteInput = within(paletteDialog).getByRole("textbox", {
      name: "Filter commands and notes",
    });
    await waitFor(() => {
      expect(document.activeElement).toBe(paletteInput);
    });

    // On root, disabled "Export subject" should not appear.
    expect(
      within(paletteDialog).queryByText(/Export subject as Markdown/i),
    ).not.toBeInTheDocument();

    // Press Escape to close and restore focus to initiating Commands button.
    fireEvent.keyDown(paletteDialog, { key: "Escape" });
    expect(
      screen.queryByRole("dialog", { name: "Command palette" }),
    ).not.toBeInTheDocument();
    await waitFor(() => {
      expect(document.activeElement).toBe(commandsBtn);
    });

    // Focus cluster via Ctrl+K on a selected subject ("Cpp").
    const treeNav = screen.getByRole("navigation", { name: "Workspace tree" });
    fireEvent.click(within(treeNav).getByRole("button", { name: "Cpp" }));

    commandsBtn.focus();
    fireEvent.keyDown(commandsBtn, { key: "k", ctrlKey: true });
    const palette2 = await screen.findByRole("dialog", {
      name: "Command palette",
    });
    const filter2 = within(palette2).getByRole("textbox", {
      name: "Filter commands and notes",
    });
    fireEvent.change(filter2, { target: { value: "Focus graph cluster" } });
    expect(
      within(palette2).getByText("Focus graph cluster (Cpp)"),
    ).toBeInTheDocument();
    fireEvent.keyDown(palette2, { key: "Enter" });

    await waitFor(() => {
      expect(useGraphStore.getState().focusedClusterNodeId).toBe(
        "dir:Semester-1/Cpp",
      );
    });
    expect(screen.getByText("Focus: Cpp")).toBeInTheDocument();

    // Reset focus via Show all button.
    fireEvent.click(screen.getByRole("button", { name: "Show all" }));
    expect(useGraphStore.getState().focusedClusterNodeId).toBeNull();

    // Open Quick Capture with Ctrl+N; verify collision preserves draft then valid title creates & opens note.
    fireEvent.keyDown(document.body, { key: "n", ctrlKey: true });
    const quickDialog = await screen.findByRole("dialog", {
      name: "Quick capture note",
    });
    const titleField = within(quickDialog).getByLabelText("Note title");
    const folderSelect = within(quickDialog).getByLabelText(
      "Destination folder",
    ) as HTMLSelectElement;
    expect(folderSelect.value).toBe("Semester-1/Cpp");

    const bodyField = within(quickDialog).getByLabelText(
      "Initial Markdown (optional)",
    );
    fireEvent.change(titleField, { target: { value: "Pointers" } });
    fireEvent.change(bodyField, { target: { value: "# RAII\nOwnership.\n" } });
    fireEvent.click(
      within(quickDialog).getByRole("button", { name: "Create note" }),
    );

    await waitFor(() => {
      expect(
        within(quickDialog).getByText("FILE_ALREADY_EXISTS"),
      ).toBeInTheDocument();
    });
    // Preserve draft content on collision.
    expect((bodyField as HTMLTextAreaElement).value).toBe(
      "# RAII\nOwnership.\n",
    );

    fireEvent.change(titleField, { target: { value: "RAII" } });
    fireEvent.click(
      within(quickDialog).getByRole("button", { name: "Create note" }),
    );

    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: "Quick capture note" }),
      ).not.toBeInTheDocument();
    });
    expect(useEditorStore.getState().activeRelativePath).toBe(
      "Semester-1/Cpp/RAII.md",
    );
  });

  it("previews subject export inclusions and requires explicit confirmation before overwriting existing files (E-25, E-26)", async () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};

    const exportCalls: ExportSubjectInput[] = [];
    let simulateDiskFailure = false;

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
        if (cmd === "get_watcher_status") {
          return { workspaceId: "ws-phase7", health: "active", active: true };
        }
        if (cmd === "select_workspace") {
          return BASE_SCAN.workspace;
        }
        if (cmd === "scan_workspace" || cmd === "refresh_workspace") {
          return BASE_SCAN;
        }
        if (cmd === "preview_subject_export") {
          const input = args?.input as SubjectExportPreviewInput;
          const files = [
            {
              relativePath: "Semester-1/Cpp/Pointers.md",
              title: "Pointers",
              section: "subjectNote" as const,
            },
            ...(input.includeLinkedNotes
              ? [
                  {
                    relativePath: "Semester-2/Math/Matrices.md",
                    title: "Matrices",
                    section: "linkedExternalNote" as const,
                    linkedFrom: ["Semester-1/Cpp/Pointers.md"],
                  },
                ]
              : []),
          ];
          return {
            subjectRelativePath: input.subjectRelativePath,
            subjectName: "Cpp",
            suggestedFileName: "Cpp-export.md",
            files,
            hasBrainstormBoard: input.includeBrainstorm,
            brainstormCardCount: input.includeBrainstorm ? 2 : 0,
            warnings: [],
          } satisfies SubjectExportPreview;
        }
        if (cmd === "pick_export_destination") {
          return {
            destinationPath: "/tmp/exports/Cpp-export.md",
            alreadyExists: true,
            insideWorkspace: false,
          } satisfies ExportDestinationSelection;
        }
        if (cmd === "export_subject") {
          const input = args?.input as ExportSubjectInput;
          exportCalls.push(input);
          if (!input.allowOverwrite) {
            throw {
              code: "FILE_ALREADY_EXISTS",
              message: "Export destination already exists.",
              path: input.destinationPath,
              recoverable: true,
              action: "confirm_overwrite",
            };
          }
          if (simulateDiskFailure) {
            simulateDiskFailure = false;
            throw {
              code: "DISK_WRITE_FAILED",
              message: "Simulated write failure",
              path: input.destinationPath,
              recoverable: true,
              action: "retry",
            };
          }
          return {
            destinationPath: input.destinationPath,
            exportedNoteCount: 1,
            linkedExternalCount: input.includeLinkedNotes ? 1 : 0,
            includedBrainstorm: input.includeBrainstorm,
            byteLength: 512,
            warnings: [],
          } satisfies ExportSubjectResult;
        }
        throw new Error(`Unexpected command ${cmd}`);
      },
    );

    render(<App />);
    const [chooseBtn] = screen.getAllByRole("button", {
      name: "Choose workspace",
    });
    if (chooseBtn) fireEvent.click(chooseBtn);

    await waitFor(() => {
      expect(screen.getByText("Study-Notes · 2 notes")).toBeInTheDocument();
    });

    const treeNav = screen.getByRole("navigation", { name: "Workspace tree" });
    fireEvent.click(within(treeNav).getByRole("button", { name: "Cpp" }));

    const exportBtn = screen.getByRole("button", { name: "Export subject" });
    fireEvent.click(exportBtn);

    const dialog = await screen.findByRole("dialog", {
      name: "Export subject as Markdown",
    });

    await waitFor(() => {
      expect(
        within(dialog).getByText("Semester-1/Cpp/Pointers.md"),
      ).toBeInTheDocument();
    });
    expect(
      within(dialog).queryByText("Semester-2/Math/Matrices.md"),
    ).not.toBeInTheDocument();

    // Toggle inclusion checkboxes.
    fireEvent.click(
      within(dialog).getByLabelText("Include external [[wikilink]] notes"),
    );
    fireEvent.click(
      within(dialog).getByLabelText("Include brainstorm board summary"),
    );

    await waitFor(() => {
      expect(
        within(dialog).getByText("Semester-2/Math/Matrices.md"),
      ).toBeInTheDocument();
      expect(within(dialog).getByText(/2 board cards/i)).toBeInTheDocument();
    });

    // Picking an existing file pauses and prompts overwrite confirmation without writing yet.
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Choose file & export" }),
    );
    await waitFor(() => {
      expect(
        within(dialog).getByText(/FILE_ALREADY_EXISTS/i),
      ).toBeInTheDocument();
    });
    expect(exportCalls).toHaveLength(0);

    // Simulated disk failure surfaces recoverable error without closing dialog (E-26).
    simulateDiskFailure = true;
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Overwrite existing file" }),
    );
    await waitFor(() => {
      expect(within(dialog).getByText("DISK_WRITE_FAILED")).toBeInTheDocument();
    });

    // Retry explicit overwrite succeeds and confirms byte size.
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Overwrite existing file" }),
    );
    await waitFor(() => {
      expect(
        within(dialog).getByText("Export written safely"),
      ).toBeInTheDocument();
    });
    expect(
      within(dialog).getByText("/tmp/exports/Cpp-export.md"),
    ).toBeInTheDocument();
    expect(exportCalls[1]?.allowOverwrite).toBe(true);
    expect(exportCalls[1]?.includeLinkedNotes).toBe(true);
    expect(exportCalls[1]?.includeBrainstorm).toBe(true);

    // Prevent unused `act` warning if any.
    await act(async () => {});
  });
});
