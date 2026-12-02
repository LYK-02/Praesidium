import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { isTauriRuntime, normalizeAppError } from "../workspace/errors";
import type { WatcherStatusEvent, WorkspaceChangedEvent } from "./types";

export interface WatcherSubscriptions {
  onWorkspaceChanged: (event: WorkspaceChangedEvent) => void;
  onWatcherStatusChanged: (status: WatcherStatusEvent) => void;
}

/** Query current backend filesystem watcher health cleanly. */
export async function getWatcherStatus(): Promise<WatcherStatusEvent | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  try {
    return await invoke<WatcherStatusEvent>("get_watcher_status");
  } catch (err) {
    throw normalizeAppError(err, "WATCHER_UNAVAILABLE");
  }
}

/** Reattach or restart live filesystem watching on `workspaceId`. */
export async function restartWatcher(
  workspaceId: string,
): Promise<WatcherStatusEvent | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  try {
    return await invoke<WatcherStatusEvent>("restart_watcher", { workspaceId });
  } catch (err) {
    throw normalizeAppError(err, "WATCHER_UNAVAILABLE");
  }
}

/** Subscribe to debounced `workspace_changed` and deduplicated `watcher_status_changed` Tauri events. */
export async function subscribeToWorkspaceWatcher(
  handlers: WatcherSubscriptions,
): Promise<() => void> {
  if (!isTauriRuntime()) {
    return () => {};
  }

  let disposed = false;
  const unlisteners: UnlistenFn[] = [];

  try {
    const [unlistenChanged, unlistenStatus] = await Promise.all([
      listen<WorkspaceChangedEvent>("workspace_changed", (evt) => {
        handlers.onWorkspaceChanged(evt.payload);
      }),
      listen<WatcherStatusEvent>("watcher_status_changed", (evt) => {
        handlers.onWatcherStatusChanged(evt.payload);
      }),
    ]);

    if (disposed) {
      unlistenChanged();
      unlistenStatus();
      return () => {};
    }

    unlisteners.push(unlistenChanged, unlistenStatus);
  } catch {
    return () => {};
  }

  return () => {
    disposed = true;
    for (const unlisten of unlisteners) {
      unlisten();
    }
  };
}
