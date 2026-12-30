// What is done to the panes and their tabs (0178, 0192, 0489, App.vue's): something opened in them, a tab shown, closed,
// gone back or forward in, a pane split either way or along an edge of the whole area, moved, closed, a tab's menu and a
// pane's, a split resized, and drops on the panes.
import type { ShallowRef } from 'vue';
import type { OpenIn } from '@kuraa-writer/page-kit';
import type { ContextItem as MenuItem } from './ContextMenu.vue';
import * as L from './layout.js';
import { loadPeekHow, savePeekHow } from './peekHow.js';
import { usePaneDrops, type Dragged, type Where } from './paneDrops.js';
import { useShellState } from './shellState.js';
import { S } from './strings.js';
import { wayIn, type Room } from './waysToOpen.js';
import { scopeKind } from './workspaceScope.js';

/** The last pane closed by its × or its menu (0192), for ⌘' to open again as it was: the open workspace's (1000 R6). */
const LAST_CLOSED = scopeKind('the pane last closed', () => ({ group: null as L.Group | null }));

/**
 * The window's shared state (0635) gives the rest: the panes, the files and the same by path, and the note (where a split
 * asked for by a key or by name has no room, 0489). Gives it `select`, a file opened.
 */
export interface PaneCommandsContext {
  /** The components' pages and folder views in use (whose tabs are still there to go back to). */
  pages: () => { key: string }[];
  folderViews: () => { key: string }[];
  /** A folder as a tab shows it, in the view it opens in (folderViews.ts); null for a path that is no folder. */
  folderTarget: (path: string) => L.TabTarget | null;
  /** The core's own menu, open (ContextMenu). */
  coreMenu: ShallowRef<{ x: number; y: number; items: MenuItem[] } | null>;
  /** One pane seen at a time (0343): none offered beside. */
  narrow: () => boolean;
  /** What the window has room for, and whether the shell can open another (1016). */
  room: () => Room;
  /** Something opened in a window of its own, by the shell (1016): whether it was. */
  openWindow: (target: L.TabTarget) => boolean;
  /** A document just made here (newFiles.ts): this person's to write in at once, the cursor in its text. */
  created: (path: string) => void;
  /** A document opened as it is made, written in before it is there (writingAhead.ts, 1036). */
  ahead: { begin(id: string, title: string): void; made(id: string, path: string): void; failed(id: string): boolean };
  /** The main area's size now, in CSS pixels (0489: what room each pane would have); null before it is drawn. */
  area: () => { w: number; h: number } | null;
  /** The focus put in a pane gone to by its key (0993): its document, where it shows one; else out of the pane left. */
  focusPane: (group: string) => void;
}

export function usePaneCommands(ctx: PaneCommandsContext) {
  const state = useShellState();
  const { layout, files } = state;
  const { tabOf } = state.panes;
  const { coreMenu } = ctx;
  /** Said where a split asked for by a key or by name has no room (0489). */
  const noRoom = () => state.notify(S.panes.noRoom);

  /**
   * Open something in the panes (0192): its tab shown where the pane has one; else in place of what the active pane's
   * tab shows (`here`, the way back kept), a tab of its own (`tab`), or beside (`beside`); in a group said, if one is.
   * Or in a peek over them (0490: `side-peek`, `center-peek`; `peek`, shown as the last one was, 0596). From a peek, a
   * tab or a pane beside is the page's: the peek closed first. A way that does not fit the window as it is now is the one
   * standing for it (1016, waysToOpen.ts); in a window of its own (`window`), the shell's.
   */
  function openTarget(target: L.TabTarget, o: { in?: OpenIn; group?: string } = {}) {
    if (!o.group && o.in) o = { ...o, in: wayIn(ctx.room(), o.in) };
    if (o.in === 'window') {
      if (ctx.openWindow(target)) return;
      // Not opened (a browser that blocks them): a tab, as where there are none.
      o = { in: 'tab' };
    }
    if (o.in === 'side-peek' || o.in === 'center-peek' || o.in === 'peek') {
      const how = o.in === 'peek' ? loadPeekHow() : o.in === 'side-peek' ? 'side' : 'center';
      layout.value = L.peek(layout.value, target, how);
      savePeekHow(how);
      return;
    }
    if (!o.group && (o.in === 'tab' || o.in === 'beside') && inPeek()) layout.value = L.closePeek(layout.value);
    if (o.in === 'beside' && !o.group) layout.value = L.beside(layout.value, target);
    else layout.value = L.open(layout.value, target, { group: o.group, tab: o.in === 'tab' });
  }
  /** Open a file (0178, 0192), as `openTarget`. */
  function select(next: string | null, o: { in?: OpenIn; group?: string } = {}) {
    if (next === null) return;
    // What a renamed file's room left for the room at its new name (0136) is for that file alone.
    state.rooms.value?.letGoOfCarried(next);
    openTarget({ kind: 'file', path: next }, o);
  }
  /**
   * A folder in one of its views, opened (0096, 0178, 0192): in place of the same folder's tab in another view, where
   * that is shown, and of files chosen together where others were (0150: choosing one more is no step to go back to).
   */
  function openFolderTab(target: Extract<L.TabTarget, { kind: 'folder' }>, how: OpenIn = 'here') {
    const g = layout.value.active;
    const t = tabOf(g);
    const same = t?.kind === 'folder' && t.folder === target.folder && (t.paths ?? []).join('\n') === (target.paths ?? []).join('\n');
    const chosenAgain = t?.kind === 'folder' && !!t.paths && !!target.paths;
    if (how === 'here' && ((same && t.view !== target.view) || chosenAgain)) layout.value = L.retarget(layout.value, g, t!.id, target);
    else openTarget(target, { in: how });
  }

  /**
   * A document still being made, opened at once (1016): its title where it will be, then the document there, the cursor in
   * its text (`created`), which can be typed from the start (1036). Failed, its tab goes back or closes, unless words
   * were typed in it; closed meanwhile, or another workspace opened, nothing more.
   */
  function openWhenMade(title: string, made: Promise<string>, o: { in?: OpenIn } = {}) {
    const here = state.scope.value;
    const ready = async () => {
      const path = await made;
      if (here.isOpen() && !state.fileByPath.value.has(path)) await state.refreshTree();
      return path;
    };
    // A window of its own shows a document there is.
    if (o.in && wayIn(ctx.room(), o.in) === 'window') {
      void ready().then((path) => here.isOpen() && select(path, o), () => undefined);
      return;
    }
    const making = L.newId('m');
    openTarget({ kind: 'making', making, title }, o);
    ctx.ahead.begin(making, title);
    void ready().then((path) => {
      ctx.ahead.made(making, path);
      const at = here.isOpen() ? L.makingAt(layout.value, making) : null;
      if (!at) return;
      ctx.created(path);
      layout.value = L.retarget(layout.value, at.group, at.tab, { kind: 'file', path });
    }, () => {
      if (!ctx.ahead.failed(making) && here.isOpen()) layout.value = L.closeWhere(layout.value, (t) => t.kind === 'making' && t.making === making);
    });
  }

  /** Whether a peek is open and worked in (0490). */
  const inPeek = () => !!layout.value.peek && layout.value.active === layout.value.peek.group;
  /**
   * A pane made the active one (a click or the focus in it): what is open is its tab's. A pane under a peek, so: the
   * peek closed (0490), as a click outside it closes it.
   */
  function activateGroup(group: string) {
    if (layout.value.peek && group !== layout.value.peek.group && layout.value.groups[group]) layout.value = L.closePeek(layout.value);
    if (layout.value.active !== group && layout.value.groups[group]) layout.value = L.activate(layout.value, group);
  }
  /** The peek closed (0490: its ×, Esc, a click outside it). */
  function closePeek() {
    layout.value = L.closePeek(layout.value);
  }
  /** The peek shown the other way (0490): at the page's right, or in its middle; the way the next `peek` shows (0596). */
  function turnPeek() {
    const p = layout.value.peek;
    if (!p) return;
    const how = p.how === 'side' ? 'center' : 'side';
    layout.value = { ...layout.value, peek: { ...p, how } };
    savePeekHow(how);
  }
  /** What the peek shows, opened as a page (0490): in place of what the page shows, or beside it. */
  function unpeek(where: 'here' | 'beside') {
    layout.value = L.unpeek(layout.value, where === 'beside' && ctx.narrow() ? 'here' : where);
  }
  function showTab(group: string, tab: string) {
    layout.value = L.activate(layout.value, group, tab);
  }
  /** The next (1) or the previous (-1) tab of the pane worked in, round (0993: ⌃Tab, ⌃⇧Tab). */
  function stepTab(step: -1 | 1) {
    layout.value = L.stepTab(layout.value, layout.value.active, step);
  }
  /** A tab of the pane worked in by its place, 9 its last (0993: ⌃1–⌃9). */
  function showTabAt(n: number) {
    layout.value = L.tabAt(layout.value, layout.value.active, n);
  }
  /** The next (1) or the previous (-1) pane worked in, round, the focus in it (0993: ⌃`, ⌃⇧`). */
  function stepPane(step: -1 | 1) {
    const group = L.paneAfter(layout.value, step);
    if (!group) return;
    activateGroup(group);
    ctx.focusPane(group);
  }
  /** The pane on a side of the one worked in gone to (1117: ⌥⌘ and an arrow), the focus in it. */
  function goToPane(side: L.Side) {
    const group = L.paneToward(layout.value, side);
    if (!group) return;
    activateGroup(group);
    ctx.focusPane(group);
  }
  /** The pane worked in moved that way (1117: with ⇧): its place taken by the one there, as one dropped on another's middle. */
  function movePane(side: L.Side) {
    const l = L.closePeek(layout.value);
    const to = L.paneToward(l, side);
    if (to) layout.value = L.swap(l, l.active, to);
  }
  /** The tab shown in the pane worked in moved along its row, and past its end into the pane there (1117). */
  function moveTab(step: -1 | 1) {
    layout.value = L.moveTabBy(layout.value, step);
  }
  function closeTab(group: string, tab: string) {
    layout.value = L.close(layout.value, group, tab);
  }
  /** Whether what a tab showed before is still there to go back to: its file, its folder view, its page (0192). */
  function stillThere(t: L.TabTarget): boolean {
    if (t.kind === 'file') return state.fileByPath.value.has(t.path);
    if (t.kind === 'making') return false;
    if (t.kind === 'page') return ctx.pages().some((p) => p.key === t.page);
    return ctx.folderViews().some((v) => v.key === t.view) && (!t.folder || files.value.some((f) => f.path.startsWith(`${t.folder}/`)));
  }
  /** Back (-1) or forward (1) in the active pane's tab (0192), as a browser's tab goes. */
  function goTab(dir: -1 | 1, group = layout.value.active) {
    layout.value = L.go(layout.value, group, dir, stillThere);
  }
  /**
   * A layout the app would make, if each pane keeps room enough to be used (0489: `L.fits`, in the main area as it is
   * now); null where one would not, or where one pane is seen at a time (0343), or where it changes nothing.
   */
  function fitting(next: L.Layout): L.Layout | null {
    if (next === layout.value || ctx.narrow()) return null;
    const area = ctx.area();
    return !area || L.fits(layout.value, next, area) ? next : null;
  }
  /** A layout made, where one was. */
  const apply = (next: L.Layout | null) => {
    if (next) layout.value = next;
  };
  /** What a pane shows, again: for a pane made beside it. */
  const shownIn = (group: string): L.TabTarget | null => {
    const t = tabOf(group);
    return t ? L.targetOf(t) : null;
  };
  /** The last pane closed by its × or its menu (0192), for ⌘' to open again as it was, while there is one pane: the open workspace's. */
  const lastClosed = () => state.scope.value.of(LAST_CLOSED);
  /**
   * ⌘' and ⇧⌘' (0489, which makes 0192's ⌘' a split): a pane to the right of a pane (the active one, unless said) or
   * below it, showing what it shows, again; the pane worked in stays the one worked in. While there is one pane, ⌘'
   * opens the pane last closed as it was, where it was closed and its tabs are still there.
   */
  function splitLayout(side: 'right' | 'down', group = layout.value.active): L.Layout | null {
    // Over a peek (0490): the page's pane split, the peek closed.
    const l = L.closePeek(layout.value);
    if (!l.groups[group]) group = l.active;
    const again = side === 'right' && L.groupOrder(l).length === 1 ? lastClosed().group?.tabs.filter((t) => stillThere(t)) ?? [] : [];
    let next = L.split(l, group, side, again[0] ?? shownIn(group));
    for (const t of again.slice(1)) next = L.open(next, t, { tab: true });
    return fitting(L.activate(next, l.active));
  }
  function splitPane(side: 'right' | 'down', group = layout.value.active) {
    const next = splitLayout(side, group);
    if (!next) {
      if (!ctx.narrow()) noRoom();
      return;
    }
    if (side === 'right' && L.groupOrder(layout.value).length === 1) lastClosed().group = null;
    layout.value = next;
  }
  /** A pane along an edge of the whole area (0489: the window split), showing what the active one shows, again. */
  function splitWindowLayout(side: 'right' | 'down'): L.Layout | null {
    const l = L.closePeek(layout.value);
    if (L.groupOrder(l).length < 2) return null;
    return fitting(L.activate(L.splitEdge(l, side, shownIn(l.active)), l.active));
  }
  function splitWindow(side: 'right' | 'down') {
    const next = splitWindowLayout(side);
    if (next) layout.value = next;
    else if (!ctx.narrow()) noRoom();
  }
  /** A pane closed, with all its tabs (its ×, its menu); its room to the one before it (0178). */
  function closePane(group: string) {
    if (L.groupOrder(layout.value).length < 2) return;
    lastClosed().group = layout.value.groups[group] ?? null;
    layout.value = L.removeGroup(layout.value, group);
  }
  /** The active pane closed (0489: by name), while there are several. */
  function closeActivePane() {
    closePane(layout.value.active);
  }
  /** A tab's right-click menu. */
  function tabMenu(group: string, tab: string, at: { x: number; y: number }) {
    const t = layout.value.groups[group]?.tabs.find((x) => x.id === tab);
    if (!t) return;
    const order = L.groupOrder(layout.value);
    const next = order[order.indexOf(group) + 1] ?? order[order.indexOf(group) - 1];
    const items: MenuItem[] = [
      { label: S.panes.closeTab, run: () => closeTab(group, tab), testid: 'tab-menu:close' },
      { label: S.panes.closeOthers, run: () => (layout.value = L.closeOthers(layout.value, group, tab)), testid: 'tab-menu:close-others' },
    ];
    // What it shows, again in a pane to the right or below (0489), where there is room for one (none where one pane is
    // seen at a time, 0343); and moved to the pane after its own, where there are several.
    let divided = true;
    const splitTab = (side: 'right' | 'down') => fitting(L.activate(L.split(layout.value, group, side, t), layout.value.active));
    for (const side of ['right', 'down'] as const) {
      if (!splitTab(side)) continue;
      // Made again as it is chosen: the layout may have changed while the menu was open.
      items.push({ label: side === 'right' ? S.panes.splitRight : S.panes.splitDown, run: () => apply(splitTab(side)), testid: `tab-menu:split-${side}`, divided });
      divided = false;
    }
    if (next) items.push({ label: S.panes.moveToNext, run: () => (layout.value = L.move(layout.value, group, tab, next)), testid: 'tab-menu:move-beside', divided });
    coreMenu.value = { x: at.x, y: at.y, items };
  }
  /**
   * A pane's menu (0489: its grip, clicked or by the keys): split it either way, move it along an edge of the whole
   * area, close it. Only what would leave every pane room enough is offered.
   */
  function paneMenu(group: string, at: { x: number; y: number }) {
    if (!layout.value.groups[group]) return;
    const items: MenuItem[] = [];
    // Each made again as it is chosen: the layout may have changed while the menu was open.
    for (const side of ['right', 'down'] as const) {
      if (splitLayout(side, group)) items.push({ label: side === 'right' ? S.panes.splitRight : S.panes.splitDown, run: () => apply(splitLayout(side, group)), testid: `pane-menu:split-${side}` });
    }
    let divided = true;
    const toEdge = (edge: L.Side) => fitting(L.moveGroup(layout.value, group, { edge }));
    for (const edge of ['left', 'right', 'up', 'down'] as const) {
      if (!toEdge(edge)) continue;
      items.push({ label: S.panes.moveToEdge(edge), run: () => apply(toEdge(edge)), testid: `pane-menu:edge-${edge}`, divided });
      divided = false;
    }
    if (L.groupOrder(layout.value).length > 1) items.push({ label: S.panes.closePane, run: () => closePane(group), testid: 'pane-menu:close', divided: true });
    coreMenu.value = { x: at.x, y: at.y, items };
  }
  /**
   * What a file dropped opens: the file, or the folder in its view; or, one of several chosen together (1118), all of them, as they are shown
   * already in the active pane while they are chosen (0150).
   */
  function targetOf(d: Extract<Dragged, { kind: 'file' }>): L.TabTarget {
    const t = d.together ? tabOf(layout.value.active) : null;
    return t?.kind === 'folder' && t.paths ? { kind: 'folder', view: t.view, folder: t.folder, paths: t.paths } : ctx.folderTarget(d.path) ?? { kind: 'file', path: d.path };
  }
  /** A file dropped into a pane: in a tab of its own there. */
  function openDragged(d: Extract<Dragged, { kind: 'file' }>, group: string) {
    const target = targetOf(d);
    if (target.kind === 'file') select(target.path, { group, in: 'tab' });
    else openTarget(target, { group, in: 'tab' });
  }
  /** The layout a drop would make (0489), where it may land: a new pane, or one moved, with room enough. */
  function landing(d: Dragged, w: Where): L.Layout | null {
    const l = layout.value;
    if ('edge' in w) {
      // With one pane its sides are the area's edges.
      if (L.groupOrder(l).length < 2) return null;
      if (d.kind === 'pane') return fitting(L.moveGroup(l, d.group, { edge: w.edge }));
      return fitting(d.kind === 'tab' ? L.moveToEdge(l, d.group, d.tab, w.edge) : L.splitEdge(l, w.edge, targetOf(d)));
    }
    if (w.side === 'middle') return null;
    if (d.kind === 'pane') return fitting(L.moveGroup(l, d.group, { group: w.group, side: w.side }));
    return fitting(d.kind === 'tab' ? L.moveToSide(l, d.group, d.tab, w.group, w.side) : L.split(l, w.group, w.side, targetOf(d)));
  }
  /**
   * Drops on the panes (0178, 0489): a tab or a file from the file tree into a pane, or a new pane at a side of one or
   * along an edge of the whole area; a pane, whole, beside another, along an edge, or swapped with another (its middle).
   */
  const drops = usePaneDrops({
    land: (d, w) => {
      if (!('edge' in w) && w.side === 'middle') {
        const l = layout.value;
        // A pane's only tab dropped back on its middle, or a pane on its own: nothing.
        if (d.kind === 'tab' && d.group === w.group && l.groups[w.group]?.tabs.length === 1) return null;
        if (d.kind === 'pane' && d.group === w.group) return null;
        return L.place(l).groups[w.group] ?? null;
      }
      const next = landing(d, w);
      return next ? L.place(next).groups[next.active] ?? null : null;
    },
    onDrop: (d, w) => {
      if (!('edge' in w) && w.side === 'middle') {
        if (d.kind === 'pane') layout.value = L.swap(layout.value, d.group, w.group);
        else if (d.kind === 'tab') layout.value = L.move(layout.value, d.group, d.tab, w.group);
        else openDragged(d, w.group);
        return;
      }
      const next = landing(d, w);
      if (next) layout.value = next;
    },
    onStrip: (d, group, index) => {
      if (d.kind === 'pane') layout.value = L.joinGroup(layout.value, d.group, group, index);
      else if (d.kind === 'tab') {
        // Within its own strip, an index past itself counts without it.
        const from = layout.value.groups[d.group]?.tabs.findIndex((t) => t.id === d.tab) ?? -1;
        layout.value = L.move(layout.value, d.group, d.tab, group, d.group === group && from >= 0 && from < index ? index - 1 : index);
      } else {
        openDragged(d, group);
        // Where it was dropped among the tabs.
        const g = layout.value.groups[group]!;
        layout.value = L.move(layout.value, group, g.shown!, group, index);
      }
    },
  });
  /** A split's shares, as its divider was dragged. */
  function resizeSplit(at: number[], sizes: number[]) {
    layout.value = L.resize(layout.value, at, sizes);
  }

  // A file opened, for the composables made before this that open one (the file list, new files).
  state.give({ select });
  return { openTarget, select, openWhenMade, openFolderTab, activateGroup, showTab, stepTab, showTabAt, stepPane, goToPane, movePane, moveTab, closeTab, stillThere, goTab, splitPane, splitWindow, closePane, closeActivePane, tabMenu, paneMenu, drops, resizeSplit, closePeek, unpeek, turnPeek };
}
