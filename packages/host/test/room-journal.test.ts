// A room's journal (0809): begun from the room's state, appended as updates come, read back as far as its last whole
// update (a stop may cut it short), and gone once the room's file holds it.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, truncateSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { APPEND_MS, recordsOf, RoomJournal, type JournalHead } from '../src/room-journal.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function journal() {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-journal-'));
  dirs.push(dir);
  return new RoomJournal(() => dir);
}

const head: JournalHead = { key: 'main:notes.md', path: 'notes.md', branch: 'main', typeId: 'markdown', typeVersion: 1, text: '# Notes\n', lastHash: 'a'.repeat(40), baseCommit: null };
const bytes = (...n: number[]) => new Uint8Array(n);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('a room\'s journal (0809)', () => {
  it('is begun by an edit, never by the host\'s own seeding, and holds every update after, the host\'s too', async () => {
    const j = journal();
    j.took(head, bytes(9), () => bytes(1, 2), false);
    expect(await j.read(head.key)).toBeNull();
    j.took(head, bytes(3), () => bytes(1, 2, 3), true);
    j.took(head, bytes(4), () => bytes(0), false);
    j.took(head, bytes(5, 5), () => bytes(0), true);
    expect(await j.read(head.key)).toEqual({ head, updates: [bytes(1, 2, 3), bytes(4), bytes(5, 5)] });
  });

  it('has each update on the disk within its wait, without being asked', async () => {
    const j = journal();
    j.took(head, bytes(3), () => bytes(1), true);
    j.took(head, bytes(7, 7, 7), () => bytes(0), false);
    await wait(APPEND_MS * 4);
    expect(recordsOf(readFileSync(j.file(head.key))).slice(1)).toEqual([bytes(1), bytes(7, 7, 7)]);
  });

  it('reads as far as its last whole update where a stop cut it short', async () => {
    const j = journal();
    j.took(head, bytes(3), () => bytes(1), true);
    j.took(head, bytes(8, 8, 8, 8), () => bytes(0), false);
    await j.close();
    const size = readFileSync(j.file(head.key)).length;
    truncateSync(j.file(head.key), size - 2);
    // Read as the next host reads it: from the disk alone.
    expect(await new RoomJournal(() => join(j.file(head.key), '..')).read(head.key)).toEqual({ head, updates: [bytes(1)] });
  });

  it('goes once the file holds it, and begins again from the room as it is where more came meanwhile', async () => {
    const j = journal();
    j.took(head, bytes(3), () => bytes(1), true);
    await j.settled(head.key);
    expect(existsSync(j.file(head.key))).toBe(false);
    j.took(head, bytes(4), () => bytes(1, 4), true);
    const written = { ...head, text: '# Notes, written\n' };
    await j.settled(head.key, { head: written, state: () => bytes(1, 4, 6) });
    j.took(written, bytes(7), () => bytes(0), true);
    expect(await j.read(head.key)).toEqual({ head: written, updates: [bytes(1, 4, 6), bytes(7)] });
  });
});
