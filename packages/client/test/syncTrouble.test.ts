// What keeps a workspace from syncing as it should (0377): said only where something is wrong, and wrong for longer
// than a moment; other devices that are all off are not, unless a server, always on, is among them.
import { describe, expect, it } from 'vitest';
import type { PeersInfo, SyncTargetInfo } from '../src/api.js';
import type { SyncState, SyncStateService } from '@kuraa-writer/page-kit';
import { syncStateOf, syncTrouble, troubleOf } from '../src/syncTrouble.js';
import { S } from '../src/strings.js';

type Info = Extract<PeersInfo, { enabled: true }>;
type Device = Info['devices'][number];

const NOW = Date.parse('2026-12-04T12:00:00Z');
const MIN = 60_000;

const device = (d: Partial<Device> & { name: string }): Device => ({ key: d.name, person: null, online: true, through: [], related: false, otherVersion: false, ...d });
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
    expect(line).toBe('Personal backup: the last sync did not go through. fatal: could not read from remote repository. It is tried again by itself.');
  });

  it('says it in plain words where the host leads with its own, or tells its kind', () => {
    const hint = 'github.com asks for a sign-in, and this computer has no token for it: give one here (Settings › Components › You, Personal backup).';
    const [told] = syncTrouble(null, [target({ error: `${hint}\nfatal: could not read Username for 'https://github.com': terminal prompts disabled` })], NOW);
    expect(told).toBe(`Personal backup: the last sync did not go through. ${hint} It is tried again by itself.`);
    const [kind] = syncTrouble(null, [target({ error: "fatal: repository 'https://github.com/a/b/' not found", errorKind: 'remote-missing' })], NOW);
    expect(kind).toBe(`Personal backup: the last sync did not go through. ${S.errors.remoteMissing} It is tried again by itself.`);
  });

  it('says a device on a Kuraa it does not sync with, once', () => {
    const ds = [device({ name: 'phone', person: 'Ada', kuraa: 'older' }), device({ name: 'desk', kuraa: 'newer' }), device({ name: 'desk', kuraa: 'newer' })];
    expect(syncTrouble(peers(ds), [], NOW)).toEqual([
      expect.stringMatching(/^Ada.*phone.* runs an older Kuraa/),
      'desk runs a newer Kuraa: the two do not sync until this one is updated.',
    ]);
  });

  it('says a server long behind, not one a moment behind, and one out of space', () => {
    expect(syncTrouble(peers([device({ name: 'srv', server: true, holdsMine: false, behindSince: NOW - 2 * MIN })]), [], NOW)).toEqual([]);
    expect(syncTrouble(peers([device({ name: 'srv', server: true, holdsMine: false, behindSince: NOW - 20 * MIN })]), [], NOW)).toEqual([expect.stringMatching(/^The server srv has not taken in your work since /)]);
    expect(syncTrouble(peers([device({ name: 'srv', server: true, health: { freeBytes: 1, lastFetch: null, lowOnSpace: true } })]), [], NOW)).toEqual(['The server srv has stopped taking in work: its disk is nearly full.']);
  });

  it('says nothing of devices that are all off, unless a server is among them, or this computer is offline', () => {
    expect(syncTrouble(peers([device({ name: 'desk', online: false })]), [], NOW)).toEqual([]);
    expect(syncTrouble(peers([device({ name: 'srv', online: false, server: true })]), [], NOW)).toEqual([expect.stringMatching(/^No server or other device has connected since /)]);
    // Not for a moment: a server restarting.
    expect(syncTrouble(peers([device({ name: 'srv', online: false, server: true })], { noContactSince: NOW - 5 * MIN }), [], NOW)).toEqual([]);
    expect(syncTrouble(peers([device({ name: 'desk', online: false })], { network: { kind: 'unreachable', tcp: null, lan: false } }), [], NOW)).toEqual(['This computer is offline: your work syncs once it is back online.']);
  });

  it('says a device removed, and nothing of its devices then', () => {
    expect(syncTrouble(peers([device({ name: 'desk', kuraa: 'newer' })], { removed: true }), [], NOW)).toEqual(['This device was removed from the workspace, so it no longer syncs with the others.']);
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

  it('is what the warning triangle reads: its words from the service alone, as any surface could say them', () => {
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
      'Personal backup: the last sync did not go through. denied. It is tried again by itself.',
      'The server srv has stopped taking in work: its disk is nearly full.',
    ]);
    now = { removed: true, offline: false, noContactSince: null, standings: [] };
    expect(troubleOf(service.now(), NOW)).toEqual(['This device was removed from the workspace, so it no longer syncs with the others.']);
  });
});
