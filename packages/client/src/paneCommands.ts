// What is done to the panes and their tabs (0178, 0192, App.vue's): something opened in them, a tab shown, closed,
// gone back or forward in, the pane beside opened or closed, a tab's menu, a split resized, and drops on the panes.
import type { Ref, ShallowRef } from 'vue';
import type { OpenIn } from '@kuraa-writer/page-kit';
import type { TreeFile } from './api.js';
import type { ContextItem as MenuItem } from './ContextMenu.vue';
import * as L from './layout.js';
import { usePaneDrops, type DropZone } from './paneDrops.js';
import { S } from './strings.js';

export interface PaneCommandsContext {
  layout: ShallowRef<L.Layout>;
  tabOf: (group: string) => L.Tab | null;
  files: Readonly<Ref<TreeFile[]>>;
  /** The components' pages and folder views in use (whose tabs are still there to go back to). */
  pages: () => { key: string }[];
  folderViews: () => { key: string }[];
  /** What a renamed file's room left for the room at its new name (0136) let go of, but what is carried to `path`. */
  letGoOfCarried: (path: string) => void;
  /** The core's own menu, open (ContextMenu). */
  coreMenu: ShallowRef<{ x: number; y: number; items: MenuItem[] } | null>;
  /** One pane seen at a time (0343): none offered beside. */
  narrow: () => boolean;
}

export function usePaneCommands(ctx: PaneCommandsContext) {
  const { layout, tabOf, files, coreMenu } = ctx;

  /**
   * Open something in the panes (0192): its tab shown where the pane has one; else in place of what the active pane's
   * tab shows (`here`, the way back kept), a tab of its own (`tab`), or beside (`beside`); in a group said, if one is.
   * Or in a peek over them (0488: `side-peek`, `center-peek`). From a peek, a tab or a pane beside is the page's: the
   * peek closed first.
   */
  function openTarget(target: L.TabTarget, o: { in?: OpenIn; group?: string } = {}) {
    if (o.in === 'side-peek' || o.in === 'center-peek') {
      layout.value = L.peek(layout.value, target, o.in === 'side-peek' ? 'side' : 'center');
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
    ctx.letGoOfCarried(next);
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

  /** Whether a peek is open and worked in (0488). */
  const inPeek = () => !!layout.value.peek && layout.value.active === layout.value.peek.group;
  /**
   * A pane made the active one (a click or the focus in it): what is open is its tab's. A pane under a peek, so: the
   * peek closed (0488), as a click outside it closes it.
   */
  function activateGroup(group: string) {
    if (layout.value.peek && group !== layout.value.peek.group && layout.value.groups[group]) layout.value = L.closePeek(layout.value);
    if (layout.value.active !== group && layout.value.groups[group]) layout.value = L.activate(layout.value, group);
  }
  /** The peek closed (0488: its ×, Esc, a click outside it). */
  function closePeek() {
    layout.value = L.closePeek(layout.value);
  }
  /** The peek shown the other way (0488): at the page's right, or in its middle. */
  function turnPeek() {
    const p = layout.value.peek;
    if (p) layout.value = { ...layout.value, peek: { ...p, how: p.how === 'side' ? 'center' : 'side' } };
  }
  /** What the peek shows, opened as a page (0488): in place of what the page shows, or beside it. */
  function unpeek(where: 'here' | 'beside') {
    layout.value = L.unpeek(layout.value, where === 'beside' && ctx.narrow() ? 'here' : where);
  }
  function showTab(group: string, tab: string) {
    layout.value = L.activate(layout.value, group, tab);
  }
  function closeTab(group: string, tab: string) {
    layout.value = L.close(layout.value, group, tab);
  }
  /** Whether what a tab showed before is still there to go back to: its file, its folder view, its page (0192). */
  function stillThere(t: L.TabTarget): boolean {
    if (t.kind === 'file') return files.value.some((f) => f.path === t.path);
    if (t.kind === 'page') return ctx.pages().some((p) => p.key === t.page);
    return ctx.folderViews().some((v) => v.key === t.view) && (!t.folder || files.value.some((f) => f.path.startsWith(`${t.folder}/`)));
  }
  /** Back (-1) or forward (1) in the active pane's tab (0192), as a browser's tab goes. */
  function goTab(dir: -1 | 1, group = layout.value.active) {
    layout.value = L.go(layout.value, group, dir, stillThere);
  }
  /** The pane beside closed by ⌘' (0192), to be opened again as it was by the next. */
  let closedBeside: L.Group | null = null;
  /**
   * ⌘' (0192): the pane beside, opened or closed, the pane worked in staying the one worked in. Opened: as it was when
   * last closed, else what the active pane shows, again; closed: the one not worked in.
   */
  function toggleBeside() {
    layout.value = L.closePeek(layout.value);
    const order = L.groupOrder(layout.value);
    const here = layout.value.active;
    if (order.length > 1) {
      const other = order.find((g) => g !== here)!;
      closedBeside = layout.value.groups[other] ?? null;
      layout.value = L.removeGroup(layout.value, other);
      return;
    }
    const again = closedBeside?.tabs.filter((t) => stillThere(t)) ?? [];
    closedBeside = null;
    let next = again.length ? L.split(layout.value, here, 'right', again[0]!) : L.beside(layout.value, null);
    for (const t of again.slice(1)) next = L.open(next, t, { tab: true });
    layout.value = L.activate(next, here);
  }
  /** Open beside (a file's menu, ⌥-click): in the other pane, else in a new one at the right (0192). */
  function openToSide(p: string) {
    select(p, { in: 'beside' });
  }
  /** A pane closed, with all its tabs (0192: its × while there are two); the one beside then all of the area. */
  function closePane(group: string) {
    closedBeside = layout.value.groups[group] ?? null;
    layout.value = L.removeGroup(layout.value, group);
  }
  /** A tab's right-click menu. */
  function tabMenu(group: string, tab: string, at: { x: number; y: number }) {
    const t = layout.value.groups[group]?.tabs.find((x) => x.id === tab);
    if (!t) return;
    const two = L.groupOrder(layout.value).length > 1;
    const other = L.groupOrder(layout.value).find((g) => g !== group);
    const items: MenuItem[] = [
      { label: S.panes.closeTab, run: () => closeTab(group, tab), testid: 'tab-menu:close' },
      { label: S.panes.closeOthers, run: () => (layout.value = L.closeOthers(layout.value, group, tab)), testid: 'tab-menu:close-others' },
    ];
    // A pane beside is not offered where it could not be seen (0343); a tab is still moved to the other, where one is.
    if (two) items.push({ label: S.panes.moveBeside, run: () => (layout.value = L.move(layout.value, group, tab, other!)), testid: 'tab-menu:move-beside', divided: true });
    else if (!ctx.narrow()) items.push({ label: S.panes.openBeside, run: () => (layout.value = L.split(layout.value, group, 'right', t)), testid: 'tab-menu:open-beside', divided: true });
    coreMenu.value = { x: at.x, y: at.y, items };
  }
  /**
   * Drops on the panes (0178): a tab or a file from the file tree, into a pane, or a new one at its side. The layout
   * takes any; what the app offers (0192) is a pane beside, to the left or right, while there is one.
   */
  const drops = usePaneDrops({
    sides: () => (L.groupOrder(layout.value).length < L.MAX_GROUPS ? ['left', 'right'] : []),
    onlyTab: (group, tab) => {
      const g = layout.value.groups[group];
      return !!g && g.tabs.length === 1 && g.tabs[0]!.id === tab;
    },
    onPane: (d, z: DropZone) => {
      if (d.kind === 'tab') {
        layout.value = z.side === 'middle' ? L.move(layout.value, d.group, d.tab, z.group) : L.moveToSide(layout.value, d.group, d.tab, z.group, z.side);
      } else if (z.side === 'middle') select(d.path, { group: z.group, in: 'tab' });
      else layout.value = L.split(layout.value, z.group, z.side, { kind: 'file', path: d.path });
    },
    onStrip: (d, group, index) => {
      if (d.kind === 'tab') {
        // Within its own strip, an index past itself counts without it.
        const from = layout.value.groups[d.group]?.tabs.findIndex((t) => t.id === d.tab) ?? -1;
        layout.value = L.move(layout.value, d.group, d.tab, group, d.group === group && from >= 0 && from < index ? index - 1 : index);
      } else {
        select(d.path, { group, in: 'tab' });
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

  return { openTarget, select, openFolderTab, activateGroup, showTab, closeTab, stillThere, goTab, toggleBeside, openToSide, closePane, tabMenu, drops, resizeSplit, closePeek, unpeek, turnPeek };
}
