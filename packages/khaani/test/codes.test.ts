// A project's codes managed (0609): their rows, a concept map renamed with its code, one folded into another, links to
// it pointed at the other.
import { describe, expect, it } from 'vitest';
import { codeRows, foldMap, linksPointed, pathRetitled, rowsShown, type CodeInTree } from '../src/codes.js';
import type { KhaaniDocument } from '../src/method.js';

const map = (path: string, title: string, code: string | null) => ({ path, title, code, kind: 'concept-map' }) as KhaaniDocument;

describe('the codes’ rows', () => {
  const codes: CodeInTree[] = [
    { id: 'a', label: 'Care', depth: 0 },
    { id: 'b', label: 'Kin care', broader: 'a', depth: 1 },
    { id: 'c', label: 'Paid care', broader: 'a', depth: 1 },
    { id: 'd', label: 'Dignity', depth: 0, synonyms: ['Respect'] },
  ];
  const rows = codeRows(codes, { a: 2, b: 5, c: 1 }, [map('m/care.md', 'Care', 'a'), map('m/dig.md', 'Dignity', 'Dignity'), map('m/dig2.md', 'Dignity again', 'd')]);

  it('count each code’s own uses, and with those under it; find its maps by id or by name', () => {
    expect(rows.map((r) => [r.code.label, r.own, r.total, r.maps.length])).toEqual([
      ['Care', 2, 8, 1],
      ['Kin care', 5, 5, 0],
      ['Paid care', 1, 1, 0],
      ['Dignity', 0, 0, 2],
    ]);
  });

  it('show a folded code without those under it; a filter with the codes above what it asks for', () => {
    expect(rowsShown(rows, { filter: 'all', order: 'tree', folded: new Set(['a']) }).map((r) => r.code.id)).toEqual(['a', 'd']);
    expect(rowsShown(rows, { filter: 'once', order: 'tree', folded: new Set(['a']) }).map((r) => r.code.id)).toEqual(['a', 'c']);
    expect(rowsShown(rows, { filter: 'no-map', order: 'uses', folded: new Set() }).map((r) => r.code.id)).toEqual(['b', 'c']);
    expect(rowsShown(rows, { filter: 'mismatched', order: 'tree', folded: new Set() }).map((r) => r.code.id)).toEqual(['d']);
    expect(rowsShown(rows, { filter: 'all', order: 'name', folded: new Set(), text: 'respect' }).map((r) => r.code.id)).toEqual(['d']);
  });
});

describe('a concept map renamed with its code', () => {
  it('takes the filename with it where it followed the title, else keeps it', () => {
    expect(pathRetitled('Maps/dignity.md', 'Dignity', 'Respect', [])).toBe('Maps/respect.md');
    expect(pathRetitled('Maps/dignity-2.md', 'Dignity', 'Respect', ['Maps/respect.md'])).toBe('Maps/respect-2.md');
    expect(pathRetitled('Maps/Dignity.md', 'Dignity', 'Self respect', [])).toBe('Maps/Self respect.md');
    expect(pathRetitled('Maps/old-name.md', 'Dignity', 'Respect', [])).toBe('Maps/old-name.md');
  });
});

describe('one concept map folded into another', () => {
  const into = `---\nkhaani-type: concept-map\ncode: urn:uuid:1\n---\n## Observations\n\n### At home\n\n- [Visit 1](doc:aaa)\n\n## Arguments\n\n- Care is owed\n\n## Next steps\n\n- [ ] Ask Ana\n`;
  const from = `---\nkhaani-type: concept-map\ncode: urn:uuid:2\n---\n# Respect\n\nA note first.\n\n## Observations\n\n- [Visit 9](doc:bbb)\n\n### At work\n\n- [Visit 4](doc:ccc)\n\n## Arguments\n\n- Respect is earned\n`;

  it('adds each section’s content to the same section, its loose locations under a category of its name, the rest at the end', () => {
    expect(foldMap(into, from, 'Respect')).toBe(
      `---\nkhaani-type: concept-map\ncode: urn:uuid:1\n---\n## Observations\n\n### At home\n\n- [Visit 1](doc:aaa)\n\n### Respect\n\n- [Visit 9](doc:bbb)\n\n### At work\n\n- [Visit 4](doc:ccc)\n\n## Arguments\n\n- Care is owed\n- Respect is earned\n\n## Next steps\n\n- [ ] Ask Ana\n\n## From “Respect”\n\nA note first.\n`,
    );
  });

  it('puts their loose claims and plans under a category of their name where ours has categories (0607), else joins them to ours', () => {
    const categorised = '## Arguments\n\n### Home\n\n- Care is owed\n\n## Next steps\n\n- [ ] Ask Ana\n';
    expect(foldMap(categorised, '## Arguments\n\n- Respect is earned\n\n## Next steps\n\n- [ ] Ask Ravi\n', 'Respect')).toBe(
      '## Arguments\n\n### Home\n\n- Care is owed\n\n### Respect\n\n- Respect is earned\n\n## Next steps\n\n- [ ] Ask Ana\n- [ ] Ask Ravi\n',
    );
  });

  it('makes a section this one lacks, and leaves this one as it is where the other says nothing', () => {
    expect(foldMap('## Observations\n\n- one\n', '## Next steps\n\n- [ ] two\n', 'X')).toBe('## Observations\n\n- one\n\n## Next steps\n\n- [ ] two\n');
    expect(foldMap(into, '---\na: 1\n---\n## Observations\n\n## Arguments\n', 'X')).toBe(into);
  });
});

describe('links to a map folded away', () => {
  it('point at the one it went into, by its id, a heading in it kept; other ids left', () => {
    expect(linksPointed('See [respect](doc:abc) and <doc:abc#Arguments>, not [x](doc:abcd).', 'abc', 'xyz')).toBe('See [respect](doc:xyz) and <doc:xyz#Arguments>, not [x](doc:abcd).');
  });
});
