// TRANSITION(0804, until 0.33): the helper git fetched from devices with, left by an older version, taken away.
//
// Devices fetch from each other by Kuraa's packs alone since 0804: git's own fetch between them (the helper
// `git-remote-kuraa`, which the host wrote into the workspace's git folder and git found there) is gone. Needed where
// that helper is still there; carried once: its folder taken away, and the port file it read, which the host wrote as it
// started and took away as it stopped (left by a host that did not stop).
import { existsSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { carry } from './carry.js';

const left = async (git: { gitDir(): Promise<string> }) => {
  const state = join(await git.gitDir(), 'kuraa');
  return { bin: join(state, 'bin'), port: join(state, 'peer.json') };
};

export default carry({
  id: 'git-helper-gone',
  record: '0804',
  version: '0.31.2',
  until: '0.33',
  scope: 'workspace',
  what: "the helper git fetched from your devices with taken away: they fetch by Kuraa's own packs alone",
  needed: async ({ host }) => {
    const { bin, port } = await left(host.git);
    // eslint-disable-next-line kuraa/read-not-absent -- not carried this once: asked again at the next start
    return existsSync(bin) || existsSync(port);
  },
  carry: async ({ host }) => {
    const { bin, port } = await left(host.git);
    await rm(bin, { recursive: true, force: true });
    await rm(port, { force: true });
  },
});
