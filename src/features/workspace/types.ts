/** Structured IPC error envelope aligned with `src-tauri/src/error.rs`. */
export interface AppError {
  code: string;
  message: string;
  path?: string;
  recoverable: boolean;
  action?: "retry" | "reload" | "choose_workspace" | "resolve_conflict";
}

/** Read-only shell status returned by Tauri `get_shell_info`. */
export interface ShellInfo {
  appName: string;
  version: string;
  platform: string;
  arch: string;
  offlineMode: boolean;
  workspaceLoaded: boolean;
}

export type NodeType = "root" | "semester" | "subject" | "note";

export type EdgeType = "hierarchy" | "wikilink";

export interface WorkspaceDescriptor {
  id: string;
  name: string;
  rootPath: string;
}

export interface GraphNode {
  id: string;
  relativePath: string;
  name: string;
  type: NodeType;
  parentId?: string;
  modifiedAt?: number;
  duplicateTitle: boolean;
}

export interface GraphEdge {
  id: string;
  sourceId: string;
  targetId: string;
  type: EdgeType;
}

export interface ScanWarning {
  code: string;
  message: string;
  relativePath?: string;
}

export type LinkResolutionStatus = "resolved" | "unresolved" | "ambiguous";

export interface LinkCandidate {
  nodeId: string;
  relativePath: string;
  title: string;
}

export interface NoteLinkItem {
  sourceNodeId: string;
  sourceRelativePath: string;
  sourceTitle: string;
  rawTarget: string;
  displayLabel: string;
  heading?: string;
  line: number;
  status: LinkResolutionStatus;
  targetNodeId?: string;
  targetRelativePath?: string;
  targetTitle?: string;
  candidates?: LinkCandidate[];
}

export interface WorkspaceScanResult {
  workspace: WorkspaceDescriptor;
  nodes: GraphNode[];
  edges: GraphEdge[];
  wikilinks?: NoteLinkItem[];
  warnings: ScanWarning[];
  totalFolders: number;
  totalNotes: number;
  scannedAt: number;
}
