import type { GraphNode, LinkResolutionStatus } from "../workspace/types";

export interface ParsedPreviewWikilink {
  rawTarget: string;
  targetNote: string;
  heading?: string;
  displayLabel: string;
}

export interface PreviewWikilinkResolution {
  status: LinkResolutionStatus;
  resolvedNode?: GraphNode;
  candidates: GraphNode[];
}

function stripMdExtension(raw: string): string {
  if (raw.toLowerCase().endsWith(".md")) {
    return raw.slice(0, -3);
  }
  return raw;
}

export function normalizeWikilinkQuery(raw: string): string {
  const unified = raw.trim().replaceAll("\\", "/");
  const stripped = unified.replace(/^(\.\/)+/, "").replace(/^\/+/, "");
  return stripMdExtension(stripped).trim();
}

export function parseWikilinkInner(inner: string): ParsedPreviewWikilink {
  const pipeIdx = inner.indexOf("|");
  const targetPart = (pipeIdx === -1 ? inner : inner.slice(0, pipeIdx)).trim();
  const aliasPart = pipeIdx === -1 ? "" : inner.slice(pipeIdx + 1).trim();

  const hashIdx = targetPart.indexOf("#");
  const notePart = (
    hashIdx === -1 ? targetPart : targetPart.slice(0, hashIdx)
  ).trim();
  const headingPart =
    hashIdx === -1 ? "" : targetPart.slice(hashIdx + 1).trim();

  return {
    rawTarget: targetPart,
    targetNote: notePart,
    heading: headingPart || undefined,
    displayLabel: aliasPart || targetPart || "[[ ]]",
  };
}

/** Deterministically resolve a wikilink against scanned note nodes without arbitrary duplicate picks (`D-018`). */
export function resolvePreviewWikilink(
  targetNote: string,
  nodes: GraphNode[],
): PreviewWikilinkResolution {
  const query = normalizeWikilinkQuery(targetNote);
  if (!query) {
    return { status: "unresolved", candidates: [] };
  }

  const noteNodes = nodes.filter((n) => n.type === "note");

  let matches: GraphNode[];
  if (query.includes("/")) {
    const exact = noteNodes.filter(
      (n) => normalizeWikilinkQuery(n.relativePath) === query,
    );
    if (exact.length > 0) {
      matches = exact;
    } else {
      const suffix = `/${query}`;
      matches = noteNodes.filter((n) =>
        normalizeWikilinkQuery(n.relativePath).endsWith(suffix),
      );
    }
  } else {
    matches = noteNodes.filter((n) => n.name === query);
  }

  if (matches.length === 1) {
    return {
      status: "resolved",
      resolvedNode: matches[0],
      candidates: [],
    };
  }

  if (matches.length > 1) {
    const sorted = [...matches].sort((a, b) =>
      a.relativePath.localeCompare(b.relativePath),
    );
    return {
      status: "ambiguous",
      candidates: sorted,
    };
  }

  return { status: "unresolved", candidates: [] };
}
