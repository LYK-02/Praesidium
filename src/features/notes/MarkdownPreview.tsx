import { useMemo, useState, type MouseEvent } from "react";
import { renderSafeMarkdownHtml } from "./markdownPreview";

interface MarkdownPreviewProps {
  content: string;
}

/** Offline-safe Markdown preview preventing top-level WebView navigation or script execution. */
export function MarkdownPreview({ content }: MarkdownPreviewProps) {
  const [linkNotice, setLinkNotice] = useState<string | null>(null);

  const sanitizedHtml = useMemo(
    () => renderSafeMarkdownHtml(content),
    [content],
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
      setLinkNotice("Unsafe link target was stripped in preview.");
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
    setLinkNotice(
      `Link navigation blocked in offline preview: ${href} (wikilink routing arrives in Phase 4).`,
    );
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
      {linkNotice && (
        <div className="preview-link-notice" role="status">
          <span>{linkNotice}</span>
          <button
            type="button"
            className="shell-button"
            onClick={() => setLinkNotice(null)}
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
