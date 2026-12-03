// The workspace's repository as a sync component is given it (run-kit's SyncGit;
// decision 0221, step 2): in Kuraa's terms. Since run contract 2.0 (0242), never the
// git program itself: `run`, deprecated since 1.5, is gone.
import type { SyncGit, SyncNetworkResult } from '@kuraa/run-kit';
import { shownSite, siteOf } from './online-logins.js';
import type { Login, NetworkOptions, Repository } from './repository.js';

/** What a site said that means it wants a sign-in: libgit2's words, and git's. */
const ASKS_SIGN_IN = /authentication|credential|401|403|could not read Username|terminal prompts disabled/i;

/**
 * The workspace's repository as a sync is given it (run-kit's SyncGit; 0221, step 2). `login`: the sign-in the person
 * gave Kuraa for an address's site (0285), given to each fetch and push over https; none where they gave none, or the
 * host keeps no person's.
 */
export function syncGitOf(repo: Repository, login?: (url: string) => Promise<Login | null>): SyncGit {
  /** A fetch or push with the sign-in for the remote's site; where a site asks for one and none is kept, it says how. */
  async function network(remote: string, go: (o: NetworkOptions) => Promise<SyncNetworkResult>, o: NetworkOptions = {}): Promise<SyncNetworkResult> {
    const url = (await repo.setting(`remote.${remote}.url`).catch(() => null)) ?? remote;
    const site = siteOf(url);
    const given = site && login ? await login(url).catch(() => null) : null;
    const r = await go(given ? { ...o, login: given } : o);
    if (r.ok || !site || !ASKS_SIGN_IN.test(r.said)) return r;
    const how = given
      ? `${shownSite(site)} refused the token Kuraa has for it: give a new one (Settings › Components, the online copy).`
      : `${shownSite(site)} asks for a sign-in: give Kuraa a token for it (Settings › Components, the online copy).`;
    return { ...r, said: `${r.said}\n${how}` };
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
