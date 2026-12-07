// Repositories made for a new workspace's backups (0466): a kind of personal backup that can make one on a site
// (`BackupKind.make`, `kuraa.backup-kinds` 1.1: the personal backup's, on GitHub) is offered as a box in Add a workspace
// wherever a token for that site is kept, here or among your settings' shared ones (0440). Ticked, the workspace is made,
// then the repository, with the site's token, and its address kept as the workspace's backup (0422) as one pasted is.
// The maker reaches only the hosts it declares, over https (network.ts).
import { BACKUPS, type BackupKind, type BackupMaker, type HostFeature } from '@kuraa-writer/host-kit';
import { knownFeatures } from './features.js';
import { checkedFetch } from './network.js';

/** A repository that can be made for a new workspace here: a kind's maker, on a site whose token is kept. */
export interface BackupOffer {
  /** What it is asked for by: `<kind>@<site>` (`sync-git.git@github.com`). */
  key: string;
  /** The kind's key (`sync-git.git`), and its feature's id. */
  kind: string;
  feature: string;
  site: string;
  /** What the box says (`Back up to GitHub`). */
  label: string;
}

/** How a repository asked for went: its address where it was made, why not where it was not. */
export interface BackupMade {
  key: string;
  label: string;
  url?: string;
  error?: string;
}

interface Maker extends BackupOffer {
  maker: BackupMaker;
}

/**
 * The makers of the kinds of backup the features here contribute, for each of their sites: those of a person's feature
 * on for the person (as they switched it, else as its manifest says), in the order the features are listed.
 */
export function backupMakers(features: readonly HostFeature[] = [], manifests: readonly unknown[] = [], chosen: Record<string, boolean> = {}): Maker[] {
  const out: Maker[] = [];
  for (const f of knownFeatures(features, manifests)) {
    if (f.scope !== 'person' || !(chosen[f.id] ?? f.onByDefault === true)) continue;
    for (const c of f.contributes ?? []) {
      if (c.point.id !== BACKUPS.id || c.point.version !== BACKUPS.version || c.opened) continue;
      const kind = c.contribution as BackupKind | undefined;
      const maker = kind?.make;
      if (!kind || typeof kind.id !== 'string' || !maker || typeof maker.make !== 'function' || !Array.isArray(maker.sites)) continue;
      for (const site of maker.sites) {
        const key = `${f.id}.${kind.id}`;
        out.push({ key: `${key}@${site}`, kind: key, feature: f.id, site, label: String(maker.label || kind.label), maker });
      }
    }
  }
  return out;
}

/** The makers that may be offered: those whose site has a token kept for it (`signIn`). */
export async function backupOffers(makers: readonly Maker[], signIn: (site: string) => Promise<{ username: string; password: string } | null>): Promise<BackupOffer[]> {
  const out: BackupOffer[] = [];
  for (const m of makers) {
    if (await signIn(m.site).catch(() => null)) out.push({ key: m.key, kind: m.kind, feature: m.feature, site: m.site, label: m.label });
  }
  return out;
}

/**
 * A repository made for a workspace by the maker offered by `key`, with its site's token: its address. Throws, in
 * words for people, where there is no such maker, no token, or the site would not make it.
 */
export async function makeBackup(o: {
  makers: readonly Maker[];
  key: string;
  name: string;
  signIn: (site: string) => Promise<{ username: string; password: string } | null>;
  log: (message: string) => void;
}): Promise<{ kind: string; url: string; label: string }> {
  const m = o.makers.find((x) => x.key === o.key);
  if (!m) throw new Error(`No repository can be made here by ${o.key}: is its component on for you?`);
  const login = await o.signIn(m.site);
  if (!login) throw new Error(`No token is kept for ${m.site}: give one in Settings › Components › You.`);
  const fetch = checkedFetch({ id: m.feature, may: () => true, hosts: () => m.maker.hosts });
  const { url } = await m.maker.make({ name: o.name, site: m.site, token: login.password, user: login.username }, { fetch, log: o.log });
  if (typeof url !== 'string' || !/^https:\/\//.test(url)) throw new Error(`${m.label}: no https address came back for the repository.`);
  return { kind: m.kind, url, label: m.label };
}
