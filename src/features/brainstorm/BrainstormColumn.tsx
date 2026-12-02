import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { useDroppable } from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { PlusIcon } from "../../components/BrandMark";
import {
  BRAINSTORM_COLUMN_LABELS,
  MAX_BRAINSTORM_CARDS,
  MAX_CARD_TEXT_CHARS,
  type BrainstormCard,
  type BrainstormColumn,
} from "./types";
import {
  parseTagsInput,
  validateCardInput,
  type MoveDirection,
} from "./boardOperations";
import { BrainstormCardItem } from "./BrainstormCardItem";

interface BrainstormColumnProps {
  column: BrainstormColumn;
  cards: BrainstormCard[];
  totalBoardCards: number;
  boardEmpty: boolean;
  disabled: boolean;
  composerOpen: boolean;
  onOpenComposer: (column: BrainstormColumn) => void;
  onCloseComposer: () => void;
  onCreateCard: (
    text: string,
    tags: string[],
    column: BrainstormColumn,
  ) => Promise<boolean>;
  onUpdateCard: (
    cardId: string,
    text: string,
    tags: string[],
  ) => Promise<boolean>;
  onDeleteCard: (cardId: string) => Promise<boolean>;
  onMoveColumn: (
    cardId: string,
    targetColumn: BrainstormColumn,
  ) => Promise<void>;
  onMoveStep: (cardId: string, direction: MoveDirection) => Promise<void>;
  onRequestPromote?: (card: BrainstormCard) => void;
  onOpenPromotedNote?: (relativePath: string) => void;
  promotingCardId?: string | null;
  onDraftActiveChange: (hasDraft: boolean) => void;
}

/** Single column container (`Raw`, `Exploring`, `Decided`, or `Done`) with droppable target and inline composer. */
export function BrainstormColumnPane({
  column,
  cards,
  totalBoardCards,
  boardEmpty,
  disabled,
  composerOpen,
  onOpenComposer,
  onCloseComposer,
  onCreateCard,
  onUpdateCard,
  onDeleteCard,
  onMoveColumn,
  onMoveStep,
  onRequestPromote,
  onOpenPromotedNote,
  promotingCardId = null,
  onDraftActiveChange,
}: BrainstormColumnProps) {
  const [text, setText] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const label = BRAINSTORM_COLUMN_LABELS[column];

  const { setNodeRef, isOver } = useDroppable({
    id: `col:${column}`,
    data: {
      type: "column",
      column,
    },
  });

  useEffect(() => {
    if (composerOpen) {
      const id = window.requestAnimationFrame(() => {
        textareaRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(id);
    }
    return undefined;
  }, [composerOpen]);

  const handleTextChange = (next: string) => {
    setText(next);
    onDraftActiveChange(next.trim().length > 0 || tagsInput.trim().length > 0);
  };

  const handleTagsChange = (next: string) => {
    setTagsInput(next);
    onDraftActiveChange(text.trim().length > 0 || next.trim().length > 0);
  };

  const handleCancel = () => {
    setText("");
    setTagsInput("");
    setValidationError(null);
    onDraftActiveChange(false);
    onCloseComposer();
  };

  const handleSubmit = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    if (totalBoardCards >= MAX_BRAINSTORM_CARDS) {
      setValidationError(
        `Board cannot exceed ${MAX_BRAINSTORM_CARDS} cards per subject.`,
      );
      return;
    }
    const parsedTags = parseTagsInput(tagsInput);
    const err = validateCardInput(text, parsedTags);
    if (err) {
      setValidationError(err);
      return;
    }
    setValidationError(null);
    await onCreateCard(text, parsedTags, column);
    setText("");
    setTagsInput("");
    onDraftActiveChange(false);
    onCloseComposer();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      void handleSubmit();
    } else if (event.key === "Escape") {
      event.preventDefault();
      handleCancel();
    }
  };

  return (
    <section
      ref={setNodeRef}
      className={`board-column${isOver ? " is-drop-target" : ""}`}
      aria-label={`${label} column`}
      data-testid={`board-column-${column}`}
    >
      <header className="board-column-header">
        <div className="board-column-heading">
          <h3 className="board-column-title">{label}</h3>
          <span className="board-column-count mono">{cards.length}</span>
        </div>
        <button
          type="button"
          className="board-column-add-btn"
          disabled={disabled}
          aria-label={`Add idea in ${label}`}
          onClick={() => onOpenComposer(column)}
        >
          <PlusIcon size={12} />
          <span>Add</span>
        </button>
      </header>

      {composerOpen && (
        <form
          className="board-composer"
          data-testid={`board-composer-${column}`}
          onSubmit={(e) => void handleSubmit(e)}
        >
          <label className="field-label">
            <span>Idea text</span>
            <textarea
              ref={textareaRef}
              className="field-textarea"
              rows={3}
              maxLength={MAX_CARD_TEXT_CHARS}
              placeholder="Write a rough idea"
              aria-label={`New idea in ${label}`}
              value={text}
              disabled={disabled}
              onKeyDown={handleKeyDown}
              onChange={(e) => handleTextChange(e.target.value)}
            />
          </label>
          <label className="field-label">
            <span>Tags (comma-separated)</span>
            <input
              type="text"
              className="field-input"
              placeholder="cpp, pointers"
              aria-label={`Tags for new idea in ${label}`}
              value={tagsInput}
              disabled={disabled}
              onChange={(e) => handleTagsChange(e.target.value)}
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
              Add card
            </button>
            <button
              type="button"
              className="shell-button board-compact-btn"
              onClick={handleCancel}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="board-column-cards">
        <SortableContext
          items={cards.map((c) => c.id)}
          strategy={verticalListSortingStrategy}
        >
          {cards.map((card, idx) => (
            <BrainstormCardItem
              key={card.id}
              card={card}
              indexInColumn={idx}
              columnCount={cards.length}
              disabled={disabled}
              onUpdate={onUpdateCard}
              onDelete={onDeleteCard}
              onMoveColumn={onMoveColumn}
              onMoveStep={onMoveStep}
              onRequestPromote={onRequestPromote}
              onOpenPromotedNote={onOpenPromotedNote}
              promoting={promotingCardId === card.id}
              onEditOpenChange={onDraftActiveChange}
            />
          ))}
        </SortableContext>

        {cards.length === 0 && !composerOpen && (
          <div className="board-column-empty">
            {column === "raw" && boardEmpty ? (
              <>
                <p className="muted-copy">
                  Capture an idea to start this subject&apos;s board.
                </p>
                <button
                  type="button"
                  className="primary-button board-compact-btn"
                  disabled={disabled}
                  onClick={() => onOpenComposer("raw")}
                >
                  Add idea
                </button>
              </>
            ) : (
              <p className="board-empty-hint">No cards</p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
