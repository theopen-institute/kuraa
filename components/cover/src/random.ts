// A cover by chance (0419), for Add cover: a photo from Unsplash, where the person has a key and Unsplash answers; else
// none, and the picker is opened for one chosen (0671: never one of the workspace's own pictures by chance, which are
// its content, a screenshot or a scan, not a cover). The photo is told to Unsplash as it is set, as one chosen in the
// picker is.
import type { PageContext } from '@kuraa-writer/page-kit';
import { COVER, COVER_BY, COVER_BY_LINK, NO_COVER } from './cover.js';
import { RANDOM, USED } from './routes.js';

/** What it asks: its routes (the page's). */
interface Asks {
  route: PageContext['route'];
}

/** A cover's fields by chance, every other field of a cover taken away; null where Unsplash gives none. */
export async function randomCover(ctx: Asks): Promise<Record<string, unknown> | null> {
  // No key, no person part (a server's browser server device), or Unsplash not reached: none, and the picker is opened.
  const photo = await ctx.route(RANDOM).catch(() => null);
  if (!photo?.image) return null;
  void ctx.route(USED, { body: { downloadLocation: photo.downloadLocation } }).catch(() => null);
  return { ...NO_COVER, [COVER]: photo.image, [COVER_BY]: photo.by, [COVER_BY_LINK]: photo.byLink };
}
