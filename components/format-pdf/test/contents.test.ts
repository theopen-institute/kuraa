// A PDF's own bookmarks as the list its Contents shows (0357, 1112).
import { describe, expect, it } from 'vitest';
import { contentsLines, MAX_LINES, type Bookmark } from '../src/view/contents.js';

const mark = (title: string, dest: Bookmark['dest'], items: Bookmark[] = []): Bookmark => ({ title, dest, items });

describe('a PDF’s contents (1112)', () => {
  it('are its bookmarks, depth first, each with how deep it is', () => {
    expect(contentsLines([mark('One', 'a', [mark(' Under\n one ', [1, 'Fit'])]), mark('Two', 'b')])).toEqual([
      { label: 'One', dest: 'a', depth: 0 },
      { label: 'Under one', dest: [1, 'Fit'], depth: 1 },
      { label: 'Two', dest: 'b', depth: 0 },
    ]);
  });

  it('leave out those with no words, or that go nowhere in it, not what is under them; none for a PDF without', () => {
    expect(contentsLines([mark('Elsewhere', null, [mark('Here', 'x')]), mark('  ', 'y')])).toEqual([{ label: 'Here', dest: 'x', depth: 1 }]);
    expect(contentsLines(null)).toEqual([]);
    expect(contentsLines(Array.from({ length: MAX_LINES + 5 }, (_, i) => mark(`${i}`, 'x')))).toHaveLength(MAX_LINES);
  });
});
