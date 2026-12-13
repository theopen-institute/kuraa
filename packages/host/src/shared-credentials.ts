// Credentials on all your computers (decision 0206, choice B; on by default since 0440): any credential a component
// asks for (0298: a reference library's key, a device's pairing, a voice service's key, a site's token) is sealed
// (sealing.ts) into your settings' store (0205) for your own computers alone, bound to its name, where its component
// says it may travel (`travels`) and you have not kept it to the computer it was given to: a Zotero key, an ElevenLabs
// key, a personal backup's token go unless you say otherwise; a reMarkable pairing only once you allow it. Nothing here
// names a kind: each credential is its name (credentialed.ts).
//
// - Given here: sealed into the store as it is, where it goes to all your computers; your other computers take it as
//   their own, and keep it in step as it changes (a new key given here is sealed again). So a workspace copied onto
//   another computer of yours (0376) backs up with the token its backup needs, with nothing to give there (0440).
// - *Use on all my computers* (or, where its component asks first, *Allow … on all my computers*), off: remembered in
//   the store (`travel:<name>`), and it is taken out of it; your other computers forget it (those that took it from
//   there), this one keeps it. On again: sealed again.
// - One given before 0440, kept on a computer and never in the store, is sealed as that computer next opens a
//   workspace, unless the store held it once (taken out, on purpose or as its key was removed): then only a key given
//   anew goes.
// - Taking out what a component has removed (a key removed here) is done for you: it is taken out of the store too.
// - A sync's tokens (0285) are one for each site (`perSite`), each shared on its own.
// - A computer that has no sealing key, where the store already holds credentials sealed by another of yours, offers
//   none: a new key here could not open theirs, nor they its. Taking your identity from that computer again (Copy
//   identity) brings the key.
//
// Server devices and servers never have the sealing key: what a copy of the store there holds, it cannot read.
import { HttpError } from './errors.js';
import { personFileOf, type Host } from './host.js';
import { BACKUP_TOKENS, credentialChanged, everyNamed, keptOf, keptSurely, labelOf, named, plainAt, siteOf, type Named } from './credentialed.js';
import { readSealKey, seal, sealedBefore, sealKeys, unsealAny } from './sealing.js';

/** What your settings' store holds of credentials. */
interface Held {
  sealed: Record<string, string>;
  travel: Record<string, boolean>;
  /** Those it held once and has taken out. */
  out?: string[];
}

/** Your settings' store, as far as credentials go (the hub's YouKeeper). */
export interface CredentialStore {
  sealed(): Promise<Held | null>;
  changeSealed(change: { sealed?: Record<string, string | null>; travel?: Record<string, boolean> }): Promise<void>;
}

/** How a credential stands for sharing, as Settings shows it beside it. */
export interface Sharing {
  /** Whether its component lets it travel: always, only where you allow it, or never. */
  travels: boolean | 'if-allowed';
  /**
   * Whether it goes to all your computers: as you said, or where you said nothing, its component's word (0440: yes for
   * one that travels, no for one that asks first).
   */
  allowed: boolean;
  /** Whether it is on all your computers now (sealed in your store). */
  shared: boolean;
  /** Why it cannot be shared from here, where it cannot (no store here, no key for what is sealed); null where it can. */
  why: string | null;
}

export const isTravelled = (v: unknown): v is { credential: string; account: { name: string } } =>
  !!v && typeof v === 'object' && typeof (v as { credential?: unknown }).credential === 'string' && !!(v as { account?: unknown }).account && typeof (v as { account: { name?: unknown } }).account.name === 'string';

const storeOf = (host: Host): CredentialStore | null => host.options.youCredentials?.() ?? null;
const travelsOf = (n: Named): boolean | 'if-allowed' => {
  const t = n.asker.declared.travels;
  return t === true || t === 'if-allowed' ? t : false;
};
/** Whether it goes to all your computers (0440): never where its component keeps it on one; else as you said, or its component's word. */
const onAllOf = (n: Named, held: Held): boolean => {
  const t = travelsOf(n);
  return t !== false && (held.travel[n.name] ?? t === true);
};

/**
 * The key to seal with here (0660): the one your store says, as the hub's SettingsKeys says it (made there only where
 * your store says none yet); null while this computer waits for it, when nothing is sealed here. A host given no such
 * word (no hub): the key this computer has, none made.
 */
async function sealKeyFor(host: Host): Promise<Buffer | null> {
  const now = host.options.youSealKey;
  return now ? now() : readSealKey(personFileOf(host));
}

/** A credential by its name, refused where no component here asks for it. */
export function credentialNamed(host: Host, name: string): Named {
  const n = named(host, name);
  if (!n) throw new HttpError(404, 'Nothing here asks for that credential.');
  return n;
}

/** How a credential stands for sharing. */
export async function sharingOf(host: Host, n: Named): Promise<Sharing> {
  const travels = travelsOf(n);
  const held = host.options.managePerson ? await storeOf(host)?.sealed() : null;
  if (!held) return { travels, allowed: false, shared: false, why: 'Your settings are not kept on this computer, so nothing can be shared from it.' };
  // The key your store says (0660), where this computer has it: none while it waits for it.
  const key = await sealKeyFor(host);
  const elsewhere = Object.keys(held.sealed).length > 0;
  const why = !key && elsewhere ? 'Your settings key has not reached this computer yet: your other computers seal it to this one as they sync. Try again in a moment.' : null;
  return { travels, allowed: onAllOf(n, held), shared: n.name in held.sealed, why };
}

/** What is sealed of what is kept here: its credential and account, bound to its name. */
const sealedOf = (key: Buffer, n: Named, local: { credential: string; account: { name: string } }) => seal(key, { credential: local.credential, account: local.account }, n.name);

/**
 * A credential on all your computers, or kept to the computer it was given to (0440: one switch, where its component
 * asks first the allowing). Remembered in your store, so that a key given later, here or on another computer of yours,
 * goes or stays as you said; on, what is kept here is sealed into it now; off, taken out of it.
 */
export async function setShared(host: Host, n: Named, on: boolean): Promise<void> {
  const s = await sharingOf(host, n);
  const store = storeOf(host);
  if (!store || s.why) throw new HttpError(409, s.why ?? 'Your settings are not kept on this computer.');
  if (!on) return store.changeSealed({ travel: { [n.name]: false }, sealed: { [n.name]: null } });
  if (s.travels === false) throw new HttpError(409, 'This one stays on the computer it was given to.');
  const local = await keptOf(n);
  const key = local ? await sealKeyFor(host) : null;
  await store.changeSealed({ travel: { [n.name]: true }, ...(local && key ? { sealed: { [n.name]: sealedOf(key, n, local) } } : {}) });
}

/** Whether you allow a credential to travel, where its component asks you first (`'if-allowed'`): its one switch (setShared). */
export async function setAllowed(host: Host, n: Named, on: boolean): Promise<void> {
  if (!host.options.managePerson || !storeOf(host)) throw new HttpError(409, 'Your settings are not kept on this computer.');
  if (travelsOf(n) !== 'if-allowed') throw new HttpError(400, 'This one asks nothing to be allowed.');
  await setShared(host, n, on);
}

/**
 * What this computer keeps of a credential changed (a new key given, a key removed): the store's sealed copy follows,
 * where it goes to all your computers (0440) or is there already; removed here, it is taken out of the store too.
 */
export async function keptChanged(host: Host, n: Named): Promise<void> {
  const store = host.options.managePerson ? storeOf(host) : null;
  const held = await store?.sealed().catch(() => null);
  if (!store || !held) return;
  const local = await keptOf(n);
  if (!local) {
    if (!(n.name in held.sealed)) return;
    // Taken out of your other computers only where this one is sure it has none (0665): a key store that did not answer
    // (a phone's, still locked; a host not given it) is not none.
    const none = await keptSurely(n).then((v) => v === null, (e: Error) => (host.log(`${labelOf(n)}: left on your other computers, as this one could not read its own: ${e.message}`), false));
    if (none) await store.changeSealed({ sealed: { [n.name]: null } });
    return;
  }
  if (!(n.name in held.sealed) && !onAllOf(n, held)) return;
  const key = await sealKeyFor(host);
  if (key) await store.changeSealed({ sealed: { [n.name]: sealedOf(key, n, local) } });
}

/**
 * Your store as it is now, taken in (at the start, and as it changes). First, each credential given here that goes to
 * all your computers and that the store has never held (one given before 0440) sealed into it. Then each sealed there
 * that this computer can open taken as its own where it differs; each this computer took from there, and that is no
 * longer there, forgotten. One only where it travels, and you allow it where it asks. One sealed before 0298 bound it
 * to its name is sealed again, bound, by the computer it was given to (which keeps it, not from the store); the
 * others wait.
 */
export async function takeShared(host: Host): Promise<void> {
  if (!host.options.managePerson) return;
  const storeAt = storeOf(host);
  const store = await storeAt?.sealed().catch(() => null);
  if (!storeAt || !store) return;
  await sealGivenHere(host, storeAt, store);
  // Your settings key, and those it replaced (0454): one opened by a key before it is sealed again with it, where this
  // computer has the key your store says (0660); while it waits, what it opens it takes, and seals nothing.
  const now = await sealKeyFor(host);
  const keys = [...(now ? [now] : []), ...(await sealKeys(personFileOf(host))).filter((k) => !now || !k.equals(now))];
  const key = now;
  for (const n of await everyNamed(host, Object.keys(store.sealed))) {
    const label = labelOf(n);
    const may = onAllOf(n, store);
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
      if (sealedBefore(sealed)) {
        if (key && local && !local.fromStore) {
          await storeAt.changeSealed({ sealed: { [n.name]: sealedOf(key, n, local) } });
          host.log(`${label}: sealed again for your other computers, bound to what it is`);
        }
        continue;
      }
      const o = unsealAny(keys, sealed, n.name);
      const v = o?.value;
      if (!isTravelled(v)) {
        host.log(`${label}: what your store holds of it could not be opened here`);
        continue;
      }
      if (o!.by > 0 && key) {
        await storeAt.changeSealed({ sealed: { [n.name]: seal(key, { credential: v.credential, account: v.account }, n.name) } });
        host.log(`${label}: sealed again with your settings key`);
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

/**
 * Each credential given on this computer (not taken from the store) that goes to all your computers and that the store
 * has never held, sealed into it (0440): one given before sharing was on by default. One at a time, however many
 * workspaces open at once, so that each is sealed once. `held` is kept up to date as it goes.
 */
let sealing: Promise<void> = Promise.resolve();
function sealGivenHere(host: Host, store: CredentialStore, held: Held): Promise<void> {
  const run = sealing.then(async () => {
    const out = new Set(held.out ?? []);
    for (const n of await everyNamed(host)) {
      if (n.name in held.sealed || out.has(n.name) || !onAllOf(n, held)) continue;
      const local = await keptOf(n).catch(() => null);
      if (!local || local.fromStore) continue;
      // Another of these, for another workspace, may have sealed it meanwhile.
      const now = (await store.sealed()) ?? held;
      if (n.name in now.sealed) {
        held.sealed[n.name] = now.sealed[n.name]!;
        continue;
      }
      const key = await sealKeyFor(host);
      if (!key) return;
      const sealed = sealedOf(key, n, local);
      await store.changeSealed({ sealed: { [n.name]: sealed } });
      held.sealed[n.name] = sealed;
      host.log(`${labelOf(n)}: put on your other computers`);
    }
  });
  sealing = run.catch(() => undefined);
  return run;
}

/**
 * The sign-in for a personal backup's site (0285) where no workspace is open yet to take it (0445: a workspace copied
 * from its backup): the token kept on this computer, else the one your other computers share in your settings (0440),
 * opened with this computer's sealing key; `person`, whose (their identity's file). Null where neither is there: git's own sign-in, on a computer of yours.
 */
export async function backupSignIn(person: string, store: CredentialStore | null, url: string): Promise<{ username: string; password: string } | null> {
  const site = siteOf(url);
  if (!site) return null;
  const kept = await plainAt(person, BACKUP_TOKENS).read(site).catch(() => null);
  if (kept) return { username: kept.account.name, password: kept.credential };
  const name = `${BACKUP_TOKENS}/${site}`;
  const sealed = (await store?.sealed().catch(() => null))?.sealed[name];
  const v = sealed && !sealedBefore(sealed) ? unsealAny(await sealKeys(person), sealed, name)?.value : null;
  return isTravelled(v) ? { username: v.account.name, password: v.credential } : null;
}
