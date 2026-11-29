import { describe, expect, it } from 'vitest';
import { searchFeature } from '../src/index.js';
import { S } from '../src/strings.js';
import { badQuery, MAX_PER_FILE, searchText } from '../src/search.js';

describe('search, as a component (0089)', () => {
  it('says its counts with the plural rules', () => {
    expect(S.summary(1, 1, false)).toBe('1 match in 1 file.');
    expect(S.summary(3, 2, true)).toBe('3 matches in 2 files (only the first are shown).');
  });

  it('is on by default', () => {
    expect(searchFeature.onByDefault).toBe(true);
  });
});

describe('matches in a text (0124)', () => {
  it('finds each match on each line, and says where there were more than it lists', () => {
    expect(searchText('a tide\nno\nTide, tide', 'tide', false)).toEqual({
      matches: [
        { line: 1, at: 2, column: 2, text: 'a tide' },
        { line: 3, at: 0, column: 0, text: 'Tide, tide' },
        { line: 3, at: 6, column: 6, text: 'Tide, tide' },
      ],
      more: false,
    });
    expect(searchText('Tide, tide', 'Tide', true).matches).toHaveLength(1);
    const many = searchText('x\n'.repeat(MAX_PER_FILE + 5), 'x', false);
    expect(many.matches).toHaveLength(MAX_PER_FILE);
    expect(many.more).toBe(true);
    expect(searchText('x\n'.repeat(MAX_PER_FILE), 'x', false).more).toBe(false);
  });

  it('says a match’s column in the line as it is, after a character whose lower case is longer (0136)', () => {
    // İ in lower case is two characters: found in the lower-cased line, each match after one was a column on.
    const line = 'İzmir’de İyi bir Gelgit, gelgit';
    const found = searchText(line, 'gelgit', false).matches;
    expect(found.map((m) => m.at)).toEqual([line.indexOf('Gelgit'), line.indexOf('gelgit')]);
    expect(found.map((m) => line.slice(m.at, m.at + 'gelgit'.length))).toEqual(['Gelgit', 'gelgit']);
    // The character itself is found as it is written; other letters beside it whatever their case.
    expect(searchText(line, 'İYI', false).matches.map((m) => m.at)).toEqual([line.indexOf('İyi')]);
    expect(searchText('Straße und STRASSE', 'strasse', false).matches.map((m) => m.at)).toEqual([11]);
  });

  it('refuses an empty phrase, a long one, or one of more than a line', () => {
    expect(badQuery('tide')).toBeNull();
    expect(badQuery('  ')).not.toBeNull();
    expect(badQuery('x'.repeat(501))).not.toBeNull();
    expect(badQuery('a\nb')).not.toBeNull();
  });
});
