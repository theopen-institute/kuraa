// Changes to the workspace itself made from a server (docs/decisions/0870): a server someone made their device, or keeps
// their identity on, signs as them; its owner and admins see in Health what such a key changed.
import { describe, expect, it } from 'vitest';
import { changesFromServersOf } from '../src/peers/identity.js';
import type { MemberRecord } from '../src/peers/records.js';

const ws = 'ab'.repeat(16);
const seat = 'a1'.repeat(32);
const laptop = 'b2'.repeat(32);
const server = 'c3'.repeat(32);
const policy = (signer: string, t: string, at: number) => ({ v: 1, kind: 'policy', workspace: ws, subject: `${t}${at}`, op: { t } as never, signer, at }) as unknown as MemberRecord;

describe('changes made from a server (0870)', () => {
  const w = {
    signsWith: new Map<string, string>(),
    keyNames: new Map([[seat, { server }], [laptop, { server: null }]]),
    personOf: new Map([[seat, { name: 'Bo' }], [laptop, { name: 'Bo' }]]),
  };
  const now = Date.now();

  it('are those signed by a key its identity said a server holds, changes to the workspace itself alone, newest first', () => {
    const records = [
      policy(seat, 'grant', now - 3000),
      policy(laptop, 'grant', now - 2000),
      policy(seat, 'owner', now - 1000),
      // An edit's kind of record, or one not of the workspace itself: not said.
      policy(seat, 'publish', now - 500),
      { v: 1, kind: 'vouch', workspace: ws, subject: seat, signer: seat, at: now } as unknown as MemberRecord,
    ];
    expect(changesFromServersOf(records, w, new Map([[server, 'example.org']]), now - 10_000)).toEqual([
      { by: 'Bo', server: 'example.org', what: 'owner', at: now - 1000 },
      { by: 'Bo', server: 'example.org', what: 'grant', at: now - 3000 },
    ]);
  });

  it('only since when asked, at most as many as asked, the server by its key where its name is not known', () => {
    const records = [policy(seat, 'revoke', now - 50_000), policy(seat, 'space', now - 2000), policy(seat, 'perm', now - 1000)];
    expect(changesFromServersOf(records, w, new Map(), now - 10_000, 1)).toEqual([{ by: 'Bo', server: `${server.slice(0, 8)}…`, what: 'perm', at: now - 1000 }]);
  });
});
