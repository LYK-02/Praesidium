import { invoke } from "@tauri-apps/api/core";
import { isTauriRuntime, normalizeAppError } from "./errors";
import type { AppError, ShellInfo } from "./types";

export type ShellConnectionResult =
  | { mode: "tauri"; info: ShellInfo }
  | { mode: "browser-preview"; info: ShellInfo }
  | { mode: "error"; error: AppError };

/** Query the narrow typed `get_shell_info` Tauri command with a browser-preview fallback. */
export async function fetchShellInfo(): Promise<ShellConnectionResult> {
  if (!isTauriRuntime()) {
    return {
      mode: "browser-preview",
      info: {
        appName: "Praesidium",
        version: "0.1.0",
        platform: "web-preview",
        arch: "browser",
        offlineMode: true,
        workspaceLoaded: false,
      },
    };
  }

  try {
    const info = await invoke<ShellInfo>("get_shell_info");
    return { mode: "tauri", info };
  } catch (err) {
    return { mode: "error", error: normalizeAppError(err, "SHELL_IPC_FAILED") };
  }
}
