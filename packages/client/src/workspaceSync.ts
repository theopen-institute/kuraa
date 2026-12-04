// How the workspaces sync (App.vue's): the open one's devices and online copies, asked every few seconds, and Sync now;
// the others', asked as their menu opens, each synced without switching to it (0101); and the workspaces' menu, which
// says how each stands.
import { onBeforeUnmount, ref, shallowRef, watch, type Ref, type ShallowRef } from 'vue';
import type { WorkspaceMenuItem } from '@kuraa/feature-kit/client';
import { ApiError, type HostApi, type HubApi, type HubWorkspace, type YourWorkspace } from './api.js';
import type { ContextItem as MenuItem } from './ContextMenu.vue';
import { loadWorkspaceLink, syncLines } from './navigation.js';
import type { SettingsSection } from './settingsSections.js';
import { S } from './strings.js';
import type { Notice, WorkspaceLink } from './types.js';
import { workspaceMenuItems, type WorkspaceSync } from './workspaceMenu.js';

export interface WorkspaceSyncContext {
  hubApi: Readonly<Ref<HubApi>>;
  api: Readonly<Ref<HostApi>>;
  /** The host's workspaces (null before it has answered), the one chosen, and whether it is open. */
  hub: Readonly<Ref<HubWorkspace[] | null>>;
  chosen: Readonly<Ref<string | null>>;
  ready: Readonly<Ref<boolean>>;
  canAdd: Readonly<Ref<boolean>>;
  /** What the open workspace is called, in the menu. */
  workspaceTitle: () => string;
  /** The core's own menu, open (ContextMenu). */
  coreMenu: ShallowRef<{ x: number; y: number; items: MenuItem[] } | null>;
  notice: Ref<Notice | null>;
  refreshTree: () => Promise<void>;
  switchWorkspace: (id: string) => Promise<void>;
  addWorkspace: () => void;
  /** A workspace on another computer of yours copied here (0376), asked first. */
  openYours: (w: YourWorkspace) => Promise<void>;
  openSettings: (section?: SettingsSection) => void;
}

export function useWorkspaceSync(ctx: WorkspaceSyncContext) {
  const { hubApi, api, hub, chosen, ready, coreMenu, notice } = ctx;

  /**
   * How the open workspace syncs, apart from any document: its devices and its
   * online copies, for the light beside its name and Sync now in its menu. Asked
   * every few seconds (less often while the window is hidden).
   */
  const link = shallowRef<WorkspaceLink | null>(null);
  let linkTimer: ReturnType<typeof setTimeout> | undefined;
  /** The workspace whose online copies were fetched from as it opened (0279): once each time it is opened. */
  let fetchedOn: HostApi | null = null;
  async function loadLink() {
    clearTimeout(linkTimer);
    const asked = api.value;
    const next = await loadWorkspaceLink(asked);
    if (asked !== api.value) return;
    link.value = next;
    linkTimer = setTimeout(() => void loadLink(), document.hidden ? 30_000 : 5_000);
    // Opened, it is synced with its online copies at once, not up to five minutes later (0279). Its devices need not:
    // they bring their work as they save it.
    if (fetchedOn !== asked && next.reachable) {
      fetchedOn = asked;
      if (next.online) void syncNow(true);
    }
  }
  watch([api, ready], () => {
    link.value = null;
    clearTimeout(linkTimer);
    fetchedOn = null;
    if (ready.value) void loadLink();
  }, { immediate: true });
  onBeforeUnmount(() => clearTimeout(linkTimer));

  /** How a workspace syncs, for its row in the menu: null where it syncs with nothing (or that is not known yet). */
  const syncOf = (l: WorkspaceLink | null | undefined, busy: boolean): WorkspaceSync | null =>
    l && (l.devices || l.online) ? { pending: l.online?.pending ?? 0, busy: busy || !!l.online?.busy, failed: !!l.online?.failed, lines: syncLines(l) } : null;
  /** The layout's own items in the workspaces' menu as last opened (0190: the sidebar's other views), below the workspaces. */
  let layoutMenuItems: WorkspaceMenuItem[] = [];
  const workspaceItems = (): MenuItem[] => {
    const hubs = hubItems();
    const more = layoutMenuItems.map((m, i): MenuItem => ({ label: m.label, run: () => m.run(), ...(m.checked !== undefined ? { checked: m.checked } : {}), ...(m.testid ? { testid: m.testid } : {}), divided: i === 0 && hubs.length > 0 }));
    return [...hubs, ...more];
  };
  const hubItems = (): MenuItem[] => {
    if (!hub.value) return [];
    const current = ready.value ? chosen.value : null;
    const syncs: Record<string, WorkspaceSync> = {};
    for (const w of hub.value) {
      const sync = w.id === current ? syncOf(link.value, syncing.value) : syncOf(otherLinks.value.get(w.id), othersSyncing.value.has(w.id));
      if (sync) syncs[w.id] = sync;
    }
    return workspaceMenuItems(
      { workspaces: hub.value, current, name: ctx.workspaceTitle(), canAdd: ctx.canAdd.value, syncs, elsewhere: elsewhere.value },
      {
        switch: (id) => void ctx.switchWorkspace(id),
        add: () => ctx.addWorkspace(),
        settings: () => ctx.openSettings(ready.value ? 'workspace' : 'you'),
        sync: (id) => void (id === current ? syncNow() : syncOther(id)),
        openHere: (w) => void ctx.openYours(w),
      },
    );
  };
  /** The workspaces' menu drawn again, if it is open, with how each syncs now. */
  const redrawWorkspaceMenu = () => {
    if (coreMenu.value) coreMenu.value = { ...coreMenu.value, items: workspaceItems() };
  };
  /** The workspaces' menu opened under its button, with the layout's own items below (0190); the others asked how they sync. */
  function openWorkspaceMenu(at: HTMLElement, more?: WorkspaceMenuItem[]) {
    layoutMenuItems = more ?? [];
    const box = at.getBoundingClientRect();
    coreMenu.value = { x: box.left, y: box.bottom + 4, items: workspaceItems() };
    loadOtherLinks();
    loadElsewhere();
  }

  // Your workspaces on your other computers and not here (0376): asked as the menu opens, where workspaces may be
  // added here; the menu drawn again with them. Kept between openings, so it does not jump each time.
  const elsewhere = shallowRef<YourWorkspace[]>([]);
  function loadElsewhere() {
    if (!ctx.canAdd.value) return;
    void hubApi.value.yours().then((list) => {
      elsewhere.value = list ?? [];
      redrawWorkspaceMenu();
    }, () => undefined);
  }

  // The other workspaces' syncing (0101): asked of each as the menu opens, so it
  // says how each stands, and syncs any of them, without switching to it.
  const otherLinks = shallowRef(new Map<string, WorkspaceLink>());
  const othersSyncing = shallowRef(new Set<string>());
  function loadOtherLinks() {
    const current = ready.value ? chosen.value : null;
    for (const w of hub.value ?? []) {
      if (w.id === current || w.error) continue;
      void loadWorkspaceLink(hubApi.value.workspaceApi(w.id)).then((l) => {
        otherLinks.value = new Map(otherLinks.value).set(w.id, l);
        redrawWorkspaceMenu();
      });
    }
  }
  async function syncOther(id: string) {
    if (othersSyncing.value.has(id)) return;
    const name = hub.value?.find((w) => w.id === id)?.name ?? id;
    othersSyncing.value = new Set(othersSyncing.value).add(id);
    const other = hubApi.value.workspaceApi(id);
    try {
      const r = await other.sync();
      notice.value = { kind: r.ok ? 'info' : 'warn', text: S.workspaceSwitcher.syncedOther(name, r.message) };
    } catch (e) {
      const said = e instanceof ApiError && (e.body as { message?: string } | undefined)?.message;
      notice.value = { kind: 'warn', text: S.workspaceSwitcher.syncedOther(name, said || (e as Error).message) };
    } finally {
      const next = new Set(othersSyncing.value);
      next.delete(id);
      othersSyncing.value = next;
      otherLinks.value = new Map(otherLinks.value).set(id, await loadWorkspaceLink(other));
      redrawWorkspaceMenu();
    }
  }

  /**
   * Sync now (the workspace's menu): with the other devices and the online copies, saying how it went. Quiet, as a
   * workspace opens (0279): said only where its merges kept conflicts; a sync that failed shows on its icon.
   */
  const syncing = ref(false);
  async function syncNow(quiet = false) {
    if (syncing.value) return;
    syncing.value = true;
    const asked = api.value;
    try {
      const r = await asked.sync();
      if (asked === api.value && (!quiet || r.conflicts)) notice.value = { kind: r.ok && !quiet ? 'info' : 'warn', text: r.message };
      if (!quiet || r.brought) await ctx.refreshTree();
    } catch (e) {
      // Refused (409): it says why, as a sync that did not go through.
      const said = e instanceof ApiError && (e.body as { message?: string } | undefined)?.message;
      if (asked === api.value && !quiet) notice.value = { kind: 'warn', text: said || (e as Error).message };
    } finally {
      syncing.value = false;
      if (asked === api.value) void loadLink();
    }
  }
  // The workspaces' menu, if open, follows how the open one syncs.
  watch([link, syncing], () => redrawWorkspaceMenu());

  return { link, hubItems, openWorkspaceMenu };
}
