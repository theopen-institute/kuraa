// A copy from a device (copyFromDevice): how long it waits to be let in is not how long it has to fetch (0445).
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { personFile } from '../src/peers/person.js';
import { PersonKeys } from '../src/peers/personKeys.js';

// The device copied from, as a node here sees it: it lets this one in after `acceptAfter` ms, and serves no git for
// its first fetch (still weighing the vouch), then does.
const device = { key: 'a'.repeat(64), acceptAfter: 0, fetches: 0 };

vi.mock('../src/peers/node.js', () => ({
  PeerNode: class {
    events: { accepted?: (l: { key: string; remote: string }) => void } = {};
    identity = { adopt: async () => {}, setPin: async () => {}, setDeviceName: async () => {}, addRemote: async () => {}, takeRecords: async () => {}, policy: async () => ({ sealed: false }) };
    async start() {
      setTimeout(() => this.events.accepted?.({ key: device.key, remote: 'laptop' }), device.acceptAfter);
    }
    async fetch() {
      await new Promise((r) => setTimeout(r, 100));
      return ++device.fetches > 1;
    }
    async close() {}
    setMaxFetchBytes() {}
  },
}));
vi.mock('../src/repositoryAt.js', () => ({
  repositoryAt: (dir: string) => ({ init: async () => void mkdirSync(join(dir, '.git'), { recursive: true }), setSetting: async () => {}, gitDir: async () => join(dir, '.git'), checkoutBranch: async () => {} }),
}));

const { copyFromDevice } = await import('../src/peers/join.js');

describe('a copy from a device (0445)', () => {
  it('has its own time to fetch, once let in near the end of a short wait', async () => {
    device.acceptAfter = 150;
    device.fetches = 0;
    const dir = join(mkdtempSync(join(tmpdir(), 'kuraa-copy-')), 'w');
    const copied = await copyFromDevice({
      dir,
      workspace: { id: 'w', secret: 's', forkedFrom: null, genesis: null, branch: 'main', records: [] },
      from: { key: device.key, name: 'Laptop' },
      keys: new PersonKeys(personFile()),
      // Let in at 150 ms, the first fetch failing at 250 ms: past this wait, but not past the copy's time.
      timeoutMs: 200,
    });
    expect(copied).toMatchObject({ dir, branch: 'main', inviter: 'laptop' });
    expect(device.fetches).toBe(2);
  });

  it('dials the workspace’s servers where your workspaces’ entry says they take TCP, not by the DHT alone (0789; the trial of 0868)', async () => {
    device.acceptAfter = 0;
    device.fetches = 1;
    const dir = join(mkdtempSync(join(tmpdir(), 'kuraa-copy-')), 'w');
    await copyFromDevice({
      dir,
      workspace: { id: 'w', secret: 's', forkedFrom: null, genesis: null, branch: 'main', records: [] },
      from: { key: '', name: '' },
      keys: new PersonKeys(personFile()),
      servers: { sealedToo: true, list: [{ key: device.key, name: 'The server', tcp: ['203.0.113.5:4100', 'not an address'] }] },
    });
    // Where the copy's node dials as it starts (connections.ts, dialKnown): the server's address, as said; none made up.
    const hints = JSON.parse(readFileSync(join(dir, '.git', 'kuraa', 'shared', 'hints.json'), 'utf8')) as { tcp: Record<string, string[]> };
    expect(hints.tcp).toEqual({ [device.key]: ['203.0.113.5:4100'] });
  });
});
