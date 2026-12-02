/** Canonical Markdown note payload loaded from Rust (`read_note`). */
export interface NoteDocument {
  relativePath: string;
  title: string;
  content: string;
  revision: string;
  modifiedAt?: number;
  byteLength: number;
  lineCount: number;
}

/** Write confirmation returned by Rust (`write_note`). */
export interface WriteNoteResult {
  relativePath: string;
  revision: string;
  modifiedAt?: number;
  byteLength: number;
  lineCount: number;
}

/** Newly created Markdown note and derived node ID returned by Rust (`create_note`). */
export interface CreateNoteResult {
  document: NoteDocument;
  nodeId: string;
}
