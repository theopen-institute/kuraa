// Zotero's notes as Pandoc Markdown, and back (decision 0177, step 3: the
// conversion both ways). Zotero's note editor is ProseMirror, and saves a
// small, fixed HTML (a `div` with `data-schema-version`: 8, 9 or 10 today). A
// note is read into the Pandoc format's own schema by ProseMirror's own DOM
// parser, with rules for what Zotero writes (math, citations, annotations'
// highlights and underlines, colours), on a DOM made by linkedom, and written
// out by the format's serializer. Going back, the format's parse is written as
// the HTML Zotero's editor saves. Nothing here parses HTML or Markdown itself. The type is the host's own
// (`ctx.service(DOCUMENT_TYPES_SERVICE).type('pandoc-markdown')`, 0426 H6, 0434 §5), given to each function: this imports no format.
//
// What one side cannot hold as the other does is said, in words, never written
// as the nearest thing: `lost` (a note's, reading it) and `cannot` (a
// document's, writing it). A note is kept in step with a document only where
// it goes both ways unchanged (`roundTrip`).
//
//   In a note                                   In the document
//   paragraphs, headings, lists, quotes, code,  the same
//   rules, tables, links, bold, italic,
//   strikethrough, sub/superscript, code
//   math (span.math, pre.math)                  Pandoc math
//   citations (span.citation, by address)       Pandoc citations, by the key the workspace has
//   highlights, underlines, colours             bracketed spans: [text]{.highlight data-annotation="…"}
import { parseHTML } from 'linkedom';
import { DOMParser as PMDOMParser, DOMSerializer, Fragment, type Mark, type Node as PMNode, type ParseRule } from 'prosemirror-model';
import { readCitation } from '@kuraa-writer/format-pandoc/contract';
import type { DocumentType } from '@kuraa-writer/feature-kit';
import type { CslItem } from '@kuraa-writer/references/contract';

/** The versions of Zotero's note editor's HTML this reads and writes. */
export const NOTE_VERSIONS = [8, 9, 10] as const;

const decode = (s: string | null): unknown => {
  try {
    return s ? JSON.parse(decodeURIComponent(s)) : null;
  } catch {
    return null;
  }
};
const encode = (v: unknown) => encodeURIComponent(JSON.stringify(v));
const escapeText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeAttr = (s: string) => escapeText(s).replace(/"/g, '&quot;');

/** Pandoc's locator terms, by CSL's labels (Zotero's): what citeproc reads in a citation's suffix. */
const TERMS: Record<string, string> = {
  page: 'p.', chapter: 'chap.', section: 'sec.', paragraph: 'para.', figure: 'fig.', volume: 'vol.', line: 'l.',
  note: 'n.', verse: 'v.', book: 'bk.', column: 'col.', part: 'pt.', folio: 'fol.', number: 'no.', opus: 'op.',
  issue: 'iss.', 'sub verbo': 's.v.', table: 'tbl.',
};
const LABELS = new Map<string, string>([...Object.entries(TERMS).map(([label, term]) => [term, label] as [string, string]), ['pp.', 'page']]);
const TERM = new RegExp(`^(${[...LABELS.keys()].map((t) => t.replace(/\./g, '\\.')).join('|')})\\s*(\\S+)(?:\\s+(.*))?$`);

/** One item of a Zotero citation. */
interface ZoteroCitationItem {
  uris?: string[];
  locator?: string;
  label?: string;
  prefix?: string;
  suffix?: string;
  suppressAuthor?: boolean;
  itemData?: CslItem;
}

export interface NoteRead {
  /** The note as Pandoc Markdown (its body: no header). */
  markdown: string;
  /** The version of Zotero's editor it was saved by; null for a note from before it kept one. */
  version: number | null;
  /** The items it cites, by address. */
  cites: string[];
  /** The attachment keys of its images. */
  images: string[];
  /** What it holds that a document cannot hold the same, in words; none for a note that comes through whole. */
  lost: string[];
  /** It drawn as HTML by the Pandoc schema's own elements (links and images only where they are safe), to show: nothing of the note's own HTML. */
  shown: string;
}

export interface NoteWritten {
  /** The note as Zotero's editor saves it. */
  html: string;
  /** What the document holds that a note cannot, in words; none for one that goes whole. */
  cannot: string[];
}

// ---------------------------------------------------------------------------
// Reading a note

const BLOCKS = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'PRE', 'LI', 'TD', 'TH', 'BLOCKQUOTE', 'DIV', 'BODY', 'UL', 'OL', 'TABLE']);

function styleOf(el: Element): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (el.getAttribute('style') ?? '').split(';')) {
    const i = part.indexOf(':');
    if (i > 0) out[part.slice(0, i).trim().toLowerCase()] = part.slice(i + 1).trim();
  }
  return out;
}

/**
 * The attributes of the bracketed span a run of text is in: what it and the inline elements around it say
 * (a highlight, an underline, colours), so one span holds what Zotero nests. Null where the element itself says
 * nothing of these (its parent's span goes on).
 */
function spanAttrs(el: Element): string | null {
  const own = (n: Element) => {
    const s = styleOf(n);
    return n.tagName === 'U' || (n.tagName === 'SPAN' && (n.classList.contains('highlight') || n.classList.contains('underline') || !!s.color || !!s['background-color']));
  };
  if (!own(el)) return null;
  const classes = new Set<string>();
  let annotation: string | null = null;
  const style: Record<string, string> = {};
  for (let n: Element | null = el; n && !BLOCKS.has(n.tagName); n = n.parentElement) {
    const s = styleOf(n);
    if (n.tagName === 'U') {
      classes.add('underline');
      if (s['text-decoration-color']) style['text-decoration-color'] ??= s['text-decoration-color'];
    } else if (n.tagName === 'SPAN') {
      if (n.classList.contains('highlight')) {
        classes.add('highlight');
        annotation ??= n.getAttribute('data-annotation');
      }
      if (n.classList.contains('underline')) {
        classes.add('underline-annotation');
        annotation ??= n.getAttribute('data-annotation');
      }
      if (s.color) style.color ??= s.color;
      if (s['background-color']) style['background-color'] ??= s['background-color'];
    }
  }
  const order = ['highlight', 'underline-annotation', 'underline'].filter((c) => classes.has(c));
  const css = ['color', 'background-color', 'text-decoration-color'].filter((k) => style[k]).map((k) => `${k}: ${style[k]}`).join('; ');
  return `{${[...order.map((c) => `.${c}`), ...(annotation ? [`data-annotation="${annotation}"`] : []), ...(css ? [`style="${css}"`] : [])].join(' ')}}`;
}

/** The text between a math element's delimiters. */
function mathText(el: Element, delim: string): string {
  const t = (el.textContent ?? '').trim();
  return t.startsWith(delim) && t.endsWith(delim) && t.length >= 2 * delim.length ? t.slice(delim.length, -delim.length) : t;
}

/** A Zotero citation as Pandoc's (`[see @hall2017, p. 3; @ames2019]`), or null where an item has no key here. */
function citationText(data: unknown, keyOf: (uri: string) => string | null): string | null {
  const items = (data as { citationItems?: ZoteroCitationItem[] } | null)?.citationItems;
  if (!Array.isArray(items) || !items.length) return null;
  const parts: string[] = [];
  for (const it of items) {
    const key = (it.uris ?? []).map(keyOf).find((k): k is string => !!k);
    if (!key) return null;
    const after = [it.locator ? `${TERMS[it.label ?? 'page'] ?? `${it.label}`} ${it.locator}` : '', it.suffix?.trim() ?? ''].filter(Boolean).join(' ');
    parts.push(`${it.prefix?.trim() ? `${it.prefix.trim()} ` : ''}${it.suppressAuthor ? '-' : ''}@${/^[\p{L}\p{N}_][\p{L}\p{N}_:.#$%&+?<>~/-]*$/u.test(key) && !/[:.#$%&+?<>~/-]$/.test(key) ? key : `{${key}}`}${after ? `, ${after}` : ''}`);
  }
  return `[${parts.join('; ')}]`;
}

/** Where a note's image is shown from, by its attachment's key: `attachment:KEY` where nothing else says. */
export type ImageSrc = (key: string) => string;
const ATTACHMENT_SRC: ImageSrc = (key) => `attachment:${key}`;

function rulesFor(schema: DocumentType['schema'], keyOf: (uri: string) => string | null, imageSrc: ImageSrc = ATTACHMENT_SRC): readonly ParseRule[] {
  const textOf = (s: string) => (s ? Fragment.from(schema.text(s)) : Fragment.empty);
  const zotero: ParseRule[] = [
    // The note's own image (one of its attachments): an image with the attachment's key, and its size, so it goes back the same.
    {
      tag: 'img[data-attachment-key]', node: 'image', priority: 70,
      getAttrs: (dom) => {
        const el = dom as Element;
        const key = el.getAttribute('data-attachment-key') ?? '';
        if (!/^[A-Z0-9]{8}$/.test(key)) return false;
        const size = ['width', 'height'].filter((k) => /^\d+$/.test(el.getAttribute(k) ?? '')).map((k) => ` ${k}=${el.getAttribute(k)}`).join('');
        return { src: imageSrc(key), alt: el.getAttribute('alt') ?? '', title: null, attrs: `{data-attachment-key="${key}"${size}}` };
      },
    },
    { tag: 'pre.math', node: 'math_display', priority: 70, preserveWhitespace: 'full', getContent: (dom) => textOf(mathText(dom as Element, '$$')) },
    { tag: 'span.math', node: 'math_inline', priority: 70, getAttrs: (dom) => ({ tex: mathText(dom as Element, '$') }) },
    {
      tag: 'span.citation', node: 'citation', priority: 70,
      getAttrs: (dom) => {
        const text = citationText(decode((dom as Element).getAttribute('data-citation')), keyOf);
        return text ? { text } : false;
      },
    },
    // One whose items are not known here: the text Zotero shows for it, no more (the format's own rule would empty it).
    { tag: 'span.citation', priority: 65, skip: true },
    // Zotero's code blocks are a `pre` with the text in it, no `code`.
    { tag: 'pre', node: 'code_block', priority: 60, preserveWhitespace: 'full' },
    { tag: 'span', mark: 'span', priority: 70, getAttrs: (dom) => attrsOf(spanAttrs(dom as Element)) },
    { tag: 'u', mark: 'span', priority: 70, getAttrs: (dom) => attrsOf(spanAttrs(dom as Element)) },
    // A cell's paragraph is its text: a Pandoc table's cells hold text, not paragraphs.
    { tag: 'td', node: 'table_cell', priority: 60, contentElement: (dom) => cellText(dom as Element) },
    { tag: 'th', node: 'table_cell', priority: 60, attrs: { header: true }, contentElement: (dom) => cellText(dom as Element) },
    { style: 'text-decoration', mark: 'strike', getAttrs: (v) => (/line-through/.test(v) ? null : false) },
    { style: 'text-decoration-line', mark: 'strike', getAttrs: (v) => (/line-through/.test(v) ? null : false) },
    // Bold by its style, as notes from an older editor have it (Evernote's, TinyMCE's): Zotero's own editor reads it so.
    { style: 'font-weight', mark: 'strong', getAttrs: (v) => (/^(bold(er)?|[6-9]00)$/.test(v.trim()) ? null : false) },
    { tag: 'h1', node: 'heading', priority: 60, getAttrs: (dom) => heading(dom as Element, 1) },
    { tag: 'h2', node: 'heading', priority: 60, getAttrs: (dom) => heading(dom as Element, 2) },
    { tag: 'h3', node: 'heading', priority: 60, getAttrs: (dom) => heading(dom as Element, 3) },
    { tag: 'h4', node: 'heading', priority: 60, getAttrs: (dom) => heading(dom as Element, 4) },
    { tag: 'h5', node: 'heading', priority: 60, getAttrs: (dom) => heading(dom as Element, 5) },
    { tag: 'h6', node: 'heading', priority: 60, getAttrs: (dom) => heading(dom as Element, 6) },
  ];
  return [...zotero, ...PMDOMParser.fromSchema(schema).rules];
}

/** A span's attributes as its mark's, or false where the element says nothing of its own (its parent's goes on). */
const attrsOf = (attrs: string | null) => (attrs ? { attrs } : false);

/** Where a table cell's text is: its one paragraph, else itself. */
function cellText(el: Element): HTMLElement {
  const blocks = [...el.children].filter((c) => c.tagName === 'P');
  return (blocks.length === 1 && el.children.length === 1 ? blocks[0]! : el) as unknown as HTMLElement;
}

function heading(el: Element, level: number) {
  const id = el.getAttribute('id');
  return { level, attrs: id && /^[\w:.-]+$/.test(id) ? `{#${id}}` : '' };
}

/**
 * A note from before Zotero 6's editor (no schema version): its form goes as it is written back, in the HTML Zotero's
 * editor saves now, as Zotero itself rewrites such a note once it is edited there (0234). Said, but no reason by
 * itself not to edit it in place or keep it in step: what it holds still has to come back the same.
 */
export const OLDER_EDITOR = 'a note written by an older editor of Zotero’s';

/** What the note holds that a document cannot hold the same, found before it is read. */
function lostIn(root: Element, version: number | null, keyOf: (uri: string) => string | null): string[] {
  const lost = new Set<string>();
  // An empty note (one just started, 0239, or emptied: its HTML nothing at all) has no form of its own to lose.
  if (version === null) {
    if ((root.innerHTML ?? '').trim()) lost.add(OLDER_EDITOR);
  } else if (!NOTE_VERSIONS.includes(version as 8)) lost.add(`a note saved by a version of Zotero’s editor this does not know (${version})`);
  for (const el of root.querySelectorAll('p, h1, h2, h3, h4, h5, h6, pre')) {
    const s = styleOf(el);
    if (s['text-align'] || s['padding-left'] || s['margin-left'] || el.hasAttribute('data-indent')) lost.add('aligned or indented paragraphs');
    if (el.hasAttribute('dir')) lost.add('text set right to left');
  }
  for (const el of root.querySelectorAll('ul[dir], ol[dir]')) if (el) lost.add('text set right to left');
  for (const el of root.querySelectorAll('td, th')) {
    if (Number(el.getAttribute('colspan') ?? 1) > 1 || Number(el.getAttribute('rowspan') ?? 1) > 1) lost.add('merged table cells');
    if (styleOf(el)['background-color']) lost.add('coloured table cells');
    if ([...el.children].filter((c) => /^(P|UL|OL|PRE|BLOCKQUOTE|H[1-6])$/.test(c.tagName)).length > 1) lost.add('a table cell of more than one paragraph');
  }
  for (const el of root.querySelectorAll('img')) if (!/^[A-Z0-9]{8}$/.test(el.getAttribute('data-attachment-key') ?? '')) lost.add('an image that is not one of its own attachments');
  for (const el of root.querySelectorAll('span.citation')) {
    if (!citationText(decode(el.getAttribute('data-citation')), keyOf)) lost.add('a citation of an item none of your libraries has');
  }
  for (const el of root.querySelectorAll('span.math')) if (mathText(el, '$').includes('\n')) lost.add('maths of more than one line within a paragraph');
  return [...lost];
}

/** A Zotero note as Pandoc Markdown (`type`), with what it cites and holds that a document cannot. */
export function noteToMarkdown(type: DocumentType, html: string, keyOf: (uri: string) => string | null, o: { imageSrc?: ImageSrc } = {}): NoteRead {
  const { document } = parseHTML(`<!doctype html><html><body>${html}</body></html>`);
  const wrapper = document.querySelector('body > div[data-schema-version]');
  const root = (wrapper ?? document.body) as unknown as Element;
  const version = wrapper ? Number(wrapper.getAttribute('data-schema-version')) || null : null;
  const cites = new Set<string>();
  for (const el of root.querySelectorAll('span.citation')) {
    for (const it of ((decode(el.getAttribute('data-citation')) as { citationItems?: ZoteroCitationItem[] } | null)?.citationItems ?? [])) {
      const uri = it.uris?.[0];
      if (uri) cites.add(uri);
    }
  }
  const images = [...root.querySelectorAll('img[data-attachment-key]')].map((el) => el.getAttribute('data-attachment-key')!).filter(Boolean);
  const lost = lostIn(root, version, keyOf);
  const { schema } = type;
  const parser = new PMDOMParser(schema, rulesFor(schema, keyOf, o.imageSrc) as ParseRule[]);
  const doc = parser.parse(root as unknown as globalThis.Node);
  const empty = doc.childCount === 1 && doc.firstChild!.type === schema.nodes.paragraph && doc.firstChild!.content.size === 0;
  const box = document.createElement('div');
  box.append(DOMSerializer.fromSchema(schema).serializeFragment(doc.content, { document: document as unknown as Document }) as unknown as Node);
  return { markdown: empty ? '' : type.serialize(doc), version, cites: [...cites], images, lost, shown: empty ? '' : box.innerHTML };
}

// ---------------------------------------------------------------------------
// Writing a note

export interface NoteWriting {
  /** An item's address (`http://zotero.org/users/1/items/AB12CD34`) by its key in the workspace's bibliography; null if none. */
  uriOf(key: string): string | null;
  /** An item's CSL JSON, by its address, where it is known: for the note's citations to show (Zotero draws them from it). */
  itemData?(uri: string): CslItem | undefined;
}

/** Pandoc's attribute string (`{.a .b key="v"}`): its classes and key-value pairs; null where it is not one. */
function readAttrs(s: string): { classes: string[]; kv: Record<string, string> } | null {
  const inner = /^\{(.*)\}$/s.exec(s.trim())?.[1];
  if (inner === undefined) return null;
  const classes: string[] = [];
  const kv: Record<string, string> = {};
  const re = /\s*(?:\.([\w-]+)|([\w:-]+)="([^"]*)"|([\w:-]+)=([^\s"}]+))/gy;
  let at = 0;
  for (let m = re.exec(inner); m; m = re.exec(inner)) {
    if (m[1]) classes.push(m[1]);
    else if (m[2]) kv[m[2]] = m[3]!;
    else if (m[4]) kv[m[4]] = m[5]!;
    at = re.lastIndex;
  }
  return inner.slice(at).trim() ? null : { classes, kv };
}

/** How Zotero's editor shows one item of a citation: "Hall, 2017, p. 3". */
function citationItemText(it: ZoteroCitationItem, data: CslItem | undefined): string {
  const names = ((Array.isArray(data?.author) && data!.author.length ? data!.author : Array.isArray(data?.editor) ? data!.editor : []) as Record<string, unknown>[])
    .map((n) => String(n?.family ?? n?.literal ?? '')).filter(Boolean);
  const who = names.length > 2 ? `${names[0]} et al.` : names.length === 2 ? `${names[0]} and ${names[1]}` : names[0] ?? (data?.title ? `“${String(data.title)}”` : '');
  const parts = (data?.issued as { 'date-parts'?: unknown[][] } | undefined)?.['date-parts'];
  const year = Array.isArray(parts?.[0]) ? String(parts![0]![0] ?? '') : '';
  const where = it.locator ? `${it.label === 'page' || !it.label ? (/[-–,]/.test(it.locator) ? 'pp.' : 'p.') : it.label} ${it.locator}` : '';
  return [it.prefix, [who, year, where].filter(Boolean).join(', '), it.suffix].filter(Boolean).join(' ');
}

/** A document's text (its body, Pandoc Markdown: `type`) as a Zotero note, with what it holds that a note cannot. */
export function markdownToNote(type: DocumentType, markdown: string, w: NoteWriting): NoteWritten {
  const doc = type.parse(markdown).doc;
  const cannot = new Set<string>();
  const cited = new Map<string, CslItem | undefined>();
  let math = false;
  let underlineAnnotation = false;

  const inline = (node: PMNode): string => {
    if (node.isText) return marked(escapeText(node.text ?? ''), node.marks);
    switch (node.type.name) {
      case 'hard_break': return marked('<br>', node.marks);
      case 'math_inline': {
        if (node.attrs.display) cannot.add('display maths within a paragraph');
        math = true;
        return marked(`<span class="math">$${escapeText(String(node.attrs.tex))}$</span>`, node.marks);
      }
      case 'citation': return marked(citation(String(node.attrs.text)), node.marks);
      case 'image': {
        const a = readAttrs(String(node.attrs.attrs || '{}'))?.kv ?? {};
        const key = a['data-attachment-key'];
        if (!key) {
          cannot.add('an image added here, which Kuraa cannot yet send to Zotero');
          return '';
        }
        // As Zotero's editor writes images: its alt, its size where it has one, its attachment's key.
        const size = ['width', 'height'].filter((k) => /^\d+$/.test(a[k] ?? '')).map((k) => ` ${k}="${a[k]}"`).join('');
        return marked(`<img alt="${escapeAttr(String(node.attrs.alt ?? ''))}"${size} data-attachment-key="${escapeAttr(key)}">`, node.marks);
      }
      case 'raw_inline': cannot.add('text the editor keeps as written (raw)'); return '';
      case 'footnote_ref': case 'inline_note': cannot.add('a footnote'); return '';
      default: cannot.add(`a ${node.type.name.replace(/_/g, ' ')}`); return '';
    }
  };

  const citation = (text: string): string => {
    const c = readCitation(text);
    if (!c) {
      cannot.add('a citation that cannot be read');
      return '';
    }
    if (!c.bracketed) cannot.add('a citation in the running text (@key), which a note writes in parentheses');
    const items: ZoteroCitationItem[] = [];
    for (const it of c.items) {
      const uri = w.uriOf(it.key);
      if (!uri) {
        cannot.add(`a citation of @${it.key}, which is not from your libraries`);
        continue;
      }
      if (!cited.has(uri)) cited.set(uri, w.itemData?.(uri));
      const out: ZoteroCitationItem = { uris: [uri] };
      const suffix = it.suffix.replace(/^\s*,\s*/, '').trim();
      const m = TERM.exec(suffix);
      if (m) {
        out.locator = m[2]!.replace(/,$/, '');
        out.label = LABELS.get(m[1]!)!;
        if (m[3]?.trim()) out.suffix = m[3].trim();
      } else if (suffix) out.suffix = suffix;
      if (it.prefix.trim()) out.prefix = it.prefix.trim();
      if (it.suppressAuthor) out.suppressAuthor = true;
      items.push(out);
    }
    if (!items.length) return '';
    const shown = items.map((it) => `<span class="citation-item">${escapeText(citationItemText(it, cited.get(it.uris![0]!)))}</span>`).join('; ');
    return `<span class="citation" data-citation="${escapeAttr(encode({ citationItems: items, properties: {} }))}">(${shown})</span>`;
  };

  const marked = (html: string, marks: readonly Mark[]): string => {
    // Outermost first: a link, then a span, then the rest; code innermost.
    const order = ['link', 'span', 'strong', 'em', 'strike', 'superscript', 'subscript', 'code'];
    const sorted = [...marks].sort((a, b) => order.indexOf(b.type.name) - order.indexOf(a.type.name));
    for (const m of sorted) html = wrap(html, m);
    return html;
  };

  const wrap = (html: string, m: Mark): string => {
    switch (m.type.name) {
      case 'strong': return `<strong>${html}</strong>`;
      case 'em': return `<em>${html}</em>`;
      case 'strike': return `<span style="text-decoration: line-through">${html}</span>`;
      case 'superscript': return `<sup>${html}</sup>`;
      case 'subscript': return `<sub>${html}</sub>`;
      case 'code': return `<code>${html}</code>`;
      case 'link': return `<a href="${escapeAttr(String(m.attrs.href))}"${m.attrs.title ? ` title="${escapeAttr(String(m.attrs.title))}"` : ''} rel="noopener noreferrer nofollow">${html}</a>`;
      case 'span': {
        const a = readAttrs(String(m.attrs.attrs));
        const known = new Set(['highlight', 'underline-annotation', 'underline']);
        if (!a || a.classes.some((c) => !known.has(c)) || Object.keys(a.kv).some((k) => k !== 'data-annotation' && k !== 'style')) {
          cannot.add('a span with attributes a note cannot hold');
          return html;
        }
        const style: Record<string, string> = {};
        for (const part of (a.kv.style ?? '').split(';')) {
          const i = part.indexOf(':');
          if (i > 0) style[part.slice(0, i).trim()] = part.slice(i + 1).trim();
        }
        if (Object.keys(style).some((k) => !['color', 'background-color', 'text-decoration-color'].includes(k))) cannot.add('a span with attributes a note cannot hold');
        const ann = a.kv['data-annotation'];
        let out = html;
        if (style.color) out = `<span style="color: ${escapeAttr(style.color)}">${out}</span>`;
        if (style['background-color']) out = `<span style="background-color: ${escapeAttr(style['background-color'])}">${out}</span>`;
        if (a.classes.includes('underline')) out = style['text-decoration-color'] ? `<u style="text-decoration-color: ${escapeAttr(style['text-decoration-color'])};">${out}</u>` : `<u>${out}</u>`;
        if (a.classes.includes('underline-annotation')) {
          underlineAnnotation = true;
          out = `<span class="underline"${ann ? ` data-annotation="${escapeAttr(ann)}"` : ''}>${out}</span>`;
        }
        if (a.classes.includes('highlight')) out = `<span class="highlight"${ann ? ` data-annotation="${escapeAttr(ann)}"` : ''}>${out}</span>`;
        return out;
      }
      default: cannot.add(`a ${m.type.name} mark`); return html;
    }
  };

  const inlines = (node: PMNode) => {
    let out = '';
    node.forEach((c) => (out += inline(c)));
    return out;
  };

  const block = (node: PMNode): string => {
    switch (node.type.name) {
      case 'paragraph': return `<p>${inlines(node)}</p>`;
      case 'heading': {
        const attrs = String(node.attrs.attrs || '');
        const id = /^\{#([\w:.-]+)\}$/.exec(attrs)?.[1];
        if (attrs && !id) cannot.add('a heading with attributes');
        return `<h${node.attrs.level}${id ? ` id="${escapeAttr(id)}"` : ''}>${inlines(node)}</h${node.attrs.level}>`;
      }
      case 'blockquote': return `<blockquote>\n${blocks(node)}\n</blockquote>`;
      case 'horizontal_rule': return '<hr>';
      case 'code_block':
        if (node.attrs.info) cannot.add('a code block’s language');
        return `<pre>${escapeText(node.textContent)}</pre>`;
      case 'math_display':
        math = true;
        return `<pre class="math">$$${escapeText(node.textContent)}$$</pre>`;
      case 'bullet_list': return `<ul>\n${blocks(node)}\n</ul>`;
      case 'ordered_list': return `<ol${node.attrs.order !== 1 ? ` start="${node.attrs.order}"` : ''}>\n${blocks(node)}\n</ol>`;
      case 'list_item':
        if (node.attrs.checked !== null) cannot.add('a task’s box');
        return `<li>\n${blocks(node)}\n</li>`;
      case 'table': {
        if (node.attrs.caption) cannot.add('a table’s caption');
        let rows = '';
        node.forEach((row) => {
          let cells = '';
          row.forEach((cell) => {
            const tag = cell.attrs.header ? 'th' : 'td';
            cells += `<${tag}><p>${inlines(cell)}</p></${tag}>`;
          });
          rows += `<tr>${cells}</tr>\n`;
        });
        return `<table>\n<tbody>\n${rows}</tbody>\n</table>`;
      }
      case 'front_matter': return '';
      case 'footnote_def': cannot.add('a footnote'); return '';
      case 'fenced_div': cannot.add('a fenced div (::: …)'); return '';
      case 'definition_list': cannot.add('a definition list'); return '';
      case 'raw_block': cannot.add('text the editor keeps as written (raw)'); return '';
      default: cannot.add(`a ${node.type.name.replace(/_/g, ' ')}`); return '';
    }
  };

  const blocks = (node: PMNode) => {
    const out: string[] = [];
    node.forEach((c) => {
      const b = block(c);
      if (b) out.push(b);
    });
    return out.join('\n');
  };

  // A document of nothing is one empty paragraph: a note of nothing.
  const only = doc.childCount === 1 ? doc.firstChild! : null;
  const body = only?.type.name === 'paragraph' && !only.content.size ? '' : blocks(doc);
  // The version as Zotero's editor writes it: 10 with an underline annotation, else 9 with maths, else 8.
  const version = underlineAnnotation ? 10 : math ? 9 : 8;
  const items = [...cited].filter(([, d]) => d).map(([uri, itemData]) => ({ uris: [uri], itemData }));
  const wrapper = `<div data-schema-version="${version}"${items.length ? ` data-citation-items="${escapeAttr(encode(items))}"` : ''}>`;
  return { html: body ? `${wrapper}\n${body}\n</div>` : '', cannot: [...cannot] };
}

/**
 * Whether a note goes to a document and back unchanged: nothing in it lost on the way, nothing in the
 * document it makes that a note cannot hold, and the note written back reads as the same document. A note
 * from an older editor of Zotero's may be (0234): only its form changes, as Zotero's own editor would change it.
 */
export function roundTrip(type: DocumentType, html: string, keyOf: (uri: string) => string | null, w: NoteWriting): { same: boolean; markdown: string; why: string[] } {
  const read = noteToMarkdown(type, html, keyOf);
  const written = markdownToNote(type, read.markdown, w);
  const again = noteToMarkdown(type, written.html, keyOf);
  const why = [...read.lost.filter((l) => l !== OLDER_EDITOR), ...written.cannot];
  if (!why.length && again.markdown !== read.markdown) why.push('something the conversion does not bring back the same');
  return { same: !why.length, markdown: read.markdown, why };
}

/** A note's title, as Zotero names notes: its first line of text (at most 120 characters). */
export function noteTitle(html: string): string {
  const { document } = parseHTML(`<!doctype html><html><body>${html}</body></html>`);
  const root = document.querySelector('body > div[data-schema-version]') ?? document.body;
  for (const el of root.querySelectorAll('h1, h2, h3, h4, h5, h6, p, li, pre, blockquote, td, th')) {
    const t = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (t) return t.length > 120 ? `${t.slice(0, 119)}…` : t;
  }
  return '';
}
