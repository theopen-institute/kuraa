// A Zotero web API, as far as references-zotero reads it, for tests: one key,
// one personal library and its groups, items with versions, deletions, and
// what each request asked for. No network.
import type { CslItem } from '@kuraa-writer/references/contract';

export interface FakeItem {
  key: string;
  version: number;
  itemType: string;
  citationKey?: string;
  extra?: string;
  csl?: CslItem;
  collections?: string[];
  dateAdded?: string;
  parentItem?: string;
  /** A note's text, as Zotero saves it. */
  note?: string;
  /** An attachment's details, as Zotero gives them. */
  title?: string;
  contentType?: string;
  filename?: string;
  linkMode?: string;
  url?: string;
  /** An attachment's file's MD5, as Zotero gives it. */
  md5?: string;
  /** An annotation's fields (annotationType, annotationPosition, …), as Zotero keeps them (0251). */
  annotation?: Record<string, unknown>;
}

export interface FakeCollection {
  key: string;
  version: number;
  name: string;
  parentCollection?: string;
}

export class FakeZotero {
  readonly key = 'P9NiFoyLeZu2bZNvvuQPDWsd';
  readonly userID = 4242;
  version = 1;
  /** Items by library (`users/4242`, `groups/7`). */
  readonly libraries = new Map<string, Map<string, FakeItem>>([['users/4242', new Map()]]);
  readonly deleted = new Map<string, { key: string; version: number }[]>();
  /** Collections by library. */
  readonly collections = new Map<string, Map<string, FakeCollection>>();
  readonly deletedCollections = new Map<string, { key: string; version: number }[]>();
  readonly groups: { id: number; name: string; write: boolean }[] = [];
  access = { library: true, notes: false, write: false };
  /** Each request's path and query, in order. */
  readonly asked: string[] = [];
  /** Answers to give before the real one (a 429, say), by path. */
  readonly refusals: { status: number; headers?: Record<string, string> }[] = [];
  /** What was written, in order: the library, the write token, the objects. */
  readonly posted: { library: string; token: string | null; objects: Record<string, unknown>[] }[] = [];
  /** Attachments' files, by key, and what was asked of where they are kept (and with what key, if any). */
  readonly files = new Map<string, { bytes: Uint8Array; type: string }>();
  readonly fileAsks: { path: string; key: string | null }[] = [];
  /** What was changed, in order. */
  readonly patched: { library: string; key: string; since: number; note: string; fields?: Record<string, unknown> }[] = [];
  /** What was deleted by request, in order (0251). */
  readonly deletedBy: { library: string; key: string; since: number }[] = [];
  private made = 0;

  /** Add or change an item, as an edit in Zotero does: the library's version goes up. */
  put(library: string, item: Omit<FakeItem, 'version'>): void {
    this.version++;
    if (!this.libraries.has(library)) this.libraries.set(library, new Map());
    this.libraries.get(library)!.set(item.key, { ...item, version: this.version });
  }

  /** Add or change a collection: the library's version goes up. */
  putCollection(library: string, col: Omit<FakeCollection, 'version'>): void {
    this.version++;
    if (!this.collections.has(library)) this.collections.set(library, new Map());
    this.collections.get(library)!.set(col.key, { ...col, version: this.version });
  }

  removeCollection(library: string, key: string): void {
    this.version++;
    this.collections.get(library)?.delete(key);
    this.deletedCollections.set(library, [...(this.deletedCollections.get(library) ?? []), { key, version: this.version }]);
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
    // Where Zotero keeps files, which it sends people to: no key wanted, none to be sent.
    if (url.host === 'files.zotero.test') {
      this.fileAsks.push({ path: url.pathname, key: headers.get('zotero-api-key') });
      const f = this.files.get(url.pathname.slice(1));
      return f ? new Response(f.bytes.slice().buffer as ArrayBuffer, { status: 200, headers: { 'content-type': f.type, 'content-length': String(f.bytes.length) } }) : new Response('Not found', { status: 404 });
    }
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
    // An attachment's file: a redirect to where it is kept.
    const fm = /^\/((?:users|groups)\/\d+)\/items\/(\w+)\/file$/.exec(path);
    if (fm) return this.files.has(fm[2]!) ? new Response(null, { status: 302, headers: { location: `https://files.zotero.test/${fm[2]}` } }) : new Response('Not found', { status: 404 });
    // Writing: an item changed, only if it is still at the version said (else 412).
    if ((init?.method ?? 'GET') === 'PATCH') {
      const pm = /^\/((?:users|groups)\/\d+)\/items\/(\w+)$/.exec(path);
      const item = pm ? this.libraries.get(pm[1]!)?.get(pm[2]!) : undefined;
      if (!pm || !item) return new Response('Not found', { status: 404 });
      const may = pm[1]!.startsWith('users/') ? this.access.write : this.groups.some((g) => `groups/${g.id}` === pm[1] && g.write);
      if (!may) return new Response('Write access denied', { status: 403 });
      const since = Number(headers.get('if-unmodified-since-version'));
      if (item.version > since) return new Response(null, { status: 412, headers: { 'last-modified-version': String(this.version) } });
      const change = JSON.parse(String(init?.body)) as { note?: string } & Record<string, unknown>;
      const fields = Object.fromEntries(Object.entries(change).filter(([k]) => k.startsWith('annotation')));
      this.patched.push({ library: pm[1]!, key: pm[2]!, since, note: change.note ?? '', ...(Object.keys(fields).length ? { fields } : {}) });
      this.put(pm[1]!, { ...item, ...(change.note !== undefined ? { note: change.note } : {}), ...(item.annotation ? { annotation: { ...item.annotation, ...fields } } : {}) });
      return new Response(null, { status: 204, headers: { 'last-modified-version': String(this.version) } });
    }
    // Deleting an item, only if it is still at the version said (else 412); 404 where it is not there (0251).
    if ((init?.method ?? 'GET') === 'DELETE') {
      const dm = /^\/((?:users|groups)\/\d+)\/items\/(\w+)$/.exec(path);
      const item = dm ? this.libraries.get(dm[1]!)?.get(dm[2]!) : undefined;
      if (!dm || !item) return new Response('Not found', { status: 404 });
      const may = dm[1]!.startsWith('users/') ? this.access.write : this.groups.some((g) => `groups/${g.id}` === dm[1] && g.write);
      if (!may) return new Response('Write access denied', { status: 403 });
      const since = Number(headers.get('if-unmodified-since-version'));
      if (item.version > since) return new Response(null, { status: 412, headers: { 'last-modified-version': String(this.version) } });
      this.deletedBy.push({ library: dm[1]!, key: dm[2]!, since });
      this.remove(dm[1]!, dm[2]!);
      return new Response(null, { status: 204, headers: { 'last-modified-version': String(this.version) } });
    }
    // Writing: new items, where the key may write in that library.
    if ((init?.method ?? 'GET') === 'POST') {
      const pm = /^\/((?:users|groups)\/\d+)\/items$/.exec(path);
      if (!pm) return new Response('Not found', { status: 404 });
      const library = pm[1]!;
      const may = library.startsWith('users/') ? this.access.write : this.groups.some((g) => `groups/${g.id}` === library && g.write);
      if (!may) return new Response('Write access denied', { status: 403 });
      const objects = JSON.parse(String(init?.body)) as Record<string, unknown>[];
      this.posted.push({ library, token: headers.get('zotero-write-token'), objects });
      const successful: Record<string, { key: string; version: number }> = {};
      const failed: Record<string, { key: string; code: number; message: string }> = {};
      objects.forEach((o, i) => {
        // A key the client gives, with version 0: made only where there is none (as Zotero does, 0251's spike).
        const given = typeof o.key === 'string' ? o.key : null;
        const there = given ? this.libraries.get(library)?.get(given) : undefined;
        if (given && there) {
          failed[String(i)] = { key: given, code: 412, message: `Item has been modified since specified version (expected 0, found ${there.version})` };
          return;
        }
        const key = given ?? `NEW${String(++this.made).padStart(5, '0')}`;
        const annotation = o.itemType === 'annotation' ? Object.fromEntries(Object.entries(o).filter(([k]) => k.startsWith('annotation'))) : undefined;
        this.put(library, { key, itemType: String(o.itemType), ...(typeof o.parentItem === 'string' ? { parentItem: o.parentItem } : {}), ...(typeof o.note === 'string' ? { note: o.note } : {}), ...(annotation ? { annotation } : {}) });
        successful[String(i)] = { key, version: this.version };
      });
      return json({ successful, unchanged: {}, failed });
    }
    const dataOf = (it: FakeItem) => ({
      key: it.key, itemType: it.itemType, collections: it.collections ?? [], dateAdded: it.dateAdded ?? '2020-01-01T00:00:00Z',
      ...(it.parentItem ? { parentItem: it.parentItem } : {}), ...(it.note !== undefined ? { note: it.note } : {}),
      ...Object.fromEntries((['title', 'contentType', 'filename', 'linkMode', 'url', 'md5'] as const).filter((k) => it[k] !== undefined).map((k) => [k, it[k]])),
      ...(it.citationKey !== undefined ? { citationKey: it.citationKey } : {}), ...(it.extra ? { extra: it.extra } : {}),
      ...(it.annotation ?? {}),
    });
    // One item, and an item's children (0251: an attachment's annotations).
    const one = /^\/((?:users|groups)\/\d+)\/items\/(\w+)(\/children)?$/.exec(path);
    if (one) {
      const items = this.libraries.get(one[1]!);
      if (!items) return new Response('Not found', { status: 404 });
      if (!one[3]) {
        const it = items.get(one[2]!);
        return it ? json({ key: it.key, version: it.version, data: dataOf(it) }, { 'last-modified-version': String(it.version) }) : new Response('Not found', { status: 404 });
      }
      const type = q.get('itemType');
      const all = [...items.values()].filter((it) => it.parentItem === one[2] && (!type || it.itemType === type));
      const start = Number(q.get('start') ?? 0), limit = Number(q.get('limit') ?? 25);
      return json(all.slice(start, start + limit).map((it) => ({ key: it.key, version: it.version, data: dataOf(it) })), { 'total-results': String(all.length) });
    }
    const m = /^\/((?:users|groups)\/\d+)\/(items|deleted|collections)$/.exec(path);
    const lib = m ? this.libraries.get(m[1]!) : undefined;
    if (!m || !lib) return new Response('Not found', { status: 404 });
    const since = Number(q.get('since') ?? 0);
    const ifSince = headers.get('if-modified-since-version');
    if (m[2] === 'deleted') {
      const after = (list: { key: string; version: number }[] | undefined) => (list ?? []).filter((d) => d.version > since).map((d) => d.key);
      return json({ items: after(this.deleted.get(m[1]!)), collections: after(this.deletedCollections.get(m[1]!)) });
    }
    if (m[2] === 'collections') {
      const cols = this.collections.get(m[1]!) ?? new Map<string, FakeCollection>();
      if (q.get('format') === 'versions') {
        const out: Record<string, number> = {};
        for (const c of cols.values()) if (c.version > since) out[c.key] = c.version;
        return json(out);
      }
      const keys = (q.get('collectionKey') ?? '').split(',').filter(Boolean);
      return json(keys.flatMap((k) => {
        const c = cols.get(k);
        return c ? [{ key: c.key, version: c.version, data: { key: c.key, name: c.name, parentCollection: c.parentCollection ?? false } }] : [];
      }));
    }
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
        data: dataOf(it),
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
