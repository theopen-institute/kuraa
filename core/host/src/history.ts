// The workspace's history as features read it (WorkspaceContext.history, 0125):
// the commits on the branch checked out, what each changed, and files as they
// were, read from git all at once where many are asked. Read only.
import { isUtf8 } from 'node:buffer';
import type { CommitPerson, FeatureHistory, FileAt, FileChange, HistoryCommit } from '@kuraa-writer/host-kit';
import { isoTime, type Repository } from './repository.js';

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
 * A file made as a copy of another (0604), in its commit's trailers, as a move is (`Kuraa-Moved`, merging.ts): the file
 * copied and the copy, each as JSON. What reads the history counts the copy against it, not as all new.
 */
export const COPIED_TRAILER = 'Kuraa-Copied';
export const copiedTrailer = (from: string, to: string): string => `${COPIED_TRAILER}: ${JSON.stringify(from)} ${JSON.stringify(to)}`;
const COPIED = new RegExp(String.raw`^${COPIED_TRAILER}: ("(?:[^"\\]|\\.)*") ("(?:[^"\\]|\\.)*")\s*$`, 'gm');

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
const memos = new WeakMap<Repository, { known: Map<string, FileChange[]>; reading: Promise<unknown> }>();
function memoOf(git: Repository) {
  let m = memos.get(git);
  if (!m) memos.set(git, (m = { known: new Map(), reading: Promise.resolve() }));
  return m;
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
      const commits = await git.log({ from: ['HEAD'], max, ...(o.merges === false ? { merges: 'none' as const } : {}), ...(o.since ? { since: new Date(o.since) } : {}) });
      return commits.map((c): HistoryCommit => ({
        id: c.oid,
        date: isoTime(c.author),
        author: { name: c.author.name || c.author.email, email: c.author.email },
        coAuthors: coAuthors(c.message),
        merge: c.parents.length > 1,
      }));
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
        // The copies each commit that added a file says it made (0604): only those commits' messages read.
        const adding = todo.filter((id) => (changed.get(id) ?? []).some((c) => c.new && !c.old && !c.from));
        const copies = new Map<string, Map<string, string>>();
        if (adding.length) for (const c of await git.commits(adding)) copies.set(c.oid, copiesIn(c.message));
        for (const id of todo) {
          m.known.set(id, (changed.get(id) ?? []).map((c): FileChange => {
            const change: FileChange = { from: c.from ?? (c.old ? c.path : null), to: c.new ? c.path : null };
            const copiedFrom = change.from === null && change.to !== null ? copies.get(id)?.get(change.to) : undefined;
            return copiedFrom ? { ...change, copiedFrom } : change;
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
