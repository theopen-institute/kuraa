// A Ghost site through its Admin API (decision 0873): the key of a custom integration (`<id>:<secret>`, from Ghost
// Admin's Settings › Integrations) signs a short token for each request (HS256, its audience `/admin/`), as Ghost's own
// clients do. Only read: posts and pages, listed by their id and last change, read whole with their HTML, Lexical,
// tags and authors; the site's own files (its details and settings, tags, staff, newsletters, tiers, offers); and
// images it serves. Members are not read (0873: people's addresses stay off a workspace).
import { createHmac } from 'node:crypto';
import type { Json } from '@kuraa-writer/feature-kit';
import type { SiteConnection, SiteDocument, SiteFile, SiteListed } from '@kuraa-writer/sites/contract';

/** The Admin API version asked for: what Ghost 5 and 6 answer alike. */
export const ACCEPT_VERSION = 'v5.0';
/** Items asked for a page at a time: the most Ghost gives. */
const PAGE = 100;
/** The most pages of one list read: ten thousand items. */
const MOST_PAGES = 100;
/** How long a request is waited on. */
const WAIT_MS = 60_000;

/**
 * Where Ghost itself puts images besides the site (0873): photos chosen in its Unsplash picker, and its own stock
 * images. Kept beside their documents like the site's; an image a writer embedded from anywhere else is shown from there.
 * The manifest's `hosts` says them too.
 */
export const IMAGE_HOSTS = ['images.unsplash.com', 'static.ghost.org'];

type Fetch = (input: string | URL, init?: RequestInit) => Promise<Response>;

/** A key as Ghost gives it: its id, a colon, its secret in hex. */
const KEY = /^([^:\s]+):([0-9a-fA-F]+)$/;

/** Whether what was entered looks like an Admin API key. */
export const isAdminKey = (key: string) => KEY.test(key.trim());

/** A token for one request (Ghost's Admin API: HS256, five minutes, audience `/admin/`), signed with the key's secret. */
export function adminToken(key: string, now = Date.now()): string {
  const m = KEY.exec(key.trim());
  if (!m) throw new Error('That is not an Admin API key: it is two parts joined by a colon, as Ghost shows it.');
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const iat = Math.floor(now / 1000);
  const head = `${b64({ alg: 'HS256', typ: 'JWT', kid: m[1] })}.${b64({ iat, exp: iat + 5 * 60, aud: '/admin/' })}`;
  return `${head}.${createHmac('sha256', Buffer.from(m[2]!, 'hex')).update(head).digest('base64url')}`;
}

/** Where the Admin API is, from the address the key was entered with (Ghost Admin's, with or without `/ghost`). */
export const adminBase = (address: string) => `${address.replace(/\/+$/, '').replace(/\/ghost$/, '')}/ghost/api/admin/`;

/** A request's failure, in words for people. */
export class GhostError extends Error {
  constructor(message: string, readonly status: number | null = null) {
    super(message);
    this.name = 'GhostError';
  }
}

/** Ghost's own words for a failure, where its answer has them. */
async function ghostSays(res: Response): Promise<string> {
  try {
    const b = (await res.json()) as { errors?: { message?: string; context?: string }[] };
    const e = b.errors?.[0];
    return [e?.message, e?.context].filter(Boolean).join(' ');
  } catch {
    return '';
  }
}

/** The Admin API of one site, read with one key. */
export function ghostApi(address: string, key: string, fetch: Fetch, now: () => number = Date.now) {
  const base = adminBase(address);
  const site = new URL(base).host;

  async function get(path: string, query: Record<string, string> = {}): Promise<Record<string, unknown>> {
    const url = new URL(path, base);
    for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
    let res: Response;
    try {
      res = await fetch(url, { headers: { authorization: `Ghost ${adminToken(key, now())}`, 'accept-version': ACCEPT_VERSION, accept: 'application/json' }, signal: AbortSignal.timeout(WAIT_MS) });
    } catch (e) {
      const m = (e as Error).message;
      if ((e as Error).name === 'NotAllowed') throw new GhostError(m);
      if ((e as Error).name === 'TimeoutError') throw new GhostError(`${site} did not answer. Try again in a while.`);
      throw new GhostError(`${site} could not be reached (${m}). Check the connection to the internet, and the site’s address.`);
    }
    if (!res.ok) {
      const says = await ghostSays(res);
      const why = says ? ` (${says})` : '';
      if (res.status === 401) throw new GhostError(`${site} refused the Admin API key${why}. Enter the key of a custom integration again, from Settings › Integrations in Ghost Admin.`, 401);
      if (res.status === 403) throw new GhostError(`An integration’s key may not read ${path.replace(/\/$/, '')} on ${site}${why}.`, 403);
      if (res.status === 404) throw new GhostError(`No Ghost Admin API at ${url.origin}${url.pathname}: check the site’s address (the one Ghost Admin opens at).`, 404);
      throw new GhostError(`${site} answered ${res.status}${why}. Try again in a while.`, res.status);
    }
    const type = res.headers.get('content-type') ?? '';
    if (!type.includes('json')) throw new GhostError(`${base} is not Ghost’s Admin API (it answered with ${type || 'something else'}): check the site’s address.`);
    return (await res.json()) as Record<string, unknown>;
  }

  /** Every item of a list, a page at a time. */
  async function all(path: string, field: string, query: Record<string, string> = {}): Promise<Record<string, unknown>[]> {
    const out: Record<string, unknown>[] = [];
    for (let page = 1; page <= MOST_PAGES; page++) {
      const b = await get(path, { ...query, limit: String(PAGE), page: String(page) });
      const items = b[field];
      if (!Array.isArray(items)) throw new GhostError(`${site} gave no ${field} where they were asked for.`);
      out.push(...(items as Record<string, unknown>[]));
      const next = (b.meta as { pagination?: { next?: unknown } } | undefined)?.pagination?.next;
      if (typeof next !== 'number' || next <= page) break;
    }
    return out;
  }

  return { base, site, get, all };
}

export type GhostApi = ReturnType<typeof ghostApi>;

/** A post's or page's statuses, as Document details says them. */
const STATUS: Record<string, string> = { draft: 'Draft', published: 'Published', scheduled: 'Scheduled', sent: 'Sent' };
/** What Ghost holds of each, listed: enough to tell where it goes and whether it changed. */
const LISTED_FIELDS = 'id,slug,status,updated_at,published_at';
const COLLECTIONS = [
  { id: 'posts', path: 'posts/', statuses: 'status:[draft,scheduled,published,sent]' },
  { id: 'pages', path: 'pages/', statuses: 'status:[draft,scheduled,published]' },
] as const;

const text = (v: unknown) => (typeof v === 'string' ? v : '');
const names = (v: unknown) => (Array.isArray(v) ? v.map((x) => text((x as { name?: unknown }).name)).filter(Boolean) : []);

/**
 * Where a document goes in its collection's folder (0873: the kind's layout, the same on every computer): a post by
 * the year it was published (or is to be), a draft among the drafts; a page at the top of the pages.
 */
export function placeOf(collection: string, status: string, publishedAt: unknown): string[] {
  if (collection !== 'posts') return [];
  const year = typeof publishedAt === 'string' ? /^(\d{4})-/.exec(publishedAt)?.[1] : undefined;
  return status === 'draft' || !year ? ['Drafts'] : [year];
}

const listedOf = (collection: string, x: Record<string, unknown>): SiteListed => ({
  id: text(x.id), collection, version: text(x.updated_at), place: placeOf(collection, text(x.status), x.published_at), name: text(x.slug) || text(x.id),
});

/** A post or page read whole, as a site's document. */
export function documentOf(collection: string, x: Record<string, unknown>): SiteDocument {
  const status = text(x.status);
  const fields: { [field: string]: Json } = {};
  if (STATUS[status]) fields.status = STATUS[status]!;
  const authors = names(x.authors);
  if (authors.length) fields.author = authors;
  if (typeof x.published_at === 'string') fields.date = x.published_at;
  const tags = names(x.tags);
  if (tags.length) fields.keywords = tags;
  if (text(x.custom_excerpt)) fields.synopsis = text(x.custom_excerpt);
  return {
    ...listedOf(collection, x),
    title: text(x.title) || text(x.slug) || 'Untitled',
    fields,
    html: text(x.html),
    record: x as Json,
    image: text(x.feature_image) || null,
    url: status === 'published' && text(x.url) ? text(x.url) : null,
  };
}

/** The site's own files, each from a list of the Admin API, and whether an integration's key may read it. */
const OWN: { name: string; path: string; field: string; query?: Record<string, string>; many: boolean; strip?: string[] }[] = [
  { name: 'site.json', path: 'site/', field: 'site', many: false },
  { name: 'settings.json', path: 'settings/', field: 'settings', many: false },
  { name: 'tags.json', path: 'tags/', field: 'tags', query: { filter: 'visibility:[public,internal]' }, many: true },
  // Staff, without their email addresses: who wrote what is the site's, how to reach them is theirs.
  { name: 'staff.json', path: 'users/', field: 'users', many: true, strip: ['email'] },
  { name: 'newsletters.json', path: 'newsletters/', field: 'newsletters', many: true },
  { name: 'tiers.json', path: 'tiers/', field: 'tiers', query: { include: 'monthly_price,yearly_price,benefits' }, many: true },
  { name: 'offers.json', path: 'offers/', field: 'offers', many: true },
];

/** A site opened: what Sites reads of it (`SiteConnection`). */
export function ghostSite(address: string, key: string, fetch: Fetch, now: () => number = Date.now): SiteConnection {
  const api = ghostApi(address, key, fetch, now);
  /** The site's public address, where Ghost says it (its images are there, which may not be its Admin's host). */
  let publicAt: string | null = null;

  return {
    async list() {
      const out: SiteListed[] = [];
      for (const c of COLLECTIONS) for (const x of await api.all(c.path, c.id, { fields: LISTED_FIELDS, filter: c.statuses })) out.push(listedOf(c.id, x));
      return out.filter((x) => x.id);
    },
    async read(ids) {
      const out: SiteDocument[] = [];
      const wanted = new Set(ids);
      for (const c of COLLECTIONS) {
        if (!wanted.size) break;
        const asked = [...wanted];
        for (let i = 0; i < asked.length; i += 20) {
          const b = await api.get(c.path, { filter: `id:[${asked.slice(i, i + 20).join(',')}]`, formats: 'html,lexical', include: 'tags,authors', limit: '20' });
          for (const x of (b[c.id] as Record<string, unknown>[] | undefined) ?? []) {
            out.push(documentOf(c.id, x));
            wanted.delete(text(x.id));
          }
        }
      }
      return out;
    },
    async files() {
      const files: SiteFile[] = [];
      const unread: { name: string; why: string }[] = [];
      for (const o of OWN) {
        try {
          let value: unknown = o.many ? await api.all(o.path, o.field, o.query) : (await api.get(o.path, o.query))[o.field];
          if (o.strip) value = (value as Record<string, unknown>[]).map((x) => Object.fromEntries(Object.entries(x).filter(([k]) => !o.strip!.includes(k))));
          if (o.name === 'site.json') publicAt = text((value as { url?: unknown } | undefined)?.url) || null;
          files.push({ name: o.name, text: `${JSON.stringify(value ?? null, null, 2)}\n` });
        } catch (e) {
          // One an integration may not read (settings, on some sites), or one an older Ghost has not: said, not failed.
          if (e instanceof GhostError && (e.status === 403 || e.status === 404 || e.status === 501)) unread.push({ name: o.name, why: e.message });
          else throw e;
        }
      }
      return { files, unread };
    },
    async asset(url) {
      try {
        const u = new URL(url, api.base);
        // An image at the site's public address, where Ghost Admin is elsewhere: asked of Admin's host, which serves it too.
        if (u.host !== api.site && publicAt && u.host === new URL(publicAt).host) u.host = api.site;
        if (u.host !== api.site && !IMAGE_HOSTS.includes(u.host)) return null;
        const res = await fetch(u, { signal: AbortSignal.timeout(WAIT_MS) });
        if (!res.ok) return null;
        return { bytes: new Uint8Array(await res.arrayBuffer()), type: res.headers.get('content-type') };
      } catch {
        return null;
      }
    },
  };
}

/** A key checked against its site: whose site it is (its title), or why not. */
export async function checkKey(address: string, key: string, fetch: Fetch): Promise<{ name: string }> {
  if (!isAdminKey(key)) throw new Error('That is not an Admin API key: it is two parts joined by a colon, as Ghost Admin shows it under Settings › Integrations.');
  const api = ghostApi(address, key, fetch);
  // Read with the key, which the site's own details are not.
  await api.get('posts/', { limit: '1', fields: 'id' });
  const site = (await api.get('site/').catch((): Record<string, unknown> => ({}))).site as { title?: unknown } | undefined;
  return { name: text(site?.title) || api.site };
}
