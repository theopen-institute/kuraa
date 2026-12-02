// The workspace's repository as a sync component is given it (run-kit's SyncGit;
// decision 0221, step 2): in Kuraa's terms. Since run contract 2.0 (0242), never the
// git program itself: `run`, deprecated since 1.5, is gone.
import type { SyncGit } from '@kuraa/run-kit';
import type { Repository } from './repository.js';

/** The workspace's repository as a sync is given it (run-kit's SyncGit; 0221, step 2). */
export function syncGitOf(repo: Repository): SyncGit {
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
    fetch: (remote, refspecs, o) => repo.fetch(remote, refspecs, o),
    push: (remote, refspecs, o) => repo.push(remote, refspecs, o),
  };
}

