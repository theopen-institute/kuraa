// A document included in another (1157): written as it is, followed as the document moves, and shown as a box naming it.
import { movedBy, notIncludedText, rewriteReferences, withIncludes } from '@kuraa-writer/kernel';
import { EditorState, TextSelection } from 'prosemirror-state';
import type { DecorationSet } from 'prosemirror-view';
import { describe, expect, it } from 'vitest';
import { includePlugin } from '../src/editor/includes.js';
import { includeOf } from '../src/includes.js';
import { pandocMarkdown as md, pandocReferences } from '../src/index.js';

/** A document typed, not read: nothing of its text kept as it was. */
const typed = (...lines: string[]) => md.serialize(md.schema.node('doc', null, lines.map((l) => md.schema.node('paragraph', null, [md.schema.text(l)]))));

describe('a document included in another', () => {
  it('is read by its file’s name, in quotes or not; nothing else is', () => {
    expect(includeOf('{{< include _methods.qmd >}}')?.file).toBe('_methods.qmd');
    expect(includeOf('{{< include "my file.qmd" >}}')?.file).toBe('my file.qmd');
    for (const not of ['{{< video a.mp4 >}}', 'See {{< include a.qmd >}}', '{{<include a.qmd>}}', '{{< include a.qmd b.qmd >}}']) expect(includeOf(not)).toBeNull();
  });

  it('is written without a backslash, as another shortcode in the text is; what would be markup is not let be', () => {
    expect(typed('{{< include _methods.qmd >}}', '{{< include "parts/my file.qmd" >}}', 'Then {{< pagebreak >}} on.')).toBe('{{< include _methods.qmd >}}\n\n{{< include "parts/my file.qmd" >}}\n\nThen {{< pagebreak >}} on.\n');
    // Read again, the same words.
    for (const line of ['{{< include _a_.qmd >}}', '{{< include a*b*.qmd >}}', 'A {{< b *c* >}} <d>']) expect(md.parse(typed(line)).doc.textContent).toBe(line);
  });

  it('follows the document it names, in a list too, its quotes kept or given', () => {
    const text = 'One.\n\n{{< include _methods.qmd >}}\n\n- a\n\n  {{< include \'sub/b c.qmd\' >}}\n\n```\n{{< include _methods.qmd >}}\n```\n';
    const moved = (to: string) => rewriteReferences(text, pandocReferences(text), 'ch/a.qmd', 'ch/a.qmd', movedBy([['ch/_methods.qmd', to], ['ch/sub/b c.qmd', 'b.qmd']]));
    expect(moved('parts/methods.qmd')).toBe(text.replace('_methods.qmd', '../parts/methods.qmd').replace('sub/b c.qmd', '../b.qmd'));
    expect(moved('ch/my methods.qmd')).toContain('{{< include "my methods.qmd" >}}');
  });

  it('is a box naming it, and its line as written while the cursor is in it', () => {
    const { doc } = md.parse('One.\n\n{{< include _methods.qmd >}}\n');
    const plugin = includePlugin({ readOnly: false, path: 'a.qmd', ui: {} as never });
    const state = EditorState.create({ doc, plugins: [plugin] });
    const shown = (s: EditorState) => (plugin.props.decorations!.call(plugin, s) as DecorationSet).find().length;
    expect(shown(state)).toBe(4);
    expect(shown(state.apply(state.tr.setSelection(TextSelection.atEnd(doc))))).toBe(1);
  });

  it('has its text put in where the document leaves as one (1158)', async () => {
    const files: { [path: string]: string } = {
      'parts/methods.qmd': '---\ntitle: Methods\n---\n\nWe walked.\n\n![Map](map.png)\n\n{{< include deeper/tides.md >}}\n',
      'parts/deeper/tides.md': 'High [water](../water.md).\n',
      'loop.md': '{{< include loop.md >}}\n',
    };
    const put = (text: string) => withIncludes('book/a.qmd', text, { typeOf: () => md, read: async (p) => files[p] ?? null });
    const all = 'We walked.\n\n![Map](../parts/map.png)\n\nHigh [water](../parts/water.md).';
    expect(await put('One.\n\n{{< include ../parts/methods.qmd >}}\n\nTwo.\n')).toEqual({ text: `One.\n\n${all}\n\nTwo.\n`, missing: [] });
    // In an item of a list, all of it is; in a block of code, it is code.
    expect((await put('- a\n\n  {{< include ../parts/methods.qmd >}}\n\n```\n{{< include b.md >}}\n```\n')).text).toBe(`- a\n\n  ${all.replace(/\n(?!\n)/g, '\n  ').replace(/\n {2}(?=\n)/g, '\n')}\n\n\`\`\`\n{{< include b.md >}}\n\`\`\`\n`);
    const gone = await put('{{< include b.md >}}\n\n{{< include ../loop.md >}}\n');
    expect(gone.text.trim()).toBe('');
    expect(notIncludedText(gone.missing)).toBe('b.md, which book/a.qmd includes, is not there. loop.md includes itself.');
  });
});
