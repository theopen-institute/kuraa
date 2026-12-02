// The audit of the core's small findings (2 December 2026), each shown fixed: names components give that would reach
// other files, a device or library opened twice when asked for twice at once, and a room closed for good taking
// another room opened since at its file with it.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isOwnFileName } from '@kuraa/kernel';
import type { Device, ReferenceSource } from '@kuraa/run-kit';
import { FileMaking } from '../src/file-making.js';
import { PersonDevices } from '../src/devices.js';
import { PersonReferences } from '../src/references.js';
import { RoomTable, type RoomRecord } from '../src/room-records.js';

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
