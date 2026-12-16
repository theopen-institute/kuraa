// Codes of words (words.ts): made from BIP39's list, shown with spaces, read
// back however they are typed.
import { describe, expect, it } from 'vitest';
import { SIGN_IN_WORDS, formatWords, parseWords, randomWords } from '../src/peers/words.js';

describe('a code of words', () => {
  it('is read back however it is typed: case, spaces, hyphens, commas, four-letter starts', () => {
    const words = randomWords(SIGN_IN_WORDS);
    expect(words).toHaveLength(4);
    const shown = formatWords(words);
    expect(shown).toMatch(/^[a-z]+( [a-z]+){3}$/);
    expect(parseWords(shown, 4)).toEqual(words);
    expect(parseWords(` ${words.join(' - ').toUpperCase()}, `, 4)).toEqual(words);
    expect(parseWords('mapl,guit suns-ocea', 4)).toEqual(['maple', 'guitar', 'sunset', 'ocean']);
  });

  it('is refused with too few or too many words, or one not in the list', () => {
    expect(parseWords('maple guitar sunset', 4)).toBeNull();
    expect(parseWords('maple guitar sunset ocean ocean', 4)).toBeNull();
    expect(parseWords('maple guitar sunset zzzz', 4)).toBeNull();
    expect(parseWords('maple guitar sunset oc', 4)).toBeNull();
    expect(parseWords('ABCD-EFGH', 4)).toBeNull();
  });
});
