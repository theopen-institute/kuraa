// A notice's kind (1113 §4): the core's, or one the saying feature's manifest declares, by an id of its own.
import { describe, expect, it } from 'vitest';
import { CORE_NOTICE_KINDS, coreNoticeKind, noticeKindOf, noticeKindOn, noticeOf } from '../src/notices.js';

describe('a notice’s kind (1113 §4)', () => {
  it('is a feature’s where it is its id, or that, a dot and words of its own; never one of the core’s', () => {
    expect(noticeKindOf('comments', 'comments')).toBe(true);
    expect(noticeKindOf('acme.cloud', 'acme.cloud.synced')).toBe(true);
    expect(noticeKindOf('acme.cloud', 'acme.cloudy')).toBe(false);
    expect(noticeKindOf('acme.cloud', 'acme')).toBe(false);
    expect(noticeKindOf('acme.cloud', 'acme.cloud.Synced')).toBe(false);
    expect(noticeKindOf('acme.cloud', `acme.cloud.${'x'.repeat(80)}`)).toBe(false);
    for (const k of CORE_NOTICE_KINDS) {
      expect(coreNoticeKind(k.id)).toBe(true);
      expect(noticeKindOf(k.id, k.id)).toBe(false);
    }
    expect(coreNoticeKind('comments')).toBe(false);
  });

  it('is on unless turned off; one declared off, only once turned on', () => {
    expect(noticeKindOn({}, 'comments')).toBe(true);
    expect(noticeKindOn({ comments: false }, 'comments')).toBe(false);
    expect(noticeKindOn(null, 'acme.cloud.synced', { off: true })).toBe(false);
    expect(noticeKindOn({ 'acme.cloud.synced': true }, 'acme.cloud.synced', { off: true })).toBe(true);
    expect(noticeKindOn({ 'acme.cloud.synced': 'yes' }, 'acme.cloud.synced', {})).toBe(true);
  });

  it('is read of a notice given by its id, whoever’s it is', () => {
    expect(noticeOf({ kind: 'acme.cloud.synced', title: 'Synced', extra: 1 })).toEqual({ kind: 'acme.cloud.synced', title: 'Synced' });
    expect(noticeOf({ kind: 'Made Up', title: 'x' })).toBeNull();
    expect(noticeOf({ kind: 3, title: 'x' })).toBeNull();
    expect(noticeOf({ kind: 'done', title: '  ' })).toBeNull();
  });
});
