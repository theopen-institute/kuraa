// Easing off when reMarkable's cloud asks (0287). A 429 ("Too Many Requests") pauses every request the component
// makes, whichever connection or round asked: for as long as the cloud's Retry-After says, and at least a minute,
// doubling with each 429 that follows a pause, to fifteen minutes. A request asked for during a pause is not made:
// it is answered here, with a 429 of our own, so the library fails it at once and the caller says why. After a 429,
// fewer requests go at once (the library's own limit is for a first listing, 0277's 96), until an hour passes with
// no 429.
import type { FetchFunction } from 'rmapi-js/lazy';

export interface PaceLimits {
  /** The first pause after a 429 (ms); each 429 after a pause doubles it. */
  first: number;
  /** The longest pause of our own (ms). */
  most: number;
  /** The longest pause the cloud's Retry-After is taken for (ms). */
  mostAsked: number;
  /** How long after a 429 requests go fewer at once (ms). */
  slowFor: number;
  /** How many go at once then. */
  slow: number;
}

export const PACE: PaceLimits = { first: 60_000, most: 15 * 60_000, mostAsked: 60 * 60_000, slowFor: 60 * 60_000, slow: 16 };

/** The answer given here to a request asked for during a pause: as the cloud's own, not made. */
const PAUSED_BODY = '{"message":"Too Many Requests (paused by Kuraa: not sent)"}';

/** What a Retry-After says, in ms from `now`: seconds, or a date; undefined where it says neither. */
export function retryAfter(header: string | null, now: number): number | undefined {
  if (!header) return undefined;
  const s = header.trim();
  if (/^\d+$/.test(s)) return Number(s) * 1000;
  const at = Date.parse(s);
  return Number.isFinite(at) ? Math.max(0, at - now) : undefined;
}

/** A time of day as people read it in a message: 14:32. */
export const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export class Pace {
  /** When requests may be made again; at or before now, they may be now. */
  until = 0;
  /** Where its one line on each pause goes (the connection's log, once one is open). */
  log: (line: string) => void = () => {};
  /** Pauses in a row, each after the one before ended: what the next is doubled by. */
  private level = 0;
  /** Each request's number, counted as it is made; the first made after the last pause began: a 429 to one before it is of the burst that began it. */
  private made = 0;
  private began = 0;
  /** Until when requests go fewer at once. */
  private slowUntil = 0;
  private inFlight = 0;
  private readonly queued: (() => void)[] = [];

  constructor(
    private readonly send: FetchFunction,
    private readonly limits: PaceLimits = PACE,
    private readonly now: () => number = Date.now,
  ) {}

  /** Whether requests are paused now. */
  paused(): boolean {
    return this.now() < this.until;
  }

  /** `send`, paced: what the library is given as its `fetch`. */
  readonly fetch: FetchFunction = async (url, init) => {
    if (this.paused()) return new Response(PAUSED_BODY, { status: 429, headers: { 'content-type': 'application/json' } });
    await this.slot(init.signal ?? undefined);
    const n = this.made++;
    try {
      const res = await this.send(url, init);
      if (res.status === 429) this.asked(res, n);
      else if (n >= this.began) this.level = 0;
      return res;
    } finally {
      this.release();
    }
  };

  /** A 429 answered to request `n`. */
  private asked(res: Response, n: number): void {
    const now = this.now();
    this.slowUntil = now + this.limits.slowFor;
    // The rest of a burst already paused for: the pause stands as it is.
    if (n < this.began) return;
    const ours = Math.min(this.limits.first * 2 ** this.level, this.limits.most);
    const theirs = Math.min(retryAfter(res.headers.get('retry-after'), now) ?? 0, this.limits.mostAsked);
    this.level++;
    this.began = this.made;
    this.until = now + Math.max(ours, theirs);
    this.log(`reMarkable asked Kuraa to slow down (429): nothing is asked of it until ${clock(this.until)}, and fewer requests at once for an hour after.`);
  }

  /** A place among those in flight: at once, unless going fewer at once and they are all taken. */
  private slot(signal: AbortSignal | undefined): Promise<void> {
    if (this.now() >= this.slowUntil || this.inFlight < this.limits.slow) {
      this.inFlight++;
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      const go = () => {
        signal?.removeEventListener('abort', gaveUp);
        this.inFlight++;
        resolve();
      };
      const gaveUp = () => {
        const i = this.queued.indexOf(go);
        if (i >= 0) this.queued.splice(i, 1);
        reject(signal!.reason);
      };
      if (signal?.aborted) return reject(signal.reason);
      signal?.addEventListener('abort', gaveUp, { once: true });
      this.queued.push(go);
    });
  }

  private release(): void {
    this.inFlight--;
    // Going fewer at once no longer: every one waiting goes.
    const room = this.now() >= this.slowUntil ? this.queued.length : this.limits.slow - this.inFlight;
    for (let i = 0; i < room && this.queued.length; i++) this.queued.shift()!();
  }
}
