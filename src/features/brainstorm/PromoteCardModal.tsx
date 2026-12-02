import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { restoreElementFocus } from "../productivity/shortcuts";
import type { AppError, GraphNode } from "../workspace/types";
import {
  buildPromotedNoteContent,
  suggestNoteTitleFromCard,
} from "./boardOperations";
import type { BrainstormCard } from "./types";

interface PromoteCardModalProps {
  card: BrainstormCard;
  folders: GraphNode[];
  defaultFolderRelativePath: string;
  onCancel: () => void;
  onSubmit: (
    destinationFolderRelativePath: string,
    title: string,
    content: string,
  ) => Promise<void>;
}

/** Accessible dialog for collision-safe brainstorm card promotion into a Markdown note (`F-06`, `E-19`). */
export function PromoteCardModal({
  card,
  folders,
  defaultFolderRelativePath,
  onCancel,
  onSubmit,
}: PromoteCardModalProps) {
  const initialTitle = useMemo(
    () => suggestNoteTitleFromCard(card.text),
    [card.text],
  );
  const [title, setTitle] = useState(initialTitle);
  const [folderPath, setFolderPath] = useState(defaultFolderRelativePath);
  const [content, setContent] = useState(() =>
    buildPromotedNoteContent(initialTitle, card),
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<AppError | null>(null);

  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
  }, []);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      titleInputRef.current?.focus();
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting) {
        event.preventDefault();
        const prev = previousFocusRef.current;
        onCancel();
        restoreElementFocus(prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(id);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [submitting, onCancel]);

  const sortedFolders = useMemo(
    () =>
      [...folders].sort((a, b) => a.relativePath.localeCompare(b.relativePath)),
    [folders],
  );

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = title.trim();
    if (!trimmed || trimmed === "." || trimmed === "..") {
      setError({
        code: "INVALID_NOTE_TITLE",
        message: "Enter a note title other than `.` or `..`.",
        recoverable: true,
      });
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(folderPath, trimmed, content);
    } catch (err) {
      setError(err as AppError);
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" role="presentation">
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="promote-card-heading"
        data-testid="promote-card-modal"
      >
        <h2 id="promote-card-heading" className="modal-title">
          Promote idea to Markdown note
        </h2>
        <p className="muted-copy">
          Creates a new `.md` file without overwriting existing notes, moves
          this card to Done, and links back
        </p>
        <form className="modal-form" onSubmit={(e) => void handleSubmit(e)}>
          <label className="field-label">
            <span>Note title</span>
            <input
              ref={titleInputRef}
              type="text"
              className="field-input"
              aria-label="Promoted note title"
              value={title}
              disabled={submitting}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>

          <label className="field-label">
            <span>Destination folder</span>
            <select
              className="field-input"
              aria-label="Destination folder"
              value={folderPath}
              disabled={submitting}
              onChange={(e) => setFolderPath(e.target.value)}
            >
              <option value="">Workspace root (/)</option>
              {sortedFolders.map((folder) => (
                <option key={folder.id} value={folder.relativePath}>
                  {folder.relativePath}
                </option>
              ))}
            </select>
          </label>

          <label className="field-label">
            <span>Initial Markdown</span>
            <textarea
              className="field-textarea mono"
              rows={6}
              aria-label="Initial Markdown content"
              value={content}
              disabled={submitting}
              onChange={(e) => setContent(e.target.value)}
            />
          </label>

          {error && (
            <div
              className="error-box"
              role="alert"
              data-testid="promote-error-box"
            >
              <strong className="error-code">{error.code}</strong>
              <span>{error.message}</span>
            </div>
          )}

          <div className="modal-actions">
            <button
              type="button"
              className="shell-button"
              disabled={submitting}
              onClick={() => {
                const prev = previousFocusRef.current;
                onCancel();
                restoreElementFocus(prev);
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="primary-button"
              disabled={submitting}
            >
              {submitting ? "Promoting…" : "Promote to note"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
