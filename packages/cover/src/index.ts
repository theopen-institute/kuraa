// Header art (0414): a picture across the top of a document's page, kept in its header (cover.ts). The host's half:
//
// - the person's part (HostFeature.person), on a host that manages its person: their Unsplash access key, kept beside
//   their other keys (`kept`), never in a workspace; photos searched with it; a photo chosen told to Unsplash.
// - the workspace's part: an Unsplash cover's picture, fetched once and kept in this computer's cache (cache.ts),
//   served from there to every page that shows it, offline too.
import { defineFeature, type FeatureResponse, type Json, type PersonContext } from '@kuraa/feature-kit/host';
import { CoverCache } from './cache.js';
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

/** Unsplash's refusal as an answer: 409 with `needsKey` where the key is the trouble, else 502. */
function refused(e: unknown): FeatureResponse {
  if (e instanceof UnsplashError) return { status: e.key ? 409 : 502, body: { message: e.message, needsKey: e.key } };
  return { status: 500, body: { message: (e as Error).message } };
}

const NO_KEY: FeatureResponse = { status: 409, body: { message: 'Searching Unsplash needs your access key.', needsKey: true } };

export const coverFeature = defineFeature({
  id: 'cover',
  label: 'Header art',
  description: 'A picture across the top of a document: one of yours, or a photo found on Unsplash.',
  onByDefault: true,
  person(ctx) {
    return {
      routes: [
        {
          // Whether a key is kept (never the key itself).
          method: 'GET',
          path: 'unsplash/key',
          handle: async (): Promise<FeatureResponse> => ({ body: { has: (await keyOf(ctx)) !== null } }),
        },
        {
          // A key kept, once Unsplash takes it.
          method: 'POST',
          path: 'unsplash/key',
          handle: async (req): Promise<FeatureResponse> => {
            const key = typeof (req.body as { key?: unknown } | undefined)?.key === 'string' ? ((req.body as { key: string }).key).trim() : '';
            if (!/^[A-Za-z0-9_-]{20,100}$/.test(key)) return { status: 400, body: { message: 'That is not an Unsplash access key: it is the long line of letters and digits under Keys, in your app on Unsplash.' } };
            try {
              await check(key);
            } catch (e) {
              return refused(e);
            }
            await ctx.kept(KEY_FILE).write(JSON.stringify({ key }));
            return { body: { has: true } };
          },
        },
        {
          method: 'DELETE',
          path: 'unsplash/key',
          handle: async (): Promise<FeatureResponse> => {
            await ctx.kept(KEY_FILE).remove();
            return { body: { has: false } };
          },
        },
        {
          // Photos for words: `q`, and `page` from 1.
          method: 'GET',
          path: 'unsplash/search',
          handle: async (req): Promise<FeatureResponse> => {
            const q = (req.query.get('q') ?? '').trim();
            if (!q) return { status: 400, body: { message: 'Search for something.' } };
            const key = await keyOf(ctx);
            if (!key) return NO_KEY;
            try {
              const found = await search(key, q, Number(req.query.get('page') ?? 1) || 1);
              return { body: found as unknown as Json };
            } catch (e) {
              return refused(e);
            }
          },
        },
        {
          // A photo by chance (0419), for Add cover: not yet told to Unsplash, which `unsplash/used` does once it is set.
          method: 'GET',
          path: 'unsplash/random',
          handle: async (): Promise<FeatureResponse> => {
            const key = await keyOf(ctx);
            if (!key) return NO_KEY;
            try {
              return { body: (await random(key)) as unknown as Json };
            } catch (e) {
              return refused(e);
            }
          },
        },
        {
          // A photo chosen, told to Unsplash (its `downloadLocation`).
          method: 'POST',
          path: 'unsplash/used',
          handle: async (req): Promise<FeatureResponse> => {
            const at = (req.body as { downloadLocation?: unknown } | undefined)?.downloadLocation;
            if (typeof at !== 'string') return { status: 400, body: { message: 'downloadLocation: the address Unsplash gave' } };
            const key = await keyOf(ctx);
            if (!key) return NO_KEY;
            try {
              await used(key, at);
              return { body: { ok: true } };
            } catch (e) {
              return refused(e);
            }
          },
        },
      ],
    };
  },
  open(ctx) {
    const cache = new CoverCache(() => ctx.cacheDir());
    return {
      routes: [{
        // An Unsplash cover's picture (`url`), from this computer's cache, fetched into it the first time.
        method: 'GET',
        path: 'image',
        handle: async (req): Promise<FeatureResponse> => {
          const url = req.query.get('url') ?? '';
          try {
            const { data, type } = await cache.get(url);
            return { file: { data, type } };
          } catch (e) {
            return { status: 502, body: { message: (e as Error).message } };
          }
        },
      }],
    };
  },
});

export default coverFeature;
