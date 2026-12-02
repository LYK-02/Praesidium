import { useCallback, useEffect, useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import {
  useBrainstormStore,
  type BrainstormStatus,
} from "../../state/brainstormStore";
import type { GraphNode } from "../workspace/types";
import { getCardsForColumn, type MoveDirection } from "./boardOperations";
import { BrainstormCardItem } from "./BrainstormCardItem";
import { BrainstormColumnPane } from "./BrainstormColumn";
import { PromoteCardModal } from "./PromoteCardModal";
import {
  BRAINSTORM_COLUMNS,
  BRAINSTORM_COLUMN_LABELS,
  type BrainstormCard,
  type BrainstormColumn,
  type PromoteCardResult,
} from "./types";

interface BrainstormBoardProps {
  workspaceId: string;
  subjectNode: GraphNode;
  folders: GraphNode[];
  onBackToDetails?: () => void;
  onNotePromoted?: (result: PromoteCardResult) => Promise<void>;
  onOpenPromotedNote?: (noteRelativePath: string) => void;
}

function boardStatusLabel(
  status: BrainstormStatus,
  existsOnDisk: boolean,
  cardCount: number,
  dirty: boolean,
): string {
  switch (status) {
    case "loading":
      return "Loading…";
    case "saving":
      return "Saving…";
    case "corrupt":
      return "Recovery needed";
    case "conflict":
      return "Conflict";
    case "missing":
      return "Missing on disk";
    case "error":
      return dirty ? "Save failed (unsaved)" : "Error";
    case "dirty":
      return "Unsaved changes";
    case "clean":
      if (!existsOnDisk && cardCount === 0) {
        return "Empty board";
      }
      return "Saved";
    case "idle":
      return "Ready";
  }
}

function shortRevision(revision: string | null): string {
  if (!revision) {
    return "—";
  }
  return revision.replace(/^sha256:/, "").slice(0, 8);
}

/** Subject four-column brainstorm board with dnd-kit drag-and-drop, accessible movement, and malformed-JSON recovery. */
export function BrainstormBoard({
  workspaceId,
  subjectNode,
  folders,
  onBackToDetails,
  onNotePromoted,
  onOpenPromotedNote,
}: BrainstormBoardProps) {
  const activeSubjectPath = useBrainstormStore((s) => s.subjectRelativePath);
  const boardRelativePath = useBrainstormStore((s) => s.boardRelativePath);
  const existsOnDisk = useBrainstormStore((s) => s.existsOnDisk);
  const cards = useBrainstormStore((s) => s.cards);
  const revision = useBrainstormStore((s) => s.revision);
  const status = useBrainstormStore((s) => s.status);
  const error = useBrainstormStore((s) => s.error);
  const conflict = useBrainstormStore((s) => s.conflict);
  const externalNotice = useBrainstormStore((s) => s.externalNotice);
  const promotingCardId = useBrainstormStore((s) => s.promotingCardId);
  const lastPromotedOutcome = useBrainstormStore((s) => s.lastPromotedOutcome);
  const hasUnsavedChanges = useBrainstormStore((s) => s.hasUnsavedChanges);

  const openBoard = useBrainstormStore((s) => s.openBoard);
  const reloadFromDisk = useBrainstormStore((s) => s.reloadFromDisk);
  const addCard = useBrainstormStore((s) => s.addCard);
  const updateCard = useBrainstormStore((s) => s.updateCard);
  const deleteCard = useBrainstormStore((s) => s.deleteCard);
  const moveCard = useBrainstormStore((s) => s.moveCard);
  const moveCardStep = useBrainstormStore((s) => s.moveCardStep);
  const retrySave = useBrainstormStore((s) => s.retrySave);
  const overwriteConflictWithLocal = useBrainstormStore(
    (s) => s.overwriteConflictWithLocal,
  );
  const recreateMissingBoard = useBrainstormStore(
    (s) => s.recreateMissingBoard,
  );
  const recoverBoard = useBrainstormStore((s) => s.recoverBoard);
  const promoteCard = useBrainstormStore((s) => s.promoteCard);
  const clearPromotedOutcome = useBrainstormStore(
    (s) => s.clearPromotedOutcome,
  );
  const dismissExternalNotice = useBrainstormStore(
    (s) => s.dismissExternalNotice,
  );
  const clearError = useBrainstormStore((s) => s.clearError);
  const setHasActiveDraft = useBrainstormStore((s) => s.setHasActiveDraft);

  const [composerColumn, setComposerColumn] = useState<BrainstormColumn | null>(
    null,
  );
  const [promoteTargetCard, setPromoteTargetCard] =
    useState<BrainstormCard | null>(null);
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>("");
  const [confirmRecoverMode, setConfirmRecoverMode] = useState<
    "backup_and_reset" | "backup_and_repair_duplicates" | null
  >(null);
  const [confirmOverwriteConflict, setConfirmOverwriteConflict] =
    useState(false);
  const [confirmDiscardReload, setConfirmDiscardReload] = useState(false);

  useEffect(() => {
    void openBoard(workspaceId, subjectNode.relativePath);
  }, [workspaceId, subjectNode.relativePath, openBoard]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 6,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const isBoardSynchronized = activeSubjectPath === subjectNode.relativePath;
  const displayedCards = useMemo(
    () => (isBoardSynchronized ? cards : []),
    [isBoardSynchronized, cards],
  );
  const dirty = isBoardSynchronized && hasUnsavedChanges();
  const boardLocked =
    !isBoardSynchronized ||
    status === "loading" ||
    status === "corrupt" ||
    status === "conflict" ||
    status === "missing";

  const cardsByColumn = useMemo(() => {
    const map = new Map<BrainstormColumn, BrainstormCard[]>();
    for (const col of BRAINSTORM_COLUMNS) {
      map.set(col, getCardsForColumn(displayedCards, col));
    }
    return map;
  }, [displayedCards]);

  const activeDragCard = useMemo(
    () => displayedCards.find((c) => c.id === activeDragId) ?? null,
    [displayedCards, activeDragId],
  );

  const resolveDropTarget = useCallback(
    (
      overId: string,
      activeId: string,
    ): { column: BrainstormColumn; index?: number } | null => {
      if (overId.startsWith("col:")) {
        const col = overId.slice(4) as BrainstormColumn;
        if (BRAINSTORM_COLUMNS.includes(col)) {
          return { column: col, index: undefined };
        }
        return null;
      }

      const overCard = displayedCards.find((c) => c.id === overId);
      const activeCard = displayedCards.find((c) => c.id === activeId);
      if (!overCard || !activeCard) {
        return null;
      }
      const colCards = cardsByColumn.get(overCard.column) ?? [];
      const idx = colCards.findIndex((c) => c.id === overCard.id);
      if (idx === -1) {
        return { column: overCard.column, index: undefined };
      }
      return { column: overCard.column, index: idx };
    },
    [displayedCards, cardsByColumn],
  );

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragId(String(event.active.id));
  };

  const handleDragCancel = () => {
    setActiveDragId(null);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveDragId(null);
    if (!event.over || boardLocked) {
      return;
    }
    const activeId = String(event.active.id);
    const overId = String(event.over.id);
    if (activeId === overId) {
      return;
    }
    const resolved = resolveDropTarget(overId, activeId);
    if (!resolved) {
      return;
    }
    const card = displayedCards.find((c) => c.id === activeId);
    if (card) {
      setLiveAnnouncement(
        `Moved idea "${card.text.slice(0, 32)}" to ${BRAINSTORM_COLUMN_LABELS[resolved.column]}.`,
      );
    }
    void moveCard(activeId, resolved.column, resolved.index);
  };

  const announcements: Announcements = useMemo(
    () => ({
      onDragStart({ active }) {
        const card = displayedCards.find((c) => c.id === String(active.id));
        return `Picked up idea ${card ? card.text.slice(0, 40) : String(active.id)}.`;
      },
      onDragOver({ active, over }) {
        if (!over) {
          return undefined;
        }
        const overId = String(over.id);
        const col = overId.startsWith("col:")
          ? (overId.slice(4) as BrainstormColumn)
          : displayedCards.find((c) => c.id === overId)?.column;
        const card = displayedCards.find((c) => c.id === String(active.id));
        if (col && card) {
          return `Idea ${card.text.slice(0, 32)} over ${BRAINSTORM_COLUMN_LABELS[col]} column.`;
        }
        return undefined;
      },
      onDragEnd({ active, over }) {
        const card = displayedCards.find((c) => c.id === String(active.id));
        if (!over || !card) {
          return "Drag cancelled.";
        }
        const resolved = resolveDropTarget(String(over.id), String(active.id));
        if (!resolved) {
          return "Idea dropped in original position.";
        }
        return `Moved idea to ${BRAINSTORM_COLUMN_LABELS[resolved.column]}.`;
      },
      onDragCancel() {
        return "Idea move cancelled.";
      },
    }),
    [displayedCards, resolveDropTarget],
  );

  const handleMoveColumn = async (
    cardId: string,
    targetColumn: BrainstormColumn,
  ) => {
    const card = displayedCards.find((c) => c.id === cardId);
    if (card) {
      setLiveAnnouncement(
        `Moved idea "${card.text.slice(0, 32)}" to ${BRAINSTORM_COLUMN_LABELS[targetColumn]}.`,
      );
    }
    await moveCard(cardId, targetColumn);
  };

  const handleMoveStep = async (cardId: string, direction: MoveDirection) => {
    const card = displayedCards.find((c) => c.id === cardId);
    if (card) {
      setLiveAnnouncement(
        `Moved idea "${card.text.slice(0, 32)}" ${direction}.`,
      );
    }
    await moveCardStep(cardId, direction);
  };

  const handleReloadClick = async () => {
    if (dirty && !confirmDiscardReload) {
      setConfirmDiscardReload(true);
      return;
    }
    setConfirmDiscardReload(false);
    setConfirmOverwriteConflict(false);
    setConfirmRecoverMode(null);
    await reloadFromDisk();
  };

  const handleConfirmOverwrite = async () => {
    if (!confirmOverwriteConflict) {
      setConfirmOverwriteConflict(true);
      return;
    }
    setConfirmOverwriteConflict(false);
    await overwriteConflictWithLocal();
  };

  const handleConfirmRecover = async (
    mode: "backup_and_reset" | "backup_and_repair_duplicates",
  ) => {
    if (confirmRecoverMode !== mode) {
      setConfirmRecoverMode(mode);
      return;
    }
    setConfirmRecoverMode(null);
    await recoverBoard(mode);
  };

  const unsupportedSchema = error?.code === "BRAINSTORM_SCHEMA_UNSUPPORTED";
  const duplicateIdsError = error?.code === "BRAINSTORM_DUPLICATE_ID";

  return (
    <div className="board-panel" data-testid="brainstorm-board">
      <div className="board-header">
        <div className="note-title-row">
          <div className="note-heading-group">
            <h2 className="note-title">{subjectNode.name} · Brainstorm</h2>
            <p
              className="mono path-caption"
              title={boardRelativePath ?? undefined}
            >
              {boardRelativePath ??
                `${subjectNode.relativePath}/brainstorm.json`}
            </p>
          </div>
          <span
            className={`note-status-badge status-${status}`}
            role="status"
            data-testid="board-save-status"
          >
            {boardStatusLabel(
              status,
              existsOnDisk,
              displayedCards.length,
              dirty,
            )}
          </span>
        </div>

        <div className="note-meta-strip">
          <span className="mono">{displayedCards.length} ideas</span>
          <span className="mono" title={revision ?? undefined}>
            rev {shortRevision(revision)}
          </span>
        </div>

        <div className="note-toolbar">
          <div className="row-actions">
            <button
              type="button"
              className="primary-button board-compact-btn"
              disabled={boardLocked}
              onClick={() => setComposerColumn("raw")}
            >
              Add idea
            </button>
            <button
              type="button"
              className="shell-button board-compact-btn"
              disabled={status === "loading" || status === "saving"}
              onClick={() => void handleReloadClick()}
            >
              {confirmDiscardReload ? "Confirm discard & reload" : "Reload"}
            </button>
            {(status === "dirty" || (status === "error" && dirty)) && (
              <button
                type="button"
                className="shell-button board-compact-btn"
                onClick={() => void retrySave()}
              >
                Save now
              </button>
            )}
          </div>
          {onBackToDetails && (
            <button
              type="button"
              className="shell-button board-compact-btn"
              onClick={onBackToDetails}
            >
              Subject details
            </button>
          )}
        </div>

        {confirmDiscardReload && (
          <div className="inline-confirm-bar" role="alert">
            <span>Reloading will discard unsaved board changes.</span>
            <div className="row-actions">
              <button
                type="button"
                className="shell-button board-compact-btn"
                onClick={() => void handleReloadClick()}
              >
                Discard & reload
              </button>
              <button
                type="button"
                className="shell-button board-compact-btn"
                onClick={() => setConfirmDiscardReload(false)}
              >
                Keep editing
              </button>
            </div>
          </div>
        )}
      </div>

      <span className="sr-only" aria-live="polite">
        {liveAnnouncement}
      </span>

      {externalNotice && (
        <div
          className="inline-confirm-bar board-notice-bar"
          role="status"
          data-testid="brainstorm-external-notice"
        >
          <span>{externalNotice}</span>
          <button
            type="button"
            className="shell-button board-compact-btn"
            onClick={dismissExternalNotice}
          >
            Dismiss
          </button>
        </div>
      )}

      {lastPromotedOutcome && (
        <div
          className="inline-confirm-bar board-notice-bar board-promoted-banner"
          role="status"
          data-testid="brainstorm-promoted-banner"
        >
          <span>
            {lastPromotedOutcome.alreadyPromoted
              ? "Idea is already linked to "
              : "Promoted idea to "}
            <span className="mono">{lastPromotedOutcome.noteRelativePath}</span>
            .
          </span>
          <div className="row-actions">
            {onOpenPromotedNote && (
              <button
                type="button"
                className="primary-button board-compact-btn"
                onClick={() =>
                  onOpenPromotedNote(lastPromotedOutcome.noteRelativePath)
                }
              >
                Open note
              </button>
            )}
            <button
              type="button"
              className="shell-button board-compact-btn"
              onClick={clearPromotedOutcome}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {status === "corrupt" && error && (
        <section
          className="note-recovery-banner is-corrupt"
          role="alert"
          data-testid="brainstorm-recovery-panel"
        >
          <div className="recovery-header">
            <strong className="error-code">{error.code}</strong>
            <span>{error.message}</span>
          </div>
          <p className="muted-copy">
            The original file at{" "}
            <span className="mono">{boardRelativePath}</span> was preserved
            untouched on disk.
          </p>
          {unsupportedSchema && (
            <p className="muted-copy">
              Unsupported schema versions are never rewritten automatically.
              Update Praesidium or inspect the file manually, then click Reload.
            </p>
          )}
          <div className="recovery-actions">
            <button
              type="button"
              className="primary-button board-compact-btn"
              onClick={() => void reloadFromDisk()}
            >
              Reload from disk
            </button>
            {duplicateIdsError && (
              <button
                type="button"
                className="shell-button board-compact-btn"
                onClick={() =>
                  void handleConfirmRecover("backup_and_repair_duplicates")
                }
              >
                {confirmRecoverMode === "backup_and_repair_duplicates"
                  ? "Confirm backup & repair IDs"
                  : "Back up & repair duplicate IDs"}
              </button>
            )}
            {!unsupportedSchema && (
              <button
                type="button"
                className="shell-button board-compact-btn"
                onClick={() => void handleConfirmRecover("backup_and_reset")}
              >
                {confirmRecoverMode === "backup_and_reset"
                  ? "Confirm backup & reset board"
                  : "Back up & reset board"}
              </button>
            )}
            {confirmRecoverMode && (
              <button
                type="button"
                className="shell-button board-compact-btn"
                onClick={() => setConfirmRecoverMode(null)}
              >
                Cancel
              </button>
            )}
          </div>
        </section>
      )}

      {status === "conflict" && (
        <section
          className="note-recovery-banner is-conflict"
          role="alert"
          data-testid="brainstorm-conflict-banner"
        >
          <div className="recovery-header">
            <strong className="error-code">FILE_CONFLICT</strong>
            <span>
              {error?.message ??
                "brainstorm.json changed externally on disk. Your local board edits are preserved."}
            </span>
          </div>
          {conflict?.checking && (
            <p className="muted-copy">Inspecting latest brainstorm.json…</p>
          )}
          {conflict?.diskCorruptError && (
            <p className="muted-copy">
              Disk file is currently invalid ({conflict.diskCorruptError.code}).
            </p>
          )}
          {conflict?.diskCards && (
            <p className="muted-copy">
              Disk board currently has {conflict.diskCards.length} cards (rev{" "}
              <span className="mono">
                {shortRevision(conflict.diskRevision ?? null)}
              </span>
              ).
            </p>
          )}
          <div className="recovery-actions">
            <button
              type="button"
              className="shell-button board-compact-btn"
              onClick={() => void handleReloadClick()}
            >
              {confirmDiscardReload
                ? "Confirm discard local"
                : "Reload external board"}
            </button>
            <button
              type="button"
              className="primary-button board-compact-btn"
              disabled={conflict?.checking}
              onClick={() => void handleConfirmOverwrite()}
            >
              {confirmOverwriteConflict
                ? "Confirm overwrite disk"
                : "Keep local & overwrite"}
            </button>
            {confirmOverwriteConflict && (
              <button
                type="button"
                className="shell-button board-compact-btn"
                onClick={() => setConfirmOverwriteConflict(false)}
              >
                Cancel
              </button>
            )}
          </div>
        </section>
      )}

      {status === "missing" && (
        <section
          className="note-recovery-banner is-missing"
          role="alert"
          data-testid="brainstorm-missing-banner"
        >
          <div className="recovery-header">
            <strong className="error-code">
              {error?.code ?? "PATH_NOT_FOUND"}
            </strong>
            <span>
              {error?.message ??
                "brainstorm.json or subject folder is unavailable on disk."}
            </span>
          </div>
          <div className="recovery-actions">
            {displayedCards.length > 0 && (
              <button
                type="button"
                className="primary-button board-compact-btn"
                onClick={() => void recreateMissingBoard()}
              >
                Recreate brainstorm.json
              </button>
            )}
            <button
              type="button"
              className="shell-button board-compact-btn"
              onClick={() => void reloadFromDisk()}
            >
              Check disk
            </button>
          </div>
        </section>
      )}

      {status === "error" && error && (
        <section
          className="note-recovery-banner is-error"
          role="alert"
          data-testid="brainstorm-error-banner"
        >
          <div className="recovery-header">
            <strong className="error-code">{error.code}</strong>
            <span>{error.message}</span>
          </div>
          <div className="recovery-actions">
            {dirty ? (
              <button
                type="button"
                className="primary-button board-compact-btn"
                onClick={() => void retrySave()}
              >
                Retry save
              </button>
            ) : (
              <button
                type="button"
                className="primary-button board-compact-btn"
                onClick={() => void reloadFromDisk()}
              >
                Retry load
              </button>
            )}
            <button
              type="button"
              className="shell-button board-compact-btn"
              onClick={clearError}
            >
              Dismiss
            </button>
          </div>
        </section>
      )}

      {status === "loading" && !isBoardSynchronized ? (
        <div className="note-loading-state" role="status">
          <p className="muted-copy">Loading brainstorm board…</p>
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          accessibility={{ announcements }}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragCancel={handleDragCancel}
        >
          <div className="board-columns-grid">
            {BRAINSTORM_COLUMNS.map((col) => (
              <BrainstormColumnPane
                key={col}
                column={col}
                cards={cardsByColumn.get(col) ?? []}
                totalBoardCards={displayedCards.length}
                boardEmpty={displayedCards.length === 0}
                disabled={boardLocked}
                composerOpen={composerColumn === col}
                onOpenComposer={(c) => setComposerColumn(c)}
                onCloseComposer={() => setComposerColumn(null)}
                onCreateCard={addCard}
                onUpdateCard={updateCard}
                onDeleteCard={deleteCard}
                onMoveColumn={handleMoveColumn}
                onMoveStep={handleMoveStep}
                onRequestPromote={(card) => setPromoteTargetCard(card)}
                onOpenPromotedNote={onOpenPromotedNote}
                promotingCardId={promotingCardId}
                onDraftActiveChange={setHasActiveDraft}
              />
            ))}
          </div>

          <DragOverlay>
            {activeDragCard ? (
              <BrainstormCardItem
                card={activeDragCard}
                indexInColumn={0}
                columnCount={1}
                disabled={false}
                isOverlay
                onUpdate={async () => false}
                onDelete={async () => false}
                onMoveColumn={async () => {}}
                onMoveStep={async () => {}}
              />
            ) : null}
          </DragOverlay>
        </DndContext>
      )}

      {promoteTargetCard && (
        <PromoteCardModal
          card={promoteTargetCard}
          folders={folders}
          defaultFolderRelativePath={subjectNode.relativePath}
          onCancel={() => setPromoteTargetCard(null)}
          onSubmit={async (destinationFolderRelativePath, title, content) => {
            const res = await promoteCard(
              promoteTargetCard.id,
              destinationFolderRelativePath,
              title,
              content,
            );
            setPromoteTargetCard(null);
            if (res && onNotePromoted) {
              await onNotePromoted(res);
            }
          }}
        />
      )}
    </div>
  );
}
