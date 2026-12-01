import { useEffect, useMemo, useState } from "react";
import { BastionMark, EmptyWorkspaceEmblem } from "./BrandMark";
import {
  fetchShellInfo,
  type ShellConnectionResult,
} from "../features/workspace/shellClient";
import { SidebarTree } from "../features/workspace/SidebarTree";
import { GraphCanvas } from "../features/graph/GraphCanvas";
import { useWorkspaceStore } from "../state/workspaceStore";
import { useGraphStore } from "../state/graphStore";
import { useUiStore } from "../state/uiStore";

const SHORTCUTS = [
  { keys: "Ctrl+K", label: "Command palette" },
  { keys: "Ctrl+N", label: "Quick capture" },
  { keys: "Ctrl+S", label: "Save note" },
  { keys: "Esc", label: "Close panel" },
] as const;

function formatModified(epochMs?: number): string {
  if (!epochMs) {
    return "Unknown";
  }
  return new Date(epochMs).toLocaleString();
}

/** Three-region desktop shell integrating Phase 1 workspace selection, safe scan, tree, and graph. */
export function WorkspaceShell() {
  const [shellState, setShellState] = useState<ShellConnectionResult | null>(
    null,
  );

  const workspace = useWorkspaceStore((s) => s.workspace);
  const scanStatus = useWorkspaceStore((s) => s.scanStatus);
  const nodes = useWorkspaceStore((s) => s.nodes);
  const edges = useWorkspaceStore((s) => s.edges);
  const warnings = useWorkspaceStore((s) => s.warnings);
  const totalFolders = useWorkspaceStore((s) => s.totalFolders);
  const totalNotes = useWorkspaceStore((s) => s.totalNotes);
  const error = useWorkspaceStore((s) => s.error);
  const chooseWorkspace = useWorkspaceStore((s) => s.chooseWorkspace);
  const refresh = useWorkspaceStore((s) => s.refresh);

  const selectedNodeId = useGraphStore((s) => s.selectedNodeId);
  const hoveredNodeId = useGraphStore((s) => s.hoveredNodeId);
  const camera = useGraphStore((s) => s.camera);
  const selectNode = useGraphStore((s) => s.selectNode);
  const setHoveredNode = useGraphStore((s) => s.setHoveredNode);
  const panBy = useGraphStore((s) => s.panBy);
  const zoomBy = useGraphStore((s) => s.zoomBy);
  const resetCamera = useGraphStore((s) => s.resetCamera);

  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const contextOpen = useUiStore((s) => s.contextOpen);
  const expandedIds = useUiStore((s) => s.expandedIds);
  const warningsDismissed = useUiStore((s) => s.warningsDismissed);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const toggleContext = useUiStore((s) => s.toggleContext);
  const toggleExpanded = useUiStore((s) => s.toggleExpanded);
  const seedExpandedDefaults = useUiStore((s) => s.seedExpandedDefaults);
  const expandAncestors = useUiStore((s) => s.expandAncestors);
  const dismissWarnings = useUiStore((s) => s.dismissWarnings);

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

  const handleChooseWorkspace = async () => {
    const res = await chooseWorkspace();
    if (res) {
      seedExpandedDefaults(res.nodes);
      selectNode("root");
      resetCamera();
    }
  };

  const handleRefresh = async () => {
    const res = await refresh();
    if (res) {
      seedExpandedDefaults(res.nodes);
    }
  };

  const handleSelectNode = (nodeId: string) => {
    selectNode(nodeId);
    expandAncestors(nodeId, nodes);
  };

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId],
  );

  const childCount = useMemo(() => {
    if (!selectedNode) return 0;
    return nodes.filter((n) => n.parentId === selectedNode.id).length;
  }, [nodes, selectedNode]);

  const isEmptyWorkspace =
    Boolean(workspace) &&
    scanStatus === "ready" &&
    totalNotes === 0 &&
    totalFolders === 0;
  const hasGraphData =
    Boolean(workspace) && nodes.length > 0 && !isEmptyWorkspace;

  return (
    <div className="shell-root">
      <header className="shell-header">
        <div className="shell-brand">
          <BastionMark size={18} />
          <span className="shell-wordmark">PRAESIDIUM</span>
          <span className="shell-status-pill" role="status">
            {scanStatus === "scanning"
              ? "Scanning…"
              : workspace
                ? `${workspace.name} · ${totalNotes} notes`
                : "No workspace"}
          </span>
        </div>

        <div className="shell-actions">
          {workspace && (
            <button
              type="button"
              className="shell-button"
              disabled={scanStatus === "scanning"}
              onClick={() => void handleRefresh()}
            >
              Refresh
            </button>
          )}
          <button
            type="button"
            className="shell-button"
            aria-expanded={sidebarOpen}
            aria-controls="praesidium-sidebar"
            onClick={toggleSidebar}
          >
            {sidebarOpen ? "Hide sidebar" : "Show sidebar"}
          </button>
          <button
            type="button"
            className="shell-button"
            aria-expanded={contextOpen}
            aria-controls="praesidium-context-panel"
            onClick={toggleContext}
          >
            {contextOpen ? "Hide details" : "Show details"}
          </button>
        </div>
      </header>

      {error && (
        <div className="banner-bar banner-error" role="alert">
          <div>
            <strong className="error-code">{error.code}</strong>
            <span>{error.message}</span>
          </div>
          <div className="banner-actions">
            {workspace && (
              <button
                type="button"
                className="shell-button"
                onClick={() => void handleRefresh()}
              >
                Retry scan
              </button>
            )}
            <button
              type="button"
              className="shell-button"
              onClick={() => void handleChooseWorkspace()}
            >
              Choose folder
            </button>
          </div>
        </div>
      )}

      {warnings.length > 0 && !warningsDismissed && (
        <div className="banner-bar banner-warning" role="status">
          <div>
            <strong>Partial scan notice ({warnings.length}):</strong>{" "}
            <span>
              {warnings[0]?.message}
              {warnings[0]?.relativePath
                ? ` (${warnings[0].relativePath})`
                : ""}
              {warnings.length > 1 ? ` +${warnings.length - 1} more` : ""}
            </span>
          </div>
          <button
            type="button"
            className="shell-button"
            onClick={dismissWarnings}
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="shell-body">
        {sidebarOpen && (
          <aside
            id="praesidium-sidebar"
            className="shell-sidebar"
            aria-label="Workspace sidebar"
          >
            <section className="panel-section">
              <h2 className="section-heading">Workspace</h2>
              {workspace ? (
                <>
                  <p className="mono path-caption" title={workspace.rootPath}>
                    {workspace.name}
                  </p>
                  <button
                    type="button"
                    className="shell-button full-width"
                    disabled={scanStatus === "scanning"}
                    onClick={() => void handleChooseWorkspace()}
                  >
                    Change workspace
                  </button>
                </>
              ) : (
                <>
                  <p className="muted-copy">
                    Select a root notes folder to build the tree and knowledge
                    graph.
                  </p>
                  <button
                    type="button"
                    className="primary-button full-width"
                    disabled={
                      scanStatus === "selecting" || scanStatus === "scanning"
                    }
                    onClick={() => void handleChooseWorkspace()}
                  >
                    {scanStatus === "selecting"
                      ? "Waiting for folder…"
                      : "Choose workspace"}
                  </button>
                </>
              )}
            </section>

            {nodes.length > 0 && (
              <section className="panel-section panel-tree">
                <h2 className="section-heading">Hierarchy</h2>
                <SidebarTree
                  nodes={nodes}
                  selectedNodeId={selectedNodeId}
                  expandedIds={expandedIds}
                  onSelectNode={handleSelectNode}
                  onToggleExpand={toggleExpanded}
                />
              </section>
            )}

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
          {!workspace && (
            <div className="welcome-card">
              <EmptyWorkspaceEmblem size={88} />
              <h1 className="welcome-title">Praesidium</h1>
              <p className="welcome-copy">
                A local-first Linux workspace turning folders, Markdown notes,
                and wikilinks into a calm knowledge graph.
              </p>
              <div className="welcome-actions">
                <button
                  type="button"
                  className="primary-button"
                  disabled={
                    scanStatus === "selecting" || scanStatus === "scanning"
                  }
                  onClick={() => void handleChooseWorkspace()}
                >
                  Choose workspace
                </button>
              </div>
            </div>
          )}

          {workspace && scanStatus === "scanning" && nodes.length === 0 && (
            <div className="welcome-card" role="status">
              <h1 className="welcome-title">Scanning workspace…</h1>
              <p className="welcome-copy">
                Reading folders and Markdown files safely without modifying
                disk.
              </p>
            </div>
          )}

          {isEmptyWorkspace && (
            <div className="welcome-card">
              <EmptyWorkspaceEmblem size={80} />
              <h1 className="welcome-title">
                No Markdown notes found in this folder yet
              </h1>
              <p className="welcome-copy">
                Selected folder <span className="mono">{workspace?.name}</span>{" "}
                has no visible subfolders or `.md` notes. Choose another folder
                or add Markdown files and refresh.
              </p>
              <div className="welcome-actions row-actions">
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => void handleChooseWorkspace()}
                >
                  Choose another folder
                </button>
                <button
                  type="button"
                  className="shell-button"
                  onClick={() => void handleRefresh()}
                >
                  Refresh
                </button>
              </div>
            </div>
          )}

          {hasGraphData && (
            <GraphCanvas
              nodes={nodes}
              edges={edges}
              selectedNodeId={selectedNodeId}
              hoveredNodeId={hoveredNodeId}
              camera={camera}
              onSelectNode={handleSelectNode}
              onHoverNode={setHoveredNode}
              onPanBy={panBy}
              onZoomBy={zoomBy}
              onResetCamera={resetCamera}
            />
          )}
        </main>

        {contextOpen && (
          <aside
            id="praesidium-context-panel"
            className="shell-context"
            aria-label="Context inspector"
          >
            {selectedNode ? (
              <section className="panel-section">
                <h2 className="section-heading">Selected entity</h2>
                <dl className="meta-list">
                  <div className="meta-row">
                    <dt>Name</dt>
                    <dd>{selectedNode.name}</dd>
                  </div>
                  <div className="meta-row">
                    <dt>Type</dt>
                    <dd className="mono">{selectedNode.type}</dd>
                  </div>
                  <div className="meta-row">
                    <dt>Path</dt>
                    <dd className="mono">{selectedNode.relativePath || "/"}</dd>
                  </div>
                  <div className="meta-row">
                    <dt>Children</dt>
                    <dd className="mono">{childCount}</dd>
                  </div>
                  <div className="meta-row">
                    <dt>Modified</dt>
                    <dd>{formatModified(selectedNode.modifiedAt)}</dd>
                  </div>
                </dl>
                {selectedNode.duplicateTitle && (
                  <p className="inline-notice">
                    Duplicate note title detected; identified uniquely by
                    relative path.
                  </p>
                )}
              </section>
            ) : (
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
                  </dl>
                )}
              </section>
            )}

            {warnings.length > 0 && (
              <section className="panel-section">
                <h2 className="section-heading">
                  Scan warnings ({warnings.length})
                </h2>
                <ul className="warning-list">
                  {warnings.map((w, index) => (
                    <li
                      key={`${w.code}-${w.relativePath ?? index}`}
                      className="warning-item"
                    >
                      <span className="error-code">{w.code}</span>
                      <span>
                        {w.relativePath ? `${w.relativePath}: ` : ""}
                        {w.message}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
