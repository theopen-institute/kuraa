// A linked notebook's typed text written back from its document (decision 0252, step
// 5): the document's body read as the notebook's paragraphs, and what changed since
// the text was last in step made edits of the notebook's characters, by their ids.
//
// - The body is read by a Markdown reader (mdast's, with GFM's tables, struck words,
//   task lists and footnotes: the reader the editor's own format builds on, 0519), as
//   bringing a notebook in writes it (the reMarkable component's notebook.ts): pages
//   between rules (`---` between blank lines), a paragraph a block or a list's item, in
//   its style (`# ` a heading, a paragraph all `**…**` bold, `- ` a bullet, an item
//   within one a bullet within, `- [ ] ` / `- [x] ` a checkbox, `1. ` numbered, else
//   plain), Markdown's escapes undone; its drawings (images in the document's own
//   folder) are the notebook's and skipped. What a notebook cannot hold (words in
//   italics, bold or struck through within a line, a link, code, math, a citation,
//   HTML, a table, a quotation, another image, a footnote, a heading below the first, a
//   rule) is said, and nothing is sent until it is taken out. What Pandoc reads as marks
//   and CommonMark as words (math, a citation, `~sub~` and `^super^`, `[words]{.class}`,
//   a note `^[…]`, a reference to a link not defined) is looked for in the words as
//   written, their escapes left out.
// - A paragraph is matched with the text last in step by its style and words (the
//   merge's own matching: hunksBy), then a changed one character by character, so
//   that every character not changed keeps its id there, and the handwriting hung
//   from it stays where it is. Empty paragraphs, which the document does not show,
//   are let be (0392: but for the text typed in the Devices view, which shows them). A
//   paragraph added goes in after the one before it (its newline first, so that the
//   paragraphs around keep their own; after the words typed at its end, if any); one
//   taken away goes with the newline before it, which keeps its style (the first, with
//   the newline after it, its style given to what is first now), so that the next
//   keeps its own.
import type { Nodes, Paragraph as MdParagraph, PhrasingContent, Root, RootContent } from 'mdast';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { gfmFootnoteFromMarkdown } from 'mdast-util-gfm-footnote';
import { gfmStrikethroughFromMarkdown } from 'mdast-util-gfm-strikethrough';
import { gfmTableFromMarkdown } from 'mdast-util-gfm-table';
import { gfmTaskListItemFromMarkdown } from 'mdast-util-gfm-task-list-item';
import { gfmFootnote } from 'micromark-extension-gfm-footnote';
import { gfmStrikethrough } from 'micromark-extension-gfm-strikethrough';
import { gfmTable } from 'micromark-extension-gfm-table';
import { gfmTaskListItem } from 'micromark-extension-gfm-task-list-item';
import { hunksBy } from '@kuraa-writer/feature-kit/workspace';

export type Style = 'plain' | 'heading' | 'bold' | 'bullet' | 'bullet2' | 'check' | 'checked' | 'numbered';
export interface Paragraph { style: Style; text: string }
/** Typed text edited, as a device's `PageTextEdit` takes it (run contract 2.1). */
export interface TextEdit { inserts: { after: string | null; text: string }[]; deletes: string[]; styles: { paragraph: string; style: Style }[] }

/** What a notebook cannot hold, in the words the person is shown (`It holds …, which a notebook cannot`). */
const WITHIN = 'words in italics, bold or code within a line';
const STRUCK = 'words struck through, raised or lowered';
const LINK = 'a link or a footnote';
const IMAGE = 'an image of its own';
const MATH = 'math';
const CITATION = 'a citation';
const STYLED = 'words styled within a line';
const HTML = 'HTML';
const TABLE = 'a table';
const QUOTATION = 'a quotation';
const CODE = 'code';
const HEADING = 'a heading below the first level';
const RULE = 'a page added or a rule';

/** The reader: CommonMark, with GFM's tables, struck words (`~~`: one `~` is Pandoc's lowered), task lists and footnotes. */
const READER = {
  extensions: [gfmTable(), gfmStrikethrough({ singleTilde: false }), gfmTaskListItem(), gfmFootnote()],
  mdastExtensions: [gfmTableFromMarkdown(), gfmStrikethroughFromMarkdown(), gfmTaskListItemFromMarkdown(), gfmFootnoteFromMarkdown()],
};

/**
 * What words as written hold that CommonMark reads as words and Pandoc as marks, in words; null where none. Their
 * escapes left out first: an escaped mark is the mark's character.
 */
function wordsCannot(written: string): string | null {
  const plain = written.replace(/\\./g, '');
  if (/~[^\s~]+~|\^[^\s^[]+\^/.test(plain)) return STRUCK;
  // A link by a reference not defined (`[a][b]`, `[a][]`), a footnote not defined, a note in the line (`^[…]`).
  if (/\]\[|\[\^|\^\[/.test(plain)) return LINK;
  if (/!\[/.test(plain)) return IMAGE;
  if (/\$\$|\$[^\s$](?:[^$]*[^\s$])?\$(?!\d)/.test(plain)) return MATH;
  if (/\[(?:[^\]]*[\s;])?-?@[\w{]/.test(plain)) return CITATION;
  // A span's attributes: a class (`[words]{.red}`, 0439), a language.
  if (/\]\{/.test(plain)) return STYLED;
  // A character by its name or number: the reader makes it the character, as HTML does.
  if (/&(#\d+|#x[\da-fA-F]+|[A-Za-z]\w*);/.test(plain)) return HTML;
  return null;
}

/** What is read: the text the reader read (its nodes' offsets are into it), the drawings' folder, and what cannot be held. */
interface Reading {
  source: string;
  files: string;
  why: Set<string>;
}

const written = (r: Reading, n: Nodes) => r.source.slice(n.position?.start.offset ?? 0, n.position?.end.offset ?? 0);
const parse = (text: string): Root => fromMarkdown(text, READER);

/** Whether an image is one of its drawings: in the document's own folder (its path as written, or as an address). */
function drawing(r: Reading, url: string): boolean {
  let path = url;
  try {
    path = decodeURI(url);
  } catch { /* as it is */ }
  return path.startsWith(`${r.files}/`);
}

/** A paragraph's words, one line (its line breaks spaces), what a notebook cannot hold in it said; its drawings skipped. */
function wordsOf(r: Reading, nodes: PhrasingContent[]): string {
  let out = '';
  let afterDrawing = false;
  for (const n of nodes) {
    const drew = afterDrawing;
    afterDrawing = false;
    switch (n.type) {
      case 'text': {
        // A drawing's attributes (`{width=40%}`), as bringing it in writes them: the drawing's.
        const value = drew ? n.value.replace(/^\{[^}\n]*\}/, '') : n.value;
        const more = wordsCannot(written(r, n));
        if (more) r.why.add(more);
        out += value;
        break;
      }
      case 'break':
        out += ' ';
        break;
      case 'image':
        if (drawing(r, n.url)) afterDrawing = true;
        else r.why.add(IMAGE);
        break;
      case 'imageReference':
        r.why.add(IMAGE);
        break;
      case 'emphasis':
      case 'strong':
      case 'inlineCode':
        r.why.add(WITHIN);
        break;
      case 'delete':
        r.why.add(STRUCK);
        break;
      case 'link':
      case 'linkReference':
      case 'footnoteReference':
        r.why.add(LINK);
        break;
      case 'html':
        r.why.add(HTML);
        break;
      default:
        break;
    }
  }
  return out.replace(/[ \t]*\n[ \t]*/g, ' ').trim();
}

/** A paragraph as the notebook's: bold where it is bold whole (`**…**`), else plain; none where it holds only drawings. */
function paragraphOf(r: Reading, p: MdParagraph): Paragraph | null {
  const source = written(r, p);
  if (/^[ \t]*\|/m.test(source)) {
    r.why.add(TABLE);
    return null;
  }
  const only = p.children.length === 1 ? p.children[0]! : null;
  if (only?.type === 'strong') {
    const text = wordsOf(r, only.children);
    return text ? { style: 'bold', text } : null;
  }
  // Bold whole as bringing it in writes it, though the reader reads no bold there (`** words**`: its words' own spaces).
  const bold = /^\*\*(.+)\*\*$/.exec(source.trim());
  if (bold && !bold[1]!.includes('**')) {
    const inner: Reading = { ...r, source: bold[1]! };
    const [one, ...more] = parse(inner.source).children;
    if (one?.type === 'paragraph' && !more.length) {
      const text = wordsOf(inner, one.children);
      return text ? { style: 'bold', text } : null;
    }
  }
  const text = wordsOf(r, p.children);
  return text ? { style: 'plain', text } : null;
}

/** Blocks read into a page's paragraphs; `within`, how deep in a list they are. */
function readBlocks(r: Reading, nodes: RootContent[], page: Paragraph[], within = 0): void {
  for (const n of nodes) {
    switch (n.type) {
      case 'paragraph': {
        const p = paragraphOf(r, n);
        if (p) page.push(p);
        break;
      }
      case 'heading':
        if (n.depth > 1) r.why.add(HEADING);
        else {
          const text = wordsOf(r, n.children);
          if (text) page.push({ style: 'heading', text });
        }
        break;
      case 'list':
        for (const item of n.children) {
          // Within a list, a bullet within (a checkbox there not kept, as bringing it in writes none).
          const style: Style = within > 0 ? (n.ordered ? 'numbered' : 'bullet2')
            : item.checked === true ? 'checked' : item.checked === false ? 'check' : n.ordered ? 'numbered' : 'bullet';
          const [first, ...rest] = item.children;
          if (first?.type === 'paragraph') {
            const text = wordsOf(r, first.children);
            if (text) page.push({ style, text });
            readBlocks(r, rest, page, within + 1);
          } else readBlocks(r, item.children, page, within + 1);
        }
        break;
      case 'code': {
        // A bullet within on its own (after a paragraph, first on a page): `    - words`, which the reader reads as code.
        const fenced = /^[ \t]*(`{3,}|~{3,})/.test(written(r, n));
        if (!fenced && !n.lang && n.value.split('\n').every((l) => /^[-*+] /.test(l))) {
          const inner: Reading = { ...r, source: n.value };
          const read = parse(inner.source);
          if (read.children.every((c) => c.type === 'list')) {
            readBlocks(inner, read.children, page, within + 1);
            break;
          }
        }
        r.why.add(CODE);
        break;
      }
      case 'blockquote':
        r.why.add(QUOTATION);
        break;
      case 'table':
        r.why.add(TABLE);
        break;
      case 'html':
        r.why.add(HTML);
        break;
      case 'definition':
      case 'footnoteDefinition':
        r.why.add(LINK);
        break;
      case 'thematicBreak':
        r.why.add(RULE);
        break;
      default:
        break;
    }
  }
}

/**
 * The document's body as the notebook's pages of paragraphs (the pages that have something on them, in order), skipping
 * its drawings (images in `files`, the document's own folder); or what a notebook cannot hold, in words.
 */
export function readBody(body: string, files: string): { pages: Paragraph[][] } | { cannot: string[] } {
  const r: Reading = { source: body.replace(/\r\n?/g, '\n'), files, why: new Set() };
  const lines = r.source.split('\n');
  const blank = (i: number) => i >= 0 && lines[i] !== undefined && lines[i]!.trim() === '';
  /**
   * A page's end: a rule (`---`) at the top, between blank lines, as bringing a notebook in writes it. Its line `at`
   * (from 1): the line before it blank, and not the first; the one after it blank, and not the last.
   */
  const pageEnd = (n: RootContent) => {
    if (n.type !== 'thematicBreak') return false;
    const at = n.position?.start.line ?? 0;
    return /^---[ \t]*$/.test(lines[at - 1] ?? '') && blank(at - 2) && at - 3 >= 0 && blank(at) && lines[at + 1] !== undefined;
  };
  const pages: Paragraph[][] = [[]];
  let blocks: RootContent[] = [];
  const flush = () => {
    readBlocks(r, blocks, pages[pages.length - 1]!);
    blocks = [];
  };
  for (const n of parse(r.source).children) {
    if (pageEnd(n)) {
      flush();
      pages.push([]);
    } else blocks.push(n);
  }
  flush();
  return r.why.size ? { cannot: [...r.why] } : { pages };
}


/** A page's text as last in step: its characters with their ids, and its paragraphs' styles (one a paragraph, in order). */
export interface Base { chars: string; ids: string[]; styles: Style[] }

/**
 * The edit that makes a page's text (as last in step) say these paragraphs; null where it says them already. Empty
 * paragraphs are let be, as a document does not show them; with `empties` (the page's text typed in the Devices view,
 * 0392, which shows them) they are paragraphs as any other.
 */
export function textEdit(base: Base, want: Paragraph[], { empties = false } = {}): TextEdit | null {
  // The page's paragraphs: where each starts and ends in its characters, and the newline after it (-1: none).
  const paras: { start: number; end: number; style: Style; text: string }[] = [];
  let start = 0;
  for (let i = 0; i <= base.chars.length; i++) {
    if (i < base.chars.length && base.chars[i] !== '\n') continue;
    // The text's end after its last newline: no paragraph.
    if (i === base.chars.length && start === i && i > 0) break;
    paras.push({ start, end: i, style: base.styles[paras.length] ?? 'plain', text: base.chars.slice(start, i) });
    start = i + 1;
  }
  /** The newline before a paragraph (its style's key): `0:0` for the first. */
  const keyOf = (p: { start: number }) => (p.start > 0 ? base.ids[p.start - 1]! : '0:0');
  /** The id of a paragraph's last character, or (empty) of the newline before it; null: the text's start. */
  const lastOf = (p: { start: number; end: number }) => (p.end > p.start ? base.ids[p.end - 1]! : p.start > 0 ? base.ids[p.start - 1]! : null);

  const shown = empties ? paras : paras.filter((p) => p.text.trim() !== '');
  const key = (p: Paragraph) => `${p.style}\u0000${p.text}`;
  const inserts: TextEdit['inserts'] = [];
  const deletes: string[] = [];
  const styles: TextEdit['styles'] = [];
  /**
   * A changed paragraph's last character now, where words were typed after its last one (or into it, empty): the last
   * of them. What is added after the paragraph goes after it, not before it (two inserts after one character: the
   * later goes first).
   */
  const endsNow = new Map<number, string>();

  for (const h of hunksBy(shown.map(key), want.map(key))) {
    const [bs, bl] = h.base;
    const [ws, wl] = h.other;
    const pairs = Math.min(bl, wl);
    // Changed paragraphs: character by character.
    for (let k = 0; k < pairs; k++) {
      const b = shown[bs + k]!;
      const w = want[ws + k]!;
      if (b.style !== w.style) styles.push({ paragraph: keyOf(b), style: w.style });
      const chars = [...b.text];
      // Compared by whole characters, an emoji one; the page has an id for each UTF-16 unit, an emoji two.
      const unit = (n: number) => b.start + chars.slice(0, n).join('').length;
      for (const c of hunksBy(chars, [...w.text])) {
        const [cs, cl] = c.base;
        const [xs, xl] = c.other;
        deletes.push(...base.ids.slice(unit(cs), unit(cs + cl)));
        if (!xl) continue;
        const after = cs > 0 ? base.ids[unit(cs) - 1]! : b.start > 0 ? base.ids[b.start - 1]! : null;
        const text = [...w.text].slice(xs, xs + xl).join('');
        if (after === lastOf(b)) endsNow.set(b.start, `new:${inserts.length}:${text.length - 1}`);
        inserts.push({ after, text });
      }
    }
    // Paragraphs taken away: their words and the newline after them (the last: the newline before it).
    // The newline before it, which keeps its style, so that the next keeps its own; the first's, the newline after it,
    // and its style (the text's start's) then the style of what is first now.
    for (let k = pairs; k < bl; k++) {
      const b = shown[bs + k]!;
      for (let j = b.start; j < b.end; j++) deletes.push(base.ids[j]!);
      if (b.start > 0) deletes.push(base.ids[b.start - 1]!);
      else if (b.end < base.chars.length) {
        deletes.push(base.ids[b.end]!);
        if (want[0]) styles.push({ paragraph: '0:0', style: want[0].style });
      }
    }
    // Paragraphs added: after the paragraph before them, each its newline first.
    if (wl > pairs) {
      const added = want.slice(ws + pairs, ws + wl);
      const before = pairs > 0 ? shown[bs + pairs - 1] : shown[bs - 1] ?? null;
      const n = inserts.length;
      if (before) {
        inserts.push({ after: endsNow.get(before.start) ?? lastOf(before), text: added.map((p) => `\n${p.text}`).join('') });
        let at = 0;
        for (const p of added) {
          styles.push({ paragraph: `new:${n}:${at}`, style: p.style });
          at += 1 + p.text.length;
        }
      } else {
        // At the text's start: each its words, then its newline; the first takes the start's style, and the
        // paragraph that was first keeps its own by the last newline added.
        inserts.push({ after: null, text: added.map((p) => `${p.text}\n`).join('') });
        styles.push({ paragraph: '0:0', style: added[0]!.style });
        let at = 0;
        added.forEach((p, i) => {
          at += p.text.length;
          const next = added[i + 1]?.style ?? paras[0]?.style ?? 'plain';
          styles.push({ paragraph: `new:${n}:${at}`, style: next });
          at += 1;
        });
      }
    }
  }
  return inserts.length || deletes.length || styles.length ? { inserts, deletes, styles } : null;
}
