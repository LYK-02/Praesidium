import type { AppError } from "./types";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function normalizeAppError(
  err: unknown,
  fallbackCode = "IPC_FAILED",
): AppError {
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
    code: fallbackCode,
    message:
      err instanceof Error ? err.message : "Desktop backend operation failed.",
    recoverable: true,
    action: "retry",
  };
}
