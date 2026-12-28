// The reactions to the policy's change, in one place (0919): each run once per change, nothing where the records are as
// the last run left them, one run at a time; a lost key's revocation said here once and its links closed; places by
// links as their joins count; places given back by the founder's devices by themselves, by anyone else as they accept;
// stale links unlinked at each change and again as a link's grace runs out.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Policy, WORKSPACE } from '../src/peers/policy.js';
import { Reacting, type ReactingWork } from '../src/peers/reacting.js';
import type { MemberRecord } from '../src/peers/records.js';
import type { IssuedLink } from '../src/peers/invite.js';
import type { Places } from '../src/peers/founding.js';

const ada = 'a'.repeat(64);
const bo = 'b'.repeat(64);
const cy = 'c'.repeat(64);
const key = (c: string) => c.repeat(64);

function policyOf(groups: [string, string, 'admin' | 'member'][], owner = ada): Policy {
  const g = new Map<string, Map<string, 'admin' | 'member'>>();
  for (const [group, who, role] of groups) g.set(group, new Map([...(g.get(group) ?? []), [who, role]]));
  return new Policy({ groups: g, geneses: ['g'], applied: [], heads: [], owner });
}

/** A fake of what the reactions read and do, counting what they do. */
function fake(o: { me?: string | null; policy?: Policy; here?: Places | null; foundedByMe?: boolean; cut?: string[]; signedHere?: boolean } = {}) {
  const records: MemberRecord[] = [];
  const links: IssuedLink[] = [];
  const did = { unlink: 0, revoke: [] as { subject: string; admin: boolean }[], closed: [] as number[], recognised: [] as [string, string][], done: [] as string[], ops: [] as unknown[], changed: 0, again: [] as number[] };
  const again: Awaited<ReturnType<ReactingWork['toMakeAgain']>> = [];
  const policy = o.policy ?? policyOf([[WORKSPACE, ada, 'admin'], [WORKSPACE, bo, 'member']]);
  const work: ReactingWork = {
    closing: () => false,
    joining: () => false,
    me: async () => (o.me === undefined ? ada : o.me),
    policy: async () => ({ policy, me: o.me === undefined ? ada : o.me }),
    records: async () => [...records],
    entries: async () => new Map(),
    links: async () => [...links],
    placeDone: async (id) => {
      did.done.push(id);
      for (const l of links) if (l.id === id) Object.assign(l, { place: undefined, owner: undefined });
    },
    here: async () => o.here ?? null,
    foundedByMe: async () => o.foundedByMe ?? false,
    adminOp: async (op) => void did.ops.push(op),
    makeSpace: async (op) => void did.ops.push(op),
    toMakeAgain: async () => again.splice(0),
    madeAgain: async (made) => void did.again.push(made),
    recognise: async (lost, next) => void did.recognised.push([lost, next]),
    handBack: async () => undefined,
    mayPlace: async () => true,
    continuity: () => ({ policy: work.policy, entries: work.entries, records: work.records, personOfKey: async () => null, space: async () => undefined }) as never,
    signingKeyNow: async () => ({}) as never,
    unlinkStale: async () => void did.unlink++,
    revokeKey: async (r, { admin }) => void did.revoke.push({ subject: r.subject, admin }),
    signedWithHere: async () => o.signedHere ?? false,
    cutKeys: async () => new Map((o.cut ?? []).map((k) => [k, true])),
    closeLinks: async (before) => void did.closed.push(before),
    membersChanged: async () => void did.changed++,
    log: () => undefined,
  };
  return { work, records, links, did, policy, again };
}

const lostRecord = (subject: string, person: string, sig: string): MemberRecord => ({ kind: 'revoke-key', workspace: 'w', subject, by: key('d'), at: 1000, sig, person, personKey: key('e'), proof: key('f'), lost: true }) as unknown as MemberRecord;

describe('the reactions in one place (0919)', () => {
  afterEach(() => vi.useRealTimers());

  it('runs each reaction once per change, nothing where the records are as the last run left them, one run at a time', async () => {
    const f = fake();
    const r = new Reacting(f.work);
    await r.changed();
    expect(f.did.unlink).toBe(1);
    await r.changed();
    expect(f.did.unlink).toBe(1);
    f.records.push(lostRecord(key('1'), cy, 's1'));
    // Three calls at once: the run under way, and one waiting that the others join.
    await Promise.all([r.changed(), r.changed(), r.changed()]);
    expect(f.did.unlink).toBe(2);
  });

  it('a lost key’s revocation is said here once, by its person or as an admin’s, and its links closed where it counts (0454, 0708)', async () => {
    const f = fake({ cut: [key('1')], signedHere: true });
    const r = new Reacting(f.work);
    f.records.push(lostRecord(key('1'), ada, 's1'), lostRecord(key('2'), bo, 's2'), lostRecord(key('3'), cy, 's3'));
    await r.changed();
    // Ada's own; Bo's passed on as an admin's, a device here signing with it; Cy's likewise. Links closed for the one that counts.
    expect(f.did.revoke).toEqual([{ subject: key('1'), admin: false }, { subject: key('2'), admin: true }, { subject: key('3'), admin: true }]);
    expect(f.did.closed).toEqual([1000]);
    f.records.push(lostRecord(key('4'), cy, 's4'));
    await r.changed();
    expect(f.did.revoke.map((x) => x.subject)).toEqual([key('1'), key('2'), key('3'), key('4')]);
    // From another workspace of this person's (the hub): said here too, whether it counts here.
    expect(await r.lostHere(lostRecord(key('1'), ada, 's9'))).toBe(true);
    expect(await r.lostHere(lostRecord(key('5'), ada, 's5'))).toBe(false);
  });

  it('gives a place by a link as its holder’s join counts, each once, and lets go of one no longer this person’s to give (0738)', async () => {
    const f = fake();
    const r = new Reacting(f.work);
    f.links.push({ id: 'l1', expires: 0, once: true, created: 1, place: bo } as IssuedLink);
    await r.changed();
    expect(f.did.recognised).toEqual([]);
    expect(f.did.done).toEqual([]);
    // Cy joined by it: Bo's place is Cy's.
    f.policy.usedBy.set('l1', cy);
    f.records.push(lostRecord(key('1'), cy, 's1'));
    await r.changed();
    expect(f.did.recognised).toEqual([[bo, cy]]);
    expect(f.did.done).toEqual(['l1']);
    // A link for the owner's place, which is not given this way: let go of.
    f.links.push({ id: 'l2', expires: 0, once: true, created: 1, place: ada } as IssuedLink);
    f.records.push(lostRecord(key('2'), cy, 's2'));
    await r.changed();
    expect(f.did.done).toEqual(['l1', 'l2']);
    expect(f.did.recognised).toHaveLength(1);
  });

  it('keeps a link’s place to give where giving it failed, and gives it at the next change (the audit of 27 December)', async () => {
    const f = fake({ policy: policyOf([[WORKSPACE, ada, 'admin'], [WORKSPACE, bo, 'member'], [WORKSPACE, cy, 'member']]) });
    const r = new Reacting(f.work);
    f.links.push({ id: 'l1', expires: 0, once: true, created: 1, place: bo } as IssuedLink);
    f.policy.usedBy.set('l1', cy);
    const recognise = f.work.recognise;
    f.work.recognise = async () => Promise.reject(new Error('could not be written'));
    await r.changed();
    expect(f.did.done).toEqual([]);
    f.work.recognise = recognise;
    f.records.push(lostRecord(key('1'), cy, 's1'));
    await r.changed();
    expect(f.did.recognised).toEqual([[bo, cy]]);
    expect(f.did.done).toEqual(['l1']);
    // One refused as not theirs to take (their own place) is let go of, not tried at every change.
    f.links.push({ id: 'l2', expires: 0, once: true, created: 1, place: bo } as IssuedLink);
    f.policy.usedBy.set('l2', bo);
    f.work.recognise = async () => Promise.reject(new Error('Choose someone else: they cannot take their own place'));
    f.records.push(lostRecord(key('2'), cy, 's2'));
    await r.changed();
    expect(f.did.done).toEqual(['l1', 'l2']);
  });

  it('gives back the places of those come to the workspace founded again: by itself on the founder’s devices, else as this person accepts (0688, 0702 H5)', async () => {
    const here: Places = { owner: ada, reclaims: false, roles: [['editors', bo, 'member']] };
    const f = fake({ here, foundedByMe: false });
    const r = new Reacting(f.work);
    await r.changed();
    expect(f.did.ops).toEqual([]);
    await r.accept();
    expect(f.did.ops).toEqual([{ t: 'grant', group: 'editors', who: bo, role: 'member' }]);
    expect(f.did.changed).toBe(1);
    const g = fake({ here, foundedByMe: true });
    await new Reacting(g.work).changed();
    expect(g.did.ops).toEqual([{ t: 'grant', group: 'editors', who: bo, role: 'member' }]);
  });

  it('makes no rule again for a space that is not known here: no one could read what it names (1065)', async () => {
    const f = fake();
    const r = new Reacting(f.work);
    f.again.push({ t: 'perm', path: 'diary/', read: [ada], space: 'ab'.repeat(16) }, { t: 'space', id: 'cd'.repeat(16), audience: [ada] });
    await r.changed();
    expect(f.did.ops).toEqual([{ t: 'space', id: 'cd'.repeat(16), audience: [ada] }]);
    expect(f.did.again).toEqual([1]);
  });

  it('makes again, once, the changes of this device’s that the record’s new beginning did not keep, but those it already says (1059)', async () => {
    const f = fake();
    // Cy let in by this device's link, a rule, and Bo a member: Bo is one already.
    f.again.push({ t: 'grant', group: WORKSPACE, who: cy, role: 'member' }, { t: 'perm', path: 'notes.md', write: [ada] }, { t: 'grant', group: WORKSPACE, who: bo, role: 'member' });
    const r = new Reacting(f.work);
    await r.changed();
    expect(f.did.ops).toEqual([{ t: 'grant', group: WORKSPACE, who: cy, role: 'member' }, { t: 'perm', path: 'notes.md', write: [ada] }]);
    expect(f.did.again).toEqual([3]);
    f.records.push(lostRecord(key('9'), cy, 's9'));
    await r.changed();
    expect(f.did.ops).toHaveLength(2);
  });

  it('unlinks revoked links at each change, and nothing as a link expires with no change (the audit of 24 December)', async () => {
    vi.useFakeTimers();
    const f = fake();
    const r = new Reacting(f.work);
    f.links.push({ id: 'l1', expires: Date.now() + 60_000, once: false, created: 1 } as IssuedLink);
    await r.changed();
    expect(f.did.unlink).toBe(1);
    await vi.advanceTimersByTimeAsync(2 * 3600_000);
    expect(f.did.unlink).toBe(1);
  });

  it('does nothing without an identity here, nor while joining, nor once closing', async () => {
    const f = fake({ me: null });
    f.records.push(lostRecord(key('1'), cy, 's1'));
    await new Reacting(f.work).changed();
    expect(f.did.unlink).toBe(0);
    expect(f.did.revoke).toEqual([]);
    const j = fake();
    j.work.joining = () => true;
    await new Reacting(j.work).changed();
    expect(j.did.unlink).toBe(0);
    const c = fake();
    c.work.closing = () => true;
    await new Reacting(c.work).changed();
    expect(c.did.unlink).toBe(0);
  });
});
