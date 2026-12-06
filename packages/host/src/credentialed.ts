// The components that ask the person for a credential (0298, step 3), as the core keeps them: each declares what it
// asks for (`CredentialDeclaration`); the core keeps it beside the person's key, by a name (`references/zotero`,
// `devices/remarkable`, `voices/elevenlabs`, `online/github.com` for a personal backup's token by site, 0422), shares it among their
// computers where they say so (shared-credentials.ts, by that name alone), and shows one row for it in Settings
// (credential-routes.ts). What a kind keeps beside a credential, and what it opens with one, is its keeper's
// (references.ts, devices.ts); the rest keep nothing more (`plainKeeper`).
//
// A feature's host part declares its credentials the same way (0417's credentials step: `HostFeature.credentials`),
// each by a name of its own, kept in a folder for the feature (`features.cover/unsplash`) and given to its parts by
// `credential(name)` (featureCredential); what checks one reaches the network only as the feature's parts may. One
// that says `seat: true` (0427 §5: a tablet's pairing) is kept in a seat too, in the seat's own folder, where the
// server lets its seats keep credentials (`--no-seat-credentials`), as a device's pairing is (0385).
import { dirname, join } from 'node:path';
import type { CredentialDeclaration } from '@kuraa-writer/run-kit';
import type { FeatureCredential } from '@kuraa-writer/feature-kit/host';
import { plainKeeper, type CredentialKeeper, type KeptCredential } from './credentials.js';
import type { Host } from './host.js';
import { personFile } from './peers/person.js';
import { personDevices } from './devices.js';
import { personReferences } from './references.js';
import { checkedFetch } from './network.js';

/** A component asking for a credential. */
export interface Asker {
  /** The kind of component, as Settings › Components lists it: a feature's under its feature. */
  kind: 'references' | 'devices' | 'voices' | 'backups' | 'features';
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
  /** The network, as what checks its credential reaches it: a feature's as its parts may (0417 §9), a run component's the platform's. */
  fetch: (input: string | URL, init?: RequestInit) => Promise<Response>;
}

/** One credential: its asker, and what it is for (the component's id, or a site). */
export interface Named {
  asker: Asker;
  /** The component's id, or for one by site, the site. */
  id: string;
  name: string;
}

const personDir = () => dirname(personFile());
/** The folder personal backups' tokens are kept in, by site (`online/github.com`): its name since the online copy's (0285). */
export const BACKUP_TOKENS = 'online';
const plain = new Map<string, CredentialKeeper>();
/** The keeper of a folder that keeps nothing more: one for each, so that what one reads, all do. */
export function plainAt(folder: string): CredentialKeeper {
  const dir = join(personDir(), folder);
  let k = plain.get(dir);
  if (!k) plain.set(dir, (k = plainKeeper(dir)));
  return k;
}

/** The keeper of a seat's tokens for its backups (0382): in the seat's own folder, apart from every other seat's. */
const seatKeepers = new Map<string, CredentialKeeper>();
function seatKeeper(dir: string): CredentialKeeper {
  let k = seatKeepers.get(dir);
  if (!k) seatKeepers.set(dir, (k = plainKeeper(dir)));
  return k;
}

/**
 * Whether a credential is given and used here: where the host manages its person (the desktop app, the command line's
 * own host), every one; in a seat, its backups' tokens (0382), its devices' pairings (0385) and the features'
 * credentials that say `seat: true` (0427 §5), where it keeps them. Elsewhere none: nobody uses its owner's key.
 */
export const keepsHere = (host: Host, a: Asker): boolean =>
  !!host.options.managePerson || (!!host.options.seatBackups && a.kind === 'backups') || (!!host.options.seatCredentials && (a.kind === 'devices' || seatKept(a)));

/** A feature's credential that a seat may keep (0427 §5: `seat: true`). */
const seatKept = (a: Asker): boolean => a.kind === 'features' && (a.declared as FeatureCredential).seat === true;

/** Whether this host is a seat, keeping some of its person's credentials in its own folder on its server (0382, 0385). */
export const inSeat = (host: Host): boolean => !host.options.managePerson && !!(host.options.seatBackups || host.options.seatCredentials);

/** The platform's own network, for what checks a run component's credential (until its own record, 0418 §9). */
const platformFetch = (input: string | URL, init?: RequestInit): Promise<Response> => globalThis.fetch(input, init);

/** The folder a feature's credentials are kept in, beside the person's key (`features.cover`). */
export const featureFolder = (feature: string): string => `features.${feature}`;

/**
 * A feature's credentials, as askers: one for each it declares, by its name, in the feature's folder beside the
 * person's key; in a seat (`seat`: its folder), only those that say `seat: true` (0427 §5), in the feature's folder there.
 */
function featureAskers(host: Host, seat?: string): Asker[] {
  const out: Asker[] = [];
  // A host made of parts (a test's) may have no features at all.
  for (const f of host.features?.loaded.values() ?? []) {
    for (const c of f.credentials ?? []) {
      if (seat !== undefined && c.seat !== true) continue;
      const folder = featureFolder(f.id);
      const keeper = seat !== undefined ? seatKeeper(join(seat, folder)) : plainAt(folder);
      out.push({ kind: 'features', folder, id: c.name, feature: f.id, label: f.label, description: f.description ?? '', declared: c, keeper, fetch: checkedFetch(host.features.networkRule(f.id)) });
    }
  }
  return out;
}

/**
 * Every component here that asks for a credential, in the order Settings lists them, the features' last. In a seat,
 * its devices' (0385), its backups' (0382) and the features' that say `seat: true` (0427 §5), where it keeps each: no
 * reference library's key, voice's, or other feature's.
 */
export function askers(host: Host): Asker[] {
  const log = (m: string) => host.log(m);
  const devices = (folder: string): Asker[] => [...host.devices.values()].map((d) => ({
    kind: 'devices' as const, folder: 'devices', id: d.id, label: d.label, description: d.description ?? '', declared: d.credential, keeper: personDevices(folder, log, () => host.shown).keeper(d), fetch: platformFetch,
  }));
  // The kinds of personal backup the features here describe (0422), each by its key, their tokens one for each site
  // (`online/<site>`, a site's token serving every backup there, whichever kind).
  const backups = (keeper: CredentialKeeper): Asker[] => (host.features?.backupKinds() ?? []).filter((k) => k.kind.credential).map((k) => ({
    kind: 'backups' as const, folder: BACKUP_TOKENS, id: k.key, feature: k.feature, label: k.kind.label, description: k.kind.description ?? '', declared: k.kind.credential!, keeper, fetch: platformFetch,
  }));
  if (inSeat(host)) {
    const { seatBackups: kept, seatCredentials: paired } = host.options;
    return [...(paired ? devices(paired.folder) : []), ...(kept ? backups(seatKeeper(join(kept.credentials, BACKUP_TOKENS))) : []), ...(paired ? featureAskers(host, paired.folder) : [])];
  }
  const out: Asker[] = [];
  for (const s of host.referenceSources.values()) {
    out.push({ kind: 'references', folder: 'references', id: s.id, label: s.label, description: s.description ?? '', declared: s.credential, keeper: personReferences(log).keeper(s), fetch: platformFetch });
  }
  out.push(...devices(personDir()));
  for (const v of host.voiceSources.values()) {
    if (v.credential) out.push({ kind: 'voices', folder: 'voices', id: v.id, label: v.label, description: v.description, declared: v.credential, keeper: plainAt('voices'), fetch: platformFetch });
  }
  out.push(...backups(plainAt(BACKUP_TOKENS)));
  out.push(...featureAskers(host));
  return out;
}

/** A credential's name: its asker's folder and the component's id, or the site for one by site. */
export const nameOf = (a: Asker, site?: string): string => `${a.folder}/${a.declared.perSite ? site ?? '' : a.id}`;

/** A credential by its name; null where no component here asks for one by it. */
export function named(host: Host, name: string): Named | null {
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
export async function everyNamed(host: Host, sealed: string[] = []): Promise<Named[]> {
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

/** Every credential kept here read once (0391, step 4): one still in its file is moved into the system's key store. */
export async function readEveryKept(host: Host): Promise<void> {
  for (const n of await everyNamed(host)) await keptOf(n).catch(() => null);
}

/** A site as tokens are kept by it: its host, with its port where it names one, in lower case; a file name on every system. */
const SITE = /^[a-z0-9[][a-z0-9._[\]-]*$/;

/**
 * The site of an https (or http) address (`github.com`, `git.example.org_8443`); null for any other address (SSH, a
 * folder): those take no token.
 */
export function siteOf(url: string): string | null {
  const m = /^https?:\/\/(?:[^@/]*@)?([^/?#]+)/i.exec(url.trim());
  if (!m) return null;
  const site = m[1]!.toLowerCase().replace(/:/g, '_');
  return SITE.test(site) ? site : null;
}

/** A site as a person reads it: its port with a colon again. */
export const shownSite = (site: string): string => site.replace(/_(\d+)$/, ':$1');

/** What a credential is called where it is shown: its component's name, and for one by site, the site. */
export const labelOf = (n: Named): string => (n.asker.declared.perSite ? `${n.asker.label}: ${shownSite(n.id)}` : n.asker.label);

/** The credential a personal backup signs in to an address's site with (0285, 0422): as kept for that site, whichever kind, or null. */
export async function siteSignIn(host: Host, url: string): Promise<{ username: string; password: string } | null> {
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
 * is; null where nothing is, or this host keeps none of its person's (a server, a seat). Throws for one the feature does
 * not declare.
 */
export async function featureCredential(host: Host, feature: string, name: string): Promise<{ secret: string; account: { name: string } } | null> {
  const declared = host.features.loaded.get(feature)?.credentials?.some((c) => c.name === name);
  if (!declared) throw new Error(`The feature ${feature} asks for a credential "${name}" it does not declare (credentials: [{ name: "${name}", … }]).`);
  const a = askers(host).find((x) => x.kind === 'features' && x.folder === featureFolder(feature) && x.id === name);
  if (!a || !keepsHere(host, a)) return null;
  const kept = await a.keeper.read(name);
  return kept ? { secret: kept.credential, account: { ...kept.account } } : null;
}
