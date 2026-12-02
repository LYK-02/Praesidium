import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDirectionIcon } from "../../components/BrandMark";
import {
  BRAINSTORM_COLUMNS,
  BRAINSTORM_COLUMN_LABELS,
  MAX_CARD_TEXT_CHARS,
  type BrainstormCard,
  type BrainstormColumn,
} from "./types";
import {
  parseTagsInput,
  validateCardInput,
  type MoveDirection,
} from "./boardOperations";

interface BrainstormCardItemProps {
  card: BrainstormCard;
  indexInColumn: number;
  columnCount: number;
  disabled: boolean;
  onUpdate: (cardId: string, text: string, tags: string[]) => Promise<boolean>;
  onDelete: (cardId: string) => Promise<boolean>;
  onMoveColumn: (
    cardId: string,
    targetColumn: BrainstormColumn,
  ) => Promise<void>;
  onMoveStep: (cardId: string, direction: MoveDirection) => Promise<void>;
  onRequestPromote?: (card: BrainstormCard) => void;
  onOpenPromotedNote?: (relativePath: string) => void;
  promoting?: boolean;
  onEditOpenChange?: (editing: boolean) => void;
  isOverlay?: boolean;
}

function summarizeCardLabel(text: string): string {
  const singleLine = text.replace(/\s+/g, " ").trim();
  return singleLine.length > 36 ? `${singleLine.slice(0, 36)}…` : singleLine;
}

/** Accessible, sortable brainstorm idea card supporting pointer/keyboard drag plus explicit move controls. */
export function BrainstormCardItem({
  card,
  indexInColumn,
  columnCount,
  disabled,
  onUpdate,
  onDelete,
  onMoveColumn,
  onMoveStep,
  onRequestPromote,
  onOpenPromotedNote,
  promoting = false,
  onEditOpenChange,
  isOverlay = false,
}: BrainstormCardItemProps) {
  const [editing, setEditing] = useState(false);
  const [draftText, setDraftText] = useState(card.text);
  const [draftTags, setDraftTags] = useState(card.tags.join(", "));
  const [validationError, setValidationError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const editTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: card.id,
    disabled: disabled || editing || isOverlay,
    data: {
      type: "card",
      column: card.column,
    },
  });

  useEffect(() => {
    if (editing) {
      const id = window.requestAnimationFrame(() => {
        editTextareaRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(id);
    }
    return undefined;
  }, [editing]);

  const setEditingState = (next: boolean) => {
    setEditing(next);
    onEditOpenChange?.(next);
  };

  const beginEdit = () => {
    setConfirmDelete(false);
    setDraftText(card.text);
    setDraftTags(card.tags.join(", "));
    setValidationError(null);
    setEditingState(true);
  };

  const cancelEdit = () => {
    setValidationError(null);
    setEditingState(false);
  };

  const handleSaveEdit = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    const parsedTags = parseTagsInput(draftTags);
    const err = validateCardInput(draftText, parsedTags);
    if (err) {
      setValidationError(err);
      return;
    }
    setValidationError(null);
    const ok = await onUpdate(card.id, draftText, parsedTags);
    if (ok) {
      setEditingState(false);
    }
  };

  const handleEditKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      void handleSaveEdit();
    } else if (event.key === "Escape") {
      event.preventDefault();
      cancelEdit();
    }
  };

  const colIndex = BRAINSTORM_COLUMNS.indexOf(card.column);
  const canMoveLeft = !disabled && colIndex > 0;
  const canMoveRight = !disabled && colIndex < BRAINSTORM_COLUMNS.length - 1;
  const canMoveUp = !disabled && indexInColumn > 0;
  const canMoveDown = !disabled && indexInColumn < columnCount - 1;
  const shortLabel = summarizeCardLabel(card.text);

  const style = isOverlay
    ? undefined
    : {
        transform: CSS.Transform.toString(transform),
        transition,
      };

  return (
    <article
      ref={isOverlay ? undefined : setNodeRef}
      style={style}
      className={`board-card${isDragging ? " is-dragging" : ""}${isOverlay ? " is-overlay" : ""}`}
      data-testid={`board-card-${card.id}`}
    >
      <div className="board-card-top">
        <button
          type="button"
          className="board-drag-handle"
          aria-label={`Drag idea: ${shortLabel}`}
          disabled={disabled || editing}
          {...(isOverlay ? {} : attributes)}
          {...(isOverlay ? {} : listeners)}
        >
          <svg
            viewBox="0 0 16 16"
            width="14"
            height="14"
            aria-hidden="true"
            fill="currentColor"
          >
            <circle cx="5" cy="4" r="1.2" />
            <circle cx="11" cy="4" r="1.2" />
            <circle cx="5" cy="8" r="1.2" />
            <circle cx="11" cy="8" r="1.2" />
            <circle cx="5" cy="12" r="1.2" />
            <circle cx="11" cy="12" r="1.2" />
          </svg>
        </button>

        {!isOverlay && !editing && (
          <div className="board-card-header-actions">
            {!card.promotedNotePath && onRequestPromote && (
              <button
                type="button"
                className="board-card-action-btn"
                disabled={disabled || promoting}
                aria-label={`Promote idea: ${shortLabel}`}
                onClick={() => onRequestPromote(card)}
              >
                {promoting ? "Promoting…" : "Promote"}
              </button>
            )}
            <button
              type="button"
              className="board-card-action-btn"
              disabled={disabled}
              aria-label={`Edit idea: ${shortLabel}`}
              onClick={beginEdit}
            >
              Edit
            </button>
            {confirmDelete ? (
              <>
                <button
                  type="button"
                  className="board-card-action-btn is-danger"
                  disabled={disabled}
                  aria-label={`Confirm delete idea: ${shortLabel}`}
                  onClick={() => {
                    setConfirmDelete(false);
                    void onDelete(card.id);
                  }}
                >
                  Confirm
                </button>
                <button
                  type="button"
                  className="board-card-action-btn"
                  disabled={disabled}
                  onClick={() => setConfirmDelete(false)}
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                className="board-card-action-btn"
                disabled={disabled}
                aria-label={`Delete idea: ${shortLabel}`}
                onClick={() => setConfirmDelete(true)}
              >
                Delete
              </button>
            )}
          </div>
        )}
      </div>

      {editing ? (
        <form
          className="board-card-form"
          onSubmit={(e) => void handleSaveEdit(e)}
        >
          <label className="field-label">
            <span>Idea</span>
            <textarea
              ref={editTextareaRef}
              className="field-textarea"
              rows={3}
              maxLength={MAX_CARD_TEXT_CHARS}
              aria-label="Edit idea text"
              value={draftText}
              disabled={disabled}
              onKeyDown={handleEditKeyDown}
              onChange={(e) => setDraftText(e.target.value)}
            />
          </label>
          <label className="field-label">
            <span>Tags (comma-separated)</span>
            <input
              type="text"
              className="field-input"
              aria-label="Edit idea tags"
              placeholder="cpp, memory"
              value={draftTags}
              disabled={disabled}
              onChange={(e) => setDraftTags(e.target.value)}
            />
          </label>
          {validationError && (
            <p className="board-inline-error" role="alert">
              {validationError}
            </p>
          )}
          <div className="row-actions">
            <button
              type="submit"
              className="primary-button board-compact-btn"
              disabled={disabled}
            >
              Save
            </button>
            <button
              type="button"
              className="shell-button board-compact-btn"
              onClick={cancelEdit}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          <p className="board-card-text">{card.text}</p>

          {card.tags.length > 0 && (
            <ul className="board-tag-list" aria-label="Idea tags">
              {card.tags.map((tag) => (
                <li key={tag} className="board-tag-chip mono">
                  {tag}
                </li>
              ))}
            </ul>
          )}

          {card.promotedNotePath && (
            <div className="board-promoted-row">
              <p
                className="board-promoted-meta mono"
                title={card.promotedNotePath}
              >
                Promoted: {card.promotedNotePath}
              </p>
              {!isOverlay && onOpenPromotedNote && (
                <button
                  type="button"
                  className="board-card-action-btn"
                  aria-label={`Open promoted note for ${shortLabel}`}
                  onClick={() => {
                    if (card.promotedNotePath) {
                      onOpenPromotedNote(card.promotedNotePath);
                    }
                  }}
                >
                  Open note
                </button>
              )}
            </div>
          )}

          {!isOverlay && (
            <div className="board-card-move-bar">
              <select
                className="board-column-select"
                aria-label={`Column for ${shortLabel}`}
                value={card.column}
                disabled={disabled}
                onChange={(e) =>
                  void onMoveColumn(card.id, e.target.value as BrainstormColumn)
                }
              >
                {BRAINSTORM_COLUMNS.map((col) => (
                  <option key={col} value={col}>
                    {BRAINSTORM_COLUMN_LABELS[col]}
                  </option>
                ))}
              </select>

              <div className="board-step-buttons">
                <button
                  type="button"
                  className="board-step-btn"
                  disabled={!canMoveLeft}
                  aria-label={`Move ${shortLabel} left`}
                  title="Move to previous column"
                  onClick={() => void onMoveStep(card.id, "left")}
                >
                  <ArrowDirectionIcon direction="left" size={12} />
                </button>
                <button
                  type="button"
                  className="board-step-btn"
                  disabled={!canMoveUp}
                  aria-label={`Move ${shortLabel} up`}
                  title="Move earlier in column"
                  onClick={() => void onMoveStep(card.id, "up")}
                >
                  <ArrowDirectionIcon direction="up" size={12} />
                </button>
                <button
                  type="button"
                  className="board-step-btn"
                  disabled={!canMoveDown}
                  aria-label={`Move ${shortLabel} down`}
                  title="Move later in column"
                  onClick={() => void onMoveStep(card.id, "down")}
                >
                  <ArrowDirectionIcon direction="down" size={12} />
                </button>
                <button
                  type="button"
                  className="board-step-btn"
                  disabled={!canMoveRight}
                  aria-label={`Move ${shortLabel} right`}
                  title="Move to next column"
                  onClick={() => void onMoveStep(card.id, "right")}
                >
                  <ArrowDirectionIcon direction="right" size={12} />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </article>
  );
}
