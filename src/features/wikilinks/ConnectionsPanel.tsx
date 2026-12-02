import { useMemo, useState } from "react";
import { WikilinkIcon } from "../../components/BrandMark";
import type { GraphNode, NoteLinkItem } from "../workspace/types";

interface ConnectionsPanelProps {
  activeNoteNode: GraphNode;
  wikilinks: NoteLinkItem[];
  onNavigateToNode: (nodeId: string) => void;
}

function folderPrefix(relativePath: string): string {
  const idx = relativePath.lastIndexOf("/");
  return idx === -1 ? "root" : relativePath.slice(0, idx);
}

/** Displays incoming backlinks, resolved outgoing links, and unresolved/ambiguous references cleanly. */
export function ConnectionsPanel({
  activeNoteNode,
  wikilinks,
  onNavigateToNode,
}: ConnectionsPanelProps) {
  const backlinks = useMemo(
    () =>
      wikilinks.filter(
        (item) =>
          item.status === "resolved" && item.targetNodeId === activeNoteNode.id,
      ),
    [wikilinks, activeNoteNode.id],
  );

  const outgoing = useMemo(
    () => wikilinks.filter((item) => item.sourceNodeId === activeNoteNode.id),
    [wikilinks, activeNoteNode.id],
  );

  const resolvedOutgoing = useMemo(
    () => outgoing.filter((item) => item.status === "resolved"),
    [outgoing],
  );
  const unresolved = useMemo(
    () => outgoing.filter((item) => item.status === "unresolved"),
    [outgoing],
  );
  const ambiguous = useMemo(
    () => outgoing.filter((item) => item.status === "ambiguous"),
    [outgoing],
  );

  const hasAnySignal =
    backlinks.length > 0 ||
    resolvedOutgoing.length > 0 ||
    unresolved.length > 0 ||
    ambiguous.length > 0;

  const [expanded, setExpanded] = useState(hasAnySignal);

  return (
    <section
      className="note-connections"
      aria-label="Note connections and backlinks"
      data-testid="note-connections"
    >
      <div className="connections-header">
        <button
          type="button"
          className="connections-toggle"
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
        >
          <span className="connections-title">
            <WikilinkIcon size={14} />
            <span>Connections</span>
          </span>
          <span className="connections-summary mono">
            {backlinks.length} backlinks · {resolvedOutgoing.length} links
            {unresolved.length + ambiguous.length > 0
              ? ` · ${unresolved.length + ambiguous.length} issues`
              : ""}
          </span>
        </button>
      </div>

      {expanded && (
        <div className="connections-body">
          <div
            className="connections-group"
            data-testid="connections-backlinks"
          >
            <h3 className="connections-subheading">
              Backlinks ({backlinks.length})
            </h3>
            {backlinks.length === 0 ? (
              <p className="muted-copy">No notes link to this note yet.</p>
            ) : (
              <ul className="connections-list">
                {backlinks.map((item, index) => (
                  <li
                    key={`in-${item.sourceNodeId}-${item.line}-${index}`}
                    className="connections-row"
                  >
                    <button
                      type="button"
                      className="connection-link-btn"
                      onClick={() => onNavigateToNode(item.sourceNodeId)}
                    >
                      <span>{item.sourceTitle}</span>
                      <span className="mono connection-meta">
                        {folderPrefix(item.sourceRelativePath)} · L{item.line}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {resolvedOutgoing.length > 0 && (
            <div
              className="connections-group"
              data-testid="connections-outgoing"
            >
              <h3 className="connections-subheading">
                Outgoing links ({resolvedOutgoing.length})
              </h3>
              <ul className="connections-list">
                {resolvedOutgoing.map((item, index) => (
                  <li
                    key={`out-${item.targetNodeId ?? item.rawTarget}-${item.line}-${index}`}
                    className="connections-row"
                  >
                    {item.targetNodeId ? (
                      <button
                        type="button"
                        className="connection-link-btn"
                        onClick={() => {
                          if (item.targetNodeId) {
                            onNavigateToNode(item.targetNodeId);
                          }
                        }}
                      >
                        <span>{item.displayLabel}</span>
                        <span className="mono connection-meta">
                          {item.targetRelativePath} · L{item.line}
                        </span>
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {ambiguous.length > 0 && (
            <div
              className="connections-group"
              data-testid="connections-ambiguous"
            >
              <h3 className="connections-subheading">
                Ambiguous references ({ambiguous.length})
              </h3>
              <ul className="connections-list">
                {ambiguous.map((item, index) => (
                  <li
                    key={`amb-${item.rawTarget}-${item.line}-${index}`}
                    className="connection-issue-card"
                  >
                    <div className="connection-issue-title">
                      <span className="error-code">AMBIGUOUS</span>
                      <span className="mono">
                        [[{item.rawTarget || " "}]] · L{item.line}
                      </span>
                    </div>
                    <p className="muted-copy">
                      Matches multiple notes. Choose target explicitly or
                      qualify path in Markdown:
                    </p>
                    <div className="candidate-list">
                      {(item.candidates ?? []).map((cand) => (
                        <button
                          key={cand.nodeId}
                          type="button"
                          className="shell-button"
                          onClick={() => onNavigateToNode(cand.nodeId)}
                        >
                          {cand.relativePath}
                        </button>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {unresolved.length > 0 && (
            <div
              className="connections-group"
              data-testid="connections-unresolved"
            >
              <h3 className="connections-subheading">
                Unresolved references ({unresolved.length})
              </h3>
              <ul className="connections-list">
                {unresolved.map((item, index) => (
                  <li
                    key={`unres-${item.rawTarget}-${item.line}-${index}`}
                    className="connection-issue-card"
                  >
                    <div className="connection-issue-title">
                      <span className="error-code">UNRESOLVED</span>
                      <span className="mono">
                        [[{item.rawTarget || " "}]] · L{item.line}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
