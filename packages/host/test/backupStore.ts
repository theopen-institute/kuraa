// Personal backups for a test's host (0422): the person's settings kept in memory, as the hub's store keeps them, and
// the feature that describes the git kind, with its manifest.
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import syncGit from '@kuraa-writer/sync-git';
import syncGitPackage from '@kuraa-writer/sync-git/package.json' with { type: 'json' };
import type { BackupStore } from '../src/backups.js';
import { changeBackups, readBackups } from '../src/you.js';

/** One person's settings, as far as backups go; shared by the hosts given it, as one person's computers share theirs. */
export function memoryBackups(): BackupStore & { text: () => string } {
  let text = '';
  return {
    text: () => text,
    backups: async () => readBackups(text),
    changeBackups: async (change) => {
      text = changeBackups(text, change, Date.now());
    },
  };
}

/** One person's settings that already keep a git backup of the workspace `workspace` (its id), named `name`, at `url`. */
export async function backupsWith(workspace: string, name: string, url: string): Promise<ReturnType<typeof memoryBackups>> {
  const store = memoryBackups();
  await store.changeBackups([{ workspace, name, backup: { kind: 'sync-git.git', url } }]);
  return store;
}

/** What a host needs to keep its person's backups: the store, the feature, and that it keeps them. */
export function withBackups(store: BackupStore = memoryBackups()) {
  return { manageOnline: true, yourBackups: () => store, features: [syncGit], manifests: [syncGitPackage.kuraa] };
}

/** A workspace's own id, set in its git config as syncing would set it: what its backups are kept by. */
export function giveWorkspaceId(dir: string, id = randomBytes(16).toString('hex')): string {
  execFileSync('git', ['config', 'kuraa.workspace', id], { cwd: dir });
  return id;
}
