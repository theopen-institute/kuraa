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

/** A path as git takes it in a revision (`<commit>:<path>`): one line, nothing that would be read as more. */
const askable = (f: FileAt) => (COMMIT.test(f.commit) || f.commit === 'HEAD') && !!f.path && !/[\n\r]/.test(f.path) && !f.path.startsWith('/');

export function gitHistory(git: Repository): FeatureHistory {
  return {
    async log(o = {}) {
      if (o.since !== undefined && Number.isNaN(Date.parse(o.since))) throw new Error(`since: a moment, as ISO 8601 (not ${o.since})`);
      const commits = await git.log({ from: ['HEAD'], ...(o.merges === false ? { merges: 'none' as const } : {}), ...(o.since ? { since: new Date(o.since) } : {}) });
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
      const out: { [commit: string]: FileChange[] } = {};
      if (!ids.length) return out;
      const changed = await git.changesOf(ids, { renames: true });
      for (const id of ids) out[id] = (changed.get(id) ?? []).map((c) => ({ from: c.from ?? (c.old ? c.path : null), to: c.new ? c.path : null }));
      return out;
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
