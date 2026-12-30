// What keeps a workspace from syncing as it should (0377): said only where something is wrong, and wrong for longer
// than a moment; other devices that are all off are not, unless a server, always on, is among them.
import { describe, expect, it } from 'vitest';
import type { PeersInfo, SyncTargetInfo } from '../src/api.js';
import type { SyncState, SyncStateService } from '@kuraa-writer/page-kit';
import { healthOf, syncStateOf, syncTrouble, troubleLinesOf, troubleOf } from '../src/syncTrouble.js';
import { S } from '../src/strings.js';

type Info = Extract<PeersInfo, { enabled: true }>;
type Device = Info['devices'][number];

const NOW = Date.parse('2026-12-04T12:00:00Z');
const MIN = 60_000;

const device = (d: Partial<Device> & { name: string }): Device => ({ key: d.name, person: null, online: true, through: [], otherVersion: false, ...d });
const peers = (devices: Device[], more: Partial<Info> = {}): Info => ({
  enabled: true,
  canInvite: true,
  device: { name: 'laptop', key: 'me', person: 'Ada' },
  network: { kind: 'open', tcp: null, lan: true },
  workspace: { id: 'w', forkedFrom: null },
  devices,
  noContactSince: devices.some((d) => d.online) ? null : NOW - 60 * MIN,
  ...more,
});
const target = (t: Partial<SyncTargetInfo> = {}): SyncTargetInfo & { kind: string } => ({ kind: 'sync-git.git', name: 'online-ada-notes', url: 'https://github.com/ada/notes', lastSync: null, error: null, busy: false, pending: 0, ...t });

describe('what keeps a workspace from syncing', () => {
  it('is nothing for one in step, or with no one else', () => {
    expect(syncTrouble(peers([device({ name: 'phone' })]), [target()], NOW)).toEqual([]);
    expect(syncTrouble({ enabled: false, canInvite: true }, [], NOW)).toEqual([]);
    expect(syncTrouble(null, [], NOW)).toEqual([]);
    // Saves on their way to the backup are not trouble.
    expect(syncTrouble(null, [target({ pending: 3, busy: true })], NOW)).toEqual([]);
  });

  it('says why a backup’s last sync failed, in its first line', () => {
    const [line] = syncTrouble(null, [target({ error: 'fatal: could not read from remote repository\nPlease make sure you have access' })], NOW);
    expect(line).toBe('Your personal backup did not sync: fatal: could not read from remote repository. Kuraa will try again. If this lasts, check Settings › Workspace › Personal backup.');
  });

  it('says it in plain words where the host leads with its own, or tells its kind', () => {
    const hint = 'github.com needs a token, and this computer has none. Add one in Settings › Workspace › Personal backup.';
    const [told] = syncTrouble(null, [target({ error: `${hint}\nfatal: could not read Username for 'https://github.com': terminal prompts disabled` })], NOW);
    expect(told).toBe(`Your personal backup did not sync: ${hint} Kuraa will try again.`);
    const [kind] = syncTrouble(null, [target({ error: "fatal: repository 'https://github.com/a/b/' not found", errorKind: 'remote-missing' })], NOW);
    expect(kind).toBe(S.syncTrouble.online(S.errors.remoteMissing));
  });

  it('says this device to be updated, once: red where no device that carries the work syncs with it, else yellow (0995)', () => {
    const lines = (ds: ReturnType<typeof device>[]) => troubleLinesOf(syncStateOf(peers(ds), [], NOW), NOW, new Set());
    const newer = 'desk runs a newer Kuraa. Update Kuraa here to sync with it.';
    // A server on this Kuraa still carries the work: delayed. Another device on an older Kuraa is not said.
    expect(lines([device({ name: 'phone', person: 'Ada', kuraa: 'older' }), device({ name: 'desk', kuraa: 'newer' }), device({ name: 'desk', kuraa: 'newer' }), device({ name: 'sync.example.org', server: true })])).toEqual([{ level: 'delayed', text: newer }]);
    // No server, and no other device on this Kuraa: cut off.
    expect(lines([device({ name: 'desk', kuraa: 'newer' }), device({ name: 'phone', kuraa: 'older' })])).toEqual([{ level: 'failing', text: newer }]);
    // Another device on this Kuraa, no server: delayed.
    expect(lines([device({ name: 'desk', kuraa: 'newer' }), device({ name: 'phone' })])).toEqual([{ level: 'delayed', text: newer }]);
  });

  it('says servers on an older Kuraa only where no server syncs with this device: red, whose to update said (0995)', () => {
    const one = device({ name: 'one.example.org', server: true, kuraa: 'older' });
    const two = device({ name: 'two.example.org', server: true, kuraa: 'older' });
    const lines = (ds: ReturnType<typeof device>[], yours: string[]) => troubleLinesOf(syncStateOf(peers(ds), [], NOW), NOW, new Set(yours));
    // One server still on this Kuraa: work still goes through it.
    expect(lines([one, device({ name: 'three.example.org', server: true })], [one.key])).toEqual([]);
    expect(lines([one, two], [one.key])).toEqual([
      { level: 'failing', text: 'Your server one.example.org runs an older Kuraa, so this device can’t sync with it. Update it in Settings › You › Your servers.', yourServer: one.key },
      { level: 'failing', text: 'The server two.example.org runs an older Kuraa. This device can’t sync with it until whoever runs it updates it.' },
    ]);
    // One older, one newer: none syncs with this one; the newer says to update here, red.
    expect(lines([one, device({ name: 'new.example.org', server: true, kuraa: 'newer' })], []).map((l) => l.level)).toEqual(['failing', 'failing']);
  });

  it('says a server long behind, not one a moment behind, and one out of space: what to do to whoever runs it, whose it is to others (0995)', () => {
    const lines = (ds: ReturnType<typeof device>[], yours: string[] = []) => troubleLinesOf(syncStateOf(peers(ds), [], NOW), NOW, new Set(yours));
    const behind = (since: number) => device({ name: 'srv', server: true, holdsMine: false, behindSince: since });
    expect(lines([behind(NOW - 2 * MIN)])).toEqual([]);
    expect(lines([behind(NOW - 20 * MIN)])).toEqual([{ level: 'delayed', text: expect.stringMatching(/^The server srv has been missing some of your work since .*\. Kuraa keeps sending it\. If this lasts, tell whoever runs it\.$/) }]);
    expect(lines([behind(NOW - 20 * MIN)], ['srv'])).toEqual([{ level: 'delayed', text: expect.stringMatching(/^Your server srv has been missing some of your work since .*\. Check that it is running and up to date in Settings › You › Your servers\.$/), yourServer: 'srv' }]);
    const full = device({ name: 'srv', server: true, health: { freeBytes: 1, lastFetch: null, lowOnSpace: true } });
    expect(lines([full])).toEqual([{ level: 'failing', text: 'The server srv has stopped taking in work: its disk is nearly full. Whoever runs it has to free space on it.' }]);
    expect(lines([full], ['srv'])).toEqual([{ level: 'failing', text: 'Your server srv has stopped taking in work: its disk is nearly full. Free space on the computer it runs on. Settings › You › Your servers shows what it keeps.', yourServer: 'srv' }]);
  });

  it('says nothing of devices that are all off, unless a server is among them, or this computer is offline', () => {
    expect(syncTrouble(peers([device({ name: 'desk', online: false })]), [], NOW)).toEqual([]);
    expect(syncTrouble(peers([device({ name: 'srv', online: false, server: true })]), [], NOW)).toEqual([expect.stringMatching(/^No server or other device has connected since .*\. Check that this computer can reach the server\. If it can, ask an admin whether this device is still in the workspace\.$/)]);
    // Not for a moment: a server restarting.
    expect(syncTrouble(peers([device({ name: 'srv', online: false, server: true })], { noContactSince: NOW - 5 * MIN }), [], NOW)).toEqual([]);
    // Offline is not trouble (0662): the light is grey, and neither the server away nor a backup's error is said then.
    const offline = { network: { kind: 'unreachable' as const, tcp: null, lan: false } };
    expect(syncTrouble(peers([device({ name: 'desk', online: false })], offline), [], NOW)).toEqual([]);
    expect(syncTrouble(peers([device({ name: 'srv', online: false, server: true })], offline), [target({ error: 'fatal: unable to access' })], NOW)).toEqual([]);
  });

  it('says work shared with you that has waited a while for its key, not for a moment (0777)', () => {
    expect(syncTrouble(peers([device({ name: 'srv', server: true })], { keyAwaitedSince: NOW - 2 * MIN }), [], NOW)).toEqual([]);
    expect(syncTrouble(peers([device({ name: 'srv', server: true })], { keyAwaitedSince: NOW - 20 * MIN }), [], NOW)).toEqual([S.syncTrouble.keyAwaited]);
    expect(healthOf(syncStateOf(peers([device({ name: 'srv', server: true })], { keyAwaitedSince: NOW - 20 * MIN }), []), NOW)).toBe('delayed');
    // Waiting for your own key (1041): said at once, with what gives it.
    expect(syncTrouble(peers([device({ name: 'srv', server: true })], { ownKeyAwaited: true }), [], NOW)).toEqual([S.syncTrouble.ownKeyAwaited]);
    // Your own key still to be named (1041): what does it, here or where your identity is kept.
    expect(syncTrouble(peers([device({ name: 'srv', server: true })], { ownKeyOwed: 'here' }), [], NOW)).toEqual([S.syncTrouble.ownKeyOwedHere]);
    expect(syncTrouble(peers([device({ name: 'srv', server: true })], { ownKeyOwed: 'elsewhere' }), [], NOW)).toEqual([S.syncTrouble.ownKeyOwedElsewhere]);
  });

  it('says work held back for part of the policy once it has waited a while with someone to ask (0899, R2)', () => {
    const waits = (since: number | null) => ({ policyWaits: [{ what: 'main', from: 'phone', since }] });
    expect(syncTrouble(peers([device({ name: 'srv', server: true })], waits(null)), [], NOW)).toEqual([]);
    expect(syncTrouble(peers([device({ name: 'srv', server: true })], waits(NOW - 2 * MIN)), [], NOW)).toEqual([]);
    const said = syncTrouble(peers([device({ name: 'srv', server: true })], waits(NOW - 20 * MIN)), [], NOW);
    expect(said).toHaveLength(1);
    expect(said[0]).toContain('Work from phone on main has been waiting since');
    expect(healthOf(syncStateOf(peers([device({ name: 'srv', server: true })], waits(NOW - 20 * MIN)), []), NOW)).toBe('delayed');
  });

  it('says a device removed, and nothing of its devices then', () => {
    expect(syncTrouble(peers([device({ name: 'desk', kuraa: 'newer' })], { removed: true }), [], NOW)).toEqual([S.syncTrouble.removed]);
  });
});

describe('how its syncing stands, as the light shows it (0662)', () => {
  const health = (p: PeersInfo | null, t: (SyncTargetInfo & { kind: string })[] = []) => healthOf(syncStateOf(p, t), NOW);
  it('is none where there is nothing to sync with', () => {
    expect(health(null)).toBeNull();
    expect(health({ enabled: false, canInvite: true })).toBeNull();
    expect(health(peers([]))).toBeNull();
  });
  it('is good while all is well, devices merely off included', () => {
    expect(health(peers([device({ name: 'phone' })]))).toBe('good');
    expect(health(peers([device({ name: 'desk', online: false })]))).toBe('good');
    expect(health(null, [target({ pending: 2, busy: true })])).toBe('good');
  });
  it('is offline while this computer is, whatever else stands', () => {
    expect(health(peers([device({ name: 'srv', online: false, server: true })], { network: { kind: 'unreachable', tcp: null, lan: false } }), [target({ error: 'fatal: no' })])).toBe('offline');
  });
  it('is delayed for a server long behind or none reached, failing for what stops syncing', () => {
    expect(health(peers([device({ name: 'srv', server: true, holdsMine: false, behindSince: NOW - 20 * MIN })]))).toBe('delayed');
    expect(health(peers([device({ name: 'srv', online: false, server: true })]))).toBe('delayed');
    expect(health(null, [target({ error: 'fatal: no' })])).toBe('failing');
    // This one to be updated, cut off (no other device on this Kuraa): failing (0995). Another device to be updated: not said here.
    expect(health(peers([device({ name: 'desk', kuraa: 'newer' })]))).toBe('failing');
    expect(health(peers([device({ name: 'desk', kuraa: 'older' })]))).toBe('good');
    expect(health(peers([device({ name: 'srv', server: true, health: { freeBytes: 1, lastFetch: null, lowOnSpace: true } })]))).toBe('failing');
    expect(health(peers([], { removed: true }))).toBe('failing');
    // Each line says its own level: a failing one among delayed ones makes it red.
    expect(troubleLinesOf(syncStateOf(peers([device({ name: 'srv', server: true, holdsMine: false, behindSince: NOW - 20 * MIN }), device({ name: 'desk', kuraa: 'newer' }), device({ name: 'big', server: true, health: { freeBytes: 1, lastFetch: null, lowOnSpace: true } })]), []), NOW).map((t) => t.level)).toEqual(['delayed', 'delayed', 'failing']);
  });
});

describe('how a workspace syncs, as facts (0417 §6: kuraa.sync-state)', () => {
  it('gives each other device and online copy as up to date, behind or failing, and why', () => {
    const state = syncStateOf(peers([
      device({ name: 'phone', person: 'Ada', online: false, lastSeen: NOW - 5 * MIN }),
      device({ name: 'srv', server: true, holdsMine: false, behindSince: NOW - 20 * MIN }),
      device({ name: 'desk', kuraa: 'newer' }),
      device({ name: 'tablet' }),
    ]), [target({ error: 'fatal: no\nmore' }), target({ name: 'second', pending: 2 })]);
    expect(state.removed).toBe(false);
    expect(state.standings.map((s) => [s.kind, s.name, s.level, s.why?.reason ?? null])).toEqual([
      ['online', 'online-ada-notes', 'failing', 'error'],
      ['online', 'second', 'behind', 'sending'],
      ['device', 'phone', 'behind', 'away'],
      ['device', 'srv', 'behind', 'lacks-yours'],
      ['device', 'desk', 'failing', 'newer-kuraa'],
      ['device', 'tablet', 'up-to-date', null],
    ]);
    expect(state.standings[0]!.why).toEqual({ reason: 'error', detail: 'fatal: no' });
    expect(state.standings[2]).toMatchObject({ person: 'Ada', since: NOW - 5 * MIN, connected: false });
  });

  it('is what the light reads: its words from the service alone, as any surface could say them', () => {
    let now: SyncState | null = null;
    const service: SyncStateService = { now: () => now, onChange: () => () => undefined };
    expect(troubleOf(service.now(), NOW)).toEqual([]);
    now = {
      removed: false, offline: false, noContactSince: null,
      standings: [
        { kind: 'device', id: 'srv', name: 'srv', server: true, connected: true, level: 'failing', why: { reason: 'full' } },
        { kind: 'online', id: 'backup:b', name: 'Personal backup', level: 'failing', why: { reason: 'error', detail: 'denied' } },
      ],
    };
    expect(troubleOf(service.now(), NOW)).toEqual([
      'Your personal backup did not sync: denied. Kuraa will try again. If this lasts, check Settings › Workspace › Personal backup.',
      S.syncTrouble.serverFull('srv'),
    ]);
    now = { removed: true, offline: false, noContactSince: null, standings: [] };
    expect(troubleOf(service.now(), NOW)).toEqual([S.syncTrouble.removed]);
  });
});

describe('a backup failure tried again before it is said to fail (0782)', () => {
  const unreached = { error: 'fatal: unable to access: Could not resolve host: github.com', errorKind: 'remote-unreachable' };
  const lightOf = (t: Partial<SyncTargetInfo>) => healthOf(syncStateOf(null, [target(t)], NOW), NOW);
  it('is yellow while one that may pass is tried again: the site not reached, or of no kind known', () => {
    expect(lightOf({ ...unreached, failingSince: NOW - MIN, failures: 1 })).toBe('delayed');
    expect(lightOf({ error: 'error: RPC failed; HTTP 502', failingSince: NOW - 2 * MIN, failures: 2 })).toBe('delayed');
    const [line] = syncTrouble(null, [target({ ...unreached, failingSince: NOW - MIN, failures: 1 })], NOW);
    expect(line).toMatch(/^Your personal backup did not sync\. Trying again: /);
  });
  it('is red once it has lasted ten minutes over two tries', () => {
    expect(lightOf({ ...unreached, failingSince: NOW - 11 * MIN, failures: 1 })).toBe('delayed');
    expect(lightOf({ ...unreached, failingSince: NOW - 11 * MIN, failures: 3 })).toBe('failing');
  });
  it('is red at once where someone must act: a sign-in refused, the copy not found', () => {
    expect(lightOf({ error: 'fatal: Authentication failed', errorKind: 'remote-auth', failingSince: NOW, failures: 1 })).toBe('failing');
    expect(lightOf({ error: "fatal: repository 'x' not found", errorKind: 'remote-missing', failingSince: NOW, failures: 1 })).toBe('failing');
  });
  it('is red as before where the host does not say since when', () => {
    expect(lightOf(unreached)).toBe('failing');
  });
});
