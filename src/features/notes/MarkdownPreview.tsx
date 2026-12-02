import { useMemo, useState, type MouseEvent } from "react";
import {
  parseWikilinkInner,
  resolvePreviewWikilink,
} from "../wikilinks/wikilinkResolver";
import type { GraphNode } from "../workspace/types";
import { renderSafeMarkdownHtml } from "./markdownPreview";

interface MarkdownPreviewProps {
  content: string;
  nodes?: GraphNode[];
  onNavigateToNode?: (nodeId: string) => void;
  onCreateMissingNote?: (title: string) => void;
}

type PreviewBanner =
  | { kind: "info"; message: string }
  | { kind: "unresolved"; target: string }
  | { kind: "ambiguous"; target: string; candidates: GraphNode[] };

/** Offline-safe Markdown preview with deterministic wikilink routing and zero WebView escapes. */
export function MarkdownPreview({
  content,
  nodes = [],
  onNavigateToNode,
  onCreateMissingNote,
}: MarkdownPreviewProps) {
  const [banner, setBanner] = useState<PreviewBanner | null>(null);

  const sanitizedHtml = useMemo(
    () => renderSafeMarkdownHtml(content, nodes),
    [content, nodes],
  );

  const handlePreviewClick = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }
    const anchor = target.closest("a");
    if (!anchor) {
      return;
    }
    event.preventDefault();
    const href = anchor.getAttribute("href");
    if (!href) {
      setBanner({
        kind: "info",
        message: "Unsafe link target was stripped in preview.",
      });
      return;
    }

    if (href.startsWith("#wikilink:")) {
      const encoded = href.slice("#wikilink:".length);
      let rawInner: string;
      try {
        rawInner = decodeURIComponent(encoded);
      } catch {
        return;
      }
      const parsed = parseWikilinkInner(rawInner);
      const resolution = resolvePreviewWikilink(parsed.targetNote, nodes);
      if (resolution.status === "resolved" && resolution.resolvedNode) {
        setBanner(null);
        onNavigateToNode?.(resolution.resolvedNode.id);
        return;
      }
      if (resolution.status === "ambiguous") {
        setBanner({
          kind: "ambiguous",
          target: parsed.rawTarget,
          candidates: resolution.candidates,
        });
        return;
      }
      setBanner({
        kind: "unresolved",
        target: parsed.targetNote || parsed.rawTarget,
      });
      return;
    }

    if (href.startsWith("#")) {
      const targetId = href.slice(1);
      if (targetId) {
        const container = event.currentTarget;
        const match = Array.from(container.querySelectorAll("[id]")).find(
          (el) => el.id === targetId,
        );
        match?.scrollIntoView({ behavior: "auto", block: "start" });
      }
      return;
    }

    setBanner({
      kind: "info",
      message: `Link navigation blocked in offline preview: ${href}`,
    });
  };

  if (!content.trim()) {
    return (
      <div
        className="markdown-preview markdown-preview-empty"
        data-testid="markdown-preview"
      >
        <p className="muted-copy">
          Empty note — switch to Edit to begin writing.
        </p>
      </div>
    );
  }

  return (
    <div className="markdown-preview-wrap">
      {banner && (
        <div
          className="preview-link-notice"
          role="status"
          data-testid="preview-link-banner"
        >
          {banner.kind === "info" && <span>{banner.message}</span>}
          {banner.kind === "unresolved" && (
            <div className="row-actions">
              <span>
                Unresolved wikilink:{" "}
                <strong className="mono">[[{banner.target || " "}]]</strong>
              </span>
              {onCreateMissingNote && banner.target.trim().length > 0 && (
                <button
                  type="button"
                  className="shell-button"
                  onClick={() => {
                    onCreateMissingNote(banner.target);
                    setBanner(null);
                  }}
                >
                  Create note
                </button>
              )}
            </div>
          )}
          {banner.kind === "ambiguous" && (
            <div className="preview-ambiguous-picker">
              <span>
                Ambiguous wikilink{" "}
                <strong className="mono">[[{banner.target}]]</strong> — select
                target:
              </span>
              <div className="candidate-list">
                {banner.candidates.map((cand) => (
                  <button
                    key={cand.id}
                    type="button"
                    className="shell-button"
                    onClick={() => {
                      setBanner(null);
                      onNavigateToNode?.(cand.id);
                    }}
                  >
                    {cand.relativePath}
                  </button>
                ))}
              </div>
            </div>
          )}
          <button
            type="button"
            className="shell-button"
            onClick={() => setBanner(null)}
          >
            Dismiss
          </button>
        </div>
      )}
      <div
        className="markdown-preview"
        data-testid="markdown-preview"
        onClick={handlePreviewClick}
        dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
      />
    </div>
  );
}
