// Ghost through its Admin API (0873), against a site of the test's own that answers as Ghost does: a token signed with
// the integration's secret on every request, lists a page at a time, posts and pages by id with their HTML, the site's
// own lists, one an integration may not read, and images on the site's host or its public one.
import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { adminToken, checkKey, documentOf, ghostSite, placeOf } from '../src/index.js';

const ID = '6489a1b2c3d4e5f6a7b8c9d0';
const SECRET = 'a1'.repeat(32);
const KEY = `${ID}:${SECRET}`;
const ADMIN = 'https://admin.example.org';

/** A token's parts, checked as Ghost checks one: signed with the secret, for `/admin/`, five minutes long. */
function verified(header: string | null) {
  const token = /^Ghost (.+)$/.exec(header ?? '')?.[1];
  if (!token) return null;
  const [h, p, sig] = token.split('.');
  if (createHmac('sha256', Buffer.from(SECRET, 'hex')).update(`${h}.${p}`).digest('base64url') !== sig) return null;
  return { head: JSON.parse(Buffer.from(h!, 'base64url').toString()) as Record<string, unknown>, body: JSON.parse(Buffer.from(p!, 'base64url').toString()) as Record<string, unknown> };
}

const post = (n: number, o: Record<string, unknown> = {}) => ({
  id: `p${n}`, slug: `post-${n}`, title: `Post ${n}`, status: 'published', updated_at: `2024-0${(n % 9) + 1}-01T00:00:00.000Z`,
  published_at: '2024-03-02T10:00:00.000Z', html: `<p>Post ${n}</p>`, lexical: '{"root":{}}', url: `https://blog.example.org/post-${n}/`,
  tags: [{ name: 'Essays' }], authors: [{ name: 'Ana Lima' }], custom_excerpt: null, feature_image: null, ...o,
});

/** A Ghost of the test's own: what was asked kept; each answer as Ghost's. */
function site(o: { posts?: Record<string, unknown>[]; pages?: Record<string, unknown>[]; settings?: 'forbidden' } = {}) {
  const posts = o.posts ?? Array.from({ length: 150 }, (_, i) => post(i + 1));
  const pages = o.pages ?? [{ id: 'g1', slug: 'about', title: 'About', status: 'published', updated_at: '2024-01-01T00:00:00.000Z', published_at: '2023-01-01T00:00:00.000Z', html: '<p>Us</p>' }];
  const asked: URL[] = [];
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
  const list = (items: Record<string, unknown>[], url: URL, field: string) => {
    const filter = url.searchParams.get('filter') ?? '';
    const ids = /^id:\[(.*)\]$/.exec(filter)?.[1]?.split(',');
    let chosen = ids ? items.filter((x) => ids.includes(x.id as string)) : items;
    const fields = url.searchParams.get('fields');
    if (fields) chosen = chosen.map((x) => Object.fromEntries(fields.split(',').map((f) => [f, x[f] ?? null])));
    const limit = Number(url.searchParams.get('limit') ?? 15);
    const page = Number(url.searchParams.get('page') ?? 1);
    const pages = Math.max(1, Math.ceil(chosen.length / limit));
    return json({ [field]: chosen.slice((page - 1) * limit, page * limit), meta: { pagination: { page, limit, pages, total: chosen.length, next: page < pages ? page + 1 : null } } });
  };
  const fetch = async (input: string | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    asked.push(url);
    if (url.pathname.startsWith('/content/images/') || url.host === 'images.unsplash.com') return new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), { headers: { 'content-type': 'image/jpeg' } });
    const auth = verified(new Headers(init?.headers).get('authorization'));
    if (!url.pathname.startsWith('/ghost/api/admin/')) return new Response('Not found', { status: 404, headers: { 'content-type': 'text/html' } });
    if (!auth || auth.body.aud !== '/admin/' || auth.head.kid !== ID) return json({ errors: [{ message: 'Invalid token' }] }, 401);
    const path = url.pathname.slice('/ghost/api/admin/'.length);
    if (path === 'posts/') return list(posts, url, 'posts');
    if (path === 'pages/') return list(pages, url, 'pages');
    if (path === 'site/') return json({ site: { title: 'The Daily', url: 'https://blog.example.org/', version: '5.96' } });
    if (path === 'settings/') return o.settings === 'forbidden' ? json({ errors: [{ message: 'Permission error' }] }, 403) : json({ settings: [{ key: 'title', value: 'The Daily' }] });
    if (path === 'users/') return list([{ id: 'u1', name: 'Ana Lima', email: 'ana@example.org', slug: 'ana' }], url, 'users');
    if (['tags/', 'newsletters/', 'tiers/', 'offers/'].includes(path)) return list([{ id: 'x1', name: path }], url, path.slice(0, -1));
    return json({ errors: [{ message: 'Resource not found' }] }, 404);
  };
  return { fetch, asked };
}

describe('Ghost’s Admin API (0873)', () => {
  it('signs each request with the key’s secret, for /admin/, for five minutes', () => {
    const t = verified(`Ghost ${adminToken(KEY, 1_700_000_000_000)}`);
    expect(t?.head).toEqual({ alg: 'HS256', typ: 'JWT', kid: ID });
    expect(t?.body).toEqual({ iat: 1_700_000_000, exp: 1_700_000_300, aud: '/admin/' });
    expect(() => adminToken('not a key')).toThrow(/not an Admin API key/);
  });

  it('checks a key against its site: the site’s title, or Ghost’s refusal in words', async () => {
    const { fetch } = site();
    expect(await checkKey(`${ADMIN}/ghost`, KEY, fetch)).toEqual({ name: 'The Daily' });
    await expect(checkKey(ADMIN, `${ID}:${'b2'.repeat(32)}`, fetch)).rejects.toThrow(/refused the Admin API key \(Invalid token\)/);
    await expect(checkKey(ADMIN, 'nope', fetch)).rejects.toThrow(/not an Admin API key/);
  });

  it('lists every post and page a page at a time, each where its year or its draft puts it', async () => {
    const { fetch, asked } = site({ posts: [...Array.from({ length: 150 }, (_, i) => post(i + 1)), post(999, { status: 'draft', published_at: null })] });
    const listed = await ghostSite(ADMIN, KEY, fetch).list();
    expect(listed).toHaveLength(152);
    expect(listed[0]).toEqual({ id: 'p1', collection: 'posts', version: '2024-02-01T00:00:00.000Z', place: ['2024'], name: 'post-1' });
    expect(listed.find((x) => x.id === 'p999')).toMatchObject({ place: ['Drafts'], draft: true });
    expect(listed.find((x) => x.id === 'g1')).toMatchObject({ collection: 'pages', place: [], name: 'about' });
    // Two pages of posts and one of pages, each asking only what says where it goes and whether it changed.
    const lists = asked.filter((u) => /\/(posts|pages)\/$/.test(u.pathname));
    expect(lists.map((u) => `${u.pathname.split('/').at(-2)}:${u.searchParams.get('page')}`)).toEqual(['posts:1', 'posts:2', 'pages:1']);
    expect(lists[0]!.searchParams.get('fields')).toBe('id,slug,status,updated_at,published_at');
  });

  it('reads documents whole by id, as Kuraa’s documents carry their details', async () => {
    const { fetch } = site({ posts: [post(1, { custom_excerpt: 'Short.', feature_image: `${ADMIN}/content/images/2024/03/a.jpg` }), post(2)] });
    const [d, ...rest] = await ghostSite(ADMIN, KEY, fetch).read(['p1', 'g1', 'gone']);
    expect(rest.map((x) => x.id)).toEqual(['g1']);
    expect(d).toMatchObject({
      id: 'p1', collection: 'posts', place: ['2024'], name: 'post-1', title: 'Post 1', html: '<p>Post 1</p>', image: `${ADMIN}/content/images/2024/03/a.jpg`, url: 'https://blog.example.org/post-1/',
      fields: { status: 'Published', author: ['Ana Lima'], date: '2024-03-02T10:00:00.000Z', keywords: ['Essays'], synopsis: 'Short.' },
    });
    expect((d!.record as { lexical: string }).lexical).toBe('{"root":{}}');
  });

  it('gives the site’s own files, saying which its key may not read, and keeps staff’s addresses out', async () => {
    const { fetch } = site({ settings: 'forbidden' });
    const { files, unread } = await ghostSite(ADMIN, KEY, fetch).files();
    expect(files.map((f) => f.name)).toEqual(['site.json', 'tags.json', 'staff.json', 'newsletters.json', 'tiers.json', 'offers.json']);
    expect(unread).toEqual([{ name: 'settings.json', why: expect.stringMatching(/can’t read settings on admin\.example\.org/) }]);
    expect(files.find((f) => f.name === 'staff.json')!.text).not.toMatch(/ana@example\.org/);
  });

  it('gives an image on the site’s own host, or its public one as asked of Admin’s, or Ghost’s Unsplash, and none elsewhere', async () => {
    const { fetch, asked } = site();
    const s = ghostSite(ADMIN, KEY, fetch);
    await s.files();
    expect((await s.asset(`${ADMIN}/content/images/a.jpg`))?.bytes).toEqual(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]));
    expect(await s.asset('https://blog.example.org/content/images/b.jpg')).not.toBeNull();
    expect(asked.at(-1)!.href).toBe(`${ADMIN}/content/images/b.jpg`);
    // A photo chosen in Ghost's Unsplash picker, as Ghost gives its address.
    expect(await s.asset('https://images.unsplash.com/photo-1623705267758-3894ca32651e?crop=entropy&fm=jpg&w=2000')).not.toBeNull();
    expect(await s.asset('https://elsewhere.example.net/photo.jpg')).toBeNull();
    // Images are asked without the key, and nothing elsewhere is asked at all.
    expect(asked.filter((u) => u.pathname.startsWith('/content/') || u.host === 'images.unsplash.com')).toHaveLength(3);
    expect(asked.some((u) => u.host === 'elsewhere.example.net')).toBe(false);
  });

  it('lays a post out by the year it was published, a draft among the drafts, a page at the top', () => {
    expect(placeOf('posts', 'published', '2021-12-31T23:00:00.000Z')).toEqual(['2021']);
    expect(placeOf('posts', 'scheduled', '2030-01-01T00:00:00.000Z')).toEqual(['2030']);
    expect(placeOf('posts', 'draft', '2021-12-31T23:00:00.000Z')).toEqual(['Drafts']);
    expect(placeOf('pages', 'published', '2021-12-31T23:00:00.000Z')).toEqual([]);
    expect(documentOf('posts', { id: 'x', status: 'draft', slug: '', title: '' })).toMatchObject({ name: 'x', title: 'Untitled', url: null, fields: { status: 'Draft' } });
  });
});
