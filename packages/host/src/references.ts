// Reference libraries (decision 0173): what a person cites from (Zotero), reached
// with their own credential, and what citing from one puts in the workspace.
//
// - The credential is the person's, kept on this computer beside their key
//   (`references/<source>.json`, readable only by its owner), never in a
//   workspace, a commit, a log or a page: the page is told only whose it is and
//   what it reaches. The copies of libraries are kept beside it
//   (`references/cache/<source>/`), and go with it when it is removed.
// - What a person cites from is theirs too: every library their key reaches,
//   less those they switch off (kept with the key, so a group joined later is
//   on). Nothing of it is in a workspace: a library is a convenience for whoever
//   types @, each with their own key; what a document needs is what citing
//   copies into its bibliography.
// - Citing puts the entry in the workspace's bibliography (CSL JSON), written
//   sorted by key, with only what citing needs, so a document renders anywhere
//   with Pandoc alone, and anyone in the workspace reads only what is cited.
import { dirname, join } from 'node:path';
import { mkdir, readFile, rm } from 'node:fs/promises';
import { slugify } from '@kuraa/kernel';
import type { CslItem, ReferenceAccount, ReferenceItem, ReferenceLibrary, ReferenceLibraryInfo, ReferenceSource } from '@kuraa/run-kit';
import { writePrivate } from './keys.js';
import { personFile } from './peers/person.js';

/** The bibliography entries cited from a library go into, where the document names none. */
export const DEFAULT_BIBLIOGRAPHY = 'references.json';

// ---------------------------------------------------------------------------
// The person's credentials and copies, one for every workspace this process serves

interface Kept {
  credential: string;
  account: ReferenceAccount;
  /** The libraries switched off: not searched, and not brought up to date. */
  off?: string[];
}

/** How long a copy is used before it is brought up to date again, on its own, when searched. */
const STALE_MS = 5 * 60_000;

export class PersonReferences {
  private readonly open = new Map<string, ReferenceLibrary>();
  private readonly kept = new Map<string, Promise<Kept | null>>();
  private readonly failed = new Map<string, string>();

  constructor(private readonly dir: string, private readonly log: (m: string) => void = () => undefined) {}

  private file(source: string): string {
    return join(this.dir, `${source}.json`);
  }

  private cacheDir(source: string): string {
    return join(this.dir, 'cache', source);
  }

  /** The source's credential and account, as kept here; null if none is. */
  credential(source: string): Promise<Kept | null> {
    let k = this.kept.get(source);
    if (!k) {
      k = readFile(this.file(source), 'utf8').then((t) => {
        const v = JSON.parse(t) as Kept;
        return typeof v.credential === 'string' && v.account && Array.isArray(v.account.libraries) ? v : null;
      }).catch(() => null);
      this.kept.set(source, k);
    }
    return k;
  }

  /** Check a credential with its source and keep it: who it is and what it reaches. */
  async connect(source: ReferenceSource, credential: string): Promise<ReferenceAccount> {
    await mkdir(this.cacheDir(source.id), { recursive: true });
    const account = await source.connect(credential.trim(), { cacheDir: this.cacheDir(source.id), log: this.log });
    // A key replaced keeps what was switched off, of the libraries it still reaches.
    const off = ((await this.credential(source.id))?.off ?? []).filter((id) => account.libraries.some((l) => l.id === id));
    await this.forget(source.id);
    await this.keep(source.id, { credential: credential.trim(), account, ...(off.length ? { off } : {}) });
    return account;
  }

  private async keep(source: string, k: Kept): Promise<void> {
    await mkdir(this.dir, { recursive: true });
    await writePrivate(this.file(source), JSON.stringify(k));
    this.kept.set(source, Promise.resolve(k));
  }

  /** The libraries the credential reaches that are searched: those it may read, less those switched off. */
  async onLibraries(source: string): Promise<ReferenceLibraryInfo[]> {
    const k = await this.credential(source);
    return k ? k.account.libraries.filter((l) => l.read && !k.off?.includes(l.id)) : [];
  }

  /** A library switched on or off (off: no longer searched, nor brought up to date; its copy stays for when it is on again). */
  async setOn(source: string, library: string, on: boolean): Promise<void> {
    const k = await this.credential(source);
    if (!k || !k.account.libraries.some((l) => l.id === library)) throw new Error('Your key does not reach that library.');
    const off = new Set(k.off ?? []);
    if (on) off.delete(library);
    else off.add(library);
    await this.keep(source, { credential: k.credential, account: k.account, ...(off.size ? { off: [...off] } : {}) });
    if (!on) {
      this.open.get(`${source}:${library}`)?.close();
      this.open.delete(`${source}:${library}`);
      this.failed.delete(`${source}:${library}`);
    }
  }

  /** The credential removed from this computer, with the copies kept with it. */
  async disconnect(source: string): Promise<void> {
    await this.forget(source);
    await rm(this.file(source), { force: true });
    await rm(this.cacheDir(source), { recursive: true, force: true });
    this.kept.set(source, Promise.resolve(null));
  }

  private async forget(source: string): Promise<void> {
    for (const [id, lib] of this.open) {
      if (!id.startsWith(`${source}:`)) continue;
      lib.close();
      this.open.delete(id);
      this.failed.delete(id);
    }
  }

  /** A library the credential reaches, opened once; null if there is no credential, or it does not reach it. */
  async library(source: ReferenceSource, library: string): Promise<ReferenceLibrary | null> {
    const id = `${source.id}:${library}`;
    const have = this.open.get(id);
    if (have) return have;
    const k = await this.credential(source.id);
    if (!k || !k.account.libraries.some((l) => l.id === library && l.read)) return null;
    await mkdir(this.cacheDir(source.id), { recursive: true });
    const lib = source.open(k.credential, library, { cacheDir: this.cacheDir(source.id), log: this.log });
    this.open.set(id, lib);
    return lib;
  }

  /** Every library switched on of the sources given, opened, in the order the sources and their accounts list them. */
  async onOpened(sources: Iterable<ReferenceSource>): Promise<{ source: ReferenceSource; info: ReferenceLibraryInfo; lib: ReferenceLibrary }[]> {
    const out: { source: ReferenceSource; info: ReferenceLibraryInfo; lib: ReferenceLibrary }[] = [];
    for (const source of sources) {
      for (const info of await this.onLibraries(source.id)) {
        const lib = await this.library(source, info.id);
        if (lib) out.push({ source, info, lib });
      }
    }
    return out;
  }

  /**
   * Bring a library's copy up to date: awaited if it never was (or `now`), else in the background once it is stale;
   * with `background`, never awaited (a copy never made is begun, and shown as it comes).
   */
  async refresh(source: ReferenceSource, lib: ReferenceLibrary, library: string, o: { now?: boolean; background?: boolean } = {}): Promise<void> {
    const id = `${source.id}:${library}`;
    const updated = lib.updated();
    const run = () => lib.update().then(() => {
      this.failed.delete(id);
    }, (e: Error) => {
      this.failed.set(id, e.message);
      this.log(`${source.label}: could not bring ${library} up to date: ${e.message}`);
    });
    if (o.now) return run();
    if (!updated) return o.background ? void run() : run();
    if (Date.now() - Date.parse(updated) > STALE_MS) void run();
  }

  /** Why the last update of a library did not go through, if it did not. */
  problem(source: string, library: string): string | null {
    return this.failed.get(`${source}:${library}`) ?? null;
  }
}

const people = new Map<string, PersonReferences>();
/** This computer's person's reference libraries, shared by every workspace a process serves (beside their key). */
export function personReferences(log?: (m: string) => void): PersonReferences {
  const dir = join(dirname(personFile()), 'references');
  let p = people.get(dir);
  if (!p) people.set(dir, (p = new PersonReferences(dir, log)));
  return p;
}

// ---------------------------------------------------------------------------
// Citing: the entry in the workspace's bibliography

/** What a style can use is written; these are not (they are read by everyone in the workspace, and cite nothing). */
const LEFT_OUT = new Set(['id', 'custom', 'citation-key', 'abstract', 'note', 'annotation', 'keyword']);

/** A key Pandoc reads as one: a letter, digit or _ first, then those and internal punctuation. */
const KEY = /^[\p{L}\p{N}_](?:[\p{L}\p{N}_:.#$%&+?<>~/-]*[\p{L}\p{N}_])?$/u;

/** An item's family names (or editors'), in order. */
function families(csl: CslItem): string[] {
  const names = (Array.isArray(csl.author) && csl.author.length ? csl.author : Array.isArray(csl.editor) ? csl.editor : []) as unknown[];
  return names.map((n) => String(((n ?? {}) as Record<string, unknown>).family ?? ((n ?? {}) as Record<string, unknown>).literal ?? '').trim()).filter(Boolean);
}

function year(csl: CslItem): string {
  const issued = (csl.issued ?? {}) as Record<string, unknown>;
  const parts = issued['date-parts'];
  const first = Array.isArray(parts) && Array.isArray(parts[0]) ? parts[0][0] : undefined;
  if (first !== undefined && first !== null && /^\d+$/.test(String(first))) return String(first);
  return /\d{4}/.exec(String(issued.raw ?? issued.literal ?? ''))?.[0] ?? '';
}

/** A key for an item, as Pandoc's writers make them: family name and year (`hall2017`), `a`, `b`… after it if taken. */
export function makeKey(csl: CslItem, taken: Set<string>): string {
  // Letters of any script in Latin ones (slugify, as filenames are made: 0158); slugify makes 'untitled' of nothing.
  const latin = (s: string) => (s.trim() ? slugify(s).replace(/[^a-z0-9]/g, '') : '');
  const name = latin(families(csl)[0] ?? '') || latin(String(csl.title ?? '').trim().split(/\s+/)[0] ?? '') || 'ref';
  const base = `${/^[0-9]/.test(name) ? `x${name}` : name}${year(csl)}`;
  if (!taken.has(base)) return base;
  for (let i = 0; ; i++) {
    let suffix = '';
    for (let n = i; ; n = Math.floor(n / 26) - 1) {
      suffix = String.fromCharCode(97 + (n % 26)) + suffix;
      if (n < 26) break;
    }
    if (!taken.has(base + suffix)) return base + suffix;
  }
}

/** The entry written for an item: its CSL, less what is left out, with its key and where it came from. */
export function citedEntry(item: ReferenceItem, source: string, key: string): CslItem {
  const out: CslItem = { id: key };
  for (const [k, v] of Object.entries(item.csl)) if (!LEFT_OUT.has(k) && v !== undefined && v !== null && v !== '') out[k] = v;
  out.custom = { [source]: item.id };
  return out;
}

/** The entries of a CSL JSON bibliography's text (none for no file); throws, in words, for one that is not. */
export function readEntries(text: string | null, file: string): CslItem[] {
  if (text === null || !text.trim()) return [];
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    throw new Error(`${file} is not valid JSON, so nothing can be added to it.`);
  }
  if (!Array.isArray(v) || v.some((e) => !e || typeof e !== 'object' || Array.isArray(e))) throw new Error(`${file} is not a CSL JSON bibliography (a list of entries).`);
  return v as CslItem[];
}

/** Entries written sorted by key, one field to a line, so two people citing different works merge. */
export const entriesText = (entries: CslItem[]) => `${JSON.stringify([...entries].sort((a, b) => String(a.id).localeCompare(String(b.id))), null, 2)}\n`;

/** The ids of what a bibliography holds from a source (each entry's `custom.<source>`). */
export function citedFrom(entries: CslItem[], source: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const e of entries) {
    const from = (e.custom as Record<string, unknown> | undefined)?.[source];
    if (typeof from === 'string' && typeof e.id === 'string') out.set(from, e.id);
  }
  return out;
}

/**
 * The bibliography with an item in it: the key it has there if it is already cited (the entry left as it is: a key
 * once written never changes), else a new entry under the item's own citation key where that is free and one Pandoc
 * reads, else a key made from it.
 */
export function withItem(entries: CslItem[], item: ReferenceItem, source: string): { entries: CslItem[]; key: string; added: boolean } {
  const already = citedFrom(entries, source).get(item.id);
  if (already) return { entries, key: already, added: false };
  const taken = new Set(entries.map((e) => String(e.id)));
  const own = item.citationKey && KEY.test(item.citationKey) && !taken.has(item.citationKey) ? item.citationKey : null;
  const key = own ?? makeKey(item.csl, taken);
  return { entries: [...entries, citedEntry(item, source, key)], key, added: true };
}

/** What a picker shows of an item: its own key, authors, year and title. */
export function summary(item: ReferenceItem): { id: string; key: string | null; authors: string[]; year: string; title: string } {
  return { id: item.id, key: item.citationKey, authors: families(item.csl), year: year(item.csl), title: String(item.csl.title ?? '') };
}
