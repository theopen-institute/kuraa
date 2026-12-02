// A reMarkable notebook as a document (decision 0181, step 5): its typed text as
// Markdown, each paragraph in its style, and its handwriting as drawings placed
// after the paragraph each is anchored to.
//
// - Typed text: a page's text is one CRDT sequence of runs; a paragraph's style
//   is kept by the character just before it (the newline ending the paragraph
//   before; the first paragraph's, by the sequence's start, `0:0`). Styles, as the
//   owner's notebook showed them and rmscene names them: 1 plain, 2 heading, 3
//   bold, 4 a bullet, 5 a bullet within one, 6 a checkbox, 7 one ticked, 10 a
//   numbered item (the owner: "Heading + numbered list"). Any other is a plain
//   paragraph, so nothing typed is lost. Inline formats (numbers among the runs)
//   are not yet known, and are left out.
// - Handwriting: on a page with typed text, ink is in groups anchored to a
//   character of it (the end, written after it); the groups anchored to one
//   character are one drawing, each where it was, after the paragraph holding
//   it (0233). Ink not anchored (a page with no typed text) is one drawing after
//   the page's text.
// - Pages: one after another, a rule between.
import { crdtKey } from 'rmapi-js';
import { strokesOf, svgOf, type Stroke } from './ink.js';
import type { NotebookBlock } from '@kuraa/run-kit';
import type { RmScene as Scene } from './folder.js';

/** The end of a text, as an anchor names it. */
const END = '0:281474976710655';

/** A paragraph's style, by the number the tablet keeps (any other: plain). */
const STYLE: Record<number, Exclude<NotebookBlock, { kind: 'drawing' }>['style']> = {
  1: 'plain', 2: 'heading', 3: 'bold', 4: 'bullet', 5: 'bullet2', 6: 'check', 7: 'checked', 10: 'numbered',
};
/** A paragraph as Markdown, by its style. */
const MARKDOWN: Record<string, (text: string, n: number) => string> = {
  heading: (t) => `# ${t}`,
  bold: (t) => `**${t}**`,
  bullet: (t) => `- ${t}`,
  bullet2: (t) => `    - ${t}`,
  check: (t) => `- [ ] ${t}`,
  checked: (t) => `- [x] ${t}`,
  numbered: (t, n) => `${n}. ${t}`,
};
/** Styles whose paragraphs are items of a list: written one under another, with no blank line between. */
const LISTED = new Set(['bullet', 'bullet2', 'check', 'checked', 'numbered']);

/** Typed text as Markdown reads it literally: its marks escaped, and a line's opening that would begin a block. */
export function escaped(text: string): string {
  return text
    .replace(/([\\`*_[\]<>{}|~])/g, '\\$1')
    .replace(/^(\s*)([#>+-])(\s)/, '$1\\$2$3')
    // A number's mark escaped, not the number: Markdown escapes no digit.
    .replace(/^(\s*)(\d+)([.)])(\s)/, '$1$2\\$3$4');
}

/** One file of a notebook's drawings, its name in the document's own folder. */
export interface NotebookFile { name: string; bytes: Uint8Array; type: string }

/** A block, and a drawing's place among the page's (its name's `k`). */
type Placed = Exclude<NotebookBlock, { kind: 'drawing' }> | (Extract<NotebookBlock, { kind: 'drawing' }> & { k: number });

/** One page's blocks: its paragraphs in order, each followed by the drawings anchored in it; the rest of the ink after. */
function pageBlocks(scene: Scene): Placed[] {
  // Paragraphs, each with its style, and which paragraph each character is in.
  const text = scene.text();
  const paragraphs: { text: string; style: number; drawings: Placed[] }[] = [];
  const paragraphOf = new Map<string, number>();
  if (text) {
    let current = '';
    let startedBy = '0:0';
    for (const item of text.items) {
      if (typeof item.value !== 'string' || item.deletedLength) continue;
      let k = 0;
      for (const ch of item.value) {
        const id = crdtKey({ authorId: item.itemId.authorId, counter: item.itemId.counter + k });
        paragraphOf.set(id, paragraphs.length);
        if (ch === '\n') {
          paragraphs.push({ text: current, style: text.styles.get(startedBy)?.value ?? 1, drawings: [] });
          current = '';
          startedBy = id;
        } else current += ch;
        k += ch.length;
      }
    }
    if (current) paragraphs.push({ text: current, style: text.styles.get(startedBy)?.value ?? 1, drawings: [] });
  }
  // Drawings: each anchored group after its paragraph; the rest of the ink after the page's text.
  // The tablet makes a new group as you write on (a word added at the end of a line
  // written earlier is in a group of its own), so groups anchored to one character
  // are one drawing, each where it was: their points made relative to the same
  // origin (0233).
  const anchorOf = new Map<string, { id: string; originX: number }>();
  for (const b of scene.blocks) {
    const n = b as { type: string; nodeId?: Parameters<typeof crdtKey>[0]; anchor?: { id: { value: Parameters<typeof crdtKey>[0] }; originX?: { value: number } } };
    if (n.type === 'treeNode' && n.nodeId && n.anchor) anchorOf.set(crdtKey(n.nodeId), { id: crdtKey(n.anchor.id.value), originX: n.anchor.originX?.value ?? 0 });
  }
  const groups = new Map<string, Stroke[]>();
  for (const s of strokesOf(scene.blocks)) {
    const anchor = s.anchored && s.group ? anchorOf.get(s.group) : undefined;
    const key = anchor ? `@${anchor.id}` : '';
    const placed = anchor?.originX ? { ...s, points: s.points.map((p) => ({ ...p, x: p.x + anchor.originX })) } : s;
    groups.set(key, [...(groups.get(key) ?? []), placed]);
  }
  const after: Placed[] = [];
  // Where the page's typed text is, in a stroke's units (x from the page's middle), as its scene says (else where it
  // is on most pages: the middle two thirds). Each drawing spans it, as the typed text here spans the page's width, so
  // ink stays where it was across the page: in the middle, at the right, under the text's start. Ink past the text's
  // edges widens the drawing, and the whole is then shown a little smaller.
  const pageWidth = scene.paperSize?.[0] ?? 1404;
  const typed = scene.text();
  const x0 = typed?.posX ?? -pageWidth / 3;
  const across = { x0, x1: x0 + (typed?.width || (pageWidth * 2) / 3) };
  let k = 0;
  for (const [key, set] of groups) {
    const drawing: Placed = { kind: 'drawing', svg: svgOf(set, across), share: 100, k: ++k };
    const anchor = key ? key.slice(1) : undefined;
    const at = anchor && anchor !== END ? paragraphOf.get(anchor) : undefined;
    if (at !== undefined && paragraphs[at]) paragraphs[at]!.drawings.push(drawing);
    else after.push(drawing);
  }
  // Numbered items counted from one in each list.
  const out: Placed[] = [];
  let number = 0;
  for (const p of paragraphs) {
    const style = STYLE[p.style] ?? 'plain';
    const listed = LISTED.has(style) && p.text.trim() !== '';
    number = style === 'numbered' && listed ? number + 1 : 0;
    out.push({ kind: 'text', style, text: p.text, ...(style === 'numbered' && listed ? { number } : {}) });
    out.push(...p.drawings);
  }
  return [...out, ...after];
}

/** A notebook's pages (in order; a page with no page file, none) as blocks: as the Devices view shows it. */
export function notebookBlocks(pages: (Scene | null)[]): NotebookBlock[][] {
  return pages.map((scene) => (scene ? pageBlocks(scene).map((b): NotebookBlock => (b.kind === 'drawing' ? { kind: b.kind, svg: b.svg, share: b.share } : b)) : []));
}

/**
 * A notebook's pages (in order, those with a page file) as Markdown and its drawings: each drawing named
 * `page-<n>-<k>.svg`, written in the Markdown as `filesDir` and its name.
 */
export function notebookMarkdown(pages: (Scene | null)[], filesDir: string): { markdown: string; files: NotebookFile[] } {
  const files: NotebookFile[] = [];
  const parts: string[] = [];
  pages.forEach((scene, i) => {
    if (!scene) return;
    const blocks = pageBlocks(scene);
    // Written out: a list's items one under another.
    let out = '';
    const named: NotebookFile[] = [];
    blocks.forEach((b, j) => {
      if (b.kind === 'drawing') {
        const name = `page-${i + 1}-${b.k}.svg`;
        named.push({ name, bytes: new TextEncoder().encode(b.svg), type: 'image/svg+xml' });
        // Not a figure: with no text of its own (a figure's caption), its title saying what it is.
        out += `${out ? '\n\n' : ''}![](<${filesDir}/${name}> "Handwriting"){width=${b.share}%}`;
        return;
      }
      const listed = LISTED.has(b.style) && b.text.trim() !== '';
      const line = b.text.trim() === '' ? '' : (MARKDOWN[b.style] ?? ((t: string) => t))(escaped(b.text), b.number ?? 0);
      const prev = blocks[j - 1];
      const together = listed && prev?.kind === 'text' && LISTED.has(prev.style) && prev.text.trim() !== '';
      if (line) out += (out && !together ? '\n\n' : out ? '\n' : '') + line;
    });
    // A page's files in the order they are named.
    files.push(...named.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true })));
    if (out) parts.push(out);
  });
  return { markdown: parts.length ? `${parts.join('\n\n---\n\n')}\n` : '', files };
}
