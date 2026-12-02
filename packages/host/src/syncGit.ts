// The workspace's repository as a sync component is given it (run-kit's SyncGit;
// decision 0221, step 2): in Kuraa's terms, and the git program itself only for a
// sync written before those (1.5), only where the device has it.
import type { SyncGit } from '@kuraa/run-kit';
import { NotHere, type Repository } from './repository.js';
import { LibgitRepository } from './repositoryLibgit.js';
import { ProgramRepository } from './repositoryProgram.js';

/** The workspace's repository as a sync is given it (run-kit's SyncGit; 0221, step 2). */
export function syncGitOf(repo: Repository): SyncGit {
  return {
    get dir() {
      return repo.dir;
    },
    run(args, o) {
      // Only where the git program is (a sync written before 1.5).
      const program = repo instanceof ProgramRepository ? repo : repo instanceof LibgitRepository ? repo.program : null;
      if (!program) throw new NotHere('Running git');
      return program.git.run(args, o);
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

