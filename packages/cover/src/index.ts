// Header art (0414): a picture across the top of a document's page, kept in its header (cover.ts). The host's half:
//
// - its credential (0417's credentials step): the person's Unsplash access key, entered in Settings › Components ›
//   You, checked against Unsplash and kept by the core with their other keys, never in a workspace;
// - the person's part (HostFeature.person), on a host that manages its person: photos searched with that key; a photo
//   chosen told to Unsplash;
// - the workspace's part: an Unsplash cover's picture, fetched once and kept in this computer's cache (cache.ts),
//   served from there to every page that shows it, offline too.
//
// Both reach Unsplash through their `fetch` (0417 §9): api.unsplash.com, the key's host, and images.unsplash.com, the
// manifest's. Its routes: ./routes.ts.
import { routeError } from '@kuraa-writer/feature-kit';
import { defineHost, route, type PersonContext } from '@kuraa-writer/feature-kit/host';
import { CoverCache } from './cache.js';
import { KEY, PICTURE, RANDOM, SEARCH, USED } from './routes.js';
import { check, random, search, used, UnsplashError } from './unsplash.js';

export { coverOf, positionOf, COVER, COVER_POSITION, COVER_BY, COVER_BY_LINK, NO_COVER, type CoverSource } from './cover.js';
export type { Photo } from './unsplash.js';

/** The person's Unsplash key: its credential's name. */
export const UNSPLASH_KEY = 'unsplash';
/** Where the key was kept before it was a credential (a kept file of the person part's): let go of, said once. */
const OLD_KEY_FILE = 'unsplash';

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
  const key = (await ctx.credential(UNSPLASH_KEY))?.secret;
  if (!key) throw routeError('conflict', 'Searching Unsplash needs your access key: enter it in Settings › Components › You, under Header art.');
  return key;
}

/** A key kept in the old file (before 0417's credentials step), let go of: entered again in Settings, as it now is. */
async function dropOldKey(ctx: PersonContext): Promise<void> {
  const old = ctx.kept(OLD_KEY_FILE);
  if ((await old.read().catch(() => null)) === null) return;
  await old.remove().catch(() => undefined);
  ctx.log('the Unsplash key kept by Header art before is let go of: enter it again in Settings › Components › You, where your keys are kept now');
}

export const coverFeature = defineHost({
  id: 'cover',
  credentials: [
    {
      name: UNSPLASH_KEY,
      label: 'Access key',
      placeholder: 'The Access Key of an app of yours on Unsplash',
      help: 'Sign in at unsplash.com/oauth/applications, make an app, and copy its Access Key. Header art searches Unsplash with it.',
      reach: 'search Unsplash’s photos, and tell Unsplash which you chose',
      travels: true,
      hosts: ['api.unsplash.com'],
      async check(entered, c) {
        const key = entered.secret.trim();
        if (!/^[A-Za-z0-9_-]{20,100}$/.test(key)) throw new Error('That is not an Unsplash access key: it is the long line of letters and digits under Keys, in your app on Unsplash.');
        if (!c.fetch) throw new Error('Unsplash cannot be reached from here.');
        await check(key, c.fetch);
        return { credential: key, account: { name: 'Unsplash' } };
      },
    },
  ],
  person(ctx) {
    void dropOldKey(ctx);
    return {
      routes: [
        // Whether a key is kept (never the key itself), for the picker.
        route(KEY, async () => ({ has: (await ctx.credential(UNSPLASH_KEY)) !== null })),
        // Photos for words: `q`, and `page` from 1.
        route(SEARCH, async ({ query }) => {
          const q = query.q.trim();
          if (!q) throw routeError('bad-request', 'Search for something.');
          return asking(search(await needKey(ctx), q, query.page || 1, ctx.fetch));
        }),
        // A photo by chance (0419), for Add cover: not yet told to Unsplash, which `unsplash/used` does once it is set.
        route(RANDOM, async () => asking(random(await needKey(ctx), ctx.fetch))),
        // A photo chosen, told to Unsplash (its `downloadLocation`).
        route(USED, async ({ body }) => {
          await asking(used(await needKey(ctx), body.downloadLocation, ctx.fetch));
          return { ok: true as const };
        }),
      ],
    };
  },
  workspace(ctx) {
    const cache = new CoverCache(() => ctx.cacheDir(), ctx.fetch);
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
