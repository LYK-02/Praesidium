export type ExportFileSection = "subjectNote" | "linkedExternalNote";

export interface ExportIncludedFile {
  relativePath: string;
  title: string;
  section: ExportFileSection;
  linkedFrom?: string[];
}

export interface SubjectExportPreviewInput {
  subjectRelativePath: string;
  includeLinkedNotes: boolean;
  includeBrainstorm: boolean;
}

export interface SubjectExportPreview {
  subjectRelativePath: string;
  subjectName: string;
  suggestedFileName: string;
  files: ExportIncludedFile[];
  hasBrainstormBoard: boolean;
  brainstormCardCount: number;
  warnings: Array<{
    code: string;
    message: string;
    relativePath?: string;
  }>;
}

export interface ExportDestinationSelection {
  destinationPath: string;
  alreadyExists: boolean;
  insideWorkspace: boolean;
}

export interface ExportSubjectInput {
  subjectRelativePath: string;
  destinationPath: string;
  includeLinkedNotes: boolean;
  includeBrainstorm: boolean;
  allowOverwrite: boolean;
}

export interface ExportSubjectResult {
  destinationPath: string;
  exportedNoteCount: number;
  linkedExternalCount: number;
  includedBrainstorm: boolean;
  byteLength: number;
  warnings: Array<{
    code: string;
    message: string;
    relativePath?: string;
  }>;
}
