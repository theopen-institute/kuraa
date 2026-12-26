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
// Only the workspaces on this device (0880, which ends 0376's offer here of those you are in that another device of
// yours holds and this one does not: Settings › You has them, with Copy here…), and of those, only the ones not hidden
// from the menu in Settings › You, and the open one.
import type { HubWorkspace } from './api.js';
import type { ContextIcon, ContextItem } from './ContextMenu.vue';
import { S } from './strings.js';
import { waitingWords } from './navigation.js';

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
  /** Joins by a link being gone on with (1040): a row each, to read. */
  joining?: { from?: string; waits: string }[];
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
}

export function workspaceMenuItems(s: WorkspaceMenuState, act: WorkspaceMenuActions): ContextItem[] {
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
      // Being copied here, not ready yet (0562): greyed, its step said by a turning sync icon when pointed at. A copy
      // waiting for its history (0846) the same, saying what it waits for. Not one merely opening, as the host starts
      // (0917): it is here, its name kept, and chosen before it has opened it says so in its place ("Opening…").
      // How far it has come, where its host counted it (0927): a bar under its name, with its words.
      // Carried here sealed (0961): nothing is coming, so not greyed as a copy that waits, but said after its name.
      const sealedHere = !w.error && !w.copy && w.awaiting && w.waits?.why === 'sealed';
      const waiting = !w.error && !w.copy && w.awaiting && !sealedHere ? waitingWords(w.waits) : null;
      const pending = !w.error && w.copy ? S.workspaceSwitcher.copyStep(w.copy.step, S.addWorkspace.howFar(w.copy.copied))
        : waiting ? [waiting.heading, waiting.bar?.words, waiting.line].filter(Boolean).join('. ')
        : null;
      return {
        label: `${label(w)}${w.newer ? S.workspaceSwitcher.needsNewer : w.error ? S.workspaceSwitcher.cannotOpen : sealedHere ? S.workspaceSwitcher.sealedHereAfter : ''}${w.cloud ? S.workspaceSwitcher.inCloud(w.cloud) : ''}`,
        checked: !s.unchecked && w.id === s.current,
        run: () => act.switch(w.id),
        testid: `workspace:${w.id}`,
        ...(icons.length ? { icons } : {}),
        ...(keys ? { keys } : {}),
        ...(pending ? { pending: true, status: { icon: 'syncing' as const, label: pending, testid: `workspace-pending:${w.id}` } } : {}),
        ...(waiting?.bar ? { progress: { ...waiting.bar, testid: `workspace-progress:${w.id}` } } : {}),
      };
    }),
    // A join cut short, gone on with (1040): where a copy under way shows, greyed, saying what it waits for. Not to choose.
    ...(s.joining ?? []).map((j, i) => ({
      label: S.workspaceSwitcher.joiningAgain(j.from),
      run: () => undefined,
      testid: `workspace-joining:${i}`,
      pending: true,
      status: { icon: 'syncing' as const, label: S.workspaceSwitcher.joiningAgainWaits(j.waits), testid: `workspace-joining-waits:${i}` },
    })),
    // Add a workspace… right below them, in the same group (0500: no divider).
    ...(s.canAdd ? [{ label: S.workspaceSwitcher.add, run: () => act.add(), testid: 'workspace-add', adds: true }] : []),
  ];
}
