// Prose merged word by word, in any script (0025, 0156).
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

  it('merges as before in scripts with spaces', () => {
    const p = 'The samples were collected in spring. They were dried.';
    expect(mergeWords(p, p.replace('spring', 'early spring'), p.replace('dried', 'frozen'))).toBe('The samples were collected in early spring. They were frozen.');
    expect(mergeWords('a red boat', 'a blue boat', 'a green boat')).toBeNull();
  });
});
