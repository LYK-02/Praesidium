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
import { CodeMirrorEditor } from "../../src/features/notes/CodeMirrorEditor";
import {
  isSafeLinkHref,
  renderSafeMarkdownHtml,
} from "../../src/features/notes/markdownPreview";
import { MarkdownPreview } from "../../src/features/notes/MarkdownPreview";
import type {
  CreateNoteResult,
  NoteDocument,
  WriteNoteResult,
} from "../../src/features/notes/types";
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

vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => invokeMock(...args),
}));

function buildFixtureScan(
  extraNotes: GraphNode[] = [],
  extraEdges: GraphEdge[] = [],
): WorkspaceScanResult {
  const baseNodes: GraphNode[] = [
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
      id: "note:Semester-1/Cpp/Variables.md",
      relativePath: "Semester-1/Cpp/Variables.md",
      name: "Variables",
      type: "note",
      parentId: "dir:Semester-1/Cpp",
      modifiedAt: 1733070000000,
      duplicateTitle: false,
    },
    {
      id: "note:Semester-1/Cpp/Pointers.md",
      relativePath: "Semester-1/Cpp/Pointers.md",
      name: "Pointers",
      type: "note",
      parentId: "dir:Semester-1/Cpp",
      modifiedAt: 1733070001000,
      duplicateTitle: false,
    },
  ];
  const baseEdges: GraphEdge[] = [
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
      id: "e-cpp-var",
      sourceId: "dir:Semester-1/Cpp",
      targetId: "note:Semester-1/Cpp/Variables.md",
      type: "hierarchy",
    },
    {
      id: "e-cpp-ptr",
      sourceId: "dir:Semester-1/Cpp",
      targetId: "note:Semester-1/Cpp/Pointers.md",
      type: "hierarchy",
    },
  ];

  const allNodes = [...baseNodes, ...extraNotes];
  return {
    workspace: {
      id: "ws-notes-test",
      name: "Study-Notes",
      rootPath: "/tmp/Study-Notes",
    },
    nodes: allNodes,
    edges: [...baseEdges, ...extraEdges],
    warnings: [],
    totalFolders: 2,
    totalNotes: 2 + extraNotes.length,
    scannedAt: Date.now(),
  };
}

interface FakeFileRecord {
  title: string;
  content: string;
  revision: string;
  modifiedAt: number;
}

function setupStatefulWorkspaceMock(
  initialFiles: Record<string, FakeFileRecord>,
) {
  const files = new Map<string, FakeFileRecord>(Object.entries(initialFiles));
  const extraNodes: GraphNode[] = [];
  const extraEdges: GraphEdge[] = [];
  let revCounter = 10;

  (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};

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
        return buildFixtureScan().workspace;
      }
      if (cmd === "scan_workspace" || cmd === "refresh_workspace") {
        return buildFixtureScan(extraNodes, extraEdges);
      }
      if (cmd === "read_note") {
        const relativePath = String(args?.relativePath ?? "");
        const rec = files.get(relativePath);
        if (!rec) {
          throw {
            code: "PATH_NOT_FOUND",
            message: "Note file does not exist on disk.",
            path: relativePath,
            recoverable: true,
            action: "reload",
          };
        }
        const doc: NoteDocument = {
          relativePath,
          title: rec.title,
          content: rec.content,
          revision: rec.revision,
          modifiedAt: rec.modifiedAt,
          byteLength: rec.content.length,
          lineCount: rec.content ? rec.content.split("\n").length : 1,
        };
        return doc;
      }
      if (cmd === "write_note") {
        const relativePath = String(args?.relativePath ?? "");
        const content = String(args?.content ?? "");
        const expectedRevision = String(args?.expectedRevision ?? "");
        const allowRecreateMissing = Boolean(args?.allowRecreateMissing);

        const existing = files.get(relativePath);
        if (!existing) {
          if (!allowRecreateMissing) {
            throw {
              code: "PATH_NOT_FOUND",
              message:
                "This note was moved or deleted externally since it was opened.",
              path: relativePath,
              recoverable: true,
              action: "resolve_conflict",
            };
          }
        } else if (existing.revision !== expectedRevision) {
          throw {
            code: "FILE_CONFLICT",
            message: "The note changed externally on disk since it was opened.",
            path: relativePath,
            recoverable: true,
            action: "resolve_conflict",
          };
        }

        revCounter += 1;
        const nextRev = `sha256:rev-${revCounter}`;
        const title =
          relativePath.split("/").pop()?.replace(/\.md$/i, "") ?? "Note";
        const modifiedAt = Date.now();
        files.set(relativePath, {
          title,
          content,
          revision: nextRev,
          modifiedAt,
        });
        const writeRes: WriteNoteResult = {
          relativePath,
          revision: nextRev,
          modifiedAt,
          byteLength: content.length,
          lineCount: content ? content.split("\n").length : 1,
        };
        return writeRes;
      }
      if (cmd === "create_note") {
        const folder = String(args?.folderRelativePath ?? "");
        const title = String(args?.title ?? "").trim();
        const content = String(args?.content ?? "");
        const cleanTitle = title.replace(/\.md$/i, "");
        const relPath = folder
          ? `${folder}/${cleanTitle}.md`
          : `${cleanTitle}.md`;

        if (files.has(relPath)) {
          throw {
            code: "FILE_ALREADY_EXISTS",
            message: `A note named \`${cleanTitle}.md\` already exists in this folder.`,
            path: relPath,
            recoverable: true,
          };
        }

        revCounter += 1;
        const revision = `sha256:rev-${revCounter}`;
        const modifiedAt = Date.now();
        files.set(relPath, {
          title: cleanTitle,
          content,
          revision,
          modifiedAt,
        });
        const nodeId = `note:${relPath}`;
        const parentId = folder ? `dir:${folder}` : "root";
        extraNodes.push({
          id: nodeId,
          relativePath: relPath,
          name: cleanTitle,
          type: "note",
          parentId,
          modifiedAt,
          duplicateTitle: false,
        });
        extraEdges.push({
          id: `e-${parentId}-${cleanTitle}`,
          sourceId: parentId,
          targetId: nodeId,
          type: "hierarchy",
        });

        const res: CreateNoteResult = {
          nodeId,
          document: {
            relativePath: relPath,
            title: cleanTitle,
            content,
            revision,
            modifiedAt,
            byteLength: content.length,
            lineCount: content ? content.split("\n").length : 1,
          },
        };
        return res;
      }
      throw new Error(`Unexpected command ${cmd}`);
    },
  );

  return {
    files,
    setRevisionAndContent: (path: string, content: string, rev: string) => {
      const existing = files.get(path);
      files.set(path, {
        title: existing?.title ?? "Note",
        content,
        revision: rev,
        modifiedAt: Date.now(),
      });
    },
  };
}

async function openSeededWorkspace() {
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
    expect(screen.getByText("Study-Notes · 2 notes")).toBeInTheDocument();
  });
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

describe("Phase 2 Notes, CodeMirror, Preview Security & Conflicts", () => {
  it("sanitizes untrusted Markdown HTML, blocks unsafe URL schemes, strips tracker images, and prevents link navigation", () => {
    const unsafeMd = [
      "# Safe Heading",
      "",
      "<script>window.__xss = 1;</script>",
      '<img src="https://tracker.invalid/pixel.png" alt="Tracking" onerror="window.__xss=2" />',
      '<svg onload="alert(1)"><circle r="10"/></svg>',
      '<iframe src="https://evil.invalid"></iframe>',
      "",
      "[XSS Link](javascript:alert(1))",
      "[VBS Link](vbscript:msgbox(1))",
      "[Data HTML](data:text/html,<script>alert(1)</script>)",
      "[Safe External](https://example.org/docs)",
    ].join("\n");

    const html = renderSafeMarkdownHtml(unsafeMd);
    expect(html).toContain("<h1>Safe Heading</h1>");
    expect(html.toLowerCase()).not.toContain("<script");
    expect(html.toLowerCase()).not.toContain("onerror");
    expect(html.toLowerCase()).not.toContain("onload");
    expect(html.toLowerCase()).not.toContain("<svg");
    expect(html.toLowerCase()).not.toContain("<iframe");
    expect(html.toLowerCase()).not.toContain("javascript:");
    expect(html.toLowerCase()).not.toContain("vbscript:");
    expect(html.toLowerCase()).not.toContain("data:text/html");
    expect(html).not.toContain("https://tracker.invalid");

    expect(isSafeLinkHref("java\tscript:alert(1)")).toBe(false);
    expect(isSafeLinkHref("#section-1")).toBe(true);
    expect(isSafeLinkHref("https://example.org")).toBe(true);

    render(<MarkdownPreview content={unsafeMd} />);
    const safeLink = screen.getByRole("link", { name: "Safe External" });
    expect(safeLink).toHaveAttribute("rel", "noopener noreferrer");
    fireEvent.click(safeLink);
    expect(
      screen.getByText(/Link navigation blocked in offline preview/i),
    ).toBeInTheDocument();
  });

  it("mounts CodeMirror 6 cleanly and resets document state across docKey switches", () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <CodeMirrorEditor
        docKey="note-a:1"
        value="# Alpha note"
        ariaLabel="Test editor"
        onChange={onChange}
      />,
    );

    const host = screen.getByTestId("codemirror-host");
    expect(host).toHaveTextContent("# Alpha note");

    rerender(
      <CodeMirrorEditor
        docKey="note-b:2"
        value="# Beta note"
        ariaLabel="Test editor"
        onChange={onChange}
      />,
    );
    expect(host).toHaveTextContent("# Beta note");
    expect(host).not.toHaveTextContent("# Alpha note");
  });

  it("opens note in CodeMirror, renders sanitized preview, saves edits, and preserves content on reopen", async () => {
    const { files } = setupStatefulWorkspaceMock({
      "Semester-1/Cpp/Variables.md": {
        title: "Variables",
        content: "# Variables\n\nInitial C++ note.",
        revision: "sha256:var-v1",
        modifiedAt: 1733070000000,
      },
      "Semester-1/Cpp/Pointers.md": {
        title: "Pointers",
        content: "# Pointers\n\nAddress arithmetic.",
        revision: "sha256:ptr-v1",
        modifiedAt: 1733070001000,
      },
    });

    await openSeededWorkspace();

    const treeNav = screen.getByRole("navigation", { name: "Workspace tree" });
    fireEvent.click(within(treeNav).getByRole("button", { name: "Variables" }));

    await waitFor(() => {
      expect(screen.getByTestId("note-save-status")).toHaveTextContent("Saved");
    });
    expect(screen.getByTestId("codemirror-host")).toHaveTextContent(
      "# Variables",
    );

    act(() => {
      useEditorStore
        .getState()
        .setBuffer("# Variables\n\nUpdated with `std::span` notes.");
    });

    expect(screen.getByTestId("note-save-status")).toHaveTextContent(
      "Unsaved edits",
    );

    // Toggle Preview and verify rendered Markdown content.
    fireEvent.click(screen.getByRole("tab", { name: "Preview" }));
    const preview = screen.getByTestId("markdown-preview");
    expect(preview).toHaveTextContent("Updated with std::span notes.");

    // Save via Save button and check disk persistence.
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(screen.getByTestId("note-save-status")).toHaveTextContent("Saved");
    });
    expect(files.get("Semester-1/Cpp/Variables.md")?.content).toBe(
      "# Variables\n\nUpdated with `std::span` notes.",
    );

    // Switch to Pointers, then reopen Variables to verify full round trip.
    fireEvent.click(within(treeNav).getByRole("button", { name: "Pointers" }));
    await waitFor(() => {
      expect(
        screen.getByText("Semester-1/Cpp/Pointers.md"),
      ).toBeInTheDocument();
    });

    fireEvent.click(within(treeNav).getByRole("button", { name: "Variables" }));
    await waitFor(() => {
      expect(screen.getByTestId("markdown-preview")).toHaveTextContent(
        "Updated with std::span notes.",
      );
    });
  });

  it("preserves unsaved editor buffer when save fails with permission/disk error and recovers on retry", async () => {
    let failWrites = true;
    setupStatefulWorkspaceMock({
      "Semester-1/Cpp/Variables.md": {
        title: "Variables",
        content: "# Variables\nOriginal.",
        revision: "sha256:var-v1",
        modifiedAt: 1733070000000,
      },
      "Semester-1/Cpp/Pointers.md": {
        title: "Pointers",
        content: "# Pointers",
        revision: "sha256:ptr-v1",
        modifiedAt: 1733070001000,
      },
    });

    const baseImpl = invokeMock.getMockImplementation();
    invokeMock.mockImplementation(
      async (cmd: string, args?: Record<string, unknown>) => {
        if (cmd === "write_note" && failWrites) {
          throw {
            code: "DISK_WRITE_FAILED",
            message: "No space left on device. Unsaved buffer preserved.",
            path: "Semester-1/Cpp/Variables.md",
            recoverable: true,
            action: "retry",
          };
        }
        return baseImpl?.(cmd, args);
      },
    );

    await openSeededWorkspace();
    const treeNav = screen.getByRole("navigation", { name: "Workspace tree" });
    fireEvent.click(within(treeNav).getByRole("button", { name: "Variables" }));

    await waitFor(() => {
      expect(screen.getByTestId("note-save-status")).toHaveTextContent("Saved");
    });

    act(() => {
      useEditorStore
        .getState()
        .setBuffer("# Variables\nImportant unsaved study notes.");
    });

    // Save via Ctrl+S shortcut (`keyDown` on window).
    fireEvent.keyDown(window, { key: "s", ctrlKey: true });

    const errorBanner = await screen.findByTestId("note-error-banner");
    expect(errorBanner).toHaveTextContent("DISK_WRITE_FAILED");
    // Unsaved edits remain intact inside CodeMirror & store!
    expect(screen.getByTestId("codemirror-host")).toHaveTextContent(
      "Important unsaved study notes.",
    );
    expect(useEditorStore.getState().buffer).toBe(
      "# Variables\nImportant unsaved study notes.",
    );

    // Retry succeeds cleanly once disk condition clears.
    failWrites = false;
    fireEvent.click(
      within(errorBanner).getByRole("button", { name: "Retry save" }),
    );
    await waitFor(() => {
      expect(screen.getByTestId("note-save-status")).toHaveTextContent("Saved");
    });
  });

  it("detects external modification conflict, displays compare view, and only overwrites after confirmation", async () => {
    const { files, setRevisionAndContent } = setupStatefulWorkspaceMock({
      "Semester-1/Cpp/Variables.md": {
        title: "Variables",
        content: "# Variables\nBaseline",
        revision: "sha256:var-v1",
        modifiedAt: 1733070000000,
      },
      "Semester-1/Cpp/Pointers.md": {
        title: "Pointers",
        content: "# Pointers",
        revision: "sha256:ptr-v1",
        modifiedAt: 1733070001000,
      },
    });

    await openSeededWorkspace();
    const treeNav = screen.getByRole("navigation", { name: "Workspace tree" });
    fireEvent.click(within(treeNav).getByRole("button", { name: "Variables" }));
    await waitFor(() => {
      expect(screen.getByTestId("note-save-status")).toHaveTextContent("Saved");
    });

    // Simulate external edit while user edits locally.
    setRevisionAndContent(
      "Semester-1/Cpp/Variables.md",
      "# Variables\nExternal editor line",
      "sha256:external-v2",
    );
    act(() => {
      useEditorStore.getState().setBuffer("# Variables\nLocal user line");
    });

    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    const conflictBanner = await screen.findByTestId("note-conflict-banner");
    expect(conflictBanner).toHaveTextContent("FILE_CONFLICT");
    // External version on disk was NOT overwritten.
    expect(files.get("Semester-1/Cpp/Variables.md")?.content).toBe(
      "# Variables\nExternal editor line",
    );

    // Wait for automatic inspection of disk copy to complete.
    await waitFor(() => {
      expect(
        within(conflictBanner).getByRole("button", { name: "Compare disk" }),
      ).not.toBeDisabled();
    });

    fireEvent.click(
      within(conflictBanner).getByRole("button", { name: "Compare disk" }),
    );
    const compare = await screen.findByTestId("conflict-compare");
    expect(compare).toHaveTextContent("External editor line");
    expect(compare).toHaveTextContent("Local user line");

    // Two-step confirmation for Keep local & overwrite.
    fireEvent.click(
      within(conflictBanner).getByRole("button", {
        name: "Keep local & overwrite",
      }),
    );
    fireEvent.click(
      within(conflictBanner).getByRole("button", {
        name: "Confirm overwrite disk",
      }),
    );

    await waitFor(() => {
      expect(screen.getByTestId("note-save-status")).toHaveTextContent("Saved");
    });
    expect(files.get("Semester-1/Cpp/Variables.md")?.content).toBe(
      "# Variables\nLocal user line",
    );
  });

  it("preserves buffer on externally deleted open note and guards dirty note/workspace switches", async () => {
    const { files } = setupStatefulWorkspaceMock({
      "Semester-1/Cpp/Variables.md": {
        title: "Variables",
        content: "# Variables\nLine A",
        revision: "sha256:var-v1",
        modifiedAt: 1733070000000,
      },
      "Semester-1/Cpp/Pointers.md": {
        title: "Pointers",
        content: "# Pointers\nLine B",
        revision: "sha256:ptr-v1",
        modifiedAt: 1733070001000,
      },
    });

    await openSeededWorkspace();
    const treeNav = screen.getByRole("navigation", { name: "Workspace tree" });
    fireEvent.click(within(treeNav).getByRole("button", { name: "Variables" }));
    await waitFor(() => {
      expect(screen.getByTestId("note-save-status")).toHaveTextContent("Saved");
    });

    // Make local edits -> try switching to Pointers -> Cancel keeps Variables dirty.
    act(() => {
      useEditorStore.getState().setBuffer("# Variables\nUnsaved draft");
    });
    fireEvent.click(within(treeNav).getByRole("button", { name: "Pointers" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Unsaved edits in Variables");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(useEditorStore.getState().activeRelativePath).toBe(
      "Semester-1/Cpp/Variables.md",
    );

    // Externally delete Variables.md before Save -> shows Missing banner without losing buffer.
    files.delete("Semester-1/Cpp/Variables.md");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    const missingBanner = await screen.findByTestId("note-missing-banner");
    expect(missingBanner).toHaveTextContent("PATH_NOT_FOUND");
    expect(useEditorStore.getState().buffer).toBe("# Variables\nUnsaved draft");

    // Recreate file explicitly.
    fireEvent.click(
      within(missingBanner).getByRole("button", { name: "Recreate file" }),
    );
    await waitFor(() => {
      expect(screen.getByTestId("note-save-status")).toHaveTextContent("Saved");
    });
    expect(files.get("Semester-1/Cpp/Variables.md")?.content).toBe(
      "# Variables\nUnsaved draft",
    );
  });

  it("prevents overwrite on create_note filename collision and opens created note after valid creation", async () => {
    const { files } = setupStatefulWorkspaceMock({
      "Semester-1/Cpp/Variables.md": {
        title: "Variables",
        content: "# Existing Variables",
        revision: "sha256:var-v1",
        modifiedAt: 1733070000000,
      },
      "Semester-1/Cpp/Pointers.md": {
        title: "Pointers",
        content: "# Pointers",
        revision: "sha256:ptr-v1",
        modifiedAt: 1733070001000,
      },
    });

    await openSeededWorkspace();
    fireEvent.click(screen.getByRole("button", { name: "New note" }));

    const modal = await screen.findByRole("dialog");
    fireEvent.change(within(modal).getByLabelText("Note title"), {
      target: { value: "Variables" },
    });
    fireEvent.change(within(modal).getByLabelText("Destination folder"), {
      target: { value: "Semester-1/Cpp" },
    });
    fireEvent.click(within(modal).getByRole("button", { name: "Create note" }));

    await waitFor(() => {
      expect(
        within(modal).getByText("FILE_ALREADY_EXISTS"),
      ).toBeInTheDocument();
    });
    expect(files.get("Semester-1/Cpp/Variables.md")?.content).toBe(
      "# Existing Variables",
    );

    // Enter a fresh title -> creates note, refreshes workspace, and opens in CodeMirror.
    fireEvent.change(within(modal).getByLabelText("Note title"), {
      target: { value: "Smart Pointers" },
    });
    fireEvent.click(within(modal).getByRole("button", { name: "Create note" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    await waitFor(() => {
      expect(
        screen.getByText("Semester-1/Cpp/Smart Pointers.md"),
      ).toBeInTheDocument();
    });
    expect(screen.getByTestId("note-save-status")).toHaveTextContent("Saved");
    expect(files.get("Semester-1/Cpp/Smart Pointers.md")?.content).toContain(
      "# Smart Pointers",
    );
  });

  it("guards dirty edits when switching workspaces and handles INVALID_UTF8 / reload confirmation", async () => {
    const { setRevisionAndContent } = setupStatefulWorkspaceMock({
      "Semester-1/Cpp/Variables.md": {
        title: "Variables",
        content: "# Variables\nOriginal disk text.",
        revision: "sha256:var-v1",
        modifiedAt: 1733070000000,
      },
      "Semester-1/Cpp/Pointers.md": {
        title: "Pointers",
        content: "# Pointers",
        revision: "sha256:ptr-v1",
        modifiedAt: 1733070001000,
      },
    });

    await openSeededWorkspace();
    const treeNav = screen.getByRole("navigation", { name: "Workspace tree" });
    fireEvent.click(within(treeNav).getByRole("button", { name: "Variables" }));
    await waitFor(() => {
      expect(screen.getByTestId("note-save-status")).toHaveTextContent("Saved");
    });

    // Make dirty edits and attempt Reload -> requires explicit discard confirmation.
    act(() => {
      useEditorStore.getState().setBuffer("# Variables\nTemporary dirty text.");
    });
    setRevisionAndContent(
      "Semester-1/Cpp/Variables.md",
      "# Variables\nFresh disk copy.",
      "sha256:var-v2",
    );
    fireEvent.click(screen.getByRole("button", { name: "Reload" }));
    expect(
      screen.getByText(/Reloading will discard unsaved local edits/i),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Discard & reload" }));
    await waitFor(() => {
      expect(useEditorStore.getState().buffer).toBe(
        "# Variables\nFresh disk copy.",
      );
    });
    expect(screen.getByTestId("note-save-status")).toHaveTextContent("Saved");

    // Edit again and trigger Change workspace -> must prompt UnsavedChangesModal (E-23).
    act(() => {
      useEditorStore
        .getState()
        .setBuffer("# Variables\nUnsaved before switch.");
    });
    fireEvent.click(screen.getByRole("button", { name: "Change workspace" }));
    const wsDialog = await screen.findByRole("dialog");
    expect(wsDialog).toHaveTextContent(
      /You have unsaved changes before changing workspaces/i,
    );
    fireEvent.click(
      within(wsDialog).getByRole("button", { name: "Discard changes" }),
    );
    await waitFor(() => {
      expect(invokeMock).toHaveBeenCalledWith("select_workspace");
    });

    // Opening a corrupt non-UTF-8 note surfaces INVALID_UTF8 error banner safely.
    const baseImpl = invokeMock.getMockImplementation();
    invokeMock.mockImplementation(
      async (cmd: string, args?: Record<string, unknown>) => {
        if (
          cmd === "read_note" &&
          args?.relativePath === "Semester-1/Cpp/Pointers.md"
        ) {
          throw {
            code: "INVALID_UTF8",
            message:
              "Note contains invalid UTF-8 bytes and was left untouched to prevent corruption.",
            path: "Semester-1/Cpp/Pointers.md",
            recoverable: false,
          };
        }
        return baseImpl?.(cmd, args);
      },
    );

    const updatedNav = screen.getByRole("navigation", {
      name: "Workspace tree",
    });
    fireEvent.click(
      within(updatedNav).getByRole("button", { name: "Pointers" }),
    );
    const errBanner = await screen.findByTestId("note-error-banner");
    expect(errBanner).toHaveTextContent("INVALID_UTF8");
  });
});
