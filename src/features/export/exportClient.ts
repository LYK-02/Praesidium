import { invoke } from "@tauri-apps/api/core";
import { normalizeAppError } from "../workspace/errors";
import { assertDesktopRuntime } from "../workspace/workspaceClient";
import type {
  ExportDestinationSelection,
  ExportSubjectInput,
  ExportSubjectResult,
  SubjectExportPreview,
  SubjectExportPreviewInput,
} from "./types";

/** Preview deterministic included files and inclusion warnings for a subject export. */
export async function previewSubjectExport(
  workspaceId: string,
  input: SubjectExportPreviewInput,
): Promise<SubjectExportPreview> {
  const runtimeErr = assertDesktopRuntime();
  if (runtimeErr) {
    throw runtimeErr;
  }
  try {
    return await invoke<SubjectExportPreview>("preview_subject_export", {
      workspaceId,
      input,
    });
  } catch (err) {
    throw normalizeAppError(err, "EXPORT_PREVIEW_FAILED");
  }
}

/** Open the OS save-file picker for a `.md` export destination without writing files. */
export async function pickExportDestination(
  workspaceId: string,
  suggestedFileName: string,
): Promise<ExportDestinationSelection | null> {
  const runtimeErr = assertDesktopRuntime();
  if (runtimeErr) {
    throw runtimeErr;
  }
  try {
    return await invoke<ExportDestinationSelection | null>(
      "pick_export_destination",
      {
        workspaceId,
        suggestedFileName,
      },
    );
  } catch (err) {
    throw normalizeAppError(err, "EXPORT_PICKER_FAILED");
  }
}

/** Export a subject into a merged Markdown file with explicit overwrite safety (`E-25`, `E-26`). */
export async function exportSubject(
  workspaceId: string,
  input: ExportSubjectInput,
): Promise<ExportSubjectResult> {
  const runtimeErr = assertDesktopRuntime();
  if (runtimeErr) {
    throw runtimeErr;
  }
  try {
    return await invoke<ExportSubjectResult>("export_subject", {
      workspaceId,
      input,
    });
  } catch (err) {
    throw normalizeAppError(err, "DISK_WRITE_FAILED");
  }
}
