import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { restoreElementFocus } from "../productivity/shortcuts";
import type { GraphNode } from "../workspace/types";

export interface PaletteCommand {
  id: string;
  label: string;
  detail?: string;
  shortcut?: string;
  group: "command";
  onExecute: () => void | Promise<void>;
}

interface PaletteNodeEntry {
  id: string;
  label: string;
  detail: string;
  nodeId: string;
  group: "node";
}

interface PaletteSearchFallbackEntry {
  id: string;
  label: string;
  detail: string;
  query: string;
  group: "search";
}

type PaletteEntry =
  PaletteCommand | PaletteNodeEntry | PaletteSearchFallbackEntry;

interface CommandPaletteModalProps {
  open: boolean;
  commands: PaletteCommand[];
  nodes: GraphNode[];
  hasWorkspace: boolean;
  onClose: () => void;
  onSelectNode: (nodeId: string) => void;
  onSearchNotesQuery: (query: string) => void;
}

/** Keyboard-first Ctrl+K command palette filtering enabled commands and workspace entities (`PR-040`). */
export function CommandPaletteModal({
  open,
  commands,
  nodes,
  hasWorkspace,
  onClose,
  onSelectNode,
  onSearchNotesQuery,
}: CommandPaletteModalProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const id = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, [open]);

  const entries: PaletteEntry[] = useMemo(() => {
    const trimmed = query.trim();
    const needle = trimmed.toLowerCase();

    const matchedCommands = commands.filter((cmd) => {
      if (!needle) {
        return true;
      }
      return (
        cmd.label.toLowerCase().includes(needle) ||
        (cmd.detail?.toLowerCase().includes(needle) ?? false)
      );
    });

    const nodeCandidates: PaletteNodeEntry[] = hasWorkspace
      ? nodes
          .filter((node) => node.type !== "root")
          .filter((node) => {
            if (!needle) {
              return node.type === "note";
            }
            return (
              node.name.toLowerCase().includes(needle) ||
              node.relativePath.toLowerCase().includes(needle)
            );
          })
          .sort((a, b) => {
            if (needle) {
              const aPrefix = a.name.toLowerCase().startsWith(needle) ? 0 : 1;
              const bPrefix = b.name.toLowerCase().startsWith(needle) ? 0 : 1;
              if (aPrefix !== bPrefix) return aPrefix - bPrefix;
            }
            return a.relativePath.localeCompare(b.relativePath);
          })
          .slice(0, 8)
          .map((node) => ({
            id: `jump:${node.id}`,
            label: node.name,
            detail: `${node.type} · ${node.relativePath}`,
            nodeId: node.id,
            group: "node" as const,
          }))
      : [];

    const out: PaletteEntry[] = [...matchedCommands, ...nodeCandidates];
    if (hasWorkspace && trimmed) {
      out.push({
        id: "action:search-full-text",
        label: `Search note contents for "${trimmed}"`,
        detail: "Run full-text workspace search in sidebar",
        query: trimmed,
        group: "search",
      });
    }
    return out;
  }, [commands, nodes, hasWorkspace, query]);

  const boundedActiveIndex =
    entries.length === 0 ? -1 : Math.min(activeIndex, entries.length - 1);

  const closeAndRestoreFocus = () => {
    const previous = previousFocusRef.current;
    onClose();
    restoreElementFocus(previous);
  };

  const executeEntry = (entry: PaletteEntry) => {
    onClose();
    if (entry.group === "command") {
      void entry.onExecute();
    } else if (entry.group === "node") {
      onSelectNode(entry.nodeId);
    } else {
      onSearchNotesQuery(entry.query);
    }
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeAndRestoreFocus();
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (entries.length > 0) {
        setActiveIndex((prev) => (prev + 1) % entries.length);
      }
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (entries.length > 0) {
        setActiveIndex((prev) => (prev - 1 + entries.length) % entries.length);
      }
      return;
    }
    if (event.key === "Enter" && boundedActiveIndex >= 0) {
      event.preventDefault();
      const entry = entries[boundedActiveIndex];
      if (entry) {
        executeEntry(entry);
      }
    }
  };

  if (!open) {
    return null;
  }

  const activeEntry =
    boundedActiveIndex >= 0 ? entries[boundedActiveIndex] : undefined;

  return (
    <div
      className="modal-backdrop palette-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          closeAndRestoreFocus();
        }
      }}
    >
      <div
        className="modal-card palette-card"
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        onKeyDown={handleKeyDown}
      >
        <div className="palette-header">
          <input
            ref={inputRef}
            type="text"
            className="field-input palette-input"
            aria-label="Filter commands and notes"
            aria-activedescendant={
              activeEntry ? `palette-item-${activeEntry.id}` : undefined
            }
            placeholder="Type a command or note name"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
          />
        </div>

        <ul
          className="palette-list"
          role="listbox"
          aria-label="Available commands"
        >
          {entries.length === 0 ? (
            <li className="palette-empty muted-copy">
              No matching commands or notes
            </li>
          ) : (
            entries.map((entry, idx) => {
              const isActive = idx === boundedActiveIndex;
              return (
                <li
                  key={entry.id}
                  id={`palette-item-${entry.id}`}
                  role="option"
                  aria-selected={isActive}
                  className={`palette-item${isActive ? " is-active" : ""}`}
                >
                  <button
                    type="button"
                    className="palette-item-btn"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => executeEntry(entry)}
                  >
                    <span className="palette-item-main">
                      <span className="palette-item-label">{entry.label}</span>
                      {entry.detail && (
                        <span className="palette-item-detail mono">
                          {entry.detail}
                        </span>
                      )}
                    </span>
                    {entry.group === "command" && entry.shortcut && (
                      <kbd className="keycap">{entry.shortcut}</kbd>
                    )}
                    {entry.group === "node" && (
                      <span className="search-match-tag mono">Open</span>
                    )}
                  </button>
                </li>
              );
            })
          )}
        </ul>

        <div className="palette-footer muted-copy">
          <span>
            <kbd className="keycap">↑</kbd> <kbd className="keycap">↓</kbd>{" "}
            navigate
          </span>
          <span>
            <kbd className="keycap">Enter</kbd> run
          </span>
          <span>
            <kbd className="keycap">Esc</kbd> close
          </span>
        </div>
      </div>
    </div>
  );
}
