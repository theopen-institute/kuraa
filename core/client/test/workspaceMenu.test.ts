// The workspaces' menu (0087, 0101): each workspace syncs by itself, so none has a sync icon to press (0377); one kept
// from syncing as it should has a warning, saying what when pointed at. Only the workspaces on this device (0880):
// those on your other devices are Settings › You's to offer.
import { describe, expect, it } from 'vitest';
import { workspaceMenuItems, type WorkspaceMenuActions } from '../src/workspaceMenu.js';
import type { HubWorkspace, JoinStatus } from '../src/api.js';
import { connectionInfo, syncLines, waitingWords } from '../src/navigation.js';

const workspaces = [
  { id: 'a', name: 'Thesis', path: '/a', peers: true },
  { id: 'b', name: 'Fieldwork', path: '/b', peers: true },
  { id: 'c', name: 'Notes', path: '/c', peers: false },
  { id: 'd', name: 'Broken', path: '/d', peers: true, error: 'its folder is gone' },
];

function menu(pressed: string[] = [], o: { canAdd?: boolean } = {}) {
  const act: WorkspaceMenuActions = { switch: () => undefined, add: () => undefined, trouble: (id) => pressed.push(id) };
  return workspaceMenuItems({
    workspaces,
    current: 'a',
    name: 'Thesis',
    canAdd: o.canAdd ?? true,
    trouble: {
      a: ['Personal backup: the last sync did not go through (no network). It is tried again by itself.'],
      b: ['Ada’s phone runs a newer Kuraa. Update Kuraa here to sync with it.'],
      d: ['never said: it cannot open'],
    },
    level: { b: 'delayed' },
  }, act);
}

describe('the workspaces menu', () => {
  it('lists a join cut short and gone on with after the workspaces, greyed, saying what it waits for (1040)', () => {
    const act: WorkspaceMenuActions = { switch: () => undefined, add: () => undefined, trouble: () => undefined };
    const items = workspaceMenuItems({
      workspaces: [{ id: 'a', name: 'Thesis', peers: true }],
      joining: [{ from: 'Ada’s Mac', waits: 'No device that can let you in was online.' }, { waits: 'Looking for a device that can let you in.' }],
      current: 'a', name: 'Thesis', canAdd: true, trouble: {},
    }, act);
    expect(items.map((i) => i.label)).toEqual(['Thesis', 'Workspace from Ada’s Mac', 'Workspace from a link', 'Add a workspace…']);
    expect(items[1]).toMatchObject({ pending: true, status: { icon: 'syncing', label: 'Joining again… No device that can let you in was online.' } });
    expect(items[2]).toMatchObject({ pending: true, status: { label: 'Joining again… Looking for a device that can let you in.' } });
  });
  it('greys one copied here, its name alone, a turning sync icon saying how it goes (0562, 0534)', () => {
    const act: WorkspaceMenuActions = { switch: () => undefined, add: () => undefined, trouble: () => undefined };
    const item = (copy?: JoinStatus, opening = true) => workspaceMenuItems({
      workspaces: [{ id: 'ipq', name: 'IPQ', peers: true, opening, ...(copy ? { copy } : {}) }],
      current: null, name: '', canAdd: true, trouble: {},
    }, act)[0]!;
    const copying = (copy?: JoinStatus) => {
      const i = item(copy);
      expect(i.label).toBe('IPQ');
      expect(i.pending).toBe(true);
      expect(i.disabled).toBeFalsy();
      expect(i.status).toMatchObject({ icon: 'syncing', testid: 'workspace-pending:ipq' });
      return i.status!.label;
    };
    expect(copying({ step: 'looking', slowNetwork: false })).toBe('Finding your other device…');
    expect(copying({ step: 'letting-in', slowNetwork: false })).toBe('Connecting…');
    expect(copying({ step: 'copying', slowNetwork: false, from: 'Laptop' })).toBe('Downloading…');
    expect(copying({ step: 'copying', slowNetwork: false, copied: 'Receiving objects:  45% (450/1000), 12.30 MiB | 1.20 MiB/s' })).toBe('Downloading 45%, 12.30 MiB…');
    expect(copying({ step: 'copying', slowNetwork: false, copied: 'Receiving objects: 7% (3.2 MiB)' })).toBe('Downloading 7%, 3.2 MiB…');
    expect(copying({ step: 'copying', slowNetwork: false, copied: 'Resolving deltas:  80% (8/10)' })).toBe('Downloading resolving deltas 80%…');
    expect(copying({ step: 'opening', slowNetwork: false })).toBe('Opening…');
    // Open, or merely opening as the host starts (0917): neither greyed nor marked.
    for (const opening of [false, true]) {
      expect(item(undefined, opening)).not.toHaveProperty('pending');
      expect(item(undefined, opening)).not.toHaveProperty('status');
    }
  });

  it('greys a copy waiting for its history, saying what for, and says it under the workspace’s name (0846, the trial of 0868)', () => {
    const act: WorkspaceMenuActions = { switch: () => undefined, add: () => undefined, trouble: () => undefined };
    const row = (waits?: HubWorkspace['waits']) => workspaceMenuItems({
      workspaces: [{ id: 'at', name: 'App Testing', peers: true, awaiting: true, ...(waits ? { waits } : {}) }],
      current: 'at', name: 'App Testing', canAdd: true, trouble: {},
    }, act)[0]!;
    const i = row({ why: 'policy', from: ['Ada’s Mac', 'Ada’s phone'] });
    expect(i.label).toBe('App Testing');
    expect(i.pending).toBe(true);
    expect(i.status).toMatchObject({ icon: 'syncing', testid: 'workspace-pending:at' });
    expect(i.status!.label).toBe('Still being copied. Waiting for Ada’s Mac or Ada’s phone to have Kuraa open.');
    expect(row({ why: 'room' }).status!.label).toMatch(/almost out of space/);
    expect(row({ why: 'arriving' }).status!.label).toMatch(/coming in/);
    // Not said why (a host from before): waiting for a device.
    expect(row().status!.label).toMatch(/another of its devices to have Kuraa open/);
    // Under its name: a heading and a line, while it waits, and nothing once it has come.
    const waiting = waitingWords({ why: 'devices' });
    expect(waiting).toEqual({ heading: 'Still being copied', line: 'Waiting for another of its devices to have Kuraa open.' });
    const link = { reachable: true, devices: { online: 0, total: 2 }, online: null, trouble: [] };
    expect(connectionInfo(null, false, link, waiting).waiting).toEqual(waiting);
    expect(connectionInfo(null, false, link)).not.toHaveProperty('waiting');
    // Its sealed history all here, its key not given it yet (0961): said so, not "All here. Opening…".
    const all = { came: 480, of: 480, quiet: 60_000 };
    expect(waitingWords({ why: 'key', came: all })).toMatchObject({ heading: 'Still being copied', line: 'Here, but locked. It opens once another of its devices has Kuraa open.' });
    expect(row({ why: 'key', came: all }).pending).toBe(true);
    // Carried here sealed, by a server that never reads it (0757, 0961): not greyed as waiting, said after its name.
    const sealed = row({ why: 'sealed' });
    expect(sealed.label).toBe('App Testing (end-to-end encrypted)');
    expect(sealed).not.toHaveProperty('pending');
    expect(sealed).not.toHaveProperty('status');
    expect(waitingWords({ why: 'sealed' })).toEqual({ heading: 'End-to-end encrypted', line: 'This server can’t read it. Open it on a member’s own device.' });
  });

  it('shows how far a first copy has come, a bar with its words, and says when nothing has come for a while (0927)', () => {
    const act: WorkspaceMenuActions = { switch: () => undefined, add: () => undefined, trouble: () => undefined };
    const MB = 1024 ** 2;
    const row = (waits: HubWorkspace['waits']) => workspaceMenuItems({
      workspaces: [{ id: 'at', name: 'App Testing', peers: true, awaiting: true, waits }],
      current: 'at', name: 'App Testing', canAdd: true, trouble: {},
    }, act)[0]!;
    // Coming in: the bar and its words, under the name and in the band, and what it waits for.
    const coming = { why: 'arriving' as const, came: { came: 120 * MB, of: 480 * MB, quiet: 2_000 } };
    expect(waitingWords(coming)).toEqual({ heading: 'Still being copied', line: 'Its history is coming in.', bar: { part: 0.25, words: '120 of 480 MB' } });
    expect(row(coming).progress).toEqual({ part: 0.25, words: '120 of 480 MB', testid: 'workspace-progress:at' });
    expect(row(coming).status!.label).toBe('Still being copied. 120 of 480 MB. Its history is coming in.');
    // Nothing come for a while, connected: said, the bar kept.
    expect(waitingWords({ ...coming, came: { ...coming.came, quiet: 29_000 } }).line).toMatch(/coming in/);
    expect(waitingWords({ ...coming, came: { ...coming.came, quiet: 30_000 } }).line).toBe('Nothing has arrived for half a minute. It carries on by itself.');
    expect(waitingWords({ ...coming, came: { ...coming.came, quiet: 5 * 60_000 } }).line).toMatch(/^Nothing has arrived for 5 minutes\./);
    // No device online: that said, not a stall; how far it came kept.
    const off = waitingWords({ why: 'devices', came: { ...coming.came, quiet: 10 * 60_000 } });
    expect(off.line).toMatch(/another of its devices to have Kuraa open/);
    expect(off.bar?.words).toBe('120 of 480 MB');
    // Almost all: not said to be all until it is; then, that it is being opened.
    expect(waitingWords({ why: 'arriving', came: { came: 480 * MB - 1, of: 480 * MB, quiet: 60_000 } })).toMatchObject({ bar: { words: '479 of 480 MB' }, line: expect.stringMatching(/^Nothing has arrived/) });
    expect(waitingWords({ why: 'arriving', came: { came: 480 * MB, of: 480 * MB, quiet: 60_000 } })).toMatchObject({ bar: { part: 1, words: '480 of 480 MB' }, line: 'All here. Opening…' });
    // In the whole's unit, tenths under ten of it.
    expect(waitingWords({ why: 'arriving', came: { came: 0.45 * 1024 ** 3, of: 1.5 * 1024 ** 3, quiet: 0 } }).bar?.words).toBe('0.4 of 1.5 GB');
    expect(waitingWords({ why: 'arriving', came: { came: 0, of: 600 * 1024, quiet: 0 } }).bar?.words).toBe('0 of 600 KB');
    // Nothing counted yet (a host from before, or none of its fetches has said what there is): no bar.
    expect(waitingWords({ why: 'arriving' })).not.toHaveProperty('bar');
    expect(row({ why: 'arriving' })).not.toHaveProperty('progress');
  });

  it('marks the row of each workspace kept from syncing, red or yellow as its light (0662), and no other (0377)', () => {
    const items = menu();
    expect(items[0]!.icons?.map((i) => [i.icon, i.testid])).toEqual([['sync-failing', 'workspace-trouble']]);
    expect(items[1]!.icons?.map((i) => [i.icon, i.testid])).toEqual([['sync-delayed', 'workspace-trouble:b']]);
    // In step: none; one that cannot open: none either (it says why in its name).
    expect(items[2]!.icons).toBeUndefined();
    expect(items[3]!.icons).toBeUndefined();
  });

  it('says what keeps it when pointed at, and what pressing does', () => {
    const items = menu();
    expect(items[0]!.icons![0]!.label).toBe('Personal backup: the last sync did not go through (no network). It is tried again by itself.\nClick to try again and see more.');
    expect(items[1]!.icons![0]!.label).toBe('Ada’s phone runs a newer Kuraa. Update Kuraa here to sync with it.\nClick to open it.');
  });

  it('gives the pressed warning its workspace, open or not', () => {
    const pressed: string[] = [];
    const items = menu(pressed);
    items[1]!.icons![0]!.run();
    items[0]!.icons![0]!.run();
    expect(pressed).toEqual(['b', 'a']);
  });

  it('lists the workspaces here alone, Add a workspace… right below them in the same group (0500), and none of yours on your other devices (0880)', () => {
    const items = menu();
    expect(items.map((i) => i.testid)).toEqual(['workspace:a', 'workspace:b', 'workspace:c', 'workspace:d', 'workspace-add']);
    expect(items[4]!.divided).toBeFalsy();
    expect(menu([], { canAdd: false }).map((i) => i.testid)).toEqual(['workspace:a', 'workspace:b', 'workspace:c', 'workspace:d']);
  });

  it('shows each workspace’s key beside it (0532), and none beside one that has none', () => {
    const items = workspaceMenuItems({ workspaces, current: 'a', name: 'Thesis', canAdd: false, trouble: {}, keyOf: (w) => (w.id === 'b' ? 'Mod-2' : null) }, {
      switch: () => undefined, add: () => undefined, trouble: () => undefined,
    });
    expect(items.map((i) => i.keys ?? null)).toEqual([null, 'Mod-2', null, null]);
  });
});

describe('how a workspace syncs, in words', () => {
  it('is its devices, then its online copy, then what keeps it from syncing', () => {
    expect(syncLines({ reachable: true, devices: { online: 1, total: 2 }, online: { pending: 2, busy: false, failed: null }, trouble: [] }))
      .toEqual(['Syncing with 1 of 2 devices', 'Personal backup: 2 saves not there yet']);
    expect(syncLines({ reachable: true, devices: null, online: null, trouble: [] })).toEqual(['Not shared with other devices']);
    expect(syncLines({ reachable: false, devices: null, online: null, trouble: [] })).toEqual([]);
    // A backup that failed is said with why, once, among what keeps it.
    expect(syncLines({ reachable: true, devices: null, online: { pending: 1, busy: false, failed: 'git-online' }, trouble: ['why'] }))
      .toEqual(['Not shared with other devices', 'why']);
  });
});
