// The workspace's history as features read it (WorkspaceContext.history, 0125):
// the commits on the branch checked out, what each changed, and files as they
// were, read from git all at once where many are asked; and one document's, as
// its History shows it (documentHistory). Read only.
import { isUtf8 } from 'node:buffer';
import type { CommitInfo } from '@kuraa-writer/core-routes';
import type { CommitPerson, FeatureHistory, FileAt, FileChange, HistoryCommit } from '@kuraa-writer/host-kit';
import type { HostPorts } from './host-ports.js';
import { MERGE_AUTHOR, saysMoved } from './merging.js';
import { VERSION_OF_TRAILER, partsSaid } from './messages.js';
import { isoTime, type Commit, type Repository } from './repository.js';

const COMMIT = /^[0-9a-f]{40}$/;

/** Co-authors as a commit's message names them, in its trailers (`Co-authored-by: Name <email>`, or `<>` for one with no email). */
export function coAuthors(message: string): CommitPerson[] {
  const paragraphs = message.trimEnd().split(/\n\s*\n/);
  const out: CommitPerson[] = [];
  for (const m of (paragraphs.length > 1 ? paragraphs.at(-1)! : '').matchAll(/^Co-authored-by:\s*(.*?)\s*<([^>]*)>\s*$/gim)) {
    if (m[1] || m[2]) out.push({ name: m[1] || m[2] || '', email: m[2] ?? '' });
  }
  return out;
}

/**
 * The identity of someone a commit is credited to (1156), in its trailers, by the name it credits them by: who they are
 * now, where they lost that identity and another took its place, is the page's to say (`continues`).
 */
export const PERSON_TRAILER = 'Kuraa-Person';

/**
 * A file made as a copy of another (0604), in its commit's trailers, as a move is (`Kuraa-Moved`, merging.ts): the file
 * copied and the copy, each as JSON. What reads the history counts the copy against it, not as all new.
 */
export const COPIED_TRAILER = 'Kuraa-Copied';
export const copiedTrailer = (from: string, to: string): string => `${COPIED_TRAILER}: ${JSON.stringify(from)} ${JSON.stringify(to)}`;
const COPIED = new RegExp(String.raw`^${COPIED_TRAILER}: ("(?:[^"\\]|\\.)*") ("(?:[^"\\]|\\.)*")\s*$`, 'gm');

/**
 * A document split (0147): the one its text was cut from, and the one it went to, a path each. Beside the copy's: an
 * app that knows only copies counts the words against what they were cut from, as it did.
 */
export const SPLIT_TRAILER = 'Kuraa-Split';
export const splitTrailer = (from: string, to: string): string => `${SPLIT_TRAILER}: ${from} -> ${to}`;

/** The copies a commit's message says it made, in its trailers: each copy's path, and the file it was copied from. */
export function copiesIn(message: string): Map<string, string> {
  const paragraphs = message.trimEnd().split(/\n\s*\n/);
  const out = new Map<string, string>();
  for (const m of (paragraphs.length > 1 ? paragraphs.at(-1)! : '').matchAll(COPIED)) {
    try {
      const from: unknown = JSON.parse(m[1]!);
      const to: unknown = JSON.parse(m[2]!);
      if (typeof from === 'string' && typeof to === 'string' && from && to) out.set(to, from);
    } catch {
      // Not one the host wrote: passed over.
    }
  }
  return out;
}

/** A path as git takes it in a revision (`<commit>:<path>`): one line, nothing that would be read as more. */
const askable = (f: FileAt) => (COMMIT.test(f.commit) || f.commit === 'HEAD') && !!f.path && !/[\n\r]/.test(f.path) && !f.path.startsWith('/');

/** What each commit changed, by repository: read once, kept while it is open (a commit never changes). */
const memos = new WeakMap<Repository, { known: Map<string, FileChange[]>; reading: Promise<unknown>; log?: Promise<HistoryCommit[]> }>();
function memoOf(git: Repository) {
  let m = memos.get(git);
  if (!m) memos.set(git, (m = { known: new Map(), reading: Promise.resolve() }));
  return m;
}

/** A commit as a feature reads it. */
const historyCommit = (c: Commit): HistoryCommit => ({
  id: c.oid,
  date: isoTime(c.author),
  author: { name: c.author.name || c.author.email, email: c.author.email },
  coAuthors: coAuthors(c.message),
  merge: c.parents.length > 1,
});

/**
 * The whole history of the branch checked out, newest first, read once and added to (1158): commits made on top of it are
 * read alone, where all of it was read again for each change of a document. Read whole where it went otherwise (a
 * merge, a branch switched), and where it is longer than `most`.
 */
function wholeLog(git: Repository, most: number): Promise<HistoryCommit[]> {
  const m = memoOf(git);
  const before = m.log?.catch(() => []);
  return (m.log = (async () => {
    const was = (await before) ?? [];
    const top = was[0]?.id;
    if (top && was.length < most) {
      const added = await git.log({ from: ['HEAD'], not: [top], max: most - was.length }).catch(() => null);
      if (added && !added.length && (await git.head()) === top) return was;
      if (added?.length && added.every((c, i) => c.parents.length === 1 && c.parents[0] === (added[i + 1]?.oid ?? top))) return [...added.map(historyCommit), ...was];
    }
    return (await git.log({ from: ['HEAD'], max: most })).map(historyCommit);
  })());
}

/** The most commits a feature's log is given (1000 K10, `FeatureHistory.log`): the newest, the oldest dropped. */
export const LOG_MOST = 50_000;

export function gitHistory(git: Repository, most = LOG_MOST): FeatureHistory {
  return {
    async log(o = {}) {
      if (o.since !== undefined && Number.isNaN(Date.parse(o.since))) throw new Error(`since: a moment, as ISO 8601 (not ${o.since})`);
      if (o.max !== undefined && (!Number.isInteger(o.max) || o.max < 0)) throw new Error(`max: a whole number of commits (not ${String(o.max)})`);
      const max = Math.min(o.max ?? most, most);
      if (!max) return [];
      if (o.since === undefined && o.max === undefined) return (await wholeLog(git, max)).filter((c) => o.merges !== false || !c.merge);
      const commits = await git.log({ from: ['HEAD'], max, ...(o.merges === false ? { merges: 'none' as const } : {}), ...(o.since ? { since: new Date(o.since) } : {}) });
      return commits.map(historyCommit);
    },
    async changes(commits) {
      const ids = [...new Set(commits.filter((c) => COMMIT.test(c)))];
      if (!ids.length) return {};
      // A commit never changes: what each changed is read once for the repository, and the features asking (Sets'
      // columns, Search's `by:`, Kuraa Khaani's dashboard) share it, one reading at a time, so one asking while another
      // reads waits for it rather than reading the same commits again (each the first time a second or more for a few
      // hundred commits).
      const m = memoOf(git);
      const reading = m.reading.then(async () => {
        const todo = ids.filter((id) => !m.known.has(id));
        if (!todo.length) return;
        const changed = await git.changesOf(todo, { renames: true });
        // What each says of itself: the copies it made (0604), and that it is a move (0222), where all it changed is the
        // move's (1154).
        const copies = new Map<string, Map<string, string>>();
        const says = new Map<string, string[]>();
        const moves = new Set<string>();
        for (const c of await git.commits(todo)) {
          copies.set(c.oid, copiesIn(c.message));
          says.set(c.oid, c.message.split('\n'));
          if (saysMoved(c.message)) moves.add(c.oid);
        }
        for (const id of todo) {
          m.known.set(id, (changed.get(id) ?? []).map((c): FileChange => {
            const change: FileChange = { from: c.from ?? (c.old ? c.path : null), to: c.new ? c.path : null };
            const copiedFrom = change.from === null && change.to !== null ? copies.get(id)?.get(change.to) : undefined;
            const moved = change.from !== null && change.to !== null && (moves.has(id) || (change.from !== change.to && !!c.old && c.old.oid === c.new?.oid));
            const split = !!copiedFrom && says.get(id)!.includes(splitTrailer(copiedFrom, change.to!));
            return { ...change, ...(copiedFrom ? { copiedFrom } : {}), ...(split ? { split } : {}), ...(moved ? { moved } : {}) };
          }));
        }
      });
      m.reading = reading.catch(() => undefined);
      await reading;
      return Object.fromEntries(ids.map((id) => [id, m.known.get(id)!.map((c) => ({ ...c }))]));
    },
    async read(files) {
      const asks = files.map((f) => (askable(f) ? `${f.commit}${f.before ? '^' : ''}:${f.path}` : null));
      const got = await git.readMany(asks.filter((a): a is string => a !== null));
      return asks.map((a) => {
        const o = a === null ? null : got.get(a);
        return o && o.type === 'blob' && isUtf8(o.data) ? o.data.toString('utf8') : null;
      });
    },
  };
}

/** A commit message's subject (its first paragraph, on one line, as git's %s) and the rest (as %b). */
function subjectAndBody(message: string): { subject: string; body: string } {
  const text = message.replace(/^\n+/, '');
  const at = text.search(/\n\s*\n/);
  const head = at < 0 ? text : text.slice(0, at);
  return { subject: head.trim().replace(/\s*\n\s*/g, ' '), body: at < 0 ? '' : text.slice(at).replace(/^\s*\n/, '') };
}

/** A commit as a document's history lists it, the document at `path` in it. */
function commitInfo(c: Commit, path: string): CommitInfo {
  const { subject, body } = subjectAndBody(c.message);
  const ids = new Map([...body.matchAll(new RegExp(`^${PERSON_TRAILER}: ([0-9a-f]{64}) (.+)$`, 'gm'))].map((m) => [m[2]!.trim(), m[1]!]));
  const coAuthors = [...body.matchAll(/^Co-authored-by:\s*(.+?)\s*<([^>]*)>\s*$/gim)].map((m) => ({ name: m[1]!, email: m[2]!, ...(ids.has(m[1]!) ? { id: ids.get(m[1]!)! } : {}) }));
  // Saves the host made on its own, merges it made, or commits made otherwise (named versions, outside).
  const kind = c.author.email === MERGE_AUTHOR.email ? 'merge' : /^Kuraa-Kind:\s*autosave\s*$/im.test(body) ? 'autosave' : 'commit';
  return { hash: c.oid, author: c.author.name, email: c.author.email, date: isoTime(c.author), subject, coAuthors, path, kind, ...(kind === 'autosave' ? { parts: partsSaid(subject) } : {}) };
}

/** The most commits a document's history lists of its file's log. */
const DOCUMENT_LOG_MOST = 200;

/** What a document's history is read from: its repository, the ref its file's history is on (its space's, or the branch's), and the changes to it not kept. */
export type DocumentHistoryHost = Pick<HostPorts, 'git' | 'refFor'> & { notKept(path: string): Promise<{ commit: string; merge: string | null }[]> };

/**
 * A document's history as the app shows it, newest first: the commits that changed its file, across its renames; the
 * versions of it named (0922); and the changes to it not kept (0072).
 */
export async function documentHistory(host: DocumentHistoryHost, path: string): Promise<CommitInfo[]> {
  // The log crosses renames, so each entry also gives the path the file had in that commit.
  // A space's file, from its space's history (0066).
  const ref = host.refFor(path);
  // The file of this name alone (0136): `a*.md` is not every file beginning with a.
  const log = await host.git.fileLog(ref, path, { max: DOCUMENT_LOG_MOST });
  const commits = log.map((c) => commitInfo(c, c.path));
  // Named versions made after the autosave took every edit (0922): empty commits, which the file's log leaves out,
  // found by the document they name (under each name it has had), each above the commit it was made on, else by date.
  const names = new Set([path, ...log.map((c) => c.path)]);
  const listed = new Set(commits.map((c) => c.hash));
  const oldest = log.length >= DOCUMENT_LOG_MOST ? commits[commits.length - 1]!.date : null;
  const trailer = new RegExp(`^${VERSION_OF_TRAILER}: (.*)$`, 'm');
  for (const c of (await host.git.log({ from: [ref], grep: `^${VERSION_OF_TRAILER}: ` })).reverse()) {
    const of = trailer.exec(c.message)?.[1]?.trim();
    const date = isoTime(c.author);
    if (listed.has(c.oid) || !of || !names.has(of) || (oldest && date < oldest)) continue;
    const parent = commits.findIndex((x) => x.hash === c.parents[0]);
    const at = parent >= 0 ? parent : commits.findIndex((x) => x.date <= date);
    commits.splice(at < 0 ? commits.length : at, 0, commitInfo(c, of));
    listed.add(c.oid);
  }
  // Changes not kept (0072): made by someone who may not change the file; in its history, to read and take up.
  for (const { commit } of await host.notKept(path)) {
    const c = await host.git.commit(commit);
    if (!c) continue;
    const [author, email, date, { subject }] = [c.author.name, c.author.email, isoTime(c.author), subjectAndBody(c.message)];
    // Put in by date, the history's own order otherwise as git gives it.
    const at = commits.findIndex((c) => c.date <= date);
    commits.splice(at < 0 ? commits.length : at, 0, { hash: commit, author, email, date, subject, coAuthors: [], path, kind: 'not-kept' });
  }
  return commits;
}
