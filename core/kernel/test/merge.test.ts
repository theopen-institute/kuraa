// Prose merged word by word, in any script (0025, 0158), its line breaks as spaces (0247).
import { describe, expect, it } from 'vitest';
import { mergeWords, wordTokens } from '../src/index.js';

describe('words to merge by', () => {
  it('keeps a word whole with the space after it, its marks in it', () => {
    expect(wordTokens("don't stop-me now, naïve")).toEqual(["don't ", 'stop-me ', 'now', ', ', 'naïve']);
    // Vowel signs and viramas are marks: the word stays whole.
    expect(wordTokens('हिन्दी भाषा')).toEqual(['हिन्दी ', 'भाषा']);
    expect(wordTokens('한국어 문장')).toEqual(['한국어 ', '문장']);
  });

  it('takes a character at a time in scripts written without spaces, never parting a mark from its letter', () => {
    expect(wordTokens('東京へ行く。大阪 is ok')).toEqual(['東', '京', 'へ', '行', 'く', '。', '大', '阪 ', 'is ', 'ok']);
    expect(wordTokens('コーヒー')).toEqual(['コ', 'ー', 'ヒ', 'ー']);
    expect(wordTokens('ที่นี่')).toEqual(['ที่', 'นี่']);
    // A consonant stacked under another (Khmer's coeng, Burmese's virama) goes with it.
    expect(wordTokens('ខ្មែរ')).toEqual(['ខ្មែ', 'រ']);
    expect(wordTokens('မြန်မာ')).toEqual(['မြ', 'န်', 'မာ']);
  });

  it('merges two changes to one sentence of Chinese, Japanese or Thai, and clashes only where both changed the same characters', () => {
    expect(mergeWords('昨日、私は東京へ行きました。', '昨日、私は大阪へ行きました。', '昨日、私は東京へ行きましたよ。')).toBe('昨日、私は大阪へ行きましたよ。');
    expect(mergeWords('我昨天去了学校', '我今天去了学校', '我昨天去了公园')).toBe('我今天去了公园');
    expect(mergeWords('ฉันไปตลาดเมื่อวานนี้', 'ฉันไปตลาดเมื่อเช้านี้', 'เขาไปตลาดเมื่อวานนี้')).toBe('เขาไปตลาดเมื่อเช้านี้');
    expect(mergeWords('东京很大', '东京非常大', '东京太大')).toBeNull();
    // Two insertions at one place clash rather than interleave.
    expect(mergeWords('东京大', '东京很大', '东京太大')).toBeNull();
  });

  it('puts in once words both sides put in alike at one place, with what one side put in beside them (0851)', () => {
    const base = 'We counted birds.';
    // The same words committed on both sides of a fork, one side typing on beside them.
    expect(mergeWords(base, 'H2 H1 We counted birds.', 'H1 We counted birds.')).toBe('H2 H1 We counted birds.');
    expect(mergeWords(base, 'H1 We counted birds.', 'H1 H2 We counted birds.')).toBe('H1 H2 We counted birds.');
    expect(mergeWords(base, 'H0 H1 H2 We counted birds.', 'H1 We counted birds.')).toBeNull();
    expect(mergeWords(base, 'We counted many small birds.', 'We counted many birds.')).toBe('We counted many small birds.');
    // Each side's own words at one place still clash, as do words put in where words were taken away.
    expect(mergeWords(base, 'H2 H1 We counted birds.', 'H3 H1 We counted birds.')).toBeNull();
    expect(mergeWords('a red boat', 'a big blue boat', 'a blue boat')).toBeNull();
    expect(mergeWords('东京大', '东京很太大', '东京太大')).toBe('东京很太大');
  });

  it('merges as before in scripts with spaces', () => {
    const p = 'The samples were collected in spring. They were dried.';
    expect(mergeWords(p, p.replace('spring', 'early spring'), p.replace('dried', 'frozen'))).toBe('The samples were collected in early spring. They were frozen.');
    expect(mergeWords('a red boat', 'a blue boat', 'a green boat')).toBeNull();
  });

  it('counts a line break in prose as a space, each kept as the side that changed it had it (0247)', () => {
    const base = 'one two three four five six';
    const wrapped = 'one two three\nfour five six';
    // As text, the rewrapped word and the changed one beside it clash; as prose, they do not.
    expect(mergeWords(base, wrapped, 'one two THREE four five six')).toBeNull();
    expect(mergeWords(base, wrapped, 'one two THREE four five six', { looseSpaces: true })).toBe('one two THREE four five six');
    expect(mergeWords(base, wrapped, 'one two three four FIVE six', { looseSpaces: true })).toBe('one two three\nfour FIVE six');
    expect(mergeWords(base, 'one two three four FIVE six', wrapped, { looseSpaces: true })).toBe('one two three\nfour FIVE six');
    // Rewrapped on both sides, otherwise: the first side's break where both moved one, each one's elsewhere.
    expect(mergeWords(base, 'one\ntwo three four five six', 'one two three four\nfive six', { looseSpaces: true })).toBe('one\ntwo three four\nfive six');
    expect(mergeWords(base, 'one two three\nfour five six', 'one two three  four five six', { looseSpaces: true })).toBe(wrapped);
    // Words still clash.
    expect(mergeWords(base, 'one two 3 four five six', 'one two III four five six', { looseSpaces: true })).toBeNull();
    // A blank line (a paragraph's end) is not a space: no word is matched across it.
    const paras = 'one two\n\nthree four';
    expect(mergeWords(paras, 'one two\n\nthree FOUR', 'ONE two\n\nthree four', { looseSpaces: true })).toBe('ONE two\n\nthree FOUR');
    expect(mergeWords(paras, 'one two three four', 'one TWO\n\nthree four', { looseSpaces: true })).toBeNull();
  });
});
