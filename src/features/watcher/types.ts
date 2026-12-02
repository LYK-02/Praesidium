import type { WorkspaceScanResult } from "../workspace/types";

export type WatchChangeKind = "created" | "modified" | "renamed" | "deleted";

export interface WorkspaceChangeItem {
  kind: WatchChangeKind;
  relativePath: string;
  previousRelativePath?: string;
  isMarkdown: boolean;
  isBrainstorm?: boolean;
  isDir: boolean;
}

export interface WorkspaceChangedEvent {
  workspaceId: string;
  changes: WorkspaceChangeItem[];
  overflowRescan: boolean;
  workspaceMissing: boolean;
  scan?: WorkspaceScanResult;
  timestamp: number;
}

export type WatcherHealth = "stopped" | "active" | "degraded" | "unavailable";

export interface WatcherStatusEvent {
  workspaceId?: string;
  health: WatcherHealth;
  code?: string;
  message?: string;
  updatedAt: number;
}
