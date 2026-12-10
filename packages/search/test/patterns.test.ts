// Regular expressions in a search (0593): patterns between slashes, read beside words, phrases and conditions, and found
// by RE2, whatever their case.
import { describe, expect, it } from 'vitest';
import { compile, PatternError, patternParts, wholePattern, withoutPatterns } from '../src/patterns.js';
import { takeConditions } from '../src/properties.js';
import { parseQuery } from '../src/query.js';
import { suggest } from '../src/suggest.js';
import type { PropertyList } from '../src/properties.js';

const sources = (q: string) => patternParts(q).map((p) => p.source);

describe('patterns between slashes', () => {
  it('opens one at the start or after a space, and closes it as JavaScript does', () => {
    expect(sources('/sea(s|side)\\b/')).toEqual(['sea(s|side)\\b']);
    expect(sources('tide /kelp \\w+/ wall')).toEqual(['kelp \\w+']);
    // An escaped slash and one in a class do not close it.
    expect(sources('/a\\/b[/]c/ d')).toEqual(['a\\/b[/]c']);
    // Slashes inside a word are the word's: a path, and/or.
    expect(sources('and/or notes/today 1/2')).toEqual([]);
    expect(withoutPatterns('tide /\\d+/ wall').rest.split(/\s+/)).toEqual(['tide', 'wall']);
  });

  it('runs one still being typed to the end, and passes over phrases in quotes; a pattern holds quotes and spaces', () => {
    expect(patternParts('tide /sea(s')).toEqual([{ start: 5, end: 11, source: 'sea(s', closed: false }]);
    expect(sources('"the /tide/ came" /x/')).toEqual(['x']);
    expect(sources('/"[^"]+" said/')).toEqual(['"[^"]+" said']);
    expect(parseQuery('/"[^"]+" said/', []).phrases).toEqual([]);
  });

  it('is never a condition, and suggests no keys within it', () => {
    const { patterns, rest } = withoutPatterns('/status:\\w+/ status:draft');
    expect(patterns.map((p) => p.source)).toEqual(['status:\\w+']);
    expect(takeConditions(rest, (k) => k === 'status').conditions.map((c) => c.value)).toEqual(['draft']);
    const list: PropertyList = { fields: [{ key: 'status', count: 2, kind: 'text', values: [] }], folders: [], types: [] };
    expect(suggest('/sta', 4, list)).toEqual([]);
    expect(suggest('sta', 3, list).length).toBeGreaterThan(0);
  });

  it('is one of the query’s, beside its words and phrases; a query of a pattern alone has no phrase', () => {
    const q = parseQuery('tide "sea wall" /kelp\\w*/', []);
    // The phrase's words are clauses too (0154), found by the index before the phrase is looked for.
    expect(q.clauses.length).toBe(3);
    expect(q.phrases).toEqual(['sea wall']);
    expect(q.patterns.map((p) => p.source)).toEqual(['kelp\\w*']);
    expect(parseQuery('/.*/', []).phrases).toEqual([]);
    // A slash alone, or two, is nothing to find.
    expect(parseQuery('tide /', []).patterns).toEqual([]);
  });

  it('is the whole query in Match case only where it is one closed pattern and nothing else', () => {
    expect(wholePattern(' /Tide\\b/ ')).toBe('Tide\\b');
    expect(wholePattern('/Tide')).toBeNull();
    expect(wholePattern('/a/ b')).toBeNull();
    expect(wholePattern('//')).toBeNull();
    expect(wholePattern('Tide')).toBeNull();
  });
});

describe('a pattern found', () => {
  const text = 'The Tide was out.\n😀 tides and tide\n\nend';

  it('whatever its case, or in it; each line’s start and end; where it is in the text as JavaScript counts', () => {
    const at = compile('tide\\w*', false).find(text);
    expect(at.map(([s, e]) => text.slice(s, e))).toEqual(['Tide', 'tides', 'tide']);
    expect(compile('tide\\w*', true).find(text).map(([s, e]) => text.slice(s, e))).toEqual(['tides', 'tide']);
    expect(compile('^\\S+ tides', false).find(text).map(([s, e]) => text.slice(s, e))).toEqual(['😀 tides']);
    expect(compile('out\\.$', false).in(text)).toBe(true);
    expect(compile('CAFÉ', false).in('au café')).toBe(true);
  });

  it('counts nothing found empty, and at most what is asked', () => {
    expect(compile('x*', false).find(text)).toEqual([]);
    expect(compile('^$', false).in(text)).toBe(false);
    expect(compile('e', false).find(text, 2)).toHaveLength(2);
  });

  it('says what is wrong with one that is not a regular expression RE2 reads', () => {
    expect(() => compile('sea(s', false)).toThrow(PatternError);
    expect(() => compile('sea(s', false)).toThrow('/sea(s/ is not a regular expression this search reads: missing closing )');
    // What only backtracking can do: look-arounds, back-references.
    expect(() => compile('(?<=a)b', false)).toThrow(PatternError);
    expect(() => compile('(a)\\1', false)).toThrow(PatternError);
    expect(() => parseQuery('tide /sea(s', [])).toThrow(PatternError);
  });

  it('takes time in step with the text, even for a pattern a backtracking engine would never finish', () => {
    const long = `${'a'.repeat(50_000)}!`;
    const started = performance.now();
    expect(compile('(a+)+$', false).in(long)).toBe(false);
    expect(performance.now() - started).toBeLessThan(5000);
  });
});
