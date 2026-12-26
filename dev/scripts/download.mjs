// A file a build fetches, asked for again where the server or the way to it fails for the moment. The 0.37.2 release
// stood still two hours for one 503 from GitHub, on one font.
//
// Only what may pass is tried again: no answer, an answer broken off, and 408, 429 and 5xx. A 404 is said at once, and
// whether the bytes are the ones expected is the caller's to check, once: another try would bring the same.

import { Buffer } from 'node:buffer';
import { stdout } from 'node:process';
import { setTimeout as pause } from 'node:timers/promises';

/** How long is waited before each try after the first: a minute and a half in all. */
const WAITS = [2_000, 8_000, 20_000, 60_000];

const passing = (status) => status === 408 || status === 429 || status >= 500;

/** The bytes at `url`; throws, saying the address and why, where they cannot be had. `waits`: before each further try, none for asking once. */
export async function download(url, { waits = WAITS, say = (m) => stdout.write(`${m}\n`) } = {}) {
  for (let i = 0; ; i++) {
    let why;
    let cause;
    try {
      const res = await globalThis.fetch(url, { redirect: 'follow' });
      if (res.ok) return Buffer.from(await res.arrayBuffer());
      why = `${url}: ${res.status}`;
      await res.body?.cancel().catch(() => undefined);
      if (!passing(res.status)) throw Object.assign(new Error(why), { final: true });
    } catch (e) {
      if (e.final) throw e;
      why ??= `${url}: ${e.cause?.message ?? e.message}`;
      cause = e;
    }
    if (i >= waits.length) throw new Error(i ? `${why} (tried ${i + 1} times)` : why, { cause });
    say(`${why}; trying again in ${Math.round(waits[i] / 1000)} s`);
    await pause(waits[i]);
  }
}
