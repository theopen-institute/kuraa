// The workspace's repository as personal backups use it (backups.ts, 0422; before it, run-kit's SyncGit, 0221 step 2):
// in Kuraa's terms, whatever git the device has.
import { addressOrigin, shownSite, siteOf } from './sites.js';
import type { Login, NetworkOptions, Repository } from './repository.js';

/** What asking another computer said (a fetch, a push). */
export interface SyncNetworkResult {
  ok: boolean;
  /** What it wrote as its answer (a push's `--porcelain` lines). */
  out: string;
  /** What it said, for people: its errors, else its answer. */
  said: string;
  /** What to do, in Kuraa's words, where it can tell (a site asking for a token): also the last line of `said`. */
  hint?: string;
}

/** The workspace's repository, as far as a backup needs it. */
export interface SyncGit {
  /** The workspace folder. */
  readonly dir: string;
  /** A setting's value, or null. */
  setting(key: string): Promise<string | null>;
  /** Every value a setting has. */
  settings(key: string): Promise<string[]>;
  /** The settings whose names match (a regular expression, as git takes it), with their values. */
  settingsMatching(pattern: string): Promise<[string, string][]>;
  setSetting(key: string, value: string): Promise<void>;
  addSetting(key: string, value: string): Promise<void>;
  /** A setting taken away: every value, or those matching `value` (a regular expression). */
  unsetSetting(key: string, o?: { all?: boolean; value?: string }): Promise<void>;
  addRemote(name: string, url: string): Promise<void>;
  removeRemote(name: string): Promise<void>;
  /** The refs under these prefixes (`refs/heads/`), with the commits they point to. */
  refs(...prefixes: string[]): Promise<{ name: string; oid: string }[]>;
  /** How many commits the local branches have that a remote's (as last fetched) lack. */
  ahead(remote: string): Promise<number>;
  /** Fetch from a remote (hooks off, `env` for its credentials). */
  fetch(remote: string, refspecs: string[], o?: { env?: Record<string, string>; timeoutMs?: number }): Promise<SyncNetworkResult>;
  /** Push to a remote (hooks off, `--porcelain`). */
  push(remote: string, refspecs: string[], o?: { env?: Record<string, string>; timeoutMs?: number }): Promise<SyncNetworkResult>;
}

/** A backup as far as where it is kept: at an address, for a workspace, there alone or beside another's (`apart`, 1076). */
export interface BackupPlace {
  url: string;
  workspace: string;
  apart?: true;
}

/**
 * Where a backup keeps its refs at its address: as they are here, or, beside another workspace of yours' there (1076),
 * under the workspace's id, which only that workspace's backup fetches and pushes. Two at one place would each merge the
 * other's work into its own, as yours.
 */
export const backupPlace = (b: BackupPlace): string => (b.apart ? `refs/kuraa/workspaces/${b.workspace}/` : 'refs/');

/** What a backup's branches are fetched by, into its remote's own. */
export const backupBranches = (b: BackupPlace, remote: string): string => `+${backupPlace(b)}heads/*:refs/remotes/${remote}/*`;

/** Whether a remote whose `fetch` settings are these is one for `b`'s place, not another workspace's at the same address. */
export const remoteIsFor = (b: BackupPlace, fetches: readonly string[]): boolean =>
  fetches.some((f) => f.startsWith(b.apart ? `+${backupPlace(b)}` : '+refs/kuraa/workspaces/')) === !!b.apart;

/** The remote a backup is copied through, made: marked as the backup's, which takes it away with it (backups.ts). */
export async function addBackupRemote(git: Pick<SyncGit, 'addRemote' | 'setSetting'>, remote: string, b: BackupPlace): Promise<void> {
  await git.addRemote(remote, b.url);
  await git.setSetting(`remote.${remote}.kuraaonline`, 'true');
  // What git moves its remote-tracking branches by, after a push too.
  if (b.apart) await git.setSetting(`remote.${remote}.fetch`, backupBranches(b, remote));
}

/** What a site said that means it wants a sign-in: libgit2's words, and git's. */
const ASKS_SIGN_IN = /authentication|credential|401|403|could not read Username|terminal prompts disabled/i;

/**
 * Where a token for a site is added, as people know it (1000 K9): the label of the git site whose credential is kept by
 * site, as its row in Settings is named (`'Personal backup'`); null where no git site here takes one.
 */
export type TokensAt = () => string | null;

/** What to do about a site that asked for a sign-in: a token added, or a new one, where the git site keeping them is. */
export function signInHint(shown: string, given: boolean, at: string | null): string {
  const said = given ? `${shown} refused Kuraa’s token.` : `${shown} needs a token, and this computer has none.`;
  if (!at) return said;
  return `${said} ${given ? 'Add a new one' : 'Add one'} in Settings › Connections › ${at}.`;
}

/**
 * The workspace's repository as a backup uses it. `login`: the sign-in the person gave Kuraa for an address's site
 * (0285), given to each fetch and push over https; none where they gave none, or the host keeps no person's.
 * `confined`: a server device's (0382), each fetch and push kept from this computer's own git set-up. `tokensAt`: where
 * a token is added, said where a site asks for one (the core names no component's page of its own, 1000 K9).
 */
export function syncGitOf(repo: Repository, login?: (url: string) => Promise<Login | null>, confined = false, tokensAt?: TokensAt): SyncGit {
  /** A fetch or push with the sign-in for the remote's site; where a site asks for one and none is kept, it says how. */
  async function network(remote: string, go: (o: NetworkOptions) => Promise<SyncNetworkResult>, asked: NetworkOptions = {}): Promise<SyncNetworkResult> {
    // A server device's (0382): within its bounds, whatever the sync asked.
    const o = confined ? { ...asked, confined: true } : asked;
    const url = (await repo.setting(`remote.${remote}.url`).catch(() => null)) ?? remote;
    const site = siteOf(url);
    const origin = addressOrigin(url);
    const given = site && origin && login ? await login(url).catch(() => null) : null;
    // Bound to where the address leads (0968): given only where git or libgit2 asks that host.
    const r = await go(given && origin ? { ...o, login: { username: given.username, password: given.password, ...origin } } : o);
    if (r.ok || !site || !ASKS_SIGN_IN.test(r.said)) return r;
    const how = signInHint(shownSite(site), !!given, tokensAt?.() ?? null);
    return { ...r, said: `${r.said}\n${how}`, hint: how };
  }
  return {
    get dir() {
      return repo.dir;
    },
    setting: (key) => repo.setting(key),
    settings: (key) => repo.settings(key),
    settingsMatching: (pattern) => repo.settingsMatching(pattern),
    setSetting: (key, value) => repo.setSetting(key, value),
    addSetting: (key, value) => repo.addSetting(key, value),
    unsetSetting: (key, o) => repo.unsetSetting(key, o),
    addRemote: (name, url) => repo.addRemote(name, url),
    removeRemote: (name) => repo.removeRemote(name),
    refs: (...prefixes) => repo.refs(...prefixes),
    async ahead(remote) {
      const [mine, theirs] = await Promise.all([repo.refs('refs/heads/'), repo.refs(`refs/remotes/${remote}/`)]);
      return mine.length ? repo.count({ from: mine.map((r) => r.oid), not: theirs.map((r) => r.oid) }) : 0;
    },
    fetch: (remote, refspecs, o) => network(remote, (n) => repo.fetch(remote, refspecs, n), o),
    push: (remote, refspecs, o) => network(remote, (n) => repo.push(remote, refspecs, n), o),
  };
}

/** Names of this computer and its own network, as an address may give them: loopback, private, link-local, unique-local. */
const OWN_NETWORK = [
  /^localhost$/, /\.localhost$/, /\.local$/, /\.internal$/, /^0\.0\.0\.0$/, /^127\./, /^10\./, /^192\.168\./, /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[01])\./, /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./, /^\[?::1?\]?$/, /^\[?f[cd][0-9a-f]{2}:/, /^\[?fe[89ab][0-9a-f]:/, /^\[?::ffff:/,
];

/**
 * Why a server device may not keep a backup at an address (0382), or null where it may: an https address of a site on the
 * internet, never a remote's name, a folder, SSH (the server's own key) or a name of the server's own network. A name
 * that only resolves to one is not caught here: no redirect to another site (NetworkOptions.confined) and the server's
 * own firewall are what bound that.
 */
export function serverDeviceAddressRefused(target: string): string | null {
  const why = 'A backup from here needs an https address (https://github.com/you/notes-backup.git) and a token. No SSH address or folder.';
  let url: URL;
  try {
    url = new URL(target.trim());
  } catch {
    return why;
  }
  if (url.protocol !== 'https:' || !url.hostname) return why;
  // A name's one trailing dot (`localhost.`, the root's) names the same computer: taken off before it is weighed.
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (OWN_NETWORK.some((re) => re.test(host))) return why;
  return null;
}
