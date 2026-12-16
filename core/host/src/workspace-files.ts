// The workspace's files as code that only reads them needs them (0632, 0613 §4.6): a narrow port of the host, which
// implements it (Host.workspaceFiles), for what is not a fundamental and has no business with the rest of `Host`. What
// these readers asked of the host, and nothing else: the file list and its changes count, a file's bytes and stamp
// (never through a link, as every read of the host), a document's text as its open room has it, and what reads a path
// (its type, the document it belongs to). The shared index (workspace-index.ts), the linked documents
// (linked-documents.ts) and the folders' orders as read (order.ts) take it; writing stays the host's.
import type { Stats } from 'node:fs';
import type { DocumentType } from '@kuraa-writer/kernel';

export interface WorkspaceFiles {
  /** The workspace's files this device holds, from the top: git's, untracked ones as .gitignore leaves them, and the spaces' it holds (file-list.ts). */
  list(): Promise<string[]>;
  /** Whether `list` lists a path, asked of it alone. */
  isListed(path: string): Promise<boolean>;
  /** How many times files were said to have changed (Host.filesChanged): a list kept by it is as good as new while it stands. */
  readonly changes: number;
  /** A file's bytes, never through a link: rejected where it cannot be read. */
  read(path: string): Promise<Buffer>;
  /** A file's (or folder's) stat, never through a link; null where there is none, or it is refused. */
  stat(path: string): Promise<Stats | null>;
  /** A document's text as its open room has it now (on the branch checked out), if it has one here (0124). */
  liveTextOf(path: string): Promise<string | undefined>;
  /** The document type a path is read by, if one is. */
  typeFor(path: string): DocumentType | undefined;
  /** The document a path belongs to, if it does: a feature's companion (0082) or one of a document's own files (0109). */
  belongsTo(path: string): string | null;
}
