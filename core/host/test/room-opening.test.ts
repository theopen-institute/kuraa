// Rooms opened (room-opening.ts), apart from a host: one room for a file, however its opening is asked for.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DocumentType, ParsedDocument } from '@kuraa-writer/kernel';
import { RoomOpening } from '../src/room-opening.js';
import { RoomTable } from '../src/room-records.js';
import type { Turn } from '../src/base/serial.js';

const plain = { id: 'plain', version: 1, parse: (text: string) => ({ text, doc: null, blocks: [] }) as unknown as ParsedDocument } as unknown as DocumentType;

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('a room opened in the queue while a page opens it apart', () => {
  it('is the one the page opened, never a second over it (1000 A16)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-opening-'));
    dirs.push(dir);
    writeFileSync(join(dir, 'a.md'), 'Hello\n');
    const rooms = new RoomTable();
    // The first look at git's head (the queue's opening) waits until let go; the page's does not.
    let letGo!: () => void;
    const held = new Promise<void>((r) => (letGo = r));
    let heads = 0;
    const host = {
      relPath: (p: string) => p,
      dir,
      readGitState: async () => ({ branch: 'main', operation: null }),
      branchName: async () => 'main',
      resolvePath: (p: string) => join(dir, p),
      readPathText: async (p: string) => readFileSync(join(dir, p), 'utf8'),
      serial: <T>(fn: (turn: Turn) => Promise<T>) => fn({} as Turn),
      typeFor: () => plain,
      git: {
        head: async () => {
          if (heads++ === 0) await held;
          return 'c'.repeat(40);
        },
        objectAt: async () => null,
      },
      features: {},
      spaces: null,
      workspace: 'ws',
    };
    const port = { relay: () => ({ clients: () => 0 }), rooms: () => rooms, scheduleDrop: () => undefined, roomCache: () => ({ readUnsaved: async () => null }), onBranch: () => 'main', applyOutside: async () => undefined };
    const opening = new RoomOpening(host as never, port as never);
    // In the queue (a branch switched outside the app, followed), then a page's, apart from it.
    const queued = opening.ensureRecord({} as Turn, 'a.md');
    await new Promise((r) => setTimeout(r, 10));
    const page = await opening.room('a.md');
    letGo();
    expect(await queued).toBe(page);
    expect(rooms.get('main:a.md')).toBe(page);
    expect(rooms.named(page.room)).toBe(page);
    expect([...rooms.values()]).toEqual([page]);
  });
});
