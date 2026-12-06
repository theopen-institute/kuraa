// What a Pandoc document's nodes mean (0428 §3, format 3.4: `DocumentType.semantics`), for what reads documents of
// any type without knowing Pandoc's node names: its headings, links, links to documents, images, footnotes, code and
// line breaks, and the nodes made in its schema. Read from the same nodes the outline, the links and the hints read
// today (`pandocOutline`, `pandocLinks`, `pandocNodeViews`); nothing reads them from here yet (0428 step 2).
import type { Node as PMNode, Schema } from 'prosemirror-model';
import type { DocumentSemantics } from '@kuraa-writer/kernel';

/**
 * A fenced block's language, as Pandoc reads its info string: its first word (```python, ```python title="x"), or the
 * first class of its attributes (```{.python}, ```{#d1 .python}), or written as a chunk (```{r}, ```{r label}); lowercase,
 * null where it names none. As a block renderer's language is read (editor-kit's `blockLanguage`), so the two agree.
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

/** The code blocks Pandoc's schema has besides a fenced one, by the language each is written in. */
const CODE_IN: Record<string, string> = { math_display: 'latex', raw_block: 'markdown' };

/**
 * The semantics of a Pandoc type of this schema; a type built on Pandoc's (`PandocExtension.semantics`) answers first
 * for its own nodes, and Pandoc's readers for the rest.
 */
export function pandocSemantics(schema: Schema, own?: DocumentSemantics): DocumentSemantics {
  const base: DocumentSemantics = {
    heading: (node) => (node.type.name === 'heading' ? Number(node.attrs.level) || 1 : null),
    links: pandocLinks,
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
    make: {
      heading: (level, text) => schema.nodes.heading?.create({ level: Math.min(6, Math.max(1, Math.round(level) || 1)) }, text ? schema.text(text) : null) ?? null,
      paragraph: (text) => schema.nodes.paragraph?.create(null, text ? schema.text(text) : null) ?? null,
      docLink: (id, heading) => schema.nodes.doc_link?.create({ id, anchor: heading ?? '' }) ?? null,
    },
  };
  if (!own) return base;
  // Each reader the type's own first, Pandoc's where it says the node is not one of its own.
  const first = <K extends Exclude<keyof DocumentSemantics, 'make'>>(key: K): DocumentSemantics[K] => {
    const a = own[key] as ((node: PMNode) => unknown) | undefined;
    const b = base[key] as (node: PMNode) => unknown;
    if (!a) return b as DocumentSemantics[K];
    return ((node: PMNode) => {
      const v = a(node);
      return v === null || v === undefined || v === false ? b(node) : v;
    }) as DocumentSemantics[K];
  };
  return {
    heading: first('heading'),
    links: first('links'),
    docLink: first('docLink'),
    image: first('image'),
    note: first('note'),
    code: first('code'),
    lineBreak: first('lineBreak'),
    make: { ...base.make, ...own.make },
  };
}
