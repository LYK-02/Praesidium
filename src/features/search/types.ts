import type { NodeType, ScanWarning } from "../workspace/types";

export type SearchScope = "all" | "titles";

export type SearchMatchKind = "title" | "path" | "content";

export interface SearchWorkspaceInput {
  query: string;
  scope: SearchScope;
  limit?: number;
}

export interface SearchMatchItem {
  nodeId: string;
  nodeType: NodeType;
  title: string;
  relativePath: string;
  subjectName?: string;
  matchKind: SearchMatchKind;
  snippet?: string;
  lineNumber?: number;
}

export interface SearchWorkspaceResult {
  query: string;
  scope: SearchScope;
  matches: SearchMatchItem[];
  totalMatches: number;
  truncated: boolean;
  warnings: ScanWarning[];
}

export interface RevalidatePathResult {
  exists: boolean;
  isMarkdown: boolean;
  isDir: boolean;
  nodeId?: string;
}
