// `kuraa.documents` (0096, 0210): documents, whether open or not, and their versions, as the core's service to page
// parts gives them. Apart from index.ts since 0792 R7.
import { coreServicePoint } from './services.js';

/** `kuraa.documents` 1.x, a service point of the core's, always given: documents, whether open or not (0096). @since kuraa.documents 1.0 */
export const KURAA_DOCUMENTS = coreServicePoint<DocumentService>('kuraa.documents', 1);

/** Documents, whether open or not (0096). */
export interface DocumentService {
  /**
   * Set fields of a document's header (its front matter), as one change;
   * undefined, null or '' takes one away; the rest of it, comments and all, as
   * it is. Where it is open, everyone in it sees the change at once.
   */
  setHeader(path: string, fields: { [key: string]: unknown }): Promise<void>;
  /**
   * A document's versions, newest first, renames followed (0210: when it was made
   * and last changed, and by whom), as its history has them.
   */
  history(path: string): Promise<DocumentVersion[]>;
  /**
   * Keep the document as it is now as a version of its own, by name (its commit's message), as you: what is not yet
   * written is written first.
   */
  saveVersion(path: string, name: string): Promise<void>;
  /**
   * Be told when the workspace's history may have a version more (a save, a version saved by name, a merge, a restore),
   * to ask `history` again. Returns how to stop.
   */
  onHistory(fn: () => void): () => void;
}

/** A version of a document, in its history (DocumentService.history). */
export interface DocumentVersion {
  /** Its commit. */
  id: string;
  /** When it was made, ISO 8601. */
  date: string;
  /** Who made it, and those it names as co-authors. */
  author: { name: string; email: string };
  coAuthors: { name: string; email: string }[];
  /** The document's path then, where a rename since has moved it. */
  path: string;
  /** A save the host made on its own, a merge, any other commit (a named version), or changes not kept. */
  kind: 'autosave' | 'merge' | 'commit' | 'not-kept';
  /**
   * Its message's first line: a named version's name; a save's says what parts it changed and whose they were ("Edit
   * Notes: Methods, Results (Ada)").
   */
  subject: string;
  /**
   * The parts of the document a save the host made on its own changed (`kind` `autosave`), by their headings, in order:
   * as its message says them, read by the core, which wrote it (1000 K10); none said beyond the first few. Absent for
   * any other kind.
   * @since kuraa.documents 1.1
   */
  parts?: string[];
}
