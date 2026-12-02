import { invoke } from "@tauri-apps/api/core";
import { normalizeAppError } from "../workspace/errors";
import { assertDesktopRuntime } from "../workspace/workspaceClient";
import type { CreateNoteResult, NoteDocument, WriteNoteResult } from "./types";

/** Read a workspace-contained Markdown note alongside its revision fingerprint. */
export async function readNote(
  workspaceId: string,
  relativePath: string,
): Promise<NoteDocument> {
  const runtimeErr = assertDesktopRuntime();
  if (runtimeErr) {
    throw runtimeErr;
  }
  try {
    return await invoke<NoteDocument>("read_note", {
      workspaceId,
      relativePath,
    });
  } catch (err) {
    throw normalizeAppError(err, "NOTE_READ_FAILED");
  }
}

/** Write updated note text after verifying path containment and expected revision. */
export async function writeNote(
  workspaceId: string,
  relativePath: string,
  content: string,
  expectedRevision: string,
  allowRecreateMissing = false,
): Promise<WriteNoteResult> {
  const runtimeErr = assertDesktopRuntime();
  if (runtimeErr) {
    throw runtimeErr;
  }
  try {
    return await invoke<WriteNoteResult>("write_note", {
      workspaceId,
      relativePath,
      content,
      expectedRevision,
      allowRecreateMissing,
    });
  } catch (err) {
    throw normalizeAppError(err, "DISK_WRITE_FAILED");
  }
}

/** Create a brand-new Markdown note inside a validated workspace folder without overwriting existing files. */
export async function createNote(
  workspaceId: string,
  folderRelativePath: string,
  title: string,
  content: string,
): Promise<CreateNoteResult> {
  const runtimeErr = assertDesktopRuntime();
  if (runtimeErr) {
    throw runtimeErr;
  }
  try {
    return await invoke<CreateNoteResult>("create_note", {
      workspaceId,
      folderRelativePath,
      title,
      content,
    });
  } catch (err) {
    throw normalizeAppError(err, "DISK_WRITE_FAILED");
  }
}
