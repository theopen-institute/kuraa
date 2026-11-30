// A notebook's typed text as Markdown (decision 0181, step 5): read literally, whatever it holds.
import { describe, expect, it } from 'vitest';
import { escaped } from '../src/notebook.js';

describe('a notebook’s typed text as Markdown (0181, step 5)', () => {
  it('escapes what Markdown would read as marks, and a line’s opening that would begin a block', () => {
    expect(escaped('a *starred* word_with [brackets] and `code`')).toBe('a \\*starred\\* word\\_with \\[brackets\\] and \\`code\\`');
    expect(escaped('# not a heading')).toBe('\\# not a heading');
    expect(escaped('- not a list')).toBe('\\- not a list');
    expect(escaped('1. not numbered')).toBe('1\\. not numbered');
    expect(escaped('2) nor this')).toBe('2\\) nor this');
    expect(escaped('plain words, 1. in the middle')).toBe('plain words, 1. in the middle');
  });
});
