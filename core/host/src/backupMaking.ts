// Repositories made for a new workspace's backups (0466): a git site that can make one there
// (`GitSite.make`, `kuraa.git-sites` 1.1: the personal backup's, on GitHub) is offered as a box in Add a workspace
// wherever a token for that site is kept, here or among your settings' shared ones (0440). Ticked, the workspace is made,
// then the repository, with the site's token, and its address kept as the workspace's backup (0422) as one pasted is.
// The maker reaches only the hosts it declares, over https (network.ts). The id the site gave it is kept with the backup,
// so that it, and no other repository, may be deleted from Kuraa as its backup is removed (0544, `deleteMade`).
import { GIT_SITES, type GitSite, type RepositoryMaker, type HostFeature } from '@kuraa-writer/host-kit';
import { onForYou, type PersonChoices } from '@kuraa-writer/feature-kit';
import { knownFeatures } from './feature-shape.js';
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
  maker: RepositoryMaker;
  /** Its git site's label (`Personal backup`), where its token is added (1000 K9). */
  siteLabel: string;
}

/**
 * The makers of the git sites the features here contribute, for each of their sites: those of a person's feature
 * on for the person (as `onForYou` reads their choices, 1000 R7: no workspace's exceptions, as the workspace is new), in
 * the order the features are listed.
 */
export function backupMakers(features: readonly HostFeature[] = [], manifests: readonly unknown[] = [], choices: PersonChoices = { person: {} }): Maker[] {
  const out: Maker[] = [];
  for (const f of knownFeatures(features, manifests)) {
    if (f.scope !== 'person' || !onForYou(f, choices)) continue;
    for (const c of f.contributes ?? []) {
      if (c.point.id !== GIT_SITES.id || c.point.version !== GIT_SITES.version || c.opened) continue;
      const kind = c.contribution as GitSite | undefined;
      const maker = kind?.make;
      if (!kind || typeof kind.id !== 'string' || !maker || typeof maker.make !== 'function' || !Array.isArray(maker.sites)) continue;
      for (const site of maker.sites) {
        const key = `${f.id}.${kind.id}`;
        out.push({ key: `${key}@${site}`, kind: key, feature: f.id, site, label: String(maker.label || kind.label), maker, siteLabel: kind.label });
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
  /** Given up on once this says so. */
  signal?: AbortSignal;
}): Promise<{ kind: string; url: string; label: string; made?: { site: string; id: string } }> {
  const m = o.makers.find((x) => x.key === o.key);
  if (!m) throw new Error(`${o.key} can’t make a repository here. Is its component on?`);
  const login = await o.signIn(m.site);
  if (!login) throw new Error(`No token for ${m.site}. Add one in Settings › Connections › ${m.siteLabel}.`);
  const reach = checkedFetch({ id: m.feature, may: () => true, hosts: () => m.maker.hosts });
  const { signal } = o;
  const fetch: typeof reach = signal ? (input, init) => reach(input, { ...init, signal }) : reach;
  const { url, id } = await m.maker.make({ name: o.name, site: m.site, token: login.password, user: login.username }, { fetch, log: o.log });
  if (typeof url !== 'string' || !/^https:\/\//.test(url)) throw new Error(`${m.label}: no https address came back for the repository.`);
  // Which one it made, as the site knows it (0544): only where its kind could delete it, so that nothing else is kept.
  const made = typeof id === 'string' && id && typeof m.maker.delete === 'function' ? { site: m.site, id } : undefined;
  return { kind: m.kind, url, label: m.label, ...(made ? { made } : {}) };
}

/** The site a backup's repository was made on, for a kind whose maker can delete what it made there (0544); else null. */
export function deletableOn(kind: GitSite | undefined, made: { site: string } | undefined): string | null {
  const maker = kind?.make;
  if (!made || !maker || typeof maker.delete !== 'function' || !Array.isArray(maker.sites) || !maker.sites.includes(made.site)) return null;
  return made.site;
}

/**
 * Delete the repository Kuraa made for a backup (0544), by the id its site gave it, with that site's token: its kind's
 * maker asked, reaching its own hosts alone. Throws, in words for people, where there is no such maker or token, or the
 * site would not (or the maker would not: one not the token's own, not private, or shared).
 */
export async function deleteMade(o: {
  feature: string;
  kind: GitSite;
  made: { site: string; id: string };
  url: string;
  signIn: (site: string) => Promise<{ username: string; password: string } | null>;
  log: (message: string) => void;
}): Promise<void> {
  const maker = o.kind.make;
  if (!deletableOn(o.kind, o.made) || !maker?.delete) throw new Error(`${o.kind.label} can’t delete repositories on ${o.made.site}. Is its component up to date?`);
  const login = await o.signIn(o.made.site);
  if (!login) throw new Error(`No token for ${o.made.site}. Add one in Settings › Connections › ${o.kind.label}.`);
  const fetch = checkedFetch({ id: o.feature, may: () => true, hosts: () => maker.hosts });
  await maker.delete({ id: o.made.id, url: o.url, site: o.made.site, token: login.password, user: login.username }, { fetch, log: o.log });
}

/**
 * Where a token for a site is added (1000 K9, syncGit's `TokensAt`), for a hub with no workspace open: the label of the
 * first git site the features here contribute whose credential is kept by site, as a site's token is read whichever
 * site's it is (`backupSignIn`); null where none takes one.
 */
export function tokensAtOf(features: readonly HostFeature[] = [], manifests: readonly unknown[] = []): string | null {
  for (const f of knownFeatures(features, manifests)) {
    for (const c of f.contributes ?? []) {
      if (c.point.id !== GIT_SITES.id || c.opened) continue;
      const site = c.contribution as GitSite | undefined;
      if (site && typeof site.label === 'string' && site.credential?.perSite) return site.label;
    }
  }
  return null;
}
