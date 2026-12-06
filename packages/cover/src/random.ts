// A cover by chance (0419), for Add cover: a photo from Unsplash, where the person has a key and Unsplash answers;
// else one of the workspace's pictures; else none, and the picker is opened for one chosen. The photo is told to
// Unsplash as it is set, as one chosen in the picker is.
import type { PageContext } from '@kuraa-writer/feature-kit/client';
import { relativeTarget } from '@kuraa-writer/feature-kit/workspace';
import { COVER, COVER_BY, COVER_BY_LINK, IMAGE, NO_COVER } from './cover.js';
import { RANDOM, USED } from './routes.js';

/** What it asks: its routes (the page's), the workspace's files, and the document the cover is for. */
interface Asks {
  route: PageContext['route'];
  files(): { path: string }[];
  path(): string;
}

/** A cover's fields by chance, every other field of a cover taken away; null where there is nothing to take one from. */
export async function randomCover(ctx: Asks, chance: () => number = Math.random): Promise<Record<string, unknown> | null> {
  // No key, no person part (a server's browser seat), or Unsplash not reached: the workspace's pictures instead.
  const photo = await ctx.route(RANDOM).catch(() => null);
  if (photo?.image) {
    void ctx.route(USED, { body: { downloadLocation: photo.downloadLocation } }).catch(() => null);
    return { ...NO_COVER, [COVER]: photo.image, [COVER_BY]: photo.by, [COVER_BY_LINK]: photo.byLink };
  }
  const doc = ctx.path();
  const images = ctx.files().map((f) => f.path).filter((p) => IMAGE.test(p));
  const one = images[Math.floor(chance() * images.length)];
  return one ? { ...NO_COVER, [COVER]: relativeTarget(doc, one) } : null;
}
