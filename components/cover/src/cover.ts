// A document's header art (0414), as its header keeps it: `cover`, the picture (a workspace image, written relative to
// the document as an image in it is, or an Unsplash address); `cover-position`, where it is cropped (0 the top, 100
// the bottom); `cover-by` and `cover-by-link`, who took a photo from Unsplash and their page there. Read by the host
// and the page alike: no Node, no DOM.
import { workspacePath } from '@kuraa-writer/feature-kit/workspace';

export const COVER = 'cover';
export const COVER_POSITION = 'cover-position';
export const COVER_BY = 'cover-by';
export const COVER_BY_LINK = 'cover-by-link';

/** Every field of a cover, taken away together. */
export const NO_COVER = { [COVER]: null, [COVER_POSITION]: null, [COVER_BY]: null, [COVER_BY_LINK]: null } as const;

/** A picture in the workspace a cover can be, by its name. */
export const IMAGE = /\.(png|jpe?g|gif|webp|avif)$/i;

/** The only host a cover is fetched from (0414): Unsplash's images. */
export const UNSPLASH_IMAGES = 'images.unsplash.com';

/** Where a cover's picture is: a workspace image (by its path in the workspace), an Unsplash photo, or another web address, which is not fetched. */
export type CoverSource = { kind: 'workspace'; path: string } | { kind: 'unsplash'; url: string } | { kind: 'web'; url: string };

/** An Unsplash image's address, as fetched: https, on Unsplash's image host. */
export function isUnsplashImage(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && u.hostname === UNSPLASH_IMAGES;
  } catch {
    return false;
  }
}

/** A header's `cover` for the document at `doc`, as a source; null where it has none. */
export function coverOf(value: unknown, doc: string): CoverSource | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const v = value.trim();
  if (/^[a-z][a-z0-9+.-]*:/i.test(v)) return isUnsplashImage(v) ? { kind: 'unsplash', url: v } : { kind: 'web', url: v };
  const path = workspacePath(doc, v);
  return path ? { kind: 'workspace', path } : null;
}

/** Where a cover is cropped, 0 (its top) to 100 (its foot): 50 where it says nothing that is one. */
export function positionOf(value: unknown): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 50;
}

/** What Unsplash asks its links to carry (its guidelines' attribution), for an app called Kuraa. */
const REFERRAL = { utm_source: 'kuraa', utm_medium: 'referral' };

/** An Unsplash page's address with the referral Unsplash asks for. */
export function withReferral(url: string): string {
  try {
    const u = new URL(url);
    for (const [k, v] of Object.entries(REFERRAL)) u.searchParams.set(k, v);
    return u.toString();
  } catch {
    return url;
  }
}

/** Unsplash's own page, linked beside a photo's credit. */
export const UNSPLASH_PAGE = withReferral('https://unsplash.com/');
