import { invoke } from "@tauri-apps/api/core";

/** Structured error envelope mirroring Rust `AppError` in `src-tauri/src/commands/shell.rs`. */
export interface AppError {
  code: string;
  message: string;
  path?: string;
  recoverable: boolean;
  action?: "retry" | "reload" | "choose_workspace" | "resolve_conflict";
}

/** Read-only Phase 0 shell status returned by Tauri `get_shell_info`. */
export interface ShellInfo {
  appName: string;
  version: string;
  platform: string;
  arch: string;
  offlineMode: boolean;
  workspaceLoaded: boolean;
}

export type ShellConnectionResult =
  | { mode: "tauri"; info: ShellInfo }
  | { mode: "browser-preview"; info: ShellInfo }
  | { mode: "error"; error: AppError };

function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function normalizeAppError(err: unknown): AppError {
  if (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    "message" in err
  ) {
    const candidate = err as Partial<AppError>;
    if (
      typeof candidate.code === "string" &&
      typeof candidate.message === "string"
    ) {
      return {
        code: candidate.code,
        message: candidate.message,
        path: typeof candidate.path === "string" ? candidate.path : undefined,
        recoverable:
          typeof candidate.recoverable === "boolean"
            ? candidate.recoverable
            : true,
        action: candidate.action,
      };
    }
  }
  return {
    code: "SHELL_IPC_FAILED",
    message:
      err instanceof Error
        ? err.message
        : "Failed to query Tauri desktop shell.",
    recoverable: true,
    action: "retry",
  };
}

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
    return { mode: "error", error: normalizeAppError(err) };
  }
}
