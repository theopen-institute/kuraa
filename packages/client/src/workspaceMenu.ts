// The menu of the host's workspaces (0087): the core's, opened by a layout (from
// the workspace's name) or by the core's own menu at the upper left. The
// workspaces to switch between, each with its icons at the right: sync, for any
// of them, open or not (0101), where there is something to say of how it syncs
// (0279): saves its online copy lacks (how many), a last sync that failed, or a
// sync going on now; how it stands when pointed at. In step, it has none: it
// syncs on its own. Workspace settings are not here but at the foot of ＋'s menu (0156).
// Apart below them, where the host allows it, Add a workspace… (a new one, one
// joined from an invite link, or a folder opened); with none open, Settings….
// A layout's own items (`more`, 0190) are added below these, apart, where it is
// opened (App.vue); the sidebar's views are no longer among them (0232).
// A host of one folder shows just that one. A workspace still opening says so, and one whose folder a
// cloud storage service keeps says which (0103).
// Apart below the workspaces, those you are in that another computer of yours holds and this one does not (0376),
// each opened here when chosen: copied from that computer, asked first. Nothing is copied unasked.
import type { HubWorkspace, YourWorkspace } from './api.js';
import type { ContextIcon, ContextItem } from './ContextMenu.vue';
import { S } from './strings.js';

export interface WorkspaceMenuState {
  workspaces: HubWorkspace[];
  current: string | null;
  /** What the open workspace is called (from the host), else the hub's name for it. */
  name: string;
  /** The host lets people add workspaces. */
  canAdd: boolean;
  /**
   * How each workspace syncs, by id, where it syncs with something (devices, an
   * online copy) and that is known: the saves its online copy lacks, whether a
   * sync is going on now or the last one failed, and how it stands in words.
   */
  syncs: Record<string, WorkspaceSync>;
  /** The workspaces on your other computers and not here (0376), where the host keeps your settings and the menu has asked. */
  elsewhere?: YourWorkspace[];
}

export interface WorkspaceSync {
  pending: number;
  busy: boolean;
  failed: boolean;
  /** How it syncs, a line each (its devices, its online copy). */
  lines: string[];
}

export interface WorkspaceMenuActions {
  switch(id: string): void;
  add(): void;
  /** Settings, with none open (at You). */
  settings(): void;
  /** Sync a workspace now, the open one or another. */
  sync(id: string): void;
  /** Copy a workspace on another computer of yours here (0376), by its own id. */
  openHere(w: YourWorkspace): void;
}

export function workspaceMenuItems(s: WorkspaceMenuState, act: WorkspaceMenuActions): ContextItem[] {
  const label = (w: HubWorkspace) => (w.id === s.current ? s.name : w.name);
  // Sync, on the row of a workspace whose sync has something to say (0279): how it stands when pointed at.
  const syncIcon = (w: HubWorkspace): ContextIcon[] => {
    const sync = s.syncs[w.id];
    if (!sync || !(sync.busy || sync.pending || sync.failed)) return [];
    const action = sync.busy ? S.workspaceSwitcher.syncing : sync.pending ? S.workspaceSwitcher.syncPending(sync.pending) : S.workspaceSwitcher.syncNow;
    return [{
      icon: 'sync',
      label: [action, ...sync.lines].join('\n'),
      run: () => act.sync(w.id),
      testid: w.id === s.current ? 'workspace-sync' : `workspace-sync:${w.id}`,
      busy: sync.busy,
      count: sync.pending,
      warn: sync.failed,
    }];
  };
  return [
    // The names, and only what stops one opening (it is otherwise found only by choosing it).
    ...s.workspaces.map((w) => {
      const icons = w.error ? [] : syncIcon(w);
      return {
        label: `${label(w)}${w.error ? S.workspaceSwitcher.cannotOpen : w.opening ? S.workspaceSwitcher.opening : ''}${w.cloud ? S.workspaceSwitcher.inCloud(w.cloud) : ''}`,
        checked: w.id === s.current,
        run: () => act.switch(w.id),
        testid: `workspace:${w.id}`,
        ...(icons.length ? { icons } : {}),
      };
    }),
    // Yours, on your other computers (0376): only where workspaces may be added here.
    ...(s.canAdd ? (s.elsewhere ?? []).map((w, i) => ({
      label: S.workspaceSwitcher.elsewhere(w.name, w.on),
      run: () => act.openHere(w),
      testid: `workspace-yours:${w.id}`,
      divided: i === 0 && s.workspaces.length > 0,
    })) : []),
    ...(s.canAdd ? [{ label: S.workspaceSwitcher.add, run: () => act.add(), testid: 'workspace-add', divided: s.workspaces.length > 0 }] : []),
    // With none open, Settings (at You) has no row of its own to sit on.
    ...(s.current === null ? [{ label: S.workspaceSwitcher.allSettings, run: () => act.settings(), testid: 'workspace-settings', divided: s.workspaces.length > 0 && !s.canAdd }] : []),
  ];
}
