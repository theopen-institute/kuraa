// Saved searches (0220): the workspace's file of them, read and written, and one saved or taken away.
import { describe, expect, it } from 'vitest';
import { ownSaved, sameQuery, savedSearch, withOwn, withoutSaved, withSaved } from '../src/saved.js';
import { readSaved, writeSaved } from '../src/savedFile.js';

describe('the saved searches’ file', () => {
  it('is read as a list under `searches:`, or a list alone; nothing for no file', () => {
    expect(readSaved(null)).toEqual([]);
    expect(readSaved('')).toEqual([]);
    expect(readSaved('searches: []\n')).toEqual([]);
    expect(readSaved('searches:\n  - name: Drafts\n    query: status:draft\n')).toEqual([{ name: 'Drafts', query: 'status:draft' }]);
    expect(readSaved('- name: Drafts\n  query: status:draft\n')).toEqual([{ name: 'Drafts', query: 'status:draft' }]);
  });

  it('passes over an entry without a name or a query, and a name a second time', () => {
    const text = 'searches:\n  - name: Drafts\n    query: status:draft\n  - name: drafts\n    query: tag:x\n  - name: Empty\n  - query: tag:y\n  - just words\n';
    expect(readSaved(text)).toEqual([{ name: 'Drafts', query: 'status:draft' }]);
  });

  it('is not saved searches where it cannot be read as them: null, never written over', () => {
    expect(readSaved('searches: [unclosed')).toBeNull();
    expect(readSaved('just words')).toBeNull();
    expect(readSaved('other: thing\n')).toBeNull();
    expect(readSaved('searches: words\n')).toBeNull();
  });

  it('is written with what it is at its top, read back as it was; none: no file', () => {
    const list = [{ name: 'Harbour drafts', query: 'tag:harbour status:"first draft"' }, { name: 'Long ones', query: 'words:>2000' }];
    const text = writeSaved(list)!;
    expect(text.startsWith('# Saved searches')).toBe(true);
    expect(readSaved(text)).toEqual(list);
    expect(writeSaved([])).toBeNull();
  });
});

describe('a search saved', () => {
  it('is a name and a query, each cleaned, or nothing', () => {
    expect(savedSearch({ name: '  Harbour   drafts ', query: ' tag:harbour\nstatus:draft ' })).toEqual({ name: 'Harbour drafts', query: 'tag:harbour status:draft' });
    expect(savedSearch({ name: '', query: 'x' })).toBeNull();
    expect(savedSearch({ name: 'x' })).toBeNull();
    expect(savedSearch('x')).toBeNull();
    expect(savedSearch({ name: 'x'.repeat(500), query: 'y' })!.name).toHaveLength(120);
  });

  it('replaces one of its name, in any case, where it was; else comes last', () => {
    const list = [{ name: 'A', query: 'a' }, { name: 'B', query: 'b' }];
    expect(withSaved(list, { name: 'b', query: 'bb' })).toEqual([{ name: 'A', query: 'a' }, { name: 'b', query: 'bb' }]);
    expect(withSaved(list, { name: 'C', query: 'c' }).map((s) => s.name)).toEqual(['A', 'B', 'C']);
    expect(withoutSaved(list, 'a')).toEqual([{ name: 'B', query: 'b' }]);
  });

  it('is the same query whatever its spaces', () => {
    expect(sameQuery(' tag:x   words:>2 ', 'tag:x words:>2')).toBe(true);
    expect(sameQuery('tag:x', 'tag:y')).toBe(false);
  });
});

describe('your own saved searches (1117)', () => {
  it('are kept apart by workspace, each under a key of its own, one of a name', () => {
    let settings: { [key: string]: unknown } = { other: 1, 'w2/Drafts': 'status:x' };
    settings = withOwn(settings, 'w1', 'To do', '-done:yes');
    settings = withOwn(settings, 'w1', 'Drafts', 'status:draft');
    settings = withOwn(settings, 'w1', 'to do', 'done:no');
    expect(ownSaved(settings, 'w1')).toEqual([{ name: 'Drafts', query: 'status:draft' }, { name: 'to do', query: 'done:no' }]);
    expect(ownSaved(settings, 'w2')).toEqual([{ name: 'Drafts', query: 'status:x' }]);
    settings = withOwn(settings, 'w1', 'Drafts', null);
    expect(settings).toEqual({ other: 1, 'w2/Drafts': 'status:x', 'w1/to do': 'done:no' });
  });
});
