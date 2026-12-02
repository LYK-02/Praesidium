import { create } from "zustand";
import {
  addCardToBoard,
  boardsCardsEqual,
  deleteCardFromBoard,
  moveCardByStep,
  moveCardInBoard,
  updateCardInBoard,
  type MoveDirection,
} from "../features/brainstorm/boardOperations";
import {
  loadBrainstorm,
  promoteBrainstormCard,
  recoverBrainstorm,
  saveBrainstorm,
} from "../features/brainstorm/brainstormClient";
import {
  BRAINSTORM_SCHEMA_VERSION,
  type BrainstormCard,
  type BrainstormColumn,
  type BrainstormDocument,
  type BrainstormRecoveryMode,
  type PromoteCardResult,
} from "../features/brainstorm/types";
import type { WorkspaceChangedEvent } from "../features/watcher/types";
import type { AppError } from "../features/workspace/types";

export type BrainstormStatus =
  | "idle"
  | "loading"
  | "clean"
  | "dirty"
  | "saving"
  | "error"
  | "conflict"
  | "corrupt"
  | "missing";

export interface BrainstormConflictState {
  diskCards?: BrainstormCard[];
  diskRevision?: string | null;
  diskModifiedAt?: number;
  diskCorruptError?: AppError;
  missingOnDisk: boolean;
  movedToSubjectPath?: string;
  checking: boolean;
  checkError?: AppError;
}

const CORRUPT_ERROR_CODES = new Set([
  "BRAINSTORM_INVALID_JSON",
  "BRAINSTORM_SCHEMA_UNSUPPORTED",
  "BRAINSTORM_DUPLICATE_ID",
  "INVALID_UTF8",
  "BRAINSTORM_TOO_LARGE",
]);

export interface PromotedCardOutcome {
  cardId: string;
  noteRelativePath: string;
  noteNodeId: string;
  alreadyPromoted: boolean;
}

interface BrainstormStoreState {
  workspaceId: string | null;
  subjectRelativePath: string | null;
  boardRelativePath: string | null;
  existsOnDisk: boolean;
  savedCards: BrainstormCard[];
  cards: BrainstormCard[];
  revision: string | null;
  modifiedAt: number | null;
  status: BrainstormStatus;
  error: AppError | null;
  conflict: BrainstormConflictState | null;
  externalNotice: string | null;
  promotingCardId: string | null;
  lastPromotedOutcome: PromotedCardOutcome | null;
  hasActiveDraft: boolean;
  loadSeq: number;
  saveInFlight: boolean;
  pendingFlush: boolean;

  hasUnsavedChanges: () => boolean;
  setHasActiveDraft: (active: boolean) => void;
  openBoard: (
    workspaceId: string,
    subjectRelativePath: string,
    options?: { force?: boolean },
  ) => Promise<boolean>;
  reloadFromDisk: () => Promise<boolean>;
  addCard: (
    text: string,
    tags: string[],
    column?: BrainstormColumn,
  ) => Promise<boolean>;
  updateCard: (
    cardId: string,
    text: string,
    tags: string[],
  ) => Promise<boolean>;
  deleteCard: (cardId: string) => Promise<boolean>;
  moveCard: (
    cardId: string,
    targetColumn: BrainstormColumn,
    targetIndex?: number,
  ) => Promise<boolean>;
  moveCardStep: (cardId: string, direction: MoveDirection) => Promise<boolean>;
  retrySave: () => Promise<boolean>;
  overwriteConflictWithLocal: () => Promise<boolean>;
  recreateMissingBoard: () => Promise<boolean>;
  recoverBoard: (mode: BrainstormRecoveryMode) => Promise<boolean>;
  promoteCard: (
    cardId: string,
    destinationFolderRelativePath: string,
    title: string,
    content: string,
  ) => Promise<PromoteCardResult | null>;
  clearPromotedOutcome: () => void;
  applyExternalWorkspaceChanges: (
    event: WorkspaceChangedEvent,
  ) => Promise<string | null>;
  dismissExternalNotice: () => void;
  clearError: () => void;
  reset: () => void;
}

const INITIAL_STATE = {
  workspaceId: null as string | null,
  subjectRelativePath: null as string | null,
  boardRelativePath: null as string | null,
  existsOnDisk: false,
  savedCards: [] as BrainstormCard[],
  cards: [] as BrainstormCard[],
  revision: null as string | null,
  modifiedAt: null as number | null,
  status: "idle" as BrainstormStatus,
  error: null as AppError | null,
  conflict: null as BrainstormConflictState | null,
  externalNotice: null as string | null,
  promotingCardId: null as string | null,
  lastPromotedOutcome: null as PromotedCardOutcome | null,
  hasActiveDraft: false,
  loadSeq: 0,
  saveInFlight: false,
  pendingFlush: false,
};

function applyLoadedBoard(
  doc: BrainstormDocument,
  workspaceId: string,
  notice: string | null = null,
) {
  return {
    workspaceId,
    subjectRelativePath: doc.subjectRelativePath,
    boardRelativePath: doc.boardRelativePath,
    existsOnDisk: doc.existsOnDisk,
    savedCards: doc.board.cards,
    cards: doc.board.cards,
    revision: doc.revision ?? null,
    modifiedAt: doc.modifiedAt ?? null,
    status: "clean" as BrainstormStatus,
    error: null,
    conflict: null,
    externalNotice: notice,
    promotingCardId: null,
    lastPromotedOutcome: null,
    hasActiveDraft: false,
    saveInFlight: false,
    pendingFlush: false,
  };
}

export const useBrainstormStore = create<BrainstormStoreState>((set, get) => {
  const inspectConflictDisk = async (
    workspaceId: string,
    subjectRelativePath: string,
    expectedLoadSeq: number,
  ) => {
    try {
      const diskDoc = await loadBrainstorm(workspaceId, subjectRelativePath);
      const latest = get();
      if (
        latest.loadSeq !== expectedLoadSeq ||
        latest.workspaceId !== workspaceId ||
        latest.subjectRelativePath !== subjectRelativePath
      ) {
        return;
      }
      set((curr) => ({
        conflict: curr.conflict
          ? {
              ...curr.conflict,
              diskCards: diskDoc.board.cards,
              diskRevision: diskDoc.revision ?? null,
              diskModifiedAt: diskDoc.modifiedAt,
              missingOnDisk: !diskDoc.existsOnDisk,
              checking: false,
            }
          : null,
      }));
    } catch (readErr) {
      const latest = get();
      if (
        latest.loadSeq !== expectedLoadSeq ||
        latest.workspaceId !== workspaceId ||
        latest.subjectRelativePath !== subjectRelativePath
      ) {
        return;
      }
      const appErr = readErr as AppError;
      set((curr) => ({
        conflict: curr.conflict
          ? {
              ...curr.conflict,
              checking: false,
              missingOnDisk: appErr.code === "PATH_NOT_FOUND",
              diskCorruptError: CORRUPT_ERROR_CODES.has(appErr.code)
                ? appErr
                : undefined,
              checkError: CORRUPT_ERROR_CODES.has(appErr.code)
                ? undefined
                : appErr,
            }
          : null,
      }));
    }
  };

  const flushSaveQueue = async (): Promise<boolean> => {
    if (get().saveInFlight) {
      set({ pendingFlush: true });
      return true;
    }

    let finalOk = true;
    while (true) {
      const state = get();
      const { workspaceId, subjectRelativePath, loadSeq, status } = state;
      if (!workspaceId || !subjectRelativePath) {
        set({ saveInFlight: false, pendingFlush: false });
        return false;
      }
      if (
        status === "conflict" ||
        status === "corrupt" ||
        status === "missing"
      ) {
        set({ saveInFlight: false, pendingFlush: false });
        return false;
      }

      const snapshotCards = state.cards;
      const expectedRevision = state.revision;

      set({
        saveInFlight: true,
        pendingFlush: false,
        status: "saving",
        error: null,
      });

      try {
        const res = await saveBrainstorm(
          workspaceId,
          subjectRelativePath,
          {
            schemaVersion: BRAINSTORM_SCHEMA_VERSION,
            cards: snapshotCards,
          },
          expectedRevision,
          false,
        );

        const latest = get();
        if (
          latest.loadSeq !== loadSeq ||
          latest.workspaceId !== workspaceId ||
          latest.subjectRelativePath !== subjectRelativePath
        ) {
          return false;
        }

        const hasMoreEdits =
          latest.pendingFlush || !boardsCardsEqual(latest.cards, snapshotCards);

        if (hasMoreEdits) {
          set({
            savedCards: res.board.cards,
            revision: res.revision,
            modifiedAt: res.modifiedAt ?? null,
            existsOnDisk: true,
            saveInFlight: false,
          });
          continue;
        }

        set({
          savedCards: res.board.cards,
          cards: res.board.cards,
          revision: res.revision,
          modifiedAt: res.modifiedAt ?? null,
          existsOnDisk: true,
          status: "clean",
          error: null,
          conflict: null,
          saveInFlight: false,
          pendingFlush: false,
        });
        break;
      } catch (err) {
        const latest = get();
        if (
          latest.loadSeq !== loadSeq ||
          latest.workspaceId !== workspaceId ||
          latest.subjectRelativePath !== subjectRelativePath
        ) {
          return false;
        }

        const appErr = err as AppError;
        finalOk = false;

        if (appErr.code === "FILE_CONFLICT") {
          set({
            status: "conflict",
            error: appErr,
            saveInFlight: false,
            pendingFlush: false,
            conflict: {
              missingOnDisk: false,
              checking: true,
            },
          });
          void inspectConflictDisk(workspaceId, subjectRelativePath, loadSeq);
          break;
        }

        if (appErr.code === "PATH_NOT_FOUND") {
          set({
            status: "missing",
            error: appErr,
            saveInFlight: false,
            pendingFlush: false,
            conflict: {
              missingOnDisk: true,
              checking: false,
            },
          });
          break;
        }

        // Preserve local cards intact on read-only/disk failures (`USER_FLOWS.md` Flow D/E).
        set({
          status: "error",
          error: appErr,
          saveInFlight: false,
          pendingFlush: false,
        });
        break;
      }
    }

    return finalOk;
  };

  return {
    ...INITIAL_STATE,

    hasUnsavedChanges: () => {
      const state = get();
      if (!state.subjectRelativePath) {
        return false;
      }
      if (state.hasActiveDraft) {
        return true;
      }
      if (state.status === "corrupt") {
        return false;
      }
      if (
        state.status === "dirty" ||
        state.status === "saving" ||
        state.status === "conflict" ||
        state.status === "missing"
      ) {
        return true;
      }
      return !boardsCardsEqual(state.cards, state.savedCards);
    },

    setHasActiveDraft: (active) => set({ hasActiveDraft: active }),

    openBoard: async (workspaceId, subjectRelativePath, options) => {
      const current = get();
      if (
        !options?.force &&
        current.workspaceId === workspaceId &&
        current.subjectRelativePath === subjectRelativePath &&
        current.status !== "idle" &&
        current.status !== "error"
      ) {
        return true;
      }

      const reqSeq = current.loadSeq + 1;
      set({
        loadSeq: reqSeq,
        workspaceId,
        subjectRelativePath,
        boardRelativePath: `${subjectRelativePath}/brainstorm.json`,
        existsOnDisk: false,
        savedCards: [],
        cards: [],
        revision: null,
        modifiedAt: null,
        status: "loading",
        error: null,
        conflict: null,
        externalNotice: null,
        hasActiveDraft: false,
        saveInFlight: false,
        pendingFlush: false,
      });

      try {
        const doc = await loadBrainstorm(workspaceId, subjectRelativePath);
        if (get().loadSeq !== reqSeq) {
          return false;
        }
        set(applyLoadedBoard(doc, workspaceId));
        return true;
      } catch (err) {
        if (get().loadSeq !== reqSeq) {
          return false;
        }
        const appErr = err as AppError;
        const isCorrupt = CORRUPT_ERROR_CODES.has(appErr.code);
        set({
          existsOnDisk: isCorrupt,
          status: isCorrupt
            ? "corrupt"
            : appErr.code === "PATH_NOT_FOUND"
              ? "missing"
              : "error",
          error: appErr,
          conflict:
            appErr.code === "PATH_NOT_FOUND"
              ? { missingOnDisk: true, checking: false }
              : null,
        });
        return false;
      }
    },

    reloadFromDisk: async () => {
      const state = get();
      if (!state.workspaceId || !state.subjectRelativePath) {
        return false;
      }
      return get().openBoard(state.workspaceId, state.subjectRelativePath, {
        force: true,
      });
    },

    addCard: async (text, tags, column = "raw") => {
      const state = get();
      if (
        !state.workspaceId ||
        !state.subjectRelativePath ||
        state.status === "corrupt" ||
        state.status === "conflict"
      ) {
        return false;
      }
      try {
        const nextCards = addCardToBoard(state.cards, text, tags, column);
        set({
          cards: nextCards,
          status: state.saveInFlight ? "saving" : "dirty",
          error: null,
        });
        return await flushSaveQueue();
      } catch (err) {
        set({
          error: {
            code: "BRAINSTORM_VALIDATION_FAILED",
            message: err instanceof Error ? err.message : "Invalid card input.",
            recoverable: true,
          },
        });
        return false;
      }
    },

    updateCard: async (cardId, text, tags) => {
      const state = get();
      if (
        !state.workspaceId ||
        !state.subjectRelativePath ||
        state.status === "corrupt" ||
        state.status === "conflict"
      ) {
        return false;
      }
      try {
        const nextCards = updateCardInBoard(state.cards, cardId, text, tags);
        set({
          cards: nextCards,
          status: state.saveInFlight ? "saving" : "dirty",
          error: null,
        });
        return await flushSaveQueue();
      } catch (err) {
        set({
          error: {
            code: "BRAINSTORM_VALIDATION_FAILED",
            message:
              err instanceof Error ? err.message : "Invalid card update.",
            recoverable: true,
          },
        });
        return false;
      }
    },

    deleteCard: async (cardId) => {
      const state = get();
      if (
        !state.workspaceId ||
        !state.subjectRelativePath ||
        state.status === "corrupt" ||
        state.status === "conflict"
      ) {
        return false;
      }
      const nextCards = deleteCardFromBoard(state.cards, cardId);
      set({
        cards: nextCards,
        status: state.saveInFlight ? "saving" : "dirty",
        error: null,
      });
      return await flushSaveQueue();
    },

    moveCard: async (cardId, targetColumn, targetIndex) => {
      const state = get();
      if (
        !state.workspaceId ||
        !state.subjectRelativePath ||
        state.status === "corrupt" ||
        state.status === "conflict"
      ) {
        return false;
      }
      const nextCards = moveCardInBoard(
        state.cards,
        cardId,
        targetColumn,
        targetIndex,
      );
      if (boardsCardsEqual(nextCards, state.cards)) {
        return true;
      }
      set({
        cards: nextCards,
        status: state.saveInFlight ? "saving" : "dirty",
        error: null,
      });
      return await flushSaveQueue();
    },

    moveCardStep: async (cardId, direction) => {
      const state = get();
      if (
        !state.workspaceId ||
        !state.subjectRelativePath ||
        state.status === "corrupt" ||
        state.status === "conflict"
      ) {
        return false;
      }
      const nextCards = moveCardByStep(state.cards, cardId, direction);
      if (boardsCardsEqual(nextCards, state.cards)) {
        return true;
      }
      set({
        cards: nextCards,
        status: state.saveInFlight ? "saving" : "dirty",
        error: null,
      });
      return await flushSaveQueue();
    },

    retrySave: async () => {
      const state = get();
      if (
        !state.workspaceId ||
        !state.subjectRelativePath ||
        state.status === "corrupt" ||
        state.status === "conflict"
      ) {
        return false;
      }
      return await flushSaveQueue();
    },

    overwriteConflictWithLocal: async () => {
      const state = get();
      if (!state.workspaceId || !state.subjectRelativePath) {
        return false;
      }
      const { workspaceId, subjectRelativePath, cards, loadSeq } = state;
      let targetRev = state.conflict?.diskRevision ?? null;

      if (targetRev === undefined) {
        try {
          const fresh = await loadBrainstorm(workspaceId, subjectRelativePath);
          targetRev = fresh.revision ?? null;
        } catch (err) {
          const appErr = err as AppError;
          set({
            status: CORRUPT_ERROR_CODES.has(appErr.code) ? "corrupt" : "error",
            error: appErr,
          });
          return false;
        }
      }

      set({ status: "saving", error: null });
      try {
        const res = await saveBrainstorm(
          workspaceId,
          subjectRelativePath,
          { schemaVersion: BRAINSTORM_SCHEMA_VERSION, cards },
          targetRev,
          true,
        );
        if (get().loadSeq !== loadSeq) {
          return false;
        }
        set({
          savedCards: res.board.cards,
          cards: res.board.cards,
          revision: res.revision,
          modifiedAt: res.modifiedAt ?? null,
          existsOnDisk: true,
          status: "clean",
          error: null,
          conflict: null,
        });
        return true;
      } catch (err) {
        if (get().loadSeq !== loadSeq) {
          return false;
        }
        const appErr = err as AppError;
        if (appErr.code === "FILE_CONFLICT") {
          set({
            status: "conflict",
            error: appErr,
            conflict: { missingOnDisk: false, checking: true },
          });
          void inspectConflictDisk(workspaceId, subjectRelativePath, loadSeq);
          return false;
        }
        set({
          status: appErr.code === "PATH_NOT_FOUND" ? "missing" : "error",
          error: appErr,
        });
        return false;
      }
    },

    recreateMissingBoard: async () => {
      const state = get();
      if (!state.workspaceId || !state.subjectRelativePath) {
        return false;
      }
      const { workspaceId, subjectRelativePath, cards, loadSeq } = state;
      set({ status: "saving", error: null });
      try {
        const res = await saveBrainstorm(
          workspaceId,
          subjectRelativePath,
          { schemaVersion: BRAINSTORM_SCHEMA_VERSION, cards },
          null,
          true,
        );
        if (get().loadSeq !== loadSeq) {
          return false;
        }
        set({
          savedCards: res.board.cards,
          cards: res.board.cards,
          revision: res.revision,
          modifiedAt: res.modifiedAt ?? null,
          existsOnDisk: true,
          status: "clean",
          error: null,
          conflict: null,
        });
        return true;
      } catch (err) {
        set({
          status: "error",
          error: err as AppError,
        });
        return false;
      }
    },

    recoverBoard: async (mode) => {
      const state = get();
      if (!state.workspaceId || !state.subjectRelativePath) {
        return false;
      }
      const { workspaceId, subjectRelativePath, loadSeq } = state;
      set({ status: "saving", error: null });
      try {
        const res = await recoverBrainstorm(
          workspaceId,
          subjectRelativePath,
          mode,
        );
        if (get().loadSeq !== loadSeq) {
          return false;
        }
        const notice = `Backed up original file to ${res.backupRelativePath}.`;
        set(applyLoadedBoard(res.document, workspaceId, notice));
        return true;
      } catch (err) {
        if (get().loadSeq !== loadSeq) {
          return false;
        }
        const appErr = err as AppError;
        set({
          status: CORRUPT_ERROR_CODES.has(appErr.code) ? "corrupt" : "error",
          error: appErr,
        });
        return false;
      }
    },

    promoteCard: async (
      cardId,
      destinationFolderRelativePath,
      title,
      content,
    ) => {
      const state = get();
      if (
        !state.workspaceId ||
        !state.subjectRelativePath ||
        state.promotingCardId !== null
      ) {
        return null;
      }
      if (state.status === "corrupt" || state.status === "conflict") {
        throw {
          code: "FILE_CONFLICT",
          message: "Resolve board recovery or conflict before promoting cards.",
          recoverable: true,
        } satisfies AppError;
      }

      if (state.hasUnsavedChanges()) {
        const flushed = await flushSaveQueue();
        if (!flushed) {
          throw (
            get().error ??
            ({
              code: "DISK_WRITE_FAILED",
              message:
                "Save pending board changes before promoting this idea card.",
              recoverable: true,
              action: "retry",
            } satisfies AppError)
          );
        }
      }

      const latestBeforeCall = get();
      const { workspaceId, subjectRelativePath, loadSeq, revision } =
        latestBeforeCall;
      if (!workspaceId || !subjectRelativePath) {
        return null;
      }

      set({ promotingCardId: cardId });
      try {
        const result = await promoteBrainstormCard(workspaceId, {
          subjectRelativePath,
          cardId,
          destinationFolderRelativePath,
          title,
          content,
          expectedBoardRevision: revision,
        });

        if (get().loadSeq !== loadSeq) {
          set({ promotingCardId: null });
          return null;
        }

        set({
          ...applyLoadedBoard(result.document, workspaceId, null),
          promotingCardId: null,
          lastPromotedOutcome: {
            cardId,
            noteRelativePath: result.noteRelativePath,
            noteNodeId: result.noteNodeId,
            alreadyPromoted: result.alreadyPromoted,
          },
        });
        return result;
      } catch (err) {
        if (get().loadSeq === loadSeq) {
          const appErr = err as AppError;
          if (appErr.code === "FILE_CONFLICT") {
            set({
              promotingCardId: null,
              status: "conflict",
              error: appErr,
              conflict: { missingOnDisk: false, checking: true },
            });
            void inspectConflictDisk(workspaceId, subjectRelativePath, loadSeq);
          } else {
            set({ promotingCardId: null });
          }
        }
        throw err;
      }
    },

    clearPromotedOutcome: () => set({ lastPromotedOutcome: null }),

    applyExternalWorkspaceChanges: async (event) => {
      const state = get();
      const { workspaceId, subjectRelativePath, boardRelativePath, loadSeq } =
        state;
      if (
        !workspaceId ||
        !subjectRelativePath ||
        !boardRelativePath ||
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
              "Workspace folder disappeared on disk. Unsaved brainstorm edits are preserved.",
            path: boardRelativePath,
            recoverable: true,
            action: "choose_workspace",
          },
          conflict: { missingOnDisk: true, checking: false },
        });
        return null;
      }

      if (state.saveInFlight || state.status === "loading") {
        return null;
      }

      const movedOrDeletedDir = event.changes.find((c) => {
        if (!c.isDir) {
          return false;
        }
        const matchPath =
          c.kind === "renamed" ? c.previousRelativePath : c.relativePath;
        return Boolean(
          matchPath &&
          (subjectRelativePath === matchPath ||
            subjectRelativePath.startsWith(`${matchPath}/`)),
        );
      });

      if (
        movedOrDeletedDir?.kind === "renamed" &&
        movedOrDeletedDir.previousRelativePath
      ) {
        const remappedSubject = `${movedOrDeletedDir.relativePath}${subjectRelativePath.slice(
          movedOrDeletedDir.previousRelativePath.length,
        )}`;
        if (!state.hasUnsavedChanges() && state.status !== "conflict") {
          const ok = await get().openBoard(workspaceId, remappedSubject, {
            force: true,
          });
          if (ok) {
            set({
              externalNotice: `Subject folder moved externally to ${remappedSubject}.`,
            });
            return `dir:${remappedSubject}`;
          }
          return null;
        }
        set({
          status: "missing",
          error: {
            code: "PATH_NOT_FOUND",
            message: `Subject folder moved externally to ${remappedSubject}. Local brainstorm edits are preserved.`,
            path: boardRelativePath,
            recoverable: true,
            action: "resolve_conflict",
          },
          conflict: {
            missingOnDisk: true,
            movedToSubjectPath: remappedSubject,
            checking: false,
          },
        });
        return null;
      }

      if (movedOrDeletedDir?.kind === "deleted") {
        set({
          status: "missing",
          error: {
            code: "PATH_NOT_FOUND",
            message:
              "Subject folder was deleted externally on disk. Unsaved board edits are preserved.",
            path: boardRelativePath,
            recoverable: true,
            action: "resolve_conflict",
          },
          conflict: { missingOnDisk: true, checking: false },
        });
        return null;
      }

      const boardChange = event.changes.find(
        (c) => c.relativePath === boardRelativePath,
      );
      if (!boardChange && !event.overflowRescan) {
        return null;
      }

      if (boardChange?.kind === "deleted") {
        if (!state.hasUnsavedChanges() && state.status !== "conflict") {
          set({
            existsOnDisk: false,
            savedCards: [],
            cards: [],
            revision: null,
            modifiedAt: null,
            status: "clean",
            error: null,
            conflict: null,
            externalNotice:
              state.savedCards.length > 0
                ? "brainstorm.json was removed externally; showing empty board."
                : null,
          });
          return null;
        }
        set({
          status: "missing",
          error: {
            code: "PATH_NOT_FOUND",
            message:
              "brainstorm.json was removed externally on disk. Local board edits are preserved.",
            path: boardRelativePath,
            recoverable: true,
            action: "resolve_conflict",
          },
          conflict: { missingOnDisk: true, checking: false },
        });
        return null;
      }

      try {
        const diskDoc = await loadBrainstorm(workspaceId, subjectRelativePath);
        const latest = get();
        if (
          latest.loadSeq !== loadSeq ||
          latest.workspaceId !== workspaceId ||
          latest.subjectRelativePath !== subjectRelativePath
        ) {
          return null;
        }

        if (
          diskDoc.existsOnDisk &&
          latest.revision !== null &&
          diskDoc.revision === latest.revision &&
          latest.status !== "corrupt"
        ) {
          return null;
        }

        if (!latest.hasUnsavedChanges() && latest.status !== "conflict") {
          if (!diskDoc.existsOnDisk && !latest.existsOnDisk) {
            return null;
          }
          set(
            applyLoadedBoard(
              diskDoc,
              workspaceId,
              "Reloaded external brainstorm update from disk.",
            ),
          );
          return null;
        }

        set({
          status: "conflict",
          error: {
            code: "FILE_CONFLICT",
            message:
              "brainstorm.json changed externally on disk while you have unsaved edits.",
            path: boardRelativePath,
            recoverable: true,
            action: "resolve_conflict",
          },
          conflict: {
            diskCards: diskDoc.board.cards,
            diskRevision: diskDoc.revision ?? null,
            diskModifiedAt: diskDoc.modifiedAt,
            missingOnDisk: !diskDoc.existsOnDisk,
            checking: false,
          },
        });
        return null;
      } catch (err) {
        const latest = get();
        if (
          latest.loadSeq !== loadSeq ||
          latest.workspaceId !== workspaceId ||
          latest.subjectRelativePath !== subjectRelativePath
        ) {
          return null;
        }
        const appErr = err as AppError;
        if (CORRUPT_ERROR_CODES.has(appErr.code)) {
          if (!latest.hasUnsavedChanges()) {
            set({
              existsOnDisk: true,
              status: "corrupt",
              error: appErr,
              conflict: null,
            });
          } else {
            set({
              status: "conflict",
              error: {
                code: "FILE_CONFLICT",
                message:
                  "brainstorm.json on disk became malformed while you have unsaved edits.",
                path: boardRelativePath,
                recoverable: true,
                action: "resolve_conflict",
              },
              conflict: {
                missingOnDisk: false,
                checking: false,
                diskCorruptError: appErr,
              },
            });
          }
        }
        return null;
      }
    },

    dismissExternalNotice: () => set({ externalNotice: null }),

    clearError: () => set({ error: null }),

    reset: () =>
      set((state) => ({
        ...INITIAL_STATE,
        loadSeq: state.loadSeq + 1,
      })),
  };
});
