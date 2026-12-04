// The components that ask the person for a credential (0298, step 3), as the core keeps them: each declares what it
// asks for (`CredentialDeclaration`); the core keeps it beside the person's key, by a name (`references/zotero`,
// `devices/remarkable`, `voices/elevenlabs`, `online/github.com` for a sync's token by site), shares it among their
// computers where they say so (shared-credentials.ts, by that name alone), and shows one row for it in Settings
// (credential-routes.ts). What a kind keeps beside a credential, and what it opens with one, is its keeper's
// (references.ts, devices.ts); the rest keep nothing more (`plainKeeper`).
import { dirname, join } from 'node:path';
import type { CredentialDeclaration } from '@kuraa/run-kit';
import { plainKeeper, type CredentialKeeper, type KeptCredential } from './credentials.js';
import type { Host } from './host.js';
import { personFile } from './peers/person.js';
import { personDevices } from './devices.js';
import { personReferences } from './references.js';

/** A component asking for a credential. */
export interface Asker {
  /** The kind of component, as Settings › Components lists it. */
  kind: 'references' | 'devices' | 'voices' | 'syncs';
  /** The folder its credentials are kept in beside the person's key: the first part of their names. */
  folder: string;
  /** The component's id. */
  id: string;
  label: string;
  description: string;
  declared: CredentialDeclaration;
  keeper: CredentialKeeper;
}

/** One credential: its asker, and what it is for (the component's id, or a site). */
export interface Named {
  asker: Asker;
  /** The component's id, or for one by site, the site. */
  id: string;
  name: string;
}

const personDir = () => dirname(personFile());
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
 * own host), every one; in a seat, its backups' tokens (0382) and its devices' pairings (0385), where it keeps them.
 * Elsewhere none: nobody uses its owner's key.
 */
export const keepsHere = (host: Host, a: Asker): boolean =>
  !!host.options.managePerson || (!!host.options.seatBackups && a.kind === 'syncs') || (!!host.options.seatDevices && a.kind === 'devices');

/** Whether this host is a seat, keeping some of its person's credentials in its own folder on its server (0382, 0385). */
export const inSeat = (host: Host): boolean => !host.options.managePerson && !!(host.options.seatBackups || host.options.seatDevices);

/**
 * Every component here that asks for a credential, in the order Settings lists them. In a seat, its devices' (0385)
 * and its syncs' (0382), where it keeps each: no reference library's key or voice's.
 */
export function askers(host: Host): Asker[] {
  const log = (m: string) => host.log(m);
  const devices = (folder: string): Asker[] => [...host.devices.values()].map((d) => ({
    kind: 'devices' as const, folder: 'devices', id: d.id, label: d.label, description: d.description ?? '', declared: d.credential, keeper: personDevices(folder, log, () => host.shown).keeper(d),
  }));
  if (inSeat(host)) {
    const { seatBackups: backups, seatDevices: kept } = host.options;
    return [
      ...(kept ? devices(kept.folder) : []),
      ...(backups ? [...host.syncs.values()].filter(({ sync }) => sync.credential).map(({ sync }) => ({
        kind: 'syncs' as const, folder: sync.id, id: sync.id, label: sync.label, description: sync.description ?? '', declared: sync.credential!, keeper: seatKeeper(join(backups.credentials, sync.id)),
      })) : []),
    ];
  }
  const out: Asker[] = [];
  for (const s of host.referenceSources.values()) {
    out.push({ kind: 'references', folder: 'references', id: s.id, label: s.label, description: s.description ?? '', declared: s.credential, keeper: personReferences(log).keeper(s) });
  }
  out.push(...devices(personDir()));
  for (const v of host.voiceSources.values()) {
    if (v.credential) out.push({ kind: 'voices', folder: 'voices', id: v.id, label: v.label, description: v.description, declared: v.credential, keeper: plainAt('voices') });
  }
  for (const { sync } of host.syncs.values()) {
    if (sync.credential) out.push({ kind: 'syncs', folder: sync.id, id: sync.id, label: sync.label, description: sync.description ?? '', declared: sync.credential, keeper: plainAt(sync.id) });
  }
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

/** The credential a sync's session signs in to an address's site with (0285): as kept for that site, or null. */
export async function siteSignIn(host: Host, sync: string, url: string): Promise<{ username: string; password: string } | null> {
  const a = askers(host).find((x) => x.kind === 'syncs' && x.id === sync && x.declared.perSite);
  const site = siteOf(url);
  const kept = a && site ? await a.keeper.read(site) : null;
  return kept ? { username: kept.account.name, password: kept.credential } : null;
}
