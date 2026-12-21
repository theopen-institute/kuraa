// A room's commit (saving.ts), apart from a host: who it credits.
import { describe, expect, it } from 'vitest';
import type { DocumentType, ParsedDocument } from '@kuraa-writer/kernel';
import type { PresenceUser } from '@kuraa-writer/session/server';
import { blobId } from '../src/git.js';
import { newRecord } from '../src/room-records.js';
import { Saving } from '../src/saving.js';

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
      resolvePath: (p: string) => p,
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
