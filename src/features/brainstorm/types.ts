import type { CreateNoteResult } from "../notes/types";

export type BrainstormColumn = "raw" | "exploring" | "decided" | "done";

export const BRAINSTORM_COLUMNS: readonly BrainstormColumn[] = [
  "raw",
  "exploring",
  "decided",
  "done",
] as const;

export const BRAINSTORM_COLUMN_LABELS: Record<BrainstormColumn, string> = {
  raw: "Raw",
  exploring: "Exploring",
  decided: "Decided",
  done: "Done",
};

export const BRAINSTORM_SCHEMA_VERSION = 1;
export const MAX_BRAINSTORM_CARDS = 500;
export const MAX_CARD_TEXT_CHARS = 4000;
export const MAX_CARD_TAGS = 20;
export const MAX_TAG_CHARS = 48;

export interface BrainstormCard {
  id: string;
  text: string;
  column: BrainstormColumn;
  tags: string[];
  order: number;
  createdAt: string;
  updatedAt: string;
  promotedNotePath: string | null;
}

export interface BrainstormBoard {
  schemaVersion: number;
  cards: BrainstormCard[];
}

export interface BrainstormDocument {
  subjectRelativePath: string;
  boardRelativePath: string;
  existsOnDisk: boolean;
  board: BrainstormBoard;
  revision?: string;
  modifiedAt?: number;
}

export interface SaveBrainstormResult {
  subjectRelativePath: string;
  boardRelativePath: string;
  board: BrainstormBoard;
  revision: string;
  modifiedAt?: number;
}

export type BrainstormRecoveryMode =
  "backup_and_reset" | "backup_and_repair_duplicates";

export interface RecoverBrainstormResult {
  backupRelativePath: string;
  document: BrainstormDocument;
}

export interface PromoteCardInput {
  subjectRelativePath: string;
  cardId: string;
  destinationFolderRelativePath: string;
  title: string;
  content: string;
  expectedBoardRevision: string | null;
}

export interface PromoteCardResult {
  alreadyPromoted: boolean;
  noteRelativePath: string;
  noteNodeId: string;
  createdNote?: CreateNoteResult;
  document: BrainstormDocument;
}
