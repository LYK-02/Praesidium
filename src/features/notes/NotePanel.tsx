import { useState } from "react";
import { useEditorStore, type EditorStatus } from "../../state/editorStore";
import { ConnectionsPanel } from "../wikilinks/ConnectionsPanel";
import type { GraphNode, NoteLinkItem } from "../workspace/types";
import { CodeMirrorEditor } from "./CodeMirrorEditor";
import { MarkdownPreview } from "./MarkdownPreview";

interface NotePanelProps {
  selectedNode: GraphNode;
  nodes?: GraphNode[];
  wikilinks?: NoteLinkItem[];
  onRefreshWorkspace?: (options?: { silent?: boolean }) => Promise<void>;
  onSelectNodeId?: (nodeId: string) => void;
  onNavigateToNode?: (nodeId: string) => void;
  onOpenSaveAs?: (suggestedTitle: string, currentContent: string) => void;
  onCreateMissingNote?: (title: string) => void;
}

function statusBadgeLabel(status: EditorStatus, dirty: boolean): string {
  switch (status) {
    case "loading":
      return "Loading";
    case "saving":
      return "Saving";
    case "conflict":
      return "Conflict";
    case "missing":
      return "Missing on disk";
    case "error":
      return dirty ? "Save failed (unsaved)" : "Error";
    case "dirty":
      return "Unsaved edits";
    case "clean":
      return "Saved";
    case "idle":
      return "Ready";
  }
}

function shortRevision(revision: string | null): string {
  if (!revision) {
    return "—";
  }
  const clean = revision.replace(/^sha256:/, "");
  return clean.slice(0, 8);
}

/** Markdown note editor, live sanitized preview, and conflict/error recovery surface. */
export function NotePanel({
  selectedNode,
  nodes = [],
  wikilinks = [],
  onRefreshWorkspace,
  onSelectNodeId,
  onNavigateToNode,
  onOpenSaveAs,
  onCreateMissingNote,
}: NotePanelProps) {
  const activeRelativePath = useEditorStore((s) => s.activeRelativePath);
  const activeTitle = useEditorStore((s) => s.activeTitle);
  const buffer = useEditorStore((s) => s.buffer);
  const savedContent = useEditorStore((s) => s.savedContent);
  const revision = useEditorStore((s) => s.revision);
  const modifiedAt = useEditorStore((s) => s.modifiedAt);
  const byteLength = useEditorStore((s) => s.byteLength);
  const lineCount = useEditorStore((s) => s.lineCount);
  const status = useEditorStore((s) => s.status);
  const viewMode = useEditorStore((s) => s.viewMode);
  const error = useEditorStore((s) => s.error);
  const conflict = useEditorStore((s) => s.conflict);
  const externalUpdateNotice = useEditorStore((s) => s.externalUpdateNotice);
  const editorDocVersion = useEditorStore((s) => s.editorDocVersion);

  const setBuffer = useEditorStore((s) => s.setBuffer);
  const setViewMode = useEditorStore((s) => s.setViewMode);
  const saveNote = useEditorStore((s) => s.saveNote);
  const reloadFromDisk = useEditorStore((s) => s.reloadFromDisk);
  const overwriteConflictWithLocal = useEditorStore(
    (s) => s.overwriteConflictWithLocal,
  );
  const recreateMissingNote = useEditorStore((s) => s.recreateMissingNote);
  const openMovedTarget = useEditorStore((s) => s.openMovedTarget);
  const dismissExternalUpdateNotice = useEditorStore(
    (s) => s.dismissExternalUpdateNotice,
  );
  const clearError = useEditorStore((s) => s.clearError);

  const [showCompare, setShowCompare] = useState(false);
  const [confirmDiscardReload, setConfirmDiscardReload] = useState(false);
  const [confirmOverwriteConflict, setConfirmOverwriteConflict] =
    useState(false);

  const isNoteSynchronized = activeRelativePath === selectedNode.relativePath;
  const isDirty = isNoteSynchronized && buffer !== savedContent;
  const canSave =
    isNoteSynchronized &&
    isDirty &&
    status !== "loading" &&
    status !== "saving" &&
    status !== "conflict" &&
    status !== "missing" &&
    revision !== null;

  const handleSave = () => {
    setConfirmDiscardReload(false);
    setConfirmOverwriteConflict(false);
    void saveNote().then((ok) => {
      if (ok && onRefreshWorkspace) {
        void onRefreshWorkspace({ silent: true });
      }
    });
  };

  const handleReloadRequest = async () => {
    if (isDirty && !confirmDiscardReload) {
      setConfirmDiscardReload(true);
      return;
    }
    setConfirmDiscardReload(false);
    setConfirmOverwriteConflict(false);
    setShowCompare(false);
    await reloadFromDisk();
  };

  const handleConfirmOverwrite = async () => {
    if (!confirmOverwriteConflict) {
      setConfirmOverwriteConflict(true);
      return;
    }
    setConfirmOverwriteConflict(false);
    setShowCompare(false);
    const ok = await overwriteConflictWithLocal();
    if (ok && onRefreshWorkspace) {
      await onRefreshWorkspace();
    }
  };

  const handleRecreateMissing = async () => {
    const ok = await recreateMissingNote();
    if (ok && onRefreshWorkspace) {
      await onRefreshWorkspace();
    }
  };

  const handleOpenMovedTarget = async () => {
    const newNodeId = await openMovedTarget();
    if (newNodeId && onSelectNodeId) {
      onSelectNodeId(newNodeId);
    }
  };

  return (
    <div className="note-panel">
      <div className="note-header">
        <div className="note-title-row">
          <div className="note-heading-group">
            <h2 className="note-title">
              {isNoteSynchronized
                ? (activeTitle ?? selectedNode.name)
                : selectedNode.name}
            </h2>
            <p className="mono path-caption" title={selectedNode.relativePath}>
              {selectedNode.relativePath}
            </p>
          </div>
          <span
            className={`note-status-badge status-${status}`}
            role="status"
            data-testid="note-save-status"
          >
            {statusBadgeLabel(status, isDirty)}
          </span>
        </div>

        <div className="note-meta-strip">
          <span className="mono">{lineCount} lines</span>
          <span className="mono">{byteLength} B</span>
          <span className="mono" title={revision ?? undefined}>
            rev {shortRevision(revision)}
          </span>
          {modifiedAt ? (
            <span>{new Date(modifiedAt).toLocaleTimeString()}</span>
          ) : null}
        </div>

        {selectedNode.duplicateTitle && (
          <p className="inline-notice">
            Duplicate note title detected; identified uniquely by relative path.
          </p>
        )}

        <div className="note-toolbar">
          <div
            className="segmented-control"
            role="tablist"
            aria-label="Editor view mode"
          >
            {(["edit", "preview", "split"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                role="tab"
                aria-selected={viewMode === mode}
                className={`segment-button${viewMode === mode ? " is-active" : ""}`}
                onClick={() => setViewMode(mode)}
              >
                {mode === "edit"
                  ? "Edit"
                  : mode === "preview"
                    ? "Preview"
                    : "Split"}
              </button>
            ))}
          </div>

          <div className="note-toolbar-actions">
            <button
              type="button"
              className="shell-button"
              disabled={status === "loading" || status === "saving"}
              onClick={() => void handleReloadRequest()}
            >
              {confirmDiscardReload ? "Confirm discard & reload" : "Reload"}
            </button>
            <button
              type="button"
              className="primary-button"
              disabled={!canSave}
              onClick={handleSave}
            >
              {status === "saving" ? "Saving…" : "Save"}
            </button>
          </div>
        </div>

        {confirmDiscardReload && (
          <div className="inline-confirm-bar" role="alert">
            <span>Reloading will discard unsaved local edits.</span>
            <div className="row-actions">
              <button
                type="button"
                className="shell-button"
                onClick={() => void handleReloadRequest()}
              >
                Discard & reload
              </button>
              <button
                type="button"
                className="shell-button"
                onClick={() => setConfirmDiscardReload(false)}
              >
                Keep editing
              </button>
            </div>
          </div>
        )}
      </div>

      {status === "conflict" && (
        <section
          className="note-recovery-banner is-conflict"
          role="alert"
          data-testid="note-conflict-banner"
        >
          <div className="recovery-header">
            <strong className="error-code">FILE_CONFLICT</strong>
            <span>
              External change detected on disk. Your local edits are preserved.
            </span>
          </div>
          {conflict?.checking && (
            <p className="muted-copy">Inspecting latest disk contents…</p>
          )}
          {conflict?.checkError && (
            <p className="muted-copy">
              Could not inspect disk copy ({conflict.checkError.message}).
            </p>
          )}
          <div className="recovery-actions">
            <button
              type="button"
              className="shell-button"
              disabled={
                conflict?.checking || conflict?.diskContent === undefined
              }
              onClick={() => setShowCompare((prev) => !prev)}
            >
              {showCompare ? "Hide compare" : "Compare disk"}
            </button>
            <button
              type="button"
              className="shell-button"
              onClick={() => void handleReloadRequest()}
            >
              {confirmDiscardReload
                ? "Confirm discard local"
                : "Reload external"}
            </button>
            <button
              type="button"
              className="primary-button"
              disabled={conflict?.checking}
              onClick={() => void handleConfirmOverwrite()}
            >
              {confirmOverwriteConflict
                ? "Confirm overwrite disk"
                : "Keep local & overwrite"}
            </button>
          </div>
          {confirmOverwriteConflict && (
            <div className="inline-confirm-bar">
              <span>
                Overwrite external file on disk with your local buffer?
              </span>
              <button
                type="button"
                className="shell-button"
                onClick={() => setConfirmOverwriteConflict(false)}
              >
                Cancel
              </button>
            </div>
          )}

          {showCompare && conflict?.diskContent !== undefined && (
            <div
              className="conflict-compare-grid"
              data-testid="conflict-compare"
            >
              <div className="compare-pane">
                <div className="compare-pane-title">
                  <span>Disk version</span>
                  <span className="mono">
                    rev {shortRevision(conflict.diskRevision ?? null)}
                  </span>
                </div>
                <pre className="compare-pre">{conflict.diskContent}</pre>
              </div>
              <div className="compare-pane">
                <div className="compare-pane-title">
                  <span>Local buffer</span>
                  <span className="mono">{lineCount} lines</span>
                </div>
                <pre className="compare-pre">{buffer}</pre>
              </div>
            </div>
          )}
        </section>
      )}

      {status === "missing" && (
        <section
          className="note-recovery-banner is-missing"
          role="alert"
          data-testid="note-missing-banner"
        >
          <div className="recovery-header">
            <strong className="error-code">PATH_NOT_FOUND</strong>
            <span>
              {error?.message ??
                "This file no longer exists on disk. Unsaved local buffer is preserved."}
            </span>
          </div>
          <div className="recovery-actions">
            {conflict?.movedToRelativePath && (
              <button
                type="button"
                className="primary-button"
                onClick={() => void handleOpenMovedTarget()}
              >
                Open moved note
              </button>
            )}
            {buffer.length > 0 && (
              <button
                type="button"
                className={
                  conflict?.movedToRelativePath
                    ? "shell-button"
                    : "primary-button"
                }
                onClick={() => void handleRecreateMissing()}
              >
                Recreate file
              </button>
            )}
            {onOpenSaveAs && (
              <button
                type="button"
                className="shell-button"
                onClick={() =>
                  onOpenSaveAs(`${selectedNode.name} Copy`, buffer)
                }
              >
                Save as new note
              </button>
            )}
            <button
              type="button"
              className="shell-button"
              onClick={() => void reloadFromDisk()}
            >
              Check disk
            </button>
          </div>
        </section>
      )}

      {externalUpdateNotice && (
        <div
          className="inline-confirm-bar"
          role="status"
          data-testid="note-external-notice"
        >
          <span>{externalUpdateNotice}</span>
          <button
            type="button"
            className="shell-button"
            onClick={dismissExternalUpdateNotice}
          >
            Dismiss
          </button>
        </div>
      )}

      {status === "error" && error && (
        <section
          className="note-recovery-banner is-error"
          role="alert"
          data-testid="note-error-banner"
        >
          <div className="recovery-header">
            <strong className="error-code">{error.code}</strong>
            <span>{error.message}</span>
          </div>
          <div className="recovery-actions">
            {error.recoverable && revision !== null && (
              <button
                type="button"
                className="primary-button"
                onClick={handleSave}
              >
                Retry save
              </button>
            )}
            {error.recoverable && revision === null && (
              <button
                type="button"
                className="primary-button"
                onClick={() => void reloadFromDisk()}
              >
                Retry open
              </button>
            )}
            <button type="button" className="shell-button" onClick={clearError}>
              Dismiss
            </button>
          </div>
        </section>
      )}

      <div className={`note-surface mode-${viewMode}`}>
        {status === "loading" && !isNoteSynchronized ? (
          <div className="note-loading-state" role="status">
            <p className="muted-copy">Loading note from disk…</p>
          </div>
        ) : (
          <>
            {(viewMode === "edit" || viewMode === "split") && (
              <div className="note-editor-pane">
                <CodeMirrorEditor
                  docKey={`${selectedNode.relativePath}:${editorDocVersion}`}
                  value={isNoteSynchronized ? buffer : ""}
                  readOnly={status === "loading"}
                  ariaLabel={`Edit ${selectedNode.name}`}
                  onChange={setBuffer}
                  onSave={handleSave}
                />
              </div>
            )}
            {(viewMode === "preview" || viewMode === "split") && (
              <div className="note-preview-pane">
                <MarkdownPreview
                  content={isNoteSynchronized ? buffer : ""}
                  nodes={nodes}
                  onNavigateToNode={onNavigateToNode ?? onSelectNodeId}
                  onCreateMissingNote={onCreateMissingNote}
                />
              </div>
            )}
          </>
        )}
      </div>

      <ConnectionsPanel
        key={selectedNode.id}
        activeNoteNode={selectedNode}
        wikilinks={wikilinks}
        onNavigateToNode={(targetId) => {
          (onNavigateToNode ?? onSelectNodeId)?.(targetId);
        }}
      />
    </div>
  );
}
