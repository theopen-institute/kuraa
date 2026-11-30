// Zotero's web API (version 3), as far as reading a library needs: who a key
// is, its groups, and items by version. Every request carries the key in a
// header (never in an address), heeds what Zotero asks of clients (Backoff,
// Retry-After on 429 and 503), and fails in words for people.

export const ZOTERO_API = 'https://api.zotero.org';

export interface ApiOptions {
  /** Zotero's API, for tests: https://api.zotero.org. */
  base?: string;
  fetch?: typeof fetch;
  /** Waiting, for tests. */
  sleep?: (ms: number) => Promise<void>;
}

export interface Answer<T> {
  status: number;
  body: T;
  /** Last-Modified-Version: the library's version this answer is at. */
  version: number | null;
  /** Total-Results, where Zotero gives it. */
  total: number | null;
}

const RETRIES = 3;
const TIMEOUT_MS = 30_000;
const sleeper = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export class ZoteroApi {
  private readonly base: string;
  private readonly fetch: typeof fetch;
  private readonly sleep: (ms: number) => Promise<void>;
  /** Asked by Zotero to wait until then (Backoff) before the next request. */
  private backoffUntil = 0;

  constructor(private readonly key: string, o: ApiOptions = {}) {
    this.base = (o.base ?? ZOTERO_API).replace(/\/+$/, '');
    this.fetch = o.fetch ?? globalThis.fetch;
    this.sleep = o.sleep ?? sleeper;
  }

  /** GET a path with a query; 304 is an answer (with no body), any other failure throws in words. */
  get<T>(path: string, query: Record<string, string | number> = {}, headers: Record<string, string> = {}): Promise<Answer<T>> {
    const url = new URL(this.base + path);
    for (const [k, v] of Object.entries(query)) url.searchParams.set(k, String(v));
    return this.send<T>('GET', url, headers);
  }

  /**
   * POST JSON to a path (0177, step 3: writing). `writeToken`: Zotero's Zotero-Write-Token, so a request sent again
   * after a lost answer is not done twice. A failure throws in words; 412 (changed meanwhile) among them.
   */
  post<T>(path: string, body: unknown, headers: Record<string, string> = {}): Promise<Answer<T>> {
    return this.send<T>('POST', new URL(this.base + path), { 'Content-Type': 'application/json', ...headers }, JSON.stringify(body));
  }

  /**
   * PATCH an object (0177, step 3: a note changed), only if it is still at `version` (If-Unmodified-Since-Version):
   * 412 is an answer, not an error (it changed meanwhile), as 204 is (done, the new version in `version`).
   */
  patch(path: string, body: unknown, version: number): Promise<Answer<null>> {
    return this.send<null>('PATCH', new URL(this.base + path), { 'Content-Type': 'application/json', 'If-Unmodified-Since-Version': String(version) }, JSON.stringify(body));
  }

  /**
   * A file of an attachment (0177: a note's image): Zotero answers with a redirect to where it keeps files, which is
   * fetched without the key (it goes to Zotero alone). At most `max` bytes; throws, in words, otherwise.
   */
  async download(path: string, max = 25 * 1024 * 1024): Promise<{ bytes: Uint8Array; type: string }> {
    const ask = (url: URL | string, headers: Record<string, string>) => this.fetch(url, { headers, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) });
    let r: Response;
    try {
      r = await ask(new URL(this.base + path), { 'Zotero-API-Key': this.key, 'Zotero-API-Version': '3' });
      const to = r.headers.get('location');
      if (r.status >= 300 && r.status < 400 && to) r = await ask(new URL(to, this.base), {});
    } catch (e) {
      throw new Error(`Zotero could not be reached: ${(e as Error).message}`, { cause: e });
    }
    if (!r.ok) throw new Error(r.status === 404 ? 'Zotero has no file for that attachment.' : `Zotero answered ${r.status} for an attachment’s file.`);
    const bytes = new Uint8Array(await r.arrayBuffer());
    if (bytes.length > max) throw new Error('That attachment’s file is too large to bring here.');
    return { bytes, type: (r.headers.get('content-type') ?? '').split(';')[0]!.trim() };
  }

  private async send<T>(method: 'GET' | 'POST' | 'PATCH', url: URL, headers: Record<string, string>, body?: string): Promise<Answer<T>> {
    for (let attempt = 0; ; attempt++) {
      const wait = this.backoffUntil - Date.now();
      if (wait > 0) await this.sleep(wait);
      let r: Response;
      try {
        r = await this.fetch(url, {
          method,
          headers: { 'Zotero-API-Key': this.key, 'Zotero-API-Version': '3', ...headers },
          ...(body !== undefined ? { body } : {}),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
      } catch (e) {
        throw new Error(`Zotero could not be reached: ${(e as Error).message}`, { cause: e });
      }
      const backoff = Number(r.headers.get('backoff'));
      if (backoff > 0) this.backoffUntil = Date.now() + backoff * 1000;
      if ((r.status === 429 || r.status === 503) && attempt < RETRIES) {
        const after = Number(r.headers.get('retry-after'));
        await this.sleep((after > 0 ? after : 2 ** attempt * 5) * 1000);
        continue;
      }
      const version = r.headers.get('last-modified-version');
      const total = r.headers.get('total-results');
      const meta = { status: r.status, version: version === null ? null : Number(version), total: total === null ? null : Number(total) };
      if (r.status === 304 || r.status === 204 || (r.status === 412 && method === 'PATCH')) return { ...meta, body: null as T };
      if (!r.ok) throw new Error(await problem(r, method));
      return { ...meta, body: (await r.json()) as T };
    }
  }
}

/** What a failed answer means, for people. */
async function problem(r: Response, method = 'GET'): Promise<string> {
  const said = (await r.text().catch(() => '')).trim().slice(0, 200);
  if (r.status === 403 && method !== 'GET') return 'Zotero did not let this API key change this library: give it write access in Zotero’s settings.';
  if (r.status === 403) return 'Zotero did not accept this API key, or it does not allow reading this library.';
  if (r.status === 412) return 'The note changed in Zotero meanwhile.';
  if (r.status === 404) return 'Zotero has no such library, or this API key cannot reach it.';
  if (r.status === 429 || r.status === 503) return 'Zotero asked Kuraa to wait: try again in a few minutes.';
  return `Zotero answered ${r.status}${said ? `: ${said}` : ''}.`;
}
