// Blocks of a kind of their own, written as Pandoc's fenced divs (0498): Quarto's callouts (`::: {.callout-note}`), its
// theorem-like blocks (`::: {#thm-line}`, numbered: crossrefs.ts) and proofs (`::: proof`), and an epigraph
// (`::: epigraph`), Kuraa's, which Quarto and Pandoc keep as a div. The editor draws them (editor/blockdivs.ts) and
// Kuraa's renders shape them (render-pandoc's blocks.ts); the file keeps the div.
import { parseAttrs } from './attributes.js';
import { CROSSREF_KINDS, crossrefKind } from './crossrefs.js';

/** Quarto's callouts: what each is called and the theme's colour it takes. */
export const CALLOUTS = Object.freeze({
  note: { label: 'Note', colour: 'blue' },
  tip: { label: 'Tip', colour: 'green' },
  warning: { label: 'Warning', colour: 'orange' },
  caution: { label: 'Caution', colour: 'red' },
  important: { label: 'Important', colour: 'purple' },
} as const);
export type CalloutType = keyof typeof CALLOUTS;

/** The theorem-like kinds, by the prefix of their label, as Quarto has them. */
export const THEOREM_KINDS = ['thm', 'lem', 'cor', 'prp', 'cnj', 'def', 'exm', 'exr'] as const;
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
  for (const c of a.classes) {
    const m = /^callout-(note|tip|warning|caution|important)$/.exec(c);
    if (m) return { kind: 'callout', type: m[1] as CalloutType, title };
  }
  const prefix = a.id ? crossrefKind(a.id) : null;
  if (prefix && (THEOREM_KINDS as readonly string[]).includes(prefix)) return { kind: 'theorem', prefix: prefix as TheoremKind, id: a.id };
  // A proof's name, `::: {.proof name="Proof of the lemma"}`, as a theorem's.
  if (a.classes.includes('proof')) return { kind: 'proof', title: a.kv.find(([k]) => k === 'name')?.[1] ?? title };
  if (a.classes.includes('epigraph')) return { kind: 'epigraph' };
  return null;
}

/** What a kind is called: "Note", "Theorem", "Proof", "Epigraph". */
export function divKindLabel(k: DivKind): string {
  if (k.kind === 'callout') return k.title || CALLOUTS[k.type].label;
  if (k.kind === 'theorem') return CROSSREF_KINDS[k.prefix]!;
  if (k.kind === 'proof') return k.title || 'Proof';
  return 'Epigraph';
}

/** The words typed after `:::` that make each kind (`::: note`, `::: theorem`), and what the div's attributes are then. */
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
  proof: { attrs: 'proof' },
  epigraph: { attrs: 'epigraph' },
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
