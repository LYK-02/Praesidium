import { useEffect, useRef, useState } from "react";
import { restoreElementFocus } from "../productivity/shortcuts";
import type { AppError, GraphNode } from "../workspace/types";
import {
  exportSubject,
  pickExportDestination,
  previewSubjectExport,
} from "./exportClient";
import type { ExportSubjectResult, SubjectExportPreview } from "./types";

interface ExportSubjectModalProps {
  open: boolean;
  workspaceId: string;
  subjectNode: GraphNode;
  onClose: () => void;
}

/** Subject export modal enforcing inclusion transparency (`D-022`) and overwrite checks (`E-25`, `E-26`). */
export function ExportSubjectModal({
  open,
  workspaceId,
  subjectNode,
  onClose,
}: ExportSubjectModalProps) {
  const [includeLinkedNotes, setIncludeLinkedNotes] = useState(false);
  const [includeBrainstorm, setIncludeBrainstorm] = useState(false);
  const requestKey = `${workspaceId}:${subjectNode.relativePath}:${includeLinkedNotes}:${includeBrainstorm}`;
  const [previewState, setPreviewState] = useState<{
    key: string;
    preview: SubjectExportPreview | null;
    error: AppError | null;
  }>({ key: "", preview: null, error: null });
  const [exporting, setExporting] = useState(false);
  const [confirmOverwritePath, setConfirmOverwritePath] = useState<
    string | null
  >(null);
  const [result, setResult] = useState<ExportSubjectResult | null>(null);
  const [error, setError] = useState<AppError | null>(null);

  const loadingPreview = open && previewState.key !== requestKey;
  const preview = previewState.preview;
  const activeError = error ?? previewState.error;

  const exportButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const id = window.requestAnimationFrame(() => {
      exportButtonRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, [open, subjectNode.relativePath]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !exporting) {
        event.preventDefault();
        const prev = previousFocusRef.current;
        onClose();
        restoreElementFocus(prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, exporting, onClose]);

  useEffect(() => {
    if (!open) {
      return;
    }
    let active = true;

    void previewSubjectExport(workspaceId, {
      subjectRelativePath: subjectNode.relativePath,
      includeLinkedNotes,
      includeBrainstorm,
    })
      .then((nextPreview) => {
        if (active) {
          setPreviewState({
            key: requestKey,
            preview: nextPreview,
            error: null,
          });
        }
      })
      .catch((err) => {
        if (active) {
          setPreviewState({
            key: requestKey,
            preview: null,
            error: err as AppError,
          });
        }
      });

    return () => {
      active = false;
    };
  }, [
    open,
    requestKey,
    workspaceId,
    subjectNode.relativePath,
    includeLinkedNotes,
    includeBrainstorm,
  ]);

  if (!open) {
    return null;
  }

  const closeAndRestoreFocus = () => {
    const prev = previousFocusRef.current;
    onClose();
    restoreElementFocus(prev);
  };

  const runExportToPath = async (
    destinationPath: string,
    allowOverwrite: boolean,
  ) => {
    setExporting(true);
    setError(null);
    try {
      const outcome = await exportSubject(workspaceId, {
        subjectRelativePath: subjectNode.relativePath,
        destinationPath,
        includeLinkedNotes,
        includeBrainstorm,
        allowOverwrite,
      });
      setConfirmOverwritePath(null);
      setResult(outcome);
    } catch (err) {
      const appErr = err as AppError;
      if (appErr.code === "FILE_ALREADY_EXISTS" && !allowOverwrite) {
        setConfirmOverwritePath(destinationPath);
      } else {
        setError(appErr);
      }
    } finally {
      setExporting(false);
    }
  };

  const handleChooseAndExport = async () => {
    if (!preview) {
      return;
    }
    setExporting(true);
    setError(null);
    setResult(null);
    setConfirmOverwritePath(null);
    try {
      const picked = await pickExportDestination(
        workspaceId,
        preview.suggestedFileName,
      );
      if (!picked) {
        setExporting(false);
        return;
      }
      if (picked.alreadyExists) {
        setConfirmOverwritePath(picked.destinationPath);
        setExporting(false);
        return;
      }
      await runExportToPath(picked.destinationPath, false);
    } catch (err) {
      setError(err as AppError);
      setExporting(false);
    }
  };

  const totalPreviewNotes = preview?.files.length ?? 0;
  const hasExportableContent =
    totalPreviewNotes > 0 || (preview?.brainstormCardCount ?? 0) > 0;

  return (
    <div className="modal-backdrop" role="presentation">
      <div
        className="modal-card export-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-subject-heading"
      >
        <h2 id="export-subject-heading" className="modal-title">
          Export subject as Markdown
        </h2>
        <p className="muted-copy mono">{subjectNode.relativePath}</p>

        <div className="export-options-group">
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={includeLinkedNotes}
              disabled={exporting}
              onChange={(e) => {
                setIncludeLinkedNotes(e.target.checked);
                setResult(null);
              }}
            />
            <span>Include external [[wikilink]] notes</span>
          </label>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={includeBrainstorm}
              disabled={exporting}
              onChange={(e) => {
                setIncludeBrainstorm(e.target.checked);
                setResult(null);
              }}
            />
            <span>Include brainstorm board summary</span>
          </label>
        </div>

        {loadingPreview && (
          <p className="muted-copy" role="status">
            Collecting subject notes…
          </p>
        )}

        {preview && !loadingPreview && (
          <div className="export-preview-box">
            <p className="search-summary mono">
              {preview.files.length} notes ·{" "}
              {preview.hasBrainstormBoard
                ? `${preview.brainstormCardCount} board cards`
                : includeBrainstorm
                  ? "no brainstorm.json"
                  : "notes only"}
            </p>
            {preview.files.length > 0 ? (
              <ul
                className="export-preview-list"
                aria-label="Files included in export"
              >
                {preview.files.map((item) => (
                  <li key={item.relativePath} className="export-preview-item">
                    <span className="mono">{item.relativePath}</span>
                    {item.section === "linkedExternalNote" && (
                      <span className="search-match-tag mono">linked</span>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted-copy">
                No Markdown notes found in this subject yet.
              </p>
            )}
            {preview.warnings.length > 0 && (
              <div className="inline-notice" role="status">
                <strong>Export notice:</strong> {preview.warnings[0]?.message}
              </div>
            )}
          </div>
        )}

        {confirmOverwritePath && (
          <div className="inline-notice export-overwrite-box" role="alert">
            <p>
              <strong>FILE_ALREADY_EXISTS:</strong> File already exists at{" "}
              <span className="mono">{confirmOverwritePath}</span>. Source
              workspace files remain untouched. Overwrite this export file?
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="shell-button"
                disabled={exporting}
                onClick={() => setConfirmOverwritePath(null)}
              >
                Keep existing file
              </button>
              <button
                type="button"
                className="primary-button"
                disabled={exporting}
                onClick={() => void runExportToPath(confirmOverwritePath, true)}
              >
                {exporting ? "Exporting…" : "Overwrite existing file"}
              </button>
            </div>
          </div>
        )}

        {activeError && (
          <div className="error-box" role="alert">
            <strong className="error-code">{activeError.code}</strong>
            <span>{activeError.message}</span>
          </div>
        )}

        {result && (
          <div className="export-success-box" role="status">
            <strong>Export written safely</strong>
            <p className="mono">{result.destinationPath}</p>
            <p className="muted-copy mono">
              {result.exportedNoteCount} subject notes ·{" "}
              {result.linkedExternalCount} external links · {result.byteLength}{" "}
              bytes
            </p>
          </div>
        )}

        <div className="modal-actions">
          <button
            type="button"
            className="shell-button"
            disabled={exporting}
            onClick={closeAndRestoreFocus}
          >
            {result ? "Done" : "Cancel"}
          </button>
          <button
            ref={exportButtonRef}
            type="button"
            className="primary-button"
            disabled={exporting || loadingPreview || !hasExportableContent}
            onClick={() => void handleChooseAndExport()}
          >
            {exporting ? "Exporting…" : "Choose file & export"}
          </button>
        </div>
      </div>
    </div>
  );
}
