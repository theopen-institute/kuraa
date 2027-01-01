// A notification as a component gives it (1113 §2): read by the contract, its words cut to their length.
import { describe, expect, it } from 'vitest';
import { NOTIFICATION_ACTIONS_MOST, notificationGivenOf, notificationKey } from '../src/notifications.js';

describe('a notification as given (1113 §2)', () => {
  it('is a key, a kind and a title, with the rest only where it is what the contract says', () => {
    expect(notificationGivenOf({ key: 'c_81f2', kind: 'comments', title: 'Ana replied to your comment', at: 5000.7 })).toEqual({ key: 'c_81f2', kind: 'comments', title: 'Ana replied to your comment', at: 5000 });
    expect(
      notificationGivenOf({
        key: 'doc/a.md',
        kind: 'acme.cloud.synced',
        nature: 'condition',
        importance: 'urgent',
        for: ['ana', 'ana', 3, ''],
        about: { path: 'a.md', anchor: { comment: 'c1', at: [3, 9] }, workspace: 'not theirs to say' },
        by: 'ben',
        title: 'Synced',
        body: 'All of it',
        actions: [{ id: 'open', label: 'Open' }, { id: 'no label' }, 'x'],
        extra: true,
      }),
    ).toEqual({
      key: 'doc/a.md',
      kind: 'acme.cloud.synced',
      nature: 'condition',
      importance: 'urgent',
      for: ['ana'],
      about: { path: 'a.md', anchor: { comment: 'c1', at: [3, 9] } },
      by: 'ben',
      title: 'Synced',
      body: 'All of it',
      actions: [{ id: 'open', label: 'Open' }],
    });
  });

  it('keeps how it is said together with others only where it says who and has a place for them', () => {
    const given = (together: unknown) => notificationGivenOf({ key: 'k', kind: 'comments', title: 'x', at: 1, together })?.together;
    expect(given({ who: 'Ana', said: '{who} commented', more: 1 })).toEqual({ who: 'Ana', said: '{who} commented' });
    expect(given({ who: 'Ana', said: 'commented' })).toBeUndefined();
    expect(given({ said: '{who} commented' })).toBeUndefined();
  });

  it('is none without a key of its own, a kind’s id or a title', () => {
    expect(notificationGivenOf(null)).toBeNull();
    expect(notificationGivenOf({ kind: 'comments', title: 'x' })).toBeNull();
    expect(notificationGivenOf({ key: 'has space', kind: 'comments', title: 'x' })).toBeNull();
    expect(notificationGivenOf({ key: 'k'.repeat(201), kind: 'comments', title: 'x' })).toBeNull();
    expect(notificationGivenOf({ key: 'k', kind: 'Comments', title: 'x' })).toBeNull();
    expect(notificationGivenOf({ key: 'k', kind: 'comments', title: '   ' })).toBeNull();
  });

  it('is none where an event that is kept does not say when it happened; a condition and a passing one need not', () => {
    expect(notificationGivenOf({ key: 'k', kind: 'comments', title: 'x' })).toBeNull();
    expect(notificationGivenOf({ key: 'k', kind: 'comments', title: 'x', at: 'yesterday' })).toBeNull();
    expect(notificationGivenOf({ key: 'k', kind: 'comments', title: 'x', at: -5 })).toBeNull();
    expect(notificationGivenOf({ key: 'k', kind: 'comments', title: 'x', nature: 'condition' })).toEqual({ key: 'k', kind: 'comments', title: 'x', nature: 'condition' });
    expect(notificationGivenOf({ key: 'k', kind: 'comments', title: 'x', nature: 'condition', at: 7 })).toEqual({ key: 'k', kind: 'comments', title: 'x', nature: 'condition', at: 7 });
    expect(notificationGivenOf({ key: 'k', kind: 'comments', title: 'x', importance: 'passing' })).toEqual({ key: 'k', kind: 'comments', title: 'x', importance: 'passing' });
  });

  it('is none with a nature or an importance the contract has not: one misspelt is no event by default', () => {
    expect(notificationGivenOf({ key: 'k', kind: 'comments', title: 'x', at: 1, nature: 'Condition' })).toBeNull();
    expect(notificationGivenOf({ key: 'k', kind: 'comments', title: 'x', at: 1, importance: 'loud' })).toBeNull();
  });

  it('cuts its words to their length, and leaves out an anchor too long', () => {
    const n = notificationGivenOf({ key: 'k', kind: 'comments', at: 1, title: 't'.repeat(300), body: 'b'.repeat(2000), about: { path: 'a.md', anchor: 'x'.repeat(3000) }, actions: Array.from({ length: 9 }, (_, i) => ({ id: `a${i}`, label: 'Do' })) });
    expect(n?.title).toHaveLength(200);
    expect(n?.body).toHaveLength(1000);
    expect(n?.about).toEqual({ path: 'a.md' });
    expect(n?.actions).toHaveLength(NOTIFICATION_ACTIONS_MOST);
  });

  it('has its key in the list from its source and its workspace', () => {
    expect(notificationKey('comments', 'field-notes', 'c_81f2')).toBe('comments:field-notes:c_81f2');
    expect(notificationKey('core', null, 'update')).toBe('core::update');
  });
});
