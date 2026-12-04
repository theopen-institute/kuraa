// The workspaces' menu (0087, 0101): every workspace whose sync has something to
// say (0279: saves not in its backup, a failed sync, a sync going on) has its own
// sync icon, saying how it stands; one in step has none.
import { describe, expect, it } from 'vitest';
import { workspaceMenuItems, type WorkspaceMenuActions } from '../src/workspaceMenu.js';
import type { YourWorkspace } from '../src/api.js';
import { syncLines } from '../src/navigation.js';

const workspaces = [
  { id: 'a', name: 'Thesis', path: '/a', peers: true },
  { id: 'b', name: 'Fieldwork', path: '/b', peers: true },
  { id: 'c', name: 'Notes', path: '/c', peers: false },
  { id: 'd', name: 'Broken', path: '/d', peers: true, error: 'its folder is gone' },
  { id: 'e', name: 'Letters', path: '/e', peers: true },
];

function menu(synced: string[] = [], o: { elsewhere?: YourWorkspace[]; canAdd?: boolean; opened?: string[] } = {}) {
  const act: WorkspaceMenuActions = { switch: () => undefined, add: () => undefined, settings: () => undefined, sync: (id) => synced.push(id), openHere: (w) => o.opened?.push(w.id) };
  return workspaceMenuItems({
    workspaces,
    current: 'a',
    name: 'Thesis',
    canAdd: o.canAdd ?? true,
    ...(o.elsewhere ? { elsewhere: o.elsewhere } : {}),
    syncs: {
      a: { pending: 0, busy: true, failed: false, lines: ['Syncing with your other device'] },
      b: { pending: 3, busy: false, failed: true, lines: ['Not shared with other devices', 'Personal backup: the last sync did not go through'] },
      d: { pending: 1, busy: false, failed: false, lines: [] },
      e: { pending: 0, busy: false, failed: false, lines: ['Syncing with 1 of 1 device', 'Personal backup: up to date'] },
    },
  }, act);
}

describe('the workspaces menu', () => {
  it('gives each workspace whose sync has something to say a sync icon of its own, and no ⚙ (Settings are in ＋\'s menu, 0156)', () => {
    const items = menu();
    // Syncing now; saves not in its backup and a failed sync.
    expect(items[0]!.icons?.map((i) => i.testid)).toEqual(['workspace-sync']);
    expect(items[0]!.icons![0]!.label).toBe('Syncing…\nSyncing with your other device');
    expect(items[1]!.icons?.map((i) => i.testid)).toEqual(['workspace-sync:b']);
    // Syncing with nothing: no icon; one that cannot open: none either; one in step: none (0279).
    expect(items[2]!.icons).toBeUndefined();
    expect(items[3]!.icons).toBeUndefined();
    expect(items[4]!.icons).toBeUndefined();
  });

  it('says how one stands when pointed at, counts the saves its online copy lacks, and marks a failed sync', () => {
    const sync = menu()[1]!.icons![0]!;
    expect(sync.label).toBe('Sync now (3 saves not in your backup yet)\nNot shared with other devices\nPersonal backup: the last sync did not go through');
    expect(sync.count).toBe(3);
    expect(sync.warn).toBe(true);
  });

  it('syncs the workspace whose icon it is, open or not', () => {
    const synced: string[] = [];
    const items = menu(synced);
    items[1]!.icons![0]!.run();
    items[0]!.icons![0]!.run();
    expect(synced).toEqual(['b', 'a']);
  });

  it('offers, apart below them, your workspaces on your other computers (0376), each copied here when chosen; none where nothing may be added', () => {
    const opened: string[] = [];
    const elsewhere = [{ id: 'f00dfeedf00dfeed', name: 'Grant', on: ['MacBook', 'iPhone'] }];
    const items = menu([], { elsewhere, opened });
    const offered = items.find((i) => i.testid === 'workspace-yours:f00dfeedf00dfeed')!;
    expect(items.indexOf(offered)).toBe(workspaces.length);
    expect(offered.label).toBe('Open “Grant” here… (on MacBook and iPhone)');
    expect(offered.divided).toBe(true);
    offered.run();
    expect(opened).toEqual(['f00dfeedf00dfeed']);
    expect(menu([], { elsewhere, canAdd: false }).some((i) => i.testid?.startsWith('workspace-yours:'))).toBe(false);
  });
});

describe('how a workspace syncs, in words', () => {
  it('is its devices, then its online copy', () => {
    expect(syncLines({ reachable: true, devices: { online: 1, total: 2 }, online: { pending: 2, busy: false, failed: false } }))
      .toEqual(['Syncing with 1 of 2 devices', 'Personal backup: 2 saves not there yet']);
    expect(syncLines({ reachable: true, devices: null, online: null })).toEqual(['Not shared with other devices']);
    expect(syncLines({ reachable: false, devices: null, online: null })).toEqual([]);
  });
});
