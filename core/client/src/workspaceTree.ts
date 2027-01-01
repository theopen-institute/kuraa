// The open workspace's file list as the page has it (App.vue's): asked of the host as it opens and as it says its
// files changed (0204's feed), the answers that overlap told apart (0134), the tabs of files gone closed (0178, 0136),
// and a move shown at once while the host makes it (0093).
import { HERE_MOST_MS, hostOnThisDevice } from '@kuraa-writer/session/client';
import { computed, onBeforeUnmount, onScopeDispose, shallowRef, watch, type ShallowRef } from 'vue';
import type { Json } from '@kuraa-writer/page-kit';
import { useQueryClient } from '@tanstack/vue-query';
import { followChanges, type FeedTopic } from './changes.js';
import { feedSays } from './feedSays.js';
import { filesChanged } from './filesChanged.js';
import { hostQueryKey } from './forApi.js';
import { isLast, onOtherwise, saidSame } from './lastAnswers.js';
import * as L from './layout.js';
import { useShellState } from './shellState.js';
import { startMark } from './startMarks.js';
import { scopeKind } from './workspaceScope.js';

/**
 * The window's shared state (0635) gives the rest: the host, whether the workspace is open and whether your settings are
 * being edited (nothing is asked meanwhile), the workspace as its host says it and its files, what went wrong, the panes
 * and the open document; a file opened, the new documents with no file yet (0097), the renames and moves made here that
 * the host has not answered yet and those cut off, settled by a file list, late-bound.
 */
export interface WorkspaceTreeContext {
  /** Folders with permissions of their own, folders' orders. */
  folderMarks: ShallowRef<{ path: string; readers?: string; writers?: string }[]>;
  orders: ShallowRef<Record<string, string[]>>;
  /** Folders' own icons (1131), by folder. */
  folderIcons: ShallowRef<Record<string, string>>;
  /** The files shown in the panes now. */
  openPaths: () => string[];
  /** A file shown as it is (0198: a PDF), drawn again when it changes. */
  shownAt: (p: string) => unknown;
  /** A file shown is no longer in the list: followed where it went, else its tabs closed. */
  shownMissing: (path: string) => void;
  /** Tabs kept from before are about to close, their files gone: not by the person's doing. */
  closingKept: () => void;
  /** Which features are on asked again; your settings asked again (0205). */
  loadFeatures: () => Promise<void>;
  loadYou: () => Promise<void>;
  /** The host heard again after being away: it may have been updated meanwhile (1158). */
  heardAgain: () => void;
  /** What a component's host half told its client halves about no document in particular (0305), for them to hear. */
  featureMessage: (feature: string, message: Json) => void;
  /** A download changed (0475), as the feed says (0622): what shows them asks again. */
  toolsChanged: () => void;
  /** The device's notifications changed (1113), as the feed says: the hub is asked for its list again. */
  notificationsChanged: () => void;
}

/** Each shown file's drawing, by path (shownDrawn). */
const DRAWN = scopeKind('each shown file\'s drawing', () => shallowRef(new Map<string, number>()));
/**
 * The list asked again soon (treeSoon): the paths said to have changed since it was last asked for (null: any may have),
 * and the timer that asks it.
 */
const SOON = scopeKind(
  'the file list asked again soon',
  () => ({ changed: new Set<string>() as Set<string> | null, timer: undefined as ReturnType<typeof setTimeout> | undefined }),
  (soon) => clearTimeout(soon.timer),
);

/** Gives the window's shared state the file list asked again, and the panes read as kept (refreshTree, layoutRestored). */
export function useWorkspaceTree(ctx: WorkspaceTreeContext) {
  const state = useShellState();
  const { api, ready, editingSettings, files, layout } = state;
  const { folderMarks, orders, folderIcons, openPaths } = ctx;
  const queries = useQueryClient();

  // Refreshes overlap (a file made here, work arriving from another device): an
  // answer is shown only if no later one has been, and only for the workspace
  // still open. A move shown at once (showMoved) counts as a later one: an answer
  // asked before it would put back the order it changed (the next key on the
  // moved row then working from that), and the move's own refresh follows it.
  let treeAsked = 0;
  let treeShown = 0;

  /** The panes as kept from before (0178), until the file list has said whether their files are still there. */
  let restored = false;
  /** The panes were read as kept from before (0178): the next file list closes the tabs of files gone since. */
  const layoutRestored = () => {
    restored = true;
  };
  /**
   * Tabs of files gone close (0178), as the host's list has them: those kept from before, whose files may have gone since
   * (deleted, renamed, on another device or while the page was away); and those not shown, whose files went since the
   * list before (`before`). A file shown is followed where it went (shownMissing). Nothing
   * left open is a blank page (0097), not a main pane with nothing in it (0136).
   */
  function closeGone(listed: readonly { path: string }[], before: ReadonlySet<string>) {
    const now = new Set(listed.map((f) => f.path));
    const shown = new Set(openPaths());
    const kept = restored;
    restored = false;
    // Not a file being renamed or moved here, the host not having answered yet: it has often done so already, so
    // the list no longer has it (since 0204's feed, the list is asked again as the host commits); its tabs follow it
    // once it answers, or, cut off, from the next list (settleCutOff). Closed now, they were lost.
    const moving = (p: string) => [...state.renaming()].some((m) => p === m.from || p.startsWith(`${m.from}/`));
    const left = L.closeWhere(layout.value, (t) => t.kind === 'file' && !state.drafts().has(t.path) && !moving(t.path) && !now.has(t.path) && (kept || (before.has(t.path) && !shown.has(t.path))));
    if (kept && left !== layout.value) ctx.closingKept();
    layout.value = left;
    for (const p of openPaths()) if (before.has(p) && !now.has(p) && !state.drafts().has(p) && !moving(p)) ctx.shownMissing(p);
    // Files chosen together and shown (0150), none of them here now (moved to another workspace, deleted): closed
    // too, as nothing is left to show.
    const here = (p: string) => (p.endsWith('/') ? listed.some((f) => f.path.startsWith(p)) : now.has(p));
    layout.value = L.closeWhere(layout.value, (t) => t.kind === 'folder' && !!t.paths?.length && !t.paths.some((p) => here(p) || moving(p.replace(/\/$/, ''))));
  }
  /**
   * The file list asked for again. `features`: whether which features are on may have changed with the files, so they
   * are asked again too (a merge, a sync, files brought in); not where nothing in `.kuraa/` changed, nor on the list's
   * first asking, when they are asked for beside it (0911: the features asked three times as a workspace opened).
   * `keepError`: what was just said to be wrong stays said (1118), where a list read well otherwise takes it away.
   */
  async function refreshTree(selectPath?: string | null, o: { features?: boolean; keepError?: boolean } = {}) {
    const asked = api.value;
    const from = state.path.value;
    const n = ++treeAsked;
    try {
      const [ws, tree] = await Promise.all([asked.workspace(), asked.tree(true)]);
      if (asked !== api.value) return;
      if (n > treeShown) {
        treeShown = n;
        const before = new Set(files.value.map((f) => f.path));
        state.workspace.value = ws;
        files.value = tree.files;
        startMark('files');
        folderMarks.value = tree.folders ?? [];
        orders.value = tree.orders ?? {};
        folderIcons.value = tree.folderIcons ?? {};
        if (!o.keepError) state.error.value = null;
        state.settleCutOff(new Set(tree.files.map((f) => f.path)), new Set(openPaths()));
        // From the list as the page last had it (1100), no tab is closed: the host's says what is gone, a moment later;
        // one that says the same is not taken again (onOtherwise, below), so its tabs are closed as it says so.
        if (!isLast(tree)) closeGone(tree.files, before);
        else void saidSame(tree).then((same) => {
          if (same && asked === api.value && n === treeShown) closeGone(tree.files, before);
        });
        // Which features are on may have come with the files (a merge): asked again.
        if (o.features !== false) void ctx.loadFeatures();
      }
      // Only if nothing else was opened meanwhile: a late answer does not take the person back to what they left (0134).
      if (selectPath && state.path.value === from) state.select(selectPath);
    } catch (e) {
      if (asked === api.value) state.fail(e);
    }
  }

  // Asked as the workspace opens: its features are asked for beside it (featureStatus), not again after it.
  watch([api, editingSettings, ready], () => {
    if (!editingSettings.value && ready.value) void refreshTree(undefined, { features: false });
  }, { immediate: true });

  // Begun from the files as the page last had them (1100), and the host's are others, or did not come: asked again.
  onScopeDispose(onOtherwise((at) => {
    if (/\/api\/(workspace|tree\?shown=1)$/.test(at) && at.startsWith(`${api.value.baseUrl}/`) && ready.value && !editingSettings.value) void refreshTree(undefined, { features: false });
  }));

  // The workspace's change feed (0204): the host says when its files change, to this page whatever it shows (a
  // document, a PDF, a component's page, a folder's view, nothing), and which. The list is asked for again a moment
  // after (a burst of changes, and the room's word for the same, once); a file shown as it is (a PDF) that changed is
  // drawn again. Followed as long as the workspace is open, and come again after the host or the network was away.
  /**
   * Each shown file's drawing, by path: one more each time the file changes, which draws it afresh (its FeatureMount's
   * key). The open workspace's (1000 R6): another's file of the same path starts from its own.
   */
  const shownDrawn = computed(() => state.scope.value.of(DRAWN).value);
  /**
   * The list asked again a moment after a change is said: the open workspace's (1000 R6), held by its scope and stopped
   * as it is left, so that what one workspace said changed is never taken for the next one's files of the same paths.
   */
  function treeSoon(paths: string[] | null = []) {
    const here = state.scope.value;
    const soon = here.of(SOON);
    if (!paths) soon.changed = null;
    else if (soon.changed) for (const p of paths) soon.changed.add(p);
    clearTimeout(soon.timer);
    soon.timer = setTimeout(() => {
      if (!here.isOpen()) return;
      const changed = soon.changed;
      soon.changed = new Set();
      // The features are said in `.kuraa/` (features.json, the workspace's settings): asked again only where that changed.
      const features = !changed || [...changed].some((p) => p === '.kuraa' || p.startsWith('.kuraa/'));
      const shown = openPaths().filter((p) => ctx.shownAt(p) && (!changed || changed.has(p)));
      if (shown.length) {
        const drawn = here.of(DRAWN);
        const next = new Map(drawn.value);
        for (const p of shown) next.set(p, (next.get(p) ?? 0) + 1);
        drawn.value = next;
      }
      if (!editingSettings.value && ready.value) void refreshTree(undefined, { features });
    }, 150);
  }
  onBeforeUnmount(() => clearTimeout(state.scope.value.of(SOON).timer));
  watch([api, ready], ([a, isReady], _was, onCleanup) => {
    if (!isReady) return;
    const host = a;
    // Its devices and people, your backups, the downloads (0622): read again as the feed says they changed.
    const told = (what: FeedTopic) => {
      host.changeHeard();
      if (what === 'downloads') ctx.toolsChanged();
      // The hub's, not this host's: kept under the hub.
      else if (what === 'notifications') ctx.notificationsChanged();
      else void queries.invalidateQueries({ queryKey: hostQueryKey(host, what) });
    };
    onCleanup(followChanges(() => host.changesSocket(), {
      files: (paths) => {
        // A reading on its way may be from before the change: what is asked for it now is asked afresh (1000 A4).
        host.changeHeard();
        // What shows a file that was not there looks again (0882: a document's images), then the list.
        filesChanged(host.baseUrl);
        treeSoon(paths);
      },
      // Again after being away: anything may have changed meanwhile. The first time, only the list (drawn just now).
      ready: (first, says) => {
        feedSays(host, says);
        if (!first) host.changeHeard();
        treeSoon(first ? [] : null);
        if (!first) {
          void ctx.loadYou();
          ctx.heardAgain();
          for (const what of says) told(what);
        }
      },
      told,
      // Your settings, changed here or on another computer of yours (0205).
      you: () => void ctx.loadYou(),
      // A component's word to its client halves (0305; 0298: its part for the person, a device synced): a set's list, the
      // corkboard, a device's marks, shown with no document open too.
      feature: (feature, message) => ctx.featureMessage(feature, message as Json),
      // A host on this device come to again every few seconds at the most (0985).
    }, hostOnThisDevice(host.baseUrl) ? { mostMs: HERE_MOST_MS } : {}));
  }, { immediate: true });

  /**
   * A file or folder moved (or several, 1118), or a folder arranged, shown at once (0093): the file
   * list and the folders' orders as they will be, while the host moves it,
   * commits it and keeps the order; then the host's own list, as after any
   * change (refreshTree). Where it fails, the list as the host has it again, and
   * why (FileActions says). Not where the open document moves with it: the
   * editor follows it once the host has moved it, as before. Nor where it would
   * give two files one path (1118), which the host refuses: a row would be drawn twice.
   */
  async function movedAtOnce(from: readonly string[], folder: string, names: string[] | null, done: () => Promise<boolean | undefined> | undefined): Promise<boolean> {
    from = from.map((f) => f.replace(/\/+$/, ''));
    folder = folder.replace(/\/+$/, '');
    // Begun before it is shown: what undoes it takes the files and the orders as they were (fileOps.ts), and taken once
    // the move was shown, they were the moved ones: undone, it came back at the top, or an arranging was not undone.
    const asked = done();
    if (!openPaths().some((open) => from.some((f) => open === f || open.startsWith(`${f}/`))) && !clash(from, folder)) for (const f of from) showMoved(f, folder, names);
    const ok = (await asked) ?? false;
    if (!ok) await refreshTree(undefined, { keepError: true });
    return ok;
  }
  /** Whether two would have one path in the folder: two moved there, or one moved and one there already. */
  function clash(from: readonly string[], folder: string): boolean {
    const at = folder ? `${folder}/` : '';
    const to = from.filter((f) => f.slice(0, f.lastIndexOf('/') + 1) !== at).map((f) => at + f.slice(f.lastIndexOf('/') + 1));
    return new Set(to).size < to.length || files.value.some((f) => to.some((p) => f.path === p || f.path.startsWith(`${p}/`)));
  }
  function showMoved(from: string, folder: string, names: string[] | null) {
    const name = from.slice(from.lastIndexOf('/') + 1);
    const fromDir = from.includes('/') ? from.slice(0, from.lastIndexOf('/')) : '';
    const to = folder ? `${folder}/${name}` : name;
    const moved = (p: string) => (p === from ? to : p.startsWith(`${from}/`) ? to + p.slice(from.length) : p);
    if (to !== from) {
      files.value = files.value.map((f) => {
        const p = moved(f.path);
        if (p === f.path && !f.of) return f;
        return { ...f, path: p, ...(f.of ? { of: moved(f.of) } : {}) };
      });
    }
    const next: Record<string, string[]> = {};
    // A folder's own order, and those of the folders in it, go with it, and their icons.
    for (const [k, v] of Object.entries(orders.value)) next[to !== from ? moved(k) : k] = v;
    if (fromDir !== folder && next[fromDir]) next[fromDir] = next[fromDir].filter((n) => n !== name);
    if (names) next[folder] = names;
    else if (to !== from && next[folder] && !next[folder].includes(name)) next[folder] = [name, ...next[folder]];
    orders.value = next;
    if (to !== from) folderIcons.value = Object.fromEntries(Object.entries(folderIcons.value).map(([k, v]) => [moved(k), v]));
    // Shown as the newest: refreshes asked before it are passed over when they answer (above refreshTree).
    treeShown = ++treeAsked;
  }

  /**
   * A file or folder being deleted, gone from the list at once, as a move is shown (above): a large folder took the host
   * seconds on a phone, and stayed meanwhile as if the delete had not been asked. Where it fails, the list as the host
   * has it again (FileActions says why, and asks for it).
   */
  function removedAtOnce(path: string) {
    path = path.replace(/\/+$/, '');
    const gone = (p: string) => p === path || p.startsWith(`${path}/`);
    files.value = files.value.filter((f) => !gone(f.path));
    treeShown = ++treeAsked;
  }

  state.give({ refreshTree, layoutRestored, treeSoon, movedAtOnce, removedAtOnce, shownDrawn: () => shownDrawn.value });
  return { refreshTree, layoutRestored, treeSoon, shownDrawn, movedAtOnce, removedAtOnce };
}
