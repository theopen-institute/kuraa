// The theme editor's model (0212): a theme as it is being made (a draft), and the theme it makes. Plain data, no DOM.
import { DEFAULT_COLOURS, DEFAULT_FONTS, DEFAULT_SIZES, THEME_COLOURS, THEME_FONTS, THEME_SIZES, UNICODE_RANGES, fontNames, themeProblem, type Axes, type Colours, type FontFile, type Fonts, type Sizes, type Theme, type ThemeColour, type ThemeSize } from '@kuraa-writer/theme-kit';

/** The page's colours as people think of them, each in one group. A test keeps every colour in exactly one. */
export const GROUPS: { id: 'page' | 'text' | 'accent' | 'warnings' | 'code' | 'marked'; colours: ThemeColour[] }[] = [
  { id: 'page', colours: ['bg', 'panel', 'surface', 'border', 'selected'] },
  { id: 'text', colours: ['text', 'muted'] },
  { id: 'accent', colours: ['accent', 'accent-soft'] },
  { id: 'warnings', colours: ['warn', 'warn-soft'] },
  { id: 'code', colours: ['code-bg', ...THEME_COLOURS.filter((c) => c.startsWith('tok-'))] },
  // A document's text colours and backgrounds (0439): `[words]{.red}`, `{.red-background}`.
  { id: 'marked', colours: THEME_COLOURS.filter((c) => c.startsWith('text-') || c.startsWith('bg-')) },
];

/** A theme's sizes in two groups, so that the app's are not taken for a document's: a document's text (`doc-…`), and
 * the interface around it, the sidebar's text among them (`ui-text`, `radius`, `density`). Every size in one. */
export type SizeGroup = 'document' | 'interface';
export const SIZE_GROUPS: { id: SizeGroup; sizes: ThemeSize[] }[] = [
  { id: 'document', sizes: (Object.keys(THEME_SIZES) as ThemeSize[]).filter((z) => z.startsWith('doc-')) },
  { id: 'interface', sizes: (Object.keys(THEME_SIZES) as ThemeSize[]).filter((z) => !z.startsWith('doc-')) },
];

/** A theme being made: every part present, empty where the theme says nothing (Kuraa's own shown there). */
export interface Draft {
  label: string;
  description: string;
  light: Partial<Colours>;
  dark: Partial<Colours>;
  fonts: Partial<Fonts>;
  sizes: Partial<Sizes>;
  /** The fonts it brings as files (0212, step 3); their bytes are kept beside the draft, in the same order. */
  fontFiles: FontFile[];
  /** A document's Markdown marks shown in the rich view (0274, step 7; theme 1.5). */
  marks: boolean;
  /** The settings of a variable face's axes, for each font (0561; theme 1.11). */
  axes: Axes;
}

const COLOUR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const FONT = /^[A-Za-z0-9 ,'"-]{1,200}$/;

export const isColour = (v: string): boolean => COLOUR.test(v);
export const isFont = (v: string): boolean => FONT.test(v);
/** A size the page has, within its bounds (0212, step 2). */
export const isSize = (k: string, n: unknown): n is number => Object.hasOwn(THEME_SIZES, k) && typeof n === 'number' && n >= THEME_SIZES[k as ThemeSize].least && n <= THEME_SIZES[k as ThemeSize].most;

/** A theme to start from, as a draft: only what it gives, and only what the page has. */
export function draftOf(theme: Theme): Draft {
  const colours = (c: Partial<Colours> | undefined) => Object.fromEntries(Object.entries(c ?? {}).filter(([k]) => (THEME_COLOURS as readonly string[]).includes(k))) as Partial<Colours>;
  const fonts = Object.fromEntries(Object.entries(theme.fonts ?? {}).filter(([k]) => (THEME_FONTS as readonly string[]).includes(k))) as Partial<Fonts>;
  const sizes = Object.fromEntries(Object.entries(theme.sizes ?? {}).filter(([k, n]) => isSize(k, n))) as Partial<Sizes>;
  return { label: theme.label, description: theme.description ?? '', light: colours(theme.light), dark: colours(theme.dark), fonts, sizes, fontFiles: (theme.fontFiles ?? []).map((f) => ({ ...f })), marks: theme.marks === 'shown', axes: axesOf(theme.axes) };
}

/** A font's axes that a theme may give (0561): each font's alone, as the check takes them. */
function axesOf(axes: Axes | undefined): Axes {
  const out: Axes = {};
  for (const f of THEME_FONTS) {
    const set = axes?.[f];
    if (set && isAxes(f, set)) out[f] = { ...set };
  }
  return out;
}
/** Whether a font's axes are ones a theme may give. */
const isAxes = (f: (typeof THEME_FONTS)[number], set: Record<string, number>): boolean => themeProblem({ label: 'x', axes: { [f]: set } }) === null;

/**
 * The theme a draft makes: its name trimmed, a description only if it has one, a scheme or the fonts only where it
 * gives something (so a theme made for light alone stays one), and only values that are colours, font names and sizes
 * within their bounds.
 */
export function themeOf(draft: Draft): Theme {
  const theme: Theme = { label: draft.label.trim() };
  const description = draft.description.trim();
  if (description) theme.description = description;
  for (const scheme of ['light', 'dark'] as const) {
    const given = Object.entries(draft[scheme]).filter(([, v]) => typeof v === 'string' && isColour(v));
    if (given.length) theme[scheme] = Object.fromEntries(given.map(([k, v]) => [k, v.toLowerCase()]));
  }
  const fonts = Object.entries(draft.fonts).map(([k, v]) => [k, (v ?? '').trim()] as const).filter(([, v]) => v && isFont(v));
  if (fonts.length) theme.fonts = Object.fromEntries(fonts);
  const sizes = Object.entries(draft.sizes).filter(([k, n]) => isSize(k, n));
  if (sizes.length) theme.sizes = Object.fromEntries(sizes);
  if (draft.fontFiles.length) theme.fontFiles = draft.fontFiles.map((f) => ({ ...f }));
  if (draft.marks) theme.marks = 'shown';
  const axes = axesOf(Object.fromEntries(Object.entries(draft.axes).filter(([, set]) => set && Object.keys(set).length)));
  if (Object.keys(axes).length) theme.axes = axes;
  return theme;
}

/** A colour written #rrggbb, as a colour picker takes it (#abc is #aabbcc). */
export const longHex = (v: string): string => (v.length === 4 ? `#${[...v.slice(1)].map((c) => c + c).join('')}` : v).toLowerCase();

/** What a theme is saved as: its name, in letters and dashes (`warm-paper.json`). */
export function fileName(theme: Theme, extension: 'json' | 'zip' = 'json'): string {
  const slug = theme.label.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  return `${slug || 'theme'}.${extension}`;
}

/** A theme as its file has it: what New theme…'s file takes, and a host's package's `theme`. */
export const themeText = (theme: Theme): string => `${JSON.stringify(theme, null, 2)}\n`;

/** Weights by the words font files are named with, heaviest-named first so `ExtraBold` is not taken for `Bold`. */
const WEIGHTS: [RegExp, string][] = [[/variable|\bvf\b|\[wght/i, '100 900'], [/extra-?bold|ultra-?bold/i, '800'], [/semi-?bold|demi-?bold/i, '600'], [/black|heavy/i, '900'], [/bold/i, '700'], [/medium/i, '500'], [/extra-?light|ultra-?light/i, '200'], [/light/i, '300'], [/thin|hairline/i, '100']];

/**
 * A font added from its file (0212, step 3): its family, weight and style as its name says them, as font files are
 * named (`Literata-SemiBoldItalic.woff2`: Literata, 600, italic), and where it goes beside the theme (`fonts/…`),
 * a name none of `taken` has.
 */
export function fontFileOf(name: string, taken: readonly string[]): FontFile {
  const ext = /\.(ttf|otf)$/i.exec(name)?.[1]?.toLowerCase() ?? 'woff2';
  const stem = name.replace(/\.(?:woff2|ttf|otf)$/i, '');
  // Named Family-Style (Literata-SemiBoldItalic), or Family[axes] or Family_Style for a variable one.
  const dash = stem.indexOf('-');
  const [familyPart, stylePart] = dash > 0 ? [stem.slice(0, dash), stem.slice(dash + 1)] : [stem.replace(/\[.*\]$/, ''), /\[.*\]$/.test(stem) ? 'Variable' : ''];
  const family = familyPart.replace(/_/g, ' ').replace(/[^A-Za-z0-9 -]/g, '').replace(/^[^A-Za-z0-9]+/, '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Font';
  const weight = WEIGHTS.find(([re]) => re.test(stylePart))?.[1] ?? '400';
  const base = stem.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[.-]+/, '').slice(0, 70) || 'font';
  let file = `fonts/${base}.${ext}`;
  for (let n = 2; taken.includes(file); n++) file = `fonts/${base}-${n}.${ext}`;
  return { family, file, weight, ...(/italic|oblique/i.test(stylePart) ? { style: 'italic' as const } : {}) };
}

// ── Fonts as their files say they are (0407): read by the editor (read.ts) from the font itself, its name table, its
// weight and its characters, not guessed from its file's name, which says too little where it is named as a font
// service names its pieces (`ia-writer-mono-latin-400-italic.woff2`). The name is the fallback where a file says
// nothing readable.

/** What a font file says of itself. */
export interface FontFacts {
  /** Its family, by its typographic family name (or its family name, weights and styles taken off); null if none is readable. */
  family: string | null;
  /** Its weight, or the range of a variable font's weights, as a theme has them: `400`, `100 900`. */
  weight: string;
  style: 'normal' | 'italic';
  /** A variable font, by its weight axis: its weights, not one. */
  variable: boolean;
  /** Monospaced: every glyph as wide as the others. */
  fixed: boolean;
  /** The characters it has, as code points. */
  codePoints: readonly number[];
}

/** Words a family name may end in that are its weight or style, the typographic name not given. */
const STYLE_WORDS = /\s+(?:thin|hairline|(?:extra|ultra)[ -]?light|light|book|regular|normal|medium|(?:semi|demi)[ -]?bold|(?:extra|ultra)[ -]?bold|bold|black|heavy|italic|oblique)$/i;

/** A family name as a theme takes it (letters, digits, spaces and dashes, up to 60), or null where nothing is left. */
function familyName(raw: string): string | null {
  const name = raw.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/_/g, ' ').replace(/[^A-Za-z0-9 -]/g, '').replace(/^[^A-Za-z0-9]+/, '').replace(/\s+/g, ' ').trim().slice(0, 60).trim();
  return name || null;
}

/**
 * A font's family from its name table: its typographic family (name 16) where it has one; else its family (name 1),
 * any weight or style its maker put at its end taken off (`Source Sans Pro Light` is Source Sans Pro).
 */
export function familyOf(family: string | null | undefined, typographic: string | null | undefined): string | null {
  const preferred = typographic && familyName(typographic);
  if (preferred) return preferred;
  let name = family ? familyName(family) : null;
  while (name && STYLE_WORDS.test(name) && name.replace(STYLE_WORDS, '').trim()) name = name.replace(STYLE_WORDS, '').trim();
  return name;
}

const hundreds = (n: number) => String(Math.min(900, Math.max(100, Math.round(n / 100) * 100)));

/** A font's weight as a theme has it: its weight axis's range, if it has one, else its weight class, to the hundred. */
export function weightOf(weightClass: number | undefined, axis?: { min: number; max: number }): string {
  if (axis && axis.max > axis.min) {
    const [least, most] = [hundreds(axis.min), hundreds(axis.max)];
    return least === most ? least : `${least} ${most}`;
  }
  return hundreds(weightClass && weightClass > 0 ? weightClass : 400);
}

/** Code points as CSS's `unicode-range` has them (`U+20-7E, U+A0`), or null where they would take more than a theme allows. */
export function unicodeRangeOf(codePoints: readonly number[]): string | null {
  const sorted = [...new Set(codePoints)].filter((c) => c >= 0 && c <= 0x10ffff).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const ranges: [number, number][] = [];
  for (const c of sorted) {
    const last = ranges.at(-1);
    if (last && c === last[1] + 1) last[1] = c;
    else ranges.push([c, c]);
  }
  if (ranges.length > UNICODE_RANGES) return null;
  const hex = (n: number) => n.toString(16).toUpperCase();
  return ranges.map(([a, b]) => (a === b ? `U+${hex(a)}` : `U+${hex(a)}-${hex(b)}`)).join(', ');
}

/** A font file to bring, from what it says of itself where it says it, else from its name as fontFileOf reads it. */
export function fontFileFrom(name: string, facts: FontFacts | null, taken: readonly string[]): FontFile {
  const guessed = fontFileOf(name, taken);
  if (!facts?.family) return guessed;
  return { family: facts.family, file: guessed.file, weight: facts.weight, ...(facts.style === 'italic' ? { style: 'italic' as const } : {}) };
}

/** A file to add: its name, its path in a folder chosen or dropped ('' for one on its own), and what it says of itself. */
export interface FontCandidate {
  name: string;
  path: string;
  facts: FontFacts | null;
}

/** Whether a file is named as a font a theme takes, and not hidden (`._Literata.ttf`, the Mac's shadow of one). */
export const isFontName = (name: string): boolean => /\.(?:woff2|ttf|otf)$/i.test(name) && !name.startsWith('.');

/** The formats a font may come in, the one taken first where a font comes in several: WOFF2, the smallest. */
const FORMATS = ['woff2', 'otf', 'ttf'];
const formatOf = (name: string) => FORMATS.indexOf(/\.([^.]+)$/.exec(name)?.[1]?.toLowerCase() ?? '');
/** A file's place without its extension: one font in several formats sits beside itself so (`static/a.woff2`, `static/a.ttf`). */
const stemOf = (c: FontCandidate) => (c.path || c.name).replace(/\.[^./]+$/, '').toLowerCase();

/**
 * Of the fonts chosen, those to add; those there again in another format (left out, WOFF2 taken over OpenType, OpenType
 * over TrueType), as font downloads give each font in several (Fontsource's: `.woff2`, `.woff` and `.ttf` side by
 * side); and those a variable font chosen with them covers (left out): a static font of a family and style a variable
 * font has, and any in a `static` folder beside variable fonts, as font families come (Google Fonts' folders: the
 * variable fonts, and `static/` with each weight again, by optical size too).
 */
export function fontsToAdd<T extends FontCandidate>(chosen: readonly T[]): { add: T[]; again: T[]; covered: T[] } {
  const best = new Map<string, T>();
  for (const c of chosen) {
    const had = best.get(stemOf(c));
    if (!had || formatOf(c.name) < formatOf(had.name)) best.set(stemOf(c), c);
  }
  const again = chosen.filter((c) => best.get(stemOf(c)) !== c);
  const once = chosen.filter((c) => best.get(stemOf(c)) === c);
  const variable = once.filter((c) => c.facts?.variable);
  const covers = (c: T) => !c.facts?.variable && variable.length > 0 && (
    c.path.split('/').slice(0, -1).some((p) => p.toLowerCase() === 'static')
    || variable.some((v) => !!c.facts?.family && v.facts!.family === c.facts.family && v.facts!.style === c.facts.style));
  return { add: once.filter((c) => !covers(c)), again, covered: once.filter(covers) };
}

/** One family a theme brings: its files (with their places in fontFiles), each as a style once. */
export interface BroughtFamily {
  family: string;
  files: { file: FontFile; n: number }[];
  /** Its styles, each once, lightest first and upright before italic. */
  styles: { weight: string; italic: boolean }[];
}

/** The fonts a theme brings, by family, in the order they were added. */
export function familiesOf(files: readonly FontFile[]): BroughtFamily[] {
  const out: BroughtFamily[] = [];
  files.forEach((file, n) => {
    let family = out.find((f) => f.family.toLowerCase() === file.family.toLowerCase());
    if (!family) out.push((family = { family: file.family, files: [], styles: [] }));
    family.files.push({ file, n });
    const weight = file.weight ?? '400';
    const italic = file.style === 'italic';
    if (!family.styles.some((s) => s.weight === weight && s.italic === italic)) family.styles.push({ weight, italic });
  });
  for (const f of out) f.styles.sort((a, b) => parseInt(a.weight) - parseInt(b.weight) || a.weight.length - b.weight.length || Number(a.italic) - Number(b.italic));
  return out;
}

/** A list of fonts without a family in it; '' where nothing else is left in it. */
export function withoutFamily(list: string, family: string): string {
  return list.split(',').filter((raw) => fontNames(raw)[0]?.toLowerCase() !== family.toLowerCase()).map((s) => s.trim()).filter(Boolean).join(', ');
}

/** A list of fonts with a family first, in place of the brought families it began with. */
export function withBroughtFirst(list: string, family: string, brought: readonly string[]): string {
  const isBrought = (raw: string) => brought.some((b) => b.toLowerCase() === fontNames(raw)[0]?.toLowerCase());
  const parts = list.split(',').map((s) => s.trim()).filter(Boolean);
  while (parts.length && isBrought(parts[0]!)) parts.shift();
  return [family.includes(' ') ? `'${family}'` : family, ...parts].join(', ');
}

/**
 * Files of one face (a family, weight and style) that would each be loaded in place of the others: a face split into
 * files by script. Each is to say its characters (`unicodeRange`), so each is used for its own.
 */
export function splitFaces(files: readonly FontFile[]): number[] {
  const key = (f: FontFile) => `${f.family.toLowerCase()}|${f.weight ?? '400'}|${f.style ?? 'normal'}`;
  const counts = new Map<string, number>();
  for (const f of files) counts.set(key(f), (counts.get(key(f)) ?? 0) + 1);
  return files.flatMap((f, n) => ((counts.get(key(f)) ?? 0) > 1 ? [n] : []));
}

// ── A theme's base (0565): the theme it was made from, which the theme itself never names. The editor shows what the
// theme changes from it, puts a value back to its, and, where another is chosen, keeps what was changed and takes the
// rest from that one. Each value by a key of its own: `light:bg`, `dark:bg`, `font:serif`, `size:doc-text`,
// `axes:serif`, `marks`.

/** Every value a theme may give, by its key. */
export const VALUE_KEYS: readonly string[] = [
  ...(['light', 'dark'] as const).flatMap((s) => THEME_COLOURS.map((c) => `${s}:${c}`)),
  ...THEME_FONTS.map((f) => `font:${f}`),
  ...Object.keys(THEME_SIZES).map((z) => `size:${z}`),
  ...THEME_FONTS.map((f) => `axes:${f}`),
  'marks',
];

const split = (key: string): readonly [string, string] => {
  const at = key.indexOf(':');
  return at < 0 ? [key, ''] : [key.slice(0, at), key.slice(at + 1)];
};

/** A value as the draft gives it (undefined: it gives none, and the app's own is shown). */
function givenOf(d: Draft, key: string): unknown {
  const [kind, name] = split(key);
  if (kind === 'light' || kind === 'dark') return d[kind][name as ThemeColour];
  if (kind === 'font') return d.fonts[name as keyof Fonts];
  if (kind === 'size') return d.sizes[name as ThemeSize];
  if (kind === 'axes') return d.axes[name as keyof Axes];
  return d.marks;
}

/** A value given (undefined: none), a copy of it. */
function give(d: Draft, key: string, v: unknown): void {
  const [kind, name] = split(key);
  const set = (o: Record<string, unknown>) => {
    if (v === undefined) delete o[name];
    else o[name] = typeof v === 'object' && v ? { ...v } : v;
  };
  if (kind === 'light' || kind === 'dark') set(d[kind]);
  else if (kind === 'font') set(d.fonts);
  else if (kind === 'size') set(d.sizes);
  else if (kind === 'axes') set(d.axes as Record<string, unknown>);
  else d.marks = !!v;
}

/** A value as it is shown, Kuraa's own where the draft gives none, written one way (colours long, axes in order). */
export function shownValue(d: Draft, key: string): string {
  const [kind, name] = split(key);
  const v = givenOf(d, key);
  if (kind === 'light' || kind === 'dark') return longHex((v as string | undefined) ?? DEFAULT_COLOURS[kind][name as ThemeColour]);
  // The app's own words and a title the theme does not give: the system's, the text's; else Kuraa's faces.
  if (kind === 'font') return (v as string | undefined)?.trim() || (name === 'serif' || name === 'mono' ? DEFAULT_FONTS[name] : '');
  if (kind === 'size') return String((v as number | undefined) ?? DEFAULT_SIZES[name as ThemeSize]);
  if (kind === 'axes') return JSON.stringify(Object.entries((v as Record<string, number> | undefined) ?? {}).sort(([a], [b]) => a.localeCompare(b)));
  return String(!!v);
}

/** The keys of the values a draft changes from its base. */
export function changedFrom(d: Draft, base: Draft): Set<string> {
  return new Set(VALUE_KEYS.filter((k) => shownValue(d, k) !== shownValue(base, k)));
}

/** One value put back to its base's: the base's own, or none where the base gives none. */
export function resetTo(d: Draft, base: Draft, key: string): void {
  give(d, key, givenOf(base, key));
}

/**
 * A draft moved to another base: what it changes from `from` kept, every other value `to`'s; its name and description
 * its own. Its fonts: `to`'s, and of its own those `from` did not bring (added by the person) or that a font list it
 * keeps names; each with its bytes (any kind, in fontFiles' order); one `to` brings in the same family, weight and
 * style left out, a file named as one of `to`'s renamed. With `from` the draft itself, every value and font `to`'s.
 */
export function rebase<T>(d: Draft, fonts: readonly T[], from: Draft, to: Draft, toFonts: readonly T[]): { draft: Draft; fonts: T[] } {
  const changed = changedFrom(d, from);
  const out = draftOf({ label: d.label });
  out.description = d.description;
  for (const k of VALUE_KEYS) give(out, k, givenOf(changed.has(k) ? d : to, k));
  const fromFamilies = new Set(from.fontFiles.map((f) => f.family.toLowerCase()));
  const named = new Set(THEME_FONTS.filter((f) => changed.has(`font:${f}`)).flatMap((f) => fontNames(d.fonts[f] ?? '').map((n) => n.toLowerCase())));
  const face = (f: FontFile) => `${f.family.toLowerCase()}|${f.weight ?? '400'}|${f.style ?? 'normal'}`;
  const toFaces = new Set(to.fontFiles.map(face));
  out.fontFiles = to.fontFiles.map((f) => ({ ...f }));
  const outFonts = [...toFonts];
  d.fontFiles.forEach((f, n) => {
    const family = f.family.toLowerCase();
    if ((fromFamilies.has(family) && !named.has(family)) || toFaces.has(face(f)) || fonts[n] === undefined) return;
    let file = f.file;
    const taken = out.fontFiles.map((x) => x.file);
    for (let i = 2; taken.includes(file); i++) file = f.file.replace(/(\.[^./]+)$/, `-${i}$1`);
    out.fontFiles.push({ ...f, file });
    outFonts.push(fonts[n]!);
  });
  return { draft: out, fonts: outFonts };
}
