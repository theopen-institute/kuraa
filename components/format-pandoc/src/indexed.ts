// An index of terms (1159): a passage marked as one of its terms, `[the harbour]{.index}`, listed under its own words, or
// under others where it says them (`{.index entry="Harbour"}`), where `::: index` is. Renders list each with its pages
// in a PDF, and links to its places elsewhere (render-pandoc's blocks.ts reads the same).
import type { Mark, Node as PMNode } from 'prosemirror-model';
import { formatAttrs, parseAttrs } from './attributes.js';

const CLASS = 'index';
/** What a marked passage is listed under, where that is not its own words. */
const ENTRY = 'entry';

/** One term of a document's index: what it is listed as, where it is first marked, and how many times. */
export interface IndexTerm { term: string; pos: number; times: number }

/** The terms marked in a document, in alphabetical order, each once however it is capitalised. */
export function indexTerms(doc: PMNode): IndexTerm[] {
  const out = new Map<string, IndexTerm>();
  const add = (words: string, pos: number) => {
    const term = words.replace(/\s+/g, ' ').trim();
    const had = out.get(term.toLowerCase());
    if (had) had.times++;
    else if (term) out.set(term.toLowerCase(), { term, pos, times: 1 });
  };
  doc.descendants((node, pos) => {
    if (!node.inlineContent) return true;
    // A passage may be several pieces of text (part of it bold): one while its span is the same.
    let open: { mark: Mark; words: string; pos: number } | null = null;
    const close = () => {
      if (open) add(parseAttrs(String(open.mark.attrs.attrs)).kv.find(([k]) => k === ENTRY)?.[1] ?? open.words, open.pos);
      open = null;
    };
    node.forEach((child, at) => {
      const mark = child.marks.find((m) => m.type.name === 'span' && parseAttrs(String(m.attrs.attrs)).classes.includes(CLASS));
      if (!mark || !open?.mark.eq(mark)) close();
      if (!mark) return;
      open ??= { mark, words: '', pos: pos + 1 + at };
      open.words += child.isText ? child.text! : ' ';
    });
    close();
    return true;
  });
  return [...out.values()].sort((a, b) => a.term.localeCompare(b.term, undefined, { sensitivity: 'base' }));
}

/** Whether a span marks a term of the index. */
export const isIndexed = (raw: string): boolean => parseAttrs(raw).classes.includes(CLASS);

/** A span's attributes marking its words as a term of the index, or no longer: '' where nothing is left. */
export function withIndexed(raw: string, on: boolean): string {
  const a = parseAttrs(raw);
  a.classes = [...a.classes.filter((c) => c !== CLASS), ...(on ? [CLASS] : [])];
  if (!on) a.kv = a.kv.filter(([k]) => k !== ENTRY);
  return formatAttrs(a);
}
