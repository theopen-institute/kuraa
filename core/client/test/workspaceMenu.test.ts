// The workspaces' menu (0087, 0101): each workspace syncs by itself, so none has a sync icon to press (0377); one kept
// from syncing as it should has a warning, saying what when pointed at.
import { describe, expect, it } from 'vitest';
import { workspaceMenuItems, type WorkspaceMenuActions } from '../src/workspaceMenu.js';
import type { JoinStatus, YourWorkspace, YoursNow } from '../src/api.js';
import { syncLines } from '../src/navigation.js';

const NOW = Date.parse('2026-12-07T12:00:00Z');
const HOUR = 3_600_000;

const workspaces = [
  { id: 'a', name: 'Thesis', path: '/a', peers: true },
  { id: 'b', name: 'Fieldwork', path: '/b', peers: true },
  { id: 'c', name: 'Notes', path: '/c', peers: false },
  { id: 'd', name: 'Broken', path: '/d', peers: true, error: 'its folder is gone' },
];

function menu(pressed: string[] = [], o: { elsewhere?: YourWorkspace[]; elsewhereNote?: string; computers?: YoursNow['computers']; canAdd?: boolean; opened?: string[] } = {}) {
  const act: WorkspaceMenuActions = { switch: () => undefined, add: () => undefined, trouble: (id) => pressed.push(id), openHere: (w) => o.opened?.push(w.id) };
  return workspaceMenuItems({
    workspaces,
    current: 'a',
    name: 'Thesis',
    canAdd: o.canAdd ?? true,
    ...(o.elsewhere ? { elsewhere: o.elsewhere } : {}),
    ...(o.elsewhereNote ? { elsewhereNote: o.elsewhereNote } : {}),
    ...(o.computers ? { computers: o.computers } : {}),
    trouble: {
      a: ['Personal backup: the last sync did not go through (no network). It is tried again by itself.'],
      b: ['Ada’s phone runs an older Kuraa: the two do not sync until it is updated.'],
      d: ['never said: it cannot open'],
    },
    level: { b: 'delayed' },
  }, act, NOW);
}

describe('the workspaces menu', () => {
  it('greys one opening or copied here, its name alone, a turning sync icon saying how it goes (0562, 0534)', () => {
    const act: WorkspaceMenuActions = { switch: () => undefined, add: () => undefined, trouble: () => undefined, openHere: () => undefined };
    const item = (copy?: JoinStatus, opening = true) => workspaceMenuItems({
      workspaces: [{ id: 'ipq', name: 'IPQ', peers: true, opening, ...(copy ? { copy } : {}) }],
      current: null, name: '', canAdd: true, trouble: {},
    }, act, NOW)[0]!;
    const copying = (copy?: JoinStatus) => {
      const i = item(copy);
      expect(i.label).toBe('IPQ');
      expect(i.pending).toBe(true);
      expect(i.disabled).toBeFalsy();
      expect(i.status).toMatchObject({ icon: 'syncing', testid: 'workspace-pending:ipq' });
      return i.status!.label;
    };
    expect(copying()).toBe('Opening…');
    expect(copying({ step: 'looking', slowNetwork: false })).toBe('Finding your other device…');
    expect(copying({ step: 'letting-in', slowNetwork: false })).toBe('Connecting…');
    expect(copying({ step: 'copying', slowNetwork: false, from: 'Laptop' })).toBe('Downloading…');
    expect(copying({ step: 'copying', slowNetwork: false, copied: 'Receiving objects:  45% (450/1000), 12.30 MiB | 1.20 MiB/s' })).toBe('Downloading 45%, 12.30 MiB…');
    expect(copying({ step: 'copying', slowNetwork: false, copied: 'Receiving objects: 7% (3.2 MiB)' })).toBe('Downloading 7%, 3.2 MiB…');
    expect(copying({ step: 'copying', slowNetwork: false, copied: 'Resolving deltas:  80% (8/10)' })).toBe('Downloading resolving deltas 80%…');
    expect(copying({ step: 'opening', slowNetwork: false })).toBe('Opening…');
    // Open: neither greyed nor marked.
    expect(item(undefined, false)).not.toHaveProperty('pending');
    expect(item(undefined, false)).not.toHaveProperty('status');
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
    expect(items[1]!.icons![0]!.label).toBe('Ada’s phone runs an older Kuraa: the two do not sync until it is updated.\nClick to open it.');
  });

  it('gives the pressed warning its workspace, open or not', () => {
    const pressed: string[] = [];
    const items = menu(pressed);
    items[1]!.icons![0]!.run();
    items[0]!.icons![0]!.run();
    expect(pressed).toEqual(['b', 'a']);
  });

  it('offers, below them in the same group (0500: no divider), your workspaces on your other computers (0376), by name in grey italics (0496), each copied here when chosen; none where nothing may be added', () => {
    const opened: string[] = [];
    const elsewhere = [{ id: 'f00dfeedf00dfeed', name: 'Grant', on: ['MacBook', 'iPhone'] }];
    const items = menu([], { elsewhere, opened });
    const offered = items.find((i) => i.testid === 'workspace-yours:f00dfeedf00dfeed')!;
    expect(items.indexOf(offered)).toBe(workspaces.length);
    expect(offered.label).toBe('Grant');
    expect(offered.muted).toBe(true);
    expect(offered.title).toBe('Not on this device: on MacBook or iPhone');
    expect(offered.divided).toBeFalsy();
    offered.run();
    expect(opened).toEqual(['f00dfeedf00dfeed']);
    expect(menu([], { elsewhere, canAdd: false }).some((i) => i.testid?.startsWith('workspace-yours:'))).toBe(false);
  });

  it('marks one whose computers are all offline with an icon after its words, saying which and since when (0480)', () => {
    const elsewhere = [
      { id: 'f00dfeedf00dfeed', name: 'Grant', on: ['MacBook', 'iPhone'] },
      { id: 'beadbeadbeadbead', name: 'Funtimes', on: ['iPhone'] },
      { id: 'cafecafecafecafe', name: 'Old', on: ['Desktop'] },
    ];
    const computers = [
      { name: 'MacBook', online: true, lastSeen: NOW },
      { name: 'iPhone', online: false, lastSeen: NOW - 2 * HOUR },
    ];
    const items = menu([], { elsewhere, computers });
    const status = (id: string) => items.find((i) => i.testid === `workspace-yours:${id}`)!.status;
    // One of its computers connected: nothing to mark.
    expect(status('f00dfeedf00dfeed')).toBeUndefined();
    expect(status('beadbeadbeadbead')).toEqual({ icon: 'offline', label: 'iPhone is offline (last connected 2 hours ago).', testid: 'workspace-yours-offline:beadbeadbeadbead' });
    // A computer not known here: not said to be offline.
    expect(status('cafecafecafecafe')).toBeUndefined();
    // No line under them for it (0461's, in the menu, only while your settings arrive).
    expect(items.some((i) => i.testid === 'workspace-yours-note')).toBe(false);
  });

  it('says under them, as a line not to be chosen, why one may be missing (0461); none where nothing may be added', () => {
    const elsewhere = [{ id: 'f00dfeedf00dfeed', name: 'Grant', on: ['MacBook'] }];
    const note = 'Your settings are still coming from your other device. Your workspaces show here once they arrive.';
    const items = menu([], { elsewhere, elsewhereNote: note });
    const line = items.find((i) => i.testid === 'workspace-yours-note')!;
    expect(items.indexOf(line)).toBe(workspaces.length + 1);
    expect(line).toMatchObject({ label: note, disabled: true, note: true });
    expect(line.divided).toBeFalsy();
    // With none offered, still no divider: one group from the first workspace through Add a workspace… (0500).
    expect(menu([], { elsewhereNote: note }).find((i) => i.testid === 'workspace-yours-note')!.divided).toBeFalsy();
    expect(menu([], { elsewhere, elsewhereNote: note, canAdd: false }).some((i) => i.testid === 'workspace-yours-note')).toBe(false);
  });

  it('shows each workspace’s key beside it (0532), and none beside one that has none', () => {
    const items = workspaceMenuItems({ workspaces, current: 'a', name: 'Thesis', canAdd: false, trouble: {}, keyOf: (w) => (w.id === 'b' ? 'Mod-2' : null) }, {
      switch: () => undefined, add: () => undefined, trouble: () => undefined, openHere: () => undefined,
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
