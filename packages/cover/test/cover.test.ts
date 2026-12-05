import { describe, expect, it } from 'vitest';
import { coverOf, positionOf, withReferral } from '../src/cover.js';
import { check, random, RANDOM_SUBJECTS, search, used, UnsplashError } from '../src/unsplash.js';
import { randomCover } from '../src/random.js';

describe('a cover as its header keeps it (0414)', () => {
  it('reads a picture beside the document as a workspace path', () => {
    expect(coverOf('images/sea.jpg', 'notes/trip.md')).toEqual({ kind: 'workspace', path: 'notes/images/sea.jpg' });
    expect(coverOf('../art/sea.jpg', 'notes/trip.md')).toEqual({ kind: 'workspace', path: 'art/sea.jpg' });
  });

  it('fetches Unsplash’s images alone, never another address', () => {
    expect(coverOf('https://images.unsplash.com/photo-1?w=2400', 'a.md')).toEqual({ kind: 'unsplash', url: 'https://images.unsplash.com/photo-1?w=2400' });
    expect(coverOf('http://images.unsplash.com/photo-1', 'a.md')?.kind).toBe('web');
    expect(coverOf('https://images.unsplash.com.evil.example/x.jpg', 'a.md')?.kind).toBe('web');
    expect(coverOf('https://example.org/tracker.gif', 'a.md')?.kind).toBe('web');
  });

  it('has none for nothing, or a path out of the workspace', () => {
    expect(coverOf(undefined, 'a.md')).toBeNull();
    expect(coverOf('  ', 'a.md')).toBeNull();
    expect(coverOf('../../x.jpg', 'a.md')).toBeNull();
  });

  it('crops at 50 unless told, within 0 to 100', () => {
    expect(positionOf(undefined)).toBe(50);
    expect(positionOf('30')).toBe(30);
    expect(positionOf(140)).toBe(100);
    expect(positionOf(-3)).toBe(0);
  });

  it('links Unsplash with the referral it asks for', () => {
    expect(withReferral('https://unsplash.com/@someone')).toBe('https://unsplash.com/@someone?utm_source=kuraa&utm_medium=referral');
  });
});

/** A fetch answering as Unsplash would, with what was asked kept. */
function unsplash(status: number, body: unknown) {
  const asked: { url: string; auth: string | null }[] = [];
  const f = (async (url: string, init?: RequestInit) => {
    asked.push({ url: String(url), auth: new Headers(init?.headers).get('authorization') });
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
  }) as typeof fetch;
  return { f, asked };
}

const RAW = {
  id: 'abc',
  alt_description: 'a valley at dawn',
  color: '#335566',
  width: 6000,
  height: 4000,
  urls: { raw: 'https://images.unsplash.com/photo-abc?ixid=xyz', small: 'https://images.unsplash.com/photo-abc?w=400' },
  links: { download_location: 'https://api.unsplash.com/photos/abc/download?ixid=xyz' },
  user: { name: 'Ada', links: { html: 'https://unsplash.com/@ada' } },
};

describe('Unsplash, with the person’s key (0414)', () => {
  it('searches with the key, wide photos, and gives each as a cover keeps it', async () => {
    const { f, asked } = unsplash(200, { total_pages: 3, results: [RAW, { id: 'no-urls' }] });
    const found = await search('k'.repeat(30), 'valley', 2, f);
    expect(asked[0]!.auth).toBe(`Client-ID ${'k'.repeat(30)}`);
    const url = new URL(asked[0]!.url);
    expect(url.searchParams.get('query')).toBe('valley');
    expect(url.searchParams.get('page')).toBe('2');
    expect(url.searchParams.get('orientation')).toBe('landscape');
    expect(found.pages).toBe(3);
    expect(found.photos).toHaveLength(1);
    const [p] = found.photos;
    expect(p!.alt).toBe('a valley at dawn');
    expect(p!.by).toBe('Ada');
    expect(p!.byLink).toBe('https://unsplash.com/@ada?utm_source=kuraa&utm_medium=referral');
    // The raw address kept (its ixid, which Unsplash counts views by), sized for a wide window.
    const image = new URL(p!.image);
    expect(image.hostname).toBe('images.unsplash.com');
    expect(image.searchParams.get('ixid')).toBe('xyz');
    expect(image.searchParams.get('w')).toBe('2400');
  });

  it('says when the key is the trouble, and when the hour’s searches are spent', async () => {
    await expect(check('bad', unsplash(401, 'OAuth error').f)).rejects.toMatchObject({ key: true });
    const spent = search('k', 'x', 1, unsplash(403, 'Rate Limit Exceeded').f);
    await expect(spent).rejects.toBeInstanceOf(UnsplashError);
    await expect(spent).rejects.toMatchObject({ key: false });
  });

  it('tells Unsplash of a photo used only at an address of its own', async () => {
    const { f, asked } = unsplash(200, { url: 'x' });
    await used('k', RAW.links.download_location, f);
    expect(asked[0]!.url).toBe(RAW.links.download_location);
    await expect(used('k', 'https://example.org/collect', f)).rejects.toBeInstanceOf(UnsplashError);
    expect(asked).toHaveLength(1);
  });

  it('finds a wide photo by chance, of a subject that suits a band', async () => {
    const { f, asked } = unsplash(200, RAW);
    const p = await random('k', f, () => 0);
    const url = new URL(asked[0]!.url);
    expect(url.pathname).toBe('/photos/random');
    expect(url.searchParams.get('query')).toBe(RANDOM_SUBJECTS[0]);
    expect(url.searchParams.get('orientation')).toBe('landscape');
    expect(p.by).toBe('Ada');
    await expect(random('k', unsplash(200, { id: 'no-urls' }).f)).rejects.toBeInstanceOf(UnsplashError);
  });
});

describe('a cover by chance (0419)', () => {
  /** A band's context: the person part answering `random` as given, the workspace's files. */
  function band(random: unknown, files: string[]) {
    const asked: { method: string; path: string; body?: unknown }[] = [];
    return {
      asked,
      ctx: {
        path: () => 'notes/trip.md',
        files: () => files.map((path) => ({ path })),
        route: async (def: { method: string; path: string }, input?: { body?: unknown }) => {
          const { method, path } = def;
          asked.push({ method, path, ...(input?.body !== undefined ? { body: input.body } : {}) });
          if (path === 'unsplash/random') {
            if (random instanceof Error) throw random;
            return random;
          }
          return { ok: true };
        },
      } as unknown as Parameters<typeof randomCover>[0],
    };
  }
  const photo = { image: 'https://images.unsplash.com/photo-abc?w=2400', by: 'Ada', byLink: 'https://unsplash.com/@ada', downloadLocation: RAW.links.download_location };

  it('is a photo from Unsplash where it answers, told to Unsplash as used', async () => {
    const { ctx, asked } = band(photo, ['art/sea.jpg']);
    expect(await randomCover(ctx)).toEqual({ cover: photo.image, 'cover-position': null, 'cover-by': 'Ada', 'cover-by-link': photo.byLink });
    expect(asked).toContainEqual({ method: 'POST', path: 'unsplash/used', body: { downloadLocation: photo.downloadLocation } });
  });

  it('is one of the workspace’s pictures without a key, relative to the document', async () => {
    const { ctx } = band(Object.assign(new Error('needs a key'), { status: 409 }), ['notes/a.md', 'art/sea.jpg', 'art/sky.PNG']);
    expect(await randomCover(ctx, () => 0.99)).toEqual({ cover: '../art/sky.PNG', 'cover-position': null, 'cover-by': null, 'cover-by-link': null });
  });

  it('is none where there is nothing to take one from', async () => {
    expect(await randomCover(band(new Error('offline'), ['notes/a.md']).ctx)).toBeNull();
  });
});
