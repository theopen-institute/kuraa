// Header art (0414): a picture across the top of a document's page, kept in its header (cover.ts). The host's half:
//
// - the person's part (HostFeature.person), on a host that manages its person: their Unsplash access key, kept beside
//   their other keys (`kept`), never in a workspace; photos searched with it; a photo chosen told to Unsplash.
// - the workspace's part: an Unsplash cover's picture, fetched once and kept in this computer's cache (cache.ts),
//   served from there to every page that shows it, offline too.
//
// Its routes: ./routes.ts.
import { routeError } from '@kuraa/feature-kit';
import { defineHost, route, type PersonContext } from '@kuraa/feature-kit/host';
import { CoverCache } from './cache.js';
import { FORGET_KEY, KEEP_KEY, KEY, PICTURE, RANDOM, SEARCH, USED } from './routes.js';
import { check, random, search, used, UnsplashError } from './unsplash.js';

export { coverOf, positionOf, COVER, COVER_POSITION, COVER_BY, COVER_BY_LINK, NO_COVER, type CoverSource } from './cover.js';
export type { Photo } from './unsplash.js';

/** The person's Unsplash key, as kept. */
const KEY_FILE = 'unsplash';

async function keyOf(ctx: PersonContext): Promise<string | null> {
  const text = await ctx.kept(KEY_FILE).read();
  if (!text) return null;
  try {
    const key = (JSON.parse(text) as { key?: unknown }).key;
    return typeof key === 'string' && key ? key : null;
  } catch {
    return null;
  }
}

/** Unsplash asked: its refusal a route's, `conflict` where the key is the trouble (the picker asks for one), else `unavailable`. */
async function asking<T>(p: Promise<T>): Promise<T> {
  try {
    return await p;
  } catch (e) {
    if (e instanceof UnsplashError) throw routeError(e.key ? 'conflict' : 'unavailable', e.message);
    throw e;
  }
}

/** The person's key, or the refusal that asks for one. */
async function needKey(ctx: PersonContext): Promise<string> {
  const key = await keyOf(ctx);
  if (!key) throw routeError('conflict', 'Searching Unsplash needs your access key.');
  return key;
}

export const coverFeature = defineHost({
  id: 'cover',
  person(ctx) {
    return {
      routes: [
        // Whether a key is kept (never the key itself).
        route(KEY, async () => ({ has: (await keyOf(ctx)) !== null })),
        // A key kept, once Unsplash takes it.
        route(KEEP_KEY, async ({ body }) => {
          const key = body.key.trim();
          if (!/^[A-Za-z0-9_-]{20,100}$/.test(key)) throw routeError('bad-request', 'That is not an Unsplash access key: it is the long line of letters and digits under Keys, in your app on Unsplash.');
          await asking(check(key));
          await ctx.kept(KEY_FILE).write(JSON.stringify({ key }));
          return { has: true };
        }),
        route(FORGET_KEY, async () => {
          await ctx.kept(KEY_FILE).remove();
          return { has: false };
        }),
        // Photos for words: `q`, and `page` from 1.
        route(SEARCH, async ({ query }) => {
          const q = query.q.trim();
          if (!q) throw routeError('bad-request', 'Search for something.');
          return asking(search(await needKey(ctx), q, query.page || 1));
        }),
        // A photo by chance (0419), for Add cover: not yet told to Unsplash, which `unsplash/used` does once it is set.
        route(RANDOM, async () => asking(random(await needKey(ctx)))),
        // A photo chosen, told to Unsplash (its `downloadLocation`).
        route(USED, async ({ body }) => {
          await asking(used(await needKey(ctx), body.downloadLocation));
          return { ok: true as const };
        }),
      ],
    };
  },
  workspace(ctx) {
    const cache = new CoverCache(() => ctx.cacheDir());
    return {
      routes: [
        // An Unsplash cover's picture (`url`), from this computer's cache, fetched into it the first time.
        route(PICTURE, async ({ query }) => {
          try {
            const { data, type } = await cache.get(query.url);
            return { data, type };
          } catch (e) {
            throw routeError('unavailable', (e as Error).message);
          }
        }),
      ],
    };
  },
});

export default coverFeature;
