// The workspace's history and your backups of it (0831 R10e): versions made, a file's commits and its text at one,
// a commit's author, what the history takes on this computer, and your personal backups (0422). The host's http.ts
// and writing.ts answer them, the page's hostApi.ts asks them.
import type { Backups } from '@kuraa-writer/page-kit';
import type { Asker } from './files.js';
import { BYTES, coreRoute, wire } from './route.js';

/** A commit in a file's history. */
export interface CommitInfo {
  hash: string;
  author: string;
  email: string;
  date: string;
  subject: string;
  /** `id`: their identity, where the commit says it (1156). */
  coAuthors: { name: string; email: string; id?: string }[];
  /** The file's path in this commit; differs from the current path before a rename. */
  path: string;
  /**
   * A save the host made on its own, a merge it made, any other commit (a named version, one made outside), or changes
   * not kept (0072: made by someone who may not change the file; in its history only).
   */
  kind: 'autosave' | 'merge' | 'commit' | 'not-kept';
  /** The parts of the document an autosave changed, as its message names them, read by the host that wrote it (1000 K10). */
  parts?: string[];
}

/** A commit's hash, as a path takes it. */
const HASH = '[0-9a-f]{4,40}';

export const HISTORY = {
  /** A version made: of a document (`path`), or of everything (null); `message`, what it is called, if said. */
  version: coreRoute({ method: 'POST', path: '/api/versions', body: wire<{ path: string | null; message: string }>(), reply: wire<{ commit: string | null }>() }),
  /** A file's history, newest first, with changes not kept (0072) among it. */
  commits: coreRoute({ method: 'GET', path: '/api/history', query: wire<{ path: string }>(), reply: wire<{ commits: CommitInfo[] }>() }),
  /** A file at a commit, byte for byte. */
  textAt: coreRoute({ method: 'GET', path: '/api/history/:commit', params: { commit: HASH }, query: wire<{ path: string }>(), reply: BYTES }),
  /** A file shown as it is made what it was in a commit (1167), where it is now (`was`, its path then), committed as `by`'s. */
  restore: coreRoute({ method: 'POST', path: '/api/history/:commit/restore', params: { commit: HASH }, body: wire<{ path: string; was: string; by?: Asker | null }>(), reply: wire<{ path: string }>() }),
  /** Who made a commit, and when (ISO). */
  commit: coreRoute({ method: 'GET', path: '/api/commits/:hash', params: { hash: HASH }, reply: wire<{ author: string; date: string }>() }),
  /** How much the workspace's history takes on the host's computer, in bytes (0108). */
  storage: coreRoute({ method: 'GET', path: '/api/storage', reply: wire<{ history: number }>() }),
} as const;

/** Your backups of a workspace, and one asked for (1077): where the one it came from is backed up, and this one is not in its place; `another`, it has one already. */
export interface BackupsHere extends Backups {
  wanted?: { kind: string; url: string; another?: true };
}

export const BACKUPS = {
  /** Your personal backups of this workspace (0422), by their kinds, and whether this host keeps them. */
  list: coreRoute({ method: 'GET', path: '/api/backups', reply: wire<BackupsHere>() }),
  /** One added (201), of a kind (none: the first on), kept in your settings for this workspace. */
  add: coreRoute({ method: 'POST', path: '/api/backups', body: wire<{ kind: string; target: string }>(), reply: wire<Backups>() }),
  /** One removed; `repository`, the repository Kuraa made for it deleted on its site first (0544: 409 where it could not be). */
  remove: coreRoute({ method: 'DELETE', path: '/api/backups/:name', params: { name: '[A-Za-z0-9._-]+' }, query: wire<{ repository?: '1' }>(), reply: wire<Backups>() }),
} as const;
