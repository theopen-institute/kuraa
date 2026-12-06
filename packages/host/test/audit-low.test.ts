// The audit of the core's small findings (2 December 2026), each shown fixed: names components give that would reach
// other files, a device or library opened twice when asked for twice at once, and a room closed for good taking
// another room opened since at its file with it.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isOwnFileName } from '@kuraa-writer/kernel';
import type { Device, ReferenceSource } from '@kuraa-writer/run-kit';
import { FileMaking } from '../src/file-making.js';
import { PersonDevices } from '../src/devices.js';
import { PersonReferences } from '../src/references.js';
import { RoomTable, type RoomRecord } from '../src/room-records.js';
import { Peers } from '../src/peers/peers.js';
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
    const making = new FileMaking({
      resolvePath: (p: string) => join(dir, p),
      filesOfDocument: async () => [],
    } as unknown as ConstructorParameters<typeof FileMaking>[0]);
    await expect(making.replaceOwnFiles('notebook.md', [
      { name: 'page-1.svg', data: new TextEncoder().encode('<svg/>') },
      { name: '../other.md', data: new TextEncoder().encode('taken') },
    ])).rejects.toThrow(/not a name/);
    expect(readFileSync(join(dir, 'other.md'), 'utf8')).toBe('mine');
    expect(existsSync(join(dir, 'notebook.md.files'))).toBe(false);
    expect(await making.replaceOwnFiles('notebook.md', [{ name: 'page-1.svg', data: new TextEncoder().encode('<svg/>') }])).toEqual(['notebook.md.files/page-1.svg']);
  });
});

describe('a connection asked for twice at once', () => {
  it('opens a device once', async () => {
    const dir = temp();
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'tablet.json'), JSON.stringify({ credential: 'c', account: { name: 'Ada' } }));
    const open = vi.fn(() => ({ close: () => undefined }));
    const device = { id: 'tablet', label: 'Tablet', open } as unknown as Device;
    const devices = new PersonDevices(dir);
    const [a, b] = await Promise.all([devices.connection(device), devices.connection(device)]);
    expect(open).toHaveBeenCalledTimes(1);
    expect(a).toBe(b);
  });

  it('opens a library once', async () => {
    const dir = temp();
    writeFileSync(join(dir, 'zotero.json'), JSON.stringify({ credential: 'c', account: { name: 'Ada', libraries: [{ id: 'u1', name: 'Mine', read: true }] } }));
    const open = vi.fn(() => ({ close: () => undefined }));
    const source = { id: 'zotero', label: 'Zotero', open } as unknown as ReferenceSource;
    const refs = new PersonReferences(dir);
    const [a, b] = await Promise.all([refs.library(source, 'u1'), refs.library(source, 'u1')]);
    expect(open).toHaveBeenCalledTimes(1);
    expect(a).toBe(b);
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
  // Peers' own reading of it, with the device's links and git made up: the server (s) says Bo (b) is connected to it.
  const holds = (said: string | undefined, fetched: string | null, ancestors: [string, string][] = []) => {
    const server = { key: 's', remote: 'srv', accepted: true, closed: false, present: new Set(['b']), heads: said ? { main: said } : {} };
    const bo = { key: 'b', remote: 'bee', heads: { main: 'B1' } };
    const peers = Object.create(Peers.prototype) as Record<string, unknown>;
    peers.node = { links: new Map<string, object>([['s', server], ['b', bo]]), can: (k: string, what: string) => k === 's' && what === 'relay' };
    peers.host = {
      branchName: async () => 'main',
      git: {
        commitAt: async (ref: string) => (ref === 'refs/remotes/srv/main' ? fetched : null),
        isAncestor: async (a: string, b: string) => ancestors.some(([x, y]) => x === a && y === b),
      },
    };
    return (peers.serverHoldsTheirs as (l: unknown) => Promise<boolean>).call(peers, bo);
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

describe('members’ address hints', () => {
  const lan = { en0: [{ address: '192.168.1.20', netmask: '255.255.255.0', family: 'IPv4', mac: '', internal: false, cidr: '192.168.1.20/24' }], lo0: [{ address: '127.0.0.1', netmask: '255.0.0.0', family: 'IPv4', mac: '', internal: true, cidr: '127.0.0.1/8' }, { address: '::1', netmask: 'ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff', family: 'IPv6', mac: '', internal: true, cidr: '::1/128', scopeid: 0 }] } as unknown as Parameters<typeof mayDialHint>[1];

  it('are dialled at public addresses, and at private ones only on that network', () => {
    for (const ok of ['8.8.8.8', '2606:4700::1111', '192.168.1.7', '127.0.0.1', '::1', '::ffff:192.168.1.9']) expect(mayDialHint(ok, lan), ok).toBe(true);
    for (const no of ['10.0.0.5', '192.168.2.7', '172.16.4.4', '100.64.0.1', '169.254.1.1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1', '0.0.0.0', '224.0.0.1', '255.255.255.255', 'ff02::1', '::', 'not an address']) expect(mayDialHint(no, lan), no).toBe(false);
  });

  it('are dialled a few at a time, and so many a minute', async () => {
    const said: string[] = [];
    const c = new Connections({ closing: () => false, log: (m: string) => said.push(m) } as unknown as ConnectionsContext);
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

    const d = new Connections({ closing: () => false, log: (m: string) => said.push(m) } as unknown as ConnectionsContext);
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
