// What a document numbers, numbered as it is written (0501): a labelled figure's and table's caption shown under it,
// "Figure 1: The harbour"; a labelled equation's number beside it; references to them, `@fig-harbour`, drawn as what
// they refer to by the citation chips (citations.ts), drawn again here as the numbers change. Nothing is written: the
// numbers are the page's, as the renders' are theirs.
import type { Node as PMNode } from 'prosemirror-model';
import { Plugin, PluginKey } from 'prosemirror-state';
import { Decoration, DecorationSet } from 'prosemirror-view';
import { readCitation } from '../citations.js';
import { CAPTIONED, crossrefKind, crossrefNumber, crossrefsOf, crossrefWordsOf, tableCaption } from '../crossrefs.js';
import { madeKind } from '../divs.js';
import { LISTED, madeSignature } from './made.js';

/** A caption line: the number in bold, then the caption. */
function captionLine(said: string, caption: string, testid: string, delim = ''): HTMLElement {
  const line = document.createElement('span');
  line.className = 'format-pandoc-crossref-caption';
  line.contentEditable = 'false';
  line.dataset.testid = testid;
  const n = document.createElement('span');
  n.className = 'format-pandoc-crossref-number';
  n.textContent = caption ? `${said}${delim}` : said;
  line.append(n);
  if (caption) line.append(` ${caption}`);
  return line;
}

/** The decorations for a document's numbers. */
function decorate(doc: PMNode): DecorationSet {
  const refs = crossrefsOf(doc);
  const { title, delim } = crossrefWordsOf(doc);
  const decos: Decoration[] = [];
  for (const r of refs.values()) {
    const node = doc.nodeAt(r.pos);
    if (!node) continue;
    const said = r.sub ? `(${r.number.slice(-1)})` : `${title(r.kind)} ${crossrefNumber(r)}`;
    if (r.kind === 'fig' && node.type.name === 'image') {
      const key = `fig:${r.id}:${said}${delim}${r.caption}`;
      decos.push(Decoration.widget(r.pos + node.nodeSize, () => captionLine(said, r.caption, `crossref-caption:${r.id}`, delim), { side: 1, key, ignoreSelection: true }));
    } else if (r.kind === 'tbl' && node.type.name === 'table') {
      const at = node.attrs.captionBefore ? r.pos : r.pos + node.nodeSize;
      decos.push(Decoration.widget(at, () => captionLine(said, r.caption, `crossref-caption:${r.id}`, delim), { side: node.attrs.captionBefore ? -1 : 1, key: `tbl:${r.id}:${said}${delim}${r.caption}`, ignoreSelection: true }));
    } else if (r.kind === 'lst' && node.type.name === 'code_block') {
      // Over its code, as Quarto puts it (1157).
      decos.push(Decoration.widget(r.pos, () => captionLine(said, r.caption, `crossref-caption:${r.id}`, delim), { side: -1, key: `lst:${r.id}:${said}${delim}${r.caption}`, ignoreSelection: true }));
    } else if (r.kind === 'eq') {
      decos.push(Decoration.node(r.pos, r.pos + node.nodeSize, { class: 'format-pandoc-numbered', style: `--format-pandoc-number: "(${r.number})"`, 'data-testid': `crossref-equation:${r.id}` }));
    } else if (node.type.name === 'fenced_div' && CAPTIONED.has(r.kind)) {
      // A figure's, table's or listing's div: its last paragraph is its caption, numbered before it.
      const last = node.lastChild;
      if (last?.type.name !== 'paragraph') continue;
      const lastPos = r.pos + node.nodeSize - 1 - last.nodeSize;
      decos.push(Decoration.node(lastPos, lastPos + last.nodeSize, { class: 'format-pandoc-div-caption', 'data-crossref': `${said}${delim}` }));
    } else if (node.type.name === 'fenced_div') {
      // A theorem and its kin (0498): its view (blockdivs.ts) draws its number, told of it here, so drawn again as it changes.
      decos.push(Decoration.node(r.pos, r.pos + node.nodeSize, { 'data-crossref': said }));
    }
  }
  doc.descendants((node, pos) => {
    const name = node.type.name;
    // References, contents and lists where they are written (0499): their view told what its list depends on, so drawn
    // again as that changes.
    if (name === 'fenced_div') {
      const made = madeKind(String(node.attrs.attrs));
      if (made && LISTED.includes(made)) decos.push(Decoration.node(pos, pos + node.nodeSize, { 'data-made-of': madeSignature(doc, made, pos) }));
    }
    // Captioned tables without a label: their caption shown all the same, unnumbered.
    if (name === 'table') {
      const { text, id } = tableCaption(String(node.attrs.caption ?? ''));
      if (text && !(id && refs.has(id))) {
        const at = node.attrs.captionBefore ? pos : pos + node.nodeSize;
        decos.push(Decoration.widget(at, () => captionLine(text, '', 'table-caption'), { side: node.attrs.captionBefore ? -1 : 1, key: `tblcap:${text}`, ignoreSelection: true }));
      }
      return false;
    }
    // References: each chip told what it says now (an attribute, which ProseMirror compares), so it is drawn again
    // as the numbers change.
    if (name === 'citation') {
      const c = readCitation(String(node.attrs.text));
      if (c?.items.some((it) => crossrefKind(it.key))) {
        decos.push(Decoration.node(pos, pos + node.nodeSize, { 'data-crossref': c.items.map((it) => { const r = refs.get(it.key); return r ? `${r.prefix} ${r.number || r.caption}` : '?'; }).join(',') }));
      }
      return false;
    }
    return node.isBlock && !node.type.spec.code;
  });
  return DecorationSet.create(doc, decos);
}

const key = new PluginKey<DecorationSet>('crossrefs');

/** The document's numbers drawn, read again as it changes. */
export function crossrefPlugin(): Plugin {
  return new Plugin<DecorationSet>({
    key,
    state: {
      init: (_, state) => decorate(state.doc),
      apply: (tr, old, _prev, state) => (tr.docChanged ? decorate(state.doc) : old),
    },
    props: { decorations: (state) => key.getState(state) },
  });
}
