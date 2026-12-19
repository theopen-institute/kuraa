// How the policy was last read, and the same records read differently (reading.ts, 0.34.2): what an update changing
// how the rules are read leaves for Health to say, and nothing where the records changed instead.
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Policy, WORKSPACE, type Role } from '../src/peers/policy.js';
import { REREAD_SHOWN_MS, Readings } from '../src/peers/reading.js';

const policy = (members: [string, Role][], counted: string[]) =>
  new Policy({ groups: new Map([[WORKSPACE, new Map(members)]]), geneses: ['g'], applied: [], heads: [], owner: members[0]![0], counted: new Set(counted) });

describe('the policy as last read (0.34.2)', () => {
  it('keeps the same records read differently, and says nothing where the records changed', async () => {
    const r = new Readings(await mkdtemp(join(tmpdir(), 'reading-')));
    const before = policy([['ada', 'admin'], ['bo', 'member']], ['g', 'a1']);
    expect(await r.note('k1', before, 1000)).toBeNull();
    // The same records, read the same: nothing.
    expect(await r.note('k1', before, 2000)).toBeNull();
    // Other records, read otherwise: theirs, nothing to say.
    expect(await r.note('k2', policy([['ada', 'admin']], ['g']), 3000)).toBeNull();
    // The same records again, read otherwise (an update): Mateo in, Bo an admin, an admit counting that did not.
    const now = policy([['ada', 'admin'], ['mateo', 'member']], ['g', 'admit']);
    const reread = await r.note('k2', now, 4000);
    expect(reread).toMatchObject({ at: 4000, joined: ['mateo'], left: [], roles: [], counts: 1, countsNoMore: 0 });
    expect(await r.reread(4000 + 1)).toEqual(reread);
    expect(await r.reread(4000 + REREAD_SHOWN_MS)).toBeNull();
    expect(await r.note('k2', policy([['ada', 'admin'], ['mateo', 'admin']], ['g', 'admit']), 5000)).toMatchObject({ roles: ['mateo'], counts: 0 });
  });
});
