// A server made one of your devices by its address (decision 0702): for someone in one of its workspaces, with no role
// there and so no pairing (Your servers makes it one for its owner and admins, yourServers.ts). Its sign-in page says
// its name, its key and where it listens; asked over the DHT as your identity (its key in hand for the act, 0578), it
// names the key it would sign with as you, your identity vouches for it as a device of yours (unmarked: as your phone
// is), and it answers a link good once for an hour, which makes a passkey in a browser and signs that browser in.
import { HttpError } from './errors.js';
import type { Person } from './peers/person.js';
import type { ServerLine } from './peers/serverLine.js';
import { isHexKey } from './peers/shapes.js';

/** A server's address as typed, as its origin: https, or http on this computer alone. */
export function serverOrigin(address: string): string {
  try {
    const u = new URL(/^[a-z]+:\/\//i.test(address.trim()) ? address.trim() : `https://${address.trim()}`);
    if (u.protocol !== 'https:' && !(u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname))) throw new Error();
    return u.origin;
  } catch {
    throw new HttpError(400, 'The server’s address, as its page shows it (https://…)');
  }
}

/** What a server's sign-in page says of it (`/auth/api/info`): its name, its key, and where it listens. */
export async function serverAt(address: string, known?: string): Promise<ServerLine> {
  const origin = serverOrigin(address);
  let r: Response;
  try {
    r = await fetch(`${origin}/auth/api/info`, { signal: AbortSignal.timeout(20_000) });
  } catch (e) {
    throw new HttpError(502, `${origin} did not answer: ${(e as Error).message}`);
  }
  const info = (await r.json().catch(() => ({}))) as { name?: unknown; key?: unknown; at?: unknown; proof?: unknown };
  if (!r.ok || !isHexKey(info.key)) throw new HttpError(502, `${origin} is not a Kuraa server’s sign-in page`);
  if (!isHexKey(info.at)) throw new HttpError(409, `${origin} is older than this app and cannot be made one of your devices: update it`);
  // Its key and where it listens proven by it (0709), and the one known for it where it keeps your identity.
  const { provenKey } = await import('./serverAccount.js');
  provenKey(origin, info, known);
  const name = typeof info.name === 'string' && info.name.trim() ? info.name.trim().slice(0, 200) : new URL(origin).hostname;
  return { name, key: info.key, at: info.at };
}

/**
 * `line`'s server made one of `person`'s devices, as their identity (`person` with its key in hand: unlocked within
 * the act), with `you`, their settings' store, for it to take (0384). Its link for a passkey there.
 */
export async function makeServerDevice(line: ServerLine, person: Person, you: unknown, bootstrap: unknown[] | undefined): Promise<{ link: string; expires: number }> {
  const { askServer, ServerAskError } = await import('./peers/serverAdd.js');
  const { vouchFor } = await import('./peers/person.js');
  const ask = async (request: Parameters<typeof askServer>[1]) => {
    try {
      return await askServer(line.at, request, { bootstrap, name: line.name, as: person });
    } catch (e) {
      if (e instanceof ServerAskError) throw new HttpError(e.reason === 'refused' ? 400 : 502, e.message);
      throw e;
    }
  };
  const k = await ask({ t: 'device-key' });
  if (k.t !== 'device-key' || !isHexKey(k.key) || !isHexKey(k.box)) throw new HttpError(502, `“${line.name}” gave an answer this app does not read: update it`);
  const a = await ask({ t: 'device', vouched: vouchFor(person, k.key, person.name, { box: k.box }), ...(you ? { you } : {}) });
  if (a.t !== 'device' || typeof a.link !== 'string' || !/^https?:\/\//.test(a.link)) throw new HttpError(502, `“${line.name}” gave an answer this app does not read: update it`);
  return { link: a.link, expires: a.expires };
}
