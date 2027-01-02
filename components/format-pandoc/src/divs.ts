// Blocks of a kind of their own, written as Pandoc's fenced divs (0498): Quarto's callouts (`::: {.callout-note}`) and
// those components add (0906: `::: {.callout-claude}`, callouts.ts), its theorem-like blocks (`::: {#thm-line}`,
// numbered: crossrefs.ts) and proofs (`::: proof`), and an epigraph (`::: epigraph`), Kuraa's, which Quarto and Pandoc
// keep as a div. The editor draws them (editor/blockdivs.ts) and Kuraa's renders shape them (render-pandoc's blocks.ts);
// the file keeps the div.
import { parseAttrs } from './attributes.js';
import { BUILT_IN_CALLOUTS, CALLOUTS, calloutClass, type Callouts } from './callouts.js';
import { CROSSREF_KINDS, crossrefKind } from './crossrefs.js';

export { CALLOUTS };
/** A callout's kind, by its name (`callout-<name>`): Quarto's five, a component's (0906), or one none here adds. */
export type CalloutType = string;

/** The theorem-like kinds, by the prefix of their label, as Quarto has them. */
export const THEOREM_KINDS = ['thm', 'lem', 'cor', 'prp', 'cnj', 'def', 'exm', 'exr', 'sol', 'rem', 'alg'] as const;
export type TheoremKind = (typeof THEOREM_KINDS)[number];

/** What a div is, from its attributes: a callout, a theorem and its kin, a proof, an epigraph; null for any other. */
export type DivKind =
  | { kind: 'callout'; type: CalloutType; title: string }
  | { kind: 'theorem'; prefix: TheoremKind; id: string }
  | { kind: 'proof'; title: string }
  | { kind: 'epigraph' };

export function divKind(attrs: string): DivKind | null {
  const a = parseAttrs(attrs);
  const title = a.kv.find(([k]) => k === 'title')?.[1] ?? '';
  // Any kind by its class (0906), whether or not a component here adds it: one that none does is still a callout.
  const callout = calloutClass(a.classes);
  if (callout) return { kind: 'callout', type: callout, title };
  const prefix = a.id ? crossrefKind(a.id) : null;
  if (prefix && (THEOREM_KINDS as readonly string[]).includes(prefix)) return { kind: 'theorem', prefix: prefix as TheoremKind, id: a.id };
  // A proof's name, `::: {.proof name="Proof of the lemma"}`, as a theorem's.
  if (a.classes.includes('proof')) return { kind: 'proof', title: a.kv.find(([k]) => k === 'name')?.[1] ?? title };
  if (a.classes.includes('epigraph')) return { kind: 'epigraph' };
  return null;
}

/** What a kind is called: "Note", "Theorem", "Proof", "Epigraph"; a callout as the kinds there are name it (0906). */
export function divKindLabel(k: DivKind, callouts: Callouts = BUILT_IN_CALLOUTS): string {
  if (k.kind === 'callout') return k.title || callouts.of(k.type).label;
  if (k.kind === 'theorem') return CROSSREF_KINDS[k.prefix]!;
  if (k.kind === 'proof') return k.title || 'Proof';
  return 'Epigraph';
}

/**
 * The words typed after `:::` that make each kind (`::: note`, `::: theorem`), and what the div's attributes are then. A
 * callout a component adds is made by its name too (`::: claude`, `divWord`); no kind may take one of these (callouts.ts's
 * WORDS_TAKEN).
 */
export const DIV_WORDS: Readonly<Record<string, { attrs: string } | { label: TheoremKind }>> = Object.freeze({
  note: { attrs: '{.callout-note}' },
  tip: { attrs: '{.callout-tip}' },
  warning: { attrs: '{.callout-warning}' },
  caution: { attrs: '{.callout-caution}' },
  important: { attrs: '{.callout-important}' },
  theorem: { label: 'thm' },
  lemma: { label: 'lem' },
  corollary: { label: 'cor' },
  proposition: { label: 'prp' },
  conjecture: { label: 'cnj' },
  definition: { label: 'def' },
  example: { label: 'exm' },
  exercise: { label: 'exr' },
  solution: { label: 'sol' },
  remark: { label: 'rem' },
  algorithm: { label: 'alg' },
  proof: { attrs: 'proof' },
  epigraph: { attrs: 'epigraph' },
  // What the document makes (0499): its references, contents, lists and glossary where they are written.
  references: { attrs: '{#refs}' },
  bibliography: { attrs: '{#refs}' },
  contents: { attrs: 'toc' },
  figures: { attrs: 'lof' },
  tables: { attrs: 'lot' },
  index: { attrs: 'index' },
});

/** What a word typed after `:::` makes: one of DIV_WORDS, else a callout a component adds (0906), by its name; else null. */
export function divWord(word: string, callouts: Callouts = BUILT_IN_CALLOUTS): { attrs: string } | { label: TheoremKind } | null {
  const w = word.toLowerCase();
  return (Object.hasOwn(DIV_WORDS, w) ? DIV_WORDS[w] : undefined) ?? (callouts.kinds.some((k) => k.name === w) ? { attrs: `{.callout-${w}}` } : null);
}

/**
 * What the document makes in a div (0499): its bibliography where `::: {#refs}` is (Pandoc's, as Quarto's), its
 * contents (`::: toc`), its lists of figures and tables (`::: lof`, `::: lot`), a glossary of terms (`::: glossary`,
 * a definition list, sorted in renders), an index of the terms marked in the text (`::: index`, 1159). What the div holds is its title; the rest is made.
 */
export type MadeKind = 'refs' | 'toc' | 'lof' | 'lot' | 'glossary' | 'index';

export function madeKind(attrs: string): MadeKind | null {
  const a = parseAttrs(attrs);
  if (a.id === 'refs') return 'refs';
  return (['toc', 'lof', 'lot', 'glossary', 'index'] as const).find((c) => a.classes.includes(c)) ?? null;
}

/** The title each is given where it has none of its own (nothing in it, no heading before it), as renders give it. */
export const MADE_TITLES: Readonly<Record<MadeKind, string>> = Object.freeze({
  refs: 'References',
  toc: 'Contents',
  lof: 'List of Figures',
  lot: 'List of Tables',
  glossary: 'Glossary',
  index: 'Index',
});

/**
 * A label for a new theorem-like block, unique among those the document has: its prefix and the first words of its
 * text (`thm-a-line-is`), else a number (`thm-3`).
 */
export function newLabel(prefix: string, text: string, taken: (id: string) => boolean): string {
  const words = text.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').match(/[a-z0-9]+/g)?.slice(0, 3).join('-');
  if (words && !taken(`${prefix}-${words}`)) return `${prefix}-${words}`;
  for (let n = 1; ; n++) if (!taken(`${prefix}-${n}`)) return `${prefix}-${n}`;
}
