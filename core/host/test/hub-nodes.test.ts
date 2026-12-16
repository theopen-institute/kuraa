// What a hub asks across the workspaces it holds (hub-nodes.ts, 0831 R3): a server's sweep asks of all its devices'
// keys in one pass over them, and a page published is answered from the workspaces open, waiting for those still
// opening only where none of them has it.
import { describe, expect, it } from 'vitest';
import { HubNodes, type HubNodesPort } from '../src/hub-nodes.js';
import type { KeptHost } from '../src/host-start.js';
import type { Entry } from '../src/hub-types.js';

/** A workspace as the hub holds it: its policy's dropped keys and publications, its cut keys, and each person's keys left out. */
interface Held { out?: string[]; cut?: string[]; left?: Record<string, string[]>; pages?: string[]; sealed?: boolean; broken?: boolean }

function hub(held: Record<string, Held>, opening: Record<string, Held> = {}) {
  const asked = { policy: 0, cut: 0, dropped: 0 };
  const hostOf = (h: Held) => {
    const policy = { workspace: 'ws', out: { keys: new Set(h.out ?? []) }, publications: new Map((h.pages ?? []).map((id) => [id, { id, version: 'v', path: 'a.md', space: null }])) };
    const node = {
      myKey: 'me',
      withholdsBranches: () => !!h.sealed,
      policy: async () => ({ policy, me: null }),
      identity: {
        policy: async () => {
          asked.policy++;
          if (h.broken) throw new Error('its records could not be read');
          return policy;
        },
        cutKeys: async () => {
          asked.cut++;
          return new Map((h.cut ?? []).map((k) => [k, {}]));
        },
        droppedKeys: async (person: string) => {
          asked.dropped++;
          return h.left?.[person] ?? [];
        },
      },
    };
    // A page's version not here yet: said so, nothing made.
    return { host: { peers: { node }, git: { has: async () => false } }, token: '', close: async () => undefined } as unknown as KeptHost;
  };
  const entries: Entry[] = [...Object.keys(held), ...Object.keys(opening)].map((id) => ({ id, name: id, dir: `/nowhere/${id}`, added: '' }));
  const hosts = new Map<string, KeptHost>(Object.entries(held).map(([id, h]) => [id, hostOf(h)]));
  let open!: () => void;
  const done = new Promise<void>((resolve) => (open = resolve));
  let waited = 0;
  const logged: string[] = [];
  const port: HubNodesPort = {
    entries: () => entries,
    hosts,
    opened: async () => {
      waited++;
      if (Object.keys(opening).length) await done;
    },
    log: (m) => logged.push(m),
  };
  const finish = () => {
    for (const [id, h] of Object.entries(opening)) hosts.set(id, hostOf(h));
    open();
  };
  return { nodes: new HubNodes(port), asked, finish, waited: () => waited, logged };
}

describe('a server’s devices’ keys, asked of its workspaces (0831 R3)', () => {
  it('each said dropped, revoked or left out as before, in that order, from one look at each workspace for them all', async () => {
    const { nodes, asked } = hub({
      a: { out: ['k1'], cut: ['k1', 'k2'] },
      b: { cut: ['k3'], left: { p: ['k3', 'k4'], q: ['k5'] } },
      c: {},
    });
    const keys = [
      { person: 'p', key: 'k1' },
      { person: 'p', key: 'k2' },
      { person: 'p', key: 'k3' },
      { person: 'p', key: 'k4' },
      { person: 'p', key: 'k5' },
      { person: 'q', key: 'k5' },
      { person: 'q', key: 'k6' },
    ];
    expect(await nodes.keysEnded(keys)).toEqual(['dropped', 'revoked', 'revoked', 'left out', null, 'left out', null]);
    // One policy and one set of cut keys a workspace, and each person's keys once a workspace: not one a device.
    expect(asked).toEqual({ policy: 3, cut: 3, dropped: 6 });
    // As keyRevoked says too.
    expect(await nodes.keyRevoked('k3')).toBe(true);
    expect(await nodes.keyRevoked('k4')).toBe(false);
  });

  it('a workspace that cannot be asked is said in the log and passed over: the others are asked all the same', async () => {
    const { nodes, logged } = hub({ a: { broken: true, out: ['k1'] }, b: { out: ['k2'] }, c: { left: { p: ['k3'] } } });
    expect(await nodes.keysEnded([{ person: 'p', key: 'k1' }, { person: 'p', key: 'k2' }, { person: 'p', key: 'k3' }])).toEqual([null, 'dropped', 'left out']);
    expect(logged).toEqual([expect.stringMatching(/^\[a\] not asked .*its records could not be read/)]);
  });
});

describe('a page published, asked of a hub (0831 R3)', () => {
  const page = 'ab'.repeat(16);

  it('is answered from a workspace open, not waiting for one still opening', async () => {
    const { nodes, waited } = hub({ a: {}, b: { pages: [page] } }, { c: {} });
    expect(await nodes.publishedPage(page)).toEqual({ waiting: expect.stringContaining('on its way') });
    expect(waited()).toBe(0);
  });

  it('where none open has it, waits for those still opening, and answers from them (right after a start)', async () => {
    const { nodes, finish, waited } = hub({ a: {} }, { c: { pages: [page] } });
    const asking = nodes.publishedPage(page);
    await new Promise((resolve) => setTimeout(resolve, 20));
    finish();
    expect(await asking).toEqual({ waiting: expect.stringContaining('on its way') });
    expect(waited()).toBe(1);
  });

  it('none: not found; a sealed workspace’s: said to wait for a reader; an id not one: nothing asked', async () => {
    const { nodes } = hub({ a: {}, b: { pages: [page], sealed: true } });
    expect(await nodes.publishedPage('cd'.repeat(16))).toBeNull();
    expect(await nodes.publishedPage(page)).toEqual({ waiting: expect.stringContaining('signed in') });
    expect(await nodes.publishedPage('not-an-id')).toBeNull();
  });
});
