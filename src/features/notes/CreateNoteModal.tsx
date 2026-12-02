import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { restoreElementFocus } from "../productivity/shortcuts";
import type { AppError, GraphNode } from "../workspace/types";

interface CreateNoteModalProps {
  folders: GraphNode[];
  defaultFolderRelativePath: string;
  initialTitle?: string;
  initialContent?: string;
  heading?: string;
  onCancel: () => void;
  onSubmit: (
    folderRelativePath: string,
    title: string,
    content: string,
  ) => Promise<void>;
}

/** Accessible dialog for collision-safe Markdown note creation and Quick Capture inside a selected subject (`Ctrl+N`). */
export function CreateNoteModal({
  folders,
  defaultFolderRelativePath,
  initialTitle = "",
  initialContent = "",
  heading = "New Markdown note",
  onCancel,
  onSubmit,
}: CreateNoteModalProps) {
  const [title, setTitle] = useState(initialTitle);
  const [folderPath, setFolderPath] = useState(defaultFolderRelativePath);
  const [content, setContent] = useState(initialContent);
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
    const defaultBody = content || `# ${trimmed.replace(/\.md$/i, "")}\n\n`;
    try {
      await onSubmit(folderPath, trimmed, defaultBody);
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
        aria-labelledby="create-note-heading"
      >
        <h2 id="create-note-heading" className="modal-title">
          {heading}
        </h2>
        <form className="modal-form" onSubmit={(e) => void handleSubmit(e)}>
          <label className="field-label">
            <span>Note title</span>
            <input
              ref={titleInputRef}
              type="text"
              className="field-input"
              placeholder="Binary Trees"
              value={title}
              disabled={submitting}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>

          <label className="field-label">
            <span>Destination folder</span>
            <select
              className="field-input"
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
            <span>Initial Markdown (optional)</span>
            <textarea
              className="field-textarea mono"
              rows={5}
              placeholder="# Heading"
              value={content}
              disabled={submitting}
              onChange={(e) => setContent(e.target.value)}
            />
          </label>

          {error && (
            <div className="error-box" role="alert">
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
              {submitting ? "Creating…" : "Create note"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
