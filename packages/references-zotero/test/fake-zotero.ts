// A Zotero web API, as far as references-zotero reads it, for tests: one key,
// one personal library and its groups, items with versions, deletions, and
// what each request asked for. No network.
import type { CslItem } from '@kuraa/run-kit';

export interface FakeItem {
  key: string;
  version: number;
  itemType: string;
  citationKey?: string;
  extra?: string;
  csl?: CslItem;
}

export class FakeZotero {
  readonly key = 'P9NiFoyLeZu2bZNvvuQPDWsd';
  readonly userID = 4242;
  version = 1;
  /** Items by library (`users/4242`, `groups/7`). */
  readonly libraries = new Map<string, Map<string, FakeItem>>([['users/4242', new Map()]]);
  readonly deleted = new Map<string, { key: string; version: number }[]>();
  readonly groups: { id: number; name: string; write: boolean }[] = [];
  access = { library: true, notes: false, write: false };
  /** Each request's path and query, in order. */
  readonly asked: string[] = [];
  /** Answers to give before the real one (a 429, say), by path. */
  readonly refusals: { status: number; headers?: Record<string, string> }[] = [];

  /** Add or change an item, as an edit in Zotero does: the library's version goes up. */
  put(library: string, item: Omit<FakeItem, 'version'>): void {
    this.version++;
    if (!this.libraries.has(library)) this.libraries.set(library, new Map());
    this.libraries.get(library)!.set(item.key, { ...item, version: this.version });
  }

  remove(library: string, key: string): void {
    this.version++;
    this.libraries.get(library)?.delete(key);
    this.deleted.set(library, [...(this.deleted.get(library) ?? []), { key, version: this.version }]);
  }

  readonly fetch = (async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = new URL(String(input instanceof Request ? input.url : input));
    this.asked.push(url.pathname + url.search);
    const headers = new Headers(init?.headers);
    if (headers.get('zotero-api-key') !== this.key) return new Response('Forbidden', { status: 403 });
    const refusal = this.refusals.shift();
    if (refusal) return new Response('wait', { status: refusal.status, headers: refusal.headers });
    const json = (body: unknown, extra: Record<string, string> = {}) =>
      new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json', 'last-modified-version': String(this.version), ...extra } });
    const path = url.pathname;
    const q = url.searchParams;
    if (path === '/keys/current') {
      const groups: Record<string, { library: boolean; write: boolean }> = {};
      for (const g of this.groups) groups[String(g.id)] = { library: true, write: g.write };
      return json({ key: this.key, userID: this.userID, username: 'ana', access: { user: this.access, groups } });
    }
    if (path === `/users/${this.userID}/groups`) return json(this.groups.map((g) => ({ id: g.id, data: { name: g.name } })), { 'total-results': String(this.groups.length) });
    const m = /^\/((?:users|groups)\/\d+)\/(items|deleted)$/.exec(path);
    const lib = m ? this.libraries.get(m[1]!) : undefined;
    if (!m || !lib) return new Response('Not found', { status: 404 });
    const since = Number(q.get('since') ?? 0);
    const ifSince = headers.get('if-modified-since-version');
    if (m[2] === 'deleted') return json({ items: (this.deleted.get(m[1]!) ?? []).filter((d) => d.version > since).map((d) => d.key) });
    if (ifSince !== null && Number(ifSince) >= this.version) return new Response(null, { status: 304, headers: { 'last-modified-version': String(this.version) } });
    if (q.get('format') === 'versions') {
      const out: Record<string, number> = {};
      for (const it of lib.values()) if (it.version > since) out[it.key] = it.version;
      return json(out);
    }
    const keys = (q.get('itemKey') ?? '').split(',').filter(Boolean);
    return json(keys.flatMap((k) => {
      const it = lib.get(k);
      if (!it) return [];
      return [{
        key: it.key,
        version: it.version,
        data: { key: it.key, itemType: it.itemType, ...(it.citationKey !== undefined ? { citationKey: it.citationKey } : {}), ...(it.extra ? { extra: it.extra } : {}) },
        ...(it.csl ? { csljson: { id: `${this.userID}/${it.key}`, ...it.csl } } : {}),
      }];
    }));
  }) as typeof fetch;
}

export const article = (family: string, year: number, title: string, more: CslItem = {}): CslItem => ({
  type: 'article-journal',
  title,
  author: [{ family, given: 'A.' }],
  issued: { 'date-parts': [[year]] },
  ...more,
});
