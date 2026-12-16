// A plain code block's cue to its kind (0510): which language word it names, and which known name a word nothing knows
// was likely meant to be.
import { describe, expect, it } from 'vitest';
import { distance, fenceWord, meantKind, withWord } from '../src/fenceCues.js';

const kinds = ['mermaid', 'dagitty', 'abc'];
const languages = ['r', 'python', 'tex', 'latex', 'javascript', 'js', 'json', 'bash', 'sql'];

describe('a plain block’s language word', () => {
  it('is its info string’s first word, in lower case, with or without a dot', () => {
    expect(fenceWord('r')).toBe('r');
    expect(fenceWord('Mermaid')).toBe('mermaid');
    expect(fenceWord('.python {.numberLines}')).toBe('python');
    expect(fenceWord('c++')).toBe('c++');
  });

  it('is none for an empty info string, or one in braces (a chunk’s header, Pandoc’s attributes)', () => {
    expect(fenceWord('')).toBeNull();
    expect(fenceWord('  ')).toBeNull();
    expect(fenceWord('{r setup}')).toBeNull();
    expect(fenceWord('{.python}')).toBeNull();
  });
});

describe('the kind a word was meant to be', () => {
  it('counts a letter swapped with the next as one change', () => {
    expect(distance('mermiad', 'mermaid')).toBe(1);
    expect(distance('pyhton', 'python')).toBe(1);
    expect(distance('dagity', 'dagitty')).toBe(1);
    expect(distance('abc', 'abc')).toBe(0);
  });

  it('is the one known name a letter or two away, a kind of block drawn before a language', () => {
    expect(meantKind('mermiad', kinds, languages)).toBe('mermaid');
    expect(meantKind('dagity', kinds, languages)).toBe('dagitty');
    expect(meantKind('pyhton', kinds, languages)).toBe('python');
    expect(meantKind('javscript', kinds, languages)).toBe('javascript');
  });

  it('is none for a word that is known, in any case', () => {
    expect(meantKind('mermaid', kinds, languages)).toBeNull();
    expect(meantKind('Mermaid', kinds, languages)).toBeNull();
    expect(meantKind('python', kinds, languages)).toBeNull();
  });

  it('is none for a word for plain text, though it is near a language (text, tex)', () => {
    for (const w of ['text', 'txt', 'plain', 'output', 'none', 'log']) expect(meantKind(w, kinds, languages)).toBeNull();
  });

  it('is none for a short word, a word near nothing, or one as near two names', () => {
    expect(meantKind('rr', kinds, languages)).toBeNull();
    expect(meantKind('kotlinish', kinds, languages)).toBeNull();
    // `jsn`: one change from both `js` and `json`.
    expect(meantKind('jsn', kinds, languages)).toBeNull();
  });

  it('takes two changes only in a word of six letters or more', () => {
    expect(meantKind('mrmiad', kinds, languages)).toBe('mermaid');
    expect(meantKind('bsah', kinds, ['bash'])).toBe('bash');
    expect(meantKind('bxsy', kinds, ['bash'])).toBeNull();
  });
});

describe('the word put right', () => {
  it('replaces the language word alone, keeping what follows it', () => {
    expect(withWord('mermiad', 'mermaid')).toBe('mermaid');
    expect(withWord('Mermiad {.wide}', 'mermaid')).toBe('mermaid {.wide}');
    expect(withWord('.pyhton', 'python')).toBe('.python');
  });
});
