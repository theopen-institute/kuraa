// The workspace's files (0831 R10e): its list, a file's text, fields and header, a folder's order, and files made,
// moved, deleted and put back. The host's http.ts answers them (its fileRoutes), the page's hostApi.ts asks them.
import { BYTES, coreRoute, wire } from './route.js';

/** Who asks, as the page says (a name, an email for credit, a colour): the host takes each field it got right. */
export interface Asker {
  name: string;
  email: string;
  color?: string;
}

/** A file in the workspace. A document has a title (null if it has none yet); other files have no `title`. */
export interface TreeFile {
  path: string;
  type: string | null;
  title?: string | null;
  /** A file that is no document (a PDF, a picture): the title given it in its fields beside it (0766), where one was (1112). */
  called?: string;
  /** A document's icon (0413), its header's `icon` as written (an emoji, or an icon's name), where it has one. */
  icon?: string;
  /** Conflicts a merge kept in it, to choose between: absent if none. */
  conflicts?: number;
  /** Why the app does not open it (a link, a file not in UTF-8): its type is then null. */
  cannotOpen?: string;
  /** Who reads it, in words, if not everyone in the workspace (a space's file, 0066). */
  readers?: string;
  /** Who may change it, in words, if not anyone (a rule, 0069). */
  writers?: string;
  /** A companion (0082): the document it is kept beside, which the file list shows it with. */
  of?: string;
  /** Why a file changed on this computer is not committed, so not synced (0373), in words; absent where it is. */
  notSynced?: string;
  /** Kept beside a document that is not there (0800): its path. */
  besideGone?: string;
  /** The owner's (0687): a file whose readers leave them out, held (0110) but kept from their list; opened from Settings › Workspace. */
  unlisted?: true;
  /** When it last changed on the host's disk, in ms, where the workspace's files are ordered by that (1108: `order: 'newest'`); else absent. */
  modified?: number;
}

/** A folder with permissions of its own (0066, 0069): who reads it and who may change it, in words. */
export interface TreeFolder {
  path: string;
  readers?: string;
  writers?: string;
}

/** The workspace's files as the page lists them: each file, folders with permissions of their own, and folders' orders. */
export interface Tree {
  files: TreeFile[];
  folders?: TreeFolder[];
  /** Each arranged folder's names in their order (0093), by folder ('' the top level). */
  orders?: Record<string, string[]>;
  /** Each folder's own icon (1131), where it has one, as a document's header has it. */
  folderIcons?: Record<string, string>;
}

/** A file's fields wherever it keeps them (0766), for Document settings (the host's file-fields.ts). */
export interface FileFieldsInfo {
  /** In its header (its format's form shows them), in the file (an Office file's properties), or beside it. */
  place: 'header' | 'properties' | 'beside';
  /** Where they are kept, in a phrase for people; null for a header's. */
  where: string | null;
  /** The fields, by name; null where they cannot be read. */
  fields: Record<string, unknown> | null;
  /** As YAML, to edit; null for none, and for a header's. */
  text: string | null;
}

/** A file made, or a document's header set: its path, and the commit that has it (null where nothing was committed). */
export interface Made {
  path: string;
  commit: string | null;
}

/** A file or a folder deleted. */
export interface Deleted {
  path: string;
  commit: string | null;
  /** What puts it back while the host holds it (0397); null where it could not be held. */
  undo?: string | null;
  /** Asked to delete only if nothing is written in it (0682): kept, where something is or it cannot be told. */
  kept?: boolean;
}

export const FILES = {
  /** The workspace's files. `shown`: the page's own workspace's, which its hub opens first the next time it starts. */
  tree: coreRoute({ method: 'GET', path: '/api/tree', query: wire<{ shown?: '1' }>(), reply: wire<Tree>() }),
  /** Whether other devices' work is still coming in (1156): a file named here and not found may be in it. */
  arriving: coreRoute({ method: 'GET', path: '/api/arriving', reply: wire<{ arriving: boolean }>() }),
  /** A document's header fields set, open or not (0096), committed as the person's. */
  header: coreRoute({
    method: 'POST',
    path: '/api/documents/header',
    body: wire<{ path: string; fields: Record<string, unknown>; by: Asker }>(),
    reply: wire<Made>(),
  }),
  /** A file's fields wherever it keeps them (0766): its header's, its own properties, or beside it; as YAML. */
  fields: coreRoute({ method: 'GET', path: '/api/fields', query: wire<{ path: string }>(), reply: wire<FileFieldsInfo>() }),
  /** A file's fields set (`text`: YAML, null for none), every one it had replaced, where it keeps them (not a header's). */
  setFields: coreRoute({
    method: 'POST',
    path: '/api/fields',
    body: wire<{ path: string; text: string | null; by?: Asker }>(),
    reply: wire<{ path: string; changed: boolean }>(),
  }),
  /** A folder's order (0093): its files' and folders' names as arranged ('' the top level; none: by name). */
  order: coreRoute({
    method: 'POST',
    path: '/api/order',
    body: wire<{ folder: string; names: string[] }>(),
    reply: wire<{ folder: string; names: string[]; commit: string | null }>(),
  }),
  /** A folder's icon set (1131): an emoji, or one of the app's icons by name; null: none. */
  folderIcon: coreRoute({ method: 'POST', path: '/api/folder-icon', body: wire<{ folder: string; icon: string | null }>(), reply: wire<{ commit: string | null }>() }),
  /**
   * A file's text, as it is on the disk; refused (404) where there is no such file, or with `if-any`, said as nothing
   * there (204).
   */
  text: coreRoute({ method: 'GET', path: '/api/files', query: wire<{ path: string; 'if-any'?: '1' }>(), reply: BYTES }),
  /** A new file (201); `private` (0687): read by its maker alone. `by`: whom its commit credits (0902), as below. */
  create: coreRoute({
    method: 'POST',
    path: '/api/files',
    body: wire<{ path: string; content: string; private?: true; by?: Asker | null }>(),
    reply: wire<Made>(),
  }),
  /** A new folder (201), kept by a .gitkeep; `private` (1111): what is made in it read by its maker alone, an admin's to make. */
  folder: coreRoute({ method: 'POST', path: '/api/folders', body: wire<{ path: string; private?: true; by?: Asker | null }>(), reply: wire<Made>() }),
  /**
   * A file or folder renamed or moved; for a document, `title` also gives it a new title (`to` may then equal `from`).
   * `by`: whom its commit credits (0902), as every change made in the app is; without it, only git's author for this device.
   */
  move: coreRoute({
    method: 'PATCH',
    path: '/api/files',
    body: wire<{ from: string; to: string; title?: string | undefined; by?: Asker | null }>(),
    reply: wire<{ from: string; to: string; commit: string | null; left?: string[] }>(),
  }),
  /**
   * Files and folders copied into a folder ('' the top) of the workspace (1111), in one commit (201): where each copy
   * is, a name taken there numbered. `by`: whom its commit credits.
   */
  copy: coreRoute({ method: 'POST', path: '/api/files/copy', body: wire<{ paths: string[]; folder: string; by?: Asker | null }>(), reply: wire<{ copies: { path: string; folder: boolean }[] }>() }),
  /**
   * A file or folder deleted; `unwritten`, a document only if nothing is written in it (0682). `by` and `email`: whom
   * its commit credits (0902), in the query, as a delete has no body.
   */
  delete: coreRoute({ method: 'DELETE', path: '/api/files', query: wire<{ path: string; unwritten?: '1'; by?: string; email?: string }>(), reply: wire<Deleted>() }),
  /** Text added at a document's end, a paragraph of its own (0391); made where it is not there. */
  append: coreRoute({
    method: 'POST',
    path: '/api/files/append',
    body: wire<{ path: string; text: string; by: Asker | null }>(),
    reply: wire<{ path: string; changed: boolean }>(),
  }),
  /** A delete undone (0397): what it took away put back, by the `undo` it gave. */
  restore: coreRoute({
    method: 'POST',
    path: '/api/files/restore',
    body: wire<{ undo: string; by?: Asker | null }>(),
    reply: wire<{ path: string; paths: string[]; commit: string | null }>(),
  }),
} as const;
