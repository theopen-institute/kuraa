// A Khaani project's words, from the workspace's history (0570, the dashboard's figures), as Word counts counts a
// workspace's (0094, 0125): each commit that is not a merge counted on its own, for each document of prose it changed in
// the project's folder, its words before and after (the kernel's `wordChange`): net (how many more) and added (written, so
// a rewrite counts; a copy, its commit saying so, 0604, counted against what it was copied from, so only what it does
// not share with that is written, its net all of it). A document moved into the folder counts as words it gained, one moved out as words it lost, so the
// days add up to what the folder holds. Its day is the commit's own (where it was made). What is not committed yet (a
// document typed in since its last save) is added for today. Everyone's words: the project's, not a person's.
//
// A commit never changes, so what each wrote in a folder is kept (the feature's store, on this device), counted once.
import { dayString } from '@kuraa-writer/feature-kit';
import { proseWords, wordChange } from '@kuraa-writer/feature-kit/workspace';
import type { FileAt, FileChange, Json, WorkspaceContext } from '@kuraa-writer/host-kit';
import type { ProjectWordsDay } from './words.js';

/** What a commit wrote in a folder: its day, net and added; 0 for one that changed no document of prose there. */
type Counted = [date: string, net: number, added: number] | 0;
const VERSION = 1;
/** How many versions are read at once, the first time a long history is counted. */
const BATCH = 400;

/** A folder's name as a kept file's (KEPT_NAME: lowercase, digits and dashes): a hash of it, and its length. */
function keptName(folder: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < folder.length; i++) h = Math.imul(h ^ folder.charCodeAt(i), 0x01000193) >>> 0;
  return `words/f${h.toString(36)}-${folder.length.toString(36)}`;
}

export class ProjectWords {
  private readonly counted = new Map<string, Record<string, Counted>>();
  private readonly one: <T>(run: () => Promise<T>) => Promise<T>;

  constructor(
    private readonly ctx: WorkspaceContext,
    /** What each of some commits changed (kept: the dashboard's last changes ask for the same). */
    private readonly changesOf: (ids: readonly string[]) => Promise<(id: string) => FileChange[]>,
  ) {
    this.one = ctx.serial();
  }

  /** What a reader reads of a file's text, by its type (0123); null for one that is not a document of prose, or is kept beside one. */
  private proseOf(path: string): ((text: string) => string) | null {
    if (this.ctx.belongsTo(path) !== null) return null;
    const type = this.ctx.typeOf(path);
    return type?.prose ? (text) => type.prose!(text) : null;
  }

  private async load(folder: string): Promise<Record<string, Counted>> {
    const had = this.counted.get(folder);
    if (had) return had;
    const v = (await this.ctx.kept(keptName(folder)).json().catch(() => null)) as { version?: number; folder?: string; commits?: Record<string, Counted> } | null;
    const commits = v?.version === VERSION && v.folder === folder && v.commits ? v.commits : {};
    this.counted.set(folder, commits);
    return commits;
  }

  /** The words in a folder's documents of prose now, and those written in them each day, oldest first. */
  of(folder: string): Promise<{ total: number; days: ProjectWordsDay[] }> {
    return this.one(async () => {
      const within = (p: string | null): p is string => p !== null && (!folder || p.startsWith(`${folder}/`));
      // The words there are now: each document as it is open, else as saved.
      let total = 0;
      for (const p of (await this.ctx.list()).filter(within)) {
        if (!this.proseOf(p)) continue;
        const t = (await this.ctx.live(p)) ?? (await this.ctx.read(p, { maxBytes: 4_000_000 }));
        if (t !== null) total += proseWords(this.ctx.typeOf(p), t) ?? 0;
      }
      const counted = await this.load(folder);
      // No history (a folder that is no repository): the words there are, and what is typed.
      const log = await this.ctx.history.log({ merges: false }).catch(() => []);
      const todo = log.filter((c) => !(c.id in counted));
      if (todo.length) {
        const changes = await this.changesOf(todo.map((c) => c.id));
        const asks: FileAt[] = [];
        const plan = todo.map((c) =>
          changes(c.id)
            .map((f) => ({ before: within(f.from) ? this.proseOf(f.from) : null, after: within(f.to) ? this.proseOf(f.to) : null, f }))
            .filter((x) => x.before || x.after)
            .map(({ before, after, f }) => {
              // A copy (0604): what it was copied from, as it was in the commit, to count it against.
              const source = f.copiedFrom && after ? this.proseOf(f.copiedFrom) : null;
              return {
                before,
                after,
                was: before ? asks.push({ commit: c.id, path: f.from!, before: true }) - 1 : -1,
                now: after ? asks.push({ commit: c.id, path: f.to! }) - 1 : -1,
                source,
                copied: source ? asks.push({ commit: c.id, path: f.copiedFrom! }) - 1 : -1,
              };
            }),
        );
        const texts: (string | null)[] = [];
        for (let i = 0; i < asks.length; i += BATCH) texts.push(...(await this.ctx.history.read(asks.slice(i, i + BATCH))));
        todo.forEach((c, i) => {
          let net = 0;
          let added = 0;
          for (const f of plan[i]!) {
            const was = f.was >= 0 ? (texts[f.was] ?? null) : null;
            const now = f.now >= 0 ? (texts[f.now] ?? null) : null;
            const w = wordChange(was === null ? null : f.before!(was), now === null ? null : f.after!(now));
            const copied = f.copied >= 0 ? (texts[f.copied] ?? null) : null;
            net += w.net;
            added += copied !== null && now !== null ? wordChange(f.source!(copied), f.after!(now)).added : w.added;
          }
          counted[c.id] = plan[i]!.length ? [c.date.slice(0, 10), net, added] : 0;
        });
        await this.ctx.kept(keptName(folder)).setJson({ version: VERSION, folder, commits: counted } as unknown as Json).catch(() => undefined);
      }
      const byDay = new Map<string, ProjectWordsDay>();
      const add = (date: string, net: number, added: number) => {
        const d = byDay.get(date) ?? { date, net: 0, added: 0 };
        d.net += net;
        d.added += added;
        byDay.set(date, d);
      };
      const onBranch = new Set(log.map((c) => c.id));
      for (const [id, c] of Object.entries(counted)) if (c && onBranch.has(id)) add(c[0], c[1], c[2]);
      // What is typed and not committed yet: today's.
      const today = dayString(new Date());
      for (const e of await this.ctx.edited().catch(() => [])) {
        const prose = within(e.path) ? this.proseOf(e.path) : null;
        if (!prose) continue;
        const w = wordChange(e.before === null ? null : prose(e.before), prose(e.after));
        if (w.net || w.added) add(today, w.net, w.added);
      }
      return { total, days: [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date)) };
    });
  }
}
