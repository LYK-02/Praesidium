import DOMPurify from "dompurify";
import { Marked } from "marked";

const markdownParser = new Marked({
  gfm: true,
  breaks: true,
});

let hookRegistered = false;

function stripControlAndSpace(raw: string): string {
  let out = "";
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if (code > 0x20 && code !== 0x7f) {
      out += raw[i];
    }
  }
  return out;
}

function extractUrlScheme(rawUrl: string): string | null {
  const compact = stripControlAndSpace(rawUrl).toLowerCase();
  if (compact.startsWith("//")) {
    return "protocol-relative";
  }
  const colonIdx = compact.indexOf(":");
  if (colonIdx === -1) {
    return null;
  }
  const slashIdx = compact.indexOf("/");
  const queryIdx = compact.indexOf("?");
  const hashIdx = compact.indexOf("#");
  const delimiterCandidates = [slashIdx, queryIdx, hashIdx].filter(
    (idx) => idx !== -1,
  );
  const firstDelimiter =
    delimiterCandidates.length > 0 ? Math.min(...delimiterCandidates) : -1;

  if (firstDelimiter !== -1 && colonIdx > firstDelimiter) {
    return null;
  }

  return compact.slice(0, colonIdx);
}

export function isSafeLinkHref(rawHref: string): boolean {
  const trimmed = rawHref.trim();
  if (!trimmed) {
    return false;
  }
  if (trimmed.startsWith("#")) {
    return true;
  }
  const scheme = extractUrlScheme(trimmed);
  if (scheme === null) {
    return true;
  }
  return scheme === "http" || scheme === "https" || scheme === "mailto";
}

function ensureSanitizerHooks(): void {
  if (hookRegistered || typeof window === "undefined") {
    return;
  }
  DOMPurify.addHook("afterSanitizeAttributes", (node) => {
    const tag = node.tagName;
    if (tag === "A") {
      const href = node.getAttribute("href");
      if (!href || !isSafeLinkHref(href)) {
        node.removeAttribute("href");
        node.setAttribute("aria-disabled", "true");
        node.setAttribute("title", "Blocked unsafe link scheme");
      } else {
        const scheme = extractUrlScheme(href);
        if (scheme === "http" || scheme === "https" || scheme === "mailto") {
          node.setAttribute("rel", "noopener noreferrer");
        }
      }
      node.removeAttribute("target");
    } else if (tag === "IMG") {
      // Prevent untrusted Markdown images from making network requests or probing local filesystem paths.
      node.removeAttribute("src");
      node.removeAttribute("srcset");
    }
  });
  hookRegistered = true;
}

/** Render untrusted Markdown into strictly sanitized offline-safe HTML. */
export function renderSafeMarkdownHtml(markdownSource: string): string {
  ensureSanitizerHooks();
  const rawHtml = markdownParser.parse(markdownSource, { async: false });
  return DOMPurify.sanitize(rawHtml, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: [
      "script",
      "style",
      "iframe",
      "object",
      "embed",
      "form",
      "input",
      "button",
      "textarea",
      "select",
      "option",
      "meta",
      "link",
      "base",
      "svg",
      "math",
      "audio",
      "video",
      "source",
      "track",
      "picture",
    ],
    FORBID_ATTR: ["style", "srcdoc", "formaction", "action", "xlink:href"],
    ALLOW_DATA_ATTR: false,
  });
}
