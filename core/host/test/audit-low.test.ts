// The audit of the core's small findings (2 December 2026), each shown fixed: names components give that would reach
// other files, a device or library opened twice when asked for twice at once, and a room closed for good taking
// another room opened since at its file with it.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isOwnFileName, isShownType } from '@kuraa-writer/kernel';
import { standardTypes } from '@kuraa-writer/own-components/formats';
import { FileMaking } from '../src/file-making.js';
import { RoomTable, type RoomRecord } from '../src/room-records.js';
import type { Turn } from '../src/base/serial.js';
import { Bringing } from '../src/peers/bringing.js';
import { Connections, mayDialHint, type ConnectionsContext } from '../src/peers/connections.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const temp = () => {
  const d = mkdtempSync(join(tmpdir(), 'kuraa-low-'));
  dirs.push(d);
  return d;
};

describe("a document's own files, as a component names them", () => {
  it('takes names in the folder and refuses those that would leave it', () => {
    for (const ok of ['page-1.svg', 'pages/1.svg', 'a..b.png']) expect(isOwnFileName(ok)).toBe(true);
    for (const bad of ['', '../notes.md', 'a/../../b', './x', 'a//b', '/abs', 'a\\b', 'x\0y', '..']) expect(isOwnFileName(bad)).toBe(false);
  });

  it('writes none of them where one would reach another file of the workspace', async () => {
    const dir = temp();
    writeFileSync(join(dir, 'other.md'), 'mine');
    // A drawing is an image, kept only cleaned (0976): the image format is there to clean it.
    const making = new FileMaking({
      resolvePath: (p: string) => join(dir, p),
      filesOfDocument: async () => [],
      shown: standardTypes.filter(isShownType),
      log: () => undefined,
    } as unknown as ConstructorParameters<typeof FileMaking>[0]);
    const drawing = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>');
    await expect(making.replaceOwnFiles({} as Turn, 'notebook.md', [
      { name: 'page-1.svg', data: drawing },
      { name: '../other.md', data: new TextEncoder().encode('taken') },
    ])).rejects.toThrow(/not a name/);
    expect(readFileSync(join(dir, 'other.md'), 'utf8')).toBe('mine');
    expect(existsSync(join(dir, 'notebook.md.files'))).toBe(false);
    expect(await making.replaceOwnFiles({} as Turn, 'notebook.md', [{ name: 'page-1.svg', data: drawing }])).toEqual(['notebook.md.files/page-1.svg']);
  });
});

describe('a room closed for good', () => {
  it('leaves a room opened since at its file', () => {
    const rooms = new RoomTable();
    const old = { key: 'main:a.md', room: 'ws/a.md/1' } as RoomRecord;
    const now = { key: 'main:a.md', room: 'ws/a.md/2' } as RoomRecord;
    rooms.add(old);
    rooms.add(now);
    rooms.forget(old);
    expect(rooms.get('main:a.md')).toBe(now);
    expect(rooms.named('ws/a.md/2')).toBe(now);
    expect(rooms.named('ws/a.md/1')).toBeUndefined();
  });
});

describe('a server’s word that it holds a member’s work', () => {
  // Peers' own reading of it (bringing.ts), with the device's links and git made up: the server (s) says Bo (b) is connected to it.
  const holds = (said: string | undefined, fetched: string | null, ancestors: [string, string][] = []) => {
    const server = { key: 's', remote: 'srv', accepted: true, closed: false, present: new Set(['b']), heads: said ? { main: said } : {} };
    const bo = { key: 'b', remote: 'bee', heads: { main: 'B1' } };
    const node = { links: new Map<string, object>([['s', server], ['b', bo]]), can: (k: string, what: string) => k === 's' && what === 'relay' };
    const host = {
      branchName: async () => 'main',
      git: {
        commitAt: async (ref: string) => (ref === 'refs/remotes/srv/main' ? fetched : null),
        isAncestor: async (a: string, b: string) => ancestors.some(([x, y]) => x === a && y === b),
      },
    };
    const bringing = new Bringing(host as unknown as ConstructorParameters<typeof Bringing>[0], node as unknown as ConstructorParameters<typeof Bringing>[1], { closed: () => false, data: () => null, behind: new Map() }) as unknown as Record<string, unknown>;
    return (bringing.serverHoldsTheirs as (l: unknown) => Promise<boolean>).call(bringing, bo);
  };

  it('counts only once the server’s branch, as fetched from it here, has the member’s commit', async () => {
    // Said, not fetched: a claim alone, which changes nothing (the member is fetched from).
    expect(await holds('B1', null)).toBe(false);
    expect(await holds('B1', 'S0')).toBe(false);
    // Fetched, and holding it.
    expect(await holds('B1', 'B1')).toBe(true);
    expect(await holds(undefined, 'S2', [['B1', 'S2']])).toBe(true);
  });
});

// 1000 A16: a device's data was synced by the link that began the sync, round after round: one that reconnected
// meanwhile had its new word looked at against the old link's, and what it said was not fetched.
describe('a device’s data synced again (bringing.ts, 1000 A16)', () => {
  it('looks at what the device says on its newest link, not the one the sync began with', async () => {
    const have = new Set<string>();
    const looked: string[] = [];
    let says = 'd1';
    let fetching!: () => void;
    let fetched = 0;
    const data = { lacks: async (word: string) => (looked.push(word), !have.has(word)), adopt: async () => undefined };
    // What the device has as the fetch begins is fetched; it waits until let go.
    const node = { ws: { id: 'W' }, fetchData: async () => (have.add(says), fetched++, await new Promise<void>((r) => (fetching = r)), true) };
    const link = (word: string) => ({ key: 'b', remote: 'bee', closed: false, accepted: true, data: word, hello: { workspace: 'W' } });
    const bringing = new Bringing({ log: () => undefined } as unknown as ConstructorParameters<typeof Bringing>[0], node as unknown as ConstructorParameters<typeof Bringing>[1], { closed: () => false, data: () => data as never, behind: new Map() });
    const first = link('d1');
    const running = bringing.syncData(first as never);
    await vi.waitFor(() => expect(fetched).toBe(1));
    // The device reconnects, saying its data moved on, while the first fetch is still going.
    first.closed = true;
    says = 'd2';
    void bringing.syncData(link('d2') as never);
    fetching();
    await vi.waitFor(() => expect(fetched).toBe(2));
    fetching();
    await running;
    expect(looked).toEqual(['d1', 'd2']);
    expect(have).toEqual(new Set(['d1', 'd2']));
  });
});

describe('members’ address hints', () => {
  const lan = { en0: [{ address: '192.168.1.20', netmask: '255.255.255.0', family: 'IPv4', mac: '', internal: false, cidr: '192.168.1.20/24' }], lo0: [{ address: '127.0.0.1', netmask: '255.0.0.0', family: 'IPv4', mac: '', internal: true, cidr: '127.0.0.1/8' }, { address: '::1', netmask: 'ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff', family: 'IPv6', mac: '', internal: true, cidr: '::1/128', scopeid: 0 }] } as unknown as NonNullable<Parameters<typeof mayDialHint>[1]>['interfaces'];

  it('are dialled at public addresses, and at private ones only on that network', () => {
    for (const ok of ['8.8.8.8', '2606:4700::1111', '192.168.1.7', '::ffff:192.168.1.9']) expect(mayDialHint(ok, { interfaces: lan }), ok).toBe(true);
    for (const no of ['10.0.0.5', '192.168.2.7', '172.16.4.4', '100.64.0.1', '169.254.1.1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1', '0.0.0.0', '224.0.0.1', '255.255.255.255', 'ff02::1', '::', 'not an address']) expect(mayDialHint(no, { interfaces: lan }), no).toBe(false);
  });

  // 0977: every computer has an interface on 127/8, so a member's word could have every device dial what listens on
  // its own loopback (or at its own network address).
  it('are not dialled at this computer’s own addresses, unless the node may (tests, a server on the same computer)', async () => {
    const own = ['127.0.0.1', '127.8.9.10', '::1', '::ffff:127.0.0.1', '192.168.1.20', '::ffff:192.168.1.20'];
    for (const a of own) expect(mayDialHint(a, { interfaces: lan }), a).toBe(false);
    for (const a of own) expect(mayDialHint(a, { interfaces: lan, thisComputer: true }), a).toBe(true);
    // Allowed so, still never an address no one is at, nor another network's.
    for (const a of ['0.0.0.0', '::', '10.0.0.5']) expect(mayDialHint(a, { interfaces: lan, thisComputer: true }), a).toBe(false);

    // Dialled by a node as it is told: refused by default; by the option; or the one address this computer named itself.
    const dial = async (mayDialThisComputer: (key: string, address: string) => boolean, hints: [string, string][]) => {
      const said: string[] = [];
      const dialled: string[] = [];
      const c = new Connections({ closing: () => false, log: (m: string) => said.push(m), mayDialThisComputer } as unknown as ConnectionsContext);
      (c as unknown as { dialTcpTo: (k: string, a: string, kind: string, settled: () => void) => boolean }).dialTcpTo = (_k, a, _kind, settled) => {
        dialled.push(a);
        settled();
        return true;
      };
      for (const [k, a] of hints) c.dialHint(k, a);
      // A name is looked up first.
      await new Promise((r) => setTimeout(r, 300));
      return { dialled, said };
    };
    const hints: [string, string][] = [['k1', '127.0.0.1:4000'], ['k2', '[::1]:4001'], ['k3', 'localhost:4002']];
    const refused = await dial(() => false, hints);
    expect(refused.dialled).toEqual([]);
    expect(refused.said.join('\n')).toMatch(/not dialling 127\.0\.0\.1:4000, said to reach k1…: this computer's own address/);
    // `localhost` looked up first: 127.0.0.1 or ::1, as this computer has it.
    const allowed = (await dial(() => true, hints)).dialled;
    expect(allowed).toHaveLength(3);
    expect(allowed).toEqual(expect.arrayContaining(['127.0.0.1:4000', '[::1]:4001']));
    expect(allowed.find((a) => a.endsWith(':4002'))).toMatch(/^(127\.0\.0\.1|\[::1\]):4002$/);
    expect((await dial((k, a) => k === 'k1' && a === '127.0.0.1:4000', hints)).dialled).toEqual(['127.0.0.1:4000']);
  });

  it('are dialled a few at a time, and so many a minute', async () => {
    const said: string[] = [];
    const c = new Connections({ closing: () => false, log: (m: string) => said.push(m), mayDialThisComputer: () => false } as unknown as ConnectionsContext);
    const dialled: string[] = [];
    let settle = false;
    (c as unknown as { dialTcpTo: (k: string, a: string, kind: string, settled: () => void) => boolean }).dialTcpTo = (_k, a, _kind, settled) => {
      dialled.push(a);
      if (settle) settled();
      return true;
    };
    for (let i = 0; i < 10; i++) c.dialHint(`k${i}`, `8.8.8.${i}:4000`);
    await new Promise((r) => setTimeout(r, 20));
    expect(dialled).toHaveLength(3);

    const d = new Connections({ closing: () => false, log: (m: string) => said.push(m), mayDialThisComputer: () => false } as unknown as ConnectionsContext);
    dialled.length = 0;
    settle = true;
    (d as unknown as { dialTcpTo: unknown }).dialTcpTo = (c as unknown as { dialTcpTo: unknown }).dialTcpTo;
    for (let i = 0; i < 30; i++) d.dialHint(`k${i}`, `8.8.4.${i}:4000`);
    d.dialHint('lan', '10.9.9.9:4000');
    await new Promise((r) => setTimeout(r, 50));
    expect(dialled).toHaveLength(20);
    expect(dialled).not.toContain('10.9.9.9:4000');
  });
});
