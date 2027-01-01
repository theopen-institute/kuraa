// A reading of this device's own host asked again where it was not reached (1153). No network lies between them, so
// the host is not answering because the app is coming back to the front, or is starting it again: on a phone it is
// frozen with its page, which loses what was on its way, and it listens again only a moment after the page is awake
// (1083). Each part of the page took that moment for a failure, and said so. So what asks waits for it here, for all of
// them: a reading only, as a change not answered may have been made; and a host elsewhere fails at once, as ever.
import { RouteError } from '@kuraa-writer/feature-kit';
import { HERE_MOST_MS, hostOnThisDevice } from '@kuraa-writer/session/client';
import { onCameBack } from './cameBack.js';

/** How long a host not reached is asked again, from the first time or from coming back: longer than an app takes to start its own again (1015). */
export const AGAIN_FOR_MS = 12_000;
/** The first wait, doubled each time up to the second; while the page is hidden, where no one waits, up to HERE_MOST_MS. */
const FIRST_MS = 100;
const MOST_MS = 1000;

/** Each time the page came back to the front, counted, and those waiting then, who ask at once. */
let backs = 0;
const waiting = new Set<() => void>();
let following = false;
function follow(): void {
  if (following) return;
  following = true;
  onCameBack(() => {
    backs++;
    for (const go of [...waiting]) go();
  });
}

const hidden = () => typeof document !== 'undefined' && document.hidden;

/** So long, or until the page comes back to the front; refused as `signal` is aborted. */
function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((done, refused) => {
    const over = () => {
      clearTimeout(timer);
      waiting.delete(go);
      signal?.removeEventListener('abort', stop);
    };
    const go = () => {
      over();
      done();
    };
    const stop = () => {
      over();
      refused(signal!.reason as Error);
    };
    const timer = setTimeout(go, ms);
    waiting.add(go);
    signal?.addEventListener('abort', stop, { once: true });
  });
}

/**
 * `ask`, a request by `method` of the host at `baseUrl`: where that is this device's and the request a reading, asked
 * again while the host is not reached (a RouteError of status 0), for AGAIN_FOR_MS. That time is counted anew as the page
 * comes back to the front, and is not over while it is hidden: a page frozen with its app finds it long gone as it wakes.
 */
export async function askAgain<T>(baseUrl: string, method: string, ask: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  if (method !== 'GET' || !hostOnThisDevice(baseUrl)) return ask();
  follow();
  let since: number | null = null;
  let back = backs;
  let ms = FIRST_MS;
  for (;;) {
    try {
      return await ask();
    } catch (e) {
      if (!(e instanceof RouteError) || e.status !== 0 || signal?.aborted) throw e;
      if (since === null || back !== backs) {
        since = Date.now();
        back = backs;
        ms = FIRST_MS;
      } else if (Date.now() - since >= AGAIN_FOR_MS && !hidden()) throw e;
    }
    await wait(ms, signal);
    ms = Math.min(ms * 2, hidden() ? HERE_MOST_MS : MOST_MS);
  }
}
