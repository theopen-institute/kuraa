// Requests to a cloud voice service, the same for every one: a time limit, a request the service was too busy for
// (429) or failed at (5xx) tried again after a while, and a refusal said in words for people, with the service's
// own message where it gives one in any of the usual shapes.

export class VoiceServiceError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'VoiceServiceError';
  }
}

export interface Http {
  /** A request whose answer is JSON. */
  json<T>(url: string, init?: RequestInit): Promise<T>;
  /** A request whose answer is bytes. */
  bytes(url: string, init?: RequestInit): Promise<Uint8Array>;
}

/** The service's own words for what went wrong, from the shapes services use. */
export function serviceMessage(body: unknown): string | null {
  const b = body as Record<string, unknown> | null;
  if (!b || typeof b !== 'object') return typeof body === 'string' && body.trim() ? body.trim().slice(0, 300) : null;
  const pick = (v: unknown): string | null => {
    if (typeof v === 'string' && v.trim()) return v.trim();
    if (Array.isArray(v)) return pick(v[0]);
    if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>;
      return pick(o.message ?? o.msg ?? o.detail ?? o.error_description ?? null);
    }
    return null;
  };
  return pick(b.error) ?? pick(b.detail) ?? pick(b.message) ?? pick(b.errors) ?? null;
}

const pause = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(t);
      reject(signal.reason as Error);
    }, { once: true });
  });

/**
 * Requests to one service (`label`, for what is said), each given `timeoutMs`, tried `tries` times where the service
 * was busy or failed. `fetchImpl` stands in for fetch (tests).
 */
export function http(label: string, o: { signal?: AbortSignal; timeoutMs?: number; tries?: number; fetchImpl?: typeof fetch } = {}): Http {
  const f = o.fetchImpl ?? fetch;
  const tries = o.tries ?? 3;
  async function send(url: string, init: RequestInit = {}): Promise<Response> {
    for (let attempt = 1; ; attempt++) {
      const signal = AbortSignal.any([AbortSignal.timeout(o.timeoutMs ?? 60_000), ...(o.signal ? [o.signal] : [])]);
      let res: Response;
      try {
        res = await f(url, { ...init, signal });
      } catch (e) {
        if (o.signal?.aborted) throw e;
        if ((e as Error).name === 'TimeoutError') throw new VoiceServiceError(`${label} did not answer in time.`, 504);
        if (attempt < tries) {
          await pause(500 * attempt, o.signal);
          continue;
        }
        throw new VoiceServiceError(`${label} could not be reached: ${(e as Error).message}`, 502);
      }
      if (res.ok) return res;
      const text = await res.text().catch(() => '');
      let body: unknown = text;
      try {
        body = JSON.parse(text);
      } catch {
        // Not JSON: its text.
      }
      const said = serviceMessage(body);
      if ((res.status === 429 || res.status >= 500) && attempt < tries) {
        const after = Number(res.headers.get('retry-after'));
        await pause(Number.isFinite(after) && after > 0 ? Math.min(after, 10) * 1000 : 800 * attempt, o.signal);
        continue;
      }
      const why = said ? ` (${said})` : '';
      if (res.status === 401) throw new VoiceServiceError(`${label} did not accept your key${why}.`, 401);
      if (res.status === 403) throw new VoiceServiceError(`${label} refused this with your key${why}.`, 403);
      if (res.status === 402) throw new VoiceServiceError(`${label} says your account cannot pay for this${why}.`, 402);
      if (res.status === 429) throw new VoiceServiceError(`${label} is busy, or your account has used what it may for now${why}.`, 429);
      throw new VoiceServiceError(`${label} could not do this (${res.status})${why}.`, res.status);
    }
  }
  return {
    json: async <T>(url: string, init?: RequestInit) => (await (await send(url, init)).json()) as T,
    bytes: async (url: string, init?: RequestInit) => new Uint8Array(await (await send(url, init)).arrayBuffer()),
  };
}
