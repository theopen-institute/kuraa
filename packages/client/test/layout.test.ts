// The main area's panes (0178): the layout's tree of splits and groups of tabs, changed as people work in it.
import { describe, expect, it } from 'vitest';
import { close, closeOthers, closeWhere, groupOrder, isSplit, keep, move, moveToSide, open, parse, place, removeGroup, renamed, resize, shareBetween, shownTab, single, split, type Layout } from '../src/layout.js';

const file = (path: string) => ({ kind: 'file' as const, path });
const shownPath = (l: Layout, g = l.active) => {
  const t = shownTab(l.groups[g]);
  return t?.kind === 'file' ? t.path : null;
};
const paths = (l: Layout, g = l.active) => l.groups[g]!.tabs.map((t) => (t.kind === 'file' ? t.path : t.kind === 'page' ? `page:${t.page}` : `${t.view}:${t.folder}`));

describe('opening', () => {
  it('opens a file in the active group, after the tab shown; its tab shown where it has one', () => {
    let l = single(file('a.md'));
    l = open(l, file('b.md'));
    expect(paths(l)).toEqual(['a.md', 'b.md']);
    l = activateFirst(l);
    l = open(l, file('c.md'));
    expect(paths(l)).toEqual(['a.md', 'c.md', 'b.md']);
    l = open(l, file('a.md'));
    expect(paths(l)).toEqual(['a.md', 'c.md', 'b.md']);
    expect(shownPath(l)).toBe('a.md');
  });

  it('a preview takes the place of the preview before it; kept, it stays', () => {
    let l = single(file('a.md'));
    l = open(l, file('b.md'), { preview: true });
    l = open(l, file('c.md'), { preview: true });
    expect(paths(l)).toEqual(['a.md', 'c.md']);
    expect(l.groups[l.active]!.tabs[1]!.preview).toBe(true);
    l = keep(l, l.active, l.groups[l.active]!.shown!);
    l = open(l, file('d.md'), { preview: true });
    expect(paths(l)).toEqual(['a.md', 'c.md', 'd.md']);
    // Opened to be kept: the preview of the same file is kept.
    l = open(l, file('d.md'));
    expect(l.groups[l.active]!.tabs.some((t) => t.preview)).toBe(false);
  });

  it('opens a folder in a view as a tab of its own, apart from the same folder in another view', () => {
    let l = single(file('a.md'));
    l = open(l, { kind: 'folder', view: 'corkboard:cards', folder: 'book' });
    l = open(l, { kind: 'folder', view: 'onetext:text', folder: 'book' });
    l = open(l, { kind: 'folder', view: 'corkboard:cards', folder: 'book' });
    expect(paths(l)).toEqual(['a.md', 'corkboard:cards:book', 'onetext:text:book']);
  });
});

function activateFirst(l: Layout): Layout {
  const g = l.groups[l.active]!;
  return { ...l, groups: { ...l.groups, [g.id]: { ...g, shown: g.tabs[0]!.id } } };
}

describe('a component’s pages', () => {
  it('a page is a tab, the same one for what it shows, whatever its title says', () => {
    let l = single(file('a.md'));
    l = open(l, { kind: 'page', page: 'library:item', arg: { id: 'x', title: 'Kelp' } }, { preview: true });
    l = open(l, { kind: 'page', page: 'library:item', arg: { id: 'x', title: 'Kelp forests' } });
    expect(paths(l)).toEqual(['a.md', 'page:library:item']);
    expect(l.groups[l.active]!.tabs[1]!.preview).toBeUndefined();
    l = open(l, { kind: 'page', page: 'library:item', arg: { id: 'y' } }, { preview: true });
    expect(paths(l)).toEqual(['a.md', 'page:library:item', 'page:library:item']);
    expect(parse(JSON.stringify(l))).toEqual(l);
    expect(renamed(l, 'a.md', 'b.md')).not.toBe(l);
  });
});

describe('splitting', () => {
  it('a group to the right, then below it: a row with a column in it, each half', () => {
    let l = single(file('a.md'));
    const first = l.active;
    l = split(l, first, 'right', file('b.md'));
    const second = l.active;
    expect(groupOrder(l)).toEqual([first, second]);
    expect(shownPath(l)).toBe('b.md');
    l = split(l, second, 'down', file('c.md'));
    const third = l.active;
    expect(groupOrder(l)).toEqual([first, second, third]);
    const root = l.root;
    expect(isSplit(root) && root.dir).toBe('row');
    expect(isSplit(root) && root.sizes).toEqual([0.5, 0.5]);
    const right = isSplit(root) ? root.children[1]! : null;
    expect(right && isSplit(right) && right.dir).toBe('column');
    const p = place(l);
    expect(p.groups[first]).toEqual({ x: 0, y: 0, w: 0.5, h: 1 });
    expect(p.groups[second]).toEqual({ x: 0.5, y: 0, w: 0.5, h: 0.5 });
    expect(p.groups[third]).toEqual({ x: 0.5, y: 0.5, w: 0.5, h: 0.5 });
    expect(p.dividers.map((d) => d.dir)).toEqual(['row', 'column']);
  });

  it('beside a group in a row that runs the same way: the group’s share halved between them, on the side said', () => {
    let l = single(file('a.md'));
    const a = l.active;
    l = split(l, a, 'right', file('b.md'));
    const b = l.active;
    l = split(l, a, 'left', file('c.md'));
    const c = l.active;
    expect(groupOrder(l)).toEqual([c, a, b]);
    expect(isSplit(l.root) && l.root.sizes).toEqual([0.25, 0.25, 0.5]);
  });

  it('closing a group’s last tab takes the group away, its share to its neighbours; the last group stays, empty', () => {
    let l = single(file('a.md'));
    const a = l.active;
    l = split(l, a, 'right', file('b.md'));
    const b = l.active;
    l = close(l, b, l.groups[b]!.tabs[0]!.id);
    expect(groupOrder(l)).toEqual([a]);
    expect(l.root).toEqual({ group: a });
    expect(l.active).toBe(a);
    l = close(l, a, l.groups[a]!.tabs[0]!.id);
    expect(groupOrder(l)).toEqual([a]);
    expect(l.groups[a]!.tabs).toEqual([]);
    expect(l.groups[a]!.shown).toBeNull();
  });

  it('a pane taken out gives its share to the one before it, else the one after', () => {
    let l = single(file('a.md'));
    const a = l.active;
    l = split(l, a, 'right', file('b.md'));
    const b = l.active;
    l = split(l, b, 'right', file('c.md'));
    const c = l.active;
    expect(isSplit(l.root) && l.root.sizes).toEqual([0.5, 0.25, 0.25]);
    expect(isSplit(removeGroup(l, c).root) && (removeGroup(l, c).root as { sizes: number[] }).sizes).toEqual([0.5, 0.5]);
    expect((removeGroup(l, a).root as { sizes: number[] }).sizes).toEqual([0.75, 0.25]);
  });

  it('a split left with one child is that child, so the tree stays as shallow as what is shown', () => {
    let l = single(file('a.md'));
    const a = l.active;
    l = split(l, a, 'right', file('b.md'));
    const b = l.active;
    l = split(l, b, 'down', file('c.md'));
    const c = l.active;
    l = removeGroup(l, c);
    expect(l.root).toEqual({ dir: 'row', children: [{ group: a }, { group: b }], sizes: [0.5, 0.5] });
  });
});

describe('moving tabs', () => {
  it('within a group, to another group, and to a new group beside one', () => {
    let l = single(file('a.md'));
    const a = l.active;
    l = open(l, file('b.md'));
    l = open(l, file('c.md'));
    const c = l.groups[a]!.tabs[2]!.id;
    l = move(l, a, c, a, 0);
    expect(paths(l, a)).toEqual(['c.md', 'a.md', 'b.md']);
    l = split(l, a, 'right', file('d.md'));
    const d = l.active;
    l = move(l, a, c, d);
    expect(paths(l, a)).toEqual(['a.md', 'b.md']);
    expect(paths(l, d)).toEqual(['d.md', 'c.md']);
    expect(l.active).toBe(d);
    expect(shownPath(l, d)).toBe('c.md');
    // To a new group below the first: out of the second.
    const b = l.groups[a]!.tabs[1]!.id;
    l = moveToSide(l, a, b, a, 'down');
    expect(paths(l, a)).toEqual(['a.md']);
    expect(paths(l)).toEqual(['b.md']);
    expect(groupOrder(l)).toEqual([a, l.active, d]);
  });

  it('a tab moved to where the same file is open already: that one shown, this one closed; the group it left gone if empty', () => {
    let l = single(file('a.md'));
    const a = l.active;
    l = split(l, a, 'right', file('a.md'));
    const b = l.active;
    l = move(l, b, l.groups[b]!.tabs[0]!.id, a);
    expect(groupOrder(l)).toEqual([a]);
    expect(paths(l, a)).toEqual(['a.md']);
  });

  it('a group’s only tab dragged beside its own group: nothing changes', () => {
    const l = single(file('a.md'));
    expect(moveToSide(l, l.active, l.groups[l.active]!.tabs[0]!.id, l.active, 'right')).toBe(l);
  });
});

describe('closing', () => {
  it('shows the tab after the one closed, else the one before', () => {
    let l = single(file('a.md'));
    l = open(l, file('b.md'));
    l = open(l, file('c.md'));
    const g = l.active;
    const [ta, tb] = l.groups[g]!.tabs;
    l = { ...l, groups: { ...l.groups, [g]: { ...l.groups[g]!, shown: tb!.id } } };
    l = close(l, g, tb!.id);
    expect(shownPath(l)).toBe('c.md');
    l = close(l, g, l.groups[g]!.shown!);
    expect(shownPath(l)).toBe('a.md');
    l = open(l, file('d.md'));
    l = closeOthers(l, g, ta!.id);
    expect(paths(l)).toEqual(['a.md']);
  });

  it('closes every tab where something says so, groups left empty going too', () => {
    let l = single(file('a.md'));
    const a = l.active;
    l = split(l, a, 'right', file('gone.md'));
    l = open(l, file('b.md'), { group: a });
    l = closeWhere(l, (t) => t.kind === 'file' && t.path === 'gone.md');
    expect(groupOrder(l)).toEqual([a]);
    expect(paths(l, a)).toEqual(['a.md', 'b.md']);
  });
});

describe('the rest', () => {
  it('follows files renamed or moved, a folder and all in it', () => {
    let l = single(file('book/one.md'));
    l = open(l, file('notes.md'));
    l = open(l, { kind: 'folder', view: 'onetext:text', folder: 'book', paths: ['book/one.md', 'notes.md'] });
    l = renamed(l, 'book', 'novel');
    expect(paths(l)).toEqual(['novel/one.md', 'notes.md', 'onetext:text:novel']);
    const t = l.groups[l.active]!.tabs[2]!;
    expect(t.kind === 'folder' && t.paths).toEqual(['novel/one.md', 'notes.md']);
    expect(renamed(l, 'elsewhere', 'x')).toBe(l);
  });

  it('a divider moved shares its two panes, neither below the smallest share', () => {
    expect(shareBetween([0.5, 0.5], 0, 0.7)).toEqual([0.7, 0.30000000000000004]);
    expect(shareBetween([0.25, 0.25, 0.5], 1, 0)).toEqual([0.25, 0.1, 0.65]);
    let l = single(file('a.md'));
    l = split(l, l.active, 'right', file('b.md'));
    l = resize(l, [], [0.3, 0.7]);
    expect(isSplit(l.root) && l.root.sizes).toEqual([0.3, 0.7]);
  });

  it('reads back what was kept, and nothing that is not a layout', () => {
    let l = single(file('a.md'));
    l = split(l, l.active, 'down', file('b.md'));
    expect(parse(JSON.stringify(l))).toEqual(l);
    expect(parse(null)).toBeNull();
    expect(parse('{')).toBeNull();
    expect(parse(JSON.stringify({ ...l, active: 'nope' }))).toBeNull();
    expect(parse(JSON.stringify({ ...l, root: { group: 'nope' } }))).toBeNull();
    // A tab that is not one is dropped; what is shown is then the first.
    const g = l.groups[l.active]!;
    const odd = { ...l, groups: { ...l.groups, [g.id]: { ...g, tabs: [{ id: 'x', kind: 'odd' }, ...g.tabs], shown: 'x' } } };
    expect(parse(JSON.stringify(odd))!.groups[g.id]!.shown).toBe(g.tabs[0]!.id);
  });
});
