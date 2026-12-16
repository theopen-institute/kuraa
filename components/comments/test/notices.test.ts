// Comments told while Kuraa is not in front (0391): what is new, and what it says.
import { describe, expect, it } from 'vitest';
import { added, noticeFor } from '../src/notices.js';

describe("comments' notices (0391)", () => {
  it('finds what is new by id', () => {
    expect(added([{ id: 'a' }], [{ id: 'a' }, { id: 'b' }])).toEqual([{ id: 'b' }]);
    expect(added([], [])).toEqual([]);
  });

  it('says a reply to yours, a comment on yours, or how many, opening the document', () => {
    expect(noticeFor({ doc: 'Book/Chapter 1.md', replies: [{ by: 'Ana', text: ' Agreed. ' }], comments: [] })).toEqual({
      kind: 'comments',
      title: 'Ana replied to your comment on Chapter 1',
      body: 'Agreed.',
      path: 'Book/Chapter 1.md',
      tag: 'comments:Book/Chapter 1.md',
    });
    expect(noticeFor({ doc: 'a.md', replies: [], comments: [{ by: '', text: '' }] })).toEqual({ kind: 'comments', title: 'Someone commented on a', path: 'a.md', tag: 'comments:a.md' });
    expect(noticeFor({ doc: 'a.md', replies: [{ by: 'Ana', text: 'x' }], comments: [{ by: 'Bo', text: 'y' }] })?.title).toBe('2 new comments on a');
    expect(noticeFor({ doc: 'a.md', replies: [], comments: [] })).toBeNull();
  });
});
