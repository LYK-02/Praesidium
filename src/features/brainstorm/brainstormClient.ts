import { invoke } from "@tauri-apps/api/core";
import { normalizeAppError } from "../workspace/errors";
import { assertDesktopRuntime } from "../workspace/workspaceClient";
import type {
  BrainstormBoard,
  BrainstormDocument,
  BrainstormRecoveryMode,
  PromoteCardInput,
  PromoteCardResult,
  RecoverBrainstormResult,
  SaveBrainstormResult,
} from "./types";

/** Load and validate a subject's `brainstorm.json` without mutating malformed files. */
export async function loadBrainstorm(
  workspaceId: string,
  subjectRelativePath: string,
): Promise<BrainstormDocument> {
  const runtimeErr = assertDesktopRuntime();
  if (runtimeErr) {
    throw runtimeErr;
  }
  try {
    return await invoke<BrainstormDocument>("load_brainstorm", {
      workspaceId,
      subjectRelativePath,
    });
  } catch (err) {
    throw normalizeAppError(err, "BRAINSTORM_READ_FAILED");
  }
}

/** Validate and atomically save a subject brainstorm board with revision conflict protection. */
export async function saveBrainstorm(
  workspaceId: string,
  subjectRelativePath: string,
  board: BrainstormBoard,
  expectedRevision: string | null,
  allowRecreateMissing = false,
): Promise<SaveBrainstormResult> {
  const runtimeErr = assertDesktopRuntime();
  if (runtimeErr) {
    throw runtimeErr;
  }
  try {
    return await invoke<SaveBrainstormResult>("save_brainstorm", {
      workspaceId,
      subjectRelativePath,
      board,
      expectedRevision,
      allowRecreateMissing,
    });
  } catch (err) {
    throw normalizeAppError(err, "DISK_WRITE_FAILED");
  }
}

/** Explicitly back up a malformed or duplicate-ID `brainstorm.json` before resetting or repairing it. */
export async function recoverBrainstorm(
  workspaceId: string,
  subjectRelativePath: string,
  mode: BrainstormRecoveryMode,
): Promise<RecoverBrainstormResult> {
  const runtimeErr = assertDesktopRuntime();
  if (runtimeErr) {
    throw runtimeErr;
  }
  try {
    return await invoke<RecoverBrainstormResult>("recover_brainstorm", {
      workspaceId,
      subjectRelativePath,
      mode,
    });
  } catch (err) {
    throw normalizeAppError(err, "DISK_WRITE_FAILED");
  }
}

/** Promote a brainstorm card into a collision-safe Markdown note and mark it Done idempotently. */
export async function promoteBrainstormCard(
  workspaceId: string,
  input: PromoteCardInput,
): Promise<PromoteCardResult> {
  const runtimeErr = assertDesktopRuntime();
  if (runtimeErr) {
    throw runtimeErr;
  }
  try {
    return await invoke<PromoteCardResult>("promote_brainstorm_card", {
      workspaceId,
      input,
    });
  } catch (err) {
    throw normalizeAppError(err, "DISK_WRITE_FAILED");
  }
}
