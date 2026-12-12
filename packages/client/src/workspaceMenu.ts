// The menu of the host's workspaces (0087): the core's, opened by a layout (from
// the workspace's name) or by the core's own menu at the upper left. The
// workspaces to switch between. Each syncs by itself, open or not, so there is
// no Sync to press (0377, in place of 0101's and 0279's icon); a workspace with
// something keeping it from syncing as it should has a warning at the right of
// its row, saying what when pointed at. Workspace settings are not here but at the foot of ＋'s menu (0156).
// Right below them, where the host allows it, Add a workspace…, with ＋ where the open one has ✓ and in the accent colour,
// an action rather than one more workspace (0516; not in italics, which say *not here*, 0496): a new one, one joined
// from an invite link, or a folder opened. Where a layout opens it
// (workspaceSync.ts), its own items (`more`: the person's views, 0429) below these,
// apart, and Settings… at their foot, with them (0429, in place of the sidebar's ⚙).
// A host of one folder shows just that one. A workspace still opening, or being copied here, is greyed with a turning
// sync icon after its name (0562), which says when pointed at how it goes (finding your other device, connecting, how
// far: 0534), the menu keeping its width; chosen, it opens once ready (0103). One whose folder a cloud storage service
// keeps says which (0103).
// Below the workspaces, in the same group (0500: no divider between them, through Add a workspace…), those you are in
// that another computer of yours holds and this one does not (0376),
// each by its name alone in grey italics (0496), downloaded here when chosen, asked first. Nothing is copied unasked. One whose computers
// are all offline has an icon after its words saying so (0480); under them, while your settings are still arriving
// here, a line saying so (0461): one added there may not show yet.
import type { HubWorkspace, YourWorkspace, YoursNow } from './api.js';
import type { ContextIcon, ContextItem } from './ContextMenu.vue';
import { ago } from './labels.js';
import { S } from './strings.js';

export interface WorkspaceMenuState {
  workspaces: HubWorkspace[];
  current: string | null;
  /** What the open workspace is called (from the host), else the hub's name for it. */
  name: string;
  /** The host lets people add workspaces. */
  canAdd: boolean;
  /** What keeps each workspace from syncing as it should (0377), by id, a line each, where something does. */
  trouble: Record<string, string[]>;
  /** How badly, by id (0662): its dot yellow where syncing is delayed, red where it fails (red where not said). */
  level?: Record<string, 'delayed' | 'failing'>;
  /** The workspaces on your other computers and not here (0376), where the host keeps your settings and the menu has asked. */
  elsewhere?: YourWorkspace[];
  /**
   * Under them, why one may be missing (0461): your settings still arriving; a line not to be chosen, wrapped to the
   * menu's width. None otherwise.
   */
  elsewhereNote?: string | null;
  /** Your other computers, connected now or not (0461): a workspace offered whose computers are all offline says so (0480). */
  computers?: YoursNow['computers'];
  /**
   * In a browser signed in to a server (0467): your other devices not yet asked for your workspaces, as the server cannot
   * see them; an item opening Add a workspace, where they are asked.
   */
  elsewhereAsk?: boolean;
  /** A workspace's key (0532): one of the first nine's. */
  keyOf?: (w: HubWorkspace) => string | null;
  /** The open workspace not checked: the layout shows a place of its own, checked among its items (0429). */
  unchecked?: boolean;
}

export interface WorkspaceMenuActions {
  switch(id: string): void;
  add(): void;
  /** A workspace's warning, pressed: for the open one, its trouble seen to (as its light's); another is opened. */
  trouble(id: string): void;
  /** Copy a workspace on another computer of yours here (0376), by its own id. */
  openHere(w: YourWorkspace): void;
}

/**
 * A workspace offered from your other computers, where every one holding it is known here and offline (0480): an icon
 * after its words, saying which and when one was last connected. None where one is connected, or not known here.
 */
function offlineStatus(w: YourWorkspace, computers: YoursNow['computers'] = [], at = Date.now()): ContextItem['status'] {
  const holders = w.on.map((name) => computers.find((c) => c.name === name));
  if (!holders.length || holders.some((c) => !c || c.online)) return undefined;
  const last = Math.max(0, ...holders.map((c) => c!.lastSeen ?? 0));
  return { icon: 'offline', label: S.workspaceSwitcher.holdersOffline(w.on, last ? ago(last, at) : null), testid: `workspace-yours-offline:${w.id}` };
}

export function workspaceMenuItems(s: WorkspaceMenuState, act: WorkspaceMenuActions, at = Date.now()): ContextItem[] {
  const label = (w: HubWorkspace) => (w.id === s.current ? s.name : w.name);
  // A yellow or red dot with a "!" (0662, as the light's), on the row of a workspace kept from syncing as it should
  // (0377): what keeps it, when pointed at. None where all is well, nor where it is only offline.
  const warning = (w: HubWorkspace): ContextIcon[] => {
    const lines = s.trouble[w.id];
    if (!lines?.length) return [];
    return [{
      icon: s.level?.[w.id] === 'delayed' ? 'sync-delayed' : 'sync-failing',
      label: [...lines, w.id === s.current ? S.syncTrouble.more : S.syncTrouble.open].join('\n'),
      run: () => act.trouble(w.id),
      testid: w.id === s.current ? 'workspace-trouble' : `workspace-trouble:${w.id}`,
    }];
  };
  return [
    // The names, and only what stops one opening (it is otherwise found only by choosing it).
    ...s.workspaces.map((w) => {
      const icons = w.error ? [] : warning(w);
      const keys = s.keyOf?.(w);
      // Not ready yet (0562): greyed, its step said by a turning sync icon when pointed at.
      const pending = !w.error && (w.copy || w.opening)
        ? w.copy ? S.workspaceSwitcher.copyStep(w.copy.step, S.addWorkspace.howFar(w.copy.copied)) : S.workspaceSwitcher.opening
        : null;
      return {
        label: `${label(w)}${w.newer ? S.workspaceSwitcher.needsNewer : w.error ? S.workspaceSwitcher.cannotOpen : ''}${w.cloud ? S.workspaceSwitcher.inCloud(w.cloud) : ''}`,
        checked: !s.unchecked && w.id === s.current,
        run: () => act.switch(w.id),
        testid: `workspace:${w.id}`,
        ...(icons.length ? { icons } : {}),
        ...(keys ? { keys } : {}),
        ...(pending ? { pending: true, status: { icon: 'syncing' as const, label: pending, testid: `workspace-pending:${w.id}` } } : {}),
      };
    }),
    // Yours, on your other computers (0376): only where workspaces may be added here; no divider above them (0500).
    ...(s.canAdd ? (s.elsewhere ?? []).map((w): ContextItem => {
      const status = offlineStatus(w, s.computers, at);
      return {
        label: w.name,
        muted: true,
        title: S.workspaceSwitcher.elsewhere(w.on, w.backups),
        run: () => act.openHere(w),
        testid: `workspace-yours:${w.id}`,
        ...(status ? { status } : {}),
      };
    }) : []),
    ...(s.canAdd && s.elsewhereNote ? [{
      label: s.elsewhereNote,
      run: () => undefined,
      disabled: true,
      note: true,
      testid: 'workspace-yours-note',
    }] : []),
    ...(s.canAdd && s.elsewhereAsk ? [{
      label: S.workspaceSwitcher.askYours,
      run: () => act.add(),
      // An action, not a workspace (0649): ↓ and the accent colour, as Add a workspace… is.
      fetches: true,
      testid: 'workspace-yours-ask',
    }] : []),
    ...(s.canAdd ? [{ label: S.workspaceSwitcher.add, run: () => act.add(), testid: 'workspace-add', adds: true }] : []),
  ];
}
