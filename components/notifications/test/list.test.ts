// The list of the device's notifications (1114 §2), in its parts: what needs you, what is new, what was seen, and
// the older ones. Drawn, it is the browser spec's (notifications.spec.ts).
import { describe, expect, it } from 'vitest';
import type { NotificationListed } from '@kuraa-writer/page-kit';
import { folded, freshPaths, grouped, nameOf, partsOf, RECENT_MS, swipedAway, togetherOf, whenOf } from '../src/list.js';

const NOW = Date.UTC(2026, 11, 30, 12);
const DAY = 24 * 60 * 60 * 1000;
const event = (key: string, at: number, more: Partial<NotificationListed> = {}): NotificationListed => ({ key, id: key, source: 'comments', kind: 'comments', nature: 'event', importance: 'normal', title: key, at, ...more });
const condition = (key: string, more: Partial<NotificationListed> = {}): NotificationListed => ({ key, id: key, source: 'sites', kind: 'sites', nature: 'condition', importance: 'normal', title: key, at: NOW - DAY, ...more });
const keys = (gs: { path: string | null; entries: NotificationListed[] }[]) => gs.map((g) => [g.path, ...g.entries.map((n) => n.key)]);

describe('a row swiped away (1114 §6)', () => {
  it('is one moved sideways a third of its width, or 120 px in a wide one; not one moved up and down', () => {
    expect(swipedAway(130, 5, 360)).toBe(true);
    expect(swipedAway(-125, 0, 360)).toBe(true);
    expect(swipedAway(90, 0, 360)).toBe(false);
    expect(swipedAway(90, 0, 240)).toBe(true);
    expect(swipedAway(130, 200, 360)).toBe(false);
  });
});

describe('the documents something new is about (1114 §5)', () => {
  it('are those of the open workspace’s events not yet seen: no condition, none seen, none of another workspace', () => {
    const list = [
      event('a', NOW, { unseen: true, about: { path: 'a.md' } }),
      event('a2', NOW, { unseen: true, about: { path: 'a.md' } }),
      event('seen', NOW, { about: { path: 'seen.md' } }),
      event('other', NOW, { unseen: true, about: { path: 'other.md' } }),
      event('nowhere', NOW, { unseen: true }),
      condition('true', { about: { path: 'true.md' } }),
    ];
    expect([...freshPaths(list, (key) => (key === 'other' ? 'Field notes' : null))]).toEqual(['a.md']);
  });
});

describe('the list of notifications, in its parts (1114 §2)', () => {
  it('puts what needs you first, those dismissed after; what is new; what was seen; the older ones apart', () => {
    const list = [
      condition('held', { importance: 'urgent' }),
      condition('quiet', { dismissed: true }),
      condition('unpublished'),
      event('new', NOW - 1000, { unseen: true }),
      event('opened', NOW - 2000),
      event('seen', NOW - DAY),
      event('old', NOW - RECENT_MS - 1),
    ];
    const p = partsOf(list, new Set(['opened']), NOW);
    expect(p.needs.map((n) => n.key)).toEqual(['held', 'unpublished', 'quiet']);
    // What was new as the list opened stays under New while it is open, though seen by then.
    expect(keys(p.fresh)).toEqual([[null, 'new'], [null, 'opened']]);
    expect(keys(p.seen)).toEqual([[null, 'seen']]);
    expect(keys(p.earlier)).toEqual([[null, 'old']]);
  });

  it('groups events under the document each is about, a group where its newest is; the same path in two workspaces is two', () => {
    const a = { path: 'notes/a.md', workspace: 'w1' };
    const gs = grouped([
      event('a1', 100, { about: a }),
      event('b1', 300, { about: { path: 'b.md', workspace: 'w1' } }),
      event('alone', 250),
      event('a2', 400, { about: a }),
      event('other', 50, { about: { path: 'notes/a.md', workspace: 'w2' } }),
    ]);
    expect(keys(gs)).toEqual([['notes/a.md', 'a2', 'a1'], ['b.md', 'b1'], [null, 'alone'], ['notes/a.md', 'other']]);
  });

  it('shows all of a document’s few, and of its many the newest two with the rest folded; what is about no document is alone', () => {
    const a = { path: 'a.md' };
    const [three] = grouped([1, 2, 3].map((i) => event(`k${i}`, i, { about: a })));
    expect(folded(three!).rest).toEqual([]);
    const [five] = grouped([1, 2, 3, 4, 5].map((i) => event(`k${i}`, i, { about: a })));
    const f = folded(five!);
    expect(f.shown.map((n) => n.key)).toEqual(['k5', 'k4']);
    expect(f.rest.map((n) => n.key)).toEqual(['k3', 'k2', 'k1']);
    expect(folded(grouped([event('alone', 1)])[0]!).rest).toEqual([]);
  });

  it('says a document’s many in one line, each thing done once with everyone who did it; few, or one without the words, not', () => {
    const did = (key: string, at: number, who: string, said = '{who} commented') => event(key, at, { about: { path: 'a.md' }, together: { who, said } });
    const many = [did('a', 9, 'Mateo'), did('b', 8, 'Ana'), did('c', 7, 'Mateo'), did('d', 6, 'Ana', '{who} replied to you')];
    expect(togetherOf(many)).toBe('Mateo and Ana commented · Ana replied to you');
    expect(togetherOf(many.slice(0, 3))).toBeNull();
    expect(togetherOf([...many, event('e', 5)])).toBeNull();
    expect(togetherOf(['Mateo', 'Ana', 'Ben', 'Cy'].map((w, i) => did(w, i, w)))).toBe('Mateo, Ana, and 2 others commented');
  });

  it('names a document by its file, and says a time today and a day before', () => {
    expect(nameOf('notes/Field notes.md')).toBe('Field notes');
    expect(nameOf('.hidden')).toBe('.hidden');
    expect(whenOf(NOW - 60_000, NOW)).toMatch(/\d/);
    expect(whenOf(NOW - 3 * DAY, NOW)).not.toBe(whenOf(NOW - 60_000, NOW));
  });
});
