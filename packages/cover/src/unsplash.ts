// Unsplash's API (0414), asked with the person's own access key: photos searched, and a photo chosen told to Unsplash
// (its `download_location`), as its guidelines require. Asked through the `fetch` given (the part's, 0417 §9, which
// reaches only the hosts the feature declares), never the platform's own. What a photo is shown with comes back as Unsplash gives it:
// its addresses (hotlinked, as Unsplash asks), its photographer and their page.
import { UNSPLASH_IMAGES, withReferral } from './cover.js';

const API = 'https://api.unsplash.com';
/** How long Unsplash is waited for. */
const WAIT_MS = 15_000;
/** Photos to a page of results. */
const PER_PAGE = 24;

/** A photo as the picker shows it and a cover keeps it. */
export interface Photo {
  id: string;
  /** What it shows, in words, where Unsplash has them. */
  alt: string;
  /** Its colour, to fill its place while it loads. */
  color: string | null;
  width: number;
  height: number;
  /** A small copy, for the picker. */
  thumb: string;
  /** The copy a cover keeps: as wide as a wide window needs. */
  image: string;
  /** Who took it, and their page on Unsplash (with the referral Unsplash asks for). */
  by: string;
  byLink: string;
  /** Where choosing it is told to Unsplash. */
  downloadLocation: string;
}

/** Unsplash refused, or could not be reached: in words for people. `key`: the key is the trouble. */
export class UnsplashError extends Error {
  constructor(message: string, readonly key = false) {
    super(message);
  }
}

/** The network as a part has it (`ctx.fetch`). */
export type Fetch = (input: string | URL, init?: RequestInit) => Promise<Response>;

async function ask(key: string, url: string, f: Fetch): Promise<unknown> {
  let res: Response;
  try {
    res = await f(url, { headers: { authorization: `Client-ID ${key}`, 'accept-version': 'v1' }, signal: AbortSignal.timeout(WAIT_MS) });
  } catch (e) {
    // Refused by the part's network (0417 §9): said as it is, not as being offline.
    if ((e as Error).name === 'NotAllowed') throw e;
    throw new UnsplashError('Unsplash could not be reached. Are you online?');
  }
  if (res.status === 401) throw new UnsplashError('Unsplash does not accept this access key.', true);
  if (res.status === 403 || res.status === 429) {
    const text = await res.text().catch(() => '');
    if (/rate limit/i.test(text) || res.status === 429) throw new UnsplashError('This access key has made as many searches as Unsplash allows for the hour. Try again later.');
    throw new UnsplashError('Unsplash refused this access key.', true);
  }
  if (!res.ok) throw new UnsplashError(`Unsplash answered ${res.status}.`);
  return res.json();
}

type RawPhoto = {
  id?: unknown; alt_description?: unknown; description?: unknown; color?: unknown; width?: unknown; height?: unknown;
  urls?: { raw?: unknown; small?: unknown; thumb?: unknown };
  links?: { download_location?: unknown };
  user?: { name?: unknown; links?: { html?: unknown } };
};

const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** A photo as Unsplash describes it, or null where it lacks what one is shown with. */
function photoOf(r: RawPhoto): Photo | null {
  const raw = str(r.urls?.raw);
  const thumb = str(r.urls?.small) || str(r.urls?.thumb);
  const downloadLocation = str(r.links?.download_location);
  if (!str(r.id) || !raw || !thumb || !downloadLocation) return null;
  // The raw address with Unsplash's sizing (imgix's): as wide as a wide window, never larger than the photo.
  const image = new URL(raw);
  if (image.hostname !== UNSPLASH_IMAGES) return null;
  for (const [k, v] of Object.entries({ w: '2400', q: '80', fm: 'jpg', fit: 'max' })) image.searchParams.set(k, v);
  return {
    id: str(r.id),
    alt: str(r.alt_description) || str(r.description),
    color: str(r.color) || null,
    width: typeof r.width === 'number' ? r.width : 0,
    height: typeof r.height === 'number' ? r.height : 0,
    thumb,
    image: image.toString(),
    by: str(r.user?.name) || 'Someone on Unsplash',
    byLink: withReferral(str(r.user?.links?.html) || 'https://unsplash.com/'),
    downloadLocation,
  };
}

/** Photos for these words, a page at a time (from 1), wide ones first: those found, and how many pages there are. */
export async function search(key: string, query: string, page: number, f: Fetch): Promise<{ photos: Photo[]; pages: number }> {
  const url = new URL(`${API}/search/photos`);
  url.searchParams.set('query', query);
  url.searchParams.set('page', String(Math.max(1, Math.floor(page))));
  url.searchParams.set('per_page', String(PER_PAGE));
  url.searchParams.set('orientation', 'landscape');
  url.searchParams.set('content_filter', 'high');
  const body = (await ask(key, url.toString(), f)) as { results?: RawPhoto[]; total_pages?: unknown };
  const photos = (body.results ?? []).map(photoOf).filter((p): p is Photo => p !== null);
  return { photos, pages: typeof body.total_pages === 'number' ? body.total_pages : 1 };
}

/** What a cover by chance is looked for as (0419): wide, quiet subjects that suit a band over a title. */
export const RANDOM_SUBJECTS = ['landscape', 'mountains', 'ocean', 'forest', 'sky', 'desert', 'lake', 'flowers', 'texture', 'abstract', 'architecture', 'paper'];

/** A photo by chance (0419), of one of the subjects above, wide; `chance` says which subject. */
export async function random(key: string, f: Fetch, chance: () => number = Math.random): Promise<Photo> {
  const url = new URL(`${API}/photos/random`);
  url.searchParams.set('query', RANDOM_SUBJECTS[Math.floor(chance() * RANDOM_SUBJECTS.length)] ?? 'landscape');
  url.searchParams.set('orientation', 'landscape');
  url.searchParams.set('content_filter', 'high');
  const photo = photoOf((await ask(key, url.toString(), f)) as RawPhoto);
  if (!photo) throw new UnsplashError('Unsplash gave a photo without what it is shown with.');
  return photo;
}

/** Tell Unsplash a photo was chosen (its guidelines: a download), by the address it gave for that; only one of Unsplash's own. */
export async function used(key: string, downloadLocation: string, f: Fetch): Promise<void> {
  let u: URL;
  try {
    u = new URL(downloadLocation);
  } catch {
    throw new UnsplashError('Not an address Unsplash gave.');
  }
  if (u.protocol !== 'https:' || u.hostname !== 'api.unsplash.com') throw new UnsplashError('Not an address Unsplash gave.');
  await ask(key, u.toString(), f);
}

/** Check a key works, by one search for one photo: rejects, saying why, where it does not. */
export async function check(key: string, f: Fetch): Promise<void> {
  const url = `${API}/search/photos?query=paper&per_page=1`;
  await ask(key, url, f);
}
