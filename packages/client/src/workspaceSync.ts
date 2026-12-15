// How the workspaces sync (App.vue's), with nothing to press (0377): the open one's devices and online copies, asked
// every few seconds, for the light beside its name; synced with its online copies as it opens, as the window comes
// back to the front, and as the workspaces' menu opens, so another device's work left there comes in without waiting
// for the next round; what keeps a workspace from syncing as it should, warned of on the light and in the menu, and
// pressed, synced again and seen to in Settings. The others' are asked as the menu opens, for their warnings.
import { onBeforeUnmount, shallowRef, watch, type Ref, type ShallowRef } from 'vue';
import type { SettingsPlace, WorkspaceMenuItem } from '@kuraa-writer/page-kit';
import type { SyncState, SyncStateService } from '@kuraa-writer/page-kit';
import type { HostApi, HubApi, HubWorkspace, YourWorkspace, YoursNow } from './api.js';
import type { ContextItem as MenuItem } from './ContextMenu.vue';
import { loadWorkspaceLink } from './navigation.js';
import type { Notice, WorkspaceLink } from './types.js';
import { S } from './strings.js';
import { workspaceMenuItems } from './workspaceMenu.js';
import { yoursSyncLine } from './yoursNow.js';

export interface WorkspaceSyncContext {
  hubApi: Readonly<Ref<HubApi>>;
  api: Readonly<Ref<HostApi>>;
  /** The host's workspaces (null before it has answered), the one chosen, and whether it is open. */
  hub: Readonly<Ref<HubWorkspace[] | null>>;
  chosen: Readonly<Ref<string | null>>;
  ready: Readonly<Ref<boolean>>;
  canAdd: Readonly<Ref<boolean>>;
  /** The device saves its battery (0389): the link asked as seldom as while the window is hidden. */
  savingBattery: () => boolean;
  /** What the open workspace is called, in the menu. */
  workspaceTitle: () => string;
  /** A workspace's key (0532), one of the first nine's: shown beside it in the menu. */
  keyOf?: (w: HubWorkspace) => string | null;
  /** The core's own menu, open (ContextMenu). */
  coreMenu: ShallowRef<{ x: number; y: number; items: MenuItem[] } | null>;
  notice: Ref<Notice | null>;
  refreshTree: () => Promise<void>;
  switchWorkspace: (id: string, o?: { carry?: boolean }) => Promise<void>;
  addWorkspace: () => void;
  /** A workspace on another computer of yours copied here (0376), asked first. */
  openYours: (w: YourWorkspace) => Promise<void>;
  openSettings: (place: SettingsPlace) => void;
}

/** Synced with its online copies at most this often by the moments that ask for it (the window to the front, the menu). */
const FETCH_AGAIN_MS = 30_000;

export function useWorkspaceSync(ctx: WorkspaceSyncContext) {
  const { hubApi, api, hub, chosen, ready, coreMenu, notice } = ctx;

  /**
   * How the open workspace syncs, apart from any document: its devices, its
   * online copies, and what keeps it from syncing as it should, for the light
   * beside its name. Asked every few seconds (less often while the window is hidden).
   */
  const link = shallowRef<WorkspaceLink | null>(null);
  /** When the open workspace was last synced with its online copies by fetchSoon, and which it was. */
  let fetched: { api: HostApi; at: number } | null = null;
  let linkTimer: ReturnType<typeof setTimeout> | undefined;
  async function loadLink() {
    clearTimeout(linkTimer);
    const asked = api.value;
    const next = await loadWorkspaceLink(asked);
    if (asked !== api.value) return;
    // How it syncs, kept as it was where nothing changed: those told of it are told of a change alone.
    if (next.state && link.value?.state && JSON.stringify(next.state) === JSON.stringify(link.value.state)) next.state = link.value.state;
    link.value = next;
    linkTimer = setTimeout(() => void loadLink(), document.hidden || ctx.savingBattery() ? 30_000 : 5_000);
    // Opened, it is synced with its online copies at once, not up to five minutes later (0279).
    if (fetched?.api !== asked) fetchSoon();
  }
  watch([api, ready], () => {
    link.value = null;
    clearTimeout(linkTimer);
    fetched = null;
    if (ready.value) void loadLink();
  }, { immediate: true });
  onBeforeUnmount(() => clearTimeout(linkTimer));

  /**
   * The open workspace synced with its online copies now (0377), if it has any and was not a moment ago: as it opens,
   * as the window comes back to the front, and as the workspaces' menu opens. Its devices need not: they bring their
   * work as they save it.
   */
  function fetchSoon() {
    const l = link.value;
    if (!ready.value || !l?.reachable || !l.online) return;
    if (fetched?.api === api.value && Date.now() - fetched.at < FETCH_AGAIN_MS) return;
    fetched = { api: api.value, at: Date.now() };
    void syncNow();
  }
  const toFront = () => {
    if (!document.hidden) fetchSoon();
  };
  window.addEventListener('focus', toFront);
  document.addEventListener('visibilitychange', toFront);
  onBeforeUnmount(() => {
    window.removeEventListener('focus', toFront);
    document.removeEventListener('visibilitychange', toFront);
  });

  /** The layout's own items in the workspaces' menu as last opened (0429: the person's views), below the workspaces. */
  let layoutMenuItems: WorkspaceMenuItem[] = [];
  /** Told of a workspace chosen from the menu as last opened (0429), before it is opened. */
  let layoutChosen: ((id: string) => void) | undefined;
  /** The menu as last opened lists the workspaces alone (0429: *Into ▾*): nothing to add, no Settings. */
  let workspacesOnly = false;
  /** The menu as last opened has no Settings at its foot (0770): navigation draws its own button for it beside the menu's. */
  let noSettings = false;
  const workspaceItems = (): MenuItem[] => {
    if (workspacesOnly) return hubItems({ chosen: layoutChosen, add: false });
    // One of the layout's checked: the place it shows (0429), so the open workspace is not checked too.
    const hubs = hubItems({ unchecked: layoutMenuItems.some((m) => m.checked), chosen: layoutChosen });
    const more = layoutMenuItems.map((m, i): MenuItem => ({ label: m.label, run: () => m.run(), ...(m.checked !== undefined ? { checked: m.checked } : {}), ...(m.testid ? { testid: m.testid } : {}), divided: i === 0 && hubs.length > 0 }));
    // At its foot, Settings (0429: in place of the sidebar's ⚙), opened at You (0304), whatever is open: with the
    // layout's items, apart from the workspaces only where there are none; none where navigation has its own button
    // for it (0770). Not the people signed in on this device (0479): the app's People menu and Settings › You have them.
    if (noSettings) return [...hubs, ...more];
    const settings: MenuItem = { label: S.workspaceSwitcher.allSettings, run: () => ctx.openSettings({ section: 'you' }), testid: 'workspace-settings', divided: !more.length && hubs.length > 0 };
    return [...hubs, ...more, settings];
  };
  /**
   * The workspaces' items; `unchecked`, `chosen`: as the layout that opened the menu asked (0429), else none; `add`
   * false: none to add (nor yours elsewhere to copy here), only those here.
   */
  const hubItems = (o: { unchecked?: boolean; chosen?: ((id: string) => void) | undefined; add?: boolean } = {}): MenuItem[] => {
    const { unchecked, chosen: told } = o;
    if (!hub.value) return [];
    const current = ready.value ? chosen.value : null;
    const trouble: Record<string, string[]> = {};
    const level: Record<string, 'delayed' | 'failing'> = {};
    for (const w of hub.value) {
      const l = w.id === current ? link.value : otherLinks.value.get(w.id);
      if (!l?.reachable || !l.trouble.length) continue;
      trouble[w.id] = l.trouble;
      level[w.id] = l.health === 'delayed' ? 'delayed' : 'failing';
    }
    return workspaceMenuItems(
      { workspaces: hub.value, current, name: ctx.workspaceTitle(), canAdd: o.add !== false && ctx.canAdd.value, trouble, level, elsewhere: elsewhere.value, elsewhereNote: elsewhereNote.value, computers: computers.value, elsewhereAsk: elsewhereAsk.value, keyOf: ctx.keyOf, ...(unchecked ? { unchecked } : {}) },
      {
        switch: (id) => {
          told?.(id);
          // From *Into ▾* (0605), the source read beside one of yours goes along.
          void ctx.switchWorkspace(id, { carry: workspacesOnly });
        },
        add: () => ctx.addWorkspace(),
        trouble: (id) => (id === current ? showTrouble() : void ctx.switchWorkspace(id)),
        openHere: (w) => void ctx.openYours(w),
      },
    );
  };
  /** The workspaces' menu as last drawn: the one menu redrawn, never another opened since in its place (a tab's). */
  let shownMenu: { x: number; y: number; items: MenuItem[] } | null = null;
  /** The workspaces' menu drawn again, if it is open, with how each syncs now. */
  const redrawWorkspaceMenu = () => {
    if (coreMenu.value && coreMenu.value === shownMenu) coreMenu.value = shownMenu = { ...shownMenu, items: workspaceItems() };
  };
  /** The workspaces' menu opened under its button, with the layout's own items below (0190, 0429); the others asked how they sync. */
  function openWorkspaceMenu(at: HTMLElement, more?: WorkspaceMenuItem[], o?: { chosen?(id: string): void; workspacesOnly?: boolean; settings?: boolean }) {
    workspacesOnly = !!o?.workspacesOnly;
    noSettings = o?.settings === false;
    layoutMenuItems = workspacesOnly ? [] : more ?? [];
    layoutChosen = o?.chosen;
    const box = at.getBoundingClientRect();
    coreMenu.value = shownMenu = { x: box.left, y: box.bottom + 4, items: workspaceItems() };
    loadOtherLinks();
    fetchSoon();
    if (!workspacesOnly) loadElsewhere();
  }

  // Your workspaces on your other computers and not here (0376): asked as the menu opens, where workspaces may be
  // added here; the menu drawn again with them. Kept between openings, so it does not jump each time.
  const elsewhere = shallowRef<YourWorkspace[]>([]);
  // Why one may be missing (0461): said where your settings are still arriving. Your other devices not connected are
  // not said in a line but by an icon on each workspace offered from them alone (0480).
  const elsewhereNote = shallowRef<string | null>(null);
  const computers = shallowRef<YoursNow['computers']>([]);
  // In a browser signed in to a server (0467): your other devices to be asked for theirs, in Add a workspace.
  const elsewhereAsk = shallowRef(false);
  function loadElsewhere() {
    if (!ctx.canAdd.value) return;
    void hubApi.value.yourSettings.yoursNow().then((now) => {
      elsewhere.value = now?.workspaces ?? [];
      elsewhereNote.value = now?.arriving ? yoursSyncLine(now) : null;
      computers.value = now?.computers ?? [];
      elsewhereAsk.value = !!now && now.ask === 'ask' && now.computers.length > 0;
      redrawWorkspaceMenu();
    }, () => undefined);
  }
  // Asked again as the workspaces here change (one copied here, from the menu, Settings or the welcome), so the one
  // copied is not offered still: from as its copy begins, listed as opening.
  watch(() => (hub.value ?? []).map((w) => w.id).join('\n'), () => {
    if (elsewhere.value.length) loadElsewhere();
  });

  // The other workspaces (0101): each syncs by itself, open or not; asked of each as the menu opens, so it warns of
  // what keeps one from syncing as it should.
  const otherLinks = shallowRef(new Map<string, WorkspaceLink>());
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

  /**
   * The open workspace synced now, with its devices and online copies: quiet, saying only where its merges kept
   * conflicts; one that fails says so in its trouble (0377).
   */
  let syncing = false;
  async function syncNow() {
    if (syncing) return;
    syncing = true;
    const asked = api.value;
    try {
      const r = await asked.sync();
      if (asked === api.value && r.conflicts) notice.value = { kind: 'warn', text: r.message };
      if (r.brought) await ctx.refreshTree();
    } catch {
      // Refused, or not reached: what keeps it from syncing is in its trouble, asked next.
    } finally {
      syncing = false;
      if (asked === api.value) void loadLink();
    }
  }

  /**
   * The light's warning pressed (0377): synced again at once, and Settings opened where the trouble is seen to: the
   * panel of the feature whose kind of backup last failed to sync (0422: `sync-git.git`, sync-git's), else the workspace's
   * devices and servers.
   */
  function showTrouble() {
    const failed = link.value?.online?.failed;
    fetched = { api: api.value, at: Date.now() };
    void syncNow();
    ctx.openSettings(failed ? { section: 'components', kind: 'features', id: failed.slice(0, failed.indexOf('.')) } : { section: 'workspace' });
  }

  // The workspaces' menu, if open, follows how the open one syncs.
  watch(link, () => redrawWorkspaceMenu());

  /**
   * How the open workspace syncs, as facts (0417 §6: `kuraa.sync-state` 1.0), for the page parts that ask for it and
   * for the light's warning: as last asked, and told as it changes (another workspace opened: null, then its own).
   */
  const syncTold = new Set<(s: SyncState | null) => void>();
  watch(() => link.value?.state ?? null, (s) => {
    for (const fn of [...syncTold]) {
      try {
        fn(s);
      } catch (e) {
        console.error('[kuraa] a component failed on how the workspace syncs changing', e);
      }
    }
  });
  const syncState: SyncStateService = {
    now: () => link.value?.state ?? null,
    onChange: (fn) => {
      syncTold.add(fn);
      return () => void syncTold.delete(fn);
    },
  };

  return { link, loadLink, syncState, hubItems, openWorkspaceMenu, showTrouble };
}
