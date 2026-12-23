import { describe, expect, it } from 'vitest';
import * as L from '../src/layout.js';
import { wayIn, waysToOpen, type Room } from '../src/waysToOpen.js';

const wide: Room = { phone: false, onePane: false, windows: true };
const browserless: Room = { ...wide, windows: false };
const onePane: Room = { ...wide, onePane: true };
const phone: Room = { phone: true, onePane: true, windows: false };
const offered = (r: Room) => waysToOpen(r).map((w) => w.in);

describe('the ways a document can be opened (1016)', () => {
  it('offers those that differ in the window as it is', () => {
    expect(offered(wide)).toEqual(['here', 'tab', 'beside', 'window', 'side-peek', 'center-peek']);
    expect(offered(browserless)).toEqual(['here', 'tab', 'beside', 'side-peek', 'center-peek']);
    expect(offered(onePane)).toEqual(['here', 'tab', 'side-peek', 'center-peek']);
    expect(offered(phone)).toEqual(['here', 'tab', 'peek']);
  });
  it('opens one that does not fit as the one standing for it', () => {
    expect(wayIn(phone, 'center-peek')).toBe('peek');
    expect(wayIn(phone, 'beside')).toBe('tab');
    expect(wayIn(browserless, 'window')).toBe('tab');
    expect(wayIn(wide, 'window')).toBe('window');
    // A link's Peek (0596) is asked for in any room.
    expect(wayIn(wide, 'peek')).toBe('peek');
  });
  it('has every way stood for by one only, wherever it does not fit', () => {
    for (const r of [wide, browserless, onePane, phone]) {
      const all = waysToOpen(r).flatMap((w) => [w.in, ...w.also]);
      expect(new Set(all).size).toBe(all.length);
      for (const w of ['tab', 'beside', 'window', 'side-peek', 'center-peek'] as const) expect(all).toContain(w);
    }
  });
});

describe('a document still being made, in the panes (1016)', () => {
  const making: L.TabTarget = { kind: 'making', making: 'm1', title: 'Harbour' };
  it('is given its place once made, the way back kept', () => {
    const l = L.open(L.single({ kind: 'file', path: 'set.md' }), making);
    const at = L.makingAt(l, 'm1')!;
    const done = L.retarget(l, at.group, at.tab, { kind: 'file', path: 'harbour.md' });
    const t = L.shownTab(done.groups[done.active])!;
    expect(t).toMatchObject({ kind: 'file', path: 'harbour.md', back: [{ kind: 'file', path: 'set.md' }] });
    expect(L.makingAt(done, 'm1')).toBeNull();
  });
  it('is found in a peek, and never read back from what was kept', () => {
    const l = L.peek(L.single({ kind: 'file', path: 'set.md' }), making, 'side');
    expect(L.makingAt(l, 'm1')?.group).toBe(l.peek!.group);
    const kept = L.parse(JSON.stringify(L.single(making)))!;
    expect(Object.values(kept.groups)[0]!.tabs).toEqual([]);
  });
});
