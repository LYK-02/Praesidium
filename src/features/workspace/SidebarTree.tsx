import { useMemo } from "react";
import {
  ChevronRightIcon,
  NodeNoteIcon,
  NodeRootIcon,
  NodeSemesterIcon,
  NodeSubjectIcon,
} from "../../components/BrandMark";
import type { GraphNode, NodeType } from "./types";

interface SidebarTreeProps {
  nodes: GraphNode[];
  selectedNodeId: string | null;
  expandedIds: Record<string, boolean>;
  onSelectNode: (nodeId: string) => void;
  onToggleExpand: (nodeId: string) => void;
}

function NodeIcon({ type }: { type: NodeType }) {
  switch (type) {
    case "root":
      return <NodeRootIcon size={15} />;
    case "semester":
      return <NodeSemesterIcon size={15} />;
    case "subject":
      return <NodeSubjectIcon size={15} />;
    case "note":
      return <NodeNoteIcon size={15} />;
  }
}

function parentFolderHint(relativePath: string): string {
  const parts = relativePath.split("/");
  if (parts.length <= 1) {
    return "root";
  }
  return parts.slice(0, -1).join("/");
}

/** Accessible folder/note hierarchy tree synchronized with the graph selection. */
export function SidebarTree({
  nodes,
  selectedNodeId,
  expandedIds,
  onSelectNode,
  onToggleExpand,
}: SidebarTreeProps) {
  const childrenByParent = useMemo(() => {
    const map = new Map<string, GraphNode[]>();
    for (const node of nodes) {
      const parentKey = node.parentId ?? "__none__";
      const list = map.get(parentKey) ?? [];
      list.push(node);
      map.set(parentKey, list);
    }
    return map;
  }, [nodes]);

  const rootNodes = childrenByParent.get("__none__") ?? [];

  const renderBranch = (node: GraphNode, depth: number) => {
    const children = childrenByParent.get(node.id) ?? [];
    const hasChildren = children.length > 0;
    const isExpanded = expandedIds[node.id] ?? depth < 2;
    const isSelected = selectedNodeId === node.id;

    return (
      <li key={node.id} className="tree-branch" role="none">
        <div
          className={`tree-row${isSelected ? " is-selected" : ""}`}
          style={{ paddingLeft: `${8 + depth * 12}px` }}
        >
          {hasChildren ? (
            <button
              type="button"
              className="tree-disclosure"
              aria-label={`${isExpanded ? "Collapse" : "Expand"} ${node.name}`}
              aria-expanded={isExpanded}
              onClick={() => onToggleExpand(node.id)}
            >
              <ChevronRightIcon
                size={12}
                className={`tree-disclosure-chevron${isExpanded ? " is-expanded" : ""}`}
              />
            </button>
          ) : (
            <span className="tree-disclosure-spacer" aria-hidden="true" />
          )}

          <button
            type="button"
            className="tree-item-button"
            aria-current={isSelected ? "true" : undefined}
            onClick={() => onSelectNode(node.id)}
          >
            <span className="tree-icon">
              <NodeIcon type={node.type} />
            </span>
            <span className="tree-label-group">
              <span className="tree-label">{node.name}</span>
              {node.duplicateTitle && (
                <span className="tree-disambiguate">
                  {parentFolderHint(node.relativePath)}
                </span>
              )}
            </span>
          </button>
        </div>

        {hasChildren && isExpanded && (
          <ul className="tree-list" role="group">
            {children.map((child) => renderBranch(child, depth + 1))}
          </ul>
        )}
      </li>
    );
  };

  return (
    <nav aria-label="Workspace tree">
      <ul className="tree-list" role="tree">
        {rootNodes.map((rootNode) => renderBranch(rootNode, 0))}
      </ul>
    </nav>
  );
}
