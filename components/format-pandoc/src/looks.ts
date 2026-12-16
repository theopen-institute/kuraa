// Text colour, background and alignment by named classes (0439): `[words]{.red}`, `[words]{.yellow-background}`,
// `::: text-center`. What each looks like is the theme's (`--text-red`, `--bg-red`); the file says only which.
import { formatAttrs, formatDivAttrs, parseAttrs } from './attributes.js';

/** Notion's nine colours, in its order: a text colour `.red`, a background `.red-background`. */
export const COLOURS = ['gray', 'brown', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'red'] as const;
export type Colour = (typeof COLOURS)[number];

/** Each colour's name, for a menu and a screen reader. */
export const COLOUR_NAMES: Record<Colour, string> = {
  gray: 'Grey', brown: 'Brown', orange: 'Orange', yellow: 'Yellow', green: 'Green', blue: 'Blue', purple: 'Purple', pink: 'Pink', red: 'Red',
};

/** AsciiDoc's, Tailwind's and Bootstrap 4's alignment classes. */
export const ALIGNS = ['left', 'center', 'right', 'justify'] as const;
export type Align = (typeof ALIGNS)[number];

export const ALIGN_NAMES: Record<Align, string> = { left: 'Left', center: 'Centre', right: 'Right', justify: 'Justified' };

/** The two kinds of colour a span can have. */
export type ColourKind = 'text' | 'background';

/** A colour's class: `red`, or `red-background`. */
export const colourClass = (c: Colour, kind: ColourKind): string => (kind === 'text' ? c : `${c}-background`);
/** An alignment's class: `text-center`. */
export const alignClass = (a: Align): string => `text-${a}`;

const TEXT = new Set<string>(COLOURS);
const BACKGROUND = new Set<string>(COLOURS.map((c) => `${c}-background`));
const ALIGN = new Set<string>(ALIGNS.map(alignClass));

/** The classes of some attribute text (`{.red #x}` → `red`), for the page to draw them by (`data-classes`). */
export const classesOf = (raw: string): string => parseAttrs(raw).classes.join(' ');

/** The colour of a kind the attributes give, or null. */
export function colourOf(raw: string, kind: ColourKind): Colour | null {
  const set = kind === 'text' ? TEXT : BACKGROUND;
  const found = parseAttrs(raw).classes.find((c) => set.has(c));
  return found ? (found.replace(/-background$/, '') as Colour) : null;
}

/** The alignment the attributes give, or null. */
export function alignOf(raw: string): Align | null {
  const found = parseAttrs(raw).classes.find((c) => ALIGN.has(c));
  return found ? (found.slice(5) as Align) : null;
}

/** Attribute text with one class of a set put in place of any other of it (or none, for null), the rest as they were. */
function withOneOf(raw: string, set: Set<string>, cls: string | null, format: typeof formatAttrs): string {
  const a = parseAttrs(raw);
  const at = a.classes.findIndex((c) => set.has(c));
  const rest = a.classes.filter((c) => !set.has(c));
  if (cls !== null) rest.splice(at < 0 ? rest.length : at, 0, cls);
  a.classes = rest;
  return format(a);
}

/** A span's attributes with its colour of a kind set, or taken away (null): '' where nothing is left. */
export const withColour = (raw: string, kind: ColourKind, c: Colour | null): string =>
  withOneOf(raw, kind === 'text' ? TEXT : BACKGROUND, c === null ? null : colourClass(c, kind), formatAttrs);

/**
 * A div's attributes with its alignment set, or taken away (null): '' where nothing is left. A heading's (`div` false)
 * are always in braces, as a heading's must be.
 */
export const withAlign = (raw: string, a: Align | null, div = true): string =>
  withOneOf(raw, ALIGN, a === null ? null : alignClass(a), div ? formatDivAttrs : formatAttrs);
