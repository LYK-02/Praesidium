import { useEffect, useRef, type FormEvent, type RefObject } from "react";
import { useSearchStore } from "../../state/searchStore";
import type { SearchMatchItem, SearchScope } from "./types";

interface SidebarSearchProps {
  workspaceId: string;
  inputRef?: RefObject<HTMLInputElement | null>;
  onSelectMatch: (item: SearchMatchItem) => void | Promise<void>;
}

/** Accessible local workspace search bar rendered in the left navigation sidebar (`F-07`). */
export function SidebarSearch({
  workspaceId,
  inputRef,
  onSelectMatch,
}: SidebarSearchProps) {
  const localInputRef = useRef<HTMLInputElement | null>(null);
  const effectiveInputRef = inputRef ?? localInputRef;

  const query = useSearchStore((s) => s.query);
  const scope = useSearchStore((s) => s.scope);
  const status = useSearchStore((s) => s.status);
  const matches = useSearchStore((s) => s.matches);
  const totalMatches = useSearchStore((s) => s.totalMatches);
  const truncated = useSearchStore((s) => s.truncated);
  const error = useSearchStore((s) => s.error);
  const staleNotice = useSearchStore((s) => s.staleNotice);
  const setQuery = useSearchStore((s) => s.setQuery);
  const setScope = useSearchStore((s) => s.setScope);
  const runSearch = useSearchStore((s) => s.runSearch);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      return;
    }
    const timer = window.setTimeout(() => {
      void runSearch(workspaceId, trimmed, scope);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [workspaceId, query, scope, runSearch]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void runSearch(workspaceId, query, scope);
  };

  const handleScopeChange = (nextScope: SearchScope) => {
    setScope(nextScope);
    if (query.trim()) {
      void runSearch(workspaceId, query, nextScope);
    }
  };

  const trimmedQuery = query.trim();

  return (
    <section
      className="panel-section sidebar-search-section"
      aria-label="Workspace search"
    >
      <div className="row-between">
        <h2 className="section-heading">Search</h2>
        <div
          className="segmented-control search-scope-toggle"
          role="group"
          aria-label="Search scope"
        >
          <button
            type="button"
            className={`segment-button${scope === "all" ? " is-active" : ""}`}
            aria-pressed={scope === "all"}
            onClick={() => handleScopeChange("all")}
          >
            All
          </button>
          <button
            type="button"
            className={`segment-button${scope === "titles" ? " is-active" : ""}`}
            aria-pressed={scope === "titles"}
            onClick={() => handleScopeChange("titles")}
          >
            Titles
          </button>
        </div>
      </div>

      <form className="search-form" role="search" onSubmit={handleSubmit}>
        <input
          id="praesidium-sidebar-search"
          ref={effectiveInputRef}
          type="search"
          className="field-input search-input"
          aria-label="Search workspace"
          placeholder="Search notes"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {query.length > 0 && (
          <button
            type="button"
            className="shell-button search-clear-btn"
            aria-label="Clear search"
            onClick={() => {
              setQuery("");
              effectiveInputRef.current?.focus();
            }}
          >
            Clear
          </button>
        )}
      </form>

      {staleNotice && (
        <p className="inline-notice" role="status">
          {staleNotice}
        </p>
      )}

      {error && (
        <div className="error-box" role="alert">
          <strong className="error-code">{error.code}</strong>
          <span>{error.message}</span>
          <button
            type="button"
            className="shell-button"
            onClick={() => void runSearch(workspaceId, query, scope)}
          >
            Retry
          </button>
        </div>
      )}

      {status === "searching" && trimmedQuery && (
        <p className="muted-copy" role="status">
          Searching…
        </p>
      )}

      {status === "ready" && trimmedQuery && matches.length === 0 && !error && (
        <p className="muted-copy" role="status">
          No matching notes or folders
        </p>
      )}

      {matches.length > 0 && (
        <div className="search-results-wrap">
          <p className="search-summary mono" role="status">
            {totalMatches} {totalMatches === 1 ? "result" : "results"}
            {truncated ? ` (showing top ${matches.length})` : ""}
          </p>
          <ul className="search-results-list" aria-label="Search results">
            {matches.map((item) => (
              <li key={item.nodeId} className="search-result-item">
                <button
                  type="button"
                  className="search-result-btn"
                  onClick={() => void onSelectMatch(item)}
                >
                  <div className="search-result-top">
                    <span className="search-result-title">{item.title}</span>
                    <span className="search-match-tag mono">
                      {item.lineNumber ? `L${item.lineNumber}` : item.matchKind}
                    </span>
                  </div>
                  <span className="search-result-path mono">
                    {item.relativePath}
                  </span>
                  {item.snippet && (
                    <span className="search-result-snippet">
                      {item.snippet}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
