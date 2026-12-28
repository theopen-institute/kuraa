// Your identity's acts on this device, as its routes share them (0792 R4): your keys (PersonKeys, 0479), what the
// workspaces know of them, said through PersonScope (every workspace on a hub, else this one), and what recovering it
// reaches. Your identity's routes (http.ts), your account's (account-routes.ts) and the hub's person (hub-person.ts)
// use them.
import { HttpError } from './base/errors.js';
import type { PersonHere } from './person-scope.js';
import type { Recovering } from './recovery.js';
import { callAccount, forgetAccount, readAccount } from './serverAccount.js';
import { keepAnew } from './settingsRing.js';
import { loadHolder, loadPerson, type AskedKey, type KeptSaid } from './peers/index.js';

// You on this computer (peers/person.ts, 0035), where the one running the host uses it
// (managePerson: a hub on loopback, 0047): this computer's signing key, your identity if it is here, and your keys
// the workspace knows of.
/** person.ts and holder.ts, their acts on keys bound to the host’s person (PersonKeys, 0479): never a default, which would be the first person's. */
export const personKeys = async (host: Pick<PersonHere, 'keys'>) => {
  const m = await loadPerson();
  const holder = await loadHolder();
  return { ...m, ...holder, ...host.keys };
};
/** What your identity's routes are behind (0831 R4): `person`, the host's person managed here (managePerson). */
export type PersonGate = 'person';
/**
 * The gate of your identity's routes, checked by their table before each runs, without reading the person: where the
 * host does not manage its person (one open to the network, a server device), 404.
 */
export function personGate(_gate: PersonGate, { host }: { host: Pick<PersonHere, 'options'> }): void {
  if (!host.options.managePerson) throw new HttpError(404, 'Your identity key can be managed only on the computer running this host');
}
export const hostPerson = async (host: PersonHere) => {
  personGate('person', { host });
  const keys = await personKeys(host);
  const p = await keys.readPerson();
  // Removed as a workspace here says too (0433), as its People does: not only by this device's key among those cut, which
  // a workspace that could not say left out (the iPhone of 21 December, told in People and not in Settings › You).
  return keys.personInfo(p ? await knownKeys(host, p.id) : [], p ? await keysSeen(host, p.id) : undefined, { removedSaid: !!p && (await host.person.removedHere()) });
};
/** What workspaces know of this identity's keys (0433): every workspace on a hub, else this one (PersonScope). */
export const keysSeen = (host: PersonHere, id: string) => host.person.keysSeen(id);
/** Your settings key made anew (0454: a device removed as lost or stolen, or a recovery), where a hub keeps your store. */
export const settingsKeyAnew = async (host: PersonHere, except: string[]) => {
  await host.person.settingsKeyAnew(except).catch((e: Error) => host.log(`your settings' key: ${e.message}`));
};
/** The signing keys workspaces know to be this identity's: every workspace on a hub, else this one (PersonScope). */
const knownKeys = (host: PersonHere, id: string): Promise<string[]> => host.person.knownKeys(id);
/**
 * Made, imported or revoked: said now by every workspace that syncs (the hub tells
 * them all), or by this one alone if the host is on its own (PersonScope).
 */
export const personChanged = (host: PersonHere): Promise<void> => host.person.personChanged();
/** Your signing keys a move of your identity keeps (0454): those workspaces know to be yours and this device's, and `more`, but those revoked. */
export const keysKept = async (host: PersonHere, id: string, more: string[] = []): Promise<string[]> => {
  const keys = await personKeys(host);
  const gone = new Set((await keys.revokedKeys()).map((r) => r.key));
  const own = (await keys.signingKey()).publicKey.toString('hex');
  return [...new Set([...(await knownKeys(host, id)), own, ...more])].filter((k) => !gone.has(k));
};
/**
 * Your signing keys that are yours no longer, as this device can tell: those it revoked itself, and those its
 * workspaces know as cut or revoked. A device asking again with one of them is vouched for by a new key (1040). The
 * workspaces' too, since the audit of 27 December: a recovery revokes the keys it leaves behind in each workspace
 * (self.ts), not in this device's own list, and a key revoked by the identity's key now stays out whatever vouches
 * for it after, so a device left behind and added back with its words stayed out, told it was added.
 */
export const keysRemoved = async (host: Pick<PersonHere, 'keys' | 'person'>, id: string): Promise<Set<string>> =>
  new Set([...(await host.keys.revokedKeys()).map((r) => r.key), ...(await host.person.keysSeen(id)).cut]);
/**
 * What this device says of the key it has as it asks to be yours (1040: keptSaid): nothing where a workspace here says
 * it was removed (the audit of 27 December), so the key made for the request is vouched for, whatever the device
 * answering knows of the one it had.
 */
export const keptToSay = async (host: Pick<PersonHere, 'person'>, offered: AskedKey): Promise<KeptSaid | undefined> =>
  (await host.person.removedHere()) ? undefined : (await loadHolder()).keptSaid(offered);
/** Your settings' workspace as a device of it here knows it (0205), for the identity's line; none where not kept here. */
export const youSource = async (host: PersonHere) => (await host.person.youSource().catch(() => null)) ?? undefined;
/**
 * Where a server kept your identity, in an account (0611), and this device holds it now (recovered by
 * your recovery key): the account, worth nothing since, deleted by the server on the log that shows it, and
 * this device no longer its. Where the server cannot be told, said in the log (what it kept acts as no one now).
 */
async function serverLeft(host: PersonHere): Promise<void> {
  const file = host.keys.file;
  const account = await readAccount(file);
  const p = await (await personKeys(host)).readPerson();
  if (!account || !p) return;
  try {
    await callAccount(account.server, '/remove', { email: account.email, person: p.id, events: p.events });
  } catch (e) {
    host.log(`your account on ${account.server} was not deleted: ${(e as Error).message}`);
  }
  await forgetAccount(file);
}

/** What recovering your identity reaches on this host (recovery.ts): its keys, and what follows on it (0753). */
export const recoveringHere = async (host: PersonHere): Promise<Recovering> => {
  const keys = await personKeys(host);
  return {
    from: { scope: host.person, recoveryJudged: keys.recoveryJudged, readPerson: keys.readPerson },
    recoverPerson: keys.recoverPerson,
    forgetRevoked: keys.forgetRevoked,
    restart: async () => {
      await host.person.comeBack();
      await personChanged(host);
    },
    settingsKeyAnew: (except) => settingsKeyAnew(host, except),
    settingsKeyAsked: (except) => keepAnew(except, host.keys.file),
    serversTold: () => host.person.recovered(),
    accountLeft: () => serverLeft(host),
    spacesReopened: (backups) => host.person.spacesReopened(backups),
    log: (m) => host.log(m),
  };
};

export const keysDo = async (fn: () => Promise<unknown>) => {
  try {
    await fn();
  } catch (e) {
    // The identity's key asked for (0454) stays a 428, for the page to say where it is (or ask the server keeping it, 0702).
    throw e instanceof HttpError ? e : new HttpError(400, (e as Error).message, e);
  }
};
