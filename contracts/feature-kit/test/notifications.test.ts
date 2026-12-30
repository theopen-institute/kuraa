// A notification as a component gives it (1113 §2): read by the contract, its words cut to their length.
import { describe, expect, it } from 'vitest';
import { NOTIFICATION_ACTIONS_MOST, notificationGivenOf, notificationKey } from '../src/notifications.js';

describe('a notification as given (1113 §2)', () => {
  it('is a key, a kind and a title, with the rest only where it is what the contract says', () => {
    expect(notificationGivenOf({ key: 'c_81f2', kind: 'comments', title: 'Ana replied to your comment' })).toEqual({ key: 'c_81f2', kind: 'comments', title: 'Ana replied to your comment' });
    expect(
      notificationGivenOf({
        key: 'doc/a.md',
        kind: 'acme.cloud.synced',
        nature: 'condition',
        importance: 'urgent',
        for: ['ana', 'ana', 3, ''],
        about: { path: 'a.md', anchor: 'c1', workspace: 'not theirs to say' },
        by: 'ben',
        title: 'Synced',
        body: 'All of it',
        group: 'a.md',
        actions: [{ id: 'open', label: 'Open' }, { id: 'no label' }, 'x'],
        extra: true,
      }),
    ).toEqual({
      key: 'doc/a.md',
      kind: 'acme.cloud.synced',
      nature: 'condition',
      importance: 'urgent',
      for: ['ana'],
      about: { path: 'a.md', anchor: 'c1' },
      by: 'ben',
      title: 'Synced',
      body: 'All of it',
      group: 'a.md',
      actions: [{ id: 'open', label: 'Open' }],
    });
  });

  it('is none without a key of its own, a kind’s id or a title', () => {
    expect(notificationGivenOf(null)).toBeNull();
    expect(notificationGivenOf({ kind: 'comments', title: 'x' })).toBeNull();
    expect(notificationGivenOf({ key: 'has space', kind: 'comments', title: 'x' })).toBeNull();
    expect(notificationGivenOf({ key: 'k'.repeat(201), kind: 'comments', title: 'x' })).toBeNull();
    expect(notificationGivenOf({ key: 'k', kind: 'Comments', title: 'x' })).toBeNull();
    expect(notificationGivenOf({ key: 'k', kind: 'comments', title: '   ' })).toBeNull();
  });

  it('cuts its words to their length, and takes a nature or an importance it does not know as unsaid', () => {
    const n = notificationGivenOf({ key: 'k', kind: 'comments', title: 't'.repeat(300), body: 'b'.repeat(2000), nature: 'rumour', importance: 'loud', actions: Array.from({ length: 9 }, (_, i) => ({ id: `a${i}`, label: 'Do' })) });
    expect(n?.title).toHaveLength(200);
    expect(n?.body).toHaveLength(1000);
    expect(n).not.toHaveProperty('nature');
    expect(n).not.toHaveProperty('importance');
    expect(n?.actions).toHaveLength(NOTIFICATION_ACTIONS_MOST);
  });

  it('has its key in the list from its source and its workspace', () => {
    expect(notificationKey('comments', 'field-notes', 'c_81f2')).toBe('comments:field-notes:c_81f2');
    expect(notificationKey('core', null, 'update')).toBe('core::update');
  });
});
