// Unsplash covers kept on this computer (0414): linked in the header, as Unsplash asks, and fetched once, then served
// from the component's folder in the computer's cache (`cacheDir`), never the workspace, offline too. Each by a hash
// of its address; only images.unsplash.com is fetched, only images are kept, none larger than 20 MB. One fetch at a
// time for each address, however many ask; fetched through the part's `fetch` (0417 §9), which reaches only the hosts
// the feature declares.
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { IMAGE_MIME, MAX_IMAGE_BYTES, sniffImage } from '@kuraa-writer/feature-kit/workspace';
import { isUnsplashImage } from './cover.js';
import type { Fetch } from './unsplash.js';

/** How long a picture's server is waited for. */
const WAIT_MS = 30_000;

export interface Cached {
  data: Uint8Array;
  type: string;
}

export class CoverCache {
  private readonly fetching = new Map<string, Promise<Cached>>();

  constructor(private readonly dir: () => string, private readonly f: Fetch) {}

  private fileOf(url: string): string {
    return join(this.dir(), 'unsplash', createHash('sha256').update(url).digest('hex'));
  }

  /** The picture at an Unsplash address: from the cache, else fetched and kept there. Rejects, in words, where it cannot be had. */
  get(url: string): Promise<Cached> {
    if (!isUnsplashImage(url)) return Promise.reject(new Error('Only pictures from Unsplash are fetched for a cover.'));
    let p = this.fetching.get(url);
    if (!p) {
      p = this.read(url).finally(() => this.fetching.delete(url));
      this.fetching.set(url, p);
    }
    return p;
  }

  private async read(url: string): Promise<Cached> {
    const file = this.fileOf(url);
    const kept = await readFile(file).catch(() => null);
    const keptType = kept && sniffImage(kept);
    if (kept && keptType) return { data: kept, type: IMAGE_MIME[keptType] };
    let res: Response;
    try {
      res = await this.f(url, { signal: AbortSignal.timeout(WAIT_MS) });
    } catch (e) {
      if ((e as Error).name === 'NotAllowed') throw e;
      throw new Error('The picture could not be fetched from Unsplash. Are you online?', { cause: e });
    }
    if (!res.ok) throw new Error(`Unsplash answered ${res.status} for the picture.`);
    const length = Number(res.headers.get('content-length') ?? 0);
    if (length > MAX_IMAGE_BYTES) throw new Error('The picture is larger than 20 MB.');
    const data = new Uint8Array(await res.arrayBuffer());
    if (data.length > MAX_IMAGE_BYTES) throw new Error('The picture is larger than 20 MB.');
    const type = sniffImage(data);
    // Shown only as an image, never SVG from elsewhere.
    if (!type || type === 'svg') throw new Error('Unsplash sent something that is not a picture.');
    await mkdir(join(this.dir(), 'unsplash'), { recursive: true });
    const tmp = `${file}.${Date.now()}.${Math.random().toString(36).slice(2)}.part`;
    try {
      await writeFile(tmp, data);
      await rename(tmp, file);
    } catch {
      await rm(tmp, { force: true });
    }
    return { data, type: IMAGE_MIME[type] };
  }
}
