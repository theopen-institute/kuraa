// Credentials on all your computers (decision 0206, choice B): any credential a component asks for (0298: a reference
// library's key, a device's pairing, a voice service's key, a site's token), that you choose to share, is sealed
// (sealing.ts) into your settings' store (0205) for your own computers alone, bound to its name, where its component
// says it may travel (`travels`): a Zotero key may, as may an ElevenLabs key; a reMarkable pairing only where you
// allow it first. Nothing here names a kind: each credential is its name (credentialed.ts).
//
// - *Use on all my computers*, on: sealed into the store as it is here; your other computers take it as their own, and
//   keep it in step as it changes (a new key given here is sealed again).
// - Off: taken out of the store; your other computers forget it (those that took it from there), this one keeps it.
// - Taking out what a component has removed (a key removed here) is done for you: it is taken out of the store too.
// - A sync's tokens (0285) are one for each site (`perSite`), each shared on its own.
// - A computer that has no sealing key, where the store already holds credentials sealed by another of yours, offers
//   none: a new key here could not open theirs, nor they its. Taking your identity from that computer again (Copy
//   identity) brings the key.
//
// Seats and servers never have the sealing key: what a copy of the store there holds, it cannot read.
import { HttpError } from './errors.js';
import type { Host } from './host.js';
import { credentialChanged, everyNamed, keptOf, labelOf, named, type Named } from './credentialed.js';
import { ensureSealKey, readSealKey, seal, sealedBefore, unseal } from './sealing.js';

/** Your settings' store, as far as credentials go (the hub's YouKeeper). */
export interface CredentialStore {
  sealed(): Promise<{ sealed: Record<string, string>; travel: Record<string, boolean> } | null>;
  changeSealed(change: { sealed?: Record<string, string | null>; travel?: Record<string, boolean> }): Promise<void>;
}

/** How a credential stands for sharing, as Settings shows it beside it. */
export interface Sharing {
  /** Whether its component lets it travel: always, only where you allow it, or never. */
  travels: boolean | 'if-allowed';
  /** Whether you allow it to travel, where its component asks you to (`'if-allowed'`). */
  allowed: boolean;
  /** Whether it is on all your computers now (sealed in your store). */
  shared: boolean;
  /** Why it cannot be shared from here, where it cannot (no store here, no key for what is sealed); null where it can. */
  why: string | null;
}

const isTravelled = (v: unknown): v is { credential: string; account: { name: string } } =>
  !!v && typeof v === 'object' && typeof (v as { credential?: unknown }).credential === 'string' && !!(v as { account?: unknown }).account && typeof (v as { account: { name?: unknown } }).account.name === 'string';

const storeOf = (host: Host): CredentialStore | null => host.options.youCredentials?.() ?? null;
const travelsOf = (n: Named): boolean | 'if-allowed' => {
  const t = n.asker.declared.travels;
  return t === true || t === 'if-allowed' ? t : false;
};

/** A credential by its name, refused where no component here asks for it. */
export function credentialNamed(host: Host, name: string): Named {
  const n = named(host, name);
  if (!n) throw new HttpError(404, 'Nothing here asks for that credential.');
  return n;
}

/** How a credential stands for sharing. */
export async function sharingOf(host: Host, n: Named): Promise<Sharing> {
  const travels = travelsOf(n);
  const store = host.options.managePerson ? await storeOf(host)?.sealed() : null;
  const allowed = !!store?.travel[n.name];
  if (!store) return { travels, allowed, shared: false, why: 'Your settings are not kept on this computer, so nothing can be shared from it.' };
  const key = await readSealKey();
  const elsewhere = Object.keys(store.sealed).length > 0;
  const why = !key && elsewhere ? 'Another of your computers shares credentials with a key this one does not have: take your identity from it again (Settings › Account › Add a device… there) to share them here.' : null;
  return { travels, allowed, shared: n.name in store.sealed, why };
}

/** What is sealed of what is kept here: its credential and account, bound to its name. */
const sealedOf = (key: Buffer, n: Named, local: { credential: string; account: { name: string } }) => seal(key, { credential: local.credential, account: local.account }, n.name);

/** A credential put on all your computers (sealed in your store), or taken off them. */
export async function setShared(host: Host, n: Named, on: boolean): Promise<void> {
  const s = await sharingOf(host, n);
  const store = storeOf(host);
  if (!store || s.why) throw new HttpError(409, s.why ?? 'Your settings are not kept on this computer.');
  if (!on) return store.changeSealed({ sealed: { [n.name]: null } });
  if (s.travels === false) throw new HttpError(409, 'This one stays on the computer it was given to.');
  if (s.travels === 'if-allowed' && !s.allowed) throw new HttpError(409, 'Allow it on all your computers first.');
  const local = await keptOf(n);
  if (!local) throw new HttpError(404, 'There is nothing of it on this computer to share.');
  await store.changeSealed({ sealed: { [n.name]: sealedOf(await ensureSealKey(), n, local) } });
}

/** Whether you allow a credential to travel, where its component asks you first (`'if-allowed'`); off, taken off your other computers too. */
export async function setAllowed(host: Host, n: Named, on: boolean): Promise<void> {
  const store = storeOf(host);
  if (!host.options.managePerson || !store || !(await store.sealed())) throw new HttpError(409, 'Your settings are not kept on this computer.');
  if (travelsOf(n) !== 'if-allowed') throw new HttpError(400, 'This one asks nothing to be allowed.');
  await store.changeSealed({ travel: { [n.name]: on }, ...(on ? {} : { sealed: { [n.name]: null } }) });
}

/**
 * What this computer keeps of a credential changed (a new key given, a key removed): the store's sealed copy follows,
 * where it is shared. Nothing where it is not, or nothing is kept here to share.
 */
export async function keptChanged(host: Host, n: Named): Promise<void> {
  const store = host.options.managePerson ? storeOf(host) : null;
  const now = await store?.sealed().catch(() => null);
  if (!store || !now || !(n.name in now.sealed)) return;
  const local = await keptOf(n);
  const key = await readSealKey();
  if (!local) return store.changeSealed({ sealed: { [n.name]: null } });
  if (key) await store.changeSealed({ sealed: { [n.name]: sealedOf(key, n, local) } });
}

/**
 * Your store as it is now, taken in (at the start, and as it changes): each credential sealed there that this
 * computer can open taken as its own where it differs; each this computer took from there, and that is no longer
 * there, forgotten. One only where it travels, and you allow it where it asks. One sealed before 0298 bound it to its
 * name is sealed again, bound, by the computer it was given to (which keeps it, not from the store); the others wait.
 */
export async function takeShared(host: Host): Promise<void> {
  if (!host.options.managePerson) return;
  const storeAt = storeOf(host);
  const store = await storeAt?.sealed().catch(() => null);
  if (!storeAt || !store) return;
  const key = await readSealKey();
  for (const n of await everyNamed(host, Object.keys(store.sealed))) {
    const label = labelOf(n);
    const travels = travelsOf(n);
    const may = travels === true || (travels === 'if-allowed' && !!store.travel[n.name]);
    const local = await keptOf(n);
    try {
      const sealed = may ? store.sealed[n.name] : undefined;
      if (sealed === undefined) {
        // Taken out there (or no longer allowed): forgotten here, where it came from there.
        if (local?.fromStore) {
          await n.asker.keeper.remove(n.id);
          credentialChanged(n.name);
          host.log(`${label}: taken off this computer, as it was off your others`);
        }
        continue;
      }
      if (!key) continue;
      if (sealedBefore(sealed)) {
        if (local && !local.fromStore) {
          await storeAt.changeSealed({ sealed: { [n.name]: sealedOf(key, n, local) } });
          host.log(`${label}: sealed again for your other computers, bound to what it is`);
        }
        continue;
      }
      const v = unseal(key, sealed, n.name);
      if (!isTravelled(v)) {
        host.log(`${label}: what your store holds of it could not be opened here`);
        continue;
      }
      if (local && local.credential === v.credential) continue;
      await n.asker.keeper.keep(n.id, v, { fromStore: true });
      credentialChanged(n.name);
      host.log(`${label}: taken from your other computers`);
    } catch (e) {
      host.log(`${label}: what your other computers share of it was not taken: ${(e as Error).message}`);
    }
  }
}
