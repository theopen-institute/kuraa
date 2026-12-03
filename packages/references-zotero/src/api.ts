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
const TOO_LARGE = 'That attachment’s file is too large to bring here.';
const typeOf = (r: Response) => (r.headers.get('content-type') ?? '').split(';')[0]!.trim();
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
  patch(path: string, body: unknown, version: number, o: { gone?: boolean } = {}): Promise<Answer<null>> {
    // `gone`: 404 an answer too (0251: an annotation deleted in Zotero), not a library or key that is wrong.
    return this.send<null>('PATCH', new URL(this.base + path), { 'Content-Type': 'application/json', 'If-Unmodified-Since-Version': String(version) }, JSON.stringify(body), o.gone ? [412, 404] : [412]);
  }

  /**
   * DELETE an object (0251: an annotation whose mark was erased), only if it is still at `version`: 204 done, 412
   * changed meanwhile, 404 gone already, each an answer; any other failure throws in words.
   */
  delete(path: string, version: number): Promise<Answer<null>> {
    return this.send<null>('DELETE', new URL(this.base + path), { 'If-Unmodified-Since-Version': String(version) }, undefined, [412, 404]);
  }

  /**
   * A file of an attachment (0177: a note's image): Zotero answers with a redirect to where it keeps files, which is
   * fetched without the key (it goes to Zotero alone). At most `max` bytes; throws, in words, otherwise.
   */
  async download(path: string, max = 25 * 1024 * 1024): Promise<{ bytes: Uint8Array; type: string }> {
    const r = await this.fileAnswer(path, AbortSignal.timeout(TIMEOUT_MS));
    const bytes = new Uint8Array(await r.arrayBuffer());
    if (bytes.length > max) throw new Error(TOO_LARGE);
    return { bytes, type: typeOf(r) };
  }

  /**
   * The same, as it comes (0185: its progress shown): its type, its size where it is said, and its bytes as they
   * arrive, at most `max` (throwing, in words, past it). It waits as long for the answer, and as long between one
   * piece of it and the next, as any request does; stopped early (`return`), the rest is not fetched.
   */
  async downloadStream(path: string, max = 25 * 1024 * 1024): Promise<{ type: string; size: number | null; body: AsyncIterable<Uint8Array> }> {
    const stop = new AbortController();
    let timer = setTimeout(() => stop.abort(), TIMEOUT_MS);
    const wait = () => {
      clearTimeout(timer);
      timer = setTimeout(() => stop.abort(), TIMEOUT_MS);
    };
    let r: Response;
    try {
      r = await this.fileAnswer(path, stop.signal);
    } catch (e) {
      clearTimeout(timer);
      throw e;
    }
    const said = Number(r.headers.get('content-length'));
    const size = r.headers.has('content-length') && Number.isFinite(said) && said >= 0 ? said : null;
    if (size !== null && size > max) {
      clearTimeout(timer);
      void r.body?.cancel().catch(() => undefined);
      throw new Error(TOO_LARGE);
    }
    const stream = r.body;
    async function* body(): AsyncGenerator<Uint8Array> {
      if (!stream) return void clearTimeout(timer);
      const reader = stream.getReader();
      let got = 0;
      let done = false;
      try {
        for (;;) {
          wait();
          let piece: ReadableStreamReadResult<Uint8Array>;
          try {
            piece = await reader.read();
          } catch (e) {
            throw new Error(`Zotero stopped sending the file: ${(e as Error).message}`, { cause: e });
          }
          if (piece.done) return void (done = true);
          got += piece.value.length;
          if (got > max) throw new Error(TOO_LARGE);
          yield piece.value;
        }
      } finally {
        clearTimeout(timer);
        if (!done) void reader.cancel().catch(() => undefined);
      }
    }
    return { type: typeOf(r), size, body: body() };
  }

  /** An attachment's file asked of Zotero, and where Zotero sends to asked without the key: the answer, if a good one; throws, in words, otherwise. */
  private async fileAnswer(path: string, signal: AbortSignal): Promise<Response> {
    const ask = (url: URL | string, headers: Record<string, string>) => this.fetch(url, { headers, redirect: 'manual', signal });
    let r: Response;
    try {
      r = await ask(new URL(this.base + path), { 'Zotero-API-Key': this.key, 'Zotero-API-Version': '3' });
      const to = r.headers.get('location');
      if (r.status >= 300 && r.status < 400 && to) r = await ask(new URL(to, this.base), {});
    } catch (e) {
      throw new Error(`Zotero could not be reached: ${(e as Error).message}`, { cause: e });
    }
    if (!r.ok) throw new Error(r.status === 404 ? 'Zotero has no file for that attachment.' : `Zotero answered ${r.status} for an attachment’s file.`);
    return r;
  }

  /** `answers`: statuses given back as answers (with no body) rather than thrown. */
  private async send<T>(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: URL, headers: Record<string, string>, body?: string, answers: number[] = []): Promise<Answer<T>> {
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
      // A write with Zotero's write token, answered by a gateway that did not reach it (0251's spike: a 502 that had
      // done nothing), is sent again as it was: the token makes Zotero do it once whatever happened the first time.
      const gateway = (r.status === 502 || r.status === 504) && method === 'POST' && 'Zotero-Write-Token' in headers;
      if ((r.status === 429 || r.status === 503 || gateway) && attempt < RETRIES) {
        const after = Number(r.headers.get('retry-after'));
        await this.sleep((after > 0 ? after : 2 ** attempt * 5) * 1000);
        continue;
      }
      const version = r.headers.get('last-modified-version');
      const total = r.headers.get('total-results');
      const meta = { status: r.status, version: version === null ? null : Number(version), total: total === null ? null : Number(total) };
      if (r.status === 304 || r.status === 204 || answers.includes(r.status)) return { ...meta, body: null as T };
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
