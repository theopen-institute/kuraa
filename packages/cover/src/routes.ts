// Header art's routes (0417 §8), defined once: its host parts serve them (./index.ts: the person's, Unsplash; the
// workspace's, a cover's picture) and its page asks them (./CoverPicker.vue, ./CoverBand.vue, ./random.ts).
//
// Where Unsplash wants the person's key (none kept, or Unsplash refuses it), a route fails with `conflict`, and the
// picker asks for a key; where Unsplash cannot be reached or fails, with `unavailable`.
import { BYTES, defineRoute } from '@kuraa/feature-kit';
import { z } from 'zod';

/** A photo as the picker shows it and a cover keeps it (unsplash.ts, Photo). */
const Photo = z.object({
  id: z.string(),
  alt: z.string(),
  color: z.string().nullable(),
  width: z.number(),
  height: z.number(),
  thumb: z.string(),
  image: z.string(),
  by: z.string(),
  byLink: z.string(),
  downloadLocation: z.string(),
});

const Has = z.object({ has: z.boolean() });

/** Whether the person's Unsplash key is kept (never the key itself). */
export const KEY = defineRoute({ method: 'GET', path: 'unsplash/key', reply: Has });

/** The person's Unsplash key kept, once Unsplash takes it. */
export const KEEP_KEY = defineRoute({
  method: 'POST',
  path: 'unsplash/key',
  body: z.object({ key: z.string('That is not an Unsplash access key: it is the long line of letters and digits under Keys, in your app on Unsplash.') }),
  reply: Has,
});

/** The person's Unsplash key forgotten. */
export const FORGET_KEY = defineRoute({ method: 'DELETE', path: 'unsplash/key', reply: Has });

/** Photos for words (`q`), a page of them (`page`, from 1). */
export const SEARCH = defineRoute({
  method: 'GET',
  path: 'unsplash/search',
  query: z.object({ q: z.string('Search for something.'), page: z.coerce.number().optional() }),
  reply: z.object({ photos: z.array(Photo), pages: z.number() }),
});

/** A photo by chance (0419), for Add cover: not yet told to Unsplash, which USED does once it is set. */
export const RANDOM = defineRoute({ method: 'GET', path: 'unsplash/random', reply: Photo });

/** A photo chosen, told to Unsplash (its `downloadLocation`). */
export const USED = defineRoute({
  method: 'POST',
  path: 'unsplash/used',
  body: z.object({ downloadLocation: z.string('downloadLocation: the address Unsplash gave') }),
  reply: z.object({ ok: z.literal(true) }),
});

/** An Unsplash cover's picture (`url`), from this computer's cache, fetched into it the first time. */
export const PICTURE = defineRoute({
  method: 'GET',
  path: 'image',
  query: z.object({ url: z.string() }),
  reply: BYTES,
});
