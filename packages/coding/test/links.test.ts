import { describe, expect, it } from 'vitest';
import { Schema, type Node } from 'prosemirror-model';
import { codeLinksIn, linkRemoval, textWithout } from '../src/links.js';

const schema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: { group: 'block', content: 'inline*' },
    heading: { group: 'block', content: 'inline*' },
    code_block: { group: 'block', content: 'text*', code: true },
    bullet_list: { group: 'block', content: 'list_item+' },
    list_item: { content: 'paragraph+' },
    text: { group: 'inline' },
    doc_link: { group: 'inline', inline: true, atom: true, attrs: { id: { default: '' }, anchor: { default: '' } } },
  },
  marks: {
    link: { attrs: { href: {} }, inclusive: false },
    em: {},
  },
});

/** A paragraph from Markdown-ish text: `[words](href)` a link, `*words*` emphasis inside one. */
function para(text: string, type = 'paragraph'): Node {
  const nodes: Node[] = [];
  for (const part of text.split(/(\[[^\]]*\]\([^)]*\))/)) {
    if (!part) continue;
    const m = /^\[([^\]]*)\]\(([^)]*)\)$/.exec(part);
    if (!m) {
      nodes.push(schema.text(part));
      continue;
    }
    const link = schema.marks.link.create({ href: m[2] });
    for (const bit of m[1]!.split(/(\*[^*]+\*)/)) {
      if (!bit) continue;
      const em = bit.startsWith('*');
      nodes.push(schema.text(em ? bit.slice(1, -1) : bit, em ? [link, schema.marks.em.create()] : [link]));
    }
  }
  return schema.node(type, null, nodes);
}

const doc = (...blocks: Node[]) => schema.node('doc', null, blocks);
const maps: Record<string, string> = { 'doc:odkidese': 'dignity', 'doc:57zpmueb': 'inner world', 'doc:yt08vcri': 'daily routine' };
const linked = (href: string) => (maps[href] ? { label: maps[href]! } : null);
describe('links that stand for codes (0589)', () => {
  it('reads a line of one link, or several, as a line of links coding the paragraph above', () => {
    const d = doc(para('She went to the temple each morning.'), para('[dignity](doc:odkidese) '), para('[inner world](doc:57zpmueb), [daily routine](doc:yt08vcri)'));
    const blocks = codeLinksIn(d, linked);
    expect(blocks.map((b) => [b.alone, b.links.map((l) => l.link.label)])).toEqual([
      [true, ['dignity']],
      [true, ['inner world', 'daily routine']],
    ]);
    expect(d.textBetween(blocks[0]!.links[0]!.from, blocks[0]!.links[0]!.to)).toBe('dignity');
  });

  it('reads links in a paragraph’s text, at its end or after a sentence, as in it', () => {
    const d = doc(para('He looked away for some time. [inner world](doc:57zpmueb) Then he spoke again. [daily routine](doc:yt08vcri)'));
    const [block] = codeLinksIn(d, linked);
    expect(block!.alone).toBe(false);
    expect(block!.links.map((l) => l.link.label)).toEqual(['inner world', 'daily routine']);
  });

  it('leaves other links, headings, code, and a line with other links on it, as a line of links no longer', () => {
    const d = doc(
      para('[a page](doc:zzzzzzzz)'),
      para('[dignity](doc:odkidese)', 'heading'),
      schema.node('code_block', null, [schema.text('[dignity](doc:odkidese)')]),
      para('[dignity](doc:odkidese) [a page](https://example.org)'),
    );
    const blocks = codeLinksIn(d, linked);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]!.alone).toBe(false);
  });

  it('reads a link in a list as in its text, never a line of its own', () => {
    const d = doc(schema.node('bullet_list', null, [schema.node('list_item', null, [para('[dignity](doc:odkidese)')])]));
    expect(codeLinksIn(d, linked).map((b) => b.alone)).toEqual([false]);
  });

  it('reads a link drawn as one piece (<doc:…>) as one too', () => {
    const d = doc(para('Text.'), schema.node('paragraph', null, [schema.nodes.doc_link.create({ id: 'odkidese' })]));
    const [block] = codeLinksIn(d, linked);
    expect(block!.alone).toBe(true);
    expect(block!.links.map((l) => [l.href, l.link.label, l.to - l.from])).toEqual([['doc:odkidese', 'dignity', 1]]);
  });

  it('takes a link’s words split by emphasis as one link', () => {
    const d = doc(para('Text. [*inner* world](doc:57zpmueb)'));
    const [block] = codeLinksIn(d, linked);
    expect(block!.links).toHaveLength(1);
    expect(d.textBetween(block!.links[0]!.from, block!.links[0]!.to)).toBe('inner world');
  });

  it('takes out a line of one link whole; of several, the link and what is between it and the next', () => {
    const one = doc(para('Text.'), para('[dignity](doc:odkidese)'));
    const [b1] = codeLinksIn(one, linked);
    expect(linkRemoval(one, b1!, 0)).toEqual({ from: b1!.pos, to: b1!.pos + b1!.size });
    const several = doc(para('[inner world](doc:57zpmueb), [daily routine](doc:yt08vcri)'));
    const [b2] = codeLinksIn(several, linked);
    const cut = (i: number) => {
      const { from, to } = linkRemoval(several, b2!, i);
      return several.textBetween(1, from) + several.textBetween(to, several.content.size - 1);
    };
    expect(cut(0)).toBe('daily routine');
    expect(cut(1)).toBe('inner world');
  });

  it('takes a link out of a paragraph’s text with the spaces before it, or after it at the paragraph’s start', () => {
    const d = doc(para('He looked away. [inner world](doc:57zpmueb) Then he spoke.'), para('[dignity](doc:odkidese) She smiled.'), para('A word [daily routine](doc:yt08vcri)'));
    const blocks = codeLinksIn(d, linked);
    const text = (b: number) => textWithout(d, blocks[b]!, linkRemoval(d, blocks[b]!, 0));
    expect(text(0)).toBe('He looked away. Then he spoke.');
    expect(text(1)).toBe('She smiled.');
    expect(text(2)).toBe('A word');
  });
});
