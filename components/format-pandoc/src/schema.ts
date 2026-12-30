import type { MarkSpec, NodeSpec } from 'prosemirror-model';
import { attrValue, cssLength } from './attributes.js';
import { COPIED_ATTR, saidOf } from './copiedImage.js';
import { classesOf } from './looks.js';
import { DOC_SCHEME, documentIdOf } from '@kuraa-writer/format-kit';

// Schema fragments for Pandoc markdown. Exported as plain objects so that other
// document types (R Markdown) can compose them through createPandocType.

const codeText = (group: string, extra: Partial<NodeSpec> = {}): NodeSpec => ({
  content: 'text*',
  marks: '',
  group,
  code: true,
  defining: true,
  // A block of it is somewhere to put the cursor beside (prosemirror-gapcursor), as a table is: Enter in it is a new
  // line of its code, so without that there would be no way to write between two of them.
  ...(group === 'block' ? { createGapCursor: true } : {}),
  ...extra,
});

/** An ordered list's style (0522) as HTML's `<ol type>` numbers it, and back. */
const OL_TYPES: Record<string, string> = { 'lower-alpha': 'a', 'upper-alpha': 'A', 'lower-roman': 'i', 'upper-roman': 'I' };
const OL_STYLES: Record<string, string> = Object.fromEntries(Object.entries(OL_TYPES).map(([style, type]) => [type, style]));

export const pandocNodes: Record<string, NodeSpec> = {
  doc: { content: 'block+' },

  paragraph: {
    content: 'inline*',
    group: 'block',
    parseDOM: [{ tag: 'p' }],
    // Each block's direction its own text's (0274): a paragraph in Arabic runs right to left beside one in English.
    toDOM: () => ['p', { dir: 'auto' }, 0],
  },

  heading: {
    attrs: { level: { default: 1 }, attrs: { default: '' } },
    content: 'inline*',
    group: 'block',
    defining: true,
    parseDOM: [1, 2, 3, 4, 5, 6].map((level) => ({ tag: `h${level}`, attrs: { level } })),
    // Its classes drawn by (0439): `# Title {.text-center}` centred.
    toDOM: (node) => [`h${node.attrs.level}`, node.attrs.attrs ? { class: 'format-pandoc-heading', 'data-attrs': node.attrs.attrs, 'data-classes': classesOf(String(node.attrs.attrs)) || null, dir: 'auto' } : { dir: 'auto' }, 0],
  },

  blockquote: {
    content: 'block+',
    group: 'block',
    defining: true,
    parseDOM: [{ tag: 'blockquote' }],
    toDOM: () => ['blockquote', 0],
  },

  horizontal_rule: {
    group: 'block',
    parseDOM: [{ tag: 'hr' }],
    toDOM: () => ['hr'],
  },

  code_block: codeText('block', {
    attrs: { info: { default: '' }, fence: { default: '```' } },
    parseDOM: [{ tag: 'pre', preserveWhitespace: 'full' }],
    // Code runs left to right, whatever the text around it.
    toDOM: () => ['pre', { dir: 'ltr' }, ['code', 0]],
  }),

  front_matter: codeText('block', {
    // close: the line that ends it in the file, `---` or `...` (0136), written back as it was.
    attrs: { close: { default: '---' } },
    parseDOM: [{ tag: 'pre.format-pandoc-front-matter', preserveWhitespace: 'full' }],
    toDOM: () => ['pre', { class: 'format-pandoc-front-matter', dir: 'ltr' }, ['code', 0]],
  }),

  /** Tier 3: anything the parser does not recognise, kept verbatim. */
  raw_block: codeText('block', {
    parseDOM: [{ tag: 'pre.format-pandoc-raw-block', preserveWhitespace: 'full' }],
    toDOM: () => ['pre', { class: 'format-pandoc-raw-block', dir: 'ltr' }, ['code', 0]],
  }),

  math_display: codeText('block', {
    // attrs: its closing fence's attributes, `$$ {#eq-energy}`, as Quarto numbers an equation by (0501); '' for none.
    attrs: { attrs: { default: '' } },
    parseDOM: [{ tag: 'pre.format-pandoc-math-display', preserveWhitespace: 'full' }],
    toDOM: () => ['pre', { class: 'format-pandoc-math-display', dir: 'ltr' }, ['code', 0]],
  }),

  bullet_list: {
    attrs: { tight: { default: true }, bullet: { default: '-' } },
    content: 'list_item+',
    group: 'block',
    parseDOM: [{ tag: 'ul' }],
    toDOM: (node) => ['ul', { 'data-tight': node.attrs.tight ? 'true' : null }, 0],
  },

  // Numbered as its first item says (0522): its number, its style (`a)` lower-alpha, `iv.` lower-roman, `#.` default,
  // Pandoc's fancy_lists) and what follows each number (`.`, `)`, or `()` round it). Shown as HTML numbers them.
  ordered_list: {
    attrs: { order: { default: 1 }, tight: { default: true }, delim: { default: '.' }, style: { default: 'decimal' } },
    content: 'list_item+',
    group: 'block',
    parseDOM: [{ tag: 'ol', getAttrs: (dom) => ({ order: Number((dom as HTMLElement).getAttribute('start') ?? 1), style: OL_STYLES[(dom as HTMLElement).getAttribute('type') ?? ''] ?? 'decimal' }) }],
    toDOM: (node) => ['ol', { start: node.attrs.order === 1 ? null : node.attrs.order, type: OL_TYPES[node.attrs.style as string] ?? null, 'data-tight': node.attrs.tight ? 'true' : null }, 0],
  },

  list_item: {
    attrs: { checked: { default: null } },
    content: 'block+',
    defining: true,
    // A task pasted keeps its box: ours (`data-checked`), or a checkbox in it (GitHub's, a browser's).
    parseDOM: [{
      tag: 'li',
      getAttrs: (dom) => {
        const li = dom as HTMLElement;
        if (li.dataset.checked) return { checked: li.dataset.checked === 'true' };
        const box = li.querySelector(':scope > input[type=checkbox], :scope > p:first-child > input[type=checkbox]');
        return { checked: box ? box.hasAttribute('checked') || (box as HTMLInputElement).checked : null };
      },
    }],
    toDOM: (node) =>
      ['li', node.attrs.checked === null ? { dir: 'auto' } : { 'data-checked': String(node.attrs.checked), class: 'format-pandoc-task', dir: 'auto' }, 0],
  },

  footnote_def: {
    attrs: { label: { default: '1' } },
    content: 'block+',
    group: 'block',
    defining: true,
    parseDOM: [{ tag: 'aside.format-pandoc-footnote', getAttrs: (dom) => ({ label: (dom as HTMLElement).dataset.label ?? '1' }) }],
    toDOM: (node) => ['aside', { class: 'format-pandoc-footnote', 'data-label': node.attrs.label }, 0],
  },

  fenced_div: {
    attrs: { attrs: { default: '' }, fence: { default: 3 } },
    content: 'block+',
    group: 'block',
    defining: true,
    // The cursor can sit between two of them, or after one ending the document (prosemirror-gapcursor).
    createGapCursor: true,
    parseDOM: [{ tag: 'div.format-pandoc-div', getAttrs: (dom) => ({ attrs: (dom as HTMLElement).dataset.attrs ?? '' }) }],
    // Its classes drawn by (0439): `::: text-center`, `::: red-background`.
    toDOM: (node) => ['div', { class: 'format-pandoc-div', 'data-attrs': node.attrs.attrs, 'data-classes': classesOf(String(node.attrs.attrs)) || null }, 0],
  },

  definition_list: {
    content: '(dl_term dl_def+)+',
    group: 'block',
    parseDOM: [{ tag: 'dl' }],
    toDOM: () => ['dl', 0],
  },
  dl_term: { content: 'inline*', defining: true, parseDOM: [{ tag: 'dt' }], toDOM: () => ['dt', { dir: 'auto' }, 0] },
  dl_def: { attrs: { loose: { default: false } }, content: 'block+', defining: true, parseDOM: [{ tag: 'dd' }], toDOM: () => ['dd', 0] },

  // tableRole: what each is to prosemirror-tables, which edits them (0159).
  table: {
    // widths: a grid table's columns' widths as written (their dashes), kept for writing it again (0102); '' for a pipe table.
    attrs: { align: { default: '' }, caption: { default: '' }, captionBefore: { default: false }, widths: { default: '' } },
    content: 'table_row+',
    group: 'block',
    isolating: true,
    // No cursor between its rows or cells (prosemirror-gapcursor): only in a cell, or beside the table.
    allowGapCursor: false,
    tableRole: 'table',
    parseDOM: [{ tag: 'table' }],
    toDOM: (node) => {
      // A grid table's widths drawn as Pandoc makes them (0858): each column its share of the dashes, the table as wide
      // as they are of a line of 72 (Pandoc's columns), all of it at most.
      const widths = String(node.attrs.widths ?? '').split(' ').map(Number).filter((w) => w > 0);
      if (!widths.length) return ['table', ['tbody', 0]];
      const sum = widths.reduce((a, b) => a + b, 0);
      const cols = widths.map((w) => ['col', { style: `width: ${((w * 100) / sum).toFixed(2)}%` }] as const);
      return ['table', { class: 'format-pandoc-widths', style: `width: ${Math.min(100, (sum * 100) / 72).toFixed(1)}%` }, ['colgroup', ...cols], ['tbody', 0]];
    },
  },
  table_row: { content: 'table_cell+', allowGapCursor: false, tableRole: 'row', parseDOM: [{ tag: 'tr' }], toDOM: () => ['tr', 0] },
  table_cell: {
    // header: whether it is in the first row, which is the header (kept so by the editor). colspan and rowspan are
    // prosemirror-tables' and always 1: Pandoc's pipe tables, and the grid tables the editor holds, have no spans.
    attrs: { header: { default: false }, colspan: { default: 1 }, rowspan: { default: 1 } },
    content: 'inline*',
    isolating: true,
    tableRole: 'cell',
    parseDOM: [{ tag: 'td' }, { tag: 'th', attrs: { header: true } }],
    toDOM: (node) => [node.attrs.header ? 'th' : 'td', { dir: 'auto' }, 0],
  },

  text: { group: 'inline' },

  image: {
    inline: true,
    group: 'inline',
    draggable: true,
    // altSource: its description as the file has it, where that is more than its text (a caption's citations, math,
    // emphasis, links), written back as it stood until the image is described anew (0136); '' where the text says it all.
    attrs: { src: { default: '' }, alt: { default: '' }, title: { default: null }, attrs: { default: '' }, altSource: { default: '' } },
    parseDOM: [{
      tag: 'img[src]',
      getAttrs: (dom) => {
        const el = dom as HTMLElement;
        const src = el.getAttribute('src');
        const alt = el.getAttribute('alt') ?? '';
        // Copied in Kuraa with the text around it (0543): cropped, turned and placed as it was.
        const said = saidOf(el.getAttribute(COPIED_ATTR));
        return { src, alt, title: el.getAttribute('title'), ...(said ? { attrs: said.attrs, altSource: said.altSource } : {}) };
      },
    }],
    toDOM: (node) => {
      const src = safeUrl(node.attrs.src, 'image');
      // Its width and height as Pandoc writes them in HTML (0130).
      const raw = String(node.attrs.attrs ?? '');
      const size = [['width', cssLength(attrValue(raw, 'width'))], ['height', cssLength(attrValue(raw, 'height'))]].filter(([, v]) => v).map(([k, v]) => `${k}:${v}`).join(';');
      return ['img', { ...(src ? { src } : {}), alt: node.attrs.alt, title: node.attrs.title, ...(size ? { style: size } : {}) }];
    },
  },

  hard_break: {
    inline: true,
    group: 'inline',
    selectable: false,
    parseDOM: [{ tag: 'br' }],
    toDOM: () => ['br'],
  },

  raw_inline: atom('raw-inline', 'text'),
  math_inline: { ...atom('math-inline', 'tex'), attrs: { tex: { default: '' }, display: { default: false } } },
  citation: atom('citation', 'text'),
  /**
   * A link to a document by its id whose words are its address (0182): `[doc:k7f3q2](doc:k7f3q2)`, which
   * every Markdown reads as a link, or `<doc:k7f3q2>` as written before (plain Pandoc reads that as raw
   * HTML), each written back as it was (`form`); the links component draws it as the document's title.
   * One piece, as a citation is.
   */
  doc_link: {
    ...atom('doc-link', 'id'),
    attrs: { id: { default: '' }, anchor: { default: '' }, form: { default: 'link' } },
    toDOM: (node) => ['span', { class: 'format-pandoc-doc-link', 'data-value': node.attrs.id }, `${DOC_SCHEME}${String(node.attrs.id)}`],
  },
  footnote_ref: atom('footnote-ref', 'label'),
  /** An inline note, ^[text]; `text` is the note's markdown source. */
  inline_note: atom('inline-note', 'text'),
};

function atom(className: string, attr: string): NodeSpec {
  return {
    inline: true,
    group: 'inline',
    atom: true,
    attrs: { [attr]: { default: '' } },
    parseDOM: [{ tag: `span.format-pandoc-${className}`, getAttrs: (dom) => ({ [attr]: (dom as HTMLElement).dataset.value ?? '' }) }],
    toDOM: (node) => ['span', { class: `format-pandoc-${className}`, 'data-value': node.attrs[attr] }, String(node.attrs[attr])],
  };
}

// A link to a document by its id (0182): the kernel's, as every format reads one alike.
export { DOC_SCHEME, documentIdOf, documentLinkOf } from '@kuraa-writer/format-kit';

/**
 * A document's addresses are shown as written, but only these reach the page:
 * web and mail addresses, and paths relative to the document. Anything else
 * (javascript:, file:, data: for links) is drawn without an address, so a
 * document can never run code or reach local files by being viewed or clicked.
 */
export function safeUrl(url: unknown, kind: 'link' | 'image'): string | null {
  const u = String(url ?? '').trim();
  if (!u) return null;
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(u.replace(/[\u0000-\u0020]/g, ''))?.[1]?.toLowerCase();
  if (!scheme) return u.startsWith('//') ? null : u; // relative (protocol-relative goes elsewhere: refuse)
  if (scheme === 'http' || scheme === 'https') return u;
  if (kind === 'link' && scheme === 'mailto') return u;
  // A document of the workspace by its id (0182): nothing outside the app follows it.
  if (kind === 'link' && documentIdOf(u)) return u;
  if (kind === 'image' && /^data:image\/(png|jpeg|gif|webp);/i.test(u)) return u;
  return null;
}

export const pandocMarks: Record<string, MarkSpec> = {
  link: {
    attrs: { href: { default: '' }, title: { default: null }, auto: { default: false } },
    inclusive: false,
    parseDOM: [{ tag: 'a[href]', getAttrs: (dom) => ({ href: (dom as HTMLElement).getAttribute('href'), title: (dom as HTMLElement).getAttribute('title') }) }],
    toDOM: (mark) => {
      const href = safeUrl(mark.attrs.href, 'link');
      // An autolink (`<https://…>`) said so, for a theme that shows a document's marks (0274, step 7).
      return ['a', { ...(href ? { href } : { 'data-unsafe-href': '' }), title: mark.attrs.title, ...(mark.attrs.auto ? { 'data-auto': '' } : {}) }, 0];
    },
  },
  span: {
    attrs: { attrs: { default: '' } },
    parseDOM: [{ tag: 'span.format-pandoc-bracketed-span', getAttrs: (dom) => ({ attrs: (dom as HTMLElement).dataset.attrs ?? '' }) }],
    // Its classes drawn by (0439): `[words]{.red}`, `{.yellow-background}`, Pandoc's `{.mark}`.
    toDOM: (mark) => ['span', { class: 'format-pandoc-bracketed-span', 'data-attrs': mark.attrs.attrs, 'data-classes': classesOf(String(mark.attrs.attrs)) || null }, 0],
  },
  em: {
    parseDOM: [{ tag: 'i' }, { tag: 'em' }, { style: 'font-style=italic' }],
    toDOM: () => ['em', 0],
  },
  strong: {
    // As ProseMirror's own schema reads it: a `<b>` whose weight is normal is not bold (Google Docs wraps all it copies
    // in one, its bold words in spans weighted 700: the whole of a paste was bold, 0858); a weight said bold is.
    parseDOM: [
      { tag: 'strong' },
      { tag: 'b', getAttrs: (dom) => (dom as HTMLElement).style.fontWeight !== 'normal' && null },
      { style: 'font-weight=400', clearMark: (m) => m.type.name === 'strong' },
      { style: 'font-weight', getAttrs: (value) => /^(bold(er)?|[5-9]\d{2,})$/.test(value as string) && null },
    ],
    toDOM: () => ['strong', 0],
  },
  strike: { parseDOM: [{ tag: 's' }, { tag: 'del' }], toDOM: () => ['s', 0] },
  superscript: { excludes: 'subscript', parseDOM: [{ tag: 'sup' }], toDOM: () => ['sup', 0] },
  subscript: { excludes: 'superscript', parseDOM: [{ tag: 'sub' }], toDOM: () => ['sub', 0] },
  code: {
    code: true,
    parseDOM: [{ tag: 'code' }],
    toDOM: () => ['code', 0],
  },
};
