// A workspace's health (0744): one line when all is well; else a line for each thing wrong, the failing first, with
// what only the host's counts show (records growing unusually fast, the order begun again and again, records in it
// twice) weighed against their thresholds; for its owner and admins alone.
import { describe, expect, it } from 'vitest';
import type { PeersInfo, WorkspaceHealthInfo } from '../src/api.js';
import { S } from '../src/strings.js';
import { time } from '../src/labels.js';
import { clashLines, FAST_FLOOR, fromServersLines, healthLines, seesHealth, wholeKeptLine, type HealthFacts } from '../src/workspaceHealth.js';

type Info = Extract<PeersInfo, { enabled: true }>;
type Device = Info['devices'][number];

const NOW = Date.parse('2026-12-14T12:00:00Z');
const HOUR = 60 * 60_000;

const device = (d: Partial<Device> & { name: string }): Device => ({ key: d.name, person: null, online: true, through: [], otherVersion: false, ...d });
const peers = (more: Partial<Info> = {}): Info => ({
  enabled: true,
  canInvite: true,
  device: { name: 'laptop', key: 'me', person: 'Ada', release: '0.29.1' },
  network: { kind: 'open', tcp: null, lan: true },
  workspace: { id: 'w', forkedFrom: null },
  devices: [device({ name: 'phone' }), device({ name: 'desk', online: false, lastSeen: NOW - HOUR })],
  noContactSince: null,
  settling: { settled: 12, of: 12, unmovedSince: null, waitingFor: null },
  people: { founded: true, admin: true, people: [{ id: 'a', role: 'owner', name: 'Ada', devices: ['me', 'phone'], you: true }, { id: 'b', role: 'member', name: 'Bo', devices: ['desk'], you: false }] },
  ...more,
});
const counted = (records: Partial<NonNullable<WorkspaceHealthInfo['records']>> = {}): WorkspaceHealthInfo => ({
  records: { held: 40, lastDay: 2, weekBefore: 10, kinds: [], order: { records: 30, settled: 30 }, checkpoints: { first: NOW - 100 * HOUR, count: 4, lastDay: 0 }, ...records },
  history: { versions: 120, since: NOW - 1000 * HOUR, lastWeek: 8, by: [] },
  files: null,
});
const facts = (f: Partial<HealthFacts> = {}): HealthFacts => ({ peers: peers(), backups: [], rules: null, counted: counted(), ...f });

describe('a workspace’s health', () => {
  it('has nothing to say when all is well (0876: Health is then not shown)', () => {
    expect(healthLines(facts(), NOW)).toEqual([]);
  });

  it('says each change that did not count, failing, with the one to make again where you may (0078, 0876)', () => {
    const rules = { admin: true, rules: [], groups: [], clashes: [
      { lost: 'a'.repeat(64), words: 'You took Bo out: it did not count, as they were already out', redo: false, place: 12, cause: { id: 'd'.repeat(64), place: 9 }, where: 'Entry 12 in the workspace’s log. Before it, entry 9: Cy took Bo out.' },
      { lost: 'b'.repeat(64), words: 'Cy took Di out: it did not count, as the link was revoked', redo: true },
      { lost: 'c'.repeat(64), words: 'Mateo used an invite link that lets them change things, but it didn’t go through', redo: true, redoWords: 'Let Mateo change things' },
    ] };
    expect(healthLines(facts({ rules }), NOW)).toEqual([
      // Each may be dismissed on this device (0937).
      // With where it fell in the log and what made it so (1013), under the line.
      { level: 'failing', text: rules.clashes[0]!.words, detail: 'Entry 12 in the workspace’s log. Before it, entry 9: Cy took Bo out.', dismiss: rules.clashes[0]!.lost },
      { level: 'failing', text: rules.clashes[1]!.words, dismiss: rules.clashes[1]!.lost, redo: rules.clashes[1]!.lost },
      // A join made again is said by what it does (0923).
      { level: 'failing', text: rules.clashes[2]!.words, dismiss: rules.clashes[2]!.lost, redo: rules.clashes[2]!.lost, redoWords: 'Let Mateo change things' },
    ]);
  });

  it('says to someone who sees no more of it their own changes that had no effect, alone (1082)', () => {
    const rules = { admin: false, rules: [], groups: [], clashes: [
      { lost: 'a'.repeat(64), words: 'You put Di in editors, but it had no effect', redo: false, yours: true as const },
      { lost: 'b'.repeat(64), words: 'Cy took Di out, but it had no effect', redo: false },
    ] };
    expect(clashLines(facts({ rules }), true)).toEqual([{ level: 'failing', text: rules.clashes[0]!.words, dismiss: rules.clashes[0]!.lost }]);
  });

  it('says changes not settled for long, and one placed that has not come (0903)', () => {
    expect(healthLines(facts({ peers: peers({ settling: { settled: 3, of: 5, unmovedSince: NOW - 10 * 60_000, waitingFor: null } }) }), NOW)).toEqual([]);
    expect(healthLines(facts({ peers: peers({ settling: { settled: 3, of: 5, unmovedSince: NOW - 2 * HOUR, waitingFor: null } }) }), NOW)).toEqual([{ level: 'delayed', text: S.health.unsettled(time(new Date(NOW - 2 * HOUR).toISOString())), where: 'people' }]);
    expect(healthLines(facts({ peers: peers({ settling: { settled: 3, of: 5, unmovedSince: NOW - 2 * HOUR, waitingFor: 'p:' + 'a'.repeat(64) } }) }), NOW)).toEqual([{ level: 'delayed', text: S.health.unsettledAwaiting(time(new Date(NOW - 2 * HOUR).toISOString())), where: 'people' }]);
    // The primary device an earlier sign-in of the owner's own device, used by none (1044): said at once, to them.
    expect(healthLines(facts({ peers: peers({ settling: { settled: 3, of: 5, unmovedSince: NOW - 60_000, waitingFor: null, writer: 'elsewhere', ownersOther: true, writerGone: 'b'.repeat(64) } }) }), NOW)).toEqual([{ level: 'delayed', text: S.health.unsettledGone, where: 'people' }]);
    // Another state than the owner's device says (1013): said at once, failing.
    expect(healthLines(facts({ peers: peers({ settling: { settled: 3, of: 3, unmovedSince: null, waitingFor: null, disagrees: 1 } }) }), NOW)).toEqual([{ level: 'failing', text: S.health.disagrees, where: 'people' }]);
    // A dispute (1013): two histories that end with two owners.
    expect(healthLines(facts({ peers: peers({ settling: { settled: 3, of: 3, unmovedSince: null, waitingFor: null, dispute: true } }) }), NOW)).toEqual([{ level: 'failing', text: S.health.dispute, where: 'people' }]);
  });

  it('says who is in again that this device knew taken out, as the record began again (1047)', () => {
    const lines = healthLines(facts({ peers: peers({ settling: { settled: 3, of: 3, unmovedSince: null, waitingFor: null, back: ['c'.repeat(64)] } }) }), NOW);
    expect(lines).toEqual([{ level: 'failing', text: S.health.backIn(S.health.someone, 1), where: 'people' }]);
  });

  it('says, on the primary device, a record restated beside it by a device signed out, in place of one it cannot follow (1048)', () => {
    const lines = healthLines(facts({ peers: peers({ settling: { settled: 3, of: 3, unmovedSince: null, waitingFor: null, writer: 'here', besideBegun: 2, differs: true } }) }), NOW);
    expect(lines).toEqual([{ level: 'failing', text: S.health.besideBegun(2), where: 'people' }]);
  });

  it('says the workspace goes on as two copies, and whose the other is, in place of one it missed (1050)', () => {
    const other = 'c'.repeat(64);
    const settling = { settled: 3, of: 3, unmovedSince: null, waitingFor: null, missed: true as const };
    expect(healthLines(facts({ peers: peers({ settling: { ...settling, copies: [{ owner: other, handed: true as const }] } }) }), NOW)).toEqual([{ level: 'failing', text: S.health.otherCopy(S.health.someone, 'handed'), where: 'people' }]);
    expect(healthLines(facts({ peers: peers({ settling: { ...settling, copies: [{ owner: other, before: true as const }] } }) }), NOW)).toEqual([{ level: 'failing', text: S.health.otherCopy(S.health.someone, 'other'), where: 'people' }]);
  });

  it('says what the sync light says, the failing first', () => {
    const lines = healthLines(facts({
      peers: peers({ devices: [device({ name: 'srv', server: true, health: { freeBytes: 1, lastFetch: null, lowOnSpace: true } })], settling: { settled: 3, of: 5, unmovedSince: NOW - 2 * HOUR, waitingFor: null } }),
    }), NOW);
    expect(lines.map((l) => l.level)).toEqual(['failing', 'delayed']);
    expect(lines[0]!.text).toBe(S.syncTrouble.serverFull('srv'));
  });

  it('weighs the records: a day busier than the week before', () => {
    // A new workspace people joined today: busier than the week before, but under the floor.
    expect(healthLines(facts({ counted: counted({ lastDay: FAST_FLOOR - 1, weekBefore: 0 }) }), NOW)).toEqual([]);
    expect(healthLines(facts({ counted: counted({ lastDay: 300, weekBefore: 20 }) }), NOW)).toEqual([{ level: 'delayed', text: S.health.recordsFast(300, 20), where: 'people' }]);
    expect(healthLines(facts({ counted: counted({ lastDay: 300, weekBefore: 400 }) }), NOW)).toEqual([]);
  });

  it('says what could not be brought up to this version as a delayed line, and not what was (0754, 0923)', () => {
    const carries = [
      { id: 'a', record: '0750', what: 'its base begun', at: NOW, carried: true },
      { id: 'b', record: '0753', what: 'its keys named', at: NOW, carried: false, why: 'the disk is full' },
      { id: 'c', record: '0753', what: 'its old file read', at: NOW, carried: true },
    ];
    const f = facts({ counted: { ...counted(), carries } });
    expect(healthLines(f, NOW)).toEqual([{ level: 'delayed', text: S.health.notCarried('its keys named', 'the disk is full') }]);
  });

  it('says a device keeping the whole history that answered wrongly or not at all for past versions let go of, and what could not come back (0756)', () => {
    const past = (p: Partial<NonNullable<WorkspaceHealthInfo['pastVersions']>>) => facts({ counted: { ...counted(), pastVersions: { fetched: true, letGo: { versions: 4, bytes: 9e6 }, checked: null, lacking: null, ...p } } });
    expect(healthLines(past({ checked: { at: NOW, asked: 2, wrong: 0, unanswered: 0 } }), NOW)).toEqual([]);
    const wrong = healthLines(past({ checked: { at: NOW, asked: 2, wrong: 1, unanswered: 1 } }), NOW);
    expect(wrong).toHaveLength(1);
    // Fetched again from another by itself (0995 step 5): delayed; failing only where they could not be had.
    expect(wrong[0]!.level).toBe('delayed');
    const unanswered = healthLines(past({ checked: { at: NOW, asked: 2, wrong: 0, unanswered: 2 } }), NOW);
    expect(unanswered).toHaveLength(1);
    expect(unanswered[0]!.level).toBe('delayed');
    const lacking = healthLines(past({ lacking: { at: NOW, versions: 3 } }), NOW);
    expect(lacking).toHaveLength(1);
    expect(lacking[0]!.level).toBe('failing');
    // Each said experimental, as letting past versions go is (0803).
    for (const l of [...wrong, ...unanswered, ...lacking]) expect(l.text.endsWith(S.health.pastExperimental)).toBe(true);
    // A host from before 0756 says nothing of them.
    expect(healthLines(facts(), NOW)).toEqual([]);
  });

  it('says no whole copy known as failing where a device relies on one, and where the whole history is kept only in the all-well line (0756, 0771)', () => {
    type Whole = NonNullable<WorkspaceHealthInfo['wholeCopies']>;
    const withWhole = (w: Whole) => facts({ counted: { ...counted(), wholeCopies: w } });
    const laptop = { name: 'Laptop', here: false, server: false, said: NOW };
    const here = { name: 'This one', here: true, server: false, said: null };
    // None known, failing only where a device let past versions go, relying on one (0771).
    expect(healthLines(withWhole({ relying: 1, devices: 2, known: [] }), NOW).map((l) => l.level)).toEqual(['failing']);
    expect(healthLines(withWhole({ relying: 0, devices: 2, known: [] }), NOW)).toEqual([]);
    // One whole copy others rely on is no warning: said in How it is kept (0876).
    expect(healthLines(withWhole({ relying: 0, devices: 3, known: [laptop] }), NOW)).toEqual([]);
    expect(healthLines(withWhole({ relying: 0, devices: 2, known: [here] }), NOW)).toEqual([]);
    expect(wholeKeptLine(withWhole({ relying: 0, devices: 2, known: [here] }))).toBe(S.health.wholeKept(S.health.thisDevice));
    expect(wholeKeptLine(withWhole({ relying: 0, devices: 3, known: [here, { ...laptop, server: true }] }))).toBe(S.health.wholeKept(`${S.health.thisDevice} and Laptop`));
    // One device alone: nothing to say of where its history is.
    expect(wholeKeptLine(withWhole({ relying: 0, devices: 1, known: [here] }))).toBeNull();
  });

  it('says a device not in step, its copy having no history in common with the workspace’s, and to update one on an older Kuraa (0846, 0962)', () => {
    const apart = (older: boolean, yours = false) => facts({ counted: { ...counted(), apart: [{ name: 'desk', person: 'Bo', server: false, older, yours }] } });
    const desk = S.devices.on('Bo', 'desk');
    expect(healthLines(apart(false), NOW)).toEqual([{ level: 'delayed', text: S.health.apart(desk) }]);
    // To update only where the device is this person's own (0995 step 7); another's updates it there.
    expect(healthLines(apart(true, true), NOW)).toEqual([{ level: 'delayed', text: S.health.apartOlder(desk) }]);
    expect(healthLines(apart(true), NOW)).toEqual([{ level: 'delayed', text: S.health.apartOlderOther(desk) }]);
    expect(S.health.apart(desk)).toContain(`Not in step with ${desk}: no history in common.`);
    expect(S.health.apartOlder(desk)).toContain('Update Kuraa there');
    expect(S.health.apartOlderOther(desk)).not.toContain('Update Kuraa there');
    // All in step, or a host from before: nothing.
    expect(healthLines(facts({ counted: { ...counted(), apart: [] } }), NOW)).toEqual([]);
  });

  it('says a workspace kept by your own devices alone, with no one else, no server and no personal backup (0862)', () => {
    const alone = { founded: true, admin: true, people: [{ id: 'a', role: 'owner' as const, name: 'Ada', devices: ['me', 'phone', 'desk'], you: true }] };
    expect(healthLines(facts({ peers: peers({ people: alone }) }), NOW)).toEqual([{ level: 'delayed', text: S.health.yoursAlone }]);
    // With Add a server… where this person adds servers (0924).
    expect(healthLines(facts({ peers: peers({ people: { ...alone, managesServers: true } }) }), NOW)).toEqual([{ level: 'delayed', text: S.health.yoursAlone, where: 'server' }]);
    // A server among its devices, a server of the workspace, or a personal backup keeps a copy elsewhere.
    expect(healthLines(facts({ peers: peers({ people: alone, devices: [device({ name: 'srv', server: true })] }) }), NOW)).toEqual([]);
    expect(healthLines(facts({ peers: peers({ people: { ...alone, servers: [{ key: 's', name: 'srv', devices: [], you: false }] } }) }), NOW)).toEqual([]);
    expect(healthLines(facts({ peers: peers({ people: alone }), backups: [{ kind: 'sync-git.git' } as HealthFacts['backups'][number]] }), NOW)).toEqual([]);
  });

  it('is seen by the owner and admins, and by anyone where there is no policy or no syncing', () => {
    expect(seesHealth(peers())).toBe(true);
    expect(seesHealth(peers({ people: { founded: true, admin: false, people: [] } }))).toBe(false);
    expect(seesHealth(peers({ people: { founded: false, admin: false, people: [] } }))).toBe(true);
    expect(seesHealth({ enabled: false, canInvite: true })).toBe(true);
    expect(seesHealth(peers({ removed: true }))).toBe(false);
    expect(seesHealth(null)).toBe(false);
  });

  it('says, quietly, each change to the workspace itself made from a server (0870), and nothing is wrong for it', () => {
    const at = Date.UTC(2026, 11, 17, 9, 30);
    const f = facts({ counted: { ...counted(), fromServers: [{ by: 'Bo', server: 'example.org', what: 'grant', at }, { by: 'Cy', server: 'example.org', what: 'something new', at }] } });
    const lines = fromServersLines(f);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('Bo, from example.org: gave someone a role');
    // A change this version has no words for: said by its name.
    expect(lines[1]).toContain('something new');
    expect(healthLines(f)).toEqual(healthLines(facts()));
    expect(fromServersLines(facts())).toEqual([]);
  });

  it('says damaged sealed copies not mended yet, once for all, since the first (0868)', () => {
    const sealedDamaged = [{ name: 'Bo', at: NOW }, { name: 'Cy', at: NOW - 60_000 }];
    const lines = healthLines(facts({ counted: { ...counted(), sealedDamaged } }), NOW);
    expect(lines.map((l) => l.level)).toEqual(['delayed']);
    expect(lines[0]!.text).toMatch(/^This device’s encrypted copy of work from Bo, Cy is damaged \(found .+\)\. It is replaced once a device with a good copy connects\.$/);
  });

  it('says older sealed copies kept until a newer one holds them, once for all (0868, step 7)', () => {
    const logsKept = [{ name: 'Bo', why: 'it is not read to its end yet' }, { name: 'Cy', why: 'another' }];
    const lines = healthLines(facts({ counted: { ...counted(), logsKept } }), NOW);
    expect(lines.map((l) => [l.level, l.text])).toEqual([['delayed', 'Older encrypted copies of work from Bo, Cy are still kept here (it is not read to its end yet). Nothing is lost.']]);
  });

  it('says a whole sealed copy missing a part: another’s read no further, delayed; this device’s own not sent, failing (0868 step 6, 0995 step 6)', () => {
    const sealedRefused = [
      { name: 'Bo', here: false, why: 'the tree 1234 is not here', at: NOW },
      { name: 'This Mac', here: true, why: 'the file 5678 is not here', at: NOW },
    ];
    const lines = healthLines(facts({ counted: { ...counted(), sealedRefused } }), NOW);
    expect(lines.map((l) => [l.level, l.text])).toEqual([
      ['failing', expect.stringContaining('This device could not send its history')],
      ['delayed', expect.stringContaining('Bo’s device sent its history with a part missing')],
    ]);
    expect(lines[1]!.text).toContain('the tree 1234 is not here');
  });

  it('says the same changes read differently since an update: who is in by name, else how many count otherwise (0.34.2)', () => {
    const reread = { at: NOW, from: '0.34.1', to: '0.34.2', joined: ['Mateo', 'Sam'], left: ['Archana'], roles: [], counts: 3, countsNoMore: 1 };
    const people = healthLines(facts({ counted: { ...counted(), reread } }), NOW).find((l) => l.text.includes('Since Kuraa was updated'))!;
    expect(people).toMatchObject({ level: 'delayed', where: 'people' });
    expect(people.text).toContain('Mateo and Sam now in; Archana now out');
    const ops = healthLines(facts({ counted: { ...counted(), reread: { ...reread, joined: [], left: [] } } }), NOW).find((l) => l.text.includes('Since Kuraa was updated'))!;
    expect(ops.text).toContain('4 changes to who may do what');
  });
});
