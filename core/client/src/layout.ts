// The main area's panes (0178, 0192): a tree of splits, each a row or a column of what is in it, and at its leaves
// groups, each with its tabs, one of them shown. One group is the active one: the open document is its tab's, and
// what is opened goes there: in place of what its tab shows (the tab keeping the way back, as a browser's tab does), in
// a tab of its own (⌘), or beside (⌥). Plain data and pure functions: every change makes a new layout, so the app
// keeps one in a ref, draws it, and keeps it in the browser as JSON. The tree is any shape (0178), and the app offers
// it all (0489, after 0192's two side by side): a pane split either way, a pane along an edge of the whole area, a pane
// moved or two swapped, as far as each pane keeps room enough to be used (`fits`).

import type { Json } from '@kuraa-writer/feature-kit';

/**
 * What a tab shows: a file, a folder (or files chosen together, 0150) in one of the folder views, or a page of a
 * component's own (0179: an item of a reference library), by `feature:page`, with what it shows.
 */
export type TabTarget =
  | { kind: 'file'; path: string }
  | { kind: 'folder'; view: string; folder: string; paths?: string[] }
  | { kind: 'page'; page: string; arg: Json }
  // A document still being made (1016), by its title: the document takes its place once it is there. Never kept.
  | { kind: 'making'; making: string; title: string };

/** A page's argument as it says which thing it shows: without the title that only names its tab. */
const pageKey = (arg: Json): string => {
  if (arg && typeof arg === 'object' && !Array.isArray(arg) && 'title' in arg) {
    const { title: _title, ...rest } = arg;
    return JSON.stringify(rest);
  }
  return JSON.stringify(arg);
};

export type Tab = TabTarget & {
  id: string;
  /** Where it showed before (0192), the latest last: Back goes to it. */
  back?: TabTarget[];
  /** Where Back came from, the nearest last: Forward goes to it. */
  forward?: TabTarget[];
};

/** Where something opened goes (0192, 0490): the contract's. */
export type { OpenIn } from '@kuraa-writer/page-kit';

/** How far back a tab remembers. */
export const HISTORY = 50;
/** The least room a pane is given where the app makes or moves one (0489), in CSS pixels: no count of panes, but this. */
export const MIN_PANE = { w: 300, h: 180 } as const;

export interface Group {
  id: string;
  tabs: Tab[];
  /** The tab shown, by id; null when the group has none. */
  shown: string | null;
}

export type Node = { group: string } | Split;
export interface Split {
  /** A row (side by side) or a column (one over the other). */
  dir: 'row' | 'column';
  children: Node[];
  /** Each child's share of the split, summing to 1. */
  sizes: number[];
}

export interface Layout {
  root: Node;
  groups: Record<string, Group>;
  /** The active group's id. */
  active: string;
  /**
   * A peek over the panes (0490): a group of `groups` that is not in the tree, drawn over the page at its right
   * (`side`) or in its middle (`center`), active while it is open; `from`, the pane it was opened from.
   */
  peek?: Peek;
}

/** How a peek is shown (0490): a sheet at the page's right, or a card in its middle. */
export type PeekHow = 'side' | 'center';
export interface Peek {
  group: string;
  how: PeekHow;
  /** The pane worked in when it was opened: worked in again when it closes. */
  from: string;
}

/** Where something lands beside a group: a side of it (a new group there). */
export type Side = 'left' | 'right' | 'up' | 'down';

/** The smallest share a pane is given by dragging a divider. */
export const MIN_SHARE = 0.1;

let made = 0;
/** A new id, unique in this page (and unlike any kept from before it). */
export const newId = (prefix: string): string => `${prefix}${Date.now().toString(36)}${(made++).toString(36)}`;

export const isSplit = (n: Node): n is Split => 'dir' in n;

/** A layout of one group, empty or with a tab. */
export function single(tab?: TabTarget): Layout {
  const id = newId('g');
  const tabs = tab ? [{ ...targetOf(tab), id: newId('t') }] : [];
  return { root: { group: id }, groups: { [id]: { id, tabs, shown: tabs[0]?.id ?? null } }, active: id };
}

/** Whether two targets are the same thing shown. */
export function sameTarget(a: TabTarget, b: TabTarget): boolean {
  if (a.kind === 'file' || b.kind === 'file') return a.kind === 'file' && b.kind === 'file' && a.path === b.path;
  if (a.kind === 'making' || b.kind === 'making') return a.kind === 'making' && b.kind === 'making' && a.making === b.making;
  if (a.kind === 'page' || b.kind === 'page') return a.kind === 'page' && b.kind === 'page' && a.page === b.page && pageKey(a.arg) === pageKey(b.arg);
  return a.view === b.view && a.folder === b.folder && (a.paths ?? []).join('\n') === (b.paths ?? []).join('\n');
}

/** What a tab shows, without its id or its history: for another tab, or its history, to show it. */
export function targetOf(t: TabTarget): TabTarget {
  if (t.kind === 'file') return { kind: 'file', path: t.path };
  if (t.kind === 'page') return { kind: 'page', page: t.page, arg: t.arg };
  if (t.kind === 'making') return { kind: 'making', making: t.making, title: t.title };
  return { kind: 'folder', view: t.view, folder: t.folder, ...(t.paths ? { paths: t.paths } : {}) };
}

/** A tab showing something else, with the history said (none kept where empty). */
function withTarget(t: Tab, target: TabTarget, back: TabTarget[] = t.back ?? [], forward: TabTarget[] = t.forward ?? []): Tab {
  return { ...targetOf(target), id: t.id, ...(back.length ? { back: back.slice(-HISTORY) } : {}), ...(forward.length ? { forward: forward.slice(-HISTORY) } : {}) };
}

/** The tab a group shows, if any. */
export const shownTab = (g: Group | undefined): Tab | null => (g && g.shown ? g.tabs.find((t) => t.id === g.shown) ?? null : null);

/** The groups in reading order: left to right, top to bottom, as the tree has them. */
export function groupOrder(l: Layout): string[] {
  const out: string[] = [];
  const walk = (n: Node) => (isSplit(n) ? n.children.forEach(walk) : out.push(n.group));
  walk(l.root);
  return out;
}

/**
 * Every group showing something: the tree's, in reading order, and a peek's over them (0490), which is in no tree. What
 * follows each pane's file (who may change it, its Source view) follows a peek's too.
 */
export const groupsShown = (l: Layout): string[] => [...groupOrder(l), ...(l.peek && l.groups[l.peek.group] ? [l.peek.group] : [])];

const withGroup = (l: Layout, g: Group): Layout => ({ ...l, groups: { ...l.groups, [g.id]: g } });

/**
 * Open something in a group (the active one, if none is said; 0192): its tab shown where the group has one; else, in
 * a tab of its own (`tab`, or a group showing none), after the one shown; else in place of what the tab shown shows,
 * which it keeps to go back to (and forgets what was forward of it, as a browser does).
 */
export function open(l: Layout, target: TabTarget, o: { group?: string; tab?: boolean } = {}): Layout {
  const gid = o.group && l.groups[o.group] ? o.group : l.active;
  const g = l.groups[gid]!;
  const has = g.tabs.find((t) => sameTarget(t, target));
  if (has) return { ...withGroup(l, { ...g, shown: has.id }), active: gid };
  const shown = shownTab(g);
  if (!o.tab && shown) {
    const next = withTarget(shown, target, [...(shown.back ?? []), targetOf(shown)], []);
    return { ...withGroup(l, { ...g, tabs: g.tabs.map((t) => (t === shown ? next : t)) }), active: gid };
  }
  const tab: Tab = { ...targetOf(target), id: newId('t') };
  const at = g.tabs.findIndex((t) => t.id === g.shown);
  const tabs = [...g.tabs.slice(0, at + 1), tab, ...g.tabs.slice(at + 1)];
  return { ...withGroup(l, { ...g, tabs, shown: tab.id }), active: gid };
}

/**
 * Open something beside (0192), as the app offers panes: in the pane after the active one (else the one before), where
 * there is another (in place of what its tab shows, or a tab of its own with `tab`); else in a new pane at its right.
 * Nothing said: that pane made the active one, else what the active one shows, again in a new one at its right.
 */
export function beside(l: Layout, target: TabTarget | null, o: { tab?: boolean } = {}): Layout {
  const order = groupOrder(l);
  const at = order.indexOf(l.active);
  const other = order[at + 1] ?? order[at - 1];
  if (other) return target ? open(l, target, { group: other, tab: o.tab }) : activate(l, other);
  const shown = shownTab(l.groups[l.active]);
  return split(l, l.active, 'right', target ?? (shown ? targetOf(shown) : null));
}

/**
 * A source carried into a workspace's panes as they are read (0605: one of yours shown, another workspace chosen from
 * *Into ▾*): shown where a tab of theirs shows it already; else in the active pane where that shows nothing; else beside
 * what it shows, in a tab of its own. The pane worked in stays the active one. With the tab that shows it.
 */
export function carried(l: Layout, target: TabTarget): { layout: Layout; tab: string } {
  for (const gid of groupOrder(l)) {
    const g = l.groups[gid]!;
    const has = g.tabs.find((t) => sameTarget(t, target));
    if (has) return { layout: withGroup(l, { ...g, shown: has.id }), tab: has.id };
  }
  const opened = shownTab(l.groups[l.active]) ? beside(l, target, { tab: true }) : open(l, target);
  const next = { ...opened, active: l.active };
  const at = groupOrder(next).map((gid) => shownTab(next.groups[gid])).find((t) => t && sameTarget(t, target));
  return { layout: next, tab: at!.id };
}

/** Whether a tab has somewhere to go back to (-1) or forward to (1): somewhere `ok` says is still there. */
export function canGo(t: Tab | null, dir: -1 | 1, ok: (target: TabTarget) => boolean = () => true): boolean {
  return !!t && (dir < 0 ? t.back : t.forward)?.some(ok) === true;
}

/**
 * Back (-1) or forward (1) in a group's tab shown: to the nearest place in its history `ok` says is still there (those
 * passed over forgotten), what it showed kept to come back to.
 */
export function go(l: Layout, group: string, dir: -1 | 1, ok: (target: TabTarget) => boolean = () => true): Layout {
  const g = l.groups[group];
  const t = shownTab(g);
  if (!g || !t) return l;
  const from = [...((dir < 0 ? t.back : t.forward) ?? [])];
  const to = [...((dir < 0 ? t.forward : t.back) ?? [])];
  let next: TabTarget | undefined;
  while ((next = from.pop()) && !ok(next));
  if (!next) return l;
  to.push(targetOf(t));
  const moved = dir < 0 ? withTarget(t, next, from, to) : withTarget(t, next, to, from);
  return { ...withGroup(l, { ...g, tabs: g.tabs.map((x) => (x === t ? moved : x)) }), active: group };
}

/** Where something was seen (0395): in which pane, in which tab, what. */
export interface Place {
  group: string;
  tab: string;
  target: TabTarget;
}

/**
 * The browser's Back or Forward to a place seen before (0395), shown again as near as the layout has it: in its own tab,
 * where it is still there, the way it went back or forward through that tab's history (so the tab's ‹ › agree), else in
 * place of what that tab shows; else in a tab showing it now; else in a tab of its own, in its pane if that is still
 * there, else in the active one.
 */
export function showPlace(was: Layout, p: Place): Layout {
  // A place in the panes, from a peek over them (0490): the peek closed, as the browser's Back closes it.
  const l = was.peek && p.group !== was.peek.group ? closePeek(was) : was;
  const g = l.groups[p.group];
  const t = g?.tabs.find((x) => x.id === p.tab);
  if (g && t) {
    let moved: Tab = t;
    if (!sameTarget(t, p.target)) {
      const back = t.back ?? [];
      const forward = t.forward ?? [];
      const b = back.findLastIndex((x) => sameTarget(x, p.target));
      const f = b < 0 ? forward.findLastIndex((x) => sameTarget(x, p.target)) : -1;
      // Back to back[b]: those passed over ahead of it, the nearest last; forward to forward[f]: as much the other way.
      if (b >= 0) moved = withTarget(t, back[b]!, back.slice(0, b), [...forward, targetOf(t), ...back.slice(b + 1).reverse()]);
      else if (f >= 0) moved = withTarget(t, forward[f]!, [...back, targetOf(t), ...forward.slice(f + 1).reverse()], forward.slice(0, f));
      else moved = withTarget(t, p.target, [...back, targetOf(t)], []);
    }
    return { ...withGroup(l, { ...g, tabs: g.tabs.map((x) => (x === t ? moved : x)), shown: t.id }), active: g.id };
  }
  for (const other of Object.values(l.groups)) {
    const has = other.tabs.find((x) => sameTarget(x, p.target));
    if (has) return activate(l, other.id, has.id);
  }
  return open(l, p.target, { group: g ? g.id : l.active, tab: true });
}

/** A tab made to show something else in its place (a folder in another of its views), its history as it was. */
export function retarget(l: Layout, group: string, tab: string, target: TabTarget): Layout {
  const g = l.groups[group];
  const t = g?.tabs.find((x) => x.id === tab);
  if (!g || !t) return l;
  return withGroup(l, { ...g, tabs: g.tabs.map((x) => (x === t ? withTarget(t, target) : x)) });
}

/** A group made the active one, and a tab of it shown, if said. */
export function activate(l: Layout, group: string, tab?: string): Layout {
  const g = l.groups[group];
  if (!g) return l;
  const shown = tab && g.tabs.some((t) => t.id === tab) ? tab : g.shown;
  if (l.active === group && shown === g.shown) return l;
  return { ...withGroup(l, { ...g, shown }), active: group };
}

/** The tab after (1) or before (-1) the one a group shows, shown, round from the last to the first (0993: ⌃Tab). */
export function stepTab(l: Layout, group: string, step: -1 | 1): Layout {
  const g = l.groups[group];
  if (!g || g.tabs.length < 2) return l;
  const at = Math.max(0, g.tabs.findIndex((t) => t.id === g.shown));
  return activate(l, group, g.tabs[(at + step + g.tabs.length) % g.tabs.length]!.id);
}

/** A group's tab by its place, from 1, shown; 9 its last, as browsers have it (0993: ⌃1–⌃9). None past its last. */
export function tabAt(l: Layout, group: string, n: number): Layout {
  const g = l.groups[group];
  const t = g && (n === 9 ? g.tabs[g.tabs.length - 1] : g.tabs[n - 1]);
  return t ? activate(l, group, t.id) : l;
}

/**
 * The pane after (1) or before (-1) the one worked in (a peek's, the pane under it), in reading order, round from the
 * last to the first (0993: ⌃`); null where there is one.
 */
export function paneAfter(l: Layout, step: -1 | 1): string | null {
  const order = groupOrder(l);
  if (order.length < 2) return null;
  const at = Math.max(0, order.indexOf(worked(l)));
  return order[(at + step + order.length) % order.length]!;
}

/**
 * The pane beside the one worked in, on a side of it (1117: ⌥⌘ and an arrow): the nearest that way, of those as near the
 * one that lies most along it, then the first in reading order; null where there is none. A peek's: beside the pane under it.
 */
export function paneToward(l: Layout, side: Side): string | null {
  const at = place(l).groups;
  const from = at[worked(l)];
  if (!from) return null;
  // Shares are fractions added up: near enough is the same.
  const near = 1e-6;
  const across = side === 'left' || side === 'right';
  let best: { group: string; away: number; along: number } | null = null;
  for (const group of groupOrder(l)) {
    const r = at[group]!;
    const away = side === 'left' ? from.x - (r.x + r.w) : side === 'right' ? r.x - (from.x + from.w) : side === 'up' ? from.y - (r.y + r.h) : r.y - (from.y + from.h);
    const along = across ? Math.min(from.y + from.h, r.y + r.h) - Math.max(from.y, r.y) : Math.min(from.x + from.w, r.x + r.w) - Math.max(from.x, r.x);
    if (group === worked(l) || away < -near || along <= near) continue;
    if (!best || away < best.away - near || (away < best.away + near && along > best.along + near)) best = { group, away, along };
  }
  return best?.group ?? null;
}

/**
 * The shown tab of the pane worked in moved one place along its row (1117: ⌃⇧⇟), and past the row's end into the pane on
 * that side, at the end of its row it came by; the same layout where there is nowhere to go.
 */
export function moveTabBy(l: Layout, step: -1 | 1): Layout {
  const g = l.groups[l.active];
  const at = g ? g.tabs.findIndex((t) => t.id === g.shown) : -1;
  if (!g || at < 0 || l.active === l.peek?.group) return l;
  const tab = g.tabs[at]!.id;
  if (g.tabs[at + step]) return move(l, g.id, tab, g.id, at + step);
  const to = paneToward(l, step < 0 ? 'left' : 'right');
  return to ? move(l, g.id, tab, to, step < 0 ? undefined : 0) : l;
}

/**
 * A tab closed: the one beside it shown in its place (the one after it, else before). A group left with none goes,
 * unless it is the only one; the active group then the one nearest it.
 */
export function close(l: Layout, group: string, tab: string): Layout {
  const g = l.groups[group];
  const at = g ? g.tabs.findIndex((t) => t.id === tab) : -1;
  if (!g || at < 0) return l;
  const tabs = g.tabs.filter((t) => t.id !== tab);
  if (!tabs.length && (group === l.peek?.group || groupOrder(l).length > 1)) return removeGroup(l, group);
  const shown = g.shown === tab ? (tabs[at] ?? tabs[at - 1])?.id ?? null : g.shown;
  return withGroup(l, { ...g, tabs, shown });
}

/** Every tab of a group closed but one. */
export function closeOthers(l: Layout, group: string, tab: string): Layout {
  const g = l.groups[group];
  if (!g || !g.tabs.some((t) => t.id === tab)) return l;
  return withGroup(l, { ...g, tabs: g.tabs.filter((t) => t.id === tab), shown: tab });
}

/**
 * The tree with each group's leaf made what `f` says (itself, another node, or nothing): a share freed going to the
 * neighbour before it (else after it), a split left with one child that child, and a split in one running the same way
 * taken into it, so that there are no more splits, nor dividers, than the shape needs.
 */
function mapLeaves(n: Node, f: (group: string) => Node | null): Node | null {
  if (!isSplit(n)) return f(n.group);
  const kept: { node: Node; size: number }[] = [];
  let pending = 0;
  n.children.forEach((c, i) => {
    const r = mapLeaves(c, f);
    const size = n.sizes[i]!;
    if (r) {
      kept.push({ node: r, size: size + pending });
      pending = 0;
    } else if (kept.length) kept[kept.length - 1]!.size += size;
    else pending += size;
  });
  if (!kept.length) return null;
  if (kept.length === 1) return kept[0]!.node;
  const total = kept.reduce((s, k) => s + k.size, 0) || 1;
  const children: Node[] = [];
  const sizes: number[] = [];
  for (const k of kept) {
    const share = k.size / total;
    if (isSplit(k.node) && k.node.dir === n.dir) {
      const inner = k.node;
      inner.children.forEach((c, j) => {
        children.push(c);
        sizes.push(share * inner.sizes[j]!);
      });
    } else {
      children.push(k.node);
      sizes.push(share);
    }
  }
  return { dir: n.dir, children, sizes };
}

/** The tree without a group's leaf (null where it was all of it). */
const without = (root: Node, group: string): Node | null => mapLeaves(root, (g) => (g === group ? null : { group: g }));

/** A group taken out of the tree; its share goes to the neighbour before (else after), and a split left with one child is that child. */
export function removeGroup(l: Layout, group: string): Layout {
  if (!l.groups[group]) return l;
  // The peek (0490): closed, the pane it was opened from worked in again.
  if (group === l.peek?.group) {
    const { [group]: _peeked, ...rest } = l.groups;
    const { peek: _closed, ...kept } = l;
    return { ...kept, groups: rest, active: rest[l.peek.from] ? l.peek.from : groupOrder(l)[0]! };
  }
  const order = groupOrder(l);
  if (order.length <= 1) return l;
  const near = order[order.indexOf(group) + 1] ?? order[order.indexOf(group) - 1]!;
  const { [group]: _gone, ...groups } = l.groups;
  const peek = l.peek && l.peek.from === group ? { peek: { ...l.peek, from: near } } : {};
  return { ...l, ...peek, root: without(l.root, group) ?? { group: near }, groups, active: l.active === group ? near : l.active };
}

const dirOf = (side: Side): Split['dir'] => (side === 'left' || side === 'right' ? 'row' : 'column');
const isBefore = (side: Side): boolean => side === 'left' || side === 'up';

/**
 * A group's leaf put beside another's, on the side said: beside it in its split where that runs the same way (the
 * other's share halved between them); else the other becomes a split of the two.
 */
function insertBeside(root: Node, target: string, id: string, side: Side): Node {
  const dir = dirOf(side);
  const before = isBefore(side);
  const place = (n: Node, parent: Split | null): Node => {
    if (!isSplit(n)) {
      if (n.group !== target) return n;
      // Its parent runs the same way: it takes the new one in (below); else the group becomes a split of the two.
      if (parent?.dir === dir) return n;
      return { dir, children: before ? [{ group: id }, n] : [n, { group: id }], sizes: [0.5, 0.5] };
    }
    const at = n.dir === dir ? n.children.findIndex((c) => !isSplit(c) && c.group === target) : -1;
    if (at >= 0) {
      const half = n.sizes[at]! / 2;
      const children = [...n.children];
      const sizes = [...n.sizes];
      children.splice(before ? at : at + 1, 0, { group: id });
      sizes.splice(at, 1, half, half);
      return { dir: n.dir, children, sizes };
    }
    return { dir: n.dir, children: n.children.map((c) => place(c, n)), sizes: n.sizes };
  };
  return place(root, null);
}

/**
 * A group's leaf put along an edge of the whole area (0489): in the top split, where that runs the same way, with as
 * much as each of its others (theirs made less to match); else the whole of what was there and it, half each.
 */
function insertAtEdge(root: Node, id: string, side: Side): Node {
  const dir = dirOf(side);
  const before = isBefore(side);
  if (isSplit(root) && root.dir === dir) {
    const share = 1 / (root.children.length + 1);
    const sizes = root.sizes.map((s) => s * (1 - share));
    return before
      ? { dir, children: [{ group: id }, ...root.children], sizes: [share, ...sizes] }
      : { dir, children: [...root.children, { group: id }], sizes: [...sizes, share] };
  }
  return { dir, children: before ? [{ group: id }, root] : [root, { group: id }], sizes: [0.5, 0.5] };
}

/** A new group with a tab in it (what it shows, without its history), or none. */
function freshGroup(tab: TabTarget | null): Group {
  const id = newId('g');
  const t: Tab | null = tab ? { ...targetOf(tab), id: newId('t') } : null;
  return { id, tabs: t ? [t] : [], shown: t?.id ?? null };
}

/**
 * A new group beside one (on the side said), with a tab in it (what it shows, without its history), made active.
 * Beside it in its split where that runs the same way (the group's share halved between them); else the group becomes
 * a split of the two.
 */
export function split(l: Layout, group: string, side: Side, tab: TabTarget | null): Layout {
  if (!l.groups[group]) return l;
  const fresh = freshGroup(tab);
  return { ...l, root: insertBeside(l.root, group, fresh.id, side), groups: { ...l.groups, [fresh.id]: fresh }, active: fresh.id };
}

/** A new group along an edge of the whole area (0489: the window split), with a tab in it, or none; made active. */
export function splitEdge(l: Layout, side: Side, tab: TabTarget | null): Layout {
  const fresh = freshGroup(tab);
  return { ...l, root: insertAtEdge(l.root, fresh.id, side), groups: { ...l.groups, [fresh.id]: fresh }, active: fresh.id };
}

/** Where a pane is moved to (0489): a side of another pane, or an edge of the whole area. */
export type PaneTo = { group: string; side: Side } | { edge: Side };

/**
 * A group moved, whole, with its tabs (0489: by its grip, or its menu): beside another, or along an edge of the whole
 * area; made active. The same layout where that changes nothing (there already, the only one, beside itself).
 */
export function moveGroup(l: Layout, group: string, to: PaneTo): Layout {
  // Panes of the tree alone (0490: a peek over them is none of theirs).
  if (!l.groups[group] || group === l.peek?.group || groupOrder(l).length < 2) return l;
  if ('group' in to && (to.group === group || !l.groups[to.group] || to.group === l.peek?.group)) return l;
  const rest = without(l.root, group);
  if (!rest) return l;
  const root = 'edge' in to ? insertAtEdge(rest, group, to.edge) : insertBeside(rest, to.group, group, to.side);
  if (JSON.stringify(root) === JSON.stringify(l.root)) return l;
  return { ...l, root, active: group };
}

/**
 * A pane joined to another (0489: dropped on its tabs): its tabs among the other's from `index`, in their order, each
 * with its history, one showing what a tab there shows left out; the pane gone, what it showed shown there.
 */
export function joinGroup(l: Layout, from: string, to: string, index: number): Layout {
  const g = l.groups[from];
  const into = l.groups[to];
  if (from === to || !g || !into || from === l.peek?.group || to === l.peek?.group) return l;
  const fresh = g.tabs.filter((t) => !into.tabs.some((x) => sameTarget(x, t)));
  const was = shownTab(g);
  const shown = was ? (fresh.find((t) => t === was) ?? into.tabs.find((t) => sameTarget(t, was)))!.id : into.shown;
  const next = withGroup(l, { ...into, tabs: [...into.tabs.slice(0, index), ...fresh, ...into.tabs.slice(index)], shown });
  return { ...removeGroup(next, from), active: to };
}

/** Two groups' places swapped (0489: a pane dropped on another's middle), each as it was; the first made active. */
export function swap(l: Layout, a: string, b: string): Layout {
  if (a === b || !l.groups[a] || !l.groups[b] || a === l.peek?.group || b === l.peek?.group) return l;
  const root = mapLeaves(l.root, (g) => ({ group: g === a ? b : g === b ? a : g }))!;
  return { ...l, root, active: a };
}

/**
 * Whether a layout leaves each pane room enough to be used (0489) in an area of this size: each pane at least
 * `MIN_PANE` wide and high, or, where one was already less (a divider dragged), no less than it was.
 */
export function fits(before: Layout, after: Layout, area: { w: number; h: number }, min: { w: number; h: number } = MIN_PANE): boolean {
  const was = place(before).groups;
  const now = place(after).groups;
  const ok = (size: number, old: number | undefined, least: number) => size >= least - 0.5 || (old !== undefined && size >= old - 0.5);
  return Object.entries(now).every(([g, r]) => ok(r.w * area.w, was[g] && was[g].w * area.w, min.w) && ok(r.h * area.h, was[g] && was[g].h * area.h, min.h));
}

/**
 * A tab moved: within its group (to an index), or into another group (at an index, or at its end), shown and made
 * active there. A group left with none goes, unless it is the only one.
 */
export function move(l: Layout, from: string, tab: string, to: string, index?: number): Layout {
  const a = l.groups[from];
  const b = l.groups[to];
  const t = a?.tabs.find((x) => x.id === tab);
  if (!a || !b || !t) return l;
  if (from === to) {
    const rest = a.tabs.filter((x) => x.id !== tab);
    const at = Math.max(0, Math.min(index ?? rest.length, rest.length));
    return { ...withGroup(l, { ...a, tabs: [...rest.slice(0, at), t, ...rest.slice(at)], shown: tab }), active: from };
  }
  // The same thing open there already: that tab is shown, this one closed.
  const there = b.tabs.find((x) => sameTarget(x, t));
  let next: Layout;
  if (there) next = withGroup(l, { ...b, shown: there.id });
  else {
    const at = Math.max(0, Math.min(index ?? b.tabs.length, b.tabs.length));
    next = withGroup(l, { ...b, tabs: [...b.tabs.slice(0, at), t, ...b.tabs.slice(at)], shown: t.id });
  }
  next = { ...next, active: to };
  return close(next, from, tab);
}

/** A tab moved into a new group beside another (or its own) group, on a side of it. */
export function moveToSide(l: Layout, from: string, tab: string, beside: string, side: Side): Layout {
  const t = l.groups[from]?.tabs.find((x) => x.id === tab);
  if (!t || !l.groups[beside]) return l;
  // Its own group's only tab, beside itself: nothing to do.
  if (from === beside && l.groups[from]!.tabs.length === 1) return l;
  const next = split(l, beside, side, t);
  const made = next.active;
  return { ...close(next, from, tab), active: made };
}

/** A tab moved into a new group along an edge of the whole area (0489). Nothing, where it is all there is. */
export function moveToEdge(l: Layout, from: string, tab: string, side: Side): Layout {
  const t = l.groups[from]?.tabs.find((x) => x.id === tab);
  if (!t || (groupOrder(l).length === 1 && l.groups[from]!.tabs.length === 1)) return l;
  const next = splitEdge(l, side, t);
  const made = next.active;
  return { ...close(next, from, tab), active: made };
}

/**
 * What `join` took in (0443), to put back as it was (0489: the whole shape, not a pane beside): the tree as it was, the
 * pane the rest were joined into, and each pane's tabs and the one it showed.
 */
export interface Joined {
  root: Node;
  into: string;
  groups: Record<string, { tabs: string[]; shown: string | null }>;
}

/**
 * Every pane's tabs in the active one (0443: where one pane is seen at a time), after its own, each pane's in order; what
 * it showed still shown. With what was joined, for `unjoin`.
 */
export function join(l: Layout): { layout: Layout; joined: Joined } {
  const order = groupOrder(l);
  const into = worked(l);
  let next = l;
  const joined: Joined = { root: l.root, into, groups: {} };
  for (const g of order) {
    const tabs = l.groups[g]!.tabs.map((t) => t.id);
    joined.groups[g] = { tabs, shown: l.groups[g]!.shown };
    if (g === into) continue;
    for (const t of tabs) next = move(next, g, t, into);
  }
  const layout = activate({ ...next, active: into }, into, l.groups[into]!.shown ?? undefined);
  // A peek open over them stays open, worked in as it was (0490).
  return { layout: l.peek && layout.groups[l.peek.group] ? { ...layout, active: l.active } : layout, joined };
}

/** One `join` undone: its panes made again, in its tree, from the tabs of theirs the one pane still has. */
function unjoinOne(l: Layout, j: Joined): Layout {
  const home = l.groups[j.into] ? j.into : l.active;
  const h = l.groups[home];
  if (!h) return l;
  let left = h.tabs;
  const made = new Map<string, Group>();
  for (const g of groupOrder({ ...l, root: j.root })) {
    const was = j.groups[g];
    if (g === j.into || !was) continue;
    const tabs = was.tabs.map((id) => left.find((t) => t.id === id)).filter((t): t is Tab => !!t);
    // Nothing of it still open, or all that is: it stays as it is.
    if (!tabs.length || tabs.length === left.length) continue;
    const id = l.groups[g] ? newId('g') : g;
    made.set(g, { id, tabs, shown: was.shown && tabs.some((t) => t.id === was.shown) ? was.shown : tabs[0]!.id });
    left = left.filter((t) => !tabs.includes(t));
  }
  if (!made.size) return l;
  const root = mapLeaves(j.root, (g) => (g === j.into ? l.root : made.has(g) ? { group: made.get(g)!.id } : null)) ?? l.root;
  const groups: Record<string, Group> = { ...l.groups, [home]: { ...h, tabs: left, shown: left.some((t) => t.id === h.shown) ? h.shown : left[0]?.id ?? null } };
  for (const g of made.values()) groups[g.id] = g;
  return { ...l, root, groups };
}

/**
 * What `join` took in, in panes of their own again where they were (0443, 0489: room for them again), each tab as it
 * was (its way back too): those still open there, while the pane they joined keeps one of its own. Several joins (a pane
 * made while narrow, joined too) are undone the latest first. The tab shown stays shown, in whichever pane it is now.
 */
export function unjoin(l: Layout, joined: Joined[]): Layout {
  const was = l.groups[l.active]?.shown ?? null;
  let next = l;
  for (const j of [...joined].reverse()) next = unjoinOne(next, j);
  const holder = Object.values(next.groups).find((g) => g.tabs.some((t) => t.id === was));
  return holder ? activate(next, holder.id, was!) : next;
}

/** A split's shares changed (a divider dragged): the split found by its path of child indexes from the root. */
export function resize(l: Layout, at: number[], sizes: number[]): Layout {
  const set = (n: Node, depth: number): Node => {
    if (!isSplit(n)) return n;
    if (depth === at.length) return { ...n, sizes: sizes.length === n.children.length ? sizes : n.sizes };
    return { ...n, children: n.children.map((c, i) => (i === at[depth] ? set(c, depth + 1) : c)) };
  };
  return { ...l, root: set(l.root, 0) };
}

/** The shares two neighbours take when the divider between them is moved to `share` of their two shares together. */
export function shareBetween(sizes: number[], index: number, share: number): number[] {
  const both = sizes[index]! + sizes[index + 1]!;
  const min = Math.min(MIN_SHARE, both / 2);
  const first = Math.min(both - min, Math.max(min, share * both));
  const out = [...sizes];
  out[index] = first;
  out[index + 1] = both - first;
  return out;
}

/**
 * Files moved or renamed (a file, or a folder and all in it): every tab of one, and every folder tab of one, follows
 * (but those `skip` says), and so does each tab's history.
 */
export function renamed(l: Layout, from: string, to: string, skip?: (t: Tab) => boolean): Layout {
  const moved = (p: string) => (p === from ? to : p.startsWith(`${from}/`) ? to + p.slice(from.length) : p);
  let changed = false;
  const follow = <T extends TabTarget>(t: T): T => {
    if (t.kind === 'page' || t.kind === 'making') return t;
    if (t.kind === 'file') {
      const p = moved(t.path);
      if (p === t.path) return t;
      changed = true;
      return { ...t, path: p };
    }
    const folder = moved(t.folder);
    const paths = t.paths?.map(moved);
    if (folder === t.folder && (!paths || paths.every((p, i) => p === t.paths![i]))) return t;
    changed = true;
    return { ...t, folder, ...(paths ? { paths } : {}) };
  };
  const groups: Record<string, Group> = {};
  for (const [id, g] of Object.entries(l.groups)) {
    const tabs = g.tabs.map((t) => {
      const back = t.back?.map(follow);
      const forward = t.forward?.map(follow);
      const now = skip?.(t) ? t : follow(t);
      return { ...now, ...(back ? { back } : {}), ...(forward ? { forward } : {}) };
    });
    groups[id] = { ...g, tabs };
  }
  return changed ? { ...l, groups } : l;
}

/**
 * What `renamed` moved, from the layout before it to the one after: each tab's target (what it shows, and what it
 * may go back or forward to) that is somewhere else now, by the tab's id, as it was and as it is. For what is kept by
 * tab and target (where the person was in it: 0178) to follow it.
 */
export function movedTargets(before: Layout, after: Layout): { tab: string; from: TabTarget; to: TabTarget }[] {
  const out: { tab: string; from: TabTarget; to: TabTarget }[] = [];
  const same = (a: TabTarget, b: TabTarget) => JSON.stringify(targetOf(a)) === JSON.stringify(targetOf(b));
  for (const [id, g] of Object.entries(after.groups)) {
    const was = before.groups[id];
    for (const t of g.tabs) {
      const old = was?.tabs.find((x) => x.id === t.id);
      if (!old) continue;
      const pairs: [TabTarget | undefined, TabTarget][] = [[old, t], ...(t.back ?? []).map((x, i) => [old.back?.[i], x] as [TabTarget | undefined, TabTarget]), ...(t.forward ?? []).map((x, i) => [old.forward?.[i], x] as [TabTarget | undefined, TabTarget])];
      for (const [a, b] of pairs) if (a && !same(a, b)) out.push({ tab: t.id, from: targetOf(a), to: targetOf(b) });
    }
  }
  return out;
}

/**
 * Where `gone` says so (a file deleted, a folder view no longer offered): forgotten from every tab's history; a tab
 * showing it goes back to where it was before, where there is somewhere, else it closes, as `close` closes it.
 */
export function closeWhere(l: Layout, gone: (t: TabTarget) => boolean): Layout {
  let next = l;
  for (const g of Object.values(l.groups)) {
    for (const t of g.tabs) {
      const back = t.back?.filter((x) => !gone(x));
      const forward = t.forward?.filter((x) => !gone(x));
      const here = gone(t);
      if (!here && back?.length === (t.back?.length ?? 0) && forward?.length === (t.forward?.length ?? 0)) continue;
      const group = next.groups[g.id]!;
      if (here && !back?.length) {
        next = close(next, g.id, t.id);
        continue;
      }
      const to = here ? back!.pop()! : null;
      const kept = withTarget(t, to ?? t, back ?? [], forward ?? []);
      next = withGroup(next, { ...group, tabs: group.tabs.map((x) => (x.id === t.id ? kept : x)) });
    }
  }
  return next;
}

/** Where each group is drawn, and each divider, as shares of the main area (0..1), from the tree. */
export interface Placed {
  groups: Record<string, Rect>;
  dividers: { at: number[]; index: number; dir: Split['dir']; rect: Rect; sizes: number[]; span: number }[];
}
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export function place(l: Layout): Placed {
  const out: Placed = { groups: {}, dividers: [] };
  const walk = (n: Node, r: Rect, at: number[]) => {
    if (!isSplit(n)) {
      out.groups[n.group] = r;
      return;
    }
    let offset = 0;
    n.children.forEach((c, i) => {
      const size = n.sizes[i]!;
      const cr = n.dir === 'row' ? { x: r.x + offset * r.w, y: r.y, w: size * r.w, h: r.h } : { x: r.x, y: r.y + offset * r.h, w: r.w, h: size * r.h };
      walk(c, cr, [...at, i]);
      offset += size;
      if (i < n.children.length - 1) {
        const rect = n.dir === 'row' ? { x: r.x + offset * r.w, y: r.y, w: 0, h: r.h } : { x: r.x, y: r.y + offset * r.h, w: r.w, h: 0 };
        out.dividers.push({ at, index: i, dir: n.dir, rect, sizes: n.sizes, span: n.dir === 'row' ? r.w : r.h });
      }
    });
  };
  walk(l.root, { x: 0, y: 0, w: 1, h: 1 }, []);
  return out;
}

/** Whether something kept, or said, is a target a tab can show. */
export const isTarget = (t: unknown): t is TabTarget => {
  if (!t || typeof t !== 'object') return false;
  const x = t as Record<string, unknown>;
  return (x.kind === 'file' && typeof x.path === 'string') || (x.kind === 'folder' && typeof x.view === 'string' && typeof x.folder === 'string') || (x.kind === 'page' && typeof x.page === 'string' && 'arg' in x);
};

/**
 * A layout read back from what was kept (JSON), or null where it is not one: every group in the tree, and only those.
 * One kept before 0192 is read as it was, its preview tabs plain ones.
 */
export function parse(text: string | null): Layout | null {
  if (!text) return null;
  try {
    const l = JSON.parse(text) as Layout;
    const seen = new Set<string>();
    const ok = (n: Node): boolean => {
      if (!n || typeof n !== 'object') return false;
      if (!isSplit(n)) return typeof n.group === 'string' && !!l.groups?.[n.group] && !seen.has(n.group) && !!seen.add(n.group);
      return (n.dir === 'row' || n.dir === 'column') && Array.isArray(n.children) && n.children.length >= 2 && Array.isArray(n.sizes)
        && n.sizes.length === n.children.length && n.sizes.every((s) => typeof s === 'number' && s > 0) && n.children.every(ok);
    };
    if (!ok(l.root) || seen.size !== Object.keys(l.groups).length || !l.groups[l.active]) return null;
    for (const g of Object.values(l.groups)) {
      if (!Array.isArray(g.tabs)) return null;
      g.tabs = g.tabs.filter((t) => isTarget(t) && typeof t.id === 'string').map((t) => {
        const back = Array.isArray(t.back) ? t.back.filter(isTarget).map(targetOf) : [];
        const forward = Array.isArray(t.forward) ? t.forward.filter(isTarget).map(targetOf) : [];
        return withTarget(t, t, back, forward);
      });
      if (!g.tabs.some((t) => t.id === g.shown)) g.shown = g.tabs[0]?.id ?? null;
    }
    return l;
  } catch {
    return null;
  }
}

/** The pane worked in, of those in the tree (0490): the one a peek over them was opened from, while it is open. */
export const worked = (l: Layout): string => (l.peek && l.active === l.peek.group && l.groups[l.peek.from] ? l.peek.from : l.active);

/**
 * Something opened in a peek over the panes (0490), made the one worked in: in place of what an open peek shows (its way
 * back kept, as a tab's is), shown as said; else in a new peek, opened from the pane worked in.
 */
export function peek(l: Layout, target: TabTarget, how: PeekHow): Layout {
  if (l.peek && l.groups[l.peek.group]) return { ...open(l, target, { group: l.peek.group }), peek: { ...l.peek, how } };
  const id = newId('g');
  const t: Tab = { ...targetOf(target), id: newId('t') };
  return { ...l, groups: { ...l.groups, [id]: { id, tabs: [t], shown: t.id } }, active: id, peek: { group: id, how, from: worked(l) } };
}

/** The peek closed (0490), if one is open: the pane it was opened from worked in again. */
export const closePeek = (l: Layout): Layout => (l.peek ? removeGroup(l, l.peek.group) : l);

/**
 * What a peek shows, opened as a page (0490): in place of what the pane it was opened from shows (`here`), or beside it,
 * the peek closed.
 */
export function unpeek(l: Layout, where: 'here' | 'beside'): Layout {
  const t = l.peek ? shownTab(l.groups[l.peek.group]) : null;
  if (!t) return closePeek(l);
  const closed = closePeek(l);
  return where === 'beside' ? beside(closed, targetOf(t)) : open(closed, targetOf(t));
}

/** Where a document still being made is shown (1016): its group and tab; null once it was closed. */
export function makingAt(l: Layout, making: string): { group: string; tab: string } | null {
  for (const g of Object.values(l.groups)) {
    const t = g.tabs.find((x) => x.kind === 'making' && x.making === making);
    if (t) return { group: g.id, tab: t.id };
  }
  return null;
}
