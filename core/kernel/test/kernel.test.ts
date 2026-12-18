import { describe, expect, it } from 'vitest';
import { TypeRegistry, hashText } from '../src/index.js';
import { pandocMarkdown } from '../../../components/format-pandoc/src/index.js';
import { rmarkdown } from '../../../components/format-rmarkdown/src/index.js';

describe('TypeRegistry', () => {
  it('resolves the highest-priority matching type', () => {
    const reg = new TypeRegistry();
    reg.register(pandocMarkdown);
    reg.register(rmarkdown);
    expect(reg.resolve('notes/a.md')?.id).toBe('pandoc-markdown');
    expect(reg.resolve('analysis/report.Rmd')?.id).toBe('rmarkdown');
    expect(reg.resolve('data.csv')).toBeUndefined();
    expect(() => reg.register(rmarkdown)).toThrow();
  });

  it('gives a file to the first type by id of those with the same priority, whatever order they came in', () => {
    const other = { ...pandocMarkdown, id: 'other-markdown' };
    for (const order of [[pandocMarkdown, other], [other, pandocMarkdown]]) {
      const reg = new TypeRegistry();
      for (const t of order) reg.register(t);
      expect(reg.resolve('notes/a.md')?.id).toBe('other-markdown');
    }
  });

  it('gives a file to the type its extension is read by, whatever else claims it, where that type is held (0888)', () => {
    const reg = new TypeRegistry();
    reg.register(pandocMarkdown);
    reg.register(rmarkdown);
    reg.readAs({ '.TXT': 'pandoc-markdown', '.rmd': 'pandoc-markdown', '.cards': 'acme.cards:deck' });
    expect(reg.resolve('notes/Old.txt')?.id).toBe('pandoc-markdown');
    expect(reg.resolve('analysis/report.Rmd')?.id).toBe('pandoc-markdown');
    expect(reg.resolve('a.cards')).toBeUndefined();
    expect(reg.resolve('notes.txt.bak')).toBeUndefined();
    expect(reg.readsInForce()).toEqual({ '.txt': 'pandoc-markdown', '.rmd': 'pandoc-markdown' });
    reg.readAs({});
    expect(reg.resolve('analysis/report.Rmd')?.id).toBe('rmarkdown');
  });
});

describe('hashText', () => {
  it('is stable and length-aware', () => {
    expect(hashText('abc')).toBe(hashText('abc'));
    expect(hashText('abc')).not.toBe(hashText('abd'));
  });
});
