// A room's commit (saving.ts), apart from a host: who it credits; and a file that cannot be looked at, which is not a
// file gone (0832, 1000 R3).
import { afterEach, describe, expect, it } from 'vitest';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DocumentType, ParsedDocument } from '@kuraa-writer/kernel';
import type { PresenceUser } from '@kuraa-writer/session/server';
import { blobId } from '../src/git.js';
import { newRecord } from '../src/room-records.js';
import { Saving } from '../src/saving.js';
import { awaitingHistory, HISTORY_AWAITED } from '../src/base/historyAwaited.js';

const plain = { id: 'plain', version: 1, parse: (text: string) => ({ text, doc: null, blocks: [] }) as unknown as ParsedDocument } as unknown as DocumentType;
const ADA: PresenceUser = { name: 'Ada', email: 'ada@example.org', color: '#335' };
const BO: PresenceUser = { name: 'Bo', email: 'bo@example.org', color: '#533' };

describe('a room’s commit', () => {
  it('credits those who edited before it was taken, and keeps one whose first edit came while it was made for the next (1000 A16)', async () => {
    const rec = newRecord({ key: 'main:a.md', path: 'a.md', branch: 'main', type: plain, baseCommit: null, previous: plain.parse('Hello\n'), lastHash: blobId('Hello\n'), state: null, dirty: true }, 'ws', null);
    rec.contributors.set(ADA.email, ADA);
    const credited: string[][] = [];
    const host = {
      textAt: async () => 'Hi\n',
      refFor: () => 'HEAD',
      // A file that is there.
      resolvePath: () => import.meta.filename,
      features: { describe: () => [] },
      commitPaths: async (_turn: unknown, _paths: string[], _message: string, people: PresenceUser[]) => {
        credited.push(people.map((u) => u.name));
        // Bo's first edit, while the commit is made.
        rec.contributors.set(BO.email, BO);
        return 'c'.repeat(40);
      },
    };
    const port = { widened: () => null, roomCache: () => ({ unmarkWritten: async () => undefined }), broadcast: () => undefined };
    const saving = new Saving(host as never, port as never);
    expect(await saving.commitNow({} as never, rec, undefined, { branch: 'main', operation: null })).toBe('c'.repeat(40));
    expect(credited).toEqual([['Ada']]);
    expect([...rec.contributors.values()]).toEqual([BO]);
  });
});

describe('whether a room holds what its files do not (1000 A3)', () => {
  it('is told by its text and by what features keep beside it, not by its being marked edited', async () => {
    const type = { ...plain, serialize: (doc: unknown) => String(doc) } as unknown as DocumentType;
    const rec = newRecord({ key: 'main:a.md', path: 'a.md', branch: 'main', type, baseCommit: null, previous: plain.parse('Hello\n'), lastHash: blobId('Hello\n'), state: null, dirty: true }, 'ws', null);
    let text = 'Hello\n';
    const beside = new Map<string, { text: string | null }>();
    // What git had of a comment before a commit took it away with its document (1120); null: never committed.
    let tookAway: string | null = null;
    const git = { has: async () => false, log: async () => (tookAway === null ? [] : [{ oid: 'c2' }]), commit: async () => ({ parents: ['c1'] }) };
    const host = { git, textAt: async () => tookAway, features: { ownFilesOf: async () => [], companionTexts: () => beside }, resolvePath: (p: string) => p };
    const port = { current: () => text, featureView: () => ({}), parsedOf: () => rec.previous };
    const saving = new Saving(host as never, port as never);
    // Edits that came to nothing.
    expect(await saving.holdsUnwritten(rec)).toBe(false);
    // A comment not yet written, the text as it was.
    beside.set('a.md.comments/@ada.json', { text: '{}' });
    expect(await saving.holdsUnwritten(rec)).toBe(true);
    // Taken away by a commit as it is here: not to be written again. Changed since: it is.
    tookAway = '{}';
    expect(await saving.holdsUnwritten(rec)).toBe(false);
    tookAway = '{"older":true}';
    expect(await saving.holdsUnwritten(rec)).toBe(true);
    beside.clear();
    text = 'Hello there\n';
    expect(await saving.holdsUnwritten(rec)).toBe(true);
  });
});

// Not as root, whom no permission stops, nor on Windows, whose permissions chmod does not set.
const permissions = process.platform !== 'win32' && process.getuid?.() !== 0;

describe.skipIf(!permissions)('a file that cannot be looked at, on the saving path (0832, 1000 R3)', () => {
  const dirs: string[] = [];
  const locked: string[] = [];
  afterEach(() => {
    for (const d of locked.splice(0)) chmodSync(d, 0o755);
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  });
  /** A folder holding `name`, which nobody may look into now (EACCES). */
  function lockedFolder(name: string): { dir: string; abs: string } {
    const base = mkdtempSync(join(tmpdir(), 'kuraa-eacces-'));
    dirs.push(base);
    const dir = join(base, 'chapters');
    mkdirSync(dir);
    writeFileSync(join(dir, name), 'Hello\n');
    chmodSync(dir, 0o000);
    locked.push(dir);
    return { dir, abs: join(dir, name) };
  }

  it('is an error the room is kept through, never its file taken for gone with its folder', async () => {
    const { abs } = lockedFolder('a.md');
    const rec = newRecord({ key: 'main:chapters/a.md', path: 'chapters/a.md', branch: 'main', type: plain, baseCommit: null, previous: plain.parse('Hello\n'), lastHash: blobId('Hello\n'), state: null, dirty: true }, 'ws', null);
    const gone: string[] = [];
    const said: string[] = [];
    const host = {
      folder: { here: async () => true },
      readGitState: async () => ({ branch: 'main', operation: null }),
      resolvePath: () => abs,
      log: () => undefined,
      commitRoom: async () => undefined,
    };
    const port = {
      widened: () => null,
      // Where a file not there would be looked for: found moved, the room would go with it.
      movedOutside: async () => true,
      folderGone: async () => void gone.push(rec.path),
      closed: () => false,
      broadcast: (_rec: unknown, m: { state?: string }) => void said.push(m.state ?? ''),
    };
    const saving = new Saving(host as never, port as never);
    await expect(saving.flushNow({} as never, rec)).rejects.toMatchObject({ code: 'EACCES' });
    expect(gone).toEqual([]);
    expect(said).toEqual(['failing']);
    expect(rec.dirty).toBe(true);
    if (rec.timers.retry) clearTimeout(rec.timers.retry);
  });

  it('is an error, never a copy taken for one that waits for its history no more', async () => {
    const base = mkdtempSync(join(tmpdir(), 'kuraa-eacces-'));
    dirs.push(base);
    mkdirSync(join(base, 'kuraa', 'history'), { recursive: true });
    writeFileSync(join(base, 'kuraa', 'history', HISTORY_AWAITED), '');
    expect(await awaitingHistory(base, 'main')).toBe(true);
    chmodSync(join(base, 'kuraa'), 0o000);
    locked.push(join(base, 'kuraa'));
    await expect(awaitingHistory(base, 'main')).rejects.toMatchObject({ code: 'EACCES' });
  });
});
