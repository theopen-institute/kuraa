// The components that ask the person for a credential (0298, step 3), as the core keeps them: each declares what it
// asks for (`CredentialDeclaration`); the core keeps it beside the person's key, by a name (`features.references-zotero/key`,
// `features.device-remarkable/pairing`, `features.voice-cloud/elevenlabs`, `online/github.com` for a personal backup's token by site, 0422), shares it among their
// computers where they say so (shared-credentials.ts, by that name alone), and shows one row for it in Settings
// (credential-routes.ts). Beside a credential each keeps only whose account it reaches (`plainKeeper`).
//
// A feature's host part declares its credentials the same way (0417's credentials step: `HostFeature.credentials`),
// each by a name of its own, kept in a folder for the feature (`features.cover/unsplash`) and given to its parts by
// `credential(name)` (featureCredential); what checks one reaches the network only as the feature's parts may. One
// that says `serverDevice: true` (0427 §5: a tablet's pairing) is kept in a server device too, in the server device's own folder, where the
// server lets its server devices keep credentials (`--no-device-credentials`, 0385).
import { dirname, join } from 'node:path';
import type { CredentialDeclaration } from '@kuraa-writer/host-kit';
import type { FeatureCredential } from '@kuraa-writer/host-kit';
import { plainKeeper, type CredentialKeeper, type KeptCredential } from './credentials.js';
import type { HostPorts, PortOptions } from './host-ports.js';
import type { PersonKeys } from './peers/person.js';
import type { HostFeatures } from './features.js';
import { checkedFetch } from './network.js';

/** A component asking for a credential. */
export interface Asker {
  /** The kind of component, as Settings › Components lists it: a feature's under its feature. */
  kind: 'backups' | 'features';
  /** The folder its credentials are kept in beside the person's key: the first part of their names. */
  folder: string;
  /** The component's id; a feature's credential's, its name among the feature's. */
  id: string;
  /** A feature's credential's: the feature's id. */
  feature?: string;
  label: string;
  description: string;
  declared: CredentialDeclaration;
  keeper: CredentialKeeper;
  /** The network, as what checks its credential reaches it: a feature's as its parts may (0417 §9), a backup's the platform's. */
  fetch: (input: string | URL, init?: RequestInit) => Promise<Response>;
}

/** One credential: its asker, and what it is for (the component's id, or a site). */
export interface Named {
  asker: Asker;
  /** The component's id, or for one by site, the site. */
  id: string;
  name: string;
}

/** The folder personal backups' tokens are kept in, by site (`online/github.com`): its name since the online copy's (0285). */
export const BACKUP_TOKENS = 'online';
const plain = new Map<string, CredentialKeeper>();
/** The keeper of a folder beside a person's key (their identity's file) that keeps nothing more: one for each, so that what one reads, all do. */
export function plainAt(person: string, folder: string): CredentialKeeper {
  const dir = join(dirname(person), folder);
  let k = plain.get(dir);
  if (!k) plain.set(dir, (k = plainKeeper(dir)));
  return k;
}

/** The keeper of a server device's credentials (0382, 0385): in the server device's own folder, apart from every other server device's. */
const serverDeviceKeepers = new Map<string, CredentialKeeper>();
export function serverDeviceKeeper(dir: string): CredentialKeeper {
  let k = serverDeviceKeepers.get(dir);
  if (!k) serverDeviceKeepers.set(dir, (k = plainKeeper(dir)));
  return k;
}

/**
 * Whether a credential is given and used here: where the host manages its person (the desktop app, the command line's
 * own host), every one; in a server device, its backups' tokens (0382) and the features' credentials that say `serverDevice: true` (0385,
 * 0427 §5: a tablet's pairing), where it keeps them. Elsewhere none: nobody uses its owner's key.
 */
export const keepsHere = (host: CredentialedHost, a: Asker): boolean =>
  !!host.options.managePerson || (!!host.options.deviceBackups && a.kind === 'backups') || (!!host.options.deviceCredentials && serverDeviceKept(a));

/** A feature's credential that a server device may keep (0427 §5: `serverDevice: true`). */
const serverDeviceKept = (a: Asker): boolean => a.kind === 'features' && (a.declared as FeatureCredential).serverDevice === true;

/** What the credentials asked for are read from: a workspace's host, or your identity's routes on a hub (PersonHere). */
export interface AskerHost {
  readonly features?: HostFeatures;
  readonly options: Pick<PortOptions, 'managePerson' | 'deviceBackups' | 'deviceCredentials'>;
  /** Whose: their keys, beside which their credentials are kept. */
  readonly keys: PersonKeys;
}

/** Whether this host is a server device, keeping some of its person's credentials in its own folder on its server (0382, 0385). */
export const inServerDevice = (host: AskerHost): boolean => !host.options.managePerson && !!(host.options.deviceBackups || host.options.deviceCredentials);

/** The platform's own network, for what checks a backup's token (until its own record, 0418 §9). */
const platformFetch = (input: string | URL, init?: RequestInit): Promise<Response> => globalThis.fetch(input, init);

/** The folder a feature's credentials are kept in, beside the person's key (`features.cover`). */
export const featureFolder = (feature: string): string => `features.${feature}`;

/**
 * A feature's credentials, as askers: one for each it declares, by its name, in the feature's folder beside the
 * person's key; in a server device (`serverDevice`: its folder), only those that say `serverDevice: true` (0427 §5), in the feature's folder there.
 */
function featureAskers(host: AskerHost, serverDevice?: string): Asker[] {
  const out: Asker[] = [];
  // A host made of parts (a test's), or the hub with no workspace open (PersonHere), may have no features at all.
  const features = host.features;
  if (!features) return out;
  for (const f of features.loaded.values()) {
    for (const c of f.credentials ?? []) {
      if (serverDevice !== undefined && c.serverDevice !== true) continue;
      const folder = featureFolder(f.id);
      const keeper = serverDevice !== undefined ? serverDeviceKeeper(join(serverDevice, folder)) : plainAt(host.keys.file, folder);
      out.push({ kind: 'features', folder, id: c.name, feature: f.id, label: f.label, description: f.description ?? '', declared: c, keeper, fetch: checkedFetch(features.networkRule(f.id)) });
    }
  }
  return out;
}

/**
 * Every component here that asks for a credential, in the order Settings lists them, the features' last. In a server device,
 * its backups' (0382) and the features' that say `serverDevice: true` (0385, 0427 §5), where it keeps each: no other feature's.
 */
export function askers(host: AskerHost): Asker[] {
  // The kinds of personal backup the features here describe (0422), each by its key, their tokens one for each site
  // (`online/<site>`, a site's token serving every backup there, whichever kind).
  const backups = (keeper: CredentialKeeper): Asker[] => (host.features?.backupKinds() ?? []).filter((k) => k.kind.credential).map((k) => ({
    kind: 'backups' as const, folder: BACKUP_TOKENS, id: k.key, feature: k.feature, label: k.kind.label, description: k.kind.description ?? '', declared: k.kind.credential!, keeper, fetch: platformFetch,
  }));
  if (inServerDevice(host)) {
    const { deviceBackups: kept, deviceCredentials: paired } = host.options;
    return [...(kept ? backups(serverDeviceKeeper(join(kept.credentials, BACKUP_TOKENS))) : []), ...(paired ? featureAskers(host, paired.folder) : [])];
  }
  const out: Asker[] = [...backups(plainAt(host.keys.file, BACKUP_TOKENS))];
  out.push(...featureAskers(host));
  return out;
}

/** A credential's name: its asker's folder and the component's id, or the site for one by site. */
export const nameOf = (a: Asker, site?: string): string => `${a.folder}/${a.declared.perSite ? site ?? '' : a.id}`;

/** A credential by its name; null where no component here asks for one by it. */
export function named(host: CredentialedHost, name: string): Named | null {
  const at = name.indexOf('/');
  if (at < 0) return null;
  const [folder, id] = [name.slice(0, at), name.slice(at + 1)];
  for (const a of askers(host)) {
    if (a.folder !== folder) continue;
    if (a.declared.perSite ? SITE.test(id) : a.id === id) return { asker: a, id, name };
  }
  return null;
}

/** Every credential that is kept here or that `sealed` names, by its name: one for each component, and each site kept. */
export async function everyNamed(host: CredentialedHost, sealed: string[] = []): Promise<Named[]> {
  const out: Named[] = [];
  for (const a of askers(host)) {
    if (!a.declared.perSite) {
      out.push({ asker: a, id: a.id, name: nameOf(a) });
      continue;
    }
    const sites = new Set([...(await a.keeper.ids()), ...sealed.filter((n) => n.startsWith(`${a.folder}/`)).map((n) => n.slice(a.folder.length + 1))]);
    for (const site of [...sites].filter((x) => SITE.test(x)).sort()) out.push({ asker: a, id: site, name: nameOf(a, site) });
  }
  return out;
}

/** What is kept here for a credential. */
export const keptOf = (n: Named): Promise<KeptCredential | null> => n.asker.keeper.read(n.id);

/** As keptOf, but a key store that fails thrown, never taken as none (0665): before taking it out of your other computers. */
export const keptSurely = (n: Named): Promise<KeptCredential | null> => n.asker.keeper.readSure(n.id);

/** Every credential kept here read once (0391, step 4): one still in its file is moved into the system's key store. */
export async function readEveryKept(host: CredentialedHost): Promise<void> {
  for (const n of await everyNamed(host)) await keptOf(n).catch(() => null);
}

/** Sites, as tokens are kept by them (sites.ts: what syncing reads without the credentials, 0601). */
export { SITE, shownSite, siteOf } from './sites.js';
import { SITE, shownSite, siteOf } from './sites.js';

/** What the credentials asked for here need of the host (0792 R1: its port). */
type CredentialedHost = Pick<HostPorts, 'features' | 'keys' | 'log' | 'options'>;

/** What a credential is called where it is shown: its component's name, and for one by site, the site. */
export const labelOf = (n: Named): string => (n.asker.declared.perSite ? `${n.asker.label}: ${shownSite(n.id)}` : n.asker.label);

/** The credential a personal backup signs in to an address's site with (0285, 0422): as kept for that site, whichever kind, or null. */
export async function siteSignIn(host: CredentialedHost, url: string): Promise<{ username: string; password: string } | null> {
  const a = askers(host).find((x) => x.kind === 'backups' && x.declared.perSite);
  const site = siteOf(url);
  const kept = a && site ? await a.keeper.read(site) : null;
  return kept ? { username: kept.account.name, password: kept.credential } : null;
}

// ---------------------------------------------------------------------------
// Told as credentials change (0417's credentials step: a part's `onCredentialsChange`)

const changeListeners = new Set<(name: string) => void>();

/** Be told of each credential entered, changed or removed here (by its name), from Settings or the person's other computers. */
export function onCredentialChanged(fn: (name: string) => void): () => void {
  changeListeners.add(fn);
  return () => changeListeners.delete(fn);
}

/** Be told of each of a feature's credentials entered, changed or removed here (those in its folder). */
export function onFeatureCredentialChanged(feature: string, fn: () => void): () => void {
  return onCredentialChanged((name) => {
    if (name.startsWith(`${featureFolder(feature)}/`)) fn();
  });
}

/** A credential was entered, changed or removed here: whoever listens is told (a listener that throws is passed over). */
export function credentialChanged(name: string): void {
  for (const fn of [...changeListeners]) {
    try {
      fn(name);
    } catch {
      // A part's listener is its own trouble.
    }
  }
}

/**
 * A feature's credential, as its part is given it (`credential(name)`): what is kept for it here, and whose account it
 * is; null where nothing is, or this host keeps none of its person's (a server, a server device), or the feature declares none of
 * that name (its part is refused that before: componentBase).
 */
export async function featureCredential(host: CredentialedHost, feature: string, name: string): Promise<{ secret: string; account: { name: string } } | null> {
  const a = askers(host).find((x) => x.kind === 'features' && x.folder === featureFolder(feature) && x.id === name);
  if (!a || !keepsHere(host, a)) return null;
  const kept = await a.keeper.read(name);
  return kept ? { secret: kept.credential, account: { ...kept.account } } : null;
}
