// A set's documents' histories (0166), for its innate columns: when each was
// made and last changed, and who was credited with each, from the workspace's
// history (WorkspaceContext.history, 0125) and what is open in rooms here and not
// committed yet; for a document in no commit, its file's own times (1155). Host side; asked only for a set that shows such a column.
import type { CommitPerson, EditedDocument, WorkspaceContext, FileChange, HistoryCommit, Serial } from '@kuraa-writer/host-kit';
import type { FileHistory, Stamp } from './values.js';

/** Who a commit credits: those it names as co-authors (an automatic save names whoever changed its documents), else its author. */
const credited = (c: HistoryCommit): CommitPerson[] => (c.coAuthors.length ? c.coAuthors : [c.author]);
/** People by name, each once. */
const names = (people: CommitPerson[]): string[] => [...new Set(people.map((p) => p.name || p.email).filter(Boolean))];
/** A moment as the list keeps it: UTC, so that moments sort as written. */
const utc = (date: string): string => (Number.isNaN(Date.parse(date)) ? date : new Date(date).toISOString());

/**
 * Each document's first and last change, from the commits newest first and what each changed. A document is
 * followed back through its renames to the commit that added it; one whose adding is not in the history has, as made,
 * the oldest change found. A move is no change (1154): of itself, or of another whose links in it follow. With `people`, also everyone credited with any change of it
 * (Search's `by:`, 0203), newest first.
 */
export function historiesFrom(paths: readonly string[], log: readonly HistoryCommit[], changes: (id: string) => readonly FileChange[], o: { people?: boolean } = {}): Map<string, FileHistory> {
  const out = new Map<string, FileHistory>(paths.map((p) => [p, o.people ? { created: null, modified: null, people: [] } : { created: null, modified: null }]));
  // Where each document was, at this point in the history going back: its path then, to its path now.
  const followed = new Map<string, string>(paths.map((p) => [p, p]));
  for (const c of log) {
    if (!followed.size) break;
    let stamp: Stamp | null = null;
    const moves: [string, string][] = [];
    for (const f of changes(c.id)) {
      const now = f.to === null ? undefined : followed.get(f.to);
      if (now === undefined) continue;
      stamp ??= { date: utc(c.date), by: names(credited(c)) };
      const h = out.get(now)!;
      h.created = stamp;
      if (!f.moved) h.modified ??= stamp;
      if (h.people && !f.moved) for (const n of stamp.by) if (!h.people.includes(n)) h.people.push(n);
      followed.delete(f.to!);
      // Changed or moved: followed to where it was before; added: made here, no further back.
      if (f.from !== null) moves.push([f.from, now]);
    }
    for (const [from, now] of moves) followed.set(from, now);
  }
  // Only ever moved, as far as the history goes: last changed when it was made.
  for (const h of out.values()) h.modified ??= h.created;
  return out;
}

/** What is open and not committed yet, over what the history says: changed now, by those changing it; made now where it was not there. */
export function withEdited(histories: Map<string, FileHistory>, edited: readonly EditedDocument[], now = new Date()): Map<string, FileHistory> {
  for (const e of edited) {
    const h = histories.get(e.path);
    if (!h) continue;
    const stamp = { date: now.toISOString(), by: names(e.people) };
    h.modified = stamp;
    if (h.people) h.people = [...new Set([...stamp.by, ...h.people])];
    // One in no commit, whose file says when it was made but not by whom: by those writing it.
    if (e.before === null) h.created = h.created ? { ...h.created, by: h.created.by.length ? h.created.by : stamp.by } : stamp;
  }
  return histories;
}

/**
 * The histories of a workspace's documents, what each commit changed kept (a commit never changes). Reading what every
 * commit changed is most of a set's first showing (a second for a few hundred commits): `warm` reads it beforehand, and
 * one reading at a time, so a set asked for meanwhile waits for it rather than reading it all again.
 */
export class Histories {
  private readonly changed = new Map<string, FileChange[]>();
  /** One reading at a time. */
  private readonly reading: Serial;

  constructor(private readonly ctx: WorkspaceContext) {
    this.reading = ctx.serial();
  }

  async of(paths: readonly string[]): Promise<Map<string, FileHistory>> {
    const log = await this.known();
    const histories = historiesFrom(paths, log, (id) => this.changed.get(id) ?? []);
    await Promise.all([...histories].filter(([, h]) => !h.created).map(async ([path, h]) => {
      const times = await this.ctx.fileTimes(path);
      if (!times) return;
      h.created = { date: times.created, by: [] };
      h.modified = { date: times.modified, by: [] };
    }));
    return withEdited(histories, await this.ctx.edited());
  }

  /** What every commit changed read now, for a set to be shown soon. */
  async warm(): Promise<void> {
    await this.known();
  }

  /** The commits, what each changed read where it is not yet. */
  private async known(): Promise<readonly HistoryCommit[]> {
    // Merges left out: each change is in the commit that made it, on whichever line of work.
    const log = await this.ctx.history.log({ merges: false });
    const read = async () => {
      const todo = log.map((c) => c.id).filter((id) => !this.changed.has(id));
      if (!todo.length) return;
      const asked = await this.ctx.history.changes(todo);
      for (const id of todo) this.changed.set(id, asked[id] ?? []);
    };
    await this.reading(read);
    return log;
  }
}
