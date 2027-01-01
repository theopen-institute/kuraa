// What a document numbers, and what refers to it, as Quarto has them (0501): a figure, table, equation, section or
// theorem-like block labelled `{#fig-harbour}`, `{#tbl-…}`, `{#eq-…}`, `{#sec-…}`, `{#thm-…}`, a block of code
// ```{#lst-query .sql lst-cap="…"} (1157), and referred to as a
// citation of its label, `@fig-harbour`, shown as "Figure 2". The file keeps Quarto's syntax; Kuraa's renders number
// them as the editor does (render-pandoc's crossrefs.ts, on Pandoc's tree, keeps its own copy of the kinds).
import type { Node as PMNode } from 'prosemirror-model';
import { parse as parseYaml } from 'yaml';
import { attrValue, parseAttrs } from './attributes.js';

/** The kinds a label's prefix names, as Quarto names them, and what each is called before its number. */
export const CROSSREF_KINDS: Readonly<Record<string, string>> = Object.freeze({
  fig: 'Figure',
  tbl: 'Table',
  eq: 'Equation',
  lst: 'Listing',
  sec: 'Section',
  thm: 'Theorem',
  lem: 'Lemma',
  cor: 'Corollary',
  prp: 'Proposition',
  cnj: 'Conjecture',
  def: 'Definition',
  exm: 'Example',
  exr: 'Exercise',
  sol: 'Solution',
  rem: 'Remark',
  alg: 'Algorithm',
  // A glossary's term (0499), referred to by its words: `@gls-entropy` reads "entropy".
  gls: 'Glossary',
});

/** A glossary term's label (0499): `gls-` and its words, `Mean free path` `gls-mean-free-path`. */
export function glossaryId(term: string): string {
  const slug = term.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
  return `gls-${slug || 'term'}`;
}

/** A label's kind, from its prefix (`fig-harbour`: `fig`), or null where it is no label Kuraa numbers. */
export function crossrefKind(id: string): string | null {
  const m = /^([a-z]+)-./.exec(id);
  return m && Object.prototype.hasOwnProperty.call(CROSSREF_KINDS, m[1]!) ? m[1]! : null;
}

/** What a header's `crossref:` calls what is numbered (Quarto's options, 1157). */
export interface CrossrefWords {
  /** A kind before its number in a caption: `fig-title`, "Fig." */
  title(kind: string): string;
  /** A kind before its number in a reference: `fig-prefix`, "fig."; empty: the number alone. */
  prefix(kind: string): string;
  /** Between a caption's number and its words: `title-delim`. */
  delim: string;
}

/** The words a header's `crossref:` says, each kind's own name where it says none. */
export function crossrefWords(options: unknown): CrossrefWords {
  const o = options && typeof options === 'object' ? (options as Record<string, unknown>) : {};
  const word = (key: string, otherwise: string) => (typeof o[key] === 'string' ? (o[key] as string) : otherwise);
  return {
    title: (kind) => word(`${kind}-title`, CROSSREF_KINDS[kind]!),
    prefix: (kind) => word(`${kind}-prefix`, CROSSREF_KINDS[kind]!),
    delim: word('title-delim', ':'),
  };
}

const PLAIN = crossrefWords(null);
/** The header's text last read, and the words it gave: read again only as it changes. */
let last: { header: string; words: CrossrefWords } = { header: '', words: PLAIN };

/** What a document calls what it numbers, by its header. */
export function crossrefWordsOf(doc: PMNode): CrossrefWords {
  const header = doc.firstChild?.type.name === 'front_matter' ? doc.firstChild.textContent : '';
  if (!header.includes('crossref')) return PLAIN;
  if (header !== last.header) {
    let meta: unknown = null;
    try {
      meta = parseYaml(header);
    } catch {
      // A header being typed.
    }
    last = { header, words: crossrefWords((meta as { crossref?: unknown } | null)?.crossref) };
  }
  return last.words;
}

/** One thing numbered: its label, kind, number as shown (`2`, `2.1`, `1a`), caption where it has one, and place. */
export interface Crossref {
  id: string;
  kind: string;
  number: string;
  /** What a reference to it says before its number: its kind, or the header's word for it. */
  prefix: string;
  /** Its caption's text, where it has one (a figure's description, a table's caption, a section's title). */
  caption: string;
  pos: number;
  /** A figure within a figure (a panel's), lettered: `(a)`. */
  sub?: boolean;
}

/** A table's caption as written (`Table: Results {#tbl-results}`): its text, and its label. */
export function tableCaption(raw: string): { text: string; id: string } {
  const body = raw.replace(/^(Table)?:[ \t]+/, '');
  const m = /\s*\{([^{}]*)\}\s*$/.exec(body);
  const id = m ? parseAttrs(`{${m[1]}}`).id : '';
  return { text: (m && id ? body.slice(0, m.index) : body).trim(), id };
}

/** A block's or image's label, from its attributes, where it is one Kuraa numbers. */
function labelOf(attrs: unknown): string {
  const id = parseAttrs(String(attrs ?? '')).id;
  return id && crossrefKind(id) ? id : '';
}

/** A heading's attributes, `-` read as what it is short for: `.unnumbered`. */
const headingAttrs = (attrs: unknown) => String(attrs ?? '').replace(/([{\s])-(?=[\s}])/, '$1.unnumbered');

/** The kinds whose div's last paragraph is its caption. */
export const CAPTIONED: ReadonlySet<string> = new Set(['fig', 'tbl', 'lst']);

const read = new WeakMap<PMNode, Map<string, Crossref>>();

/**
 * What a document numbers, by label, in its order: each kind counted on its own through the document; a section by
 * its place among the headings that are numbered (`2.1`), one marked as not (`{-}`, `.unnumbered`) having no number
 * (1117), as Pandoc counts them; a figure within a figure lettered after its panel's number (`1a`). Read once
 * for each state of the document.
 */
export function crossrefsOf(doc: PMNode): Map<string, Crossref> {
  const known = read.get(doc);
  if (known) return known;
  const out = new Map<string, Crossref>();
  const counts = new Map<string, number>();
  const next = (kind: string) => {
    const n = (counts.get(kind) ?? 0) + 1;
    counts.set(kind, n);
    return n;
  };
  const sections: number[] = [];
  const words = crossrefWordsOf(doc);
  /** The figure panel being read, and how many of its figures are lettered so far. */
  let panel: { number: string; end: number; letters: number } | null = null;
  const add = (id: string, c: Omit<Crossref, 'id' | 'kind' | 'prefix'>) => {
    const kind = crossrefKind(id)!;
    if (!out.has(id)) out.set(id, { id, kind, prefix: words.prefix(kind), ...c });
  };
  doc.descendants((node, pos) => {
    if (panel && pos >= panel.end) panel = null;
    const name = node.type.name;
    if (name === 'heading') {
      const attrs = headingAttrs(node.attrs.attrs);
      const id = labelOf(attrs);
      const labelled = crossrefKind(id) === 'sec';
      if (parseAttrs(attrs).classes.includes('unnumbered')) {
        if (labelled) add(id, { number: '', caption: node.textContent, pos });
        return false;
      }
      const level = Number(node.attrs.level) || 1;
      sections.length = level;
      for (let i = 0; i < level - 1; i++) sections[i] ??= 0;
      sections[level - 1] = (sections[level - 1] ?? 0) + 1;
      if (labelled) add(id, { number: sections.join('.'), caption: node.textContent, pos });
      return false;
    }
    if (name === 'image') {
      const id = labelOf(node.attrs.attrs);
      if (!id || crossrefKind(id) !== 'fig') return false;
      if (panel) add(id, { number: `${panel.number}${String.fromCharCode(97 + panel.letters++)}`, caption: String(node.attrs.alt ?? ''), pos, sub: true });
      else add(id, { number: String(next('fig')), caption: String(node.attrs.alt ?? ''), pos });
      return false;
    }
    if (name === 'table') {
      const { text, id } = tableCaption(String(node.attrs.caption ?? ''));
      if (id && crossrefKind(id) === 'tbl') add(id, { number: String(next('tbl')), caption: text, pos });
      return false;
    }
    if (name === 'math_display') {
      const id = labelOf(node.attrs.attrs);
      if (id && crossrefKind(id) === 'eq') add(id, { number: String(next('eq')), caption: '', pos });
      return false;
    }
    if (name === 'code_block') {
      const info = String(node.attrs.info ?? '');
      const id = info.startsWith('{') ? labelOf(info) : '';
      if (id && crossrefKind(id) === 'lst') add(id, { number: String(next('lst')), caption: attrValue(info, 'lst-cap') ?? '', pos });
      return false;
    }
    if (name === 'fenced_div') {
      // A glossary's terms (0499), each referred to by its label, `@gls-entropy`.
      if (parseAttrs(String(node.attrs.attrs ?? '')).classes.includes('glossary')) {
        node.forEach((list, offset) => {
          if (list.type.name !== 'definition_list') return;
          list.forEach((item, at) => {
            if (item.type.name === 'dl_term' && item.textContent.trim()) add(glossaryId(item.textContent.trim()), { number: '', caption: item.textContent.trim(), pos: pos + 2 + offset + at });
          });
        });
      }
      const id = labelOf(node.attrs.attrs);
      const kind = id ? crossrefKind(id) : null;
      if (!id || !kind || kind === 'sec' || kind === 'eq') return true;
      // A div's caption is its last paragraph, as Quarto reads a figure's, a table's or a listing's div; a theorem's, its name (0498).
      const last = node.lastChild;
      const caption = CAPTIONED.has(kind) ? (last?.type.name === 'paragraph' ? last.textContent : '') : theoremName(node);
      const number = String(next(kind));
      add(id, { number, caption, pos });
      if (kind === 'fig' && !panel) panel = { number, end: pos + node.nodeSize, letters: 0 };
      return true;
    }
    return node.isBlock;
  });
  read.set(doc, out);
  return out;
}

/** A theorem's name (0498): its `name` attribute, else a heading it starts with, as Quarto reads one. */
export function theoremName(node: PMNode): string {
  const named = attrValue(String(node.attrs.attrs ?? ''), 'name');
  if (named) return named;
  const first = node.firstChild;
  return first?.type.name === 'heading' ? first.textContent : '';
}

/** A number as a reference shows it: a panel's figure `1 (a)`, as Quarto shows it. */
export function crossrefNumber(c: Crossref): string {
  return c.sub ? `${c.number.slice(0, -1)} (${c.number.slice(-1)})` : c.number;
}

/** What a numbered thing is, in a tooltip or the @ picker: "Figure 2: The harbour"; a glossary's term "Glossary: entropy", a section without a number "Section: Preface". */
export function crossrefDescription(c: Crossref): string {
  return !c.number ? `${CROSSREF_KINDS[c.kind]}: ${c.caption}` : [crossrefText(c), c.caption].filter(Boolean).join(': ');
}

/** What a reference to a label says, "Figure 2", "Figure 1 (a)"; the number alone where it is suppressed (`-@fig-a`). What has no number says itself: a glossary's term, a section's title (1117). */
export function crossrefText(c: Crossref, bare = false): string {
  if (!c.number) return c.caption;
  return bare || !c.prefix ? crossrefNumber(c) : `${c.prefix} ${crossrefNumber(c)}`;
}
