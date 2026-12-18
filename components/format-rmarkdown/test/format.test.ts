import { describe, expect, it } from 'vitest';
import { knitrHeader, rmarkdown } from '../src/index.js';
import { rmarkdownEditor } from '../src/editor/index.js';
import { corpusFiles, runFormatSuite } from '../../../dev/tests/format-suite.js';

runFormatSuite(rmarkdown, corpusFiles(/\.rmd$/i), {
  oracleKnownDiffs: {},
  // Pandoc's readers, which its corpus has nodes for (format-pandoc's tests); R Markdown's few files have none.
  unseen: ['links', 'docLink', 'image', 'note', 'lineBreak'],
  views: rmarkdownEditor.views,
});

describe('what R Markdown means (format 3.4, 0428)', () => {
  it('reads a chunk’s header as knitr does: its engine, label and options, the header kept as written', () => {
    expect(knitrHeader('r setup, echo = FALSE')).toEqual({ engine: 'r', label: 'setup', options: 'echo = FALSE' });
    expect(knitrHeader('python')).toEqual({ engine: 'python', label: null, options: '' });
    expect(knitrHeader('r echo=FALSE, label="plot"')).toEqual({ engine: 'r', label: 'plot', options: 'echo=FALSE, label="plot"' });
    const doc = rmarkdown.parse('```{r setup, include=FALSE}\nx <- 1\n```\n\n```python\nprint(1)\n```\n').doc;
    expect(rmarkdown.semantics!.code!(doc.child(0))).toEqual({ language: 'r', run: { engine: 'r', label: 'setup', options: 'include=FALSE', raw: 'r setup, include=FALSE' } });
    // A fenced block that is not a chunk is Pandoc's: its language, nothing to run.
    expect(rmarkdown.semantics!.code!(doc.child(1))).toEqual({ language: 'python' });
  });

  it('has R Markdown’s header fields after Pandoc’s, and its header block in its own schema', () => {
    const keys = rmarkdown.header!.fields!.map((f) => f.key);
    expect(keys).toEqual(expect.arrayContaining(['title', 'author', 'output', 'params', 'always_allow_html']));
    expect(rmarkdown.header!.fields!.find((f) => f.key === 'params')!.kind).toBe('structured');
    const doc = rmarkdown.parse('---\ntitle: Knit\n---\n\nText.\n').doc;
    expect(rmarkdown.header!.block!.is(doc.firstChild!)).toBe(true);
    expect(rmarkdown.header!.block!.make('title: A').type.schema).toBe(rmarkdown.schema);
    // Pandoc's merge, at its version: told apart from its schema's (0428 §8).
    expect(Math.floor(rmarkdown.mergeVersion! / 100)).toBe(rmarkdown.version);
  });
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
