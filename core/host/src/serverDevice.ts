// A server made one of your devices by its address (decision 0702): for someone in one of its workspaces, with no role
// there and so no pairing (Your servers makes it one for its owner and admins, yourServers.ts, by the same two asks:
// `deviceAsked`). Its sign-in page says its name, its key and where it listens; asked over the DHT as your identity (its
// key in hand for the act, 0578), it names the key it would sign with as you, your identity vouches for it as a device of
// yours (unmarked: as your phone is), and it answers a link good once for an hour, which makes a passkey in a browser and
// signs that browser in.
import { HttpError } from './base/errors.js';
import { isHexKey, loadPerson, loadXwingNamed, type Person, type ServerLine } from './peers/index.js';
import { type AddAnswer, type AddRequest, loadServerTalk } from './serverAdmin.js';
import { serverInfo, serverOrigin } from './serverAccount.js';

export { serverOrigin };

/** What a server's sign-in page says of it (`/auth/api/info`, serverAccount.ts's `serverInfo`): its name, its key, and where it listens. */
export async function serverAt(address: string, known?: string): Promise<ServerLine> {
  const origin = serverOrigin(address);
  const info = await serverInfo(origin, known);
  if (!info.at) throw new HttpError(409, `${origin} says nowhere it listens, so it cannot be made one of your devices`);
  return { name: info.name, key: info.key, at: info.at };
}

/**
 * A server made one of `person`'s devices (0702), by the two asks that make it, whichever way they reach it (`ask`: by
 * its address, here, or over a pairing, yourServers.ts): the key it would sign with as them asked of it, their identity's
 * word for that key (`person` with its key in hand: unlocked within the act), and `you`, their settings' store, for it to
 * take (0384). Its link for a passkey there.
 */
export async function deviceAsked(ask: (request: AddRequest) => Promise<AddAnswer>, name: string, server: string, person: Person, you: unknown): Promise<{ link: string; expires: number }> {
  const { vouchFor } = await loadPerson();
  const { nameXwing, xwingWordHolds } = await loadXwingNamed();
  const k = await ask({ t: 'device-key' });
  if (k.t !== 'device-key' || !isHexKey(k.key) || !isHexKey(k.box)) throw new HttpError(502, `“${name}” gave an answer this app does not read: update it`);
  // Its X-Wing key named in the same act (0779), where it gave one with its key's word for it: what a space's readers seal
  // to it is kept by carriers from the first (0755). A server from before gives none, and is named in a later act.
  const xwing = typeof k.xwing === 'string' && typeof k.xwingProof === 'string' && xwingWordHolds(k.key, k.xwing, k.xwingProof) ? nameXwing(person, k.key, k.xwing, k.xwingProof) : undefined;
  // Said in the statement to run on that server (`server`, its key: 0702), so every device of the person's seals it
  // what is for it by its own keys, and never the person's own key (1039, decision 3).
  const a = await ask({ t: 'device', vouched: vouchFor(person, k.key, person.name, { box: k.box, keyName: name, server }), ...(you ? { you } : {}), ...(xwing ? { xwing } : {}) });
  if (a.t !== 'device' || typeof a.link !== 'string' || !/^https?:\/\//.test(a.link)) throw new HttpError(502, `“${name}” gave an answer this app does not read: update it`);
  return { link: a.link, expires: a.expires };
}

/** `line`'s server made one of `person`'s devices by its address (`deviceAsked`, asked over the DHT as their identity). */
export async function makeServerDevice(line: ServerLine, person: Person, you: unknown, bootstrap: unknown[] | undefined): Promise<{ link: string; expires: number }> {
  const { askServer, ServerAskError } = await loadServerTalk();
  return deviceAsked(async (request) => {
    try {
      return await askServer(line.at, request, { bootstrap, name: line.name, as: person });
    } catch (e) {
      if (e instanceof ServerAskError) throw new HttpError(e.reason === 'refused' ? 400 : 502, e.message, e);
      throw e;
    }
  }, line.name, line.key, person, you);
}
