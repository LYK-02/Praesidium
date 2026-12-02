import { create } from "zustand";
import { createNote, readNote, writeNote } from "../features/notes/notesClient";
import type { CreateNoteResult, NoteDocument } from "../features/notes/types";
import type { WorkspaceChangedEvent } from "../features/watcher/types";
import type { AppError } from "../features/workspace/types";

export type EditorStatus =
  | "idle"
  | "loading"
  | "clean"
  | "dirty"
  | "saving"
  | "error"
  | "conflict"
  | "missing";

export type EditorViewMode = "edit" | "preview" | "split";

export interface ConflictState {
  diskContent?: string;
  diskRevision?: string;
  diskModifiedAt?: number;
  missingOnDisk: boolean;
  movedToRelativePath?: string;
  detectedAt: number;
  checking: boolean;
  checkError?: AppError;
}

export type PendingNavigation =
  | {
      kind: "open_note";
      workspaceId: string;
      targetRelativePath: string;
      targetNodeId: string;
    }
  | {
      kind: "switch_workspace";
    }
  | {
      kind: "create_note";
      folderRelativePath: string;
    };

interface EditorStoreState {
  workspaceId: string | null;
  activeRelativePath: string | null;
  activeTitle: string | null;
  savedContent: string;
  buffer: string;
  revision: string | null;
  modifiedAt: number | null;
  byteLength: number;
  lineCount: number;
  status: EditorStatus;
  viewMode: EditorViewMode;
  error: AppError | null;
  conflict: ConflictState | null;
  externalUpdateNotice: string | null;
  loadSeq: number;
  editorDocVersion: number;
  pendingNavigation: PendingNavigation | null;

  hasUnsavedChanges: () => boolean;
  openNote: (
    workspaceId: string,
    relativePath: string,
    targetNodeId: string,
  ) => Promise<boolean>;
  forceOpenNote: (
    workspaceId: string,
    relativePath: string,
  ) => Promise<boolean>;
  setBuffer: (nextBuffer: string) => void;
  setViewMode: (mode: EditorViewMode) => void;
  saveNote: () => Promise<boolean>;
  reloadFromDisk: () => Promise<boolean>;
  overwriteConflictWithLocal: () => Promise<boolean>;
  recreateMissingNote: () => Promise<boolean>;
  createNewNote: (
    workspaceId: string,
    folderRelativePath: string,
    title: string,
    initialContent: string,
  ) => Promise<CreateNoteResult>;
  requestWorkspaceSwitch: () => boolean;
  requestCreateNote: (folderRelativePath: string) => boolean;
  clearPendingNavigation: () => void;
  discardAndExecutePending: () => Promise<PendingNavigation | null>;
  saveAndExecutePending: () => Promise<PendingNavigation | null>;
  applyExternalWorkspaceChanges: (
    event: WorkspaceChangedEvent,
  ) => Promise<string | null>;
  openMovedTarget: () => Promise<string | null>;
  dismissExternalUpdateNotice: () => void;
  clearError: () => void;
  reset: () => void;
}

const INITIAL_EDITOR_STATE = {
  workspaceId: null as string | null,
  activeRelativePath: null as string | null,
  activeTitle: null as string | null,
  savedContent: "",
  buffer: "",
  revision: null as string | null,
  modifiedAt: null as number | null,
  byteLength: 0,
  lineCount: 0,
  status: "idle" as EditorStatus,
  viewMode: "edit" as EditorViewMode,
  error: null as AppError | null,
  conflict: null as ConflictState | null,
  externalUpdateNotice: null as string | null,
  loadSeq: 0,
  editorDocVersion: 0,
  pendingNavigation: null as PendingNavigation | null,
};

function applyLoadedDocument(
  doc: NoteDocument,
  workspaceId: string,
  prevVersion: number,
) {
  return {
    workspaceId,
    activeRelativePath: doc.relativePath,
    activeTitle: doc.title,
    savedContent: doc.content,
    buffer: doc.content,
    revision: doc.revision,
    modifiedAt: doc.modifiedAt ?? null,
    byteLength: doc.byteLength,
    lineCount: doc.lineCount,
    status: "clean" as EditorStatus,
    error: null,
    conflict: null,
    externalUpdateNotice: null,
    editorDocVersion: prevVersion + 1,
    pendingNavigation: null,
  };
}

export const useEditorStore = create<EditorStoreState>((set, get) => ({
  ...INITIAL_EDITOR_STATE,

  hasUnsavedChanges: () => {
    const state = get();
    if (!state.activeRelativePath) {
      return false;
    }
    return (
      state.buffer !== state.savedContent ||
      (state.status === "missing" &&
        (state.buffer.length > 0 || state.savedContent.length > 0))
    );
  },

  openNote: async (workspaceId, relativePath, targetNodeId) => {
    const current = get();
    if (
      current.workspaceId === workspaceId &&
      current.activeRelativePath === relativePath &&
      current.status !== "idle" &&
      current.status !== "error"
    ) {
      return true;
    }

    if (current.hasUnsavedChanges()) {
      set({
        pendingNavigation: {
          kind: "open_note",
          workspaceId,
          targetRelativePath: relativePath,
          targetNodeId,
        },
      });
      return false;
    }

    return get().forceOpenNote(workspaceId, relativePath);
  },

  forceOpenNote: async (workspaceId, relativePath) => {
    const reqSeq = get().loadSeq + 1;
    const derivedTitle =
      relativePath.split("/").pop()?.replace(/\.md$/i, "") ?? "Note";
    set({
      loadSeq: reqSeq,
      workspaceId,
      activeRelativePath: relativePath,
      activeTitle: derivedTitle,
      status: "loading",
      error: null,
      conflict: null,
      pendingNavigation: null,
    });

    try {
      const doc = await readNote(workspaceId, relativePath);
      if (get().loadSeq !== reqSeq) {
        return false;
      }
      set((state) =>
        applyLoadedDocument(doc, workspaceId, state.editorDocVersion),
      );
      return true;
    } catch (err) {
      if (get().loadSeq !== reqSeq) {
        return false;
      }
      const appErr = err as AppError;
      set((state) => ({
        status: appErr.code === "PATH_NOT_FOUND" ? "missing" : "error",
        savedContent: "",
        buffer: "",
        revision: null,
        modifiedAt: null,
        byteLength: 0,
        lineCount: 0,
        error: appErr,
        conflict:
          appErr.code === "PATH_NOT_FOUND"
            ? {
                missingOnDisk: true,
                detectedAt: Date.now(),
                checking: false,
              }
            : null,
        editorDocVersion: state.editorDocVersion + 1,
      }));
      return false;
    }
  },

  setBuffer: (nextBuffer) =>
    set((state) => {
      if (state.status === "conflict" || state.status === "missing") {
        return { buffer: nextBuffer };
      }
      return {
        buffer: nextBuffer,
        status: nextBuffer === state.savedContent ? "clean" : "dirty",
      };
    }),

  setViewMode: (mode) => set({ viewMode: mode }),

  saveNote: async () => {
    const state = get();
    if (!state.workspaceId || !state.activeRelativePath) {
      return false;
    }
    if (state.status === "saving" || state.status === "loading") {
      return false;
    }
    if (state.status === "conflict") {
      return false;
    }
    if (state.status === "missing") {
      return false;
    }
    if (state.revision === null) {
      return false;
    }

    const { workspaceId, activeRelativePath, buffer, revision } = state;
    set({ status: "saving", error: null });

    try {
      const res = await writeNote(
        workspaceId,
        activeRelativePath,
        buffer,
        revision,
        false,
      );
      if (get().activeRelativePath !== activeRelativePath) {
        return false;
      }
      set((latest) => ({
        savedContent: buffer,
        revision: res.revision,
        modifiedAt: res.modifiedAt ?? null,
        byteLength: res.byteLength,
        lineCount: res.lineCount,
        status: latest.buffer === buffer ? "clean" : "dirty",
        error: null,
        conflict: null,
      }));
      return true;
    } catch (err) {
      if (get().activeRelativePath !== activeRelativePath) {
        return false;
      }
      const appErr = err as AppError;
      if (appErr.code === "FILE_CONFLICT") {
        set({
          status: "conflict",
          error: appErr,
          conflict: {
            missingOnDisk: false,
            detectedAt: Date.now(),
            checking: true,
          },
        });
        try {
          const diskDoc = await readNote(workspaceId, activeRelativePath);
          if (get().activeRelativePath === activeRelativePath) {
            set((latest) => ({
              conflict: latest.conflict
                ? {
                    ...latest.conflict,
                    diskContent: diskDoc.content,
                    diskRevision: diskDoc.revision,
                    diskModifiedAt: diskDoc.modifiedAt,
                    checking: false,
                  }
                : null,
            }));
          }
        } catch (readErr) {
          if (get().activeRelativePath === activeRelativePath) {
            const readAppErr = readErr as AppError;
            set((latest) => ({
              conflict: latest.conflict
                ? {
                    ...latest.conflict,
                    missingOnDisk: readAppErr.code === "PATH_NOT_FOUND",
                    checking: false,
                    checkError: readAppErr,
                  }
                : null,
            }));
          }
        }
        return false;
      }

      if (appErr.code === "PATH_NOT_FOUND") {
        set({
          status: "missing",
          error: appErr,
          conflict: {
            missingOnDisk: true,
            detectedAt: Date.now(),
            checking: false,
          },
        });
        return false;
      }

      // Preserve unsaved `buffer` and `savedContent` intact on all write failures (`E-13`, `E-14`).
      set({
        status: "error",
        error: appErr,
      });
      return false;
    }
  },

  reloadFromDisk: async () => {
    const state = get();
    if (!state.workspaceId || !state.activeRelativePath) {
      return false;
    }
    return get().forceOpenNote(state.workspaceId, state.activeRelativePath);
  },

  overwriteConflictWithLocal: async () => {
    const state = get();
    if (!state.workspaceId || !state.activeRelativePath) {
      return false;
    }
    const { workspaceId, activeRelativePath, buffer } = state;
    let targetRevision = state.conflict?.diskRevision;

    if (!targetRevision) {
      try {
        const diskDoc = await readNote(workspaceId, activeRelativePath);
        targetRevision = diskDoc.revision;
      } catch (err) {
        const appErr = err as AppError;
        set({
          status: appErr.code === "PATH_NOT_FOUND" ? "missing" : "error",
          error: appErr,
        });
        return false;
      }
    }

    set({ status: "saving", error: null });
    try {
      const res = await writeNote(
        workspaceId,
        activeRelativePath,
        buffer,
        targetRevision,
        false,
      );
      set((latest) => ({
        savedContent: buffer,
        revision: res.revision,
        modifiedAt: res.modifiedAt ?? null,
        byteLength: res.byteLength,
        lineCount: res.lineCount,
        status: latest.buffer === buffer ? "clean" : "dirty",
        error: null,
        conflict: null,
      }));
      return true;
    } catch (err) {
      const appErr = err as AppError;
      if (appErr.code === "FILE_CONFLICT") {
        // Another external edit occurred during confirmation; refresh conflict preview safely.
        set({
          status: "conflict",
          error: appErr,
          conflict: {
            missingOnDisk: false,
            detectedAt: Date.now(),
            checking: true,
          },
        });
        try {
          const fresh = await readNote(workspaceId, activeRelativePath);
          set({
            conflict: {
              diskContent: fresh.content,
              diskRevision: fresh.revision,
              diskModifiedAt: fresh.modifiedAt,
              missingOnDisk: false,
              detectedAt: Date.now(),
              checking: false,
            },
          });
        } catch {
          // Leave existing conflict state with check halted.
          set((latest) => ({
            conflict: latest.conflict
              ? { ...latest.conflict, checking: false }
              : null,
          }));
        }
        return false;
      }
      set({
        status: appErr.code === "PATH_NOT_FOUND" ? "missing" : "error",
        error: appErr,
      });
      return false;
    }
  },

  recreateMissingNote: async () => {
    const state = get();
    if (!state.workspaceId || !state.activeRelativePath) {
      return false;
    }
    const { workspaceId, activeRelativePath, buffer } = state;
    set({ status: "saving", error: null });
    try {
      const res = await writeNote(
        workspaceId,
        activeRelativePath,
        buffer,
        "",
        true,
      );
      set((latest) => ({
        savedContent: buffer,
        revision: res.revision,
        modifiedAt: res.modifiedAt ?? null,
        byteLength: res.byteLength,
        lineCount: res.lineCount,
        status: latest.buffer === buffer ? "clean" : "dirty",
        error: null,
        conflict: null,
      }));
      return true;
    } catch (err) {
      set({
        status: "error",
        error: err as AppError,
      });
      return false;
    }
  },

  createNewNote: async (
    workspaceId,
    folderRelativePath,
    title,
    initialContent,
  ) => {
    const created = await createNote(
      workspaceId,
      folderRelativePath,
      title,
      initialContent,
    );
    set((state) => ({
      ...applyLoadedDocument(
        created.document,
        workspaceId,
        state.editorDocVersion,
      ),
      loadSeq: state.loadSeq + 1,
    }));
    return created;
  },

  requestWorkspaceSwitch: () => {
    if (!get().hasUnsavedChanges()) {
      return true;
    }
    set({ pendingNavigation: { kind: "switch_workspace" } });
    return false;
  },

  requestCreateNote: (folderRelativePath) => {
    if (!get().hasUnsavedChanges()) {
      return true;
    }
    set({
      pendingNavigation: { kind: "create_note", folderRelativePath },
    });
    return false;
  },

  clearPendingNavigation: () => set({ pendingNavigation: null }),

  discardAndExecutePending: async () => {
    const pending = get().pendingNavigation;
    if (!pending) {
      return null;
    }
    if (pending.kind === "open_note") {
      await get().forceOpenNote(
        pending.workspaceId,
        pending.targetRelativePath,
      );
      return pending;
    }
    if (pending.kind === "create_note") {
      set({ pendingNavigation: null });
      return pending;
    }
    set({ ...INITIAL_EDITOR_STATE, loadSeq: get().loadSeq + 1 });
    return pending;
  },

  saveAndExecutePending: async () => {
    const pending = get().pendingNavigation;
    if (!pending) {
      return null;
    }
    const saved = await get().saveNote();
    if (!saved) {
      return null;
    }
    if (pending.kind === "open_note") {
      await get().forceOpenNote(
        pending.workspaceId,
        pending.targetRelativePath,
      );
      return pending;
    }
    if (pending.kind === "create_note") {
      set({ pendingNavigation: null });
      return pending;
    }
    set({ ...INITIAL_EDITOR_STATE, loadSeq: get().loadSeq + 1 });
    return pending;
  },

  applyExternalWorkspaceChanges: async (event) => {
    const state = get();
    const { workspaceId, activeRelativePath } = state;
    if (
      !workspaceId ||
      !activeRelativePath ||
      workspaceId !== event.workspaceId
    ) {
      return null;
    }

    if (event.workspaceMissing) {
      set({
        status: "missing",
        error: {
          code: "WORKSPACE_NOT_FOUND",
          message:
            "Workspace folder disappeared on disk. Unsaved local text is preserved.",
          path: activeRelativePath,
          recoverable: true,
          action: "choose_workspace",
        },
        conflict: {
          missingOnDisk: true,
          detectedAt: Date.now(),
          checking: false,
        },
      });
      return null;
    }

    if (state.status === "saving" || state.status === "loading") {
      return null;
    }

    // Check direct note hit OR ancestor folder delete/rename hit.
    const movedOrDeletedDir = event.changes.find((c) => {
      if (!c.isDir) {
        return false;
      }
      const matchPath =
        c.kind === "renamed" ? c.previousRelativePath : c.relativePath;
      return Boolean(
        matchPath &&
        (activeRelativePath === matchPath ||
          activeRelativePath.startsWith(`${matchPath}/`)),
      );
    });

    const directRenameFrom = event.changes.find(
      (c) =>
        c.kind === "renamed" && c.previousRelativePath === activeRelativePath,
    );

    const remappedTarget =
      directRenameFrom?.relativePath ??
      (movedOrDeletedDir?.kind === "renamed" &&
      movedOrDeletedDir.previousRelativePath
        ? `${movedOrDeletedDir.relativePath}${activeRelativePath.slice(
            movedOrDeletedDir.previousRelativePath.length,
          )}`
        : null);

    if (remappedTarget) {
      if (!state.hasUnsavedChanges() && state.status !== "conflict") {
        const ok = await get().forceOpenNote(workspaceId, remappedTarget);
        if (ok) {
          set({
            externalUpdateNotice: `Renamed externally to ${remappedTarget}.`,
          });
          return `note:${remappedTarget}`;
        }
        return null;
      }
      set({
        status: "missing",
        error: {
          code: "PATH_NOT_FOUND",
          message: `Note was moved externally to ${remappedTarget}. Local unsaved edits are preserved.`,
          path: activeRelativePath,
          recoverable: true,
          action: "resolve_conflict",
        },
        conflict: {
          missingOnDisk: true,
          movedToRelativePath: remappedTarget,
          detectedAt: Date.now(),
          checking: false,
        },
      });
      return null;
    }

    const directDelete =
      event.changes.find(
        (c) => c.kind === "deleted" && c.relativePath === activeRelativePath,
      ) ??
      (movedOrDeletedDir?.kind === "deleted" ? movedOrDeletedDir : undefined);

    if (directDelete) {
      set({
        status: "missing",
        error: {
          code: "PATH_NOT_FOUND",
          message:
            "This file was deleted externally on disk. Local text is preserved for recovery.",
          path: activeRelativePath,
          recoverable: true,
          action: "resolve_conflict",
        },
        conflict: {
          missingOnDisk: true,
          detectedAt: Date.now(),
          checking: false,
        },
      });
      return null;
    }

    const shouldInspectDisk =
      event.overflowRescan ||
      event.changes.some(
        (c) =>
          c.relativePath === activeRelativePath &&
          (c.kind === "modified" || c.kind === "created"),
      );

    if (!shouldInspectDisk) {
      return null;
    }

    try {
      const diskDoc = await readNote(workspaceId, activeRelativePath);
      const latest = get();
      if (
        latest.workspaceId !== workspaceId ||
        latest.activeRelativePath !== activeRelativePath
      ) {
        return null;
      }
      if (latest.revision === diskDoc.revision) {
        return null;
      }

      const dirtyNow =
        latest.buffer !== latest.savedContent || latest.status === "conflict";
      if (!dirtyNow) {
        set((curr) => ({
          ...applyLoadedDocument(diskDoc, workspaceId, curr.editorDocVersion),
          externalUpdateNotice: "Reloaded external change from disk.",
        }));
        return null;
      }

      set({
        status: "conflict",
        error: {
          code: "FILE_CONFLICT",
          message:
            "The note changed externally on disk while you have unsaved edits.",
          path: activeRelativePath,
          recoverable: true,
          action: "resolve_conflict",
        },
        conflict: {
          diskContent: diskDoc.content,
          diskRevision: diskDoc.revision,
          diskModifiedAt: diskDoc.modifiedAt,
          missingOnDisk: false,
          detectedAt: Date.now(),
          checking: false,
        },
      });
      return null;
    } catch (err) {
      const latest = get();
      if (
        latest.workspaceId !== workspaceId ||
        latest.activeRelativePath !== activeRelativePath
      ) {
        return null;
      }
      const appErr = err as AppError;
      if (appErr.code === "PATH_NOT_FOUND") {
        set({
          status: "missing",
          error: appErr,
          conflict: {
            missingOnDisk: true,
            detectedAt: Date.now(),
            checking: false,
          },
        });
      }
      return null;
    }
  },

  openMovedTarget: async () => {
    const state = get();
    const movedTo = state.conflict?.movedToRelativePath;
    if (!state.workspaceId || !movedTo) {
      return null;
    }
    const ok = await get().forceOpenNote(state.workspaceId, movedTo);
    return ok ? `note:${movedTo}` : null;
  },

  dismissExternalUpdateNotice: () => set({ externalUpdateNotice: null }),

  clearError: () => set({ error: null }),

  reset: () =>
    set((state) => ({
      ...INITIAL_EDITOR_STATE,
      loadSeq: state.loadSeq + 1,
      editorDocVersion: state.editorDocVersion + 1,
    })),
}));
