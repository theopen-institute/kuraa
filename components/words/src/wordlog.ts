// Words written, by day and by person, from the workspace's history (0094),
// read through the feature contract (0125: WorkspaceContext.history, edited and
// store).
//
// Each commit that is not a merge is counted on its own: for each document it
// changed (a file whose type has prose, 0123: Markdown, R Markdown; renames
// followed), its words before and after it (kernel's wordChange): net (how
// many more) and added (words written, so a rewrite counts; a copy, its commit
// saying so, 0604, counted against what it was copied from, so only what it
// does not share with that is written, its net all of it). Merges are passed
// over: they bring together work already counted in the commits on each side,
// whichever device made them, so what was written on another device counts on
// the day it was written, whenever it arrived. Its day is the commit's own (its
// author's date, where it was made). Everyone credited on it is given all of
// it: the people named as co-authors (an automatic save names whoever changed
// the document since the last one), else its author (a commit made elsewhere,
// or by hand). What has not been committed yet (an open document typed in since
// its last save) is added for today, credited to whoever typed it.
//
// A commit never changes, so what it counts is kept (the feature's store, on
// this device) and counted once: kept by day, a day's commits under a name of
// their own, so only the days asked for are read, and only a day that gained a
// commit is written again (0136: all of them, ever, were one value, read whole
// and written whole at every new commit, though seven days are asked for).
//
// Templates (0211) are not counted: a change to a file in a templates folder, where that file is now, adds nothing. A
// document moved into one takes nothing away, and one moved out counts only what changed in it. Which folders those are
// is asked as a commit is counted, and what is kept of the commits before stays, so no day already counted changes when
// a folder becomes a templates folder.
import { wordChange } from '@kuraa-writer/feature-kit/workspace';
import type { CommitPerson, WorkspaceContext, FileAt, HistoryCommit, Json } from '@kuraa-writer/host-kit';
import { inTemplates, TEMPLATES_FOLDERS } from '@kuraa-writer/templates/contract';

/**
 * What it keeps its counts under: a day's, under `commits-YYYY-MM-DD`. 4: by day (0136); 3: kept in the feature's
 * store (0125), its documents by their type's prose (0123), all under `commits` (forgotten when met).
 */
const CACHE = 'commits';
const CACHE_VERSION = 4;
const cacheOf = (day: string) => `${CACHE}-${day}`;
type DayCache = Record<string, CommitWords | null>;

export type WordPerson = CommitPerson;

/** What one commit wrote. */
export interface CommitWords {
  /** Its day, where it was made: YYYY-MM-DD. */
  date: string;
  people: WordPerson[];
  net: number;
  added: number;
}

/** A day's words, by person (0094): net (how many more) and added (written, a rewrite counting too). */
export interface WordsDay {
  /** YYYY-MM-DD. */
  date: string;
  people: (WordPerson & { net: number; added: number })[];
}

/** The day a moment falls on where it was: YYYY-MM-DD of an ISO date with its offset; today, here, for now. */
export const dayOf = (iso?: string): string => {
  if (iso) return iso.slice(0, 10);
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Whoever a commit credits: its co-authors, else its author. */
export const creditedOn = (c: HistoryCommit): WordPerson[] => (c.coAuthors.length ? c.coAuthors : [c.author]);

export class WordLog {
  /** What is kept, by day: those read so far. */
  private readonly cache = new Map<string, DayCache>();
  private cleared = false;

  constructor(private readonly ctx: WorkspaceContext) {}

  /** What a reader reads of a file's text, by its type (0123); null for one that is not a document of prose, or is kept beside one. */
  private proseOf(path: string): ((text: string) => string) | null {
    if (this.ctx.belongsTo(path) !== null) return null;
    const type = this.ctx.typeOf(path);
    return type?.prose ? (text) => type.prose!(text) : null;
  }

  /** Whether a file is a template now, where Templates is in use. */
  private async templates(): Promise<(path: string) => boolean> {
    const folders = (await this.ctx.service(TEMPLATES_FOLDERS)?.list()) ?? [];
    return (path) => inTemplates(path, folders) !== null;
  }

  /** What is kept of a day's commits. */
  private async load(day: string): Promise<DayCache> {
    let kept = this.cache.get(day);
    if (kept) return kept;
    const v = (await this.ctx.kept(cacheOf(day)).json().catch(() => null)) as { version?: number; commits?: DayCache } | null;
    // (Read meanwhile by another asking: that one's is kept.)
    kept = this.cache.get(day) ?? (v?.version === CACHE_VERSION && v.commits ? v.commits : {});
    this.cache.set(day, kept);
    return kept;
  }

  private async save(day: string): Promise<void> {
    await this.ctx.kept(cacheOf(day)).setJson({ version: CACHE_VERSION, commits: this.cache.get(day) ?? {} } as unknown as Json);
  }

  /** What the commits not counted yet wrote, counted and kept; then what each of them wrote (none: it changed no document). */
  private async count(commits: { id: string; date: string; people: WordPerson[] }[]): Promise<CommitWords[]> {
    // What an earlier version kept, all in one: let go of (once; its days asked for are counted again).
    if (!this.cleared) {
      this.cleared = true;
      await this.ctx.kept(CACHE).remove().catch(() => undefined);
    }
    const days = new Map<string, DayCache>();
    for (const day of new Set(commits.map((c) => c.date))) days.set(day, await this.load(day));
    const counted = () => commits.flatMap((c) => days.get(c.date)![c.id] ?? []);
    const todo = commits.filter((c) => !(c.id in days.get(c.date)!));
    if (!todo.length) return counted();
    const changes = await this.ctx.history.changes(todo.map((c) => c.id));
    const template = await this.templates();
    // Every version needed, asked at once.
    const asks: FileAt[] = [];
    const plan = todo.map((c) => {
      const files = (changes[c.id] ?? []).filter((f) => !template((f.to ?? f.from)!)).map((f) => ({ ...f, proseBefore: f.from ? this.proseOf(f.from) : null, proseAfter: f.to ? this.proseOf(f.to) : null })).filter((f) => f.proseBefore || f.proseAfter);
      // A side whose type has no prose (renamed from a text file, say) counts as nothing there.
      return files.map((f) => ({
        before: f.from && f.proseBefore ? asks.push({ commit: c.id, path: f.from, before: true }) - 1 : -1,
        after: f.to && f.proseAfter ? asks.push({ commit: c.id, path: f.to }) - 1 : -1,
        proseBefore: f.proseBefore,
        proseAfter: f.proseAfter,
        // A copy (0604): what it was copied from, as it was in the commit, to count it against.
        ...(() => {
          const prose = f.copiedFrom && f.proseAfter ? this.proseOf(f.copiedFrom) : null;
          return prose ? { source: asks.push({ commit: c.id, path: f.copiedFrom! }) - 1, proseSource: prose } : { source: -1, proseSource: null };
        })(),
      }));
    });
    const texts = asks.length ? await this.ctx.history.read(asks) : [];
    todo.forEach((c, i) => {
      let net = 0;
      let added = 0;
      for (const f of plan[i]!) {
        const was = f.before >= 0 ? texts[f.before] ?? null : null;
        const now = f.after >= 0 ? texts[f.after] ?? null : null;
        const w = wordChange(was === null ? null : f.proseBefore!(was), now === null ? null : f.proseAfter!(now));
        const source = f.source >= 0 ? texts[f.source] ?? null : null;
        net += w.net;
        added += source !== null && now !== null ? wordChange(f.proseSource!(source), f.proseAfter!(now)).added : w.added;
      }
      days.get(c.date)![c.id] = plan[i]!.length ? { date: c.date, people: c.people, net, added } : null;
    });
    for (const day of new Set(todo.map((c) => c.date))) await this.save(day).catch(() => undefined);
    return counted();
  }

  /**
   * The words written each day from `since` (YYYY-MM-DD), by person, newest
   * day first: every commit on the branch that is not a merge, and what is not
   * committed yet.
   */
  async days(since: string): Promise<WordsDay[]> {
    // A day's slack: a commit's own date may be behind this host's clock.
    const from = new Date(`${since}T00:00:00Z`);
    from.setUTCDate(from.getUTCDate() - 1);
    const commits = (await this.ctx.history.log({ since: from.toISOString(), merges: false }))
      .map((c) => ({ id: c.id, date: dayOf(c.date), people: creditedOn(c) }))
      .filter((c) => c.date >= since);
    const counted: CommitWords[] = await this.count(commits);
    const today = dayOf();
    const template = await this.templates();
    for (const e of await this.ctx.edited()) {
      const prose = template(e.path) ? null : this.proseOf(e.path);
      if (!prose) continue;
      const w = wordChange(e.before === null ? null : prose(e.before), prose(e.after));
      if ((w.net || w.added) && today >= since) counted.push({ date: today, people: e.people, ...w });
    }
    // Everyone credited is given all of it.
    const byDay = new Map<string, Map<string, WordPerson & { net: number; added: number }>>();
    for (const c of counted) {
      const day = byDay.get(c.date) ?? new Map();
      byDay.set(c.date, day);
      const seen = new Set<string>();
      for (const p of c.people) {
        const key = (p.email || p.name).toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        const was = day.get(key) ?? { name: p.name, email: p.email, net: 0, added: 0 };
        was.net += c.net;
        was.added += c.added;
        day.set(key, was);
      }
    }
    return [...byDay].sort(([a], [b]) => b.localeCompare(a)).map(([date, people]) => ({ date, people: [...people.values()].sort((a, b) => b.added - a.added) }));
  }
}
