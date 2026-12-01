import { useEffect, useState } from "react";
import {
  BastionMark,
  EmptyWorkspaceEmblem,
  NodeNoteIcon,
  NodeRootIcon,
  NodeSemesterIcon,
  NodeSubjectIcon,
  WikilinkIcon,
} from "./BrandMark";
import {
  fetchShellInfo,
  type ShellConnectionResult,
} from "../features/workspace/shellClient";

const SHORTCUTS = [
  { keys: "Ctrl+K", label: "Command palette" },
  { keys: "Ctrl+N", label: "Quick capture" },
  { keys: "Ctrl+S", label: "Save note" },
  { keys: "Esc", label: "Close panel" },
] as const;

const HIERARCHY_LEGEND = [
  { label: "Root", Icon: NodeRootIcon },
  { label: "Semester", Icon: NodeSemesterIcon },
  { label: "Subject", Icon: NodeSubjectIcon },
  { label: "Markdown note", Icon: NodeNoteIcon },
  { label: "Wikilink", Icon: WikilinkIcon },
] as const;

/** Phase 0 three-region desktop shell implementing `DESIGN_SYSTEM.md` and `APP_FLOW.md`. */
export function WorkspaceShell() {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [contextOpen, setContextOpen] = useState(true);
  const [pickerNotice, setPickerNotice] = useState<string | null>(null);
  const [shellState, setShellState] = useState<ShellConnectionResult | null>(
    null,
  );

  useEffect(() => {
    let active = true;
    void fetchShellInfo().then((result) => {
      if (active) {
        setShellState(result);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleChooseWorkspace = () => {
    setPickerNotice(
      "Folder picker and safe workspace scanning are scheduled for Phase 1. Desktop shell is ready.",
    );
  };

  return (
    <div className="shell-root">
      <header className="shell-header">
        <div className="shell-brand">
          <BastionMark size={18} />
          <span className="shell-wordmark">PRAESIDIUM</span>
          <span className="shell-status-pill" role="status">
            No workspace
          </span>
        </div>

        <div className="shell-actions">
          <button
            type="button"
            className="shell-button"
            aria-expanded={sidebarOpen}
            aria-controls="praesidium-sidebar"
            onClick={() => setSidebarOpen((open) => !open)}
          >
            {sidebarOpen ? "Hide sidebar" : "Show sidebar"}
          </button>
          <button
            type="button"
            className="shell-button"
            aria-expanded={contextOpen}
            aria-controls="praesidium-context-panel"
            onClick={() => setContextOpen((open) => !open)}
          >
            {contextOpen ? "Hide details" : "Show details"}
          </button>
        </div>
      </header>

      <div className="shell-body">
        {sidebarOpen && (
          <aside
            id="praesidium-sidebar"
            className="shell-sidebar"
            aria-label="Workspace sidebar"
          >
            <section className="panel-section">
              <h2 className="section-heading">Workspace</h2>
              <p className="muted-copy">
                Select a root notes folder to build the tree and knowledge
                graph.
              </p>
              <button
                type="button"
                className="primary-button full-width"
                onClick={handleChooseWorkspace}
              >
                Choose workspace
              </button>
            </section>

            <section className="panel-section">
              <h2 className="section-heading">Entities</h2>
              <ul className="entity-list">
                {HIERARCHY_LEGEND.map(({ label, Icon }) => (
                  <li key={label} className="entity-row">
                    <Icon size={16} />
                    <span>{label}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="panel-section">
              <h2 className="section-heading">Shortcuts</h2>
              <ul className="shortcut-list">
                {SHORTCUTS.map((item) => (
                  <li key={item.keys} className="shortcut-row">
                    <span>{item.label}</span>
                    <kbd className="keycap">{item.keys}</kbd>
                  </li>
                ))}
              </ul>
            </section>
          </aside>
        )}

        <main className="shell-canvas" aria-label="Knowledge graph canvas">
          <div className="welcome-card">
            <EmptyWorkspaceEmblem size={88} />
            <h1 className="welcome-title">Praesidium</h1>
            <p className="welcome-copy">
              A local-first Linux workspace turning folders, Markdown notes, and
              wikilinks into a calm knowledge graph.
            </p>
            <div className="welcome-actions">
              <button
                type="button"
                className="primary-button"
                onClick={handleChooseWorkspace}
              >
                Choose workspace
              </button>
            </div>
            {pickerNotice && (
              <p className="inline-notice" role="status">
                {pickerNotice}
              </p>
            )}
          </div>
        </main>

        {contextOpen && (
          <aside
            id="praesidium-context-panel"
            className="shell-context"
            aria-label="Context inspector"
          >
            <section className="panel-section">
              <h2 className="section-heading">Shell status</h2>
              {shellState === null && (
                <p className="muted-copy">Checking local runtime…</p>
              )}
              {shellState?.mode === "error" && (
                <div className="error-box" role="alert">
                  <strong className="error-code">
                    {shellState.error.code}
                  </strong>
                  <p>{shellState.error.message}</p>
                </div>
              )}
              {shellState && shellState.mode !== "error" && (
                <dl className="meta-list">
                  <div className="meta-row">
                    <dt>Runtime</dt>
                    <dd>
                      {shellState.mode === "tauri"
                        ? "Tauri desktop"
                        : "Browser preview"}
                    </dd>
                  </div>
                  <div className="meta-row">
                    <dt>Version</dt>
                    <dd className="mono">{shellState.info.version}</dd>
                  </div>
                  <div className="meta-row">
                    <dt>Target</dt>
                    <dd className="mono">
                      {shellState.info.platform}/{shellState.info.arch}
                    </dd>
                  </div>
                  <div className="meta-row">
                    <dt>Network</dt>
                    <dd>
                      {shellState.info.offlineMode
                        ? "Offline local-first"
                        : "Online"}
                    </dd>
                  </div>
                  <div className="meta-row">
                    <dt>Canonical data</dt>
                    <dd>Markdown &amp; brainstorm.json</dd>
                  </div>
                </dl>
              )}
            </section>
          </aside>
        )}
      </div>
    </div>
  );
}
