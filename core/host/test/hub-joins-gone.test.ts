// A join into a workspace held here that goes on in that copy (0688) or lets it in where it is (0883): its host found
// again after the list's turn that found it, and one closed meanwhile (Settings saved, the workspace removed, its folder
// following a rename) said as such, never a TypeError (1000 B10).
import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { HubJoins, type HubJoinsPort } from '../src/hub-joins.js';
import { encodeLink, linkMessage } from '../src/peers/invite.js';
import { LINK_ENDED_HERE } from '../src/peers/policyMaking.js';
import type { SerialQueue } from '../src/base/serial.js';

const issuer = crypto.keyPair();
const workspace = 'ab'.repeat(16);

function link(server = false): string {
  const id = '0123456789abcdef';
  const topic = 'ef'.repeat(32);
  const expires = Date.now() + 3600_000;
  const key = issuer.publicKey.toString('hex');
  const signature = crypto.sign(linkMessage(workspace, id, expires, false, key, topic), issuer.secretKey).toString('hex');
  const grant = server ? { grant: { group: 'workspace', role: 'server' as const, genesis: '12'.repeat(32), granter: key, signature } } : {};
  return encodeLink({ workspace: { id: workspace, forkedFrom: null }, topic, issuer: { key, name: 'desk' }, id, expires, once: false, signature, ...grant });
}

/** A hub holding the workspace, whose host a turn queued behind the join's closes as that turn ends. */
function port(goesOn: boolean): { p: HubJoinsPort; hosts: Map<string, unknown> } {
  const here = { id: 'notes', name: 'Notes', dir: '/nowhere/notes', added: '' };
  const peers = { node: { myKey: 'me', identity: { removed: async () => [] } }, mayGoOnIn: async () => (goesOn ? null : 'not founded again'), linkGenesis: async () => 'other', claimOf: async () => null };
  const hosts = new Map<string, unknown>([[here.id, { host: { peers, goOnIn: async () => undefined, joinInPlace: async () => undefined } }]]);
  const serial = (async (step: () => Promise<unknown>) => {
    const value = await step();
    hosts.delete(here.id);
    return value;
  }) as unknown as SerialQueue;
  const p = {
    o: {},
    profile: { isServer: false, mayCreate: true },
    table: { hostOf: (id: string) => hosts.get(id), get: () => here },
    nodes: { heldWorkspace: async () => here },
    serial,
    mayAdd: () => undefined,
    opened: async () => undefined,
    list: () => [],
    log: () => undefined,
  } as unknown as HubJoinsPort;
  return { p, hosts };
}

describe('a join by a link to a workspace of yours you had deleted (0545, 1000 B10)', () => {
  it.each([[true, 'going on in the copy here'], [false, 'let in where it is']])('says it is deleted no longer once in (%s: %s)', async (goesOn) => {
    const { p, hosts } = port(goesOn);
    const host = hosts.get('notes');
    const again: string[] = [];
    const joins = new HubJoins({ ...p, serial: ((step: () => Promise<unknown>) => step()) as unknown as SerialQueue, yours: () => ({ openedAgain: async (id: string) => void again.push(id) }) } as unknown as HubJoinsPort);
    hosts.set('notes', host);
    await joins.join(link(), undefined, goesOn);
    expect(again).toEqual([workspace]);
  });
});

describe('a link from before the workspace\u2019s record was begun again (1065)', () => {
  it('is said to have ended, the copy here neither asked to leave nor let in again', async () => {
    const { p, hosts } = port(false);
    const host = hosts.get('notes') as { host: { peers: { mayGoOnIn: () => Promise<string> } } };
    host.host.peers.mayGoOnIn = async () => LINK_ENDED_HERE;
    await expect(new HubJoins(p).join(link())).rejects.toMatchObject({ status: 409, message: expect.stringContaining('This invite link has ended') });
  });
});

describe('a join into a copy here whose host closed meanwhile (1000 B10)', () => {
  it('says the workspace was closed meanwhile, going on in that copy', async () => {
    const joins = new HubJoins(port(true).p);
    await expect(joins.join(link(), undefined, true)).rejects.toMatchObject({ status: 409, message: expect.stringMatching(/Notes was closed meanwhile/) });
    expect(joins.joiningWorkspaces.size).toBe(0);
  });

  it('says the workspace was closed meanwhile, letting it in where it is', async () => {
    const joins = new HubJoins(port(false).p);
    await expect(joins.join(link())).rejects.toMatchObject({ status: 409, message: expect.stringMatching(/Notes was closed meanwhile/) });
    expect(joins.joiningWorkspaces.size).toBe(0);
  });
});

describe('a server asked again to join a workspace it holds and could not open (1065)', () => {
  it('its copy stays on the list, and its folder where it is, where the join fails', async () => {
    const root = mkdtempSync(join(tmpdir(), 'kuraa-server-'));
    const dir = join(root, 'notes');
    mkdirSync(dir);
    writeFileSync(join(dir, 'only-here.md'), 'Pushed by someone whose computer is gone.');
    const here = { id: 'notes', name: 'Notes', dir, added: '' };
    const dropped: string[] = [];
    const removed: string[] = [];
    const p = {
      profile: { isServer: true, mayCreate: false },
      o: { deviceKeyFor: async () => { throw new Error('No room on the disk'); } },
      table: { hostOf: () => undefined, get: () => here, entries: () => [here], closeHost: async () => undefined, drop: async (id: string) => void dropped.push(id) },
      nodes: { heldWorkspace: async () => here },
      serial: ((step: () => Promise<unknown>) => step()) as unknown as SerialQueue,
      peerOptions: () => ({}), root: () => root, freeId: () => 'shared-workspace', remove: async (id: string) => void removed.push(id),
      mayAdd: () => undefined, opened: async () => undefined, list: () => [], log: () => undefined,
    } as unknown as HubJoinsPort;
    try {
      await expect(new HubJoins(p).join(link(true))).rejects.toThrow('No room on the disk');
      expect(readFileSync(join(dir, 'only-here.md'), 'utf8')).toContain('Pushed by someone');
      expect([dropped, removed]).toEqual([[], []]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
