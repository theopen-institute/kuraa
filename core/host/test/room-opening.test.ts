// Rooms opened (room-opening.ts), apart from a host: one room for a file, however its opening is asked for.
import { afterEach, describe, expect, it } from 'vitest';
import { lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DocumentType, ParsedDocument } from '@kuraa-writer/kernel';
import { RoomOpening } from '../src/room-opening.js';
import { RoomTable } from '../src/room-records.js';
import { namesFoldedBy } from '../src/base/files.js';
import type { Turn } from '../src/base/serial.js';

const plain = { id: 'plain', version: 1, parse: (text: string) => ({ text, doc: null, blocks: [] }) as unknown as ParsedDocument } as unknown as DocumentType;

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** Opening rooms in `dir`, its rooms in `rooms`, apart from a host. */
function opening(dir: string, rooms: RoomTable): RoomOpening {
  const host = {
    relPath: (p: string) => p,
    dir,
    readGitState: async () => ({ branch: 'main', operation: null }),
    branchName: async () => 'main',
    resolvePath: (p: string) => join(dir, p),
    readPathText: async (p: string) => readFileSync(join(dir, p), 'utf8'),
    serial: <T>(fn: (turn: Turn) => Promise<T>) => fn({} as Turn),
    typeFor: () => plain,
    git: { head: async () => 'c'.repeat(40), objectAt: async () => null },
    features: {},
    spaces: null,
    workspace: 'ws',
  };
  const port = { relay: () => ({ clients: () => 0 }), rooms: () => rooms, scheduleDrop: () => undefined, roomCache: () => ({ readUnsaved: async () => null }), onBranch: () => 'main', applyOutside: async () => undefined };
  return new RoomOpening(host as never, port as never);
}

// A Mac's disk finds a name by either form of its accents, and in either case: git (and the file list) may spell a file
// one way, the disk another (1000 R4). Elsewhere the two spellings are two files.
describe.skipIf(process.platform !== 'darwin')('a room looked up by a spelling the disk takes for its file (1000 R4)', () => {
  const NFC = 'caf\u00e9.md';
  const NFD = 'cafe\u0301.md';

  it('is found by the other form of its accents: opened by the disk’s, looked up by git’s', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-spelled-'));
    dirs.push(dir);
    // Made outside the app, decomposed (as a program on a Mac may write it); git has it composed.
    writeFileSync(join(dir, NFD), 'Hello\n');
    expect(readdirSync(dir)).toEqual([NFD]);
    const rooms = new RoomTable(namesFoldedBy(dir));
    const opener = opening(dir, rooms);
    const rec = await opener.room(NFC);
    expect(rec.path).toBe(NFD);
    // Every look by path finds it: a rename or delete asked by the list's spelling, the outside commit's `held`,
    // the watcher's, the open texts.
    expect(rooms.at('main', NFC)).toBe(rec);
    expect(rooms.hasPath(NFC)).toBe(true);
    expect(rooms.ofPath(NFC)).toEqual([rec]);
    expect(await opener.roomHere(NFC)).toBe(rec);
    // Opened again by either spelling, in the queue or apart from it: the one room.
    expect(await opener.ensureRecord({} as Turn, NFC)).toBe(rec);
    expect(await opener.room(NFD)).toBe(rec);
    expect([...rooms.values()]).toEqual([rec]);
  });

  it('is found by its folder’s other spelling, and in another case, where the disk ignores case', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-spelled-'));
    dirs.push(dir);
    mkdirSync(join(dir, 'Drafts'));
    writeFileSync(join(dir, 'Drafts', 'Notes.md'), 'Hello\n');
    // The disk of this Mac ignores case (the usual; a disk made to mind it keeps the two apart).
    const ignoresCase = lstatSync(join(dir, 'DRAFTS', 'NOTES.MD'), { throwIfNoEntry: false }) !== undefined;
    const rooms = new RoomTable(namesFoldedBy(dir));
    const opener = opening(dir, rooms);
    const rec = await opener.room('Drafts/Notes.md');
    expect(rooms.under('Drafts')).toEqual([rec]);
    expect(rooms.under('drafts')).toEqual(ignoresCase ? [rec] : []);
    expect(rooms.hasPath('drafts/notes.md')).toBe(ignoresCase);
    if (ignoresCase) expect(await opener.room('drafts/NOTES.md')).toBe(rec);
  });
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
