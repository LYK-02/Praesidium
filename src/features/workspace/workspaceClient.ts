import { invoke } from "@tauri-apps/api/core";
import { isTauriRuntime, normalizeAppError } from "./errors";
import type {
  AppError,
  WorkspaceDescriptor,
  WorkspaceScanResult,
} from "./types";

export function assertDesktopRuntime(): AppError | null {
  if (!isTauriRuntime()) {
    return {
      code: "DESKTOP_RUNTIME_REQUIRED",
      message:
        "Native folder selection requires the Tauri desktop runtime. Run via Praesidium desktop or `npx tauri dev`.",
      recoverable: true,
      action: "choose_workspace",
    };
  }
  return null;
}

/** Open the native OS directory picker through Rust. Returns `null` if cancelled. */
export async function selectWorkspace(): Promise<WorkspaceDescriptor | null> {
  const runtimeErr = assertDesktopRuntime();
  if (runtimeErr) {
    throw runtimeErr;
  }
  try {
    return await invoke<WorkspaceDescriptor | null>("select_workspace");
  } catch (err) {
    throw normalizeAppError(err, "WORKSPACE_PICKER_FAILED");
  }
}

/** Scan a validated workspace directory into graph nodes, edges, and non-fatal warnings. */
export async function scanWorkspace(
  workspaceId: string,
): Promise<WorkspaceScanResult> {
  const runtimeErr = assertDesktopRuntime();
  if (runtimeErr) {
    throw runtimeErr;
  }
  try {
    return await invoke<WorkspaceScanResult>("scan_workspace", { workspaceId });
  } catch (err) {
    throw normalizeAppError(err, "WORKSPACE_SCAN_FAILED");
  }
}

/** Rescan the currently active workspace directory. */
export async function refreshWorkspace(
  workspaceId: string,
): Promise<WorkspaceScanResult> {
  const runtimeErr = assertDesktopRuntime();
  if (runtimeErr) {
    throw runtimeErr;
  }
  try {
    return await invoke<WorkspaceScanResult>("refresh_workspace", {
      workspaceId,
    });
  } catch (err) {
    throw normalizeAppError(err, "WORKSPACE_SCAN_FAILED");
  }
}
