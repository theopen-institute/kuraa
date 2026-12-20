// Codes good once, for a minute, that a page trades for its hub's access code (0976; @kuraa-writer/kernel/once). The
// desktop app's Open in Browser has its hub make one (apps/tauri's `once`) and hands the browser that, not the access
// code: what starts a browser has its address on its command line, which every account on the computer can read
// (`ps`, /proc), and on Linux for as long as that browser runs. The page trades it at once (HUB_OPEN's one path that is
// not a file), and goes on as if it had been given the access code.
//
// A code is 32 random bytes, kept only in memory (as its digest), never written; a few at most at once, the oldest let
// go of; gone a minute after it is made; compared in time that does not depend on where it differs. The right code is
// spent by its first trade. A try that fails (a wrong code, none, a request the hub would not otherwise answer) spends
// nothing: a code of 32 random bytes is not guessed in its minute, and were the codes waiting spent by any failed try,
// a page of any site open in the browser, which can send this request though it cannot read the answer, would keep
// Open in Browser from ever working. A failed trade says nothing of why.
// Only a hub the device's app can ask has them (its owner's, on this computer alone): never a server's, nor a server
// device's, which answer the trade as any request without the code.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { hashing, randomBytes, sameSecret } from './base/crypto.js';
import { readBody, send } from './http-core.js';
import { originAllowed, type RequestGate } from './origins.js';

/** How long a code is good for. */
export const ONCE_LASTS_MS = 60_000;

/** How many codes may wait at once: one per Open in Browser, a few chosen in a row. */
export const ONCE_MOST = 4;

/** The most a code's trade may send: `{ "code": "…" }`. */
const ONCE_BODY = 1024;

interface Waiting {
  digest: Buffer;
  until: number;
}

const digest = (s: string): Buffer => hashing('sha256').update(s).digest();

export class OnceCodes {
  private waiting: Waiting[] = [];

  constructor(private readonly o: { now?: () => number; lasts?: number; most?: number } = {}) {}

  private now(): number {
    return this.o.now?.() ?? Date.now();
  }

  /** A new code, good once and for a minute. */
  mint(): string {
    const code = randomBytes(32).toString('base64url');
    const now = this.now();
    this.waiting = this.waiting.filter((w) => w.until > now);
    this.waiting.push({ digest: digest(code), until: now + (this.o.lasts ?? ONCE_LASTS_MS) });
    const most = this.o.most ?? ONCE_MOST;
    if (this.waiting.length > most) this.waiting = this.waiting.slice(-most);
    return code;
  }

  /**
   * Whether `given` is a code made here and still good: spent if so; if not, nothing is (see above). Each waiting code
   * is compared, whichever matches.
   */
  take(given: unknown): boolean {
    const now = this.now();
    const asked = typeof given === 'string' && given.length > 0 && given.length <= 256 ? digest(given) : null;
    let found: Waiting | null = null;
    for (const w of this.waiting) {
      const same = asked !== null && sameSecret(asked, w.digest);
      if (same && w.until > now) found = w;
    }
    // The one traded, and those whose minute is over, let go of.
    this.waiting = this.waiting.filter((w) => w !== found && w.until > now);
    return found !== null;
  }

  /** How many codes wait (tests). */
  get size(): number {
    return this.waiting.length;
  }
}

/**
 * The trade, a POST of `{ code }`: the access code for a code made here, to a request the hub would answer otherwise
 * (its Host checked before: hub-routes.ts; a page at another origin only where the hub lets it read, as CORS says);
 * anything else refused as a request without the code is (401), no code spent.
 */
export async function tradeOnce(codes: OnceCodes, token: string, gate: RequestGate, req: IncomingMessage, res: ServerResponse): Promise<void> {
  let given: unknown;
  if (originAllowed(req, gate)) {
    try {
      given = (await readBody(req, ONCE_BODY)).code;
    } catch {
      given = undefined;
    }
  }
  if (codes.take(given)) return send(res, 200, { token });
  send(res, 401, { error: 'Unauthorized' });
}
