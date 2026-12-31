// The device's list of notifications (1113 §1–§3): raised and withdrawn by key, events kept across restarts for thirty
// days, conditions true while their source says so, passing ones told and not kept; and what its person has made of
// each (seen, dismissed), kept with them and taken in from their other devices.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CONDITIONS_MOST, EVENTS_KEPT_MS, EVENTS_MOST, NotificationList, type ListChange } from '../src/notificationList.js';

const dirs: string[] = [];
const made: NotificationList[] = [];
afterEach(async () => {
  // What each still writes, written, before its folder goes.
  await Promise.all(made.splice(0).map((l) => l.flush()));
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function list(o: { file?: string | null; at?: number } = {}) {
  const clock = { now: o.at ?? 1_000_000 };
  const logs: string[] = [];
  const changes: ListChange[] = [];
  const l = new NotificationList({ file: o.file ?? null, now: () => clock.now, log: (m) => void logs.push(m) });
  // An event says when it happened: where a test gives no time, now, as the test's clock has it.
  const raise = l.raise.bind(l);
  l.raise = (source, workspace, given, more) => {
    const g = given as { nature?: string; importance?: string; at?: number } | null;
    return raise(source, workspace, g && typeof g === 'object' && g.nature === undefined && g.importance !== 'passing' && g.at === undefined ? { ...g, at: clock.now } : given, more);
  };
  l.onChange((c) => void changes.push(c));
  made.push(l);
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
    expect(n).toEqual({ key: 'comments:w1:c_81f2', id: 'c_81f2', source: 'comments', kind: 'comments', nature: 'event', importance: 'normal', about: { workspace: 'w1', path: 'ch2.md' }, by: 'ana', title: 'Ana replied to your comment', at: 1_000_000 });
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
    const none = 'comments raised what is no notification (a key, a kind, a title, and for an event when it happened)';
    expect(logs).toEqual([none, none]);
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
    // Its events; and since when a condition is true, for when its part says it again.
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ format: 1, events: [e], read: {}, since: { 'core:w1:sync': 1_000_000 } });
    const after = list({ file, at: 1_000_000 + 1000 });
    await after.l.load();
    expect(after.l.current()).toEqual([e]);
    expect(after.changes).toEqual([]);
    // Withdrawn, it is gone from the file too; one too old is not read back.
    after.l.withdraw('comments', 'w1', 'c1');
    await after.l.flush();
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ format: 1, events: [], read: {}, since: { 'core:w1:sync': 1_000_000 } });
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

  it('gives an event as new until it is seen, across a restart', async () => {
    const file = fileIn();
    const { l, changes } = list({ file });
    l.raise('comments', 'w1', { key: 'c1', kind: 'comments', title: 'Ana replied' });
    l.raise('comments', 'w1', { key: 'c2', kind: 'comments', title: 'Ben replied' });
    l.raise('core', null, { key: 'update', kind: 'update', nature: 'condition', title: 'Update ready' });
    expect(l.listed().map((n) => [n.key, n.unseen ?? false])).toEqual([['core::update', false], ['comments:w1:c1', true], ['comments:w1:c2', true]]);
    // The list opened: what it showed is seen, once; a condition is not news, and a key it has not is nothing.
    expect(l.seen(['comments:w1:c1', 'core::update', 'comments:w1:none'])).toEqual(['comments:w1:c1']);
    expect(l.seen(['comments:w1:c1'])).toEqual([]);
    expect(changes.at(-1)).toEqual({ kind: 'read', keys: ['comments:w1:c1'], by: 'seen' });
    expect(l.listed().filter((n) => n.unseen).map((n) => n.key)).toEqual(['comments:w1:c2']);
    await l.flush();
    const after = list({ file });
    await after.l.load();
    expect(after.l.listed().filter((n) => n.unseen).map((n) => n.key)).toEqual(['comments:w1:c2']);
    // Raised again with other words, under the key and the time of the same fact: seen still.
    after.l.raise('comments', 'w1', { key: 'c1', kind: 'comments', title: 'Ana replied to you' });
    expect(after.l.listed().find((n) => n.key === 'comments:w1:c1')?.unseen).toBeUndefined();
    // A later fact under its key (more comments on the document): news again, and said so.
    after.clock.now += 5000;
    after.l.raise('comments', 'w1', { key: 'c1', kind: 'comments', title: 'Ana replied twice', at: after.clock.now });
    expect(after.l.listed().find((n) => n.key === 'comments:w1:c1')?.unseen).toBe(true);
    expect(after.changes.at(-1)).toMatchObject({ kind: 'raised', fresh: true });
  });

  it('lets go of an event dismissed, and does not take it again; across a restart too', async () => {
    const file = fileIn();
    const { l, changes } = list({ file });
    const n = l.raise('comments', 'w1', { key: 'c1', kind: 'comments', title: 'Ana replied' });
    expect(l.dismiss('comments:w1:c1')).toBe(true);
    expect(l.dismiss('comments:w1:c1')).toBe(false);
    expect(changes.slice(-2)).toEqual([{ kind: 'withdrawn', notification: n }, { kind: 'read', keys: ['comments:w1:c1'], by: 'dismissed' }]);
    expect(l.current()).toEqual([]);
    // Worked out again from the same fact: not said again.
    expect(l.raise('comments', 'w1', { key: 'c1', kind: 'comments', title: 'Ana replied' })).toBeNull();
    await l.flush();
    const after = list({ file });
    await after.l.load();
    expect(after.l.raise('comments', 'w1', { key: 'c1', kind: 'comments', title: 'Ana replied' })).toBeNull();
    expect(after.l.current()).toEqual([]);
    // Worked out again much later, its time the fact's still (as the data says it): not said again; nor is one thirty
    // days old, though what was made of it is long forgotten.
    after.clock.now += 60_000;
    expect(after.l.raise('comments', 'w1', { key: 'c1', kind: 'comments', title: 'Ana replied', at: 1_000_000 })).toBeNull();
    after.clock.now += EVENTS_KEPT_MS + 1;
    expect(after.l.readState()).toEqual({});
    expect(after.l.raise('comments', 'w1', { key: 'c1', kind: 'comments', title: 'Ana replied', at: 1_000_000 })).toBeNull();
    // A time a little to come (its maker's clock ahead of this one) is kept as given: the same on every device of
    // the person's, so that one dismissed here is dismissed there, where it is worked out a moment later. Dismissed,
    // it is so from its own time on. One far to come is taken as now.
    const ahead = after.clock.now + 99_000;
    expect(after.l.raise('comments', 'w1', { key: 'c9', kind: 'comments', title: 'From a clock ahead', at: ahead })?.at).toBe(ahead);
    after.l.dismiss('comments:w1:c9');
    expect(after.l.readState()['comments:w1:c9']).toEqual({ seen: ahead, dismissed: ahead });
    const other = list({ at: after.clock.now + 30_000 });
    other.l.takeRead(after.l.readState());
    expect(other.l.raise('comments', 'w1', { key: 'c9', kind: 'comments', title: 'From a clock ahead', at: ahead })).toBeNull();
    expect(after.l.raise('comments', 'w1', { key: 'c8', kind: 'comments', title: 'From a clock far ahead', at: after.clock.now + 3_600_000 })?.at).toBe(after.clock.now);
    // Another fact, a key of its own: said.
    expect(after.l.raise('comments', 'w1', { key: 'c2', kind: 'comments', title: 'Ana replied' })?.key).toBe('comments:w1:c2');
  });

  it('keeps a condition dismissed in the list while it is true, and says it anew when it is true again', () => {
    const { l, clock } = list();
    l.raise('core', 'w1', { key: 'sync', kind: 'sync', nature: 'condition', title: 'Not syncing' });
    clock.now += 1000;
    expect(l.dismiss('core:w1:sync')).toBe(true);
    expect(l.listed()).toMatchObject([{ key: 'core:w1:sync', dismissed: true }]);
    // Said again while still true: dismissed still.
    l.raise('core', 'w1', { key: 'sync', kind: 'sync', nature: 'condition', title: 'Not syncing', body: 'No device reached' });
    expect(l.listed()[0]?.dismissed).toBe(true);
    // Over, and true again later: anew.
    l.withdraw('core', 'w1', 'sync');
    clock.now += 1000;
    l.raise('core', 'w1', { key: 'sync', kind: 'sync', nature: 'condition', title: 'Not syncing' });
    expect(l.listed()[0]?.dismissed).toBeUndefined();
  });

  it('keeps a condition dismissed across its part closing and a restart: it is the one that was true', async () => {
    const file = fileIn();
    const { l, clock } = list({ file });
    const fresh: boolean[] = [];
    l.onChange((c) => void (c.kind === 'raised' && fresh.push(c.fresh)));
    l.raise('sites', 'w1', { key: 'unpublished', kind: 'sites', nature: 'condition', title: '2 pages not published' });
    clock.now += 1000;
    l.dismiss('sites:w1:unpublished');
    // Its part closed (the component turned off, the workspace closed): no longer known, not over.
    clock.now += 1000;
    expect(l.withdrawAll({ source: 'sites', workspace: 'w1', nature: 'condition', unknown: true })).toBe(1);
    expect(l.current()).toEqual([]);
    clock.now += 1000;
    expect(l.raise('sites', 'w1', { key: 'unpublished', kind: 'sites', nature: 'condition', title: '2 pages not published' })?.at).toBe(1_000_000);
    expect(l.listed()[0]?.dismissed).toBe(true);
    // News as it became true, not as its part says it again.
    expect(fresh).toEqual([true, false]);
    // The hub restarted: its part says it again, and it is dismissed still.
    await l.flush();
    const after = list({ file, at: clock.now + 60_000 });
    await after.l.load();
    expect(after.l.current()).toEqual([]);
    const freshAfter: boolean[] = [];
    after.l.onChange((c) => void (c.kind === 'raised' && freshAfter.push(c.fresh)));
    after.l.raise('sites', 'w1', { key: 'unpublished', kind: 'sites', nature: 'condition', title: '2 pages not published' });
    expect(after.l.listed()).toMatchObject([{ key: 'sites:w1:unpublished', at: 1_000_000, dismissed: true }]);
    expect(freshAfter).toEqual([false]);
    // Withdrawn by its source, its fact over; true again later, another: said anew, across a restart too.
    after.l.withdraw('sites', 'w1', 'unpublished');
    after.clock.now += 1000;
    after.l.raise('sites', 'w1', { key: 'unpublished', kind: 'sites', nature: 'condition', title: '1 page not published' });
    expect(after.l.listed()[0]?.dismissed).toBeUndefined();
    expect(freshAfter).toEqual([false, true]);
    // Where its source says since when (as the data has it), that; dismissed on another device after it, dismissed here.
    after.l.raise('sites', 'w1', { key: 'held', kind: 'sites', nature: 'condition', title: 'Held', at: 500_000 });
    after.l.takeRead({ 'sites:w1:held': { dismissed: 600_000 } });
    expect(after.l.listed().find((n) => n.key === 'sites:w1:held')).toMatchObject({ at: 500_000, dismissed: true });
    // The workspace taken off the device: nothing of it remembered.
    after.l.forgetWorkspace('w1');
    await after.l.flush();
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ format: 1, events: [], read: {}, since: {} });
  });

  it('takes in what the person’s other devices made of the same keys, the later of each', () => {
    const { l, clock, changes } = list();
    // Facts of a while ago, which the other device met before this one.
    const n = l.raise('comments', 'w1', { key: 'c1', kind: 'comments', title: 'Ana replied', at: 800_000 });
    l.raise('comments', 'w1', { key: 'c2', kind: 'comments', title: 'Ben replied', at: 800_000 });
    l.seen(['comments:w1:c2']);
    const mine = l.readState();
    expect(mine).toEqual({ 'comments:w1:c2': { seen: 1_000_000 } });
    // Dismissed there: gone here; seen there: no longer new here; one not yet worked out here remembered for when it is.
    expect(l.takeRead({ 'comments:w1:c1': { seen: 999_000, dismissed: 999_500 }, 'comments:w1:c2': { seen: 900_000 }, 'comments:w1:c3': { dismissed: 999_900 }, 'comments:w1:bad': 'x', 'comments:w1:nothing': {} })).toEqual(['comments:w1:c1', 'comments:w1:c3']);
    expect(changes.slice(-2)).toEqual([{ kind: 'withdrawn', notification: n }, { kind: 'read', keys: ['comments:w1:c1', 'comments:w1:c3'], by: 'taken' }]);
    expect(l.listed().map((x) => [x.key, x.unseen ?? false])).toEqual([['comments:w1:c2', false]]);
    expect(l.raise('comments', 'w1', { key: 'c3', kind: 'comments', title: 'Cy replied', at: 800_000 })).toBeNull();
    // What another device says it made of something at a time to come (its clock ahead) is taken as made now: a
    // condition true later is not dismissed before it is.
    l.takeRead({ 'core:w1:sync': { dismissed: clock.now + 3_600_000 } });
    expect(l.readState()['core:w1:sync']).toEqual({ dismissed: clock.now });
    clock.now += 1000;
    l.raise('core', 'w1', { key: 'sync', kind: 'sync', nature: 'condition', title: 'Not syncing' });
    expect(l.listed().find((x) => x.key === 'core:w1:sync')?.dismissed).toBeUndefined();
    l.withdraw('core', 'w1', 'sync');
    // The same again changes nothing; what is not entries is nothing.
    expect(l.takeRead({ 'comments:w1:c1': { seen: 999_000, dismissed: 999_500 } })).toEqual([]);
    expect(l.takeRead(null)).toEqual([]);
    expect(l.takeRead(['x'])).toEqual([]);
    // Thirty days on, what was made of them is let go of, as they are; and what comes that old is not taken.
    clock.now += EVENTS_KEPT_MS + 1;
    expect(l.readState()).toEqual({});
    expect(l.takeRead({ 'comments:w1:c9': { dismissed: 1_000_000 } })).toEqual([]);
  });

  it('forgets a workspace taken off the device: what was raised in it, and what was made of it', () => {
    const { l } = list();
    l.raise('comments', 'w1', { key: 'c1', kind: 'comments', title: 'Ana replied' });
    l.raise('comments', 'w1', { key: 'c2', kind: 'comments', title: 'Ana replied' });
    l.raise('comments', 'w11', { key: 'c1', kind: 'comments', title: 'Ben replied' });
    l.raise('core', null, { key: 'w1', kind: 'update', title: 'Of no workspace' });
    l.dismiss('comments:w1:c1');
    l.seen(['comments:w1:c2', 'comments:w11:c1', 'core::w1']);
    l.forgetWorkspace('w1');
    expect(l.current().map((n) => n.key).sort()).toEqual(['comments:w11:c1', 'core::w1']);
    expect(Object.keys(l.readState()).sort()).toEqual(['comments:w11:c1', 'core::w1']);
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
