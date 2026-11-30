// A Zotero library, kept as a copy on this computer (decision 0173): every item
// once, then only what changed since the library's last version (`since`,
// Last-Modified-Version, and /deleted for what was taken away). Searching reads
// the copy, so it works offline and asks Zotero nothing as people type.
//
// Only items that can be cited are kept: notes, attachments and annotations are
// remembered by version alone, so they are not fetched again.
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { CslItem, ReferenceContext, ReferenceItem, ReferenceLibrary } from '@kuraa/run-kit';
import { ZoteroApi, type ApiOptions } from './api.js';

/** How many items one request fetches: the most Zotero gives. */
const BATCH = 50;
/** Items that are not cited: they are kept by version only. */
const NOT_CITED = new Set(['note', 'attachment', 'annotation']);

interface Kept {
  /** The item's version. */
  v: number;
  /** As CSL JSON; absent for what is not cited. */
  csl?: CslItem;
  /** Its own citation key, if it has one. */
  ck?: string | null;
}

interface Copy {
  /** The library's version the copy is at (0: none yet). */
  version: number;
  updated: string | null;
  items: Record<string, Kept>;
}

interface ZoteroItem {
  key: string;
  version: number;
  data?: { itemType?: string; citationKey?: unknown; extra?: unknown };
  csljson?: CslItem;
}

/** A library's id as Zotero's paths name it: `users/123`, `groups/456`. */
export const LIBRARY = /^(users|groups)\/\d{1,20}$/;

/** The citation key an item says it has: Zotero 8's own field, else Better BibTeX's line in Extra. */
export function ownCitationKey(data: ZoteroItem['data']): string | null {
  const own = typeof data?.citationKey === 'string' ? data.citationKey.trim() : '';
  if (own && !/\s/.test(own)) return own;
  const extra = typeof data?.extra === 'string' ? data.extra : '';
  return /^\s*Citation Key:\s*(\S+)\s*$/im.exec(extra)?.[1] ?? null;
}

/** Letters without their accents, in lower case, for matching what was typed. */
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** The family names of an item's authors (or editors), in order. */
export function familyNames(csl: CslItem): string[] {
  const names = (Array.isArray(csl.author) && csl.author.length ? csl.author : Array.isArray(csl.editor) ? csl.editor : []) as unknown[];
  return names.map((n) => {
    const p = (n ?? {}) as Record<string, unknown>;
    return String(p.family ?? p.literal ?? p.given ?? '').trim();
  }).filter(Boolean);
}

/** An item's year as CSL has it ('2020'), or ''. */
export function yearOf(csl: CslItem): string {
  const issued = (csl.issued ?? {}) as Record<string, unknown>;
  const parts = issued['date-parts'];
  const first = Array.isArray(parts) && Array.isArray(parts[0]) ? parts[0][0] : undefined;
  if (first !== undefined && first !== null && String(first).trim()) return String(first).trim();
  return /\d{4}/.exec(String(issued.raw ?? issued.literal ?? ''))?.[0] ?? '';
}

export class ZoteroLibrary implements ReferenceLibrary {
  private readonly api: ZoteroApi;
  private readonly file: string;
  private copy: Copy | null = null;
  private loading: Promise<Copy> | null = null;
  private updating: Promise<void> | null = null;
  /** What a search reads, made once per change of the copy. */
  private index: { id: string; ck: string | null; csl: CslItem; first: string; text: string; key: string }[] | null = null;

  constructor(key: string, private readonly library: string, private readonly ctx: ReferenceContext, o: ApiOptions = {}) {
    if (!LIBRARY.test(library)) throw new Error(`Not a Zotero library: ${library}`);
    this.api = new ZoteroApi(key, o);
    this.file = join(ctx.cacheDir, `${library.replace('/', '-')}.json`);
  }

  /** An item's address, which never changes. */
  private address(key: string): string {
    return `http://zotero.org/${this.library}/items/${key}`;
  }

  private load(): Promise<Copy> {
    if (this.copy) return Promise.resolve(this.copy);
    this.loading ??= readFile(this.file, 'utf8').then((text) => {
      const c = JSON.parse(text) as Copy;
      if (typeof c.version !== 'number' || !c.items || typeof c.items !== 'object') throw new Error('not a copy');
      return c;
    }).catch((): Copy => ({ version: 0, updated: null, items: {} })).then((c) => (this.copy = c));
    return this.loading;
  }

  /** The copy written whole, readable only by this computer's person, or not at all. */
  private async save(c: Copy): Promise<void> {
    await mkdir(this.ctx.cacheDir, { recursive: true });
    const tmp = `${this.file}.${randomBytes(4).toString('hex')}.tmp`;
    try {
      await writeFile(tmp, JSON.stringify(c), { mode: 0o600 });
      await rename(tmp, this.file);
    } catch (e) {
      await rm(tmp, { force: true });
      throw e;
    }
  }

  update(): Promise<void> {
    this.updating ??= this.bringUpToDate().finally(() => {
      this.updating = null;
    });
    return this.updating;
  }

  private async bringUpToDate(): Promise<void> {
    const c = await this.load();
    const base = `/${this.library}`;
    const since = c.version;
    const versions = await this.api.get<Record<string, number>>(`${base}/items`, { since, format: 'versions' }, since ? { 'If-Modified-Since-Version': String(since) } : {});
    if (versions.status === 304) {
      c.updated = new Date().toISOString();
      await this.save(c);
      return;
    }
    const changed = Object.entries(versions.body ?? {}).filter(([key, v]) => c.items[key]?.v !== v).map(([key]) => key);
    const items = { ...c.items };
    for (let i = 0; i < changed.length; i += BATCH) {
      const keys = changed.slice(i, i + BATCH);
      const got = await this.api.get<ZoteroItem[]>(`${base}/items`, { itemKey: keys.join(','), include: 'data,csljson', limit: BATCH });
      for (const it of got.body ?? []) {
        if (typeof it?.key !== 'string' || typeof it.version !== 'number') continue;
        const type = it.data?.itemType ?? '';
        items[it.key] = NOT_CITED.has(type) || !it.csljson ? { v: it.version } : { v: it.version, csl: it.csljson, ck: ownCitationKey(it.data) };
      }
    }
    if (since) {
      const deleted = await this.api.get<{ items?: string[] }>(`${base}/deleted`, { since });
      for (const key of deleted.body?.items ?? []) delete items[key];
    }
    const next: Copy = { version: versions.version ?? since, updated: new Date().toISOString(), items };
    await this.save(next);
    this.copy = next;
    this.index = null;
  }

  updated(): string | null {
    return this.copy?.updated ?? null;
  }

  size(): number {
    return this.copy ? Object.values(this.copy.items).filter((k) => k.csl).length : 0;
  }

  private async entries() {
    const c = await this.load();
    this.index ??= Object.entries(c.items).flatMap(([key, k]) => {
      if (!k.csl) return [];
      const names = familyNames(k.csl);
      return [{
        id: this.address(key),
        key,
        ck: k.ck ?? null,
        csl: k.csl,
        first: fold(names[0] ?? String(k.csl.title ?? '')),
        text: fold([k.ck ?? '', ...names, yearOf(k.csl), String(k.csl.title ?? ''), String(k.csl['container-title'] ?? '')].join(' ')),
      }];
    });
    return this.index;
  }

  async search(text: string, limit: number): Promise<ReferenceItem[]> {
    const words = fold(text).split(/\s+/).filter(Boolean);
    const q = words.join(' ');
    const score = (e: { ck: string | null; first: string; text: string }) => {
      if (!words.length) return 2;
      if (e.ck && fold(e.ck).startsWith(q)) return 0;
      if (!words.every((w) => e.text.includes(w))) return -1;
      return e.first.startsWith(words[0]!) ? 1 : 2;
    };
    return (await this.entries())
      .map((e) => ({ e, s: score(e) }))
      .filter((x) => x.s >= 0)
      .sort((a, b) => a.s - b.s || a.e.first.localeCompare(b.e.first) || yearOf(a.e.csl).localeCompare(yearOf(b.e.csl)))
      .slice(0, limit)
      .map(({ e }) => ({ id: e.id, citationKey: e.ck, csl: e.csl }));
  }

  async item(id: string): Promise<ReferenceItem | null> {
    const prefix = `http://zotero.org/${this.library}/items/`;
    if (!id.startsWith(prefix)) return null;
    const k = (await this.load()).items[id.slice(prefix.length)];
    return k?.csl ? { id, citationKey: k.ck ?? null, csl: k.csl } : null;
  }

  close(): void {
    this.index = null;
  }
}
