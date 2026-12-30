// The main area's panes (0178, 0192, 0489): a tree of splits and groups of tabs, each tab with its way back; panes
// split either way or along an edge of the whole area, moved whole, swapped, and each kept room enough.
import { describe, expect, it } from 'vitest';
import { activate, beside, canGo, carried, close, closeOthers, closePeek, closeWhere, fits, go, groupOrder, groupsShown, isSplit, join, joinGroup, move, moveTabBy, movedTargets, moveGroup, moveToEdge, moveToSide, open, paneAfter, paneToward, parse, peek, place, removeGroup, renamed, resize, retarget, shareBetween, shownTab, showPlace, single, split, splitEdge, stepTab, swap, tabAt, unjoin, unpeek, worked, type Layout, type TabTarget } from '../src/layout.js';

const file = (path: string) => ({ kind: 'file' as const, path });
const shownPath = (l: Layout, g = l.active) => {
  const t = shownTab(l.groups[g]);
  return t?.kind === 'file' ? t.path : null;
};
const nameOf = (t: TabTarget) => (t.kind === 'file' ? t.path : t.kind === 'page' ? `page:${t.page}` : t.kind === 'making' ? `making:${t.title}` : `${t.view}:${t.folder}`);
const paths = (l: Layout, g = l.active) => l.groups[g]!.tabs.map(nameOf);
const shown = (l: Layout, g = l.active) => shownTab(l.groups[g])!;

describe('opening', () => {
  it('opens in place of what the tab shows, keeping the way back; forward forgotten as something else is opened', () => {
    let l = single(file('a.md'));
    l = open(l, file('b.md'));
    l = open(l, file('c.md'));
    expect(paths(l)).toEqual(['c.md']);
    expect(shown(l).back?.map(nameOf)).toEqual(['a.md', 'b.md']);
    l = go(l, l.active, -1);
    expect(shownPath(l)).toBe('b.md');
    expect(shown(l).forward?.map(nameOf)).toEqual(['c.md']);
    l = open(l, file('d.md'));
    expect(shown(l).back?.map(nameOf)).toEqual(['a.md', 'b.md']);
    expect(shown(l).forward).toBeUndefined();
  });

  it('in a tab of its own, after the one shown; its tab shown where it has one', () => {
    let l = single(file('a.md'));
    l = open(l, file('b.md'), { tab: true });
    expect(paths(l)).toEqual(['a.md', 'b.md']);
    expect(shown(l).back).toBeUndefined();
    l = open(l, file('a.md'));
    expect(paths(l)).toEqual(['a.md', 'b.md']);
    expect(shownPath(l)).toBe('a.md');
    l = open(l, file('c.md'), { tab: true });
    expect(paths(l)).toEqual(['a.md', 'c.md', 'b.md']);
  });

  it('a group showing nothing takes what is opened as its first tab', () => {
    let l = single();
    l = open(l, file('a.md'));
    expect(paths(l)).toEqual(['a.md']);
  });

  it('a folder in another of its views is the same tab, its history as it was', () => {
    let l = single(file('a.md'));
    l = open(l, { kind: 'folder', view: 'corkboard:cards', folder: 'book' });
    const t = shown(l);
    l = retarget(l, l.active, t.id, { kind: 'folder', view: 'onetext:text', folder: 'book' });
    expect(paths(l)).toEqual(['onetext:text:book']);
    expect(shown(l).back?.map(nameOf)).toEqual(['a.md']);
  });
});

describe('back and forward', () => {
  it('goes back and forward, passing over what is gone and forgetting it', () => {
    let l = single(file('a.md'));
    l = open(l, file('gone.md'));
    l = open(l, file('c.md'));
    const ok = (t: TabTarget) => nameOf(t) !== 'gone.md';
    expect(canGo(shown(l), -1, ok)).toBe(true);
    expect(canGo(shown(l), 1, ok)).toBe(false);
    l = go(l, l.active, -1, ok);
    expect(shownPath(l)).toBe('a.md');
    expect(canGo(shown(l), -1, ok)).toBe(false);
    l = go(l, l.active, 1, ok);
    expect(shownPath(l)).toBe('c.md');
    expect(shown(l).back?.map(nameOf)).toEqual(['a.md']);
  });

  it('nowhere to go: nothing changes', () => {
    const l = single(file('a.md'));
    expect(go(l, l.active, -1)).toBe(l);
    expect(go(l, l.active, 1)).toBe(l);
  });

  it('remembers fifty places at most', () => {
    let l = single(file('0.md'));
    for (let i = 1; i <= 60; i++) l = open(l, file(`${i}.md`));
    expect(shown(l).back).toHaveLength(50);
    expect(nameOf(shown(l).back![0]!)).toBe('10.md');
  });
});

describe('a place seen before, by the browser’s Back and Forward (0395)', () => {
  const placeIn = (l: Layout) => ({ group: l.active, tab: shown(l).id, target: { ...file(shownPath(l)!) } });

  it('in its own tab, through that tab’s history, several steps at once, so its own Back and Forward agree', () => {
    let l = single(file('a.md'));
    const a = placeIn(l);
    l = open(l, file('b.md'));
    const b = placeIn(l);
    l = open(l, file('c.md'));
    l = open(l, file('d.md'));
    // Back two steps past c, to b; then a.
    l = showPlace(l, b);
    expect(shownPath(l)).toBe('b.md');
    expect(shown(l).back?.map(nameOf)).toEqual(['a.md']);
    expect(shown(l).forward?.map(nameOf)).toEqual(['d.md', 'c.md']);
    l = showPlace(l, a);
    expect(shownPath(l)).toBe('a.md');
    expect(shown(l).back).toBeUndefined();
    // The tab's own Forward goes where the browser's would.
    expect(shownPath(go(l, l.active, 1))).toBe('b.md');
    // Forward to d, past b and c.
    l = showPlace(l, { ...a, target: file('d.md') });
    expect(shownPath(l)).toBe('d.md');
    expect(shown(l).back?.map(nameOf)).toEqual(['a.md', 'b.md', 'c.md']);
    expect(shown(l).forward).toBeUndefined();
  });

  it('a tab not showing it, and in neither way, shows it in place of what it shows', () => {
    let l = single(file('a.md'));
    const p = placeIn(l);
    l = open(l, file('b.md'));
    l = { ...l, groups: { ...l.groups, [l.active]: { ...l.groups[l.active]!, tabs: [{ ...shown(l), back: [] }] } } };
    l = showPlace(l, p);
    expect(shownPath(l)).toBe('a.md');
    expect(shown(l).back?.map(nameOf)).toEqual(['b.md']);
  });

  it('another tab shown, the pane made the active one', () => {
    let l = single(file('a.md'));
    const a = placeIn(l);
    l = open(l, file('b.md'), { tab: true });
    l = beside(l, file('c.md'));
    expect(shownPath(l)).toBe('c.md');
    l = showPlace(l, a);
    expect(shownPath(l)).toBe('a.md');
    expect(paths(l)).toEqual(['a.md', 'b.md']);
  });

  it('its tab closed: the tab showing it now, else a tab of its own in its pane, else in the active one', () => {
    let l = single(file('a.md'));
    const a = placeIn(l);
    l = open(l, file('b.md'), { tab: true });
    l = close(l, l.active, a.tab);
    l = showPlace(l, a);
    expect(paths(l)).toEqual(['b.md', 'a.md']);
    expect(shownPath(l)).toBe('a.md');
    // Its pane gone: the active one's.
    const there = showPlace(l, { group: 'gone', tab: 'gone', target: file('z.md') });
    expect(paths(there)).toEqual(['b.md', 'a.md', 'z.md']);
    // Shown by another tab already: that one.
    expect(showPlace(l, { group: l.active, tab: 'gone', target: file('b.md') }).groups[l.active]!.tabs.map(nameOf)).toEqual(['b.md', 'a.md']);
    expect(shownPath(showPlace(l, { group: l.active, tab: 'gone', target: file('b.md') }))).toBe('b.md');
  });
});

describe('a component’s pages', () => {
  it('a page is opened as a file is, the same one for what it shows, whatever its title says', () => {
    let l = single(file('a.md'));
    l = open(l, { kind: 'page', page: 'library:item', arg: { id: 'x', title: 'Kelp' } }, { tab: true });
    l = open(l, { kind: 'page', page: 'library:item', arg: { id: 'x', title: 'Kelp forests' } });
    expect(paths(l)).toEqual(['a.md', 'page:library:item']);
    l = open(l, { kind: 'page', page: 'library:item', arg: { id: 'y' } });
    expect(paths(l)).toEqual(['a.md', 'page:library:item']);
    expect(shown(l).back?.length).toBe(1);
    expect(parse(JSON.stringify(l))).toEqual(l);
  });
});

describe('a source carried into another workspace’s panes (0605)', () => {
  const notebook: TabTarget = { kind: 'page', page: 'devices:document', arg: { device: 'rm', id: 'n1', title: 'Field notes' } };

  it('beside the draft shown, in a tab of its own, the draft’s pane still the one worked in', () => {
    const l = single(file('chapter.md'));
    const a = l.active;
    const { layout, tab } = carried(l, notebook);
    expect(layout.active).toBe(a);
    expect(paths(layout, a)).toEqual(['chapter.md']);
    const [, b] = groupOrder(layout);
    expect(paths(layout, b)).toEqual(['page:devices:document']);
    expect(shown(layout, b).id).toBe(tab);
  });

  it('into the pane beside where there is one, not a third', () => {
    let l = beside(single(file('a.md')), file('b.md'));
    const [a, b] = groupOrder(l);
    l = { ...l, active: a! };
    const { layout, tab } = carried(l, notebook);
    expect(groupOrder(layout)).toEqual([a, b]);
    expect(layout.active).toBe(a);
    expect(paths(layout, b)).toEqual(['b.md', 'page:devices:document']);
    expect(shown(layout, b).id).toBe(tab);
  });

  it('in the active pane where it shows nothing (panes never opened)', () => {
    const l = single();
    const { layout, tab } = carried(l, notebook);
    expect(groupOrder(layout)).toEqual([l.active]);
    expect(shown(layout).id).toBe(tab);
  });

  it('where a tab of them shows it already, that tab shown, whatever its title says', () => {
    let l = open(single(file('a.md')), { ...notebook, arg: { device: 'rm', id: 'n1', title: 'Old name' } }, { tab: true });
    const had = shown(l).id;
    l = open(l, file('a.md'));
    const { layout, tab } = carried(l, notebook);
    expect(tab).toBe(had);
    expect(shown(layout).id).toBe(had);
    expect(paths(layout)).toEqual(['a.md', 'page:devices:document']);
  });
});

describe('beside', () => {
  it('opens a pane at the right; then into it, never a third (the app’s way, though the tree takes any)', () => {
    let l = single(file('a.md'));
    const a = l.active;
    l = beside(l, file('b.md'));
    const b = l.active;
    expect(groupOrder(l)).toEqual([a, b]);
    expect(isSplit(l.root) && l.root.sizes).toEqual([0.5, 0.5]);
    l = { ...l, active: a };
    l = beside(l, file('c.md'));
    expect(groupOrder(l)).toEqual([a, b]);
    expect(l.active).toBe(b);
    expect(paths(l, b)).toEqual(['c.md']);
    expect(shown(l, b).back?.map(nameOf)).toEqual(['b.md']);
  });

  it('nothing said: what the active pane shows, again beside it; with two, the other made active', () => {
    let l = single(file('a.md'));
    const a = l.active;
    l = beside(l, null);
    expect(paths(l)).toEqual(['a.md']);
    expect(l.active).not.toBe(a);
    l = beside(l, null);
    expect(l.active).toBe(a);
  });

  it('closing a pane’s last tab takes the pane away; the last pane stays, empty', () => {
    let l = single(file('a.md'));
    const a = l.active;
    l = split(l, a, 'right', file('b.md'));
    const b = l.active;
    l = close(l, b, l.groups[b]!.tabs[0]!.id);
    expect(groupOrder(l)).toEqual([a]);
    expect(l.root).toEqual({ group: a });
    l = close(l, a, l.groups[a]!.tabs[0]!.id);
    expect(l.groups[a]!.tabs).toEqual([]);
    expect(l.groups[a]!.shown).toBeNull();
  });

  it('a pane on the left, taken out: the other all of the area', () => {
    let l = single(file('a.md'));
    const a = l.active;
    l = split(l, a, 'left', file('b.md'));
    const b = l.active;
    expect(groupOrder(l)).toEqual([b, a]);
    l = removeGroup(l, b);
    expect(l.root).toEqual({ group: a });
  });
});

describe('the tree (the engine’s: any shape, 0178)', () => {
  it('a group to the right, then below it: a row with a column in it, each half', () => {
    let l = single(file('a.md'));
    const first = l.active;
    l = split(l, first, 'right', file('b.md'));
    const second = l.active;
    l = split(l, second, 'down', file('c.md'));
    const third = l.active;
    expect(groupOrder(l)).toEqual([first, second, third]);
    const root = l.root;
    expect(isSplit(root) && root.dir).toBe('row');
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

  it('a pane taken out gives its share to the one before it, else the one after; a split left with one child is that child', () => {
    let l = single(file('a.md'));
    const a = l.active;
    l = split(l, a, 'right', file('b.md'));
    const b = l.active;
    l = split(l, b, 'right', file('c.md'));
    const c = l.active;
    expect(isSplit(l.root) && l.root.sizes).toEqual([0.5, 0.25, 0.25]);
    expect((removeGroup(l, c).root as { sizes: number[] }).sizes).toEqual([0.5, 0.5]);
    expect((removeGroup(l, a).root as { sizes: number[] }).sizes).toEqual([0.75, 0.25]);
    let t = single(file('a.md'));
    const x = t.active;
    t = split(t, x, 'right', file('b.md'));
    const y = t.active;
    t = split(t, y, 'down', file('c.md'));
    t = removeGroup(t, t.active);
    expect(t.root).toEqual({ dir: 'row', children: [{ group: x }, { group: y }], sizes: [0.5, 0.5] });
  });
});

describe('moving tabs', () => {
  it('within a group, to the other group, and to a new group beside', () => {
    let l = single(file('a.md'));
    const a = l.active;
    l = open(l, file('b.md'), { tab: true });
    l = open(l, file('c.md'), { tab: true });
    const c = l.groups[a]!.tabs[2]!.id;
    l = move(l, a, c, a, 0);
    expect(paths(l, a)).toEqual(['c.md', 'a.md', 'b.md']);
    l = moveToSide(l, a, c, a, 'right');
    const d = l.active;
    expect(paths(l, a)).toEqual(['a.md', 'b.md']);
    expect(paths(l, d)).toEqual(['c.md']);
    l = move(l, a, l.groups[a]!.tabs[1]!.id, d);
    expect(paths(l, d)).toEqual(['c.md', 'b.md']);
    expect(shownPath(l, d)).toBe('b.md');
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
    l = open(l, file('b.md'), { tab: true });
    l = open(l, file('c.md'), { tab: true });
    const g = l.active;
    const [ta, tb] = l.groups[g]!.tabs;
    l = { ...l, groups: { ...l.groups, [g]: { ...l.groups[g]!, shown: tb!.id } } };
    l = close(l, g, tb!.id);
    expect(shownPath(l)).toBe('c.md');
    l = close(l, g, l.groups[g]!.shown!);
    expect(shownPath(l)).toBe('a.md');
    l = open(l, file('d.md'), { tab: true });
    l = closeOthers(l, g, ta!.id);
    expect(paths(l)).toEqual(['a.md']);
  });

  it('what is gone: forgotten from every history; a tab showing it goes back, else closes, an empty pane going too', () => {
    let l = single(file('a.md'));
    const a = l.active;
    l = open(l, file('gone.md'));
    l = open(l, file('b.md'));
    l = split(l, a, 'right', file('gone.md'));
    const b = l.active;
    l = open(l, file('c.md'), { group: a });
    l = go(l, a, -1);
    l = go(l, a, -1);
    expect(shownPath(l, a)).toBe('gone.md');
    l = closeWhere(l, (t) => t.kind === 'file' && t.path === 'gone.md');
    expect(groupOrder(l)).toEqual([a]);
    expect(l.groups[b]).toBeUndefined();
    expect(shownPath(l, a)).toBe('a.md');
    expect(shown(l, a).forward?.map(nameOf)).toEqual(['c.md', 'b.md']);
  });
});

describe('the rest', () => {
  it('follows files renamed or moved, a folder and all in it, in each tab’s history too', () => {
    let l = single(file('book/one.md'));
    l = open(l, file('notes.md'), { tab: true });
    l = open(l, { kind: 'folder', view: 'onetext:text', folder: 'book', paths: ['book/one.md', 'notes.md'] }, { tab: true });
    l = open(l, file('book/two.md'));
    l = renamed(l, 'book', 'novel');
    expect(paths(l)).toEqual(['novel/one.md', 'notes.md', 'novel/two.md']);
    const back = shown(l).back![0]!;
    expect(back.kind === 'folder' && [back.folder, back.paths]).toEqual(['novel', ['novel/one.md', 'notes.md']]);
    expect(renamed(l, 'elsewhere', 'x')).toBe(l);
  });

  it('says what a rename moved, tab by tab, for where the person was in each to follow (0178)', () => {
    let l = single(file('book/one.md'));
    l = open(l, file('notes.md'));
    l = open(l, file('book/two.md'), { tab: true });
    const tabs = Object.values(l.groups)[0]!.tabs;
    const after = renamed(l, 'book', 'novel');
    expect(movedTargets(l, after)).toEqual([
      { tab: tabs[0]!.id, from: file('book/one.md'), to: file('novel/one.md') },
      { tab: tabs[1]!.id, from: file('book/two.md'), to: file('novel/two.md') },
    ]);
    // A tab left as it was (one shown, which follows its editor): nothing of it moved.
    const skipped = renamed(l, 'book', 'novel', (t) => t.id === tabs[1]!.id);
    expect(movedTargets(l, skipped)).toEqual([{ tab: tabs[0]!.id, from: file('book/one.md'), to: file('novel/one.md') }]);
    expect(movedTargets(l, renamed(l, 'elsewhere', 'x'))).toEqual([]);
  });

  it('a divider moved shares its two panes, neither below the smallest share', () => {
    expect(shareBetween([0.5, 0.5], 0, 0.7)).toEqual([0.7, 0.30000000000000004]);
    expect(shareBetween([0.5, 0.5], 0, 0)).toEqual([0.1, 0.9]);
    let l = single(file('a.md'));
    l = split(l, l.active, 'right', file('b.md'));
    l = resize(l, [], [0.3, 0.7]);
    expect(isSplit(l.root) && l.root.sizes).toEqual([0.3, 0.7]);
    const p = place(l);
    expect(Object.values(p.groups)).toEqual([{ x: 0, y: 0, w: 0.3, h: 1 }, { x: 0.3, y: 0, w: 0.7, h: 1 }]);
  });

  it('reads back what was kept, and nothing that is not a layout', () => {
    let l = single(file('a.md'));
    l = open(l, file('b.md'));
    l = split(l, l.active, 'right', file('c.md'));
    expect(parse(JSON.stringify(l))).toEqual(l);
    expect(parse(null)).toBeNull();
    expect(parse('{')).toBeNull();
    expect(parse(JSON.stringify({ ...l, active: 'nope' }))).toBeNull();
    expect(parse(JSON.stringify({ ...l, root: { group: 'nope' } }))).toBeNull();
    // A tab that is not one is dropped; what is shown is then the first. A place in its history not one, likewise.
    const g = l.groups[l.active]!;
    const odd = { ...l, groups: { ...l.groups, [g.id]: { ...g, tabs: [{ id: 'x', kind: 'odd' }, { ...g.tabs[0], back: [{ kind: 'odd' }, file('z.md')] }], shown: 'x' } } };
    const read = parse(JSON.stringify(odd))!;
    expect(read.groups[g.id]!.shown).toBe(g.tabs[0]!.id);
    expect(read.groups[g.id]!.tabs[0]!.back).toEqual([file('z.md')]);
  });

  it('one kept before 0192 is read as it was, its tree whole, its preview tabs plain', () => {
    const kept = {
      root: { dir: 'row', children: [{ group: 'g1' }, { dir: 'column', children: [{ group: 'g2' }, { group: 'g3' }], sizes: [0.5, 0.5] }], sizes: [0.5, 0.5] },
      groups: {
        g1: { id: 'g1', tabs: [{ id: 't1', kind: 'file', path: 'a.md', preview: true }], shown: 't1' },
        g2: { id: 'g2', tabs: [{ id: 't2', kind: 'file', path: 'b.md' }], shown: 't2' },
        g3: { id: 'g3', tabs: [{ id: 't3', kind: 'file', path: 'c.md' }], shown: 't3' },
      },
      active: 'g3',
    };
    const l = parse(JSON.stringify(kept))!;
    expect(groupOrder(l)).toEqual(['g1', 'g2', 'g3']);
    expect(l.root).toEqual(kept.root);
    expect(l.groups.g1!.tabs[0]).toEqual({ id: 't1', kind: 'file', path: 'a.md' });
    // Beside, as the app offers it: into the pane after the active one, else the one before; no fourth.
    expect(groupOrder(beside(l, file('d.md')))).toEqual(['g1', 'g2', 'g3']);
    expect(paths(beside(l, file('d.md')), 'g2')).toEqual(['d.md']);
  });
});

describe('one pane where there is room for one (0443)', () => {
  it('joins the other pane\'s tabs into the active one, what it shows still shown; puts them beside again, as they were', () => {
    let l = single(file('a.md'));
    l = open(l, file('b.md'), { tab: true });
    const left = l.active;
    l = split(l, left, 'right', file('c.md'));
    const right = l.active;
    l = open(l, file('a.md'), { tab: true });
    l = open(l, file('d.md'));
    l = open(l, file('e.md'), { tab: true });
    l = activate(l, right, l.groups[right]!.tabs[1]!.id);
    l = activate(l, left);
    const backOfD = l.groups[right]!.tabs[1]!.back;
    expect(backOfD?.map(nameOf)).toEqual(['a.md']);

    const { layout: one, joined } = join(l);
    expect(groupOrder(one)).toEqual([left]);
    expect(paths(one)).toEqual(['a.md', 'b.md', 'c.md', 'd.md', 'e.md']);
    expect(shownPath(one)).toBe('b.md');

    let back = unjoin(one, [joined]);
    expect(groupOrder(back)).toHaveLength(2);
    const made = groupOrder(back)[1]!;
    expect(groupOrder(back)[0]).toBe(left);
    expect(paths(back, left)).toEqual(['a.md', 'b.md']);
    expect(paths(back, made)).toEqual(['c.md', 'd.md', 'e.md']);
    // Each tab as it was, its way back too; what was shown still shown, and the pane beside showing what it showed.
    expect(back.groups[made]!.tabs[1]!.back).toEqual(backOfD);
    expect(back.active).toBe(left);
    expect(shownPath(back, left)).toBe('b.md');
    expect(shownPath(back, made)).toBe('d.md');

    // A tab from beside shown while narrow: shown still, in its pane again, that pane the active one.
    const d = one.groups[left]!.tabs.find((t) => nameOf(t) === 'd.md')!.id;
    back = unjoin(activate(one, left, d), [joined]);
    expect(back.active).not.toBe(left);
    expect(shownPath(back)).toBe('d.md');
  });

  it('puts nothing back that was closed meanwhile, nor leaves the pane with none of its own', () => {
    let l = single(file('a.md'));
    l = split(l, l.active, 'left', file('b.md'));
    l = activate(l, groupOrder(l)[1]!);
    const { layout: one, joined } = join(l);
    expect(paths(one)).toEqual(['a.md', 'b.md']);
    // b.md closed: nothing to put back.
    const closed = close(one, one.active, one.groups[one.active]!.tabs[1]!.id);
    expect(groupOrder(unjoin(closed, [joined]))).toHaveLength(1);
    // a.md closed: b.md is all there is, kept in the one pane.
    const only = close(one, one.active, one.groups[one.active]!.tabs[0]!.id);
    expect(groupOrder(unjoin(only, [joined]))).toHaveLength(1);
    // Both open: b.md at the left again.
    const back = unjoin(one, [joined]);
    expect(paths(back, groupOrder(back)[0])).toEqual(['b.md']);
    expect(paths(back, groupOrder(back)[1])).toEqual(['a.md']);
  });

  it('puts back the whole shape (0489): a pane below another, one along the foot', () => {
    let l = single(file('a.md'));
    const a = l.active;
    l = split(l, a, 'right', file('b.md'));
    const b = l.active;
    l = split(l, b, 'down', file('c.md'));
    l = splitEdge(l, 'down', file('d.md'));
    l = activate(l, a);
    const shape = JSON.stringify(place(l).groups);
    const { layout: one, joined } = join(l);
    expect(groupOrder(one)).toEqual([a]);
    const back = unjoin(one, [joined]);
    expect(JSON.stringify(place(back).groups)).toBe(shape);
    expect(groupOrder(back).map((g) => paths(back, g))).toEqual([['a.md'], ['b.md'], ['c.md'], ['d.md']]);
  });

  it('undoes several joins, the latest first: a pane made while narrow is put back beside the one it was made from', () => {
    let l = single(file('a.md'));
    const a = l.active;
    l = split(l, a, 'down', file('b.md'));
    l = activate(l, a);
    const first = join(l);
    // Made while narrow, joined at once.
    const made = split(first.layout, a, 'right', file('c.md'));
    const second = join(activate(made, a));
    const back = unjoin(second.layout, [first.joined, second.joined]);
    const p = place(back).groups;
    const at = (path: string) => p[groupOrder(back).find((g) => paths(back, g).includes(path))!]!;
    expect(at('a.md')).toEqual({ x: 0, y: 0, w: 0.5, h: 0.5 });
    expect(at('c.md')).toEqual({ x: 0.5, y: 0, w: 0.5, h: 0.5 });
    expect(at('b.md')).toEqual({ x: 0, y: 0.5, w: 1, h: 0.5 });
  });
});

describe('panes of any shape (0489)', () => {
  /** A row of a, b; b over c on the right. */
  const three = () => {
    let l = single(file('a.md'));
    const a = l.active;
    l = split(l, a, 'right', file('b.md'));
    const b = l.active;
    l = split(l, b, 'down', file('c.md'));
    return { l, a, b, c: l.active };
  };

  it('splits the whole area along an edge: a pane across all of its foot, or one more in a row running that way', () => {
    const { l, a, b, c } = three();
    const foot = splitEdge(l, 'down', file('d.md'));
    const d = foot.active;
    expect(paths(foot, d)).toEqual(['d.md']);
    expect(place(foot).groups[d]).toEqual({ x: 0, y: 0.5, w: 1, h: 0.5 });
    expect(place(foot).groups[a]).toEqual({ x: 0, y: 0, w: 0.5, h: 0.5 });
    // The top split is a row: one more in it, a third each.
    const right = splitEdge(l, 'right', file('d.md'));
    expect(isSplit(right.root) && right.root.dir).toBe('row');
    expect(isSplit(right.root) && right.root.sizes.map((s) => +s.toFixed(4))).toEqual([0.3333, 0.3333, 0.3333]);
    expect(groupOrder(right)).toEqual([a, b, c, right.active]);
    const left = splitEdge(l, 'left', null);
    expect(groupOrder(left)[0]).toBe(left.active);
    expect(left.groups[left.active]!.tabs).toEqual([]);
  });

  it('moves a pane whole, its tabs and their ways back with it, beside another or along an edge', () => {
    const { l: start, a, b, c } = three();
    let l = start;
    l = open(l, file('e.md'), { group: c });
    const tabs = l.groups[c]!.tabs;
    // c from below b to the left of a.
    const moved = moveGroup(l, c, { group: a, side: 'left' });
    expect(groupOrder(moved)).toEqual([c, a, b]);
    expect(moved.groups[c]!.tabs).toBe(tabs);
    expect(moved.active).toBe(c);
    // b's column gone with c: b is the row's last, as wide as it was, all the height.
    expect(place(moved).groups[b]).toEqual({ x: 0.5, y: 0, w: 0.5, h: 1 });
    expect(isSplit(moved.root) && moved.root.children.every((n) => !isSplit(n))).toBe(true);
    // a along the top of the whole area: what is left is b over c, a column, so a is a third in it, as much as each.
    const round = (r: { x: number; y: number; w: number; h: number } | undefined) => r && Object.fromEntries(Object.entries(r).map(([k, v]) => [k, +v.toFixed(4)]));
    const top = moveGroup(l, a, { edge: 'up' });
    expect(round(place(top).groups[a])).toEqual({ x: 0, y: 0, w: 1, h: 0.3333 });
    expect(round(place(top).groups[b])).toEqual({ x: 0, y: 0.3333, w: 1, h: 0.3333 });
    // From a row of two, along the top: the whole of the rest below it, half each.
    const one = single(file('x.md'));
    const x = one.active;
    const two = split(one, x, 'right', null);
    const up = moveGroup(split(two, two.active, 'right', null), x, { edge: 'up' });
    expect(place(up).groups[x]).toEqual({ x: 0, y: 0, w: 1, h: 0.5 });
  });

  it('a move that changes nothing is no move: the same layout', () => {
    const { l, a, b, c } = three();
    expect(moveGroup(l, a, { group: a, side: 'right' })).toBe(l);
    expect(moveGroup(l, c, { group: b, side: 'down' })).toBe(l);
    const one = single(file('a.md'));
    expect(moveGroup(one, one.active, { edge: 'left' })).toBe(one);
    expect(moveToEdge(one, one.active, one.groups[one.active]!.tabs[0]!.id, 'left')).toBe(one);
  });

  it('swaps two panes, each with all it had', () => {
    const { l, a, c } = three();
    const s = swap(l, a, c);
    expect(place(s).groups[a]).toEqual(place(l).groups[c]);
    expect(place(s).groups[c]).toEqual(place(l).groups[a]);
    expect(s.groups).toBe(l.groups);
    expect(s.active).toBe(a);
    expect(swap(l, a, a)).toBe(l);
  });

  it('joins a pane to another’s tabs, from where it is dropped: what it showed shown there, the pane gone', () => {
    let l = open(single(file('a.md')), file('b.md'), { tab: true });
    const a = l.active;
    l = open(split(l, a, 'right', file('c.md')), file('b.md'), { tab: true });
    const b = l.active;
    // Dropped after the first tab; the same thing open in both is one tab, and it was what the pane showed.
    const j = joinGroup(l, b, a, 1);
    expect(groupOrder(j)).toEqual([a]);
    expect(j.active).toBe(a);
    expect(j.groups[a]!.tabs.map((t) => t.kind === 'file' && t.path)).toEqual(['a.md', 'c.md', 'b.md']);
    expect(shownTab(j.groups[a])).toMatchObject({ path: 'b.md' });
    expect(joinGroup(l, a, a, 0)).toBe(l);
  });

  it('moves a tab to an edge: a new pane there with it; its pane, left with none, gone', () => {
    const { l, b } = three();
    const t = l.groups[b]!.tabs[0]!.id;
    const m = moveToEdge(l, b, t, 'left');
    expect(m.groups[b]).toBeUndefined();
    expect(paths(m, m.active)).toEqual(['b.md']);
    expect(place(m).groups[m.active]).toEqual({ x: 0, y: 0, w: 1 / 3, h: 1 });
  });

  it('fits: each pane at least the least room, or no less than it had', () => {
    const one = single(file('a.md'));
    const area = { w: 1000, h: 600 };
    expect(fits(one, split(one, one.active, 'right', null), area)).toBe(true);
    // 1000 wide: a third pane in the row leaves 250 each, too narrow.
    const two = split(one, one.active, 'right', null);
    expect(fits(two, split(two, two.active, 'right', null), area)).toBe(false);
    expect(fits(two, split(two, two.active, 'down', null), area)).toBe(true);
    // 300 high: no split down.
    expect(fits(one, split(one, one.active, 'down', null), { w: 1000, h: 300 })).toBe(false);
    // A pane already narrower than the least (a divider dragged): no narrower, but what keeps it as it is fits.
    const narrow = resize(two, [], [0.2, 0.8]);
    const right = groupOrder(narrow)[1]!;
    expect(fits(narrow, split(narrow, right, 'down', null), area)).toBe(true);
    // A new pane is given the least at least: none below the narrow one.
    expect(fits(narrow, split(narrow, groupOrder(narrow)[0]!, 'down', null), area)).toBe(false);
    expect(fits(narrow, split(narrow, groupOrder(narrow)[0]!, 'right', null), area)).toBe(false);
  });

  it('a split taken into one running the same way, as a pane is taken out: no more dividers than the shape needs', () => {
    let l = single(file('a.md'));
    const a = l.active;
    l = split(l, a, 'right', file('b.md'));
    const b = l.active;
    l = split(l, b, 'down', file('c.md'));
    const c = l.active;
    l = split(l, c, 'right', file('d.md'));
    // row[a, column[b, row[c, d]]]: b taken out leaves row[a, row[c, d]], one row of three.
    const r = removeGroup(l, b);
    expect(isSplit(r.root) && r.root.children.length).toBe(3);
    expect(place(r).dividers).toHaveLength(2);
  });
});

describe('peeks over the panes (0490)', () => {
  it('opens a peek outside the tree, worked in, and closes it back to the pane it was opened from', () => {
    const l0 = single(file('a.md'));
    const from = l0.active;
    const l = peek(l0, file('b.md'), 'side');
    expect(l.peek).toEqual({ group: l.active, how: 'side', from });
    expect(groupOrder(l)).toEqual([from]);
    // Shown all the same: who may change its file is asked as a pane's is (else a shared workspace's peek stayed read-only).
    expect(groupsShown(l)).toEqual([from, l.active]);
    expect(Object.keys(place(l).groups)).toEqual([from]);
    expect(shownPath(l)).toBe('b.md');
    expect(shownPath(l, from)).toBe('a.md');
    expect(worked(l)).toBe(from);
    const closed = closePeek(l);
    expect(closed.peek).toBeUndefined();
    expect(closed.active).toBe(from);
    expect(Object.keys(closed.groups)).toEqual([from]);
    expect(groupsShown(closed)).toEqual([from]);
  });

  it('opens what is peeked again in the same peek, its way back kept, shown as said', () => {
    let l = peek(single(file('a.md')), file('b.md'), 'side');
    const g = l.active;
    l = open(l, file('c.md'));
    l = peek(l, file('d.md'), 'center');
    expect(l.active).toBe(g);
    expect(l.peek?.how).toBe('center');
    expect(paths(l)).toEqual(['d.md']);
    expect(shown(l).back?.map(nameOf)).toEqual(['b.md', 'c.md']);
  });

  it('closes as its last tab closes, and a pane beside closed under it hands its peek to the one left', () => {
    let l = peek(single(file('a.md')), file('b.md'), 'side');
    expect(close(l, l.active, shown(l).id).peek).toBeUndefined();
    l = beside(single(file('a.md')), file('c.md'));
    const right = l.active;
    const left = groupOrder(l)[0]!;
    l = peek(l, file('b.md'), 'center');
    l = removeGroup(l, right);
    expect(l.peek?.from).toBe(left);
    expect(closePeek(l).active).toBe(left);
    // The only pane in the tree is not closed with its last tab while a peek is open.
    l = close(l, left, shown(l, left).id);
    expect(groupOrder(l)).toEqual([left]);
  });

  it('opens what it shows as a page, in place or beside', () => {
    const l = peek(single(file('a.md')), file('b.md'), 'side');
    const here = unpeek(l, 'here');
    expect(here.peek).toBeUndefined();
    expect(paths(here)).toEqual(['b.md']);
    expect(shown(here).back?.map(nameOf)).toEqual(['a.md']);
    const side = unpeek(l, 'beside');
    expect(groupOrder(side).map((g) => shownPath(side, g))).toEqual(['a.md', 'b.md']);
    expect(side.peek).toBeUndefined();
  });

  it('stays over panes split or joined under it, and is closed by the browser going back to a pane', () => {
    let l = peek(single(file('a.md')), file('b.md'), 'side');
    const g = l.active;
    const from = l.peek!.from;
    l = split(l, from, 'right', file('c.md'));
    expect(l.peek?.group).toBe(g);
    l = activate(l, g);
    const joined = join(l).layout;
    expect(joined.active).toBe(g);
    expect(groupOrder(joined)).toEqual([from]);
    const back = showPlace(l, { group: from, tab: shown(l, from).id, target: file('a.md') });
    expect(back.peek).toBeUndefined();
    expect(back.active).toBe(from);
  });
});

describe('the tabs and the panes by their keys (0993)', () => {
  const tabs = () => ['b.md', 'c.md', 'd.md'].reduce((l, p) => open(l, file(p), { tab: true }), single(file('a.md')));

  it('the next or the previous tab of a pane, round from the last to the first, its way back kept', () => {
    let l = tabs();
    expect(paths(l)).toEqual(['a.md', 'b.md', 'c.md', 'd.md']);
    l = activate(l, l.active, l.groups[l.active]!.tabs[0]!.id);
    l = stepTab(l, l.active, 1);
    expect(shownPath(l)).toBe('b.md');
    l = stepTab(l, l.active, -1);
    l = stepTab(l, l.active, -1);
    expect(shownPath(l)).toBe('d.md');
    l = stepTab(l, l.active, 1);
    expect(shownPath(l)).toBe('a.md');
    // One tab: nothing to step to.
    const one = single(file('a.md'));
    expect(stepTab(one, one.active, 1)).toBe(one);
  });

  it('a tab by its place, 9 its last; none past its last', () => {
    let l = tabs();
    l = tabAt(l, l.active, 1);
    expect(shownPath(l)).toBe('a.md');
    l = tabAt(l, l.active, 3);
    expect(shownPath(l)).toBe('c.md');
    l = tabAt(l, l.active, 9);
    expect(shownPath(l)).toBe('d.md');
    expect(tabAt(l, l.active, 5)).toBe(l);
  });

  it('the next or the previous pane in reading order, round; from a peek, the one under it; none with one pane', () => {
    let l = single(file('a.md'));
    expect(paneAfter(l, 1)).toBeNull();
    const a = l.active;
    l = beside(l, file('b.md'));
    const b = l.active;
    l = split(l, b, 'down', file('c.md'));
    const [, , c] = groupOrder(l);
    expect(groupOrder(l)).toEqual([a, b, c]);
    l = activate(l, b);
    expect(paneAfter(l, 1)).toBe(c);
    expect(paneAfter(l, -1)).toBe(a);
    l = activate(l, c!);
    expect(paneAfter(l, 1)).toBe(a);
    l = peek(activate(l, a), file('d.md'), 'side');
    expect(paneAfter(l, 1)).toBe(b);
  });
});

describe('panes and tabs by direction (1117)', () => {
  /** a on the left, whole; on the right b above c. */
  const three = () => {
    let l = single(file('a.md'));
    const a = l.active;
    l = beside(l, file('b.md'));
    const b = l.active;
    l = split(l, b, 'down', file('c.md'));
    return { l, a, b, c: l.active };
  };

  it('the pane on a side of the one worked in: the nearest, that lies most along it; none where there is none', () => {
    const { l, a, b, c } = three();
    expect([paneToward(l, 'up'), paneToward(l, 'left'), paneToward(l, 'right'), paneToward(l, 'down')]).toEqual([b, a, null, null]);
    const from = activate(l, a);
    // Both as near and as much along it: the first.
    expect(paneToward(from, 'right')).toBe(b);
    // The lower one larger: that one.
    const at = isSplit(from.root) && from.root.children.findIndex(isSplit);
    expect(paneToward(resize(from, [at as number], [0.3, 0.7]), 'right')).toBe(c);
    expect(paneToward(from, 'up')).toBeNull();
  });

  it('a tab moved along its row, then into the pane beside, at the end it came by', () => {
    let l = single(file('a.md'));
    l = open(l, file('b.md'), { tab: true });
    const first = l.active;
    const paths = (g: string) => l.groups[g]?.tabs.map((t) => (t.kind === 'file' ? t.path : ''));
    expect(moveTabBy(l, 1)).toBe(l);
    l = moveTabBy(l, -1);
    expect(paths(first)).toEqual(['b.md', 'a.md']);
    expect(moveTabBy(l, -1)).toBe(l);
    l = activate(beside(l, file('c.md')), first);
    const second = groupOrder(l)[1]!;
    l = moveTabBy(moveTabBy(l, 1), 1);
    expect(paths(first)).toEqual(['a.md']);
    expect(paths(second)).toEqual(['b.md', 'c.md']);
    expect(l.active).toBe(second);
  });
});
