// Callout kinds (0498, 0906): Quarto's five (`::: {.callout-note}`), and those other components add at format-pandoc's
// point `format-pandoc.callouts` (an assistant's "Claude" box). One table, read the same way by the editor (editor/
// blockdivs.ts) and by Kuraa's renders (render-pandoc's blocks.ts, through this contract), so the two never differ.
//
// A kind is data, as its component gives it: checked here, never run. The file keeps the div as written, whichever
// components are here: a document naming a kind no component here adds still opens, drawn as a box of its own named by
// its class (`callout-ideas`: "Ideas"), in grey, its text and its Markdown as they were.
//
// Plain data and functions, no DOM: the host's renders and the page's editor share it.

/**
 * A contribution point's token, as feature-kit's `contributionPoint` makes one (0468), made here as format-pandoc's
 * contract names no kit but format-kit: what `contribute(CALLOUT_KINDS, …)` takes. @since format-pandoc.callouts 1.0
 */
export interface CalloutPoint<T> {
  readonly id: string;
  readonly version: number;
  /** Never set: it carries the contributions' type. */
  readonly contribution?: T;
  /** Never set: what keeps a service point's token from being taken for one (0468). */
  readonly kind?: 'contribution';
}

/**
 * An icon as Lucide's are given (`lucide`'s `IconNode`): the SVG elements inside a 24 × 24 box, each its tag and
 * attributes, drawn with the head's colour as its stroke (`[['circle', { cx: 12, cy: 12, r: 10 }], ['path', { d: … }]]`).
 * Only shapes and their geometry are taken: an icon with anything else is not used, and the kind's default drawn.
 * @since format-pandoc.callouts 1.0
 */
export type CalloutIcon = readonly (readonly [tag: string, attrs: { readonly [attr: string]: string | number }])[];

/**
 * A kind of callout a component adds (`format-pandoc.callouts` 1.0).
 * @since format-pandoc.callouts 1.0
 */
export interface CalloutKind {
  /**
   * What it is called in the file: its class is `callout-<name>` (`claude`: `::: {.callout-claude}`), and `::: <name>`
   * and Enter makes one. Lowercase letters, digits and hyphens, beginning and ending with a letter or digit, at most 40;
   * not one of Quarto's five (note, tip, warning, caution, important), nor a word `:::` makes already (theorem, proof…).
   */
  name: string;
  /** What it is called where people see it: the box's head where it has no title, and the editor's choices. */
  label: string;
  /**
   * The same in other languages (`{ fr: 'À retenir', 'pt-BR': 'Dica' }`), by the language's tag: a document in one of
   * them names the box so. @since format-pandoc.callouts 1.1
   */
  labels?: { readonly [language: string]: string };
  /**
   * Its colour: one of the theme's (gray, brown, orange, yellow, green, blue, purple, pink, red), which follows a light
   * or dark theme, its tint behind the box; or a CSS hex colour (`#c15f3c`), its tint mixed from it.
   */
  colour: string;
  /** Its icon, in the head; without one, a speech bubble. */
  icon?: CalloutIcon;
}

/** What a component contributes (`format-pandoc.callouts` 1.x): `contribute(CALLOUT_KINDS, { kinds: [{ name, label, colour }] })`. @since format-pandoc.callouts 1.0 */
export interface CalloutKinds {
  kinds: readonly CalloutKind[];
}

/** `format-pandoc.callouts` 1.x, a contribution point: the callout kinds a component adds, on its page part and its host part. @since format-pandoc.callouts 1.0 */
export const CALLOUT_KINDS: CalloutPoint<CalloutKinds> = Object.freeze({ id: 'format-pandoc.callouts', version: 1 });

/** Quarto's callouts: what each is called and the theme's colour it takes. @since format-pandoc.callouts 1.0 */
export const CALLOUTS = Object.freeze({
  note: { label: 'Note', colour: 'blue' },
  tip: { label: 'Tip', colour: 'green' },
  warning: { label: 'Warning', colour: 'orange' },
  caution: { label: 'Caution', colour: 'red' },
  important: { label: 'Important', colour: 'purple' },
} as const);
export type BuiltInCallout = keyof typeof CALLOUTS;

/** The theme's colours a callout may take by name, each `--text-<name>` and `--bg-<name>` (theme-kit's). @since format-pandoc.callouts 1.0 */
export const CALLOUT_THEME_COLOURS = Object.freeze(['gray', 'brown', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'red'] as const);

/** A callout kind's name, as its class says it after `callout-`. */
export const CALLOUT_NAME = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;

/**
 * The words `:::` makes something else of (divs.ts's DIV_WORDS but the callouts'): no kind may be named so, as `::: proof`
 * would then be two things. A test keeps it as DIV_WORDS has it.
 */
export const WORDS_TAKEN = Object.freeze(['theorem', 'lemma', 'corollary', 'proposition', 'conjecture', 'definition', 'example', 'exercise', 'solution', 'remark', 'algorithm', 'proof', 'epigraph', 'references', 'bibliography', 'contents', 'figures', 'tables', 'index']);

/** A callout kind as it is drawn: Quarto's (`from: null`), a component's (its id), or one no component here adds (`unknown`). @since format-pandoc.callouts 1.0 */
export interface ShownCallout {
  name: string;
  label: string;
  colour: string;
  icon?: CalloutIcon;
  /** The component that adds it; null for Quarto's own. */
  from: string | null;
  /** A kind no component here adds: drawn as a box of its own, named by its class, in grey. */
  unknown?: true;
}

/** Why a kind a component gave is not used: the component, the kind's name where it has one, and what, in words. @since format-pandoc.callouts 1.0 */
export interface CalloutProblem {
  from: string;
  name: string | null;
  says: string;
}

/** The callout kinds there are: Quarto's and the components', each by its name; any other drawn as a box of its own. @since format-pandoc.callouts 1.0 */
export interface Callouts {
  /** Quarto's five, then those the components add, in the order the components are listed. */
  readonly kinds: readonly ShownCallout[];
  /** A kind by its name: Quarto's, a component's, else one none here adds (`unknown`). */
  of(name: string): ShownCallout;
  /** The kinds given that are not used, and why. */
  readonly problems: readonly CalloutProblem[];
}

const SHAPES = new Set(['path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'ellipse']);
const GEOMETRY = new Set(['d', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'x1', 'x2', 'y1', 'y2', 'width', 'height', 'points', 'key']);
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/** Whether a colour is one a callout may take: a theme's colour's name, or a CSS hex colour. @since format-pandoc.callouts 1.0 */
export const isCalloutColour = (colour: unknown): colour is string =>
  typeof colour === 'string' && ((CALLOUT_THEME_COLOURS as readonly string[]).includes(colour) || HEX.test(colour));

/** An icon as given, where it is one: shapes and their geometry alone, at most 32 of them. */
function readIcon(icon: unknown): CalloutIcon | null {
  if (!Array.isArray(icon) || !icon.length || icon.length > 32) return null;
  const out: [string, { [attr: string]: string | number }][] = [];
  for (const el of icon as unknown[]) {
    if (!Array.isArray(el) || typeof el[0] !== 'string' || !SHAPES.has(el[0]) || typeof el[1] !== 'object' || el[1] === null) return null;
    const attrs: { [attr: string]: string | number } = {};
    for (const [k, v] of Object.entries(el[1] as Record<string, unknown>)) {
      if (!GEOMETRY.has(k) || (typeof v !== 'string' && typeof v !== 'number') || (typeof v === 'string' && !/^[\d\s.,+\-eMmLlHhVvCcSsQqTtAaZz]*$/.test(v))) return null;
      if (k !== 'key') attrs[k] = v;
    }
    out.push([el[0], attrs]);
  }
  return out;
}

/**
 * A kind's label in a document's language (a BCP 47 tag): the one given for it, or for it in general (`pt` for
 * `pt-PT`), else the kind's own. What is not words of at most 60 characters is passed over.
 */
function labelIn(label: string, labels: unknown, language: string | null | undefined): string {
  if (!language || typeof labels !== 'object' || labels === null) return label;
  const given = new Map(Object.entries(labels).map(([tag, words]) => [tag.toLowerCase(), words as unknown]));
  const tag = language.toLowerCase();
  for (const words of [given.get(tag), given.get(tag.split('-')[0]!)]) {
    if (typeof words === 'string' && words.trim() && words.trim().length <= 60) return words.trim();
  }
  return label;
}

/** A name as people read it, for a kind no component here adds: `callout-ideas` "Ideas", `callout-to-do` "To do". */
export const calloutLabelOf = (name: string): string => {
  const words = name.replace(/-+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** Quarto's own, as kinds. */
const BUILT_IN: readonly ShownCallout[] = Object.entries(CALLOUTS).map(([name, k]) => ({ name, label: k.label, colour: k.colour, from: null }));

/**
 * The callout kinds there are, from the components' contributions to `format-pandoc.callouts` (as `contributions`
 * gives them: each with the component it is from): each checked, and one that will not do left out, saying why. A name
 * two components give is the first's. `language`: the document's, its kinds called so where they have a name in it (1.1).
 * @since format-pandoc.callouts 1.0
 */
export function readCallouts(contributed: readonly { from: string; value: unknown }[], language?: string | null): Callouts {
  const kinds = [...BUILT_IN];
  const problems: CalloutProblem[] = [];
  for (const { from, value } of contributed) {
    const list = typeof value === 'object' && value !== null ? (value as { kinds?: unknown }).kinds : undefined;
    if (!Array.isArray(list)) {
      problems.push({ from, name: null, says: 'Its contribution has no list of kinds (`kinds`).' });
      continue;
    }
    for (const k of list as unknown[]) {
      const given = (typeof k === 'object' && k !== null ? k : {}) as Partial<Record<keyof CalloutKind, unknown>>;
      const name = typeof given.name === 'string' ? given.name : null;
      const problem = (says: string) => problems.push({ from, name, says });
      if (name === null || !CALLOUT_NAME.test(name)) problem('Its name must be lowercase letters, digits and hyphens, 40 at most.');
      else if (name in CALLOUTS) problem(`${name} is one of Quarto’s own callouts, which can’t be changed.`);
      else if (WORDS_TAKEN.includes(name)) problem(`${name} is already used for something else.`);
      else if (kinds.some((x) => x.name === name)) problem(`Another component adds a kind of this name (${kinds.find((x) => x.name === name)!.from}).`);
      else if (typeof given.label !== 'string' || !given.label.trim() || given.label.trim().length > 60) problem('Its label is not words of at most 60 characters.');
      else if (!isCalloutColour(given.colour)) problem(`Its colour must be one of ${CALLOUT_THEME_COLOURS.join(', ')}, or a hex colour (#c15f3c).`);
      else {
        const icon = given.icon === undefined ? null : readIcon(given.icon);
        if (given.icon !== undefined && !icon) problem('Its icon can’t be drawn, so the default is used.');
        kinds.push({ name, label: labelIn(given.label.trim(), given.labels, language), colour: given.colour, ...(icon ? { icon } : {}), from });
      }
    }
  }
  const byName = new Map(kinds.map((k) => [k.name, k]));
  return {
    kinds,
    problems,
    of: (name) => byName.get(name) ?? { name, label: calloutLabelOf(name), colour: 'gray', from: null, unknown: true },
  };
}

/** Quarto's callouts alone: where no component adds any, or none could be asked (a page before 0906). @since format-pandoc.callouts 1.0 */
export const BUILT_IN_CALLOUTS: Callouts = readCallouts([]);

/**
 * A div's callout kind, from its classes: Quarto's first (`callout-note`), else any other (`callout-claude`), by its name;
 * null where it has none.
 * @since format-pandoc.callouts 1.0
 */
export function calloutClass(classes: readonly string[]): string | null {
  const names = classes.flatMap((c) => (c.startsWith('callout-') && CALLOUT_NAME.test(c.slice(8)) ? [c.slice(8)] : []));
  return names.find((n) => n in CALLOUTS) ?? names[0] ?? null;
}
