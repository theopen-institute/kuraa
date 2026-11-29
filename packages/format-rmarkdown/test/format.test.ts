import { describe, expect, it } from 'vitest';
import { rmarkdown } from '../src/index.js';
import { corpusFiles, runFormatSuite } from '../../../tests/format-suite.js';

runFormatSuite(rmarkdown, corpusFiles(/\.rmd$/i), {
  oracleKnownDiffs: {},
});

describe('chunks written again from the document', () => {
  it('a chunk keeps the blank lines it ends with (0136)', () => {
    for (const text of ['```{r}\nx <- 1\n\n\n```\n', '```{r}\nx <- 1\n```\n', '```{r}\n```\n']) {
      const parsed = rmarkdown.parse(text);
      expect(parsed.doc.firstChild!.type.name).toBe('code_chunk');
      expect(rmarkdown.serialize(parsed.doc)).toBe(text);
    }
    // One whose last line is empty in the editor has that line in the file.
    const s = rmarkdown.schema;
    const doc = s.node('doc', null, [s.node('code_chunk', null, [s.text('x\n')])]);
    expect(rmarkdown.serialize(doc)).toBe('```{r}\nx\n\n```\n');
    expect(rmarkdown.parse(rmarkdown.serialize(doc)).doc.eq(doc)).toBe(true);
  });
});
