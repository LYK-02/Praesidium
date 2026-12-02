import { useEffect, useRef } from "react";
import type { EditorStatus, PendingNavigation } from "../../state/editorStore";

interface UnsavedChangesModalProps {
  pending: PendingNavigation | null;
  noteTitle: string | null;
  editorStatus: EditorStatus;
  sourceKind?: "note" | "board";
  onSaveAndContinue: () => Promise<void>;
  onDiscardAndContinue: () => Promise<void>;
  onCancel: () => void;
}

/** Explicit confirmation dialog protecting unsaved note or brainstorm edits on navigation (`E-23`). */
export function UnsavedChangesModal({
  pending,
  noteTitle,
  editorStatus,
  sourceKind = "note",
  onSaveAndContinue,
  onDiscardAndContinue,
  onCancel,
}: UnsavedChangesModalProps) {
  const cancelRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!pending) {
      return;
    }
    const id = window.requestAnimationFrame(() => {
      cancelRef.current?.focus();
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCancel();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(id);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [pending, onCancel]);

  if (!pending) {
    return null;
  }

  const saveBlockedByConflict =
    editorStatus === "conflict" || editorStatus === "missing";
  const busy = editorStatus === "saving";

  return (
    <div className="modal-backdrop" role="presentation">
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="unsaved-changes-heading"
      >
        <h2 id="unsaved-changes-heading" className="modal-title">
          {sourceKind === "board"
            ? `Unsaved brainstorm edits in ${noteTitle ?? "subject"}`
            : `Unsaved edits in ${noteTitle ?? "note"}`}
        </h2>
        <p className="muted-copy">
          {pending.kind === "switch_workspace"
            ? "You have unsaved changes before changing workspaces."
            : pending.kind === "create_note"
              ? "Save or discard your changes before creating a new note."
              : sourceKind === "board"
                ? "Save or discard your brainstorm changes before leaving this subject."
                : "Save or discard your changes before opening another note."}
        </p>
        {saveBlockedByConflict && (
          <p className="inline-notice">
            Automatic save is paused because the current{" "}
            {sourceKind === "board" ? "board" : "note"} has a disk conflict or
            missing target. Discard or cancel to resolve it first.
          </p>
        )}
        <div className="modal-actions">
          <button
            ref={cancelRef}
            type="button"
            className="shell-button"
            disabled={busy}
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type="button"
            className="shell-button"
            disabled={busy}
            onClick={() => void onDiscardAndContinue()}
          >
            Discard changes
          </button>
          <button
            type="button"
            className="primary-button"
            disabled={busy || saveBlockedByConflict}
            onClick={() => void onSaveAndContinue()}
          >
            {busy ? "Saving…" : "Save and continue"}
          </button>
        </div>
      </div>
    </div>
  );
}
