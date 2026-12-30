// The device's list of notifications (1113 §1–§3): raised and withdrawn by key, events kept across restarts for thirty
// days, conditions true while their source says so, passing ones told and not kept.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CONDITIONS_MOST, EVENTS_KEPT_MS, EVENTS_MOST, NotificationList, type ListChange } from '../src/notificationList.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function list(o: { file?: string | null; at?: number } = {}) {
  const clock = { now: o.at ?? 1_000_000 };
  const logs: string[] = [];
  const changes: ListChange[] = [];
  const l = new NotificationList({ file: o.file ?? null, now: () => clock.now, log: (m) => void logs.push(m) });
  l.onChange((c) => void changes.push(c));
  return { l, clock, logs, changes };
}

const fileIn = () => {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-notifications-'));
  dirs.push(dir);
  return join(dir, 'notifications.json');
};

describe('the device’s list of notifications (1113)', () => {
  it('keeps one raised under its source’s key in its workspace, and tells who listens', () => {
    const { l, changes } = list();
    const n = l.raise('comments', 'w1', { key: 'c_81f2', kind: 'comments', title: 'Ana replied to your comment', about: { path: 'ch2.md' }, by: 'ana' });
    expect(n).toEqual({ key: 'comments:w1:c_81f2', source: 'comments', kind: 'comments', nature: 'event', importance: 'normal', about: { workspace: 'w1', path: 'ch2.md' }, by: 'ana', title: 'Ana replied to your comment', at: 1_000_000 });
    expect(l.current()).toEqual([n]);
    expect(changes).toEqual([{ kind: 'raised', notification: n, fresh: true }]);
  });

  it('puts one raised again in the earlier one’s place, and says nothing where it is the same', () => {
    const { l, clock, changes } = list();
    l.raise('core', 'w1', { key: 'sync', kind: 'sync', nature: 'condition', title: 'Field notes is not syncing' });
    clock.now += 5000;
    // The same again: nothing changes, and it is true since it first was.
    l.raise('core', 'w1', { key: 'sync', kind: 'sync', nature: 'condition', title: 'Field notes is not syncing' });
    expect(changes).toHaveLength(1);
    // Other words: in its place, not fresh, still since it first was.
    const again = l.raise('core', 'w1', { key: 'sync', kind: 'sync', nature: 'condition', title: 'Field notes is not syncing', body: 'No device reached' });
    expect(again?.at).toBe(1_000_000);
    expect(changes.at(-1)).toEqual({ kind: 'raised', notification: again, fresh: false });
    expect(l.current()).toEqual([again]);
    // An event raised again under its key is said anew.
    l.raise('comments', 'w1', { key: 'doc/a.md', kind: 'comments', title: 'Ana commented' });
    clock.now += 5000;
    expect(l.raise('comments', 'w1', { key: 'doc/a.md', kind: 'comments', title: '2 new comments' })?.at).toBe(1_010_000);
    // The same key in another workspace is another.
    l.raise('comments', 'w2', { key: 'doc/a.md', kind: 'comments', title: 'Ben commented' });
    expect(l.current().filter((n) => n.nature === 'event').map((n) => n.key)).toEqual(['comments:w1:doc/a.md', 'comments:w2:doc/a.md']);
  });

  it('takes one away by its key, each source’s its own', () => {
    const { l, changes } = list();
    const n = l.raise('core', null, { key: 'update', kind: 'update', nature: 'condition', title: 'Kuraa 0.40 is ready' });
    expect(l.withdraw('comments', null, 'update')).toBe(false);
    expect(l.withdraw('core', 'w1', 'update')).toBe(false);
    expect(l.withdraw('core', null, 'update')).toBe(true);
    expect(l.withdraw('core', null, 'update')).toBe(false);
    expect(l.current()).toEqual([]);
    expect(changes.at(-1)).toEqual({ kind: 'withdrawn', notification: n });
  });

  it('takes away all of a source, of a workspace, of a nature, and never all there is', () => {
    const { l } = list();
    l.raise('sites', 'w1', { key: 'a', kind: 'sites', title: 'Published' });
    l.raise('sites', 'w2', { key: 'b', kind: 'sites', title: 'Published' });
    l.raise('sites', 'w2', { key: 'c', kind: 'sites', nature: 'condition', title: 'Not published' });
    l.raise('comments', 'w2', { key: 'd', kind: 'comments', title: 'Ana commented' });
    l.raise('sites', null, { key: 'e', kind: 'sites', nature: 'condition', title: 'Signed out' });
    expect(l.withdrawAll({ source: 'sites', workspace: 'w2', nature: 'condition' })).toBe(1);
    expect(l.withdrawAll({ source: 'sites', workspace: 'w2' })).toBe(1);
    expect(l.current().map((n) => n.key)).toEqual(['sites::e', 'comments:w2:d', 'sites:w1:a']);
    // Of no workspace; a workspace's, whoever raised them; a source's.
    expect(l.withdrawAll({ source: 'sites', workspace: null })).toBe(1);
    expect(l.withdrawAll({ workspace: 'w2' })).toBe(1);
    expect(l.withdrawAll({ source: 'sites' })).toBe(1);
    l.raise('sites', 'w1', { key: 'a', kind: 'sites', title: 'Published' });
    expect(l.withdrawAll({})).toBe(0);
    expect(l.withdrawAll({ nature: 'event' })).toBe(0);
    expect(l.current()).toHaveLength(1);
  });

  it('lists conditions first, the most urgent and then the longest true, then events from the newest', () => {
    const { l, clock } = list();
    l.raise('comments', 'w1', { key: 'old', kind: 'comments', title: 'Older' });
    l.raise('core', null, { key: 'update', kind: 'update', nature: 'condition', title: 'Update ready' });
    clock.now += 10;
    l.raise('comments', 'w1', { key: 'new', kind: 'comments', title: 'Newer' });
    l.raise('core', 'w1', { key: 'notkept', kind: 'sync', nature: 'condition', importance: 'urgent', title: '3 changes not kept' });
    l.raise('core', 'w1', { key: 'sync', kind: 'sync', nature: 'condition', title: 'Not syncing' });
    expect(l.current().map((n) => n.key)).toEqual(['core:w1:notkept', 'core::update', 'core:w1:sync', 'comments:w1:new', 'comments:w1:old']);
  });

  it('tells a passing one and keeps none of it', () => {
    const { l, changes } = list();
    const n = l.raise('files', 'w1', { key: 'moved', kind: 'files', importance: 'passing', title: 'Moved 3 files' });
    expect(n?.importance).toBe('passing');
    expect(changes).toEqual([{ kind: 'raised', notification: n, fresh: true }]);
    expect(l.current()).toEqual([]);
  });

  it('lists none raised for other people alone, and none that is no notification', () => {
    const { l, logs } = list();
    expect(l.raise('comments', 'w1', { key: 'a', kind: 'comments', title: 'For Ana', for: ['ana'] }, { me: 'me' })).toBeNull();
    expect(l.raise('comments', 'w1', { key: 'b', kind: 'comments', title: 'For us', for: ['ana', 'me'] }, { me: 'me' })?.for).toEqual(['ana', 'me']);
    expect(l.raise('comments', 'w1', { key: 'no key!', kind: 'comments', title: 'x' })).toBeNull();
    expect(l.raise('comments', 'w1', { key: 'c', kind: 'comments', title: '  ' })).toBeNull();
    expect(logs).toEqual(['comments raised what is no notification (a key, a kind and a title)', 'comments raised what is no notification (a key, a kind and a title)']);
    expect(l.current().map((n) => n.key)).toEqual(['comments:w1:b']);
    // Whose the list is not known: one for named people is not listed.
    expect(list().l.raise('comments', 'w1', { key: 'a', kind: 'comments', title: 'For Ana', for: ['ana'] })).toBeNull();
  });

  it('keeps events for thirty days and the newest at most, conditions no more than a source may have', () => {
    const { l, clock, logs } = list();
    l.raise('comments', 'w1', { key: 'first', kind: 'comments', title: 'First' });
    clock.now += EVENTS_KEPT_MS + 1;
    expect(l.current()).toEqual([]);
    for (let i = 0; i <= EVENTS_MOST; i++) {
      clock.now += 1;
      l.raise('comments', 'w1', { key: `e${i}`, kind: 'comments', title: `Event ${i}` });
    }
    const kept = l.current();
    expect(kept).toHaveLength(EVENTS_MOST);
    expect(kept.at(-1)?.key).toBe('comments:w1:e1');
    for (let i = 0; i < CONDITIONS_MOST; i++) l.raise('sites', 'w1', { key: `c${i}`, kind: 'sites', nature: 'condition', title: `Condition ${i}` });
    expect(l.raise('sites', 'w1', { key: 'one-more', kind: 'sites', nature: 'condition', title: 'One more' })).toBeNull();
    expect(logs.at(-1)).toBe(`sites has ${CONDITIONS_MOST} conditions raised: one more is not kept (one-more)`);
    // In the place of one it has, still.
    expect(l.raise('sites', 'w1', { key: 'c0', kind: 'sites', nature: 'condition', title: 'Other words' })?.title).toBe('Other words');
  });

  it('keeps its events across a restart, and no condition: its source raises that again', async () => {
    const file = fileIn();
    const before = list({ file });
    await before.l.load();
    // No file yet is nothing kept, not a failure to read.
    expect(before.logs).toEqual([]);
    const e = before.l.raise('comments', 'w1', { key: 'c1', kind: 'comments', title: 'Ana replied' });
    before.l.raise('core', 'w1', { key: 'sync', kind: 'sync', nature: 'condition', title: 'Not syncing' });
    before.l.raise('files', 'w1', { key: 'moved', kind: 'files', importance: 'passing', title: 'Moved' });
    await before.l.flush();
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ format: 1, events: [e] });
    const after = list({ file, at: 1_000_000 + 1000 });
    await after.l.load();
    expect(after.l.current()).toEqual([e]);
    expect(after.changes).toEqual([]);
    // Withdrawn, it is gone from the file too; one too old is not read back.
    after.l.withdraw('comments', 'w1', 'c1');
    await after.l.flush();
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ format: 1, events: [] });
    writeFileSync(file, JSON.stringify({ format: 1, events: [e] }));
    const later = list({ file, at: 1_000_000 + EVENTS_KEPT_MS + 1 });
    await later.l.load();
    expect(later.l.current()).toEqual([]);
  });

  it('begins again where what was kept is not as written, saying so', async () => {
    const file = fileIn();
    writeFileSync(file, '{ not json');
    const { l, logs } = list({ file });
    await l.load();
    expect(l.current()).toEqual([]);
    expect(logs[0]).toMatch(/^the notifications kept were not as written, and are begun again: /);
    l.raise('comments', 'w1', { key: 'c1', kind: 'comments', title: 'Ana replied' });
    await l.flush();
    expect((JSON.parse(readFileSync(file, 'utf8')) as { events: unknown[] }).events).toHaveLength(1);
  });

  it('logs what a listener throws, and tells the others', () => {
    const { l, logs, changes } = list();
    const stop = l.onChange(() => {
      throw new Error('no');
    });
    l.raise('comments', 'w1', { key: 'c1', kind: 'comments', title: 'Ana replied' });
    expect(logs).toEqual(['a listener to the notifications threw: no']);
    expect(changes).toHaveLength(1);
    stop();
    l.raise('comments', 'w1', { key: 'c2', kind: 'comments', title: 'Ana replied' });
    expect(logs).toHaveLength(1);
  });
});
