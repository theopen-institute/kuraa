// Links that stand for codes (0589): a link a component says is a code's (`coding.links`: a Khaani concept map's), as
// notes brought in from Notion code a passage, by a link to the page that explains the code. Read here from a document's
// text; Coding marks each, to be made a code when asked, as a #tag (0584). No DOM and no state: which links are codes',
// where they are, and what goes when one is taken out of the text.
import type { Mark, Node } from 'prosemirror-model';
import type { CodeLink } from './contract.js';

/** A link that stands for a code: where its words are in the document, its address, and what it stands for. */
export interface CodeLinkAt {
  from: number;
  to: number;
  href: string;
  link: CodeLink;
}

/**
 * A paragraph (or other block of text) with links that stand for codes: where it is, its size, and those links in order.
 * `alone`: a paragraph at the document's top level of nothing else (spaces and commas aside), as a line of tags is: it
 * codes the paragraph above it. Otherwise the links are in a paragraph's text, after what they code.
 */
export interface CodeLinkBlock {
  pos: number;
  size: number;
  alone: boolean;
  links: CodeLinkAt[];
}

/** What may stand between links on a line of nothing but links. */
const BETWEEN = /^[\s,;·|]*$/u;

const linkMark = (marks: readonly Mark[]) => marks.find((m) => m.type.name === 'link' && typeof m.attrs.href === 'string');

/**
 * The document's blocks of text with links that stand for codes, in order (`linked` says which do; headings and code
 * left out): links with words (`[words](doc:…)`), and those drawn as one piece (`<doc:…>`). A link's words split by
 * other marks (`[*her* words](doc:…)`) are one link.
 */
export function codeLinksIn(doc: Node, linked: (href: string) => CodeLink | null): CodeLinkBlock[] {
  const blocks: CodeLinkBlock[] = [];
  doc.descendants((node, pos, parent) => {
    if (!node.isTextblock) return true;
    if (node.type.spec.code || node.type.name === 'heading') return false;
    const links: CodeLinkAt[] = [];
    let other = '';
    let last: { mark: Mark; at: CodeLinkAt } | null = null;
    node.forEach((child, offset) => {
      const from = pos + 1 + offset;
      const to = from + child.nodeSize;
      const mark = child.isText ? linkMark(child.marks) : undefined;
      if (mark && last && last.mark.eq(mark) && last.at.to === from) {
        last.at.to = to;
        return;
      }
      // A link drawn as one piece (`<doc:k7f3q2>`, a format's `doc_link`): its address from its id, a heading's after it.
      const piece = child.type.name === 'doc_link' && child.attrs.id ? `doc:${String(child.attrs.id)}${child.attrs.anchor ? `#${String(child.attrs.anchor)}` : ''}` : null;
      const href = mark ? String(mark.attrs.href) : piece;
      const link = href ? linked(href) : null;
      if (href && link) {
        const at = { from, to, href, link };
        last = mark ? { mark, at } : null;
        links.push(at);
        return;
      }
      last = null;
      other += child.isText ? child.text ?? '' : '￼';
    });
    if (links.length) blocks.push({ pos, size: node.nodeSize, alone: parent === doc && node.type.name === 'paragraph' && BETWEEN.test(other), links });
    return false;
  });
  return blocks;
}

/**
 * What goes when a block's link (its `i`th) is taken out of the text, as one range: the block itself where the link was
 * all it had; on a line of several, the link with what is after it up to the next (the last, from the end of the one
 * before); in a paragraph's text, the link with the spaces before it (or, at the paragraph's start, after it), so the
 * words around it are as they would have been written without it.
 */
export function linkRemoval(doc: Node, block: CodeLinkBlock, i: number): { from: number; to: number } {
  const link = block.links[i]!;
  if (block.alone) {
    if (block.links.length === 1) return { from: block.pos, to: block.pos + block.size };
    if (i < block.links.length - 1) return { from: link.from, to: block.links[i + 1]!.from };
    return { from: block.links[i - 1]!.to, to: link.to };
  }
  const start = block.pos + 1;
  const end = block.pos + block.size - 1;
  const space = (at: number) => /\s/u.test(doc.textBetween(at, at + 1, '￼', '￼'));
  let { from, to } = link;
  if (from > start && space(from - 1)) {
    while (from > start && space(from - 1)) from--;
  } else if (from === start) {
    while (to < end && space(to)) to++;
  }
  return { from, to };
}

/** The text of a block as it will be once a link is taken out of it (`linkRemoval`): the passage's words, coded. */
export function textWithout(doc: Node, block: CodeLinkBlock, gone: { from: number; to: number }): string {
  const start = block.pos + 1;
  const end = block.pos + block.size - 1;
  return `${doc.textBetween(start, Math.max(start, gone.from), ' ')}${doc.textBetween(Math.min(end, gone.to), end, ' ')}`;
}
