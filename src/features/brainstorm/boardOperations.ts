import {
  BRAINSTORM_COLUMNS,
  MAX_BRAINSTORM_CARDS,
  MAX_CARD_TAGS,
  MAX_CARD_TEXT_CHARS,
  MAX_TAG_CHARS,
  type BrainstormCard,
  type BrainstormColumn,
} from "./types";

let fallbackCardSeq = 0;

export function generateBrainstormCardId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `card-${crypto.randomUUID()}`;
  }
  fallbackCardSeq += 1;
  return `card-${Date.now().toString(36)}-${fallbackCardSeq}`;
}

export function parseTagsInput(raw: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const part of raw.split(",")) {
    const trimmed = part.trim().replace(/^#+/, "").trim();
    if (!trimmed) {
      continue;
    }
    const clamped = trimmed.slice(0, MAX_TAG_CHARS);
    const key = clamped.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(clamped);
    if (result.length >= MAX_CARD_TAGS) {
      break;
    }
  }
  return result;
}

export function validateCardInput(
  rawText: string,
  tags: string[],
): string | null {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return "Idea text cannot be empty.";
  }
  if (Array.from(trimmed).length > MAX_CARD_TEXT_CHARS) {
    return `Idea text cannot exceed ${MAX_CARD_TEXT_CHARS} characters.`;
  }
  if (tags.length > MAX_CARD_TAGS) {
    return `Cards can have at most ${MAX_CARD_TAGS} tags.`;
  }
  for (const tag of tags) {
    if (Array.from(tag).length > MAX_TAG_CHARS) {
      return `Tag "${tag}" exceeds ${MAX_TAG_CHARS} characters.`;
    }
  }
  return null;
}

export function getCardsForColumn(
  cards: readonly BrainstormCard[],
  column: BrainstormColumn,
): BrainstormCard[] {
  return cards
    .filter((card) => card.column === column)
    .sort((a, b) => a.order - b.order);
}

/** Re-index per-column `order` cleanly (`0..N-1`) and return cards grouped by column rank. */
export function normalizeBoardCards(
  cards: readonly BrainstormCard[],
): BrainstormCard[] {
  const byCol = new Map<BrainstormColumn, BrainstormCard[]>();
  for (const col of BRAINSTORM_COLUMNS) {
    byCol.set(col, []);
  }
  for (const card of cards) {
    byCol.get(card.column)?.push(card);
  }

  const out: BrainstormCard[] = [];
  for (const col of BRAINSTORM_COLUMNS) {
    const list = byCol.get(col) ?? [];
    list.sort((a, b) => a.order - b.order);
    list.forEach((card, index) => {
      out.push({
        ...card,
        order: index,
      });
    });
  }
  return out;
}

export function addCardToBoard(
  cards: readonly BrainstormCard[],
  rawText: string,
  tags: string[],
  column: BrainstormColumn = "raw",
  nowIso = new Date().toISOString(),
): BrainstormCard[] {
  if (cards.length >= MAX_BRAINSTORM_CARDS) {
    throw new Error(
      `Board cannot exceed ${MAX_BRAINSTORM_CARDS} cards per subject.`,
    );
  }
  const text = rawText.trim();
  const validationErr = validateCardInput(text, tags);
  if (validationErr) {
    throw new Error(validationErr);
  }

  const columnCount = cards.filter((c) => c.column === column).length;
  const created: BrainstormCard = {
    id: generateBrainstormCardId(),
    text,
    column,
    tags: [...tags],
    order: columnCount,
    createdAt: nowIso,
    updatedAt: nowIso,
    promotedNotePath: null,
  };

  return normalizeBoardCards([...cards, created]);
}

export function updateCardInBoard(
  cards: readonly BrainstormCard[],
  cardId: string,
  rawText: string,
  tags: string[],
  nowIso = new Date().toISOString(),
): BrainstormCard[] {
  const text = rawText.trim();
  const validationErr = validateCardInput(text, tags);
  if (validationErr) {
    throw new Error(validationErr);
  }

  return normalizeBoardCards(
    cards.map((card) =>
      card.id === cardId
        ? {
            ...card,
            text,
            tags: [...tags],
            updatedAt: nowIso,
          }
        : card,
    ),
  );
}

export function deleteCardFromBoard(
  cards: readonly BrainstormCard[],
  cardId: string,
): BrainstormCard[] {
  return normalizeBoardCards(cards.filter((card) => card.id !== cardId));
}

export function moveCardInBoard(
  cards: readonly BrainstormCard[],
  cardId: string,
  targetColumn: BrainstormColumn,
  targetIndex?: number,
  nowIso = new Date().toISOString(),
): BrainstormCard[] {
  const moving = cards.find((card) => card.id === cardId);
  if (!moving) {
    return [...cards];
  }

  const byCol = new Map<BrainstormColumn, BrainstormCard[]>();
  for (const col of BRAINSTORM_COLUMNS) {
    byCol.set(col, getCardsForColumn(cards, col));
  }

  const sourceList = byCol.get(moving.column) ?? [];
  const sourceIndex = sourceList.findIndex((c) => c.id === cardId);
  if (sourceIndex === -1) {
    return [...cards];
  }

  sourceList.splice(sourceIndex, 1);

  const destList = byCol.get(targetColumn) ?? [];
  const boundedIndex =
    targetIndex === undefined
      ? destList.length
      : Math.max(0, Math.min(targetIndex, destList.length));

  if (moving.column === targetColumn && sourceIndex === boundedIndex) {
    return [...cards];
  }

  const movedCard: BrainstormCard = {
    ...moving,
    column: targetColumn,
    updatedAt: nowIso,
  };
  destList.splice(boundedIndex, 0, movedCard);

  const out: BrainstormCard[] = [];
  for (const col of BRAINSTORM_COLUMNS) {
    const list = byCol.get(col) ?? [];
    list.forEach((card, index) => {
      out.push({
        ...card,
        order: index,
      });
    });
  }
  return out;
}

export type MoveDirection = "left" | "right" | "up" | "down";

export function moveCardByStep(
  cards: readonly BrainstormCard[],
  cardId: string,
  direction: MoveDirection,
  nowIso = new Date().toISOString(),
): BrainstormCard[] {
  const card = cards.find((c) => c.id === cardId);
  if (!card) {
    return [...cards];
  }

  const colIndex = BRAINSTORM_COLUMNS.indexOf(card.column);
  const colCards = getCardsForColumn(cards, card.column);
  const pos = colCards.findIndex((c) => c.id === cardId);
  if (pos === -1) {
    return [...cards];
  }

  switch (direction) {
    case "left": {
      const prevCol = BRAINSTORM_COLUMNS[colIndex - 1];
      if (!prevCol) {
        return [...cards];
      }
      return moveCardInBoard(cards, cardId, prevCol, undefined, nowIso);
    }
    case "right": {
      const nextCol = BRAINSTORM_COLUMNS[colIndex + 1];
      if (!nextCol) {
        return [...cards];
      }
      return moveCardInBoard(cards, cardId, nextCol, undefined, nowIso);
    }
    case "up": {
      if (pos <= 0) {
        return [...cards];
      }
      return moveCardInBoard(cards, cardId, card.column, pos - 1, nowIso);
    }
    case "down": {
      if (pos >= colCards.length - 1) {
        return [...cards];
      }
      return moveCardInBoard(cards, cardId, card.column, pos + 1, nowIso);
    }
  }
}

export function boardsCardsEqual(
  a: readonly BrainstormCard[],
  b: readonly BrainstormCard[],
): boolean {
  if (a.length !== b.length) {
    return false;
  }
  for (let i = 0; i < a.length; i += 1) {
    const left = a[i];
    const right = b[i];
    if (!left || !right) {
      return false;
    }
    if (
      left.id !== right.id ||
      left.text !== right.text ||
      left.column !== right.column ||
      left.order !== right.order ||
      left.createdAt !== right.createdAt ||
      left.updatedAt !== right.updatedAt ||
      left.promotedNotePath !== right.promotedNotePath ||
      left.tags.length !== right.tags.length ||
      left.tags.some((t, idx) => t !== right.tags[idx])
    ) {
      return false;
    }
  }
  return true;
}

/** Derive a safe, concise Markdown note title suggestion from a brainstorm card's text. */
export function suggestNoteTitleFromCard(rawText: string): string {
  const firstLine =
    rawText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line.length > 0) ?? "";

  const withoutHeading = firstLine.replace(/^#+\s*/, "").trim();
  const sanitized = withoutHeading
    .replace(/[/\\:*?"<>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "")
    .replace(/~+$/, "")
    .trim();

  if (!sanitized || sanitized === "." || sanitized === "..") {
    return "Promoted Idea";
  }
  if (sanitized.length <= 64) {
    return sanitized;
  }
  const clipped = sanitized.slice(0, 64);
  const lastSpace = clipped.lastIndexOf(" ");
  const boundary = lastSpace >= 24 ? clipped.slice(0, lastSpace) : clipped;
  return boundary.trim() || "Promoted Idea";
}

/** Compose initial Markdown content preserving the card's text and tags cleanly. */
export function buildPromotedNoteContent(
  title: string,
  card: Pick<BrainstormCard, "text" | "tags">,
): string {
  const cleanTitle = title.trim().replace(/\.md$/i, "") || "Promoted Idea";
  const body = card.text.trim();
  const tagsLine =
    card.tags.length > 0 ? `\n\nTags: ${card.tags.join(", ")}\n` : "\n";
  return `# ${cleanTitle}\n\n${body}${tagsLine}`;
}
