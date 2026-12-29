// Your workspaces on all your computers (0376): listed in your settings' store, sealed with a key made from your
// identity; each computer saying what it holds, offering what it does not, and copying one when asked, with no invite.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';
import { seal, readSealKey } from '../src/sealing.js';
import { changeWorkspaces, mergeYouFile, readWorkspaces, withLater, holderSetting, workspaceSetting } from '../src/you.js';
import { copySource, deletedHeld, deleting, deletionsBefore, entryOf, HOLDER_REFRESH_MS, metIn, namedOnce, noting, offered, openingAgain, YourWorkspaces, type ComputersKnown, type HeldHere, type WorkspaceStore } from '../src/yourWorkspaces.js';
import { createPerson, type Person } from '../src/peers/person.js';
import { PersonKeys } from '../src/peers/personKeys.js';
import type { ForksShown } from '@kuraa-writer/core-routes';
import { startHub, type RunningHub } from './kuraa-host.js';
import type { YouKeeper } from '../src/youStore.js';
import type { Host } from '../src/host.js';
import { initWorkspace } from '../src/workspace.js';
import { execFileSync } from 'node:child_process';
import syncGit from '@kuraa-writer/sync-git';
import syncGitPackage from '@kuraa-writer/sync-git/package.json' with { type: 'json' };
import { workspaceSaid } from './workspaceSaid.js';

const SLOW = Number(process.env.KURAA_TEST_SLOW ?? 1) || 1;
const dirs: string[] = [];
const temp = (prefix: string) => {
  const d = mkdtempSync(join(tmpdir(), prefix));
  dirs.push(d);
  return d;
};

const ID = 'a1'.repeat(16);
const LAPTOP = '1'.repeat(64);
const PHONE = '2'.repeat(64);
const held = (o: Partial<HeldHere> = {}): HeldHere => ({
  workspace: { id: ID, secret: 'b2'.repeat(32), forkedFrom: null, genesis: 'c3'.repeat(32), branch: 'main', records: [{ kind: 'genesis' }] },
  name: 'Thesis', key: LAPTOP, device: 'Laptop', inside: true, ...o,
});
/** The file after a change as `noting` gives it, at `at`. */
const apply = (text: string, change: ReturnType<typeof noting>, at: number) => (change ? changeWorkspaces(text, change, at) : text);

describe('the entries (0376)', () => {
  const key = Buffer.alloc(32, 7);
  const other = Buffer.alloc(32, 8);

  it('are written for what a computer holds, sealed, and offered elsewhere with whom to copy from', () => {
    const text = apply('', noting(key, readWorkspaces(''), [held()]), 1000);
    // Sealed: neither the secret nor the name is in the file.
    expect(text).not.toContain('b2b2b2');
    expect(text).not.toContain('Thesis');
    const stored = readWorkspaces(text);
    expect(offered(key, stored, new Set())).toEqual([{ id: ID, name: 'Thesis', on: ['Laptop'] }]);
    // Held here: not offered. With another identity's key: nothing opens.
    expect(offered(key, stored, new Set([ID]))).toEqual([]);
    expect(offered(other, stored, new Set())).toEqual([]);
    const copy = copySource(key, stored, ID)!;
    expect(copy.src).toMatchObject({ name: 'Thesis', from: { key: LAPTOP, name: 'Laptop' }, workspace: { secret: 'b2'.repeat(32), records: [{ kind: 'genesis' }] } });
    expect(copy.also).toEqual([]);
    // Said already: nothing more to write (1088); again after a week, while a Kuraa before then may read it.
    expect(noting(key, stored, [held()], { now: 1500 })).toBeNull();
    expect(noting(key, stored, [held()], { now: 1000 + HOLDER_REFRESH_MS })!.holders).toHaveLength(1);
  });

  it('are dated again with whatever else is written, and never for that alone (1088)', () => {
    const second = held({ workspace: { ...held().workspace, id: 'd4'.repeat(16) } });
    const third = held({ workspace: { ...held().workspace, id: 'e5'.repeat(16) } });
    const text = apply('', noting(key, readWorkspaces(''), [held(), second], { now: 1000 }), 1000);
    expect(noting(key, readWorkspaces(text), [held(), second], { now: 5000 })).toBeNull();
    // A third held now: said, and the other two with it, in one change.
    const change = noting(key, readWorkspaces(text), [held(), second, third], { now: 5000 })!;
    expect(Object.keys(change.workspaces!)).toEqual([third.workspace.id]);
    expect(change.holders!.map((h) => h.id).sort()).toEqual([ID, second.workspace.id, third.workspace.id].sort());
    expect(noting(key, readWorkspaces(apply(text, change, 5000)), [held(), second, third], { now: 5001 })).toBeNull();
  });

  it('keep no key records, those of who is in it stay; one that has them written without as something else is written, never over what was said since (1088)', () => {
    const records = ['policy', 'key-event', 'vouch', 'xwing', 'backup-xwing', 'person-key', 'person-key-for', 'secret-for', 'revoke-key'].map((kind) => ({ kind }));
    const kept = [{ kind: 'policy' }, { kind: 'key-event' }, { kind: 'vouch' }, { kind: 'revoke-key' }];
    const full = { ...held().workspace, records };
    const written = apply('', noting(key, readWorkspaces(''), [held({ workspace: full })]), 1000);
    expect(entryOf(key, readWorkspaces(written), ID)!.workspace.records).toEqual(kept);
    // As a Kuraa before 1088 wrote it: read as ever, and nothing written for that alone.
    const before = changeWorkspaces(written, { workspaces: { [ID]: seal(key, { workspace: full, name: 'Thesis' }, workspaceSetting(ID)) } }, 1001);
    expect(noting(key, readWorkspaces(before), [held({ workspace: full })], { now: 2000 })).toBeNull();
    // Another workspace noted, by a computer that does not hold this one: this one written with it, the same but for them.
    const other2 = held({ key: PHONE, device: 'Phone', workspace: { ...held().workspace, id: 'd4'.repeat(16) } });
    const change = noting(key, readWorkspaces(before), [other2], { now: 9000 })!;
    expect(Object.keys(change.leaner!)).toEqual([ID]);
    const after = apply(before, change, 9000);
    expect(entryOf(key, readWorkspaces(after), ID)).toEqual({ workspace: { ...full, records: kept }, name: 'Thesis' });
    // A new secret said elsewhere before that, not heard of here: it wins, though the leaner one was written later.
    const secret = 'd4'.repeat(32);
    const elsewhere = apply(before, noting(key, readWorkspaces(before), [held({ workspace: { ...full, secret } })], { now: 5000 }), 5000);
    for (const merged of [mergeYouFile(before, after, elsewhere).text, mergeYouFile(before, elsewhere, after).text]) expect(entryOf(key, readWorkspaces(merged), ID)!.workspace.secret).toBe(secret);
    // Come into this file after it was read for that, and before it was written: it stays too.
    expect(entryOf(key, readWorkspaces(changeWorkspaces(elsewhere, change, 9000)), ID)!.workspace.secret).toBe(secret);
    expect(noting(key, readWorkspaces(after), [other2], { now: 9001 })).toBeNull();
  });

  it('keep both of two computers that add themselves at once, the latest first; a new secret or name written again', () => {
    const laptop = apply('', noting(key, readWorkspaces(''), [held()]), 1000);
    const phone = apply('', noting(key, readWorkspaces(''), [held({ key: PHONE, device: 'Phone' })]), 2000);
    const merged = mergeYouFile('', laptop, phone).text;
    expect(offered(key, readWorkspaces(merged), new Set())[0]!.on).toEqual(['Phone', 'Laptop']);
    expect(copySource(key, readWorkspaces(merged), ID)!.also).toEqual([{ key: LAPTOP, name: 'Laptop' }]);
    const renewed = noting(key, readWorkspaces(merged), [held({ name: 'My thesis', workspace: { ...held().workspace, secret: 'd4'.repeat(32) } })]);
    expect(Object.keys(renewed!.workspaces!)).toEqual([ID]);
    expect(copySource(key, readWorkspaces(apply(merged, renewed, 3000)), ID)!.src.workspace.secret).toBe('d4'.repeat(32));
  });

  it('are not written over by a computer that cannot tell its other secret to be the newer (1029), which is still said to hold it; sealed again under a new key, as they were', () => {
    const now = held();
    const old = held({ workspace: { ...now.workspace, secret: 'd4'.repeat(32) }, name: 'Thesis, long ago', key: PHONE, device: 'Phone', behind: true });
    const text = apply('', noting([key], {}, [now], { now: 1000 }), 1000);
    const change = noting([key], readWorkspaces(text), [old], { now: 2000 })!;
    expect(change.workspaces).toEqual({});
    expect(change.holders).toHaveLength(1);
    const again = apply(apply(text, change, 2000), noting([other, key], readWorkspaces(apply(text, change, 2000)), [old], { now: 3000 }), 3000);
    expect(entryOf(other, readWorkspaces(again), ID)).toMatchObject({ name: 'Thesis', workspace: { secret: now.workspace.secret } });
    // Not behind, its own is written, as a new secret is.
    expect(Object.keys(noting([key], readWorkspaces(text), [{ ...old, behind: false }], { now: 2000 })!.workspaces!)).toEqual([ID]);
  });

  it('take a computer off where it was removed, and mark the workspace out where you are out of it; sealed again under a new key', () => {
    const two = mergeYouFile('', apply('', noting(key, readWorkspaces(''), [held()]), 1000), apply('', noting(key, readWorkspaces(''), [held({ key: PHONE, device: 'Phone' })]), 1001)).text;
    const offLaptop = changeWorkspaces(two, { holders: [{ id: ID, key: LAPTOP, sealed: null }] }, 2000);
    expect(offered(key, readWorkspaces(offLaptop), new Set())[0]!.on).toEqual(['Phone']);
    // None of your computers holds it: nothing to copy from, so not offered.
    const offBoth = changeWorkspaces(offLaptop, { holders: [{ id: ID, key: PHONE, sealed: null }] }, 2001);
    expect(offered(key, readWorkspaces(offBoth), new Set())).toEqual([]);
    // You left: marked out by the last of your computers to find it so, and each off it.
    const one = apply(two, noting(key, readWorkspaces(two), [held({ inside: false })]), 3000);
    expect(offered(key, readWorkspaces(one), new Set())[0]!.on).toEqual(['Phone']);
    const out = apply(one, noting(key, readWorkspaces(one), [held({ key: PHONE, device: 'Phone', inside: false })]), 3001);
    expect(readWorkspaces(out)[ID]!.sealed).toBeNull();
    expect(offered(key, readWorkspaces(out), new Set())).toEqual([]);
    // Your identity's key replaced: what no longer opens is sealed again by a computer that holds it.
    expect(Object.keys(noting(other, readWorkspaces(two), [held()])!.workspaces!)).toEqual([ID]);
  });

  it('mark a workspace out only once no other computer of yours holds it: one behind and one in no longer write it by turns', () => {
    const laptopIn = held({ signer: 'aa'.repeat(32) });
    const phoneOut = held({ key: PHONE, device: 'Phone', signer: 'bb'.repeat(32), inside: false });
    let text = mergeYouFile('', apply('', noting(key, readWorkspaces(''), [laptopIn], { now: 1000 }), 1000), apply('', noting(key, readWorkspaces(''), [held({ key: PHONE, device: 'Phone' })], { now: 1001 }), 1001)).text;
    // The phone's copy has you out (behind, or forked), the laptop's in: each notes after the other's write, until neither writes.
    let writes = 0;
    for (let at = 2000; at < 2020; at++) {
      const change = at % 2 ? noting(key, readWorkspaces(text), [laptopIn], { now: at }) : noting(key, readWorkspaces(text), [phoneOut], { now: at });
      if (change) writes++;
      text = apply(text, change, at);
    }
    expect(writes).toBe(1);
    // The phone took itself off; the entry stays, offered from the laptop.
    expect(offered(key, readWorkspaces(text), new Set())).toEqual([{ id: ID, name: 'Thesis', on: ['Laptop'] }]);
    // The laptop finds you out too, the last of them: marked out, and off it.
    const out = apply(text, noting(key, readWorkspaces(text), [held({ inside: false })], { now: 3000 }), 3000);
    expect(readWorkspaces(out)[ID]!.sealed).toBeNull();
    // A computer your identity removed does not keep it listed; one long silent does, as it says so but once (1088).
    const two = readWorkspaces(mergeYouFile('', apply('', noting(key, readWorkspaces(''), [laptopIn], { now: 1000 }), 1000), apply('', noting(key, readWorkspaces(''), [held({ key: PHONE, device: 'Phone', signer: 'bb'.repeat(32) })], { now: 1001 }), 1001)).text);
    expect(noting(key, two, [{ ...laptopIn, inside: false }], { now: 1001 + 60 * 24 * 60 * 60 * 1000 })!.workspaces).toEqual({});
    expect(noting(key, two, [{ ...laptopIn, inside: false }], { now: 2000, cut: new Set(['bb'.repeat(32)]) })!.workspaces).toEqual({ [ID]: null });
    expect(noting(key, two, [{ ...laptopIn, inside: false }], { now: 2000 })!.workspaces).toEqual({});
  });

  it('say a workspace was deleted (0545): offered nowhere, never listed again by a computer still holding it, which puts it away', () => {
    const two = mergeYouFile('', apply('', noting(key, readWorkspaces(''), [held()]), 1000), apply('', noting(key, readWorkspaces(''), [held({ key: PHONE, device: 'Phone' })]), 1001)).text;
    expect(deletedHeld(key, readWorkspaces(two), [ID])).toEqual([]);
    // Deleted on the laptop, which took itself off too.
    const gone = changeWorkspaces(changeWorkspaces(two, deleting(key, ID, 2000), 2000), { holders: [{ id: ID, key: LAPTOP, sealed: null }] }, 2000);
    const stored = readWorkspaces(gone);
    expect(offered(key, stored, new Set())).toEqual([]);
    expect(copySource(key, stored, ID)).toBeNull();
    // The phone, holding it still, writes nothing back over it (not even itself as a holder, a day on), and is told to put it away.
    expect(noting(key, stored, [held({ key: PHONE, device: 'Phone' })], { now: 2000 + HOLDER_REFRESH_MS })).toBeNull();
    expect(deletedHeld(key, stored, [ID, 'e5'.repeat(16)])).toEqual([ID]);
    // Only for your keys: another identity's reads nothing deleted.
    expect(deletedHeld(other, stored, [ID])).toEqual([]);
  });

  it('stays deleted where a computer that was off writes its entry later (1000 B10): offered by none, put away there too', () => {
    const phone = held({ key: PHONE, device: 'Phone' });
    const two = mergeYouFile('', apply('', noting(key, readWorkspaces(''), [held()]), 1000), apply('', noting(key, readWorkspaces(''), [phone]), 1001)).text;
    const gone = changeWorkspaces(two, deleting(key, ID, 2000), 2000);
    // The phone, off meanwhile: renamed there, its entry and itself written later than the deletion, which it has not heard of.
    const renamed = apply(two, noting(key, readWorkspaces(two), [{ ...phone, name: 'My thesis' }], { now: 2000 + HOLDER_REFRESH_MS }), 2000 + HOLDER_REFRESH_MS);
    for (const merged of [mergeYouFile(two, gone, renamed).text, mergeYouFile(two, renamed, gone).text]) {
      const stored = readWorkspaces(merged);
      expect(offered(key, stored, new Set(), new Map([[ID, ['github.com/ada/thesis']]]))).toEqual([]);
      expect(entryOf(key, stored, ID)).toBeNull();
      expect(copySource(key, stored, ID)).toBeNull();
      expect(deletedHeld(key, stored, [ID])).toEqual([ID]);
      // Written of no more, by any.
      expect(noting(key, stored, [{ ...phone, name: 'My thesis' }], { now: 3000 + 2 * HOLDER_REFRESH_MS })).toBeNull();
    }
    // Deleted on both at once: deleted, the same on each.
    const both = [mergeYouFile(two, gone, changeWorkspaces(two, deleting(key, ID, 2001), 2001)).text, mergeYouFile(two, changeWorkspaces(two, deleting(key, ID, 2001), 2001), gone).text];
    expect(deletedHeld(key, readWorkspaces(both[0]!), [ID])).toEqual([ID]);
  });

  it('opened again on purpose, is deleted no longer: listed again by the computer it was opened on (1000 B10)', () => {
    const gone = changeWorkspaces(apply('', noting(key, readWorkspaces(''), [held()]), 1000), deleting(key, ID, 2000), 2000);
    expect(openingAgain(key, readWorkspaces(gone), 'e5'.repeat(16), 3000)).toBeNull();
    const again = apply(gone, openingAgain(key, readWorkspaces(gone), ID, 3000), 3000);
    expect(deletedHeld(key, readWorkspaces(again), [ID])).toEqual([]);
    expect(openingAgain(key, readWorkspaces(again), ID, 3001)).toBeNull();
    const listed = apply(again, noting(key, readWorkspaces(again), [held()], { now: 3000 }), 3000);
    expect(offered(key, readWorkspaces(listed), new Set())).toEqual([{ id: ID, name: 'Thesis', on: ['Laptop'] }]);
    // The deletion said again meanwhile with a new key, by a computer that had not heard: not over it. Deleted since: deleted.
    const resealed = apply(gone, noting([other, key], readWorkspaces(gone), [], { now: 9000 }), 9000);
    expect(deletedHeld([other, key], readWorkspaces(mergeYouFile(gone, resealed, listed).text), [ID])).toEqual([]);
    expect(deletedHeld(key, readWorkspaces(changeWorkspaces(listed, deleting(key, ID, 4000), 4000)), [ID])).toEqual([ID]);
  });

  it('say a deletion again with a new settings key (1000 B10), once, dated just after it', () => {
    const gone = changeWorkspaces(apply('', noting(key, readWorkspaces(''), [held()]), 1000), deleting(key, ID, 2000), 2000);
    const change = noting([other, key], readWorkspaces(gone), [], { now: 9000 })!;
    expect(change).toMatchObject({ workspaces: {}, holders: [] });
    const again = apply(gone, change, 9000);
    expect(deletedHeld(other, readWorkspaces(again), [ID])).toEqual([ID]);
    expect((JSON.parse(again) as Record<string, { at: number }>)[`deleted:${ID}`]!.at).toBe(2001);
    expect(noting([other, key], readWorkspaces(again), [], { now: 9001 })).toBeNull();
  });

  it('read a deletion as before 0.37, in its entry, until it is said apart, dated as it was (1000 B10)', () => {
    const before = changeWorkspaces(apply('', noting(key, readWorkspaces(''), [held()]), 1000), { workspaces: { [ID]: seal(key, { deleted: 2000 }, workspaceSetting(ID)) } }, 2000);
    expect(deletedHeld(key, readWorkspaces(before), [ID])).toEqual([ID]);
    expect(noting(key, readWorkspaces(before), [held()], { now: 3000 })).toBeNull();
    const said = deletionsBefore(key, readWorkspaces(before));
    expect(Object.entries(said).map(([k, x]) => [k, x.at])).toEqual([[`deleted:${ID}`, 2000]]);
    const apart = withLater(before, said);
    expect(deletionsBefore(key, readWorkspaces(apart))).toEqual({});
    // Its entry written later by a computer that was off: deleted still.
    const late = changeWorkspaces(apart, { workspaces: { [ID]: noting(key, {}, [held()])!.workspaces![ID]! } }, 5000);
    expect(deletedHeld(key, readWorkspaces(late), [ID])).toEqual([ID]);
    // Another identity's keys: nothing to say.
    expect(deletionsBefore(other, readWorkspaces(before))).toEqual({});
  });
});

describe('a list that cannot be written (1088)', () => {
  it('is tried again, each time later, until it is; then from the start', async () => {
    const again: number[] = [];
    let refuse = true;
    const person = await createPerson('Ada', join(temp('kuraa-yours-person-'), 'person.json'));
    const yours = new YourWorkspaces({
      store: () => ({
        workspaces: async () => ({}),
        changeWorkspaces: async () => {
          if (refuse) throw new Error('No space left on the disk');
        },
      }) as unknown as WorkspaceStore,
      person: async () => person, keys: new PersonKeys(join(temp('kuraa-yours-keys-'), 'person.json')), sealKey: async () => Buffer.alloc(32, 7),
      held: async () => [held()], heldIds: async () => new Set([ID]), tryAgain: (ms) => void again.push(ms), log: () => undefined,
    });
    for (let i = 0; i < 8; i++) await yours.note();
    expect(again.map((ms) => ms / 60_000)).toEqual([1, 2, 4, 8, 16, 32, 60, 60]);
    refuse = false;
    await yours.note();
    expect(again).toHaveLength(8);
    refuse = true;
    await yours.note();
    expect(again.at(-1)).toBe(60_000);
  });
});

describe('the devices offered from (0464)', () => {
  const key = Buffer.alloc(32, 7);
  const DAY = 24 * 60 * 60 * 1000;
  const MAC_SIGNS = 'aa'.repeat(32);
  const OLD_PHONE_SIGNS = 'bb'.repeat(32);
  const THIS_SIGNS = 'cc'.repeat(32);
  const OLD = '3'.repeat(64);
  /** The Mac and the phone's old self (before the app was installed again) each holding it, written at their times. */
  const store = (macAt: number, phoneAt: number) => mergeYouFile('',
    apply('', noting(key, readWorkspaces(''), [held({ device: 'Mateo’s Mac', signer: MAC_SIGNS })], { now: macAt }), macAt),
    apply('', noting(key, readWorkspaces(''), [held({ key: PHONE, device: 'iPhone', signer: OLD_PHONE_SIGNS })], { now: phoneAt }), phoneAt)).text;
  const known = (now: number, o: Partial<ComputersKnown> = {}): ComputersKnown => ({ now, self: THIS_SIGNS, cut: new Set(), seen: new Map(), ...o });

  it('puts a device long silent last, and leaves none out for that (1088)', () => {
    const text = store(30 * DAY, 10 * DAY);
    // Without what this computer knows: as before, the latest first.
    expect(offered(key, readWorkspaces(text), new Set())[0]!.on).toEqual(['Mateo’s Mac', 'iPhone']);
    // The phone's old self last wrote 20 days ago, the Mac today: from the Mac first.
    expect(offered(key, readWorkspaces(text), new Set(), new Map(), known(30 * DAY))[0]!.on).toEqual(['Mateo’s Mac', 'iPhone']);
    expect(copySource(key, readWorkspaces(text), ID, known(30 * DAY))!.also).toEqual([{ key: PHONE, name: 'iPhone' }]);
    // The other way about: a computer that said so long ago, met lately by a workspace here, comes first.
    expect(offered(key, readWorkspaces(text), new Set(), new Map(), known(60 * DAY, { seen: new Map([[OLD_PHONE_SIGNS, 59 * DAY]]) }))[0]!.on).toEqual(['iPhone', 'Mateo’s Mac']);
  });

  it('puts one connected now first, then the latest heard from', () => {
    const text = store(30 * DAY, 29 * DAY);
    expect(offered(key, readWorkspaces(text), new Set(), new Map(), known(30 * DAY + 1000))[0]!.on).toEqual(['Mateo’s Mac', 'iPhone']);
    const online = known(30 * DAY + 1000, { seen: new Map([[OLD_PHONE_SIGNS, 30 * DAY + 1000]]) });
    expect(offered(key, readWorkspaces(text), new Set(), new Map(), online)[0]!.on).toEqual(['iPhone', 'Mateo’s Mac']);
    expect(copySource(key, readWorkspaces(text), ID, online)!.src.from).toEqual({ key: PHONE, name: 'iPhone' });
    // Whether one is connected now (0782), so a copy waits less for computers that are likely off; where this
    // computer cannot tell, as if one were.
    expect(copySource(key, readWorkspaces(text), ID, online)!.connected).toBe(true);
    expect(copySource(key, readWorkspaces(text), ID, known(30 * DAY + 1000))!.connected).toBe(false);
    expect(copySource(key, readWorkspaces(text), ID)!.connected).toBe(true);
  });

  it('leaves out a device your identity removed, and takes its holders off as another computer writes its own', () => {
    const text = store(30 * DAY, 30 * DAY);
    const removed = known(30 * DAY, { cut: new Set([OLD_PHONE_SIGNS]) });
    expect(offered(key, readWorkspaces(text), new Set(), new Map(), removed)[0]!.on).toEqual(['Mateo’s Mac']);
    const change = noting(key, readWorkspaces(text), [held({ device: 'Mateo’s Mac', signer: MAC_SIGNS })], { now: 30 * DAY, cut: removed.cut });
    expect(change!.holders).toEqual([{ id: ID, key: PHONE, sealed: null }]);
    expect(offered(key, readWorkspaces(apply(text, change, 30 * DAY + 1)), new Set())[0]!.on).toEqual(['Mateo’s Mac']);
  });

  it('never takes this computer’s own holder off for a key some workspace here counts cut: it stays, written once', () => {
    const text = store(30 * DAY, 30 * DAY);
    const mine = [held({ device: 'Mateo’s Mac', signer: MAC_SIGNS })];
    // The Mac's own key counted cut (by a workspace it is out of): its holder neither taken off nor written again, so
    // nothing is written at all, where before it was taken off and put back by turns, without end.
    expect(noting(key, readWorkspaces(text), mine, { now: 30 * DAY, cut: new Set([MAC_SIGNS]) })).toBeNull();
    // Another computer's holder under a key cut is still taken off.
    expect(noting(key, readWorkspaces(text), mine, { now: 30 * DAY, cut: new Set([MAC_SIGNS, OLD_PHONE_SIGNS]) })!.holders).toEqual([{ id: ID, key: PHONE, sealed: null }]);
  });

  it('marks a workspace out where the only other holder is this computer under the device key it had before (1088)', () => {
    // It joined again under another key, the same computer by the key it signs with; then its person was taken out.
    const before = apply('', noting(key, readWorkspaces(''), [held({ key: OLD, signer: MAC_SIGNS })], { now: DAY }), DAY);
    const text = apply(before, noting(key, readWorkspaces(before), [held({ signer: MAC_SIGNS })], { now: 2 * DAY }), 2 * DAY);
    expect(readWorkspaces(text)[ID]!.holders.filter((h) => h.sealed)).toHaveLength(2);
    const out = apply(text, noting(key, readWorkspaces(text), [held({ signer: MAC_SIGNS, inside: false })], { now: 60 * DAY }), 60 * DAY);
    expect(readWorkspaces(out)[ID]!.sealed).toBeNull();
    expect(readWorkspaces(out)[ID]!.holders.filter((h) => h.sealed)).toEqual([]);
    expect(offered(key, readWorkspaces(out), new Set(), new Map(), known(60 * DAY))).toEqual([]);
    expect(noting(key, readWorkspaces(out), [held({ signer: MAC_SIGNS, inside: false })], { now: 61 * DAY })).toBeNull();
    // Another computer holding it still: it stays listed, from that one alone.
    const both = mergeYouFile('', text, store(DAY, DAY)).text;
    const left = apply(both, noting(key, readWorkspaces(both), [held({ signer: MAC_SIGNS, inside: false })], { now: 60 * DAY }), 60 * DAY);
    expect(offered(key, readWorkspaces(left), new Set())[0]!.on).toEqual(['iPhone']);
  });

  it('a workspace taken off this computer is off the list however it went: not open then, under a key of before, or the list not to be written yet (1088)', async () => {
    const OTHER = 'd4'.repeat(16);
    let text = store(DAY, DAY);
    text = apply(text, noting(key, readWorkspaces(text), [held({ key: OLD, signer: MAC_SIGNS })], { now: DAY }), DAY);
    text = apply(text, noting(key, readWorkspaces(text), [held({ signer: MAC_SIGNS, workspace: { ...held().workspace, id: OTHER } })], { now: DAY }), DAY);
    const here = new Set([ID, OTHER]);
    const again: number[] = [];
    let way: 'closed' | 'full' | 'open' = 'closed';
    const person = await createPerson('Ada', join(temp('kuraa-yours-person-'), 'person.json'));
    const yours = new YourWorkspaces({
      store: () => (way === 'closed' ? null : {
        workspaces: async () => readWorkspaces(text),
        changeWorkspaces: async (c) => {
          if (way === 'full') throw new Error('No space left on the disk');
          text = changeWorkspaces(text, c, 2 * DAY);
        },
      } as WorkspaceStore),
      person: async () => person, keys: new PersonKeys(join(temp('kuraa-yours-keys-'), 'person.json')), sealKey: async () => key,
      computers: async () => known(2 * DAY, { self: MAC_SIGNS }), held: async () => [], heldIds: async () => here, tryAgain: (ms) => void again.push(ms), log: () => undefined,
    });
    const holders = (id: string) => readWorkspaces(text)[id]!.holders.filter((h) => h.sealed).map((h) => h.key);
    expect(holders(ID).sort()).toEqual([LAPTOP, PHONE, OLD].sort());
    here.delete(ID);
    await yours.removed(ID, null);
    way = 'full';
    await yours.note();
    expect(again).toEqual([60_000]);
    expect(holders(ID)).toHaveLength(3);
    way = 'open';
    await yours.note();
    // The Mac's, by both its keys; never another computer's, nor of what is here still.
    expect(holders(ID)).toEqual([PHONE]);
    expect(holders(OTHER)).toEqual([LAPTOP]);
    // Here again before it was said: it stays on.
    way = 'closed';
    await yours.removed(OTHER, LAPTOP);
    way = 'open';
    await yours.note();
    expect(holders(OTHER)).toEqual([LAPTOP]);
  });

  it('leaves out this computer’s own leftover holder, and one from an earlier release is offered as before', () => {
    const text = mergeYouFile('', store(30 * DAY, 30 * DAY),
      apply('', noting(key, readWorkspaces(''), [held({ key: OLD, device: 'This one', signer: THIS_SIGNS })], { now: 30 * DAY }), 30 * DAY)).text;
    expect(offered(key, readWorkspaces(text), new Set(), new Map(), known(30 * DAY))[0]!.on).not.toContain('This one');
    // Written by a release before 0464 (no signer): offered, and written again with one by this release.
    const earlier = apply('', noting(key, readWorkspaces(''), [held()], { now: 30 * DAY }), 30 * DAY);
    expect(offered(key, readWorkspaces(earlier), new Set(), new Map(), known(30 * DAY))[0]!.on).toEqual(['Laptop']);
    expect(noting(key, readWorkspaces(earlier), [held({ signer: MAC_SIGNS })], { now: 30 * DAY })!.holders).toHaveLength(1);
  });
});

// Each test waits on several steps, each allowed up to a minute (`until`): the test as a whole gets room for them, so a
// busy runner's slow step is waited for, and one that never comes is named by its own wait, not by vitest's 60s.
describe('your workspaces between two computers (0376)', { timeout: 240_000 * SLOW }, () => {
  let testnet: Testnet;
  const hubs: RunningHub[] = [];
  beforeAll(async () => {
    testnet = await createTestnet(3);
  });
  afterAll(async () => {
    await testnet.destroy();
  });
  afterEach(async () => {
    for (const h of hubs.splice(0)) await h.close().catch(() => undefined);
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  });

  async function until(cond: () => boolean | Promise<boolean>, ms: number, what: string): Promise<void> {
    const end = Date.now() + ms * SLOW;
    while (Date.now() < end) {
      if (await cond()) return;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error(`Timed out waiting for ${what}`);
  }

  /** A computer of Ada's: a hub of its own, keeping her settings, with its own signing key. */
  async function computer(ada: Person, name: string, before?: (home: string) => Promise<void>, peers: { branchesSealedOnly?: boolean } = {}) {
    const home = temp(`kuraa-yours-${name}-`);
    await before?.(home);
    const h = await startHub({
      defaultRoot: join(home, 'workspaces'), registry: join(home, 'workspaces.json'), you: { dir: join(home, 'you') }, deviceName: name,
      // A copy waits this long for a computer of Ada's before it comes from a backup (0445).
      yoursReachMs: 3000 * SLOW,
      // Personal backup, as a person's feature (0422), pushing soon after a commit.
      hosts: { timings: { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300, onlineMs: 300 }, features: [syncGit], manifests: [syncGitPackage.kuraa] },
      peers: { bootstrap: testnet.bootstrap as never, lan: false, person: ada, signing: crypto.keyPair(), computer: name, ...peers },
      log: process.env.PEER_LOG ? (m) => console.log(`[${name}] ${m}`) : () => undefined,
    });
    hubs.push(h);
    /** The host of a workspace open on it, by its id in its list. */
    const host = (id: string) => (h.hub as unknown as { hosts: Map<string, { host: Host }> }).hosts.get(id)?.host;
    const call = async <T>(path: string, init: RequestInit = {}): Promise<{ status: number; body: T }> => {
      const r = await fetch(h.url + path, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
      return { status: r.status, body: (await r.json()) as T };
    };
    const you = (h.hub as unknown as { you: YouKeeper }).you;
    await until(() => !!you.host, 20_000, `${name} to keep Ada's settings`);
    return { h, call, you, home, host };
  }

  /** A computer whose person is its own file's, as the app's hub is. */
  const own = async (name: string, home = temp(`kuraa-yours-${name}-`)) => {
    const h = await startHub({
      defaultRoot: join(home, 'workspaces'), registry: join(home, 'workspaces.json'), you: { dir: join(home, 'you') }, deviceName: name, personFile: join(home, 'person.json'),
      hosts: { timings: { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300, onlineMs: 300 } },
      peers: { bootstrap: testnet.bootstrap as never, lan: false, computer: name },
      log: process.env.PEER_LOG ? (m) => console.log(`[${name}] ${m}`) : () => undefined,
    });
    hubs.push(h);
    const call = async <T>(path: string, b?: unknown): Promise<{ status: number; body: T }> => {
      const r = await fetch(h.url + path, { ...(b === undefined ? {} : { method: 'POST', body: JSON.stringify(b) }), headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
      return { status: r.status, body: (await r.json()) as T };
    };
    const close = async () => {
      await h.close();
      hubs.splice(hubs.indexOf(h), 1);
    };
    return { h, home, call, close, you: () => (h.hub as unknown as { you: YouKeeper | null }).you };
  };
  it('a separate copy deleted is listed no more in the workspace it was made of, nor that one, deleted, in its copy (1074)', async () => {
    const mac = await computer(await createPerson('Ada', join(temp('kuraa-yours-person-'), 'person.json')), 'Mac');
    const post = async (path: string, body: object = {}) => {
      const r = await mac.call<{ workspace: { id: string } }>(path, { method: 'POST', body: JSON.stringify(body) });
      expect(r.status, JSON.stringify(r.body)).toBeLessThan(300);
      return r.body.workspace?.id;
    };
    const shown = async (id: string) => (await mac.call<ForksShown>(`/hub/api/workspaces/${id}/forks`)).body;
    const field = await post('/hub/api/workspaces', { kind: 'new', name: 'Field' });
    const [one, two] = [await post(`/hub/api/workspaces/${field}/fork`), await post(`/hub/api/workspaces/${field}/fork`)];
    await until(async () => (await shown(field)).forks.length === 2, 20_000, 'both copies listed');
    await post(`/hub/api/workspaces/${one}/delete`);
    expect((await shown(field)).forks.map((f) => f.here?.id)).toEqual([two]);
    expect((await shown(two)).origin?.here?.id).toBe(field);
    await post(`/hub/api/workspaces/${field}/delete`);
    expect((await shown(two)).origin).toBeNull();
    expect((await shown(two)).forks.map((f) => f.here?.id)).toEqual([two]);
  }, 90_000);

  type Own = Awaited<ReturnType<typeof own>>;
  const secretOf = async (c: Own) => (await c.you()?.host?.host.peers?.node.identity.workspace())?.secret ?? null;
  /** `device` shows its words; typed on `holder`, whose person says it is theirs. Its signing key from then on. */
  const byWords = async (holder: Own, device: Own) => {
    const offered = await device.call<{ id: string; code: string }>('/api/pair', { kind: 'device' });
    expect([offered.status, offered.body]).toEqual([201, expect.anything()]);
    const asks = await holder.call<{ asking: string }>('/api/person/devices/add', { line: offered.body.code });
    expect([asks.status, asks.body]).toEqual([202, expect.anything()]);
    const added = await holder.call<{ key: string }>('/api/person/asking', { asking: asks.body.asking, yes: true });
    expect([added.status, added.body]).toEqual([200, expect.anything()]);
    await until(async () => (await device.call<{ state: string }>(`/api/pair/${offered.body.id}`)).body.state === 'paired', 20_000, 'the words to be taken');
    return added.body.key;
  };

  it('founds a workspace unsealed unless made sealed (0914), and a duplicate too: the start says it, no carry seals it, its owner may', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-yours-person-'), 'person.json'));
    const laptop = await computer(ada, 'Laptop');
    type Peers = { node: { policy(): Promise<{ policy: { founded: boolean; sealed: boolean; unsealed: boolean; sealedRefs: boolean } }>; ws: { id: string } }; maySeal(): Promise<boolean>; seal(): Promise<void> };
    const peersOf = (id: string) => laptop.host(id)?.peers as unknown as Peers | undefined;
    const policyOf = async (id: string) => {
      const peers = peersOf(id);
      return peers ? (await peers.node.policy()).policy : null;
    };
    const add = (body: object) => laptop.call<{ workspace: { id: string; name: string; path: string } }>('/hub/api/workspaces', { method: 'POST', body: JSON.stringify(body) });
    const chosen = await add({ kind: 'new', name: 'Plain' });
    const sealed = await add({ kind: 'new', name: 'Kept', sealed: true });
    expect([chosen.status, sealed.status]).toEqual([201, 201]);
    await until(async () => !!(await policyOf(chosen.body.workspace.id))?.founded && !!(await policyOf(sealed.body.workspace.id))?.founded, 30_000, 'both to be founded');
    expect(await policyOf(chosen.body.workspace.id)).toMatchObject({ sealed: false, unsealed: true });
    // Made sealed: on sealed refs (0868), the one way a new workspace is sealed.
    expect(await policyOf(sealed.body.workspace.id)).toMatchObject({ sealed: true, unsealed: false, sealedRefs: true });
    // Not the carry's to seal (0778), though this is its owner's device.
    expect(await peersOf(chosen.body.workspace.id)!.maySeal()).toBe(false);
    const listed = () => JSON.parse(readFileSync(join(laptop.home, 'workspaces.json'), 'utf8')) as { id: string; dir: string; sealedRefs?: true }[];
    expect(listed().find((e) => e.id === chosen.body.workspace.id)?.sealedRefs).toBeUndefined();
    expect(listed().find((e) => e.id === sealed.body.workspace.id)?.sealedRefs).toBe(true);

    // Duplicate… of the sealed one, with nothing said, so unsealed: its files and history in a folder beside it, a workspace of its own.
    const from = listed().find((e) => e.id === sealed.body.workspace.id)!.dir;
    writeFileSync(join(from, 'note.md'), 'Kept and copied.\n');
    const copy = await laptop.call<{ workspace: { id: string; name: string } }>(`/hub/api/workspaces/${sealed.body.workspace.id}/duplicate`, { method: 'POST', body: JSON.stringify({}) });
    expect(copy.status, JSON.stringify(copy.body)).toBe(201);
    expect(copy.body.workspace.name).toBe('Kept copy');
    const entry = listed().find((e) => e.id === copy.body.workspace.id)!;
    expect(entry.sealedRefs).toBeUndefined();
    expect(entry.dir).not.toBe(from);
    expect(readFileSync(join(entry.dir, 'note.md'), 'utf8')).toBe('Kept and copied.\n');
    // It syncs with no one until shared; shared, it is a workspace of its own, founded unsealed.
    expect(laptop.host(copy.body.workspace.id)?.peers).toBeFalsy();
    await laptop.host(copy.body.workspace.id)!.peersForInvites();
    await until(async () => !!(await policyOf(copy.body.workspace.id))?.founded, 30_000, 'the copy to be founded');
    expect(await policyOf(copy.body.workspace.id)).toMatchObject({ sealed: false, unsealed: true });
    expect(peersOf(copy.body.workspace.id)!.node.ws.id).not.toBe(peersOf(sealed.body.workspace.id)!.node.ws.id);
    // The original is as it was.
    expect(await policyOf(sealed.body.workspace.id)).toMatchObject({ sealed: true });

    // Seal…: its owner's word, for good.
    await peersOf(chosen.body.workspace.id)!.seal();
    expect(await policyOf(chosen.body.workspace.id)).toMatchObject({ sealed: true, unsealed: false });
  });

  it('carries each computer’s sealed refs to the other in a workspace made with them (0868, step 3)', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-yours-person-'), 'person.json'));
    const laptop = await computer(ada, 'Laptop');
    const desktop = await computer(ada, 'Desktop');
    await desktop.you.join((await laptop.you.source())!);
    const made = await laptop.call<{ workspace: { id: string } }>('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Refs', sealed: true }) });
    expect(made.status).toBe(201);
    let offered: { id: string }[] = [];
    await until(async () => {
      const r = await desktop.call<{ workspaces: typeof offered }>('/hub/api/yours');
      offered = r.status === 200 ? r.body.workspaces : [];
      return offered.length === 1;
    }, 60_000, 'the desktop to be offered the laptop’s workspace');
    const copied = await desktop.call<{ workspace: { id: string } }>(`/hub/api/yours/${offered[0]!.id}`, { method: 'POST' });
    expect(copied.status).toBe(201);
    // Each computer's sealed refs, by the device whose chain each is.
    const chains = async (c: typeof laptop, id: string) => {
      const peers = c.host(id)?.peers as unknown as { node: { history: { sealedRefs: { said(): Promise<Record<string, string>> } } } } | undefined;
      const said = peers ? await peers.node.history.sealedRefs.said().catch(() => ({})) : {};
      return new Set(Object.keys(said).map((k) => k.split('/')[1]));
    };
    await until(async () => (await chains(desktop, copied.body.workspace.id)).size === 2 && (await chains(laptop, made.body.workspace.id)).size === 2, 60_000, 'each to hold both chains');
    expect(await chains(desktop, copied.body.workspace.id)).toEqual(await chains(laptop, made.body.workspace.id));
  });

  it('packs what outweighs the packs on a computer that only takes in sealed work, making no commits of its own (1088)', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-yours-person-'), 'person.json'));
    const laptop = await computer(ada, 'Laptop', undefined, { branchesSealedOnly: true });
    const desktop = await computer(ada, 'Desktop', undefined, { branchesSealedOnly: true });
    await desktop.you.join((await laptop.you.source())!);
    const made = await laptop.call<{ workspace: { id: string } }>('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Refs', sealed: true }) });
    let offered: { id: string }[] = [];
    await until(async () => {
      const r = await desktop.call<{ workspaces: typeof offered }>('/hub/api/yours');
      offered = r.status === 200 ? r.body.workspaces : [];
      return offered.length === 1;
    }, 60_000, 'the desktop to be offered the laptop’s workspace');
    const copied = await desktop.call<{ workspace: { id: string } }>(`/hub/api/yours/${offered[0]!.id}`, { method: 'POST' });
    const [there, here] = [laptop.host(made.body.workspace.id)!, desktop.host(copied.body.workspace.id)!];
    const write = async (name: string) => {
      writeFileSync(join(there.dir, name), 'Written on the laptop.\n');
      await until(() => existsSync(join(here.dir, name)), 60_000, `${name} on the desktop`);
    };
    await write('one.md');
    // Five megabytes loose on the desktop, reached by a ref of its own: nothing it does itself looks at them.
    const git = (...args: string[]) => execFileSync('git', args, { cwd: here.dir, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 'Ada', GIT_AUTHOR_EMAIL: 'ada@example.org', GIT_COMMITTER_NAME: 'Ada', GIT_COMMITTER_EMAIL: 'ada@example.org' } }).trim();
    const big = join(temp('kuraa-yours-big-'), 'big');
    writeFileSync(big, randomBytes(5 * 1024 * 1024));
    const blob = git('hash-object', '-w', big);
    const loose = join(git('rev-parse', '--absolute-git-dir'), 'objects', blob.slice(0, 2), blob.slice(2));
    git('update-ref', 'refs/kept/big', blob);
    expect(existsSync(loose)).toBe(true);
    await write('two.md');
    await until(() => !existsSync(loose), 30_000, 'the large loose object to be packed');
    expect(git('cat-file', '-s', blob)).toBe(String(5 * 1024 * 1024));
  });

  it('lists a workspace made on one for the other, which copies it when asked, with no invite; removed there, off the list', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-yours-person-'), 'person.json'));
    const laptop = await computer(ada, 'Laptop');
    const desktop = await computer(ada, 'Desktop');
    // The desktop takes Ada's settings from the laptop, as her identity's line carries them (0205).
    await desktop.you.join((await laptop.you.source())!);

    const made = await laptop.call<{ workspace: { id: string; peers: boolean } }>('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Grant' }) });
    expect(made.status).toBe(201);
    // Made where your settings are kept: it syncs from the start.
    expect(made.body.workspace.peers).toBe(true);

    let offered: { id: string; name: string; on: string[] }[] = [];
    await until(async () => {
      const r = await desktop.call<{ workspaces: typeof offered }>('/hub/api/yours');
      offered = r.status === 200 ? r.body.workspaces : [];
      return offered.length === 1;
    }, 60_000, 'the desktop to be offered the laptop’s workspace');
    // Offered by name, held by the laptop's device in it (named as a workspace made there is: not a join's name).
    const there = (await laptop.h.hub.nodes.source(offered[0]!.id))!;
    expect(offered[0]).toMatchObject({ name: 'Grant', on: [there.from.name] });
    // With it, how far the desktop has heard from Ada's other computers (0461): her settings here, the laptop connected (by its device's name in them).
    const heard = await desktop.call<{ arriving: boolean; computers: { name: string; online: boolean; lastSeen: number | null }[] }>('/hub/api/yours');
    expect(heard.body.arriving).toBe(false);
    expect(heard.body.computers).toEqual([expect.objectContaining({ name: laptop.you.peers()!.node.name, online: true })]);
    // The laptop holds it: nothing offered there.
    expect((await laptop.call<{ workspaces: unknown[] }>('/hub/api/yours')).body.workspaces).toEqual([]);
    // Sealed in the store: its secret is not in the file.
    expect(readFileSync(join(desktop.home, 'you', 'settings.json'), 'utf8')).not.toContain(there.workspace.secret);

    const copied = await desktop.call<{ workspace: { id: string; name: string; peers: boolean } }>(`/hub/api/yours/${offered[0]!.id}`, { method: 'POST' });
    expect(copied.status).toBe(201);
    expect(copied.body.workspace).toMatchObject({ name: 'Grant', peers: true });
    const list = await desktop.call<{ workspaces: { id: string }[] }>('/hub/api/workspaces');
    expect(list.body.workspaces.map((w) => w.id)).toEqual([copied.body.workspace.id]);
    // Its policy's order settled by checkpoints (0903): the copy, a device of the owner's too, reads the laptop's chain
    // (and would say the same of the same tail, were it first to write: one checkpoint, two makers).
    const chainOf = async (h: Host | undefined) => (await h!.peers!.node.identity.settled()).chain.map((c) => c.id);
    await until(async () => (await chainOf(laptop.host(made.body.workspace.id))).length > 0, 15_000, 'the laptop to write the first checkpoint');
    await until(async () => (await chainOf(desktop.host(copied.body.workspace.id))).join() === (await chainOf(laptop.host(made.body.workspace.id))).join(), 30_000, 'the copy to read the laptop’s chain');
    await until(async () => (await desktop.host(copied.body.workspace.id)!.peers!.status()).settling?.unmovedSince === null, 10_000, 'the copy to say nothing waits');
    // Here now: no longer offered; asked again, refused.
    expect((await desktop.call<{ workspaces: unknown[] }>('/hub/api/yours')).body.workspaces).toEqual([]);
    expect((await desktop.call(`/hub/api/yours/${offered[0]!.id}`, { method: 'POST' })).status).toBe(404);

    // Both say they hold it; taken off the laptop, the desktop alone is left for a third computer to copy from.
    await until(async () => (await laptop.you.workspaces())?.[offered[0]!.id]?.holders.filter((x) => x.sealed).length === 2, 60_000, 'the laptop to hear the desktop holds it');
    expect((await laptop.call(`/hub/api/workspaces/${made.body.workspace.id}`, { method: 'DELETE' })).status).toBe(200);
    await until(async () => {
      const r = await laptop.call<{ workspaces: { name: string; on: string[] }[] }>('/hub/api/yours');
      return r.body.workspaces.length === 1 && r.body.workspaces[0]!.on.join() === 'Desktop';
    }, 30_000, 'the laptop to offer it back, from the desktop');
  });

  it('turns syncing on for a workspace made in its folder before 0376 and never shared, so the other copies it; one opened from elsewhere left as it is (0588)', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-yours-person-'), 'person.json'));
    // Two workspaces the laptop holds from before: one Kuraa made in its folder, one a folder opened from elsewhere.
    const laptop = await computer(ada, 'Laptop', async (home) => {
      const old = join(home, 'workspaces', 'old');
      const elsewhere = join(temp('kuraa-yours-elsewhere-'), 'notes');
      mkdirSync(old, { recursive: true });
      mkdirSync(elsewhere, { recursive: true });
      await initWorkspace(old, 'Old notes');
      await initWorkspace(elsewhere, 'Elsewhere');
      writeFileSync(join(home, 'workspaces.json'), JSON.stringify([
        { id: 'old', name: 'Old notes', dir: old, added: '2026-11-26T00:00:00.000Z' },
        { id: 'notes', name: 'Elsewhere', dir: elsewhere, added: '2026-11-26T00:00:00.000Z' },
      ]));
    });
    const desktop = await computer(ada, 'Desktop');
    await desktop.you.join((await laptop.you.source())!);
    await until(async () => !!laptop.host('old')?.peers, 30_000, 'the laptop to turn syncing on for Old notes');
    expect(laptop.host('notes')?.peers ?? null).toBeNull();
    let offered: { id: string; name: string }[] = [];
    await until(async () => {
      const r = await desktop.call<{ workspaces: typeof offered }>('/hub/api/yours');
      offered = r.status === 200 ? r.body.workspaces : [];
      return offered.length > 0;
    }, 60_000, 'the desktop to be offered Old notes');
    expect(offered.map((w) => w.name)).toEqual(['Old notes']);
    const copied = await desktop.call<{ workspace: { name: string; peers: boolean } }>(`/hub/api/yours/${offered[0]!.id}`, { method: 'POST' });
    expect(copied.status).toBe(201);
    expect(copied.body.workspace).toMatchObject({ name: 'Old notes', peers: true });
  });

  it('deletes a workspace you are alone in on both (0545): each folder put away, offered on neither', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-yours-person-'), 'person.json'));
    const laptop = await computer(ada, 'Laptop');
    const desktop = await computer(ada, 'Desktop');
    await desktop.you.join((await laptop.you.source())!);
    const made = await laptop.call<{ workspace: { id: string; dir: string } }>('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Grant' }) });
    expect(made.status).toBe(201);
    let offered: { id: string }[] = [];
    await until(async () => {
      const r = await desktop.call<{ workspaces: typeof offered }>('/hub/api/yours');
      offered = r.status === 200 ? r.body.workspaces : [];
      return offered.length === 1;
    }, 60_000, 'the desktop to be offered the laptop’s workspace');
    const copied = await desktop.call<{ workspace: { id: string } }>(`/hub/api/yours/${offered[0]!.id}`, { method: 'POST' });
    expect(copied.status).toBe(201);
    await until(async () => (await laptop.you.workspaces())?.[offered[0]!.id]?.holders.filter((x) => x.sealed).length === 2, 60_000, 'the laptop to hear the desktop holds it');

    // Ada alone in it, no server: it may be deleted. Asked first, then done; the laptop has no Trash, so it keeps the folder.
    expect((await laptop.call<{ why: string | null }>(`/hub/api/workspaces/${made.body.workspace.id}/delete`)).body.why).toBeNull();
    const deleted = await laptop.call<{ went: { kept?: string } }>(`/hub/api/workspaces/${made.body.workspace.id}/delete`, { method: 'POST' });
    expect(deleted.status).toBe(200);
    // Kept by its folder's name, as the Trash would show it.
    expect(deleted.body.went.kept).toContain(join(laptop.home, 'Deleted workspaces', 'grant (deleted '));
    expect((await laptop.call<{ workspaces: unknown[] }>('/hub/api/workspaces')).body.workspaces).toEqual([]);

    // The desktop hears of it through Ada's settings, and puts its copy away too; offered on neither.
    await until(async () => (await desktop.call<{ workspaces: unknown[] }>('/hub/api/workspaces')).body.workspaces.length === 0, 60_000, 'the desktop to put its copy away');
    await until(() => existsSync(join(desktop.home, 'Deleted workspaces')) && readdirSync(join(desktop.home, 'Deleted workspaces')).length === 1, 10_000, 'the desktop’s copy kept');
    expect((await desktop.call<{ workspaces: unknown[] }>('/hub/api/yours')).body.workspaces).toEqual([]);
    expect((await laptop.call<{ workspaces: unknown[] }>('/hub/api/yours')).body.workspaces).toEqual([]);

    // The desktop's entry of it, as it would have written it had it been off meanwhile (1000 B10): offered on neither.
    const file = (laptop.h.hub as unknown as { keys: { file: string } }).keys.file;
    const id = offered[0]!.id;
    const sealKey = (await readSealKey(file))!;
    const late = { workspace: { id, secret: 'c3'.repeat(32), forkedFrom: null, genesis: null, branch: 'main', records: [] }, name: 'Grant, renamed' };
    await laptop.you.changeWorkspaces({ workspaces: { [id]: seal(sealKey, late, workspaceSetting(id)) }, holders: [{ id, key: PHONE, sealed: seal(sealKey, { name: 'Desktop' }, holderSetting(id, PHONE)) }] });
    expect((await laptop.you.workspaces())![id]!.sealed).toBeTruthy();
    expect((await laptop.call<{ workspaces: unknown[] }>('/hub/api/yours')).body.workspaces).toEqual([]);

    // One deleted by a Kuraa before 0.37, its entry saying so: said apart by the laptop, which has the settings key.
    const old = 'e7'.repeat(16);
    await laptop.you.changeWorkspaces({ workspaces: { [old]: seal(sealKey, { deleted: 1000 }, workspaceSetting(old)) } });
    await until(async () => !!(await laptop.you.workspaces())?.[old]?.deleted, 20_000, 'the laptop to say the old deletion apart');

    // Taken back on purpose: the folder kept, moved to where it is to stay and opened (Open a folder…). It stays, as the
    // workspace it was, and is offered to the desktop again.
    const back = join(laptop.home, 'grant-again');
    renameSync(deleted.body.went.kept!, back);
    const opened = await laptop.call<{ workspace: { id: string } }>('/hub/api/workspaces/open', { method: 'POST', body: JSON.stringify({ path: back, init: false }) });
    expect([opened.status, opened.body]).toEqual([201, expect.anything()]);
    await until(async () => {
      const r = await desktop.call<{ workspaces: { id: string }[] }>('/hub/api/yours');
      return r.body.workspaces?.some((w) => w.id === offered[0]!.id);
    }, 60_000, 'the desktop to be offered it again');
    expect((await laptop.call<{ workspaces: { id: string }[] }>('/hub/api/workspaces')).body.workspaces.map((w) => w.id)).toEqual([opened.body.workspace.id]);
    expect(existsSync(back)).toBe(true);
  });

  // The review of 26 December: the hub told only the workspaces as the app went, so your settings' node kept its links
  // and the device's one swarm awake in the background, and nothing took them up again on return.
  it('lets go of your settings with the app and takes them up again, the device’s swarm asleep meanwhile (1040)', async () => {
    const laptop = await own('Laptop');
    expect((await laptop.call('/api/person', { name: 'Ada' })).status).toBe(201);
    await until(() => !!laptop.you()?.host, 20_000, 'the laptop to keep Ada’s settings');
    type Told = { away: { suspended: boolean }; transport: { swarm: { asleep: boolean } | null } };
    const settings = () => laptop.you()!.host!.host.peers!.node as unknown as Told;
    await until(() => !!settings().transport.swarm, 20_000, 'your settings on the swarm');
    await laptop.h.hub.suspend();
    expect(settings().away.suspended).toBe(true);
    expect(settings().transport.swarm?.asleep).toBe(true);
    await laptop.h.hub.resume();
    expect(settings().away.suspended).toBe(false);
    expect(settings().transport.swarm?.asleep).toBe(false);
  });

  // The iPhone of 21 December, by the routes the app uses: removed, signed in again, and left by the Kuraa of then with
  // the secret of before: it looked for your settings by that secret, found no one for four days, and needed
  // a way back of its own (1025, gone with 1040's 3d). Under its own key (1040) it reaches them, shows its new key and
  // opens the secret sealed to it.
  it('offers what was made since on a device removed and signed in again, though it took nothing of your settings then (1025, 1040)', async () => {
    const offeredOn = async (c: Own) => (await c.call<{ workspaces?: { name: string }[] }>('/hub/api/yours')).body.workspaces?.map((w) => w.name) ?? [];

    const laptop = await own('Laptop');
    expect((await laptop.call('/api/person', { name: 'Ada' })).status).toBe(201);
    await until(() => !!laptop.you()?.host, 20_000, 'the laptop to keep Ada’s settings');
    let phone = await own('iPhone');
    const first = await byWords(laptop, phone);
    await until(async () => !!(await secretOf(phone)) && (await secretOf(phone)) === (await secretOf(laptop)), 30_000, 'the phone to take Ada’s settings');
    const before = (await secretOf(phone))!;
    const { home } = phone;
    await phone.close();

    // Removed on the laptop, not as lost, while it is off: the settings' secret stays (1056).
    expect((await laptop.call('/api/person/revoke', { key: first })).status).toBe(200);
    expect(await secretOf(laptop)).toBe(before);
    // Signed in again, taking nothing of the settings it is handed, nor keeping where they are: as the Kuraa of then.
    phone = await own('iPhone', home);
    await until(() => !!phone.you()?.host, 20_000, 'the phone to open its settings');
    phone.you()!.join = () => Promise.resolve();
    phone.you()!.handed = () => Promise.resolve();
    await byWords(laptop, phone);
    expect((await laptop.call('/hub/api/workspaces', { kind: 'new', name: 'Aging Project' })).status).toBe(201);
    await until(async () => (await offeredOn(phone)).includes('Aging Project'), 60_000, 'the phone to be offered the laptop’s workspace');
    expect(await secretOf(phone)).toBe(await secretOf(laptop));
  });

  // The iPhone of 25 December: its page let go of the words as its syncing stopped to start again under its new key,
  // which cut the laptop off ("The other device did not finish"), again at each try. Since 1040 a device reconnected
  // keeps its key, and its syncing does not start again at all.
  it('is reconnected by its words with the key it had, its syncing not started again (1035, 1040)', async () => {
    const laptop = await own('Laptop');
    expect((await laptop.call('/api/person', { name: 'Ada' })).status).toBe(201);
    await until(() => !!laptop.you()?.host, 20_000, 'the laptop to keep Ada’s settings');
    const phone = await own('iPhone');
    await byWords(laptop, phone);
    await until(async () => !!(await secretOf(phone)) && (await secretOf(phone)) === (await secretOf(laptop)), 30_000, 'the phone to take Ada’s settings');
    const settings = phone.you()!.host!.host;
    const had = (await phone.call<{ person: { signing: string } }>('/api/person')).body.person.signing;
    const shown = await phone.call<{ id: string; code: string }>('/api/pair', { kind: 'device' });
    const asks = await laptop.call<{ asking: string }>('/api/person/devices/add', { line: shown.body.code });
    const again = settings.comeBack.bind(settings);
    let restarted = false;
    settings.comeBack = async () => {
      restarted = true;
      await again();
    };
    const got = await laptop.call<{ key?: string; error?: string }>('/api/person/asking', { asking: asks.body.asking, yes: true });
    expect([got.status, got.body.error, got.body.key]).toEqual([200, undefined, had]);
    // It goes on as the device it was: the same key, the same syncing.
    await fetch(`${phone.h.url}/api/pair/${shown.body.id}`, { method: 'DELETE', headers: { authorization: `Bearer ${phone.h.token}` } });
    expect((await phone.call<{ person: { signing: string } }>('/api/person')).body.person.signing).toBe(had);
    expect(restarted).toBe(false);
    expect(phone.you()?.host?.host).toBe(settings);
  });

  // Removed on the laptop, its other workspaces got a new secret (0916) until 1056: signed in again, the phone looked for
  // them by the one of before, and each was joined again by a link. The secret stays now.
  it.each([['off', false], ['on', false], ['off', true]] as const)('goes on syncing a workspace after a device’s removal, its secret as it was (1056), once that device (%s meanwhile; another removed before it: %s) signs in again: none sealed to it (1029, 1041)', async (meanwhile, earlier) => {
    const laptop = await own('Laptop');
    expect((await laptop.call('/api/person', { name: 'Ada' })).status).toBe(201);
    await until(() => !!laptop.you()?.host, 20_000, 'the laptop to keep Ada’s settings');
    let phone = await own('iPhone');
    const key = await byWords(laptop, phone);
    expect((await laptop.call('/hub/api/workspaces', { kind: 'new', name: 'Grant' })).status).toBe(201);
    const grant = (c: Own) => [...(c.h.hub as unknown as { hosts: Map<string, { host: Host }> }).hosts.values()][0]?.host;
    const secret = async (c: Own) => (await grant(c)?.peers?.node.identity.workspace())?.secret ?? null;
    let id = '';
    const copies = async (c: Own) => {
      await until(async () => !!(id = (await c.call<{ workspaces?: { id: string }[] }>('/hub/api/yours')).body.workspaces?.[0]?.id ?? ''), 60_000, 'it to be offered');
      expect((await c.call(`/hub/api/yours/${id}`, {})).status).toBe(201);
    };
    await copies(phone);
    if (earlier) {
      // Another of yours, removed before the phone is: the workspace's records carry a secret from before the phone's removal too.
      const tablet = await own('Tablet');
      const its = await byWords(laptop, tablet);
      await copies(tablet);
      await until(async () => (await grant(laptop)!.peers!.status()).devices.some((d) => d.online && d.name === 'Tablet'), 30_000, 'the laptop to meet the tablet');
      const first = await secret(laptop);
      await tablet.close();
      expect((await laptop.call('/api/person/revoke', { key: its })).status).toBe(200);
      expect(await secret(laptop)).toBe(first);
    }
    await until(async () => !!(await secret(phone)) && (await secret(phone)) === (await secret(laptop)), 20_000, 'both to hold it');
    writeFileSync(join(grant(laptop)!.dir, 'before.md'), '# Before\n');
    await until(() => existsSync(join(grant(phone)!.dir, 'before.md')), 30_000, 'the two to sync');
    const before = await secret(laptop);
    const { home } = phone;
    if (meanwhile === 'off') await phone.close();

    expect((await laptop.call('/api/person/revoke', { key })).status).toBe(200);
    const anew = await secret(laptop);
    expect(anew).toBe(before);
    if (meanwhile === 'off') {
      phone = await own('iPhone', home);
      await until(() => !!phone.you()?.host && !!grant(phone)?.peers, 20_000, 'the phone to open what it has');
    } else await until(async () => !!(await grant(phone)!.peers!.status()).removed, 20_000, 'the phone to hear it was removed');
    expect(await secret(phone)).toBe(before);

    await byWords(laptop, phone);
    await until(async () => (await secret(phone)) === anew, 60_000, 'the phone to take the workspace’s new secret');
    writeFileSync(join(grant(laptop)!.dir, 'from-laptop.md'), '# From the laptop\n');
    writeFileSync(join(grant(phone)!.dir, 'from-phone.md'), '# From the phone\n');
    await until(() => existsSync(join(grant(phone)!.dir, 'from-laptop.md')), 40_000, 'the laptop’s document on the phone');
    await until(() => existsSync(join(grant(laptop)!.dir, 'from-phone.md')), 40_000, 'the phone’s document on the laptop');
    // Both by the one there was, and your list left alone: not written by the two by turns.
    expect([await secret(laptop), await secret(phone)]).toEqual([anew, anew]);
    const listed = async () => JSON.stringify([await laptop.you()!.workspaces(), await phone.you()!.workspaces()].map((w) => w?.[id]?.sealed));
    let last = '';
    await until(async () => last === (last = await listed()), 20_000, 'the list to settle');
    await new Promise((r) => setTimeout(r, 3000 * SLOW));
    expect(await listed()).toBe(last);
    const [one, other] = JSON.parse(last) as string[];
    expect(one).toBe(other);
  });

  // A workspace of its own (1069): the one before stays on your list as it was, held by no computer of yours any more.
  it('lists a workspace claimed here as the workspace of its own it is, no computer of yours holding the one before; a backup asked for, as that one had (1069, 1077)', async () => {
    const [adas, laptop] = [await own('Studio'), await own('Laptop')];
    for (const [c, name] of [[adas, 'Ada'], [laptop, 'Bo']] as const) {
      expect((await c.call('/api/person', { name })).status).toBe(201);
      await until(() => !!c.you()?.host, 20_000, `${name}’s settings to be kept`);
    }
    // Ada's workspace, Bo in it, who claims it.
    const made = await adas.call<{ workspace: { id: string } }>('/hub/api/workspaces', { kind: 'new', name: 'Grant' });
    expect(made.status).toBe(201);
    const { link } = (await adas.call<{ link: string }>(`/w/${made.body.workspace.id}/api/peers/links`, { hours: 1, once: true })).body;
    const joined = await laptop.call('/hub/api/workspaces', { kind: 'join', invitation: link });
    expect([joined.status, joined.body]).toEqual([201, expect.anything()]);
    const { host } = [...(laptop.h.hub as unknown as { hosts: Map<string, { host: Host }> }).hosts.values()][0]!;
    const identity = () => host.peers!.node.identity;
    const { yours } = laptop.h.hub as unknown as { yours: { note(): Promise<void>; o: { sealKey(): Promise<Buffer | null> } } };
    const id = (await identity().workspace())!.id;
    const listed = async (of = id) => {
      const key = await yours.o.sealKey();
      return key ? entryOf(key, (await laptop.you()!.workspaces()) ?? {}, of)?.workspace : undefined;
    };
    const holders = async (of: string) => (await laptop.you()!.workspaces())?.[of]?.holders.filter((x) => x.sealed).length ?? 0;
    await until(async () => (await listed())?.genesis === (await identity().pin()) && !!(await listed())?.genesis, 30_000, 'it to be listed');
    const was = (await listed())!;
    const backup = { kind: 'sync-git.git', url: 'https://example.org/ada/grant' };
    await laptop.you()!.changeBackups([{ workspace: id, name: 'online-ada-grant', backup }]);

    // The list looked at while it waits for the others to have heard it leave, as it does a second after (1088): on a slow
    // network, that is before it has gone on in the fork.
    const peers = host.peers!;
    const reached = peers.reachedSince.bind(peers);
    let looked = 0;
    peers.reachedSince = async (...a) => {
      await yours.note();
      looked++;
      return reached(...a);
    };
    await host.fork();
    expect(looked).toBe(1);
    const now = (await identity().workspace())!;
    expect(now.id).not.toBe(id);
    expect([now.forkedFrom, now.secret === was.secret]).toEqual([id, false]);
    await yours.note();
    expect(await listed(now.id)).toMatchObject({ id: now.id, secret: now.secret, forkedFrom: id, genesis: await identity().pin() });
    expect(await listed()).toMatchObject({ secret: was.secret, genesis: was.genesis });
    expect([await holders(now.id), await holders(id)]).toEqual([1, 0]);
    // The one before is backed up where it was; for its own, none can be made here, so its person is asked (1077).
    expect((await laptop.you()!.backups())?.map((x) => [x.workspace, x.url])).toEqual([[id, backup.url]]);
    expect(await host.backups!.wanted()).toEqual(backup);
    expect((await identity().records()).filter((r) => r.workspace !== now.id)).toEqual([]);
  });

  // Bo's other computer is off as he claims it, and no one of the workspace before is on to tell it that he left.
  it('offers the fork you made to another computer of yours that has the workspace still as it was, which stays listed: the two side by side (1069)', async () => {
    const [adas, laptop] = [await own('Studio'), await own('Laptop')];
    for (const [c, name] of [[adas, 'Ada'], [laptop, 'Bo']] as const) {
      expect((await c.call('/api/person', { name })).status).toBe(201);
      await until(() => !!c.you()?.host, 20_000, `${name}’s settings to be kept`);
    }
    let desk = await own('Desk');
    await byWords(laptop, desk);
    const made = await adas.call<{ workspace: { id: string } }>('/hub/api/workspaces', { kind: 'new', name: 'Grant' });
    const { link } = (await adas.call<{ link: string }>(`/w/${made.body.workspace.id}/api/peers/links`, { hours: 1, once: true })).body;
    expect((await laptop.call('/hub/api/workspaces', { kind: 'join', invitation: link })).status).toBe(201);
    let id = '';
    await until(async () => !!(id = (await desk.call<{ workspaces?: { id: string }[] }>('/hub/api/yours')).body.workspaces?.[0]?.id ?? ''), 60_000, 'it to be offered');
    expect((await desk.call(`/hub/api/yours/${id}`, {})).status).toBe(201);
    const node = (c: Own) => [...(c.h.hub as unknown as { hosts: Map<string, { host: Host }> }).hosts.values()][0]?.host.peers?.node;
    const listed = async (c: Own) => {
      const key = await (c.h.hub as unknown as { yours: { o: { sealKey(): Promise<Buffer | null> } } }).yours.o.sealKey();
      return { entry: key ? entryOf(key, (await c.you()!.workspaces()) ?? {}, id)?.workspace : undefined, stored: (await c.you()!.workspaces())?.[id] };
    };
    const holds = async (c: Own) => (await listed(c)).stored?.holders.filter((x) => x.sealed).length;
    await until(async () => (await holds(laptop)) === 2, 30_000, 'both to be listed as holding it');
    const { home } = desk;
    await desk.close();
    await adas.close();

    await [...(laptop.h.hub as unknown as { hosts: Map<string, { host: Host }> }).hosts.values()][0]!.host.fork();
    const claimed = (await node(laptop)!.identity.workspace())!;
    expect(claimed.id).not.toBe(id);
    // As each computer does where what the list says may have changed, and as your settings change (hub.ts).
    const note = (c: Own) => (c.h.hub as unknown as { yours: { note(): Promise<void> } }).yours.note();
    await note(laptop);

    desk = await own('Desk', home);
    await until(async () => !!desk.you()?.host && !!node(desk), 20_000, 'the desk to open what it has');
    // It has not heard that he left: in it still, by its own records, its copy left as it is and listed as its own.
    const { policy, me } = await node(desk)!.policy();
    expect([policy.role(me!), (await node(desk)!.identity.workspace())!.id]).toEqual(['member', id]);
    await until(async () => (await holds(laptop)) === 1, 40_000, 'the laptop to be off the workspace before');
    const ids = async () => (await desk.call<{ workspaces?: { id: string }[] }>('/hub/api/yours')).body.workspaces?.map((w) => w.id);
    await until(async () => (await ids())?.includes(claimed.id) === true, 40_000, 'the fork to be offered on the desk');
    expect((await desk.call(`/hub/api/yours/${claimed.id}`, {})).status).toBe(201);
    const both = async () => (await Promise.all([...(desk.h.hub as unknown as { hosts: Map<string, { host: Host }> }).hosts.values()].map(async (h) => (await h.host.peers?.node.identity.workspace())?.id))).sort();
    await until(async () => JSON.stringify(await both()) === JSON.stringify([id, claimed.id].sort()), 60_000, 'both on the desk');
    // And the list stays so: not written by the two by turns.
    for (const c of [laptop, desk, laptop, desk]) await note(c);
    const at = async () => JSON.stringify(await Promise.all([laptop, desk].map(async (c) => { const w = await c.you()!.workspaces(); return [w?.[id]?.sealed, w?.[claimed.id]?.sealed]; })));
    let last = '';
    await until(async () => last === (last = await at()), 20_000, 'the list to settle');
    await new Promise((r) => setTimeout(r, 5000 * SLOW));
    expect(await at()).toBe(last);
  });

  it('copies two workspaces asked for at once, each from the computer that holds it', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-yours-person-'), 'person.json'));
    const laptop = await computer(ada, 'Laptop');
    const desktop = await computer(ada, 'Desktop');
    await desktop.you.join((await laptop.you.source())!);
    for (const name of ['Grant', 'Thesis']) {
      const made = await laptop.call('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name }) });
      expect(made.status).toBe(201);
    }
    let offered: { id: string; name: string }[] = [];
    await until(async () => {
      const r = await desktop.call<{ workspaces: typeof offered }>('/hub/api/yours');
      offered = r.status === 200 ? r.body.workspaces : [];
      return offered.length === 2;
    }, 60_000, 'the desktop to be offered both');

    const copying = Promise.all(offered.map((w) => desktop.call<{ workspace?: { id: string; name: string; peers: boolean }; error?: string }>(`/hub/api/yours/${w.id}`, { method: 'POST' })));
    // Listed as opening while they come; what is asked of one meanwhile (chosen in the menu, or the app's list read
    // again as the other ends) waits until it is here, rather than being told there is no such workspace.
    let opening: { id: string; name: string } | undefined;
    await until(async () => {
      const r = await desktop.call<{ workspaces: { id: string; name: string; opening?: boolean }[] }>('/hub/api/workspaces');
      opening = r.body.workspaces.find((w) => w.opening);
      return !!opening;
    }, 30_000, 'a copy listed as opening');
    const asked = await desktop.call<{ name?: string; error?: string }>(`/w/${opening!.id}/api/workspace`);
    expect([asked.status, asked.body.error]).toEqual([200, undefined]);
    expect(asked.body.name).toBe(opening!.name);
    const copied = await copying;
    expect(copied.map((c) => [c.status, c.body.error])).toEqual([[201, undefined], [201, undefined]]);
    expect(copied.map((c) => c.body.workspace!.name).sort()).toEqual(['Grant', 'Thesis']);
    const list = await desktop.call<{ workspaces: { id: string; name: string }[] }>('/hub/api/workspaces');
    expect(list.body.workspaces.map((w) => w.name).sort()).toEqual(['Grant', 'Thesis']);
    expect((await desktop.call<{ workspaces: unknown[] }>('/hub/api/yours')).body.workspaces).toEqual([]);
  });

  it('keeps a workspace’s backup on the computer that copies it from your list, with nothing to add there (0422, 0440)', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-yours-person-'), 'person.json'));
    const laptop = await computer(ada, 'Laptop');
    const desktop = await computer(ada, 'Desktop');
    await desktop.you.join((await laptop.you.source())!);

    const made = await laptop.call<{ workspace: { id: string } }>('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Grant' }) });
    expect(made.status).toBe(201);
    // A backup of it, added on the laptop: a folder, as a git server would be.
    const bare = temp('kuraa-yours-backup-');
    execFileSync('git', ['init', '-q', '--bare', '-b', 'main'], { cwd: bare });
    const name = await laptop.host(made.body.workspace.id)!.backups!.add('sync-git.git', bare);
    const backedUp = () => execFileSync('git', ['for-each-ref', '--format=%(objectname)', 'refs/heads/'], { cwd: bare, encoding: 'utf8' }).trim();
    await until(() => backedUp() !== '', 30_000, 'the laptop to push to the backup');

    let id = '';
    await until(async () => {
      const r = await desktop.call<{ workspaces: { id: string }[] }>('/hub/api/yours');
      id = r.status === 200 ? (r.body.workspaces[0]?.id ?? '') : '';
      return !!id;
    }, 60_000, 'the desktop to be offered the laptop’s workspace');
    const copied = await desktop.call<{ workspace: { id: string } }>(`/hub/api/yours/${id}`, { method: 'POST' });
    expect(copied.status).toBe(201);

    // The copy is the same workspace, by its id: the desktop keeps the same backup, from Ada's settings alone…
    const there = desktop.host(copied.body.workspace.id)!;
    await until(async () => (await there.backups!.names()).includes(name), 30_000, 'the desktop to keep the backup');
    // …and syncs with it: what the desktop commits reaches it.
    writeFileSync(join(there.dir, 'from-desktop.md'), 'Written on the desktop.\n');
    const branch = (await there.branchName())!;
    await until(() => {
      try {
        return execFileSync('git', ['show', `${branch}:from-desktop.md`], { cwd: bare, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).includes('Written on the desktop.');
      } catch {
        return false;
      }
    }, 30_000, 'the desktop’s commit at the backup');
    expect((await there.backups!.list()).find((b) => b.name === name)).toMatchObject({ error: null });
  });

  it('copies a workspace from its backup where no computer of yours holding it answers (0445)', async () => {
    const ada = await createPerson('Ada', join(temp('kuraa-yours-person-'), 'person.json'));
    const laptop = await computer(ada, 'Laptop');
    const desktop = await computer(ada, 'Desktop');
    await desktop.you.join((await laptop.you.source())!);

    const made = await laptop.call<{ workspace: { id: string } }>('/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Grant' }) });
    expect(made.status).toBe(201);
    const onLaptop = laptop.host(made.body.workspace.id)!;
    writeFileSync(join(onLaptop.dir, 'chapter.md'), 'Written on the laptop.\n');
    const bare = temp('kuraa-yours-backup-');
    execFileSync('git', ['init', '-q', '--bare', '-b', 'main'], { cwd: bare });
    const name = await onLaptop.backups!.add('sync-git.git', bare);
    const branch = (await onLaptop.branchName())!;
    const atBackup = (path: string) => {
      try {
        return execFileSync('git', ['show', `${branch}:${path}`], { cwd: bare, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      } catch {
        return '';
      }
    };
    await until(() => atBackup('chapter.md').includes('Written on the laptop.'), 30_000, 'the laptop’s chapter at the backup');

    // Offered on the desktop, from the laptop, with its backup said.
    let offered: { id: string; on: string[]; backups?: string[] }[] = [];
    await until(async () => {
      const r = await desktop.call<{ workspaces: typeof offered }>('/hub/api/yours');
      offered = r.status === 200 ? r.body.workspaces : [];
      return offered.length === 1 && !!offered[0]!.backups?.length;
    }, 60_000, 'the desktop to be offered the workspace, with its backup');
    expect(offered[0]).toMatchObject({ backups: [bare] });
    expect(offered[0]!.on).toHaveLength(1);

    const laptopKey = onLaptop.peers!.node.myKey;
    // The laptop off: the desktop waits for it a while, then copies from the backup.
    await laptop.h.close();
    hubs.splice(hubs.indexOf(laptop.h), 1);
    const copied = await desktop.call<{ workspace: { id: string; name: string; peers: boolean }; backup?: string }>(`/hub/api/yours/${offered[0]!.id}`, { method: 'POST' });
    expect(copied.status).toBe(201);
    expect(copied.body).toMatchObject({ workspace: { name: 'Grant', peers: true }, backup: bare });
    const there = desktop.host(copied.body.workspace.id)!;
    expect(readFileSync(join(there.dir, 'chapter.md'), 'utf8')).toContain('Written on the laptop.');
    // Whose it is and who is in it, which no backup holds: from its entry on Ada's list, written without its key records (1088).
    const { policy } = await there.peers!.node.policy();
    expect({ founded: policy.founded, owner: policy.owner }).toEqual({ founded: true, owner: ada.id });
    expect(policy.people().map((p) => p.id)).toEqual([ada.id]);
    expect([...(await there.peers!.node.identity.devices()).in.keys()].sort()).toEqual([laptopKey, there.peers!.node.myKey].sort());
    // The same workspace, by its id and secret, and it keeps the backup, syncing with it.
    expect(workspaceSaid(there.dir, 'workspace')).toBe(offered[0]!.id);
    await until(async () => (await there.backups!.names()).includes(name), 30_000, 'the desktop to keep the backup');
    writeFileSync(join(there.dir, 'from-desktop.md'), 'Written on the desktop.\n');
    await until(() => atBackup('from-desktop.md').includes('Written on the desktop.'), 30_000, 'the desktop’s commit at the backup');
    // Held here now: not offered again.
    expect((await desktop.call<{ workspaces: unknown[] }>('/hub/api/yours')).body.workspaces).toEqual([]);
  });
});

describe('where each workspace is (1025)', () => {
  const now = Date.UTC(2026, 11, 25, 12);
  const days = (n: number) => now - n * 24 * 60 * 60 * 1000;
  const k = (key: string, name: string, seen: number | null, within: string | null = null) => ({ key, names: [name], held: false, seen, within });

  it('a workspace says which of your other computers it met in the last fortnight, by name', () => {
    expect(metIn({ keys: [k('lap', 'Laptop', days(1)), k('old', 'Old Mac', days(30)), k('gone', 'Lost', now), k('me', 'iPhone', now)], cut: ['gone'] }, 'me', now)).toEqual([{ key: 'lap', name: 'Laptop' }]);
  });

  it('a computer known by two names is one, by its latest; two of one name are said once (1085)', () => {
    const listed = [{ key: 'srv', name: 'kuraa.example.org' }, { key: 'a', name: 'Laptop' }];
    const seen = [{ key: 'srv', name: 'Old name' }, { key: 'b', name: 'Laptop' }];
    expect(namedOnce(listed, seen)).toEqual(['kuraa.example.org', 'Laptop']);
  });
});
