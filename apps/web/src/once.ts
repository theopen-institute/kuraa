// A code good once that the page trades for its hub's access code (0976): the desktop app's Open in Browser hands the
// browser `#once=<code>`, never the access code (the address is on the command line that starts the browser, which
// other accounts on the computer can read). The page's own hub alone: the code is traded at the page's own origin, the
// hub that made it, and gives the connection to that hub.
import { ONCE_PATH } from '@kuraa-writer/kernel/once';

/** The access code a code good once is traded for at the page's own hub (`origin`), or null where the hub refused it. */
export async function tradeOnce(code: string, origin: string, ask: typeof fetch = fetch): Promise<string | null> {
  try {
    const res = await ask(`${origin}${ONCE_PATH}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code }),
      cache: 'no-store',
      credentials: 'omit',
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { token?: unknown };
    return typeof body.token === 'string' && body.token ? body.token : null;
  } catch {
    return null;
  }
}
