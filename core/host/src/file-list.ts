// The file list (0136, 0198): the workspace's files this device holds, each as the list shows it (its type, a document's
// title and the conflicts it keeps, read from its room where it is open, else from the file, a few at a time), and
// which document a file belongs to (0082, 0109); and the whole of it as the page is given it (fileTree), with who reads
// each file and the order people put them in.
import { isUtf8 } from 'node:buffer';
import { lstat, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Tree } from '@kuraa-writer/core-routes';
import { documentOfFiles, fieldsFileOf, filesFolderOf, noteTitle, shownTypeFor, type DocumentType } from '@kuraa-writer/kernel';
import { documentIcon, iconValue, ICON_FIELD } from '@kuraa-writer/kernel/icons';
import { exists, isThereAsync, TEMPORARY_NAME, TREE_READ_MOST, unnameable } from './base/files.js';
import { fieldsFromYaml } from './file-fields.js';
import type { HostPorts } from './host-ports.js';
import { conflictsIn } from './merging.js';
import { readFolderIcons } from './folder-icons.js';
import { readOrders } from './order.js';
import { SYSTEM_FILE } from './outside-files.js';
import type { RoomRecord } from './room-records.js';

/** How many files the file list reads at once. */
const TREE_READS = 16;

/** A file as the file list shows it (see Host.treeEntry). */
export interface TreeEntry {
  path: string;
  /** Its document type, or null if no type opens it. */
  type: string | null;
  /** Documents only: its title, or null if it has none. */
  title?: string | null;
  /** A file shown as it is (a PDF, a picture): the title given it in its fields beside it (0766), where one was (1112). */
  called?: string;
  /** A document's icon (0413), its header's `icon` as written (an emoji, or an icon's name), where it has one. */
  icon?: string;
  /** Why the app does not open it, when it is a file a type would open (a link, a file not in UTF-8). Its type is then null. */
  cannotOpen?: string;
  /** How many conflicts it keeps, when it keeps any. */
  conflicts?: number;
  /** A companion (0082): the document it is kept beside, which the file list shows it with. */
  of?: string;
  /** Why a file changed on this computer is not committed, so not synced (0373: larger than 50 MB, say), in words. */
  notSynced?: string;
  /** Kept beside a document that is not there (0800): its path. */
  besideGone?: string;
  /** The owner's (0687): a file of a space whose readers leave them out, held (0110) but kept from their list. */
  unlisted?: true;
  /** When it last changed on this disk, in ms, where the workspace's files are ordered by that (1108). */
  modified?: number;
}

/** What the file list remembers of a file not open in a room: its title, conflicts and why it cannot open, with when it was read. */
export type FileFacts = { stamp: string; title: string | null; icon: string | null; conflicts: number; cannotOpen: string | null };

/** A header's `icon` line, somewhere in the text: only then are its fields read for it (0413), as most documents have none. */
const ICON_LINE = new RegExp(`^${ICON_FIELD}[ \\t]*:`, 'm');

/** A document's icon (0413), as its header says it: null where it has none, or its type has no header fields. */
function iconIn(text: string, type: DocumentType): string | null {
  if (!type.header?.title || !ICON_LINE.test(text)) return null;
  const icon = documentIcon(type.header.read(text)?.[ICON_FIELD]);
  return icon ? iconValue(icon) : null;
}

/** What the file list is given of the host's own: what it remembers of files, and its rooms. */
export interface FileListPort {
  facts(): Map<string, FileFacts>;
  /** A document's text, read: what its header was read as is kept (header-readings.ts). */
  headerRead(path: string, text: string, type: DocumentType): void;
  /** The files listed, all of them: what is kept of headers written, once as the host starts. */
  headersListed(paths: ReadonlySet<string>): void;
  roomAt(branch: string, path: string): RoomRecord | undefined;
  current(rec: RoomRecord): ReturnType<RoomRecord['type']['parse']>['doc'];
  /** Why a file changed outside the app is not committed (outside-files.ts), if it is not. */
  notSynced(path: string): string | undefined;
}

/** The workspace's files, as the file list shows them. */
export class FileList {
  constructor(private readonly host: Pick<HostPorts, 'dir' | 'git' | 'spaces' | 'shown' | 'features' | 'typeFor' | 'resolvePath' | 'listFiles' | 'parameters'> & { treeEntry(path: string, branch: string): Promise<TreeEntry | null> }, private readonly port: FileListPort) {}

  /**
   * The workspace's files this device holds: git's, untracked ones as .gitignore leaves them, and those of the spaces it
   * holds. Not a write's temporary file (writeAtomic's, there for a moment as a file is saved): else it is searched, and a
   * word just typed is found in two files. Nor what the computer makes for itself (SYSTEM_FILE: a Finder's .DS_Store),
   * kept out of commits already, and listed where no global .gitignore named it (0895). Nor a file named with a backslash
   * or a control character outside the app (0966): no path of the workspace's (workspace-paths.ts refuses it).
   */
  async listFiles(): Promise<string[]> {
    const listed = (await this.host.git.files({ others: true })).filter((p) => !TEMPORARY_NAME.test(p) && !SYSTEM_FILE.test(p) && !unnameable(p));
    const held = this.host.spaces.entries().map(([p]) => p);
    const there = await Promise.all(held.map((p) => exists(join(this.host.dir, p))));
    const spaced = held.filter((_, i) => there[i]);
    return [...new Set([...listed, ...spaced])].sort();
  }

  /** Whether `listFiles` lists a path (0613 2H): git asked of it alone, not of the whole workspace. */
  async isListed(path: string): Promise<boolean> {
    if (!path || TEMPORARY_NAME.test(path) || SYSTEM_FILE.test(path) || unnameable(path)) return false;
    if (this.host.spaces.spaceOf(path) !== null && (await exists(join(this.host.dir, path)))) return true;
    return (await this.host.git.files({ others: true, paths: [path] })).includes(path);
  }

  /**
   * A file as the file list shows it: its type; for a document, its title (null
   * if it has none); and how many conflicts it keeps, if any. From its open room
   * if it has one (the live text), else from the file, read again only when it
   * has changed. Null if the file is gone.
   */
  async treeEntry(path: string, branch: string): Promise<TreeEntry | null> {
    const abs = join(this.host.dir, path);
    let s;
    try {
      s = await lstat(abs);
      // eslint-disable-next-line kuraa/read-not-absent -- only shown, read again next time
    } catch {
      return null;
    }
    // A link (git keeps them as they are) is listed, never opened or read.
    if (s.isSymbolicLink()) return { path, type: null, cannotOpen: 'A link to somewhere else: the app does not open links' };
    // A workspace listing its newest first (1108; a notes workspace's): each file with when it last changed.
    const changed = this.host.parameters().order === 'newest' ? { modified: s.mtimeMs } : {};
    const type = this.host.typeFor(path);
    // A file shown as it is (0198: a PDF), where no document type claims it: never read here.
    if (!type) {
      const called = await this.calledIn(path);
      return { path, type: shownTypeFor(this.host.shown, path)?.id ?? null, ...(called ? { called } : {}), ...changed };
    }
    const entry: TreeEntry = { path, type: type.id, ...changed };
    const facts = (text: string) => ({ title: type.header?.title?.read(text) ?? null, icon: iconIn(text, type), conflicts: conflictsIn(text, type), cannotOpen: null as string | null });
    let found: Omit<FileFacts, 'stamp'>;
    const rec = this.port.roomAt(branch, path);
    if (rec) found = facts(type.serialize(this.port.current(rec), rec.previous));
    else {
      const stamp = `${s.mtimeMs}:${s.size}:${type.id}`;
      const hit = this.port.facts().get(path);
      if (hit?.stamp === stamp) found = hit;
      // Far larger than a document is (0136): listed, never read for its title or conflicts. Every file a type
      // claims was read whole, and one too large to be a string (about 512 MB) failed the whole list.
      else if (s.size > TREE_READ_MOST) found = { title: null, icon: null, conflicts: 0, cannotOpen: null };
      else {
        try {
          const bytes = await readFile(abs);
          const text = isUtf8(bytes) ? bytes.toString('utf8') : null;
          if (text !== null) this.port.headerRead(path, text, type);
          found = text !== null ? facts(text) : { title: null, icon: null, conflicts: 0, cannotOpen: 'Not UTF-8 text. Editing it here would change its characters.' };
          // eslint-disable-next-line kuraa/read-not-absent -- only shown, read again next time
        } catch {
          // Not read this time (gone meanwhile, held by another program, or not to be read as text): shown plainly, and read again next time.
          return entry;
        }
        this.port.facts().set(path, { stamp, ...found });
      }
    }
    if (found.cannotOpen) return { path, type: null, cannotOpen: found.cannotOpen, ...changed };
    // A workspace whose documents are named by their files (0878; a notes workspace's, 0877): a document's title is its
    // file's name, as the notes app has it, whatever its header says.
    if (type.header?.title) entry.title = this.host.parameters().naming === 'file' ? noteTitle(path) : found.title;
    if (found.icon) entry.icon = found.icon;
    if (found.conflicts) entry.conflicts = found.conflicts;
    return entry;
  }

  /** The title a file's fields beside it give it (0766, 1112), read again only when they have changed; null for none. */
  private async calledIn(path: string): Promise<string | null> {
    const abs = join(this.host.dir, fieldsFileOf(path));
    try {
      const s = await lstat(abs);
      if (!s.isFile() || s.size > TREE_READ_MOST) return null;
      const stamp = `${s.mtimeMs}:${s.size}:fields`;
      const hit = this.port.facts().get(path);
      if (hit?.stamp === stamp) return hit.title;
      const { title } = fieldsFromYaml(await readFile(abs, 'utf8'));
      const found = typeof title === 'string' && title.trim() ? title.trim() : null;
      this.port.facts().set(path, { stamp, title: found, icon: null, conflicts: 0, cannotOpen: null });
      return found;
      // eslint-disable-next-line kuraa/read-not-absent -- only shown: called by its name where it has none, or they cannot be read
    } catch {
      return null;
    }
  }

  /** The file list's entries for these paths (every file listed), a few files read at a time (TREE_READS). */
  async treeEntries(paths: string[], branch: string): Promise<TreeEntry[]> {
    const out: (TreeEntry | null)[] = new Array(paths.length).fill(null);
    let next = 0;
    const worker = async () => {
      while (next < paths.length) {
        const i = next++;
        const entry = await this.host.treeEntry(paths[i]!, branch);
        const why = entry && this.port.notSynced(entry.path);
        out[i] = why ? { ...entry, notSynced: why } : entry;
      }
    };
    await Promise.all(Array.from({ length: Math.min(TREE_READS, paths.length) }, worker));
    // What was remembered of files no longer listed goes (0136: it was kept as long as the host ran).
    const listed = new Set(paths);
    for (const p of this.port.facts().keys()) if (!listed.has(p)) this.port.facts().delete(p);
    this.port.headersListed(listed);
    return out.filter((e) => e !== null);
  }

  /**
   * The document a path belongs to, if it does: a feature's companion (0082,
   * `p01.md.annotations/@…`) or one of the document's own files (0109,
   * `p01.md.files/…`). Such files are shown, counted and compiled as part of
   * their document, not on their own.
   */
  belongsTo(path: string): string | null {
    return this.host.features.documentOf(path) ?? documentOfFiles(path);
  }

  /** A document's own files (0109): those in its `.files` folder this device holds. */
  async filesOfDocument(doc: string): Promise<string[]> {
    const folder = `${filesFolderOf(doc)}/`;
    const inside = (await this.host.listFiles()).filter((p) => p.startsWith(folder));
    const there = await Promise.all(inside.map((p) => this.host.resolvePath(p, { link: 'self' })).map((abs) => isThereAsync(abs)));
    return inside.filter((_, i) => there[i]);
  }
}

/** What the file list is put together from: the files and their entries, the spaces, who reads what, and the folders' orders. */
export type FileTreeHost = Pick<HostPorts, 'branchName' | 'listFiles' | 'belongsTo' | 'spaces' | 'peers' | 'workspaceFiles'> & {
  /** Whether it is still starting to sync. */
  readonly syncNotYet: boolean;
  treeEntries(paths: string[], branch: string): Promise<TreeEntry[]>;
};

/** The workspace's file list, whole, as the app shows it: each file with what is known of it, folders' permissions, and their orders. */
export async function fileTree(host: FileTreeHost): Promise<Tree> {
  const branch = (await host.branchName()) ?? 'HEAD';
  // With the files of the spaces this device holds (plain git is kept off them: spaces.ts).
  // Asked while it is still starting to sync (an early answer, its hub handing it on as it opens): only what is not
  // in a space, as who may read those is the workspace's policy's to say, not yet read. The page asks again once
  // the workspace has opened (its change feed's first word), and has them then, marked.
  const early = host.syncNotYet;
  const paths = (await host.listFiles()).filter((p) => !early || host.spaces.spaceOf(p) === null);
  // Documents are shown by their title: null if one has none, absent for files that are not documents.
  const files = await host.treeEntries(paths, branch);
  // Companions (0082) and a document's own files (0109) say which document they are kept beside, when it is there:
  // the list shows them with it, not on their own; when it is not (deleted, or moved where it could not be followed),
  // the list shows them on their own, saying whose they were (0800).
  const listed = new Set(paths);
  for (const f of files) {
    const doc = host.belongsTo(f.path);
    if (doc && listed.has(doc)) f.of = doc;
    else if (doc) f.besideGone = doc;
  }
  // Who reads, and who may change, each file (where not everyone may), and folders with permissions of their own, in words (0066, 0069).
  const marks = host.peers ? await host.peers.marks(paths) : { files: new Map<string, object>(), folders: [] };
  for (const f of files) {
    const m = marks.files.get(f.path);
    if (m) Object.assign(f, m);
  }
  // The owner holds every space (0110) but their list shows only what its audience gives them (0687): the rest are
  // marked, kept from the list but known (a tab opened on one from Settings › Workspace stays).
  const left = host.peers ? await host.peers.notListed(paths) : new Set<string>();
  for (const f of files) if (left.has(f.path)) f.unlisted = true;
  // Folders in the order people arranged them (0093), by folder ('' for the top).
  const orders = Object.fromEntries(await readOrders(host.workspaceFiles, paths));
  return { files, folders: marks.folders, orders, folderIcons: await readFolderIcons(host.workspaceFiles, paths) };
}
