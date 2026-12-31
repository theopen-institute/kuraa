// The words an emoji is found by, in the page's language (1131): which of the picker's is used for a language chosen.
import { describe, expect, it } from 'vitest';
import { emojiLanguage } from '../src/emojiWords.js';

describe('the language emojis are found in', () => {
  it('is the page’s, by the picker’s name for it; English where it has none', () => {
    expect(['de', 'pt-BR', 'zh-CN', 'zh-TW', 'zh-Hant', 'nn', 'fr-CA'].map(emojiLanguage)).toEqual(['de', 'pt', 'zh', 'zh-hant', 'zh-hant', 'nb', 'fr']);
    expect(['en', 'en-GB', 'mi'].map(emojiLanguage)).toEqual([null, null, null]);
  });
});
