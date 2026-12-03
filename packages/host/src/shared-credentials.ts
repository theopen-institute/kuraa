// Credentials on all your computers (decision 0206, choice B): a reference library's key, a device's pairing, or a
// voice service's key (0254), that you choose to share is sealed (sealing.ts) into your settings' store (0205) for
// your own computers alone, where its component says it may travel (`travels`): a Zotero key may, as may an
// ElevenLabs key; a reMarkable pairing only where you allow it first.
//
// - *Use on all my computers*, on: sealed into the store as it is here; your other computers take it as their own, and
//   keep it in step as it changes (a new key given here is sealed again).
// - Off: taken out of the store; your other computers forget it (those that took it from there), this one keeps it.
// - Taking out what a component has removed (a key removed here) is done for you: it is taken out of the store too.
// - Tokens for online copies' sites (0285) travel as a key that always may: they are no component's, so by their site.
// - A computer that has no sealing key, where the store already holds credentials sealed by another of yours, offers
//   none: a new key here could not open theirs, nor they its. Taking your identity from that computer again (Copy
//   identity) brings the key.
//
// Seats and servers never have the sealing key: what a copy of the store there holds, it cannot read.
import type { Device, ReferenceSource, VoiceSource } from '@kuraa/run-kit';
import { HttpError } from './errors.js';
import type { Host } from './host.js';
import { personDevices } from './devices.js';
import { refs } from './references-service.js';
import { ensureSealKey, readSealKey, seal, unseal } from './sealing.js';
import { voiceKeys } from './voices-service.js';
import { onlineLogins, shownSite } from './online-logins.js';

/** Your settings' store, as far as credentials go (the hub's YouKeeper). */
export interface CredentialStore {
  sealed(): Promise<{ sealed: Record<string, string>; travel: Record<string, boolean> } | null>;
  changeSealed(change: { sealed?: Record<string, string | null>; travel?: Record<string, boolean> }): Promise<void>;
}

export type Kind = 'references' | 'devices' | 'voices' | 'online';
type Component = ReferenceSource | Device | VoiceSource;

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

const nameOf = (kind: Kind, id: string) => `${kind}/${id}`;
const isTravelled = (v: unknown): v is { credential: string; account: { name: string } } =>
  !!v && typeof v === 'object' && typeof (v as { credential?: unknown }).credential === 'string' && !!(v as { account?: unknown }).account && typeof (v as { account: { name?: unknown } }).account.name === 'string';

const storeOf = (host: Host): CredentialStore | null => host.options.youCredentials?.() ?? null;
/** What a credential is for, as sharing asks it: its component; a site's token (0285), as one that always travels. */
type Holder = Pick<Component, 'id' | 'label' | 'travels'>;
const componentOf = (host: Host, kind: Kind, id: string): Holder | undefined =>
  (kind === 'online' ? { id, label: shownSite(id), travels: true } : kind === 'references' ? host.referenceSources.get(id) : kind === 'voices' ? host.voiceSources.get(id) : host.devices.get(id));
const travelsOf = (c: Holder | undefined): boolean | 'if-allowed' => (c?.travels === true || c?.travels === 'if-allowed' ? c.travels : false);

/** What is kept on this computer for a credential, of either kind. */
async function localOf(host: Host, kind: Kind, id: string): Promise<{ credential: string; account: { name: string }; fromStore?: boolean } | null> {
  if (kind === 'voices') return voiceKeys().read(id);
  if (kind === 'online') return onlineLogins().read(id);
  return kind === 'references' ? refs(host).credential(id) : personDevices((m) => host.log(m), () => host.shown).paired(id);
}

/** How a credential stands for sharing. */
export async function sharingOf(host: Host, kind: Kind, id: string): Promise<Sharing> {
  const travels = travelsOf(componentOf(host, kind, id));
  const store = host.options.managePerson ? await storeOf(host)?.sealed() : null;
  const name = nameOf(kind, id);
  const allowed = !!store?.travel[name];
  if (!store) return { travels, allowed, shared: false, why: 'Your settings are not kept on this computer, so nothing can be shared from it.' };
  const key = await readSealKey();
  const elsewhere = Object.keys(store.sealed).length > 0;
  const why = !key && elsewhere ? 'Another of your computers shares credentials with a key this one does not have: take your identity from it again (Settings › You › Copy identity) to share them here.' : null;
  return { travels, allowed, shared: name in store.sealed, why };
}

/** A credential put on all your computers (sealed in your store), or taken off them. */
export async function setShared(host: Host, kind: Kind, id: string, on: boolean): Promise<void> {
  const s = await sharingOf(host, kind, id);
  const store = storeOf(host);
  if (!store || s.why) throw new HttpError(409, s.why ?? 'Your settings are not kept on this computer.');
  const name = nameOf(kind, id);
  if (!on) return store.changeSealed({ sealed: { [name]: null } });
  if (s.travels === false) throw new HttpError(409, 'This one stays on the computer it was given to.');
  if (s.travels === 'if-allowed' && !s.allowed) throw new HttpError(409, 'Allow it on all your computers first.');
  const local = await localOf(host, kind, id);
  if (!local) throw new HttpError(404, 'There is nothing of it on this computer to share.');
  const key = await ensureSealKey();
  await store.changeSealed({ sealed: { [name]: seal(key, { credential: local.credential, account: local.account }) } });
}

/** Whether you allow a credential to travel, where its component asks you first (`'if-allowed'`); off, taken off your other computers too. */
export async function setAllowed(host: Host, kind: Kind, id: string, on: boolean): Promise<void> {
  const store = storeOf(host);
  if (!host.options.managePerson || !store || !(await store.sealed())) throw new HttpError(409, 'Your settings are not kept on this computer.');
  if (travelsOf(componentOf(host, kind, id)) !== 'if-allowed') throw new HttpError(400, 'This one asks nothing to be allowed.');
  const name = nameOf(kind, id);
  await store.changeSealed({ travel: { [name]: on }, ...(on ? {} : { sealed: { [name]: null } }) });
}

/**
 * What this computer keeps of a credential changed (a new key given, a key removed): the store's sealed copy follows,
 * where it is shared. Nothing where it is not, or nothing is kept here to share.
 */
export async function keptChanged(host: Host, kind: Kind, id: string): Promise<void> {
  const store = host.options.managePerson ? storeOf(host) : null;
  const now = await store?.sealed().catch(() => null);
  const name = nameOf(kind, id);
  if (!store || !now || !(name in now.sealed)) return;
  const local = await localOf(host, kind, id);
  const key = await readSealKey();
  if (!local) return store.changeSealed({ sealed: { [name]: null } });
  if (key) await store.changeSealed({ sealed: { [name]: seal(key, { credential: local.credential, account: local.account }) } });
}

/**
 * Your store as it is now, taken in (at the start, and as it changes): each credential sealed there that this
 * computer can open taken as its own where it differs; each this computer took from there, and that is no longer
 * there, forgotten. A device's pairing only where it travels, and you allow it where it asks.
 */
export async function takeShared(host: Host): Promise<void> {
  if (!host.options.managePerson) return;
  const store = await storeOf(host)?.sealed().catch(() => null);
  if (!store) return;
  const key = await readSealKey();
  const people = personDevices((m) => host.log(m), () => host.shown);
  const logins = onlineLogins();
  // Sites' tokens by what is shared and what is kept here: no component names them.
  const sites = new Set([...Object.keys(store.sealed).filter((n) => n.startsWith('online/')).map((n) => n.slice('online/'.length)), ...(await logins.ids())]);
  const each: [Kind, Holder][] = [
    ...[...host.referenceSources.values()].map((s) => ['references', s] as [Kind, ReferenceSource]),
    ...[...host.devices.values()].map((d) => ['devices', d] as [Kind, Device]),
    ...[...host.voiceSources.values()].filter((v) => v.credential).map((v) => ['voices', v] as [Kind, VoiceSource]),
    ...[...sites].map((site) => ['online', componentOf(host, 'online', site)!] as [Kind, Holder]),
  ];
  const voices = voiceKeys();
  for (const [kind, c] of each) {
    const name = nameOf(kind, c.id);
    const travels = travelsOf(c);
    const may = travels === true || (travels === 'if-allowed' && !!store.travel[name]);
    const local = await localOf(host, kind, c.id);
    try {
      const sealed = may ? store.sealed[name] : undefined;
      if (sealed === undefined) {
        // Taken out there (or no longer allowed): forgotten here, where it came from there.
        if (local?.fromStore) {
          if (kind === 'references') await refs(host).disconnect(c.id);
          else if (kind === 'voices') await voices.remove(c.id);
          else if (kind === 'online') await logins.remove(c.id);
          else await people.unpair(c.id);
          host.log(`${c.label}: taken off this computer, as it was off your others`);
        }
        continue;
      }
      if (!key) continue;
      const v = unseal(key, sealed);
      if (!isTravelled(v)) {
        host.log(`${c.label}: what your store holds of it could not be opened here`);
        continue;
      }
      if (local && local.credential === v.credential) continue;
      if (kind === 'references') await refs(host).adopt(c.id, v as Parameters<ReturnType<typeof refs>['adopt']>[1]);
      else if (kind === 'voices') await voices.keep(c.id, { credential: v.credential, account: { name: v.account.name }, fromStore: true });
      else if (kind === 'online') await logins.keep(c.id, { credential: v.credential, account: { name: v.account.name }, fromStore: true });
      else await people.adopt(c as Device, v as Parameters<typeof people.adopt>[1]);
      host.log(`${c.label}: taken from your other computers`);
    } catch (e) {
      host.log(`${c.label}: what your other computers share of it was not taken: ${(e as Error).message}`);
    }
  }
}
