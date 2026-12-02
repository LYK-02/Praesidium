import { invoke } from "@tauri-apps/api/core";
import { normalizeAppError } from "../workspace/errors";
import { assertDesktopRuntime } from "../workspace/workspaceClient";
import type {
  RevalidatePathResult,
  SearchWorkspaceInput,
  SearchWorkspaceResult,
} from "./types";

/** Search workspace titles, paths, and optionally UTF-8 Markdown content locally in Rust. */
export async function searchWorkspace(
  workspaceId: string,
  input: SearchWorkspaceInput,
): Promise<SearchWorkspaceResult> {
  const runtimeErr = assertDesktopRuntime();
  if (runtimeErr) {
    throw runtimeErr;
  }
  try {
    return await invoke<SearchWorkspaceResult>("search_workspace", {
      workspaceId,
      input,
    });
  } catch (err) {
    throw normalizeAppError(err, "WORKSPACE_SEARCH_FAILED");
  }
}

/** Revalidate a cached search result path on disk before navigating (`E-24`). */
export async function revalidateSearchTarget(
  workspaceId: string,
  relativePath: string,
): Promise<RevalidatePathResult> {
  const runtimeErr = assertDesktopRuntime();
  if (runtimeErr) {
    throw runtimeErr;
  }
  try {
    return await invoke<RevalidatePathResult>("revalidate_search_target", {
      workspaceId,
      relativePath,
    });
  } catch (err) {
    throw normalizeAppError(err, "WORKSPACE_SEARCH_FAILED");
  }
}
