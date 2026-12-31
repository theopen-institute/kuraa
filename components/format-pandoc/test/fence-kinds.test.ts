import { describe, expect, it } from 'vitest';
import { fenceKinds } from '../src/editor/fences.js';

const kinds = { drawn: ['mermaid', 'dagitty'], highlighted: ['r', 'ruby', 'rust', 'python', 'py', 'textile', 'markdown'], runs: (l: string) => l === 'r' };
const chunk = (l: string): boolean => l === 'r' || l === 'python';
const offered = (typed: string, chunks = chunk) => fenceKinds(typed, kinds, chunks).map((k) => k.info);

describe('the kinds of block offered as a fence is typed (1134)', () => {
  it('after ``` alone: the chunks that run here, then the blocks drawn; no list of every language', () => {
    expect(offered('')).toEqual(['{r}', 'dagitty', 'mermaid']);
    expect(offered('', () => false)).toEqual(['dagitty', 'mermaid']);
  });

  it('with a letter more: what begins so, the shortest first; in a brace, chunks alone', () => {
    // What is typed in full already is not offered: Enter makes it.
    expect(offered('r')).toEqual(['{r}', 'ruby', 'rust']);
    expect(offered('py')).toEqual(['python']);
    expect(offered('mermaid')).toEqual([]);
    expect(offered('M')).toEqual(['mermaid', 'markdown']);
    expect(offered('{')).toEqual(['{r}']);
    // It has a chunk, but nothing here runs it.
    expect(offered('{py')).toEqual([]);
    expect(offered('zz')).toEqual([]);
  });
});
