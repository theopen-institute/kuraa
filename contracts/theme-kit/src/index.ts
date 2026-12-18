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

import { POINTS, versionParts } from './points.js';
/** The points this kit describes, each at its version (0403, 0434). */
export { POINTS, SERVED } from './points.js';
export { TRANSLATIONS } from './translate/index.js';

/**
 * The theme contract's version (0196): a manifest's `"contracts": { "theme": "1.2" }`. 1.1 (0212, step 2): `sizes`, a
 * document's text size, line spacing and width. 1.2 (0212, step 3): `fontFiles`, fonts a theme brings for a document.
 * 1.3 (0196, step 13): sizes as factors. 1.4 (0274, step 2): `doc-measure`, a document's column in characters, in place
 * of `doc-width`, which is still read. 1.5 (0274, step 7): `marks`, a document's Markdown marks shown around what they
 * make in the rich view. 1.6 (0274, step 8): `fontFiles` TrueType or OpenType too (`.ttf`, `.otf`), as a browser loads
 them, not only WOFF2; and `fonts.title`, a document's title and headings, the text's (`serif`) where not given.
 * 1.7 (0407): a font file's `unicodeRange`, the characters it has, so that several files of one face (a font split
 * by script, as Fontsource gives them) are each used for their own. 1.8 (0439): a document's text colours and
 * backgrounds, `text-<colour>` and `bg-<colour>` for each of `TEXT_COLOURS`. 1.9 (0556): a font file whose family
 * none of `serif`, `title` and `mono` names is taken, kept with the theme and not loaded. 1.10 (0558): `doc-paragraph`,
 * the space between a document's paragraphs, in em of its text. 1.11 (0561): `axes`, the settings of a variable face's
 * axes for each font (a weight, Recursive's casual, cursive and monospace). 1.12 (0648): `doc-above` and `doc-below`,
 * the room above a document's text and below it, each a share of the window's height. 1.13 (0902): `doc-measure` up to
 * 120 characters, not 80, for a person who wants long lines on a wide window.
 */
export const THEME_API_VERSION = versionParts(POINTS['kuraa.theme']).major;
export const THEME_API_MINOR = versionParts(POINTS['kuraa.theme']).minor;

/**
 * Whether a document's Markdown marks (`**`, `*`, `[…](…)`, `#`…) are shown around what they make in the rich view
 * (0274, step 7): drawn by the page's own CSS, dimmed, not text (they are not selected, copied or typed into); hidden,
 * Kuraa's own, where a theme says nothing.
 */
export const THEME_MARKS = ['hidden', 'shown'] as const;
export type ThemeMarks = (typeof THEME_MARKS)[number];

/**
 * A document's nine colours (0439), Notion's: each a text colour (`text-red`, a span's `.red`) and a background
 * (`bg-red`, a span's `.red-background`).
 * @since kuraa.theme 1.8
 */
export const TEXT_COLOURS = ['gray', 'brown', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'red'] as const;

/** The page's colours a theme may give, light and dark (the client's style.css, which a test keeps the same). */
export const THEME_COLOURS = ['bg', 'panel', 'surface', 'text', 'muted', 'border', 'accent', 'accent-soft', 'warn', 'warn-soft', 'code-bg', 'selected', 'tok-comment', 'tok-keyword', 'tok-string', 'tok-number', 'tok-atom', 'tok-function', 'tok-definition', 'tok-builtin', 'tok-property', 'tok-type', 'tok-operator', 'tok-meta', 'tok-inserted', 'tok-deleted', 'text-gray', 'text-brown', 'text-orange', 'text-yellow', 'text-green', 'text-blue', 'text-purple', 'text-pink', 'text-red', 'bg-gray', 'bg-brown', 'bg-orange', 'bg-yellow', 'bg-green', 'bg-blue', 'bg-purple', 'bg-pink', 'bg-red'] as const;
/**
 * The page's fonts a theme may give: its interface's, its serif (a document's text), its title (a document's title and
 * headings, 0274 step 8: the text's where not given) and its monospace (code).
 */
export const THEME_FONTS = ['font', 'serif', 'title', 'mono'] as const;
export type ThemeColour = (typeof THEME_COLOURS)[number];
export type ThemeFont = (typeof THEME_FONTS)[number];
export type Colours = Record<ThemeColour, string>;
export type Fonts = Record<ThemeFont, string>;

/** The app's own colours (style.css). */
export const DEFAULT_COLOURS: { light: Colours; dark: Colours } = {
  light: { 'bg': '#fbfaf8', 'panel': '#f3f1ed', 'surface': '#fefdfa', 'text': '#1d1c1a', 'muted': '#635f58', 'border': '#e2ded6', 'accent': '#2f6f5e', 'accent-soft': '#e3efe9', 'warn': '#9a3412', 'warn-soft': '#fdeee4', 'code-bg': '#f1eee8', 'selected': '#e9e5dd', 'tok-comment': '#69645a', 'tok-keyword': '#8b3a8f', 'tok-string': '#2f7a3a', 'tok-number': '#a14d14', 'tok-atom': '#1f6fb2', 'tok-function': '#2457a6', 'tok-definition': '#6d4bb3', 'tok-builtin': '#0b6e7b', 'tok-property': '#8a5a00', 'tok-type': '#a63f1f', 'tok-operator': '#6b675f', 'tok-meta': '#8a5a00', 'tok-inserted': '#2f7a3a', 'tok-deleted': '#b42318', 'text-gray': '#6f6d68', 'text-brown': '#8a5a3c', 'text-orange': '#b0500c', 'text-yellow': '#8a6400', 'text-green': '#2f7a3a', 'text-blue': '#1f6fb2', 'text-purple': '#7a48a8', 'text-pink': '#b0306f', 'text-red': '#c0352f', 'bg-gray': '#ecebe8', 'bg-brown': '#f1e6df', 'bg-orange': '#fbe4cf', 'bg-yellow': '#faefc2', 'bg-green': '#e0eedd', 'bg-blue': '#dbebf6', 'bg-purple': '#ebe2f4', 'bg-pink': '#f8e0eb', 'bg-red': '#fbdfdc' },
  dark: { 'bg': '#171716', 'panel': '#1e1e1c', 'surface': '#222220', 'text': '#e8e6e1', 'muted': '#a5a198', 'border': '#34332f', 'accent': '#7cc4ad', 'accent-soft': '#23362f', 'warn': '#fdba8c', 'warn-soft': '#3b2418', 'code-bg': '#2a2926', 'selected': '#2e2d29', 'tok-comment': '#a39e93', 'tok-keyword': '#d9a3e0', 'tok-string': '#9fd49a', 'tok-number': '#f0b37e', 'tok-atom': '#8cc4f2', 'tok-function': '#8fb6f5', 'tok-definition': '#c7b3ff', 'tok-builtin': '#7fd3dc', 'tok-property': '#e6c27a', 'tok-type': '#f19b80', 'tok-operator': '#a8a49b', 'tok-meta': '#e6c27a', 'tok-inserted': '#9fd49a', 'tok-deleted': '#ff9b8f', 'text-gray': '#a8a69f', 'text-brown': '#cc9e80', 'text-orange': '#f0a35e', 'text-yellow': '#e2c25a', 'text-green': '#82c78c', 'text-blue': '#7fb5e8', 'text-purple': '#c3a2e8', 'text-pink': '#ec90bf', 'text-red': '#f2877f', 'bg-gray': '#30302d', 'bg-brown': '#3b2d25', 'bg-orange': '#47311d', 'bg-yellow': '#433818', 'bg-green': '#213827', 'bg-blue': '#1d3244', 'bg-purple': '#342840', 'bg-pink': '#402433', 'bg-red': '#46251f' },
};
/** The kinds of face Kuraa bundles: monospaced, for writing and code; serif and sans serif, for reading. */
export type FaceKind = 'mono' | 'serif' | 'sans';

/**
 * An axis of a variable face Kuraa bundles (0561) that a theme may set: its weight (`wght`), or one of the face's own,
 * whose tags are capitals (`CASL`). Not its slant or italic, which are a document's italics, nor its optical size or
 * width, which the page sets as it draws.
 * @since kuraa.theme 1.11
 */
export interface FaceAxis {
  /** Its tag in the font: `wght`, `CASL`. */
  tag: string;
  /** The values it takes. */
  least: number;
  most: number;
  /** Its value where a theme says nothing. */
  default: number;
  step: number;
}

/** A face Kuraa bundles (0274): its name for people, the family the page loads it as, and its list of fonts. */
export interface BundledFace {
  /** Its id among the theme editor's choices. */
  id: string;
  /** Its own name: `IBM Plex Mono`. */
  label: string;
  /** The family the page loads it as: `Kuraa Face Plex Mono`. */
  family: string;
  kind: FaceKind;
  /** The page's font list for it: the face, then the system's of its kind for what it lacks. */
  stack: string;
  /** The axes a theme may set where it is chosen, a variable face's (0561). @since kuraa.theme 1.11 */
  axes?: readonly FaceAxis[];
  /**
   * What its axes are set to where it is chosen under this name (0561): Recursive Mono is Recursive with `MONO` at 1, one
   * family offered twice, among the monospaced faces and the sans serifs. @since kuraa.theme 1.11
   */
  preset?: Readonly<Record<string, number>>;
}

/** What each kind falls back to: the system's own, for the letters a face lacks. */
export const FACE_FALLBACKS: Record<FaceKind, string> = {
  mono: "ui-monospace, 'SF Mono', Menlo, Consolas, monospace",
  serif: "Charter, 'Iowan Old Style', 'Palatino Linotype', Georgia, serif",
  sans: "system-ui, -apple-system, 'Segoe UI', sans-serif",
};

const face = (id: string, label: string, name: string, kind: FaceKind, more: Pick<BundledFace, 'axes' | 'preset'> = {}): BundledFace =>
  ({ id, label, family: `Kuraa Face ${name}`, kind, stack: `'Kuraa Face ${name}', ${FACE_FALLBACKS[kind]}`, ...more });
/** A variable face's weight, from its lightest to its heaviest. */
const weight = (least: number, most: number): FaceAxis => ({ tag: 'wght', least, most, default: 400, step: 10 });
/**
 * Recursive's axes (0561), as its makers, Arrow Type, give them: its weight; how casual its letters are (0 linear, 1
 * casual); whether they take their cursive forms (0 never, 1 always, 0.5 in italics alone); and how monospaced (0
 * proportional, 1 every letter one width).
 */
const RECURSIVE_AXES: readonly FaceAxis[] = [
  weight(300, 1000),
  { tag: 'CASL', least: 0, most: 1, default: 0, step: 0.01 },
  { tag: 'CRSV', least: 0, most: 1, default: 0.5, step: 0.5 },
  { tag: 'MONO', least: 0, most: 1, default: 0, step: 0.01 },
];

/**
 * The faces Kuraa bundles (0274): Literata, a document's default (0558); IBM Plex Mono, its code's; faces for writing and reading
 * known for their clarity, chosen by the owner (step 8); DM Mono, Drafting Mono and Recursive, the axes of the last two set
 * by a theme (0561). Each under a name of the app's own, `Kuraa Face …`: a font a
 * theme brings is loaded as `Kuraa <its family>`, so a theme that brings its own Literata (`Kuraa Literata`) is
 * never taken for Kuraa's and stays as it was; one whose family is `Face Literata` is refused (themeProblem). A theme
 * may name them, as any font. Written into the page by dev/scripts/fonts.mjs, which has the same families.
 */
export const BUNDLED_FACES: readonly BundledFace[] = [
  face('mono', 'IBM Plex Mono', 'Plex Mono', 'mono'),
  face('atkinson-mono', 'Atkinson Hyperlegible Mono', 'Atkinson Mono', 'mono'),
  face('courier-prime', 'Courier Prime', 'Courier Prime', 'mono'),
  face('dm-mono', 'DM Mono', 'DM Mono', 'mono'),
  face('drafting-mono', 'Drafting Mono', 'Drafting Mono', 'mono', { axes: [weight(100, 700)] }),
  face('recursive-mono', 'Recursive Mono', 'Recursive', 'mono', { axes: RECURSIVE_AXES, preset: { MONO: 1 } }),
  face('serif', 'IBM Plex Serif', 'Plex Serif', 'serif'),
  face('literata', 'Literata', 'Literata', 'serif', { axes: [weight(200, 900)] }),
  face('source-serif', 'Source Serif 4', 'Source Serif', 'serif', { axes: [weight(200, 900)] }),
  face('charis', 'Charis SIL', 'Charis', 'serif'),
  face('newsreader', 'Newsreader', 'Newsreader', 'serif', { axes: [weight(200, 800)] }),
  face('sans', 'IBM Plex Sans', 'Plex Sans', 'sans'),
  face('atkinson-next', 'Atkinson Hyperlegible Next', 'Atkinson Next', 'sans'),
  face('inter', 'Inter', 'Inter', 'sans', { axes: [weight(100, 900)] }),
  face('recursive', 'Recursive', 'Recursive', 'sans', { axes: RECURSIVE_AXES, preset: { MONO: 0 } }),
];

/** The families of the faces Kuraa bundles, each once: a font a theme brings may not be loaded under one of them. */
export const BUNDLED_FONTS: readonly string[] = [...new Set(BUNDLED_FACES.map((f) => f.family))];

const faceStack = (id: string): string => BUNDLED_FACES.find((f) => f.id === id)!.stack;

/**
 * The app's own fonts (style.css), Kuraa Default's (0567, the owner's "Demo"): the interface in Inter; a document's text
 * in Recursive, a little monospaced (its settings DEFAULT_AXES'); its title and headings in Literata, a serif made for
 * long reading on screens (0558); its code in IBM Plex Mono. A theme that names a face for a document's text and none
 * for its title has its title in the text's (`var(--serif)`, which the page writes and no theme may: themeFonts).
 */
export const DEFAULT_FONTS: Fonts = { font: faceStack('inter'), serif: faceStack('recursive-mono'), title: faceStack('literata'), mono: faceStack('mono') };

/**
 * The page's sizes a theme may give (0212, step 2; theme 1.1), the same in light and dark: a document's text, in px
 * at the browser's own text size (16 px), so it grows with a reader's setting; its line spacing, a multiple of the
 * text's size. Each between bounds it can be read in.
 *
 * And (0274, step 2; theme 1.4) its column, in characters of the face it is drawn in: how many of its letters, on
 * average, a line holds (`doc-measure`). It takes the place of 1.1's width in rem (`doc-width`, LEGACY_SIZES). Up to
 * 120 since 1.13 (0902): a person who wants long lines on a wide window has them; a window narrower than that has its
 * text as wide as it is, less its sides' room, as before.
 *
 * And (0196, step 13; theme 1.3), each a factor, 1 the app's own: how much larger than its text a document's headings
 * are (0 the text's size); the interface's text; its corners' roundness (0 square); its inner spacing. Each scales
 * the page's own scale of sizes (`--fs-…`, `--r-…`, `--sp-…`), within bounds where nothing is hidden or unreadable.
 *
 * And (0558; theme 1.10) the space between a document's paragraphs, in em of its text (`doc-paragraph`).
 *
 * And (0648; theme 1.12) the room around a document's text, each in hundredths of the window's height: above it
 * (`doc-above`, 12 Kuraa's own, kept between 48 and 140 px at that, in proportion at others), which brings its first
 * lines down towards the window's middle; and below it (`doc-below`, 50 Kuraa's own), so far its last line can be
 * scrolled up.
 *
 * `offered`: the narrower bounds a theme editor offers a document's sizes in (0558), where a page of writing still
 * reads well, so that nothing chosen there makes a bad page. A theme may still give any value within `least` and
 * `most`, as before.
 */
export const THEME_SIZES = {
  'doc-text': { unit: 'px', least: 13, most: 28, step: 0.5, offered: [15, 24] },
  'doc-leading': { unit: '', least: 1.2, most: 2.2, step: 0.05, offered: [1.4, 1.8] },
  'doc-measure': { unit: '', least: 50, most: 120, step: 1 },
  'doc-paragraph': { unit: 'em', least: 0.5, most: 1, step: 0.05 },
  'doc-above': { unit: '', least: 0, most: 40, step: 1 },
  'doc-below': { unit: '', least: 25, most: 90, step: 5 },
  'doc-headings': { unit: '', least: 0, most: 1.6, step: 0.05 },
  'ui-text': { unit: '', least: 0.85, most: 1.4, step: 0.05 },
  radius: { unit: '', least: 0, most: 2, step: 0.1 },
  density: { unit: '', least: 0.75, most: 1.4, step: 0.05 },
} as const;
export type ThemeSize = keyof typeof THEME_SIZES;
export type Sizes = Record<ThemeSize, number>;

/**
 * A font's axes a theme may set (0561; theme 1.11), each by its tag: a face's own, whose tags are four capitals or
 * digits beginning with a capital (`CASL`, `MONO`), set as the page draws the font (`font-variation-settings`) and
 * ignored by a font without them; and its weight (`wght`), set as the text's weight, so that bold stays bolder: a
 * document's text's (`serif`), its headings' (`title`) and its code blocks' (`mono`); not the interface's, whose
 * weights are its own. Not slant or italic, which are a document's italics; not width or optical size, which the page
 * sets. A face takes what it has of them.
 * @since kuraa.theme 1.11
 */
export const THEME_AXES = {
  own: { tag: /^[A-Z][A-Z0-9]{3}$/, least: -1000, most: 1000 },
  wght: { least: 1, most: 1000 },
  /** At most so many axes for each font. */
  most: 8,
} as const;
/**
 * A font's weight where a theme sets none: a document's text and code regular, its headings bold (0558).
 * @since kuraa.theme 1.11
 */
export const DEFAULT_WEIGHTS: Readonly<Record<Exclude<ThemeFont, 'font'>, number>> = { serif: 400, title: 700, mono: 400 };
/** The axes set for each of the page's fonts, by tag. @since kuraa.theme 1.11 */
export type Axes = Partial<Record<ThemeFont, Record<string, number>>>;
/**
 * Kuraa Default's settings of its faces' axes (0567, style.css): its text's Recursive at weight 360, a quarter
 * monospaced, not casual, cursive in italics alone. A theme that names another face for its text and sets none is drawn
 * in that face's own (axesTokens), at DEFAULT_WEIGHTS'.
 */
export const DEFAULT_AXES: Readonly<Axes> = { serif: { wght: 360, MONO: 0.25, CASL: 0, CRSV: 0.5 } };

/**
 * The bounds a theme editor offers a size in (0558): its `offered`, where it has them, else all it may be.
 * @since kuraa.theme 1.10
 */
export function offeredRange(size: ThemeSize): readonly [number, number] {
  const s: { least: number; most: number; offered?: readonly [number, number] } = THEME_SIZES[size];
  return s.offered ?? [s.least, s.most];
}
/** The app's own sizes (style.css). */
export const DEFAULT_SIZES: Sizes = { 'doc-text': 18, 'doc-leading': 1.6, 'doc-measure': 66, 'doc-paragraph': 0.75, 'doc-above': 12, 'doc-below': 50, 'doc-headings': 1, 'ui-text': 1, radius: 1, density: 1 };
/**
 * Sizes a theme may still give, though no editor offers them: 1.1's width of a document's text, in rem (0212), which
 * `doc-measure` replaced (0274). A theme that gives it has its text that wide, whatever its measure.
 */
export const LEGACY_SIZES = { 'doc-width': { unit: 'rem', least: 30, most: 80, step: 1 } } as const;
export type LegacySize = keyof typeof LEGACY_SIZES;
const SIZE_BOUNDS: Record<string, { unit: string; least: number; most: number }> = { ...THEME_SIZES, ...LEGACY_SIZES };

/**
 * A theme: its name for people, and the values it gives (the app's own for the rest).
 * @contributed what a theme's author writes (0434 §7: a new member a theme must give is optional, or a major)
 */
export interface Theme {
  label: string;
  /** What it is like, in a phrase. */
  description?: string;
  light?: Partial<Colours>;
  dark?: Partial<Colours>;
  fonts?: Partial<Fonts>;
  /** @since kuraa.theme 1.1 (`doc-headings`, `ui-text`, `radius`, `density` since 1.3; `doc-paragraph` since 1.10; `doc-above`, `doc-below` since 1.12) */
  sizes?: Partial<Sizes> & Partial<Record<LegacySize, number>>;
  /** @since kuraa.theme 1.2 */
  fontFiles?: FontFile[];
  /** @since kuraa.theme 1.5 */
  marks?: ThemeMarks;
  /**
   * The settings of a variable face's axes, for each of its fonts (0561): `{ "serif": { "CASL": 1, "wght": 380 } }`.
   * @since kuraa.theme 1.11
   */
  axes?: Axes;
}

/**
 * A font a theme brings as a file (0212, step 3), for a document's fonts alone (`serif`, `mono`), which name its
 * family: WOFF2, beside the theme (in its package, or with it in a .zip). Loaded by the page from its bytes, under a
 * name of the app's own (`fontFileFamily`), so the interface's font, in which the app's own words and warnings are
 * drawn, is never one a theme brings: a font draws any letter as any shape.
 */
export interface FontFile {
  /** The family the theme's fonts name it by: `Literata`. */
  family: string;
  /** Its file, beside the theme: `fonts/Literata-Regular.woff2`. */
  file: string;
  /** Its weight or range of weights, as CSS has them: `400`, `100 900`; normal if not said. */
  weight?: string;
  style?: 'normal' | 'italic';
  /**
   * The characters it is used for, as CSS's `unicode-range` has them (`U+0000-00FF, U+0131`): all it has where not
   * said. For a face split into several files, each with its own characters. @since kuraa.theme 1.7
   */
  unicodeRange?: string;
}

/** How many font files a theme may bring, and how large: each, and all together, in bytes. */
export const FONT_FILE_LIMITS = { files: 12, bytes: 2_000_000, total: 8_000_000 } as const;

/** Whether bytes are a WOFF2 font: its signature, `wOF2`. */
export const isWoff2 = (b: Uint8Array): boolean => b.length >= 4 && b[0] === 0x77 && b[1] === 0x4f && b[2] === 0x46 && b[3] === 0x32;

/**
 * The format of a font's bytes, by its signature (0274, step 8; theme 1.6): WOFF2; TrueType (`00 01 00 00`, or Apple's
 * `true`); OpenType (`OTTO`, its outlines CFF). An `.otf` may hold TrueType outlines and a `.ttf` OpenType's: the bytes
 * say which, not the name. Null for anything else, a collection of fonts (`.ttc`) among them, which a page loads only
 * the first of.
 */
export function fontFormat(b: Uint8Array): 'woff2' | 'ttf' | 'otf' | null {
  if (b.length < 4) return null;
  if (isWoff2(b)) return 'woff2';
  const sig = String.fromCharCode(b[0]!, b[1]!, b[2]!, b[3]!);
  if (sig === 'OTTO') return 'otf';
  if (sig === 'true' || (b[0] === 0 && b[1] === 1 && b[2] === 0 && b[3] === 0)) return 'ttf';
  return null;
}

/** Whether bytes are a font a theme may bring: WOFF2, TrueType or OpenType. */
export const isFontFile = (b: Uint8Array): boolean => fontFormat(b) !== null;

/** The content type a theme's font is served as, by its file's name. */
export const fontType = (file: string): string => (/\.ttf$/i.test(file) ? 'font/ttf' : /\.otf$/i.test(file) ? 'font/otf' : 'font/woff2');

/** The family a font a theme brings is loaded as: a name of the app's own, which no theme may name itself. */
export const fontFileFamily = (family: string): string => `Kuraa ${family}`;
const RESERVED = /^kuraa /i;
const BUNDLED = new Set<string>(BUNDLED_FONTS.map((f) => f.toLowerCase()));
/** A name a theme may not give a font: the app's own for the fonts themes bring, except its bundled faces. */
const reserved = (name: string): boolean => RESERVED.test(name) && !BUNDLED.has(name.toLowerCase());

/** The fonts a list names, without their quotes: `Literata, 'Iowan Old Style', serif` is three. */
export const fontNames = (list: string): string[] => list.split(',').map((f) => f.trim().replace(/^(['"])(.*)\1$/, '$2').trim()).filter(Boolean);

/**
 * A size as the page has it: its number and its unit (`1.65`, `46rem`); a document's text in rem, as so many px at the
 * browser's own text size (`calc(17rem / 16)`), so a reader's larger text makes it larger too.
 */
export const sizeValue = (size: ThemeSize | LegacySize, n: number): string => (size === 'doc-text' ? `calc(${n}rem / 16)` : `${n}${SIZE_BOUNDS[size]!.unit}`);

/** A theme, and the id it is known by: its component's (`acme.sepia`), or one a person gave it on this browser. */
export interface NamedTheme {
  id: string;
  theme: Theme;
}

const COLOUR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const FONT = /^[A-Za-z0-9 ,'"-]{1,200}$/;
const FAMILY = /^[A-Za-z0-9][A-Za-z0-9 -]{0,59}$/;
const FONT_FILE = /^[A-Za-z0-9_-][A-Za-z0-9._ -]{0,80}(?:\/[A-Za-z0-9_-][A-Za-z0-9._ -]{0,80}){0,3}\.(?:woff2|ttf|otf)$/;
const WEIGHT = /^[1-9]00(?: [1-9]00)?$/;
/** Characters as CSS's `unicode-range` has them: up to UNICODE_RANGES code points or ranges of them, by commas. */
export const UNICODE_RANGES = 200;
const RANGE = /^U\+[0-9A-F]{1,6}(?:-[0-9A-F]{1,6})?(?:, U\+[0-9A-F]{1,6}(?:-[0-9A-F]{1,6})?){0,199}$/;
/** The patterns a theme's values are checked by, for the JSON Schema published for its authors (0344). */
export const THEME_PATTERNS = { colour: COLOUR, font: FONT, family: FAMILY, fontFile: FONT_FILE, weight: WEIGHT, unicodeRange: RANGE } as const;
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** A colour's relative luminance (WCAG 2), from #rgb or #rrggbb. */
function luminance(hex: string): number {
  const h = hex.length === 4 ? [...hex.slice(1)].map((c) => c + c).join('') : hex.slice(1);
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.04075 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** The contrast between two colours (WCAG 2): from 1 (the same) to 21 (black on white). */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}

/**
 * What must stand out from what, and how much: text on the page as text read for hours (7:1, 0558), on a tint and
 * warnings as body text (4.5:1), the accent as a control (3:1).
 */
const LEGIBLE: [ThemeColour, ThemeColour[], number][] = [
  ['text', ['bg', 'panel', 'surface'], 7],
  ['text', ['selected', 'code-bg'], 4.5],
  ['muted', ['bg', 'panel', 'surface', 'selected'], 4.5],
  ['warn', ['bg', 'panel', 'surface', 'warn-soft'], 4.5],
  ['accent', ['bg', 'panel', 'surface'], 3],
  // A document's text colours (0439): each stands out from the page, as the accent does; the text from each background.
  ...TEXT_COLOURS.map((c): [ThemeColour, ThemeColour[], number] => [`text-${c}`, ['bg'], 3]),
  ['text', TEXT_COLOURS.map((c): ThemeColour => `bg-${c}`), 4.5],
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
 * for an editor to show as it goes (0212). `themeProblem` refuses a theme where one is not ok.
 */
export function legibility(theme: Theme, scheme: 'light' | 'dark'): LegibilityCheck[] {
  const c = coloursOf(theme, scheme);
  return LEGIBLE.flatMap(([fore, backs, least]) => backs.map((back) => {
    const ratio = contrast(c[fore], c[back]);
    return { fore, back, ratio, least, ok: ratio >= least };
  }));
}

/**
 * The colours a theme of one's own waits on (0559): a scheme's colours as last changed, kept beside the theme while
 * they cannot be read, the last readable ones in use meanwhile. Each scheme given is its whole set, as the theme's.
 */
export interface ThemeDraft {
  light?: Partial<Colours>;
  dark?: Partial<Colours>;
}

/** What is wrong with a draft, as a draft (only colours, each a colour; not whether they can be read), or null. */
export function themeDraftProblem(v: unknown): string | null {
  if (!isObject(v)) return 'a draft is a JSON object: { "light": { … }, "dark": { … } }';
  const extra = Object.keys(v).filter((k) => k !== 'light' && k !== 'dark');
  if (extra.length || !Object.keys(v).length) return 'a draft has a light, a dark, or both, and nothing else';
  for (const scheme of ['light', 'dark'] as const) {
    const c = v[scheme];
    if (c === undefined) continue;
    if (!isObject(c)) return `a draft's ${scheme} is its colours: { "bg": "#ffffff", … }`;
    for (const [k, value] of Object.entries(c)) {
      if (!(THEME_COLOURS as readonly string[]).includes(k)) return `a draft's ${scheme} has no colour "${k}"`;
      if (typeof value !== 'string' || !COLOUR.test(value)) return `a draft's ${scheme} "${k}" is a colour, #rgb or #rrggbb`;
    }
  }
  return null;
}

/**
 * The theme one of one's own was based on (0566): Kuraa's, a host's or another of one's own, by where it is from and its
 * id, and its name then (to say so where it is gone). Kept beside the theme, never in it: a theme saved as a file says
 * nothing of it. The theme editor shows what the theme changes from it, and puts a value back to its. None: Kuraa's own.
 */
export interface ThemeBase {
  from: 'kuraa' | 'host' | 'own';
  id: string;
  label: string;
}

/** What is wrong with a base (0566), or null. */
export function themeBaseProblem(v: unknown): string | null {
  if (!isObject(v)) return 'a base is a JSON object: { "from": "kuraa", "id": "sans", "label": "Kuraa Sans" }';
  if (Object.keys(v).some((k) => !['from', 'id', 'label'].includes(k))) return 'a base has a from, an id and a label, and nothing else';
  if (v.from !== 'kuraa' && v.from !== 'host' && v.from !== 'own') return 'a base is from "kuraa", "host" or "own"';
  if (typeof v.id !== 'string' || !v.id || v.id.length > 200) return 'a base has an id';
  if (typeof v.label !== 'string' || !v.label.trim() || v.label.length > 60) return 'a base has a label, up to 60 characters';
  return null;
}

/** A theme with the colours of its draft (0559) in place of its own, as it was last changed: for its editor. */
export function withDraft(theme: Theme, draft: ThemeDraft | null | undefined): Theme {
  if (!draft) return theme;
  return { ...theme, ...(draft.light ? { light: draft.light } : {}), ...(draft.dark ? { dark: draft.dark } : {}) };
}

/**
 * A theme as it is to be kept (0559): as it is, where the theme check takes it; else, where only its colours cannot be
 * read, each such scheme's colours held back as a draft, the theme kept with those it had (`kept`, the version kept
 * last; or the app's own), which can be. Null where more than its colours is wrong.
 */
export function holdUnreadable(theme: Theme, kept: Theme | null): { theme: Theme; draft: ThemeDraft | null } | null {
  if (themeProblem(theme) === null) return { theme, draft: null };
  const draft: ThemeDraft = {};
  const usable: Theme = { ...theme };
  for (const scheme of ['light', 'dark'] as const) {
    if (!isObject(theme[scheme]) || legibility(theme, scheme).every((x) => x.ok)) continue;
    draft[scheme] = theme[scheme];
    if (kept?.[scheme] !== undefined && legibility(kept, scheme).every((x) => x.ok)) usable[scheme] = kept[scheme];
    else delete usable[scheme];
  }
  if (!Object.keys(draft).length || themeDraftProblem(draft) !== null || themeProblem(usable) !== null) return null;
  return { theme: usable, draft };
}

/** What is wrong with a theme, in words for the person adding it, or null. */
export function themeProblem(v: unknown): string | null {
  if (!isObject(v)) return 'a theme is a JSON object: { "label": …, "light": { … }, "dark": { … }, "fonts": { … } }';
  const extra = Object.keys(v).filter((k) => !['$schema', 'label', 'description', 'light', 'dark', 'fonts', 'sizes', 'fontFiles', 'marks', 'axes'].includes(k));
  if (extra.length) return `a theme has only a label, a description, light, dark, fonts, sizes, font files, marks and axes; not ${extra.map((k) => `"${k}"`).join(', ')}`;
  if (typeof v.label !== 'string' || !v.label.trim() || v.label.length > 60) return 'a theme needs a label (its name, up to 60 characters)';
  if (v.description !== undefined && (typeof v.description !== 'string' || v.description.length > 200)) return 'its description is a phrase, up to 200 characters';
  if (v.light === undefined && v.dark === undefined && v.fonts === undefined && v.sizes === undefined && v.marks === undefined && v.axes === undefined) return 'it gives nothing: light colours, dark colours, fonts, sizes, marks or axes';
  if (v.axes !== undefined) {
    const why = axesProblem(v.axes);
    if (why) return why;
  }
  if (v.marks !== undefined && !(THEME_MARKS as readonly unknown[]).includes(v.marks)) return `its marks are "shown" or "hidden", not ${JSON.stringify(v.marks)}`;
  if (v.sizes !== undefined) {
    if (!isObject(v.sizes)) return 'its sizes are an object: { "doc-text": 18 }';
    for (const [k, value] of Object.entries(v.sizes)) {
      const size = Object.hasOwn(SIZE_BOUNDS, k) ? SIZE_BOUNDS[k]! : null;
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
      if (fontNames(value).some(reserved)) return `its font "${k}" names a font beginning "Kuraa", which is the app's own name for the fonts a theme brings`;
    }
  }
  if (v.fontFiles !== undefined) {
    const files = v.fontFiles;
    if (!Array.isArray(files)) return 'its font files are a list: [{ "family": "Literata", "file": "fonts/Literata.woff2" }]';
    if (files.length > FONT_FILE_LIMITS.files) return `it brings ${files.length} font files, where at most ${FONT_FILE_LIMITS.files} are taken`;
    const fonts = isObject(v.fonts) ? (v.fonts as Partial<Fonts>) : {};
    const named = (k: ThemeFont) => fontNames(fonts[k] ?? '').map((f) => f.toLowerCase());
    for (const f of files as unknown[]) {
      if (!isObject(f)) return 'each font file is an object: { "family": "Literata", "file": "fonts/Literata.woff2" }';
      const odd = Object.keys(f).filter((k) => !['family', 'file', 'weight', 'style', 'unicodeRange'].includes(k));
      if (odd.length) return `a font file has only a family, a file, a weight, a style and a unicodeRange; not ${odd.map((k) => `"${k}"`).join(', ')}`;
      if (typeof f.family !== 'string' || !FAMILY.test(f.family) || RESERVED.test(f.family)) return `a font file's family is a name (letters, digits, spaces and dashes, up to 60), not ${JSON.stringify(f.family)}`;
      if (BUNDLED.has(fontFileFamily(f.family).toLowerCase())) return `"${f.family}" is the name of one of Kuraa's own fonts: give the font it brings another`;
      if (typeof f.file !== 'string' || !FONT_FILE.test(f.file) || f.file.split('/').some((p) => p === '.' || p === '..')) return `the font file of "${f.family}" is a .woff2, .ttf or .otf file beside the theme (fonts/${f.family}.woff2), not ${JSON.stringify(f.file)}`;
      if (f.weight !== undefined && (typeof f.weight !== 'string' || !WEIGHT.test(f.weight))) return `the weight of "${f.family}" is a weight or two, 100 to 900 (400, or 100 900), not ${JSON.stringify(f.weight)}`;
      if (f.style !== undefined && f.style !== 'normal' && f.style !== 'italic') return `the style of "${f.family}" is normal or italic, not ${JSON.stringify(f.style)}`;
      if (f.unicodeRange !== undefined && (typeof f.unicodeRange !== 'string' || !RANGE.test(f.unicodeRange))) return `the unicodeRange of "${f.family}" is characters as CSS has them, by commas (U+0000-00FF, U+0131), up to ${UNICODE_RANGES}`;
      const family = f.family.toLowerCase();
      // A family no document's list names is kept, not loaded (0556): chosen again, it is there.
      if (named('font').includes(family)) return `"${f.family}" is a font it brings, which may be a document's (serif, title, mono) but not the app's own (font), in which its words and warnings are drawn`;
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

/** Why a theme's axes are not ones it may give (0561), or null. */
function axesProblem(axes: unknown): string | null {
  if (!isObject(axes)) return 'its axes are an object, for each font: { "serif": { "CASL": 1, "wght": 380 } }';
  for (const [f, set] of Object.entries(axes)) {
    if (!(THEME_FONTS as readonly string[]).includes(f)) return `"${f}" is not one of the page's fonts (${THEME_FONTS.join(', ')})`;
    if (!isObject(set)) return `its axes for "${f}" are an object, by tag: { "CASL": 1 }`;
    const tags = Object.keys(set);
    if (tags.length > THEME_AXES.most) return `it sets ${tags.length} axes for "${f}", where at most ${THEME_AXES.most} are taken`;
    for (const [tag, n] of Object.entries(set)) {
      const own = THEME_AXES.own.tag.test(tag);
      if (!own && tag !== 'wght') return `"${tag}" is not an axis a theme may set: a face's own (four capitals or digits, CASL) or its weight (wght); slant, italic, width and optical size are the page's`;
      if (tag === 'wght' && f === 'font') return 'the interface’s font takes no weight (wght): its weights are its own';
      const { least, most } = own ? THEME_AXES.own : THEME_AXES.wght;
      if (typeof n !== 'number' || !Number.isFinite(n) || n < least || n > most) return `its axis "${tag}" for "${f}" is a number from ${least} to ${most}, not ${JSON.stringify(n)}`;
    }
  }
  return null;
}

/**
 * A font's axes as the page sets them (0561): its own as `font-variation-settings` (`"CASL" 1, "MONO" 0`, or `normal`),
 * and its weight, where set.
 * @since kuraa.theme 1.11
 */
export function axesValue(set: Record<string, number> | undefined): { settings: string; weight: number | null } {
  const own = Object.entries(set ?? {}).filter(([tag]) => THEME_AXES.own.tag.test(tag));
  return { settings: own.length ? own.map(([tag, n]) => `"${tag}" ${n}`).join(', ') : 'normal', weight: set?.wght ?? null };
}

/**
 * The page's tokens for a theme's axes (0561): `--serif-axes`, `--serif-weight`… for those it sets. A face it names and
 * sets no axes for is drawn as that face is, at DEFAULT_WEIGHTS': not in Kuraa Default's settings of its own face (0567,
 * DEFAULT_AXES). A title it names a face for and sets no axes for is drawn as that face is; a title that follows the
 * text's face (it names one for the text and none for the title) takes the text's axes too.
 * @since kuraa.theme 1.11
 */
export function axesTokens(theme: Theme): Record<string, string> {
  const out: Record<string, string> = {};
  const named = (f: ThemeFont) => !!theme.fonts?.[f]?.trim();
  for (const f of THEME_FONTS) {
    const set = theme.axes?.[f];
    if (!set) {
      if (named(f) && DEFAULT_AXES[f]) {
        out[`--${f}-axes`] = 'normal';
        if (f !== 'font') out[`--${f}-weight`] = String(DEFAULT_WEIGHTS[f]);
      }
      continue;
    }
    const { settings, weight } = axesValue(set);
    out[`--${f}-axes`] = settings;
    if (weight !== null && f !== 'font') out[`--${f}-weight`] = String(weight);
  }
  if (!theme.axes?.title) {
    if (named('title')) out['--title-axes'] = 'normal';
    else if (named('serif')) out['--title-axes'] = 'var(--serif-axes)';
  }
  return out;
}

/**
 * A theme's fonts as the page draws them (0567): each it names, Kuraa Default's for the rest; its title the text's
 * (`var(--serif)`) where it names a face for its text and none for its title, as a theme's title followed its text's
 * before Kuraa Default's title had a face of its own.
 */
export function themeFonts(theme: Theme): Fonts {
  const fonts: Fonts = { ...DEFAULT_FONTS };
  for (const f of THEME_FONTS) {
    const v = theme.fonts?.[f]?.trim();
    if (v) fonts[f] = f === 'font' ? v : withFontFiles(v, theme.fontFiles);
  }
  if (theme.fonts?.serif?.trim() && !theme.fonts?.title?.trim()) fonts.title = 'var(--serif)';
  return fonts;
}

/** The page's tokens a theme sets in a scheme, by their names in CSS (`--bg`): its colours there, its fonts, its sizes and its axes. */
export function themeTokens(theme: Theme, scheme: 'light' | 'dark'): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, value] of Object.entries(theme[scheme] ?? {})) out[`--${k}`] = value;
  for (const [k, value] of Object.entries(theme.fonts ?? {})) out[`--${k}`] = k === 'font' ? value : withFontFiles(value, theme.fontFiles);
  // A title that follows the text's face (0567): the page's own title, Literata, is not the text's.
  if (theme.fonts?.serif?.trim() && !theme.fonts?.title?.trim()) out['--title'] = 'var(--serif)';
  for (const [k, value] of Object.entries(theme.sizes ?? {})) out[`--${k}`] = sizeValue(k as ThemeSize | LegacySize, value);
  return { ...out, ...axesTokens(theme) };
}

/** A document's list of fonts, those a theme brings as files named as the page loads them (`"Kuraa Literata"`), the rest as written. */
export function withFontFiles(list: string, files: FontFile[] | undefined): string {
  if (!files?.length) return list;
  const brought = new Set(files.map((f) => f.family.toLowerCase()));
  return list.split(',').map((raw) => {
    const name = fontNames(raw)[0];
    return name && brought.has(name.toLowerCase()) ? ` "${fontFileFamily(files.find((f) => f.family.toLowerCase() === name.toLowerCase())!.family)}"` : raw;
  }).join(',').trim();
}

// ── Styles (0212, step 4): CSS of a host's owner's, full access, as code is. Not checked as a theme is, as nothing
// in CSS can be made safe: added only by the host's owner, and shown only to those who choose it.

/** The style contract's version: a manifest's `"contracts": { "style": "1.0" }`. What a style may rely on is the page's tokens alone (`var(--accent)`). */
export const STYLE_API_VERSION = versionParts(POINTS['kuraa.style']).major;
export const STYLE_API_MINOR = versionParts(POINTS['kuraa.style']).minor;

/** The largest style a host takes, in bytes. */
export const STYLE_LIMIT = 512_000;

/** A style the host offers: its component's id, and its name and description for people. */
export interface NamedStyle {
  id: string;
  label: string;
  description?: string;
}
