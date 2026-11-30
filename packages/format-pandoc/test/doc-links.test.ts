// Links to a document by its id (0182): `[doc:k7f3q2](doc:k7f3q2)` (and `<doc:k7f3q2>`, as written before) one piece
// of its own, written back as it was;
// `[words](doc:k7f3q2)` a link as any other; `doc:` let through as a link's address.
import { describe, expect, it } from 'vitest';
import type { Node as PMNode } from 'prosemirror-model';
import { documentIdOf, documentLinkOf, pandocMarkdown as md, safeUrl } from '../src/index.js';

const schema = md.schema;
const para = (...content: (PMNode | string)[]) =>
  schema.node('doc', null, [schema.node('paragraph', null, content.map((c) => (typeof c === 'string' ? schema.text(c) : c)))]);

/** The inline nodes of a one-paragraph document, as [type, what it says, the link's address]. */
function inlines(src: string): [string, string, string?][] {
  const out: [string, string, string?][] = [];
  md.parse(src).doc.firstChild!.forEach((n) => {
    const link = n.marks.find((m) => m.type.name === 'link');
    const said = n.isText ? n.text! : String(n.attrs.id ?? '');
    out.push(link ? [n.type.name, said, String(link.attrs.href)] : [n.type.name, said]);
  });
  return out;
}

describe('links to a document by its id', () => {
  it('reads [doc:id](doc:id) and <doc:id> as a document link, and [words](doc:id) as a link with its words', () => {
    expect(inlines('See [doc:k7f3q2](doc:k7f3q2) here.\n')).toEqual([['text', 'See '], ['doc_link', 'k7f3q2'], ['text', ' here.']]);
    expect(inlines('See <doc:k7f3q2> here.\n')).toEqual([['text', 'See '], ['doc_link', 'k7f3q2'], ['text', ' here.']]);
    expect(inlines('See [the storm](doc:k7f3q2).\n')).toEqual([['text', 'See '], ['text', 'the storm', 'doc:k7f3q2'], ['text', '.']]);
  });

  it('writes them back as they were', () => {
    for (const src of [
      'See <doc:k7f3q2> here.\n',
      '<doc:k7f3q2>\n',
      'See [doc:k7f3q2](doc:k7f3q2) here.\n',
      '[doc:k7f3q2](doc:k7f3q2) and <doc:a1>, side by side.\n',
      '| a | b |\n|---|---|\n| [doc:k7f3q2](doc:k7f3q2) | x |\n',
      'See [the storm](doc:k7f3q2) and <doc:a1>, <doc:b2>.\n',
      '*In <doc:k7f3q2> it rains.*\n',
      '| a | b |\n|---|---|\n| <doc:k7f3q2> | x |\n',
    ]) {
      expect(md.serialize(md.parse(src).doc)).toBe(src);
    }
  });

  it('writes a document link made in the editor as [doc:id](doc:id), which every Markdown reads as a link', () => {
    expect(md.serialize(para('See ', schema.node('doc_link', { id: 'k7f3q2' }), '.'))).toBe('See [doc:k7f3q2](doc:k7f3q2).\n');
  });

  it('leaves what only looks like one as it is', () => {
    // Another case of the scheme, an address with more in it, or text that is not its address: links as before.
    for (const src of ['<Doc:k7f3q2>\n', '<doc:k7f3q2/x>\n', '<doc:>\n', '[doc:k7f3q2](doc:other)\n', '`<doc:k7f3q2>`\n', '[doc:k7f3q2](doc:k7f3q2 "a title")\n', '[*doc:k7f3q2*](doc:k7f3q2)\n']) {
      const doc = md.parse(src).doc;
      let found = false;
      doc.descendants((n) => { found ||= n.type.name === 'doc_link'; });
      expect(found, src).toBe(false);
      expect(md.serialize(doc)).toBe(src);
    }
  });

  it('knows the id a link names, and lets doc: through as a link’s address', () => {
    expect(documentIdOf('doc:k7f3q2')).toBe('k7f3q2');
    expect(documentIdOf('DOC:k7f3q2')).toBe('k7f3q2');
    for (const u of ['doc:', 'doc:a b', 'doc:../x', 'doc:k7f3q2#a#b', 'doc:k7f3q2#', 'https://x.test', 'k7f3q2']) expect(documentIdOf(u), u).toBeNull();
    // A heading in it, after its id.
    expect(documentIdOf('doc:k7f3q2#the-harbour')).toBe('k7f3q2');
    expect(documentLinkOf('doc:k7f3q2#the-harbour')).toEqual({ id: 'k7f3q2', anchor: 'the-harbour' });
    expect(documentLinkOf('doc:k7f3q2')).toEqual({ id: 'k7f3q2', anchor: null });
    expect(documentLinkOf('doc:k7f3q2#a b')).toBeNull();
    expect(safeUrl('doc:k7f3q2', 'link')).toBe('doc:k7f3q2');
    expect(safeUrl('doc:k7f3q2', 'image')).toBeNull();
    expect(safeUrl('doc:javascript:alert(1)', 'link')).toBeNull();
  });

  it('reads and writes back a link to a heading in a document, of either kind', () => {
    expect(inlines('See [doc:k7f3q2#the-harbour](doc:k7f3q2#the-harbour).\n')).toEqual([['text', 'See '], ['doc_link', 'k7f3q2'], ['text', '.']]);
    const node = md.parse('See [doc:k7f3q2#the-harbour](doc:k7f3q2#the-harbour).\n').doc.firstChild!.child(1);
    expect(node.attrs).toMatchObject({ id: 'k7f3q2', anchor: 'the-harbour', form: 'link' });
    for (const src of ['See [doc:k7f3q2#the-harbour](doc:k7f3q2#the-harbour).\n', '<doc:k7f3q2#the-harbour>\n', '[the quay](doc:k7f3q2#the-harbour)\n']) {
      expect(md.serialize(md.parse(src).doc)).toBe(src);
    }
    expect(md.serialize(para(schema.node('doc_link', { id: 'k7f3q2', anchor: 'the-harbour' })))).toBe('[doc:k7f3q2#the-harbour](doc:k7f3q2#the-harbour)\n');
  });
});
