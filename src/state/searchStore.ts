import { create } from "zustand";
import { searchWorkspace } from "../features/search/searchClient";
import type { SearchMatchItem, SearchScope } from "../features/search/types";
import type { AppError, ScanWarning } from "../features/workspace/types";

export type SearchStatus = "idle" | "searching" | "ready" | "error";

interface SearchStoreState {
  workspaceId: string | null;
  query: string;
  scope: SearchScope;
  status: SearchStatus;
  matches: SearchMatchItem[];
  totalMatches: number;
  truncated: boolean;
  warnings: ScanWarning[];
  error: AppError | null;
  staleNotice: string | null;
  requestSeq: number;
  setQuery: (query: string) => void;
  setScope: (scope: SearchScope) => void;
  runSearch: (
    workspaceId: string,
    overrideQuery?: string,
    overrideScope?: SearchScope,
  ) => Promise<void>;
  setStaleNotice: (message: string | null) => void;
  reset: () => void;
}

const INITIAL_SEARCH = {
  workspaceId: null as string | null,
  query: "",
  scope: "all" as SearchScope,
  status: "idle" as SearchStatus,
  matches: [] as SearchMatchItem[],
  totalMatches: 0,
  truncated: false,
  warnings: [] as ScanWarning[],
  error: null as AppError | null,
  staleNotice: null as string | null,
  requestSeq: 0,
};

export const useSearchStore = create<SearchStoreState>((set, get) => ({
  ...INITIAL_SEARCH,

  setQuery: (query) =>
    set((state) => ({
      query,
      staleNotice: null,
      status: query.trim() === "" ? "idle" : state.status,
      matches: query.trim() === "" ? [] : state.matches,
      totalMatches: query.trim() === "" ? 0 : state.totalMatches,
      truncated: query.trim() === "" ? false : state.truncated,
      error: query.trim() === "" ? null : state.error,
    })),

  setScope: (scope) => set({ scope, staleNotice: null }),

  runSearch: async (workspaceId, overrideQuery, overrideScope) => {
    const query = (overrideQuery ?? get().query).trim();
    const scope = overrideScope ?? get().scope;
    const reqId = get().requestSeq + 1;

    if (!query) {
      set({
        workspaceId,
        requestSeq: reqId,
        status: "idle",
        matches: [],
        totalMatches: 0,
        truncated: false,
        warnings: [],
        error: null,
        staleNotice: null,
      });
      return;
    }

    set({
      workspaceId,
      scope,
      requestSeq: reqId,
      status: "searching",
      error: null,
      staleNotice: null,
    });

    try {
      const result = await searchWorkspace(workspaceId, { query, scope });
      if (get().requestSeq !== reqId) {
        return;
      }
      set({
        workspaceId,
        scope: result.scope,
        status: "ready",
        matches: result.matches,
        totalMatches: result.totalMatches,
        truncated: result.truncated,
        warnings: result.warnings,
        error: null,
      });
    } catch (err) {
      if (get().requestSeq !== reqId) {
        return;
      }
      set({
        status: "error",
        error: err as AppError,
      });
    }
  },

  setStaleNotice: (message) => set({ staleNotice: message }),

  reset: () => set({ ...INITIAL_SEARCH }),
}));
