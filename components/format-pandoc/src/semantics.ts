// What a Pandoc document's nodes mean (0428 §3, format 3.4: `DocumentType.semantics`), for what reads documents of
// any type without knowing Pandoc's node names: its headings, links, links to documents, images, footnotes, code and
// line breaks, paragraphs, lists, quotes, tables, divs and spans (0586), and the nodes made in its schema (0428 §3: what the type's `outline`, `links` and 0002's hints said
// before format 4.0, which took them away).
import type { Mark, Node as PMNode, Schema } from 'prosemirror-model';
import type { DocumentSemantics, NodeAttributes } from '@kuraa-writer/format-kit';
import { formatAttrs, formatDivAttrs, parseAttrs } from './attributes.js';

/**
 * A fenced block's language, as Pandoc reads its info string: its first word (```python, ```python title="x"), or the
 * first class of its attributes (```{.python}, ```{#d1 .python}), or written as a chunk (```{r}, ```{r label}); lowercase,
 * null where it names none. As a block renderer's language is read (format-kit's `blockLanguage`), so the two agree.
 */
export function fenceLanguage(info: string): string | null {
  const s = info.trim();
  if (!s) return null;
  if (s.startsWith('{')) {
    const inner = s.replace(/^\{\s*/, '').replace(/\s*\}\s*$/, '');
    const cls = /(?:^|\s)\.([A-Za-z0-9_+.-]+)/.exec(inner);
    if (cls) return cls[1]!.toLowerCase();
    const chunk = /^([A-Za-z0-9_+.-]+)(?=[\s,]|$)/.exec(inner);
    return chunk ? chunk[1]!.toLowerCase() : null;
  }
  const word = /^\.?([A-Za-z0-9_+.-]+)/.exec(s);
  return word ? word[1]!.toLowerCase() : null;
}

/** What a node links to (`DocumentType.links`): a link to a document by its id (0182), and a link's address. */
export function pandocLinks(node: PMNode): string[] {
  const out: string[] = [];
  if (node.type.name === 'doc_link' && node.attrs.id) out.push(`doc:${String(node.attrs.id)}`);
  for (const mark of node.marks) if (mark.type.name === 'link' && mark.attrs.href) out.push(String(mark.attrs.href));
  return out;
}

/** A div's or a span's attributes as written (`{#id .class key=value}`, or a div's bare word), as shapes read them (0586). */
function attributesOf(raw: string): NodeAttributes {
  const a = parseAttrs(raw);
  return { id: a.id || null, classes: a.classes, attributes: Object.fromEntries(a.kv) };
}

/** The code blocks Pandoc's schema has besides a fenced one, by the language each is written in. */
const CODE_IN: Record<string, string> = { math_display: 'latex', raw_block: 'markdown' };

/**
 * The semantics of a Pandoc type of this schema; a type built on Pandoc's (`PandocExtension.semantics`) answers first
 * for its own nodes, and Pandoc's readers for the rest.
 */
export function pandocSemantics(schema: Schema, own?: DocumentSemantics): DocumentSemantics {
  const base: DocumentSemantics = {
    heading: (node) => (node.type.name === 'heading' ? Number(node.attrs.level) || 1 : null),
    headingId: (node) => (node.type.name === 'heading' ? (/(?:^|[\s{])#([^\s}]+)/.exec(String(node.attrs.attrs ?? ''))?.[1] ?? null) : null),
    links: pandocLinks,
    link: (mark) => (mark.type.name === 'link' && mark.attrs.href ? String(mark.attrs.href) : null),
    docLink: (node) => {
      if (node.type.name !== 'doc_link' || !node.attrs.id) return null;
      const anchor = String(node.attrs.anchor ?? '');
      return anchor ? { id: String(node.attrs.id), heading: anchor } : { id: String(node.attrs.id) };
    },
    image: (node) => (node.type.name === 'image' ? { src: String(node.attrs.src ?? ''), alt: String(node.attrs.alt ?? '') } : null),
    note: (node) => {
      if (node.type.name === 'footnote_ref') return { label: String(node.attrs.label), part: 'mark' };
      if (node.type.name === 'footnote_def') return { label: String(node.attrs.label), part: 'text' };
      return null;
    },
    code: (node) => {
      if (node.type.name === 'code_block') return { language: fenceLanguage(String(node.attrs.info ?? '')) };
      const language = CODE_IN[node.type.name];
      return language ? { language } : null;
    },
    lineBreak: (node) => node.type.name === 'hard_break',
    paragraph: (node) => node.type.name === 'paragraph',
    list: (node) => (node.type.name === 'bullet_list' ? { ordered: false } : node.type.name === 'ordered_list' ? { ordered: true } : null),
    item: (node) => (node.type.name === 'list_item' ? { checked: node.attrs.checked === null || node.attrs.checked === undefined ? null : Boolean(node.attrs.checked) } : null),
    quote: (node) => node.type.name === 'blockquote',
    table: (node) => node.type.name === 'table',
    div: (node) => (node.type.name === 'fenced_div' ? attributesOf(String(node.attrs.attrs ?? '')) : null),
    span: (mark) => (mark.type.name === 'span' ? attributesOf(String(mark.attrs.attrs ?? '')) : null),
    emptySpan: (node) => {
      if (node.type.name !== 'raw_inline') return null;
      const m = /^\[\](\{[^{}]*\})$/.exec(String(node.attrs.text ?? ''));
      return m ? attributesOf(m[1]!) : null;
    },
    make: {
      heading: (level, text, id) => schema.nodes.heading?.create({ level: Math.min(6, Math.max(1, Math.round(level) || 1)), ...(id ? { attrs: `{#${id}}` } : {}) }, text ? schema.text(text) : null) ?? null,
      paragraph: (text) => schema.nodes.paragraph?.create(null, text ? schema.text(text) : null) ?? null,
      docLink: (id, heading) => schema.nodes.doc_link?.create({ id, anchor: heading ?? '' }) ?? null,
      link: (href, text) => (text && schema.marks.link ? schema.text(text, [schema.marks.link.create({ href })]) : null),
      linkMark: (href) => schema.marks.link?.create({ href }) ?? null,
      span: (text, a) => {
        const attrs = formatAttrs({ id: a.id ?? '', classes: a.classes ?? [], kv: Object.entries(a.attributes ?? {}) }) || '{}';
        if (!text) return schema.nodes.raw_inline?.create({ text: `[]${attrs}` }) ?? null;
        return schema.marks.span ? schema.text(text, [schema.marks.span.create({ attrs })]) : null;
      },
      div: (a, content) => {
        const attrs = formatDivAttrs({ id: a.id ?? '', classes: a.classes ?? [], kv: Object.entries(a.attributes ?? {}) });
        const inner = content?.length ? content : [schema.nodes.paragraph?.create()].filter((n) => !!n);
        return schema.nodes.fenced_div?.create({ attrs, fence: 3 }, inner) ?? null;
      },
      item: (content, checked) => {
        const inner = content?.length ? content : [schema.nodes.paragraph?.create()].filter((n) => !!n);
        return schema.nodes.list_item?.createChecked({ checked: checked ?? null }, inner) ?? null;
      },
      list: (items, ordered) => (items.length ? ((ordered ? schema.nodes.ordered_list : schema.nodes.bullet_list)?.createChecked(null, items) ?? null) : null),
    },
  };
  if (!own) return base;
  // Each reader the type's own first, Pandoc's where it says the node is not one of its own.
  const first = <K extends Exclude<keyof DocumentSemantics, 'make'>>(key: K): DocumentSemantics[K] => {
    const a = own[key] as ((node: PMNode | Mark) => unknown) | undefined;
    const b = base[key] as (node: PMNode | Mark) => unknown;
    if (!a) return b as DocumentSemantics[K];
    return ((node: PMNode | Mark) => {
      const v = a(node);
      return v === null || v === undefined || v === false ? b(node) : v;
    }) as DocumentSemantics[K];
  };
  return {
    heading: first('heading'),
    headingId: first('headingId'),
    links: first('links'),
    link: first('link'),
    docLink: first('docLink'),
    image: first('image'),
    note: first('note'),
    code: first('code'),
    lineBreak: first('lineBreak'),
    paragraph: first('paragraph'),
    list: first('list'),
    item: first('item'),
    quote: first('quote'),
    table: first('table'),
    div: first('div'),
    span: first('span'),
    emptySpan: first('emptySpan'),
    make: { ...base.make, ...own.make },
  };
}
