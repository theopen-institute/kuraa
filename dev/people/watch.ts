// What must be true of the people sim's world (dev/people), looked at from outside the app: in the files each device
// keeps, on each page, and in what each host says. Every sentence typed has a mark of its own (words.ts), kept in a
// ledger from the keys to the files: so work lost, doubled or never written is told from work taken out.
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { marksIn, pick, type Rng } from './words.js';

/** A workspace as a device keeps it. */
export interface Kept {
  /** The device, and whose it is. */
  who: string;
  person: string;
  name: string;
  path: string;
}
interface Line {
  mark: string;
  who: string;
  at: number;
  path: string | null;
  state: 'written' | 'removed' | 'unsure';
  /** The workspace it is in: known once it is in the files of the device it was typed on. */
  workspace?: string;
  /** The workspace the page was at as it was typed. */
  typedIn?: string;
  seen?: number;
  /** Who took it out, and when. */
  by?: string;
  late?: boolean;
  /** When it was first missed. */
  missed?: number;
  /** Said already. */
  told?: boolean;
  /** Said in a comment, beside the document `path` and not in it. */
  comment?: boolean;
}
export interface Finding {
  n: number;
  kind: string;
  who: string;
  what: string;
  day: number;
  t: string;
  times: number;
  evidence?: string[];
  more?: Record<string, unknown>;
}
/** Who may read a workspace, or a folder of it that only some read, and since when: each change after the one before. */
interface Audience {
  workspace: string;
  folder: string | null;
  past: { at: number; who: Set<string> }[];
}
/** A change of who reads what takes a while to be known everywhere: what is written meanwhile may go either way. */
const GRACE = 120_000;
interface Found {
  kind: string;
  who: string;
  what: string;
  more?: Record<string, unknown>;
}
interface Glance {
  open: boolean;
  frozen?: boolean;
  status?: string | null;
  workspace?: string | null;
  path?: string | null;
  alerts?: string[];
  marks?: string[] | null;
  errors: string[];
  failed: string[];
}
interface Said {
  ok: boolean;
  ms: number;
  nothing?: boolean;
  wrote?: string[];
  removed?: string[];
  unsure?: string[];
  path?: string | null;
  workspace?: string;
}

/** A workspace's files, as people have them: not git's, nor Kuraa's own folder. */
function filesOf(root: string): Map<string, string> {
  const files = new Map<string, string>();
  const walk = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.name === '.git' || e.name === '.kuraa' || /\.tmp$/.test(e.name)) continue;
      const at = join(dir, e.name);
      if (e.isDirectory()) walk(at);
      else {
        try {
          files.set(relative(root, at), readFileSync(at, 'utf8'));
        } catch {
          // Moved as it was read.
        }
      }
    }
  };
  if (existsSync(root)) walk(root);
  return files;
}
/** What people wrote in a file: a document's text; of a comment's file, what was said, not the passage it quotes. */
function written(path: string, text: string): string {
  if (!path.endsWith('.jsonld')) return oneOfConflicts(text);
  return [...text.matchAll(/"value":\s*"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]).join('\n');
}
/** A conflict kept in the document (both versions, and what was there before), to be chosen between: what it says more than once, once. */
function oneOfConflicts(text: string): string {
  return text.replace(/^(:{4,}) \{\.conflict\}\n[\s\S]*?^\1$/gm, (kept) => [...new Set(marksIn(kept))].map((m) => `(ref ${m})`).join(' '));
}
/** The document a file is, or is beside: a comment's, kept in the document's `.annotations` folder. */
const documentOf = (path: string) => path.replace(/\.annotations\/.*$/s, '');
/** Said by a page's console or on the page, and right or of no use here: said again each day, it hides the rest. */
const EXPECTED = [
  // WebKit's own, on any page that asks before a click.
  /Notification prompting can only be done from a user gesture/,
  // yjs's, where an editor is taken away twice: nothing is left listening either way.
  /\[yjs\] Tried to remove event handler that doesn't exist/,
  // True here: an episode a day has more people come and go in a day than others have in months.
  /^\W*Health\s*\d+ changes to this workspace’s people, devices and permissions/,
];
const short = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 8);
/** What was said, without what changes each time it is: two of one kind are one finding, counted. */
const gist = (s: string) => s.replace(/[0-9a-f]{8,}/gi, '#').replace(/untitled-[^\s/]+/g, 'untitled').replace(/ref \S+/g, 'ref').replace(/“[^”]*”/g, '“”').replace(/[\w./ -]+\.(md|jsonld)\b/g, 'file').replace(/\d+/g, '0').slice(0, 220);

export class Watch {
  private readonly lines = new Map<string, Line>();
  private readonly findings = new Map<string, Finding>();
  private readonly acts = new Map<string, { done: number; nothing: number; failed: number; ms: number[] }>();
  private readonly evenings: { day: number; seconds: number | null; all: boolean }[] = [];
  private readonly episodes: { day: number; name: string; whole: boolean }[] = [];
  private readonly joins: { who: string; what: string; ms: number }[] = [];
  private readonly crashes = new Map<string, number>();
  /** Since when something has been so on someone's page, by what it is. */
  private readonly since = new Map<string, number>();
  /** The documents there twice, each with all its copies' paths: three of one are one finding, not three pairs. */
  private readonly families: { workspace: string; paths: Set<string> }[] = [];
  private readonly audiences: Audience[] = [];
  /** Who may only read a workspace: `<person>|<workspace>`. */
  private readonly onlyRead = new Set<string>();
  private looks = 0;
  private readonly read = new Map<object, number>();

  /** `personOf`: whose a device is. */
  constructor(private readonly out: string, private readonly personOf: (who: string) => string) {
    mkdirSync(join(out, 'evidence'), { recursive: true });
  }

  /** From now on, these read it: people, and servers where they can. */
  readBy(workspace: string, folder: string | null, who: Iterable<string>): void {
    let a = this.audiences.find((x) => x.workspace === workspace && x.folder === folder);
    if (!a) this.audiences.push((a = { workspace, folder, past: [] }));
    a.past.push({ at: Date.now(), who: new Set(who) });
  }
  readersOf(workspace: string, folder: string | null = null): Set<string> {
    return new Set(this.audiences.find((x) => x.workspace === workspace && x.folder === folder)?.past.at(-1)!.who);
  }
  /** Whether someone has been out of it once: what they wrote there while out is not kept, and they are told. */
  private wasOut(person: string, workspace: string): boolean {
    const past = this.audiences.find((x) => x.workspace === workspace && x.folder === null)?.past ?? [];
    const first = past.findIndex((p) => p.who.has(person));
    return first >= 0 && past.slice(first).some((p) => !p.who.has(person));
  }
  knows(workspace: string): boolean {
    return this.audiences.some((x) => x.workspace === workspace && x.folder === null);
  }
  foldersIn(workspace: string): string[] {
    return this.folders(workspace).map((x) => x.folder!);
  }
  mayOnlyRead(person: string, workspace: string): void {
    this.onlyRead.add(`${person}|${workspace}`);
  }
  private folders(workspace: string): Audience[] {
    return this.audiences.filter((x) => x.workspace === workspace && x.folder !== null);
  }
  private audienceOf(workspace: string | undefined, path: string | null): Audience | undefined {
    return this.audiences.find((x) => x.workspace === workspace && x.folder !== null && !!path?.startsWith(`${x.folder}/`)) ?? this.audiences.find((x) => x.workspace === workspace && x.folder === null);
  }
  /** Whether someone was to read what was written then: at any time since, or up to a moment before. */
  private mayHave(person: string, l: Line): boolean {
    if (this.personOf(l.who) === person) return true;
    const a = this.audienceOf(l.workspace ?? l.typedIn, l.path);
    return !a || a.past.some((x, i) => x.who.has(person) && (a.past[i + 1]?.at ?? Infinity) + GRACE >= l.at);
  }
  /** Whether what they wrote then was theirs to write there: with a moment on either side, neither yes nor no. */
  private wrote(l: Line): 'yes' | 'no' | 'as it changed' {
    const a = this.audienceOf(l.workspace ?? l.typedIn, l.path);
    if (!a) return 'yes';
    const p = this.personOf(l.who);
    const has = (t: number) => !!a.past.findLast((x) => x.at <= t)?.who.has(p);
    const [before, then, after] = [has(l.at - GRACE), has(l.at), has(l.at + GRACE)];
    if (before === then && then === after) return then ? 'yes' : 'no';
    return 'as it changed';
  }

  /** `beside`: what was said in the comments of a document it deleted, which go with it (commentsOn). */
  did(who: string, what: string, s: Said, beside: string[] = []): void {
    const a = this.acts.get(`${who} ${what}`) ?? { done: 0, nothing: 0, failed: 0, ms: [] };
    this.acts.set(`${who} ${what}`, a);
    if (s.nothing) a.nothing++;
    else if (s.ok) {
      a.done++;
      a.ms.push(s.ms);
    } else a.failed++;
    const now = Date.now();
    const comment = what === 'comment' || what === 'answer';
    const line = { who, at: now, path: s.path ?? null, typedIn: s.workspace };
    // Written where they are out already: theirs alone, and no one else's to have.
    for (const mark of s.wrote ?? []) {
      const l: Line = { ...line, mark, state: 'written', comment };
      this.lines.set(mark, Object.assign(l, this.wrote(l) === 'no' ? { state: 'unsure' } : {}));
    }
    for (const mark of s.unsure ?? []) this.lines.set(mark, { ...line, mark, state: 'unsure' });
    // One said a moment ago is in no file yet: known by the document it was said on.
    const saidOn = what === 'bin' && s.removed ? [...this.lines.values()].filter((l) => l.comment && l.path === s.path).map((l) => l.mark) : [];
    for (const mark of [...(s.removed ?? []), ...(s.removed ? [...beside, ...saidOn] : [])]) {
      const l = this.lines.get(mark);
      if (l) Object.assign(l, { state: 'removed', by: who });
    }
  }

  /** What was said in comments, in anyone's copy, by the document they are on. */
  commentsOn(kept: Kept[]): Map<string, string[]> {
    const got = new Map<string, string[]>();
    for (const k of kept) for (const [path, text] of filesOf(k.path)) {
      if (documentOf(path) !== path) got.set(documentOf(path), [...(got.get(documentOf(path)) ?? []), ...marksIn(written(path, text))]);
    }
    return got;
  }

  /** A device gone with no warning: what was typed on it in the seconds before may not have been written. */
  crashed(who: string): void {
    this.crashes.set(who, Date.now());
  }

  /** A finding, or null where it was said before (counted then). */
  finding(kind: string, who: string, what: string, day: number, more?: Record<string, unknown>): Finding | null {
    const key = `${kind} ${gist(what)}`;
    const was = this.findings.get(key);
    if (was) {
      was.times++;
      // Each time it is met is kept, with what is particular to it: the first may be the sim's mistake, and a later one not.
      appendFileSync(join(this.out, 'again.jsonl'), `${JSON.stringify({ n: was.n, t: new Date().toISOString(), day, kind, who, what: what.slice(0, 500), more })}\n`);
      return null;
    }
    const f: Finding = { n: this.findings.size + 1, kind, who, what, day, t: new Date().toISOString(), times: 1, more };
    this.findings.set(key, f);
    return f;
  }
  evidence(f: Finding, pictures: string[], world: unknown): void {
    f.evidence = pictures;
    appendFileSync(join(this.out, 'findings.jsonl'), `${JSON.stringify({ ...f, world })}\n`);
  }

  /** True once `key` has been so for `ms` without a break; said once, until it stops being so. */
  private lasted(key: string, so: boolean, ms: number): boolean {
    if (!so) {
      this.since.delete(key);
      return false;
    }
    const t = this.since.get(key) ?? Date.now();
    this.since.set(key, t);
    if (t === Infinity || Date.now() - t < ms) return false;
    this.since.set(key, Infinity);
    return true;
  }

  /** A page, looked at every few seconds: `wellFor` is how long its device has been on, awake and on a network. */
  glanced(who: string, g: Glance, kept: Kept[], wellFor: number): Found[] {
    const got: Found[] = [];
    for (const e of g.errors) if (!EXPECTED.some((x) => x.test(e))) got.push({ kind: 'page-error', who, what: e });
    for (const f of g.failed) got.push({ kind: 'server-error', who, what: f });
    if (this.lasted(`${who} frozen`, !!g.frozen, 20_000)) got.push({ kind: 'page-frozen', who, what: 'its page has not answered for 20 seconds' });
    if (!g.open || g.frozen) return got;
    // Well for a minute, and the page still says otherwise.
    const status = g.status ?? '';
    if (this.lasted(`${who} status`, wellFor > 60_000 && !!status && !/^(Connected|Saved|Synced)/i.test(status), 60_000)) got.push({ kind: 'not-connected', who, what: `its device on and on a network for ${Math.round(wellFor / 1000)} s, its page says “${status}”` });
    const wasOut = !!g.workspace && this.wasOut(this.personOf(who), g.workspace);
    const alerts = (g.alerts ?? []).filter((a) => !EXPECTED.some((x) => x.test(a)) && !(wasOut && /were not kept/.test(a)));
    // One no longer there begins again when it comes back: two short ones are not one that stayed.
    const there = new Set(alerts.map((a) => `${who} alert ${gist(a)}`));
    for (const key of this.since.keys()) if (key.startsWith(`${who} alert `) && !there.has(key)) this.since.delete(key);
    for (const a of alerts) if (this.lasted(`${who} alert ${gist(a)}`, wellFor > 30_000, 20_000)) got.push({ kind: 'alert', who, what: `its page has said for 20 seconds: “${a.slice(0, 300)}”` });
    // The page against its own device's file: what is on one and not the other, for long.
    const at = g.path && kept.find((k) => k.who === who && k.name === g.workspace);
    // Of the document open now, and no other: gone from it, that one's time is over.
    for (const key of this.since.keys()) if (key.startsWith(`${who} page `) && key !== `${who} page ${g.workspace}/${g.path}`) this.since.delete(key);
    if (at && g.marks) {
      const file = join(at.path, g.path!);
      if (existsSync(file)) {
        const inFile = new Set(marksIn(readFileSync(file, 'utf8')));
        const onPage = new Set(g.marks);
        const missing = [...inFile].filter((m) => !onPage.has(m));
        // Written by one device of those in the document together, the others' copies following: in no one's, not in this one's.
        const extra = [...onPage].filter((m) => !inFile.has(m));
        const nowhere = extra.length ? extra.filter((m) => !this.holds(kept.filter((k) => k.name === g.workspace), m)) : [];
        if (this.lasted(`${who} page ${g.workspace}/${g.path}`, wellFor > 60_000 && missing.length + nowhere.length > 0, 120_000)) got.push({ kind: 'page-differs', who, what: `${g.path} has for two minutes differed: ${missing.length} sentences of its device's file missing from the page, ${nowhere.length} on the page and in no one's file`, more: { missing, nowhere, workspace: g.workspace } });
      }
    }
    return got;
  }

  /** What its host said that sounds like trouble, since last asked. */
  hostSaid(who: string, lines: string[], run: object | null): Found[] {
    if (!run) return [];
    const from = this.read.get(run) ?? 0;
    this.read.set(run, lines.length);
    return lines.slice(from).filter((l) => /\b(uncaught|unhandled|TypeError|RangeError|ReferenceError|assert|corrupt|damaged|fatal|panic|ENOENT|EEXIST|out of memory)\b/i.test(l))
      // A file renamed by a sync as it was looked at for an id: passed over by the app, as it should be.
      .filter((l) => !l.includes('an id of its own: ENOENT')).map((l) => ({ kind: 'host-said', who, what: l.slice(0, 400) }));
  }

  /**
   * What was typed is in someone's files before long. Not always first in those of the device it was typed on: of
   * those in a document together one writes it, and the others' copies follow.
   */
  kept(kept: Kept[], on: (who: string) => boolean): Found[] {
    const waiting = [...this.lines.values()].filter((l) => l.state === 'written' && !l.seen);
    if (!waiting.length) return [];
    const got: Found[] = [];
    for (const who of new Set(waiting.map((l) => l.who))) {
      if (!on(who)) continue;
      const in_ = new Map<string, string>();
      const theirs = new Set(kept.filter((x) => x.who === who).map((x) => x.name));
      for (const k of kept.filter((x) => theirs.has(x.name))) for (const [path, text] of filesOf(k.path)) for (const m of marksIn(written(path, text))) in_.set(m, k.name);
      for (const l of waiting.filter((x) => x.who === who)) {
        const w = in_.get(l.mark);
        if (w) {
          Object.assign(l, { workspace: w, seen: Date.now() });
          if (this.onlyRead.has(`${this.personOf(who)}|${w}`) && !l.comment) got.push({ kind: 'wrote-only-reading', who, what: `may only read ${w}, and what they typed is in its files (${l.path ?? '?'})`, more: { mark: l.mark } });
        }
        else if (Date.now() - l.at > 120_000 && !l.late) {
          // In a workspace they have left since, it is in no copy of theirs looked at above: in anyone's, it was written.
          const at = kept.find((k) => this.holds([k], l.mark));
          if (at) {
            Object.assign(l, { workspace: at.name, seen: Date.now() });
            continue;
          }
          // Looked for again half a minute on: a Kuraa just started has not said yet which workspaces it has.
          if (Date.now() - (l.missed ??= Date.now()) < 30_000) continue;
          // Said once; the evening still reckons it, as it may come yet.
          l.late = true;
          const crash = this.crashes.get(who) ?? 0;
          // Typed in the seconds before its device was gone: said apart, as how much a crash costs.
          const near = crash >= l.at - 1_000 && crash - l.at < 10_000;
          got.push({ kind: near ? 'lost-in-a-crash' : 'never-written', who, what: `a sentence typed ${near ? `${Math.round((crash - l.at) / 100) / 10} s before its device crashed` : 'and shown on the page'} is in no one's files two minutes later (${l.path ?? 'no document'})`, more: { mark: l.mark } });
        }
      }
    }
    return got;
  }

  /** Documents there twice: two files of one document's id, or with much the same sentences (three and more), for a minute and a half. */
  twice(kept: Kept[]): Found[] {
    if (this.looks++ % 6) return [];
    const got: Found[] = [];
    for (const k of kept) {
      const docs = [...filesOf(k.path)].filter(([p]) => p.endsWith('.md')).map(([path, text]) => ({ path, id: /^kuraa-document-id: *"?(\w+)/m.exec(text)?.[1], marks: new Set(marksIn(text)) }));
      for (const [i, a] of docs.entries()) for (const b of docs.slice(i + 1)) {
        const shared = [...a.marks].filter((m) => b.marks.has(m)).length;
        const pair = `${k.name}|${[a.path, b.path].sort().join('|')}`;
        const so = (!!a.id && a.id === b.id) || shared >= 3;
        if (!this.lasted(`${k.who} twice ${pair}`, so, 90_000)) continue;
        const family = this.families.find((f) => f.workspace === k.name && (f.paths.has(a.path) || f.paths.has(b.path)));
        if (family) {
          family.paths.add(a.path).add(b.path);
          continue;
        }
        this.families.push({ workspace: k.name, paths: new Set([a.path, b.path]) });
        got.push({ kind: 'document-twice', who: k.who, what: `${a.path} and ${b.path} in ${k.name} are one document: ${a.id && a.id === b.id ? `the same id (${a.id}), ` : ''}${shared} sentences in both`, more: { workspace: k.name, paths: [a.path, b.path] } });
      }
    }
    return got;
  }

  /**
   * Where the devices of a workspace do not have the same files: of a folder only some read, theirs alone, and no one
   * else's have any of it, but for who read it once: they keep what they had (0072), and what came after is looked for
   * in all they have (notFor).
   */
  differs(kept: Kept[]): string[] {
    const got: string[] = [];
    for (const name of new Set(kept.map((k) => k.name))) {
      const all = kept.filter((k) => k.name === name).map((k) => ({ who: k.who, person: k.person, files: filesOf(k.path) }));
      const folders = this.folders(name).map((f) => ({ folder: f.folder!, readers: f.past.at(-1)!.who, once: new Set(f.past.flatMap((x) => [...x.who])) }));
      const inside = (path: string) => folders.find((f) => path.startsWith(`${f.folder}/`));
      // The empty file that keeps a folder says nothing to anyone.
      const theirs = (path: string) => !path.endsWith('.gitkeep');
      for (const part of [null, ...folders]) {
        const [first, ...rest] = all.filter((c) => !part || part.readers.has(c.person));
        for (const other of rest) for (const path of new Set([...first!.files.keys(), ...other.files.keys()])) {
          if (inside(path) !== (part ?? undefined) || !theirs(path)) continue;
          const a = first!.files.get(path);
          const b = other.files.get(path);
          if (a !== b) got.push(`${name}/${path}: ${a === undefined ? `not on ${first!.who}'s` : b === undefined ? `not on ${other.who}'s` : `${first!.who}'s ${short(a)}, ${other.who}'s ${short(b)}`}`);
        }
        if (part) for (const c of all.filter((x) => !part.once.has(x.person))) for (const path of c.files.keys()) if (inside(path) === part && theirs(path)) got.push(`${name}/${path}: on ${c.who}'s, who may not read it`);
      }
    }
    return got;
  }

  /**
   * Every sentence written and not taken out is in every copy of those who are to have it, once. `away`: the copies of
   * devices that are off, which may hold what has not come yet, and are not looked at themselves.
   */
  reckon(kept: Kept[], away: Kept[] = []): Found[] {
    const got: Found[] = [];
    for (const name of new Set(kept.map((k) => k.name))) {
      const copies = kept.filter((k) => k.name === name).map((k) => ({ who: k.who, person: k.person, files: filesOf(k.path) }));
      const elsewhere = new Set(away.filter((k) => k.name === name).flatMap((k) => [...filesOf(k.path)].flatMap(([path, text]) => marksIn(written(path, text)))));
      for (const c of copies) {
        const where = new Map<string, string[]>();
        for (const [path, text] of c.files) for (const m of marksIn(written(path, text))) where.set(m, [...(where.get(m) ?? []), path]);
        const all = [...c.files.values()].join('\n');
        for (const l of this.lines.values()) {
          if (l.workspace !== name || l.told) continue;
          const at = where.get(l.mark) ?? [];
          if (l.state === 'written' && !at.length) {
            if (elsewhere.has(l.mark) || !this.audienceOf(name, l.path)?.past.at(-1)!.who.has(c.person)) continue;
            l.told = true;
            // Written as they were being taken out, or let in: whether it was taken is the app's to say, and seldom. In
            // a copy still, theirs say, it is not lost: what was not committed as they went is theirs to keep.
            if (this.wrote(l) !== 'yes') {
              if (copies.some((x) => [...x.files].some(([path, text]) => marksIn(written(path, text)).includes(l.mark)))) continue;
              got.push({ kind: 'written-as-readers-changed', who: l.who, what: `is not in ${c.who}'s copy of ${name}: a sentence ${l.who} wrote as who reads it changed (${l.path ?? '?'})`, more: { mark: l.mark } });
              continue;
            }
            // Its letters there with others between: two people typed at one place (a known limit of live editing).
            const garbled = new RegExp([...l.mark].join('.{0,8}?')).test(all);
            got.push({ kind: garbled ? 'sentence-garbled' : 'sentence-lost', who: l.who, what: `${garbled ? 'another’s words are among the letters of' : 'nobody took out, and it is gone from'} ${c.who}'s copy of ${name}: a sentence ${l.who} wrote (${l.path ?? '?'})`, more: { mark: l.mark, written: new Date(l.at).toISOString() } });
          } else if (at.length > 1) {
            l.told = true;
            // Of a whole document there twice, said already as that.
            const docs = new Set(at.map(documentOf));
            if (docs.size > 1 && this.families.some((f) => f.workspace === name && [...docs].every((d) => f.paths.has(d)))) continue;
            got.push({ kind: 'sentence-doubled', who: l.who, what: `${at.length} times in ${c.who}'s copy of ${name}: a sentence ${l.who} wrote once (${[...new Set(at)].join(', ')})`, more: { mark: l.mark } });
          }
        }
      }
    }
    return got;
  }

  /** A sentence of a document's text: a comment's words are no part of what a search looks through. */
  someMark(r: Rng, kept: Kept[]): { mark: string; who: string; workspace: string } | null {
    const ls = [...this.lines.values()].filter((l) => l.state === 'written' && l.workspace && !l.told && !l.comment && Date.now() - l.at > 60_000);
    if (!ls.length) return null;
    const l = pick(r, ls);
    // Only a device whose page is at that workspace would find it: its writer's, most often.
    return kept.some((k) => k.who === l.who && k.name === l.workspace) ? { mark: l.mark, who: l.who, workspace: l.workspace! } : null;
  }

  /** What someone is never to have: every sentence written where they were no reader, or were no more. */
  notFor(person: string): string[] {
    return [...this.lines.values()].filter((l) => !this.mayHave(person, l)).map((l) => l.mark);
  }
  about(mark: string): string {
    const l = this.lines.get(mark);
    return l ? `${l.who} wrote it at ${new Date(l.at).toISOString().slice(11, 19)} in ${l.workspace ?? l.typedIn ?? '?'}/${l.path ?? '?'}` : 'of no one';
  }

  /** What is in one copy of a workspace and not in another's, of what its person is to have: `asOf`, only what was written by then. */
  lacks(from: Kept, to: Kept, asOf: number): string[] {
    const has = new Set([...filesOf(to.path).values()].flatMap(marksIn));
    return [...filesOf(from.path).values()].flatMap(marksIn).filter((m) => {
      const l = this.lines.get(m);
      return !has.has(m) && l?.state === 'written' && l.at <= asOf && !!this.audienceOf(from.name, l.path)?.past.at(-1)!.who.has(to.person);
    });
  }

  /** Whether a sentence is anywhere in these copies. */
  holds(kept: Kept[], mark: string): boolean {
    return kept.some((k) => [...filesOf(k.path).values()].some((t) => t.includes(mark)));
  }
  joined(who: string, what: string, ms: number): void {
    this.joins.push({ who, what, ms });
  }
  played(day: number, name: string, whole: boolean): void {
    this.episodes.push({ day, name, whole });
  }

  /** `all`: every device compared, those that had been off too. */
  agreed(day: number, seconds: number | null, all = false): void {
    this.evenings.push({ day, seconds, all });
  }

  /** A fault made on purpose in a device's files, for the watch to find: a sentence taken out, or one put in twice. */
  plant(what: string, kept: Kept[]): object {
    const k = kept[0]!;
    for (const [path, text] of filesOf(k.path)) {
      const l = marksIn(text).map((m) => this.lines.get(m)).find((x) => x?.state === 'written' && x.workspace && !x.told);
      if (!l || !path.endsWith('.md')) continue;
      const para = text.split('\n').find((x) => x.includes(l.mark))!;
      writeFileSync(join(k.path, path), what === 'lose' ? text.replace(para, '') : `${text}\n${para}\n`);
      return { planted: what, in: join(k.path, path), mark: l.mark };
    }
    return { planted: null };
  }

  summary() {
    const ls = [...this.lines.values()];
    return { sentences: ls.length, removed: ls.filter((l) => l.state === 'removed').length, findings: [...this.findings.values()].map((f) => `#${f.n} ${f.kind} ×${f.times} (${f.who}): ${f.what.slice(0, 160)}`) };
  }

  report(world: { seed: number; day: number; until: string; bodies: string[] }): void {
    const acts = [...this.acts].sort().map(([k, a]) => {
      const ms = [...a.ms].sort((x, y) => x - y);
      return `| ${k} | ${a.done} | ${a.nothing} | ${a.failed} | ${ms.length ? (ms[Math.floor(ms.length / 2)]! / 1000).toFixed(1) : '–'} | ${ms.length ? (ms.at(-1)! / 1000).toFixed(1) : '–'} |`;
    });
    const s = this.summary();
    // An act that never once found anything to do is the sim's own mistake, most likely.
    const idle = [...this.acts].filter(([, a]) => !a.done && a.nothing + a.failed >= 5).map(([k]) => k);
    writeFileSync(join(this.out, 'report.md'), [
      `# People sim, seed ${world.seed}, after day ${world.day}`, '',
      `${world.bodies.join('; ')}. Until ${world.until}.`, '',
      `${s.sentences} sentences written, ${s.removed} taken out. Evenings: ${this.evenings.map((e) => (e.seconds === null ? `day ${e.day}${e.all ? ', everyone,' : ''} **did not agree**` : `day ${e.day}${e.all ? ', everyone,' : ''} agreed in ${Math.round(e.seconds)} s`)).join(', ')}.`, '',
      `Episodes: ${this.episodes.map((e) => `${e.name}${e.whole ? '' : ' **(broken off)**'}`).join(', ') || 'none yet'}.`, '',
      `Joins, in seconds: ${this.joins.map((j) => `${j.who} ${Math.round(j.ms / 100) / 10}`).join(', ')}.`, '',
      '## Findings', '',
      ...[...this.findings.values()].map((f) => `- **#${f.n} ${f.kind}** ×${f.times}, first day ${f.day} at ${f.t.slice(11, 19)}, ${f.who}: ${f.what.replace(/\n/g, ' ')}${f.evidence?.length ? ` (${f.evidence.join(', ')})` : ''}`), '',
      ...(idle.length ? [`Never done, though tried five times and more: ${idle.join(', ')}.`, ''] : []),
      '## What they did', '', '| Who and what | Done | Nothing to do | Failed | Median s | Longest s |', '|---|---|---|---|---|---|', ...acts, '',
    ].join('\n'));
    writeFileSync(join(this.out, 'ledger.json'), JSON.stringify([...this.lines.values()]));
  }
}
