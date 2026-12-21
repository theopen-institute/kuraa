// A room's state changed by its own methods (0831 R1): each transition sets what it says, and nothing outside the room
// sets its fields (read-only to the type checker, and a TypeError where something tries anyway). And, over any order of
// transitions, what ties its fields together holds: its file's hash is its text's, the commits it holds are few and
// each once, and a room in no session is led here.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import type { DocumentType, ParsedDocument } from '@kuraa-writer/kernel';
import { blobId } from '../src/git.js';
import { holdsBase, leads, newRecord, RoomTable, type RoomRecord } from '../src/room-records.js';

/** A type of document as far as a room reads one here: its id and version, and its text parsed. */
const plain = { id: 'plain', version: 1, parse: (text: string) => ({ text, doc: null, blocks: [] }) as unknown as ParsedDocument } as unknown as DocumentType;

const BASE = 'b'.repeat(40);
const commit = (n: number) => n.toString(16).padStart(40, '0');

function room(o: { dirty?: boolean; text?: string; baseCommit?: string | null } = {}): RoomRecord {
  const text = o.text ?? 'Hello\n';
  return newRecord({ key: 'main:a.md', path: 'a.md', branch: 'main', type: plain, baseCommit: o.baseCommit === undefined ? BASE : o.baseCommit, previous: plain.parse(text), lastHash: blobId(text), state: null, dirty: o.dirty }, 'ws', null);
}

describe('a new room', () => {
  it('starts in no session, led here, holding its base, with nothing to write or commit', () => {
    const rec = room();
    expect(rec.session).toBeNull();
    expect(leads(rec)).toBe(true);
    expect(rec.bases).toEqual([BASE]);
    expect(rec.baseCommit).toBe(BASE);
    expect([rec.dirty, rec.uncommitted, rec.committedHash, rec.flushedSv, rec.lastCommit]).toEqual([false, false, null, null, null]);
    expect(rec.room).toContain(rec.generation);
  });

  it('takes what it keeps from before the host stopped', () => {
    const rec = newRecord({ key: 'main:a.md', path: 'a.md', branch: 'main', type: plain, baseCommit: null, previous: plain.parse(''), lastHash: blobId(''), state: new Uint8Array([1]), dirty: true, needsOutsideCheck: true, keptCompanions: { 'a.md.@p': 'x' }, draft: true }, 'ws', 'space');
    expect([rec.dirty, rec.needsOutsideCheck, rec.keptCompanions, rec.draft, rec.openedIn, rec.bases]).toEqual([true, true, { 'a.md.@p': 'x' }, true, 'space', []]);
  });
});

describe('its fields, from outside it', () => {
  it('are not to be set', () => {
    const rec = room();
    // @ts-expect-error read-only from outside the room
    expect(() => (rec.dirty = true)).toThrow(TypeError);
    // @ts-expect-error read-only from outside the room
    expect(() => (rec.lastHash = 'x')).toThrow(TypeError);
    // @ts-expect-error read-only from outside the room
    expect(() => (rec.session = 's')).toThrow(TypeError);
    expect(rec.dirty).toBe(false);
  });
});

describe('written and committed', () => {
  it('a flush: the file as last seen, to be committed', () => {
    const rec = room();
    rec.edited();
    rec.editsTaken();
    const at = rec.written('Hello there\n');
    expect([rec.previous.text, rec.lastHash, rec.uncommitted, rec.lastFlushAt]).toEqual(['Hello there\n', blobId('Hello there\n'), true, at]);
    rec.fileHolds(new Uint8Array([7]));
    expect(rec.flushedSv).toEqual(new Uint8Array([7]));
  });

  it('a commit on the branch checked out: built on, and what it wrote proved', () => {
    const rec = room();
    rec.written('Two\n');
    rec.fileHolds(new Uint8Array([3]));
    rec.allCommitted();
    rec.knownCommitted();
    const at = rec.commitMade(commit(1), true);
    expect([rec.uncommitted, rec.committedHash, rec.lastCommit, rec.lastCommitAt, rec.baseCommit, rec.bases.at(-1)]).toEqual([false, blobId('Two\n'), commit(1), at, commit(1), commit(1)]);
    expect(rec.committedSv).toEqual(new Uint8Array([3]));
    // Onto another branch: nothing of the text written here proved by it.
    rec.commitMade(commit(2), false);
    expect(rec.committedSv).toBeNull();
  });

  it('known committed only as the file was then: a change seen after is not', () => {
    const rec = room();
    rec.knownCommitted();
    rec.fileSeen('Changed\n');
    expect(rec.committedHash).not.toBe(rec.lastHash);
    rec.notKnownCommitted();
    expect(rec.committedHash).toBeNull();
  });

  it('its file put back as committed: its edits held to write again, nothing to commit', () => {
    const rec = room();
    rec.written('Ours\n');
    rec.fileRestored('Theirs\n');
    expect([rec.previous.text, rec.lastHash, rec.dirty, rec.uncommitted]).toEqual(['Theirs\n', blobId('Theirs\n'), true, false]);
    rec.nothingToKeep();
    expect([rec.dirty, rec.uncommitted]).toEqual([false, false]);
  });
});

describe('the commits it holds', () => {
  it('one said by another device held only once its edits are here; one made here at once', () => {
    const rec = room();
    rec.noteBase(commit(1), new Uint8Array([1, 1]));
    expect(rec.baseCommit).toBe(BASE);
    expect(rec.bases.at(-1)).toBe(commit(1));
    expect(holdsBase(rec, commit(1), null)).toBe(false);
    rec.noteBase(commit(1));
    expect(rec.baseCommit).toBe(commit(1));
    expect(holdsBase(rec, commit(1), null)).toBe(true);
    rec.basedOn(commit(9));
    expect([rec.baseCommit, rec.bases.includes(commit(9))]).toEqual([commit(9), false]);
  });
});

describe('its session', () => {
  it('started, joined, waited for, taken over, handed on, left, moved', () => {
    const rec = room();
    rec.startSession();
    expect([rec.session !== null, rec.leading]).toEqual([true, true]);
    rec.fileHolds(new Uint8Array([1]));
    rec.joinSession('s2', commit(1));
    expect([rec.session, rec.leading, rec.flushedSv, rec.baseCommit]).toEqual(['s2', false, null, commit(1)]);
    rec.waitToLead();
    const since = rec.waitingSince;
    rec.waitToLead();
    expect(rec.waitingSince).toBe(since);
    rec.takeLead();
    expect([rec.leading, rec.waitingSince]).toEqual([true, null]);
    rec.editingStarted();
    rec.handOver();
    expect([rec.leading, rec.editingSince]).toEqual([false, null]);
    rec.forked('s3');
    expect(rec.session).toBe('s3');
    rec.edited();
    rec.moveToSession('s4', new Uint8Array([4]), commit(5));
    expect([rec.session, rec.state, rec.leading, rec.dirty, rec.bases]).toEqual(['s4', new Uint8Array([4]), false, false, [commit(5)]]);
    rec.leaveSession();
    expect([rec.session, rec.leading, leads(rec)]).toEqual([null, true, true]);
  });

  it('looked up by any spelling the table’s fold takes for its path, and by no other (1000 R4)', () => {
    // As a Mac's disk takes names: either form of an accent, either case.
    const fold = (p: string) => p.normalize('NFC').toLowerCase();
    const table = new RoomTable(fold);
    const nfd = newRecord({ key: 'main:Dossier/cafe\u0301.md', path: 'Dossier/cafe\u0301.md', branch: 'main', type: plain, baseCommit: null, previous: plain.parse(''), lastHash: blobId(''), state: null, dirty: false }, 'ws', null);
    table.add(nfd);
    for (const p of ['Dossier/cafe\u0301.md', 'Dossier/caf\u00e9.md', 'dossier/CAF\u00c9.md']) {
      expect(table.at('main', p)).toBe(nfd);
      expect(table.hasPath(p)).toBe(true);
      expect(table.ofPath(p)).toEqual([nfd]);
    }
    expect(table.under('dossier')).toEqual([nfd]);
    expect(table.under('Dossier/')).toEqual([nfd]);
    // Another branch's, another file: none.
    expect(table.at('other', 'Dossier/caf\u00e9.md')).toBeUndefined();
    expect(table.hasPath('Dossier/cafe.md')).toBe(false);
    expect(table.under('Doss')).toEqual([]);
    // Forgotten: by no spelling.
    table.forget(nfd);
    expect(table.at('main', 'Dossier/caf\u00e9.md')).toBeUndefined();
    // Where the disk keeps spellings apart (the table's default, and Linux's), only the path as it is.
    const apart = new RoomTable();
    apart.add(nfd);
    expect(apart.at('main', 'Dossier/caf\u00e9.md')).toBeUndefined();
    expect(apart.hasPath('Dossier/cafe\u0301.md')).toBe(true);
  });

  it('renamed for its next session, the table keeping its names with it', () => {
    const table = new RoomTable();
    const rec = room();
    table.add(rec);
    const was = rec.room;
    expect(table.renew(rec, 'ws')).toBe(was);
    expect(rec.room).not.toBe(was);
    expect(table.named(rec.room)).toBe(rec);
    expect(table.named(was)).toBeUndefined();
  });
});

describe('over any order of transitions', () => {
  type Step = (rec: RoomRecord) => void;
  const step: fc.Arbitrary<Step> = fc.oneof(
    fc.constant((r: RoomRecord) => r.edited()),
    fc.constant((r: RoomRecord) => r.editsTaken()),
    fc.string().map((t) => (r: RoomRecord) => void r.written(t)),
    fc.string().map((t) => (r: RoomRecord) => r.fileSeen(t)),
    fc.string().map((t) => (r: RoomRecord) => r.fileRestored(t)),
    fc.constant((r: RoomRecord) => r.allCommitted()),
    fc.constant((r: RoomRecord) => r.knownCommitted()),
    fc.constant((r: RoomRecord) => r.notKnownCommitted()),
    fc.tuple(fc.nat(12), fc.boolean()).map(([n, on]) => (r: RoomRecord) => void r.commitMade(commit(n), on)),
    fc.tuple(fc.nat(12), fc.option(fc.uint8Array({ minLength: 1, maxLength: 4 }))).map(([n, at]) => (r: RoomRecord) => r.noteBase(commit(n), at)),
    fc.constant((r: RoomRecord) => r.startSession()),
    fc.tuple(fc.nat(3), fc.option(fc.nat(12))).map(([s, b]) => (r: RoomRecord) => r.joinSession(`s${s}`, b === null ? null : commit(b))),
    fc.constant((r: RoomRecord) => r.takeLead()),
    // Handed on only in a session (leadingChanged): a room in none is always led here.
    fc.constant((r: RoomRecord) => (r.session ? r.handOver() : undefined)),
    fc.constant((r: RoomRecord) => r.leaveSession()),
    fc.tuple(fc.nat(3), fc.option(fc.nat(12))).map(([s, b]) => (r: RoomRecord) => r.moveToSession(`s${s}`, new Uint8Array([s]), b === null ? null : commit(b))),
  );

  it('its file is as it was last written or seen, its commits few and each once, and a room in no session led here', () => {
    fc.assert(fc.property(fc.array(step, { maxLength: 40 }), (steps) => {
      const rec = room();
      const hashes = new Set([rec.lastHash]);
      for (const s of steps) {
        s(rec);
        hashes.add(rec.lastHash);
        expect(rec.lastHash).toBe(blobId(rec.previous.text));
        expect(rec.bases.length).toBeLessThanOrEqual(8);
        expect(new Set(rec.bases).size).toBe(rec.bases.length);
        for (const b of rec.basesAt.keys()) expect(rec.bases).toContain(b);
        if (rec.committedHash !== null) expect(hashes.has(rec.committedHash)).toBe(true);
        if (rec.session === null) expect(rec.leading).toBe(true);
      }
    }));
  });
});
