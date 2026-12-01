// Themes (docs/decisions/0196-components-from-elsewhere.md, step 4): the first kind of component with no code, and
// so safe to add. A theme is values for the page's own tokens, light and dark, and its fonts by name. It is checked
// here before anything shows it: by the host for those its owner adds, and by the page for a person's own.
//
// - Colours are #rgb or #rrggbb, fonts are names (letters, digits, spaces, quotes, commas, dashes). Nothing in a
//   theme can run, fetch, or point anywhere: no url(), no CSS of its own, which could send a document's text out.
// - Only the tokens the page has, each optional: the app's own where a theme says nothing.
// - Legible: text, muted text and warnings stand out from every background they sit on, as the app's own do (0044),
//   so a theme can neither hide the app's warnings nor make it unreadable.
//
//   { "label": "Sepia", "light": { "bg": "#f4ecd8", "text": "#3b2f1e" }, "fonts": { "serif": "Literata, Georgia, serif" } }

/**
 * The theme contract's version (0196): a manifest's `"contracts": { "theme": "1.1" }`. 1.1 (0202, step 2): `sizes`, a
 * document's text size, line spacing and width.
 */
export const THEME_API_VERSION = 1;
export const THEME_API_MINOR = 1;

/** The page's colours a theme may give, light and dark (the client's style.css, which a test keeps the same). */
export const THEME_COLOURS = ['bg', 'panel', 'surface', 'text', 'muted', 'border', 'accent', 'accent-soft', 'warn', 'warn-soft', 'code-bg', 'selected', 'tok-comment', 'tok-keyword', 'tok-string', 'tok-number', 'tok-atom', 'tok-function', 'tok-definition', 'tok-builtin', 'tok-property', 'tok-type', 'tok-operator', 'tok-meta', 'tok-inserted', 'tok-deleted'] as const;
/** The page's fonts a theme may give: its interface's, its serif (a document's text) and its monospace (code). */
export const THEME_FONTS = ['font', 'serif', 'mono'] as const;
export type ThemeColour = (typeof THEME_COLOURS)[number];
export type ThemeFont = (typeof THEME_FONTS)[number];
export type Colours = Record<ThemeColour, string>;
export type Fonts = Record<ThemeFont, string>;

/** The app's own colours (style.css). */
export const DEFAULT_COLOURS: { light: Colours; dark: Colours } = {
  light: { 'bg': '#fbfaf8', 'panel': '#f3f1ed', 'surface': '#ffffff', 'text': '#1d1c1a', 'muted': '#635f58', 'border': '#e2ded6', 'accent': '#2f6f5e', 'accent-soft': '#e3efe9', 'warn': '#9a3412', 'warn-soft': '#fdeee4', 'code-bg': '#f1eee8', 'selected': '#e9e5dd', 'tok-comment': '#69645a', 'tok-keyword': '#8b3a8f', 'tok-string': '#2f7a3a', 'tok-number': '#a14d14', 'tok-atom': '#1f6fb2', 'tok-function': '#2457a6', 'tok-definition': '#6d4bb3', 'tok-builtin': '#0b6e7b', 'tok-property': '#8a5a00', 'tok-type': '#a63f1f', 'tok-operator': '#6b675f', 'tok-meta': '#8a5a00', 'tok-inserted': '#2f7a3a', 'tok-deleted': '#b42318' },
  dark: { 'bg': '#171716', 'panel': '#1e1e1c', 'surface': '#222220', 'text': '#e8e6e1', 'muted': '#a5a198', 'border': '#34332f', 'accent': '#7cc4ad', 'accent-soft': '#23362f', 'warn': '#fdba8c', 'warn-soft': '#3b2418', 'code-bg': '#2a2926', 'selected': '#2e2d29', 'tok-comment': '#a39e93', 'tok-keyword': '#d9a3e0', 'tok-string': '#9fd49a', 'tok-number': '#f0b37e', 'tok-atom': '#8cc4f2', 'tok-function': '#8fb6f5', 'tok-definition': '#c7b3ff', 'tok-builtin': '#7fd3dc', 'tok-property': '#e6c27a', 'tok-type': '#f19b80', 'tok-operator': '#a8a49b', 'tok-meta': '#e6c27a', 'tok-inserted': '#9fd49a', 'tok-deleted': '#ff9b8f' },
};
/** The app's own fonts (style.css). */
export const DEFAULT_FONTS: Fonts = { font: "system-ui, -apple-system, 'Segoe UI', sans-serif", serif: "'Iowan Old Style', 'Palatino Linotype', Georgia, serif", mono: "ui-monospace, 'SF Mono', Menlo, Consolas, monospace" };

/**
 * The page's sizes a theme may give (0202, step 2; theme 1.1), the same in light and dark: a document's text, in px;
 * its line spacing, a multiple of the text's size; its width, in rem. Each between bounds it can be read in.
 */
export const THEME_SIZES = {
  'doc-text': { unit: 'px', least: 13, most: 28, step: 0.5 },
  'doc-leading': { unit: '', least: 1.2, most: 2.2, step: 0.05 },
  'doc-width': { unit: 'rem', least: 30, most: 80, step: 1 },
} as const;
export type ThemeSize = keyof typeof THEME_SIZES;
export type Sizes = Record<ThemeSize, number>;
/** The app's own sizes (style.css). */
export const DEFAULT_SIZES: Sizes = { 'doc-text': 17, 'doc-leading': 1.65, 'doc-width': 46 };

/** A theme: its name for people, and the values it gives (the app's own for the rest). */
export interface Theme {
  label: string;
  /** What it is like, in a phrase. */
  description?: string;
  light?: Partial<Colours>;
  dark?: Partial<Colours>;
  fonts?: Partial<Fonts>;
  /** @since 1.1 */
  sizes?: Partial<Sizes>;
}

/** A size as the page has it: its number and its unit (`17px`, `1.65`, `46rem`). */
export const sizeValue = (size: ThemeSize, n: number): string => `${n}${THEME_SIZES[size].unit}`;

/** A theme, and the id it is known by: its component's (`acme.sepia`), or one a person gave it on this browser. */
export interface NamedTheme {
  id: string;
  theme: Theme;
}

const COLOUR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const FONT = /^[A-Za-z0-9 ,'"-]{1,200}$/;
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** A colour's relative luminance (WCAG 2), from #rgb or #rrggbb. */
function luminance(hex: string): number {
  const h = hex.length === 4 ? [...hex.slice(1)].map((c) => c + c).join('') : hex.slice(1);
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** The contrast between two colours (WCAG 2): from 1 (the same) to 21 (black on white). */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}

/** What must stand out from what, and how much: text and warnings as body text (4.5:1), the accent as a control (3:1). */
const LEGIBLE: [ThemeColour, ThemeColour[], number][] = [
  ['text', ['bg', 'panel', 'surface', 'selected', 'code-bg'], 4.5],
  ['muted', ['bg', 'panel', 'surface', 'selected'], 4.5],
  ['warn', ['bg', 'panel', 'surface', 'warn-soft'], 4.5],
  ['accent', ['bg', 'panel', 'surface'], 3],
];

/** A scheme's colours as a theme makes them: its own, the app's for the rest. */
export const coloursOf = (theme: Theme, scheme: 'light' | 'dark'): Colours => ({ ...DEFAULT_COLOURS[scheme], ...theme[scheme] });

/** One pair the legibility check compares: a colour on a background, their contrast, and the least it may be. */
export interface LegibilityCheck {
  fore: ThemeColour;
  back: ThemeColour;
  ratio: number;
  least: number;
  ok: boolean;
}

/**
 * Every pair the legibility check compares in a scheme, as a theme makes its colours (the app's own for the rest):
 * for an editor to show as it goes (0202). `themeProblem` refuses a theme where one is not ok.
 */
export function legibility(theme: Theme, scheme: 'light' | 'dark'): LegibilityCheck[] {
  const c = coloursOf(theme, scheme);
  return LEGIBLE.flatMap(([fore, backs, least]) => backs.map((back) => {
    const ratio = contrast(c[fore], c[back]);
    return { fore, back, ratio, least, ok: ratio >= least };
  }));
}

/** What is wrong with a theme, in words for the person adding it, or null. */
export function themeProblem(v: unknown): string | null {
  if (!isObject(v)) return 'a theme is a JSON object: { "label": …, "light": { … }, "dark": { … }, "fonts": { … } }';
  const extra = Object.keys(v).filter((k) => !['label', 'description', 'light', 'dark', 'fonts', 'sizes'].includes(k));
  if (extra.length) return `a theme has only a label, a description, light, dark, fonts and sizes; not ${extra.map((k) => `"${k}"`).join(', ')}`;
  if (typeof v.label !== 'string' || !v.label.trim() || v.label.length > 60) return 'a theme needs a label (its name, up to 60 characters)';
  if (v.description !== undefined && (typeof v.description !== 'string' || v.description.length > 200)) return 'its description is a phrase, up to 200 characters';
  if (v.light === undefined && v.dark === undefined && v.fonts === undefined && v.sizes === undefined) return 'it gives nothing: light colours, dark colours, fonts or sizes';
  if (v.sizes !== undefined) {
    if (!isObject(v.sizes)) return 'its sizes are an object: { "doc-text": 18 }';
    for (const [k, value] of Object.entries(v.sizes)) {
      const size = Object.hasOwn(THEME_SIZES, k) ? THEME_SIZES[k as ThemeSize] : null;
      if (!size) return `"${k}" is not one of the page's sizes (${Object.keys(THEME_SIZES).join(', ')})`;
      if (typeof value !== 'number' || !Number.isFinite(value) || value < size.least || value > size.most) return `its size "${k}" is a number from ${size.least} to ${size.most}${size.unit ? ` (${size.unit})` : ''}, not ${JSON.stringify(value)}`;
    }
  }
  for (const scheme of ['light', 'dark'] as const) {
    const c = v[scheme];
    if (c === undefined) continue;
    if (!isObject(c)) return `its ${scheme} colours are an object: { "bg": "#fbfaf8", … }`;
    for (const [k, value] of Object.entries(c)) {
      if (!(THEME_COLOURS as readonly string[]).includes(k)) return `"${k}" is not one of the page's colours (${THEME_COLOURS.join(', ')})`;
      if (typeof value !== 'string' || !COLOUR.test(value)) return `its ${scheme} "${k}" is a colour written #rgb or #rrggbb, not ${JSON.stringify(value)}`;
    }
  }
  if (v.fonts !== undefined) {
    if (!isObject(v.fonts)) return 'its fonts are an object: { "serif": "Literata, Georgia, serif" }';
    for (const [k, value] of Object.entries(v.fonts)) {
      if (!(THEME_FONTS as readonly string[]).includes(k)) return `"${k}" is not one of the page's fonts (${THEME_FONTS.join(', ')})`;
      if (typeof value !== 'string' || !FONT.test(value)) return `its font "${k}" is a list of fonts by name (letters, digits, spaces, quotes, commas and dashes)`;
    }
  }
  for (const scheme of ['light', 'dark'] as const) {
    if (v[scheme] === undefined) continue;
    const c = coloursOf(v as unknown as Theme, scheme);
    const bad = legibility(v as unknown as Theme, scheme).find((x) => !x.ok);
    if (bad) return `its ${scheme} "${bad.fore}" (${c[bad.fore]}) is too close to "${bad.back}" (${c[bad.back]}) to read: ${bad.ratio.toFixed(1)}:1, where at least ${bad.least}:1 is needed`;
  }
  return null;
}

/** The page's tokens a theme sets in a scheme, by their names in CSS (`--bg`): its colours there, its fonts and its sizes. */
export function themeTokens(theme: Theme, scheme: 'light' | 'dark'): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, value] of Object.entries(theme[scheme] ?? {})) out[`--${k}`] = value;
  for (const [k, value] of Object.entries(theme.fonts ?? {})) out[`--${k}`] = value;
  for (const [k, value] of Object.entries(theme.sizes ?? {})) out[`--${k}`] = sizeValue(k as ThemeSize, value);
  return out;
}
