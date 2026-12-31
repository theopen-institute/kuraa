// The device's notifications as the page reads them (1114): what waits, what is urgent, what is new; and while you
// are looking (§4), what is seen without a word and what is said in the window.
import { describe, expect, it } from 'vitest';
import type { NotificationListed } from '@kuraa-writer/feature-kit';
import { lookedAt, waitingOf } from '../src/notificationList.js';

const event = (key: string, more: Partial<NotificationListed> = {}): NotificationListed => ({ key, id: key, source: 'comments', kind: 'comments', nature: 'event', importance: 'normal', title: key, at: 1000, unseen: true, ...more });
const condition = (key: string, more: Partial<NotificationListed> = {}): NotificationListed => ({ key, id: key, source: 'sites', kind: 'sites', nature: 'condition', importance: 'normal', title: key, at: 1000, ...more });
const keys = (list: readonly NotificationListed[]) => list.map((n) => n.key);

describe('the device’s notifications, as the page reads them (1114)', () => {
  it('tells what waits from what is urgent and what is new', () => {
    const { urgent, waits, news } = waitingOf([condition('held', { importance: 'urgent' }), condition('quiet', { dismissed: true }), condition('unpublished'), event('new'), event('seen', { unseen: undefined })]);
    expect([keys(urgent), keys(waits), keys(news)]).toEqual([['held'], ['unpublished'], ['new']]);
  });

  it('says nothing of the first answer; then, in front, what is new since, but what is about the document open, which is seen', () => {
    const open = { workspace: 'w1', path: 'a.md' };
    const here = event('here', { about: open });
    const other = event('other', { about: { workspace: 'w1', path: 'b.md' } });
    const elsewhere = event('elsewhere', { about: { workspace: 'w2', path: 'a.md' } });
    // The first answer: new before the window opened, so the mark's; what is about the open document is seen all the same.
    const first = lookedAt([here, other], { had: null, inFront: true, ...open });
    expect([first.seen, keys(first.say), [...first.had]]).toEqual([['here'], [], ['here', 'other']]);
    // Since: one of another document, one of the same path in another workspace, one with no document; said. A condition, never.
    const next = lookedAt([condition('c'), other, elsewhere, event('plain'), event('old', { unseen: undefined })], { had: first.had, inFront: true, ...open });
    expect([next.seen, keys(next.say)]).toEqual([[], ['elsewhere', 'plain']]);
    // Not in front: nothing seen, nothing said here (the system says it); and not said later for having been missed.
    const away = lookedAt([here, event('late')], { had: next.had, inFront: false, ...open });
    expect([away.seen, keys(away.say)]).toEqual([[], []]);
    const back = lookedAt([here, event('late')], { had: away.had, inFront: true, ...open });
    expect([back.seen, keys(back.say)]).toEqual([['here'], []]);
    // No document open: nothing is looked at.
    expect(lookedAt([event('nowhere', { about: { workspace: 'w1' } })], { had: new Set(), inFront: true, workspace: 'w1', path: null }).seen).toEqual([]);
  });
});
