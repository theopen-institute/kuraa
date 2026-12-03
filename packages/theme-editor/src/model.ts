// The theme editor's model (0212): a theme as it is being made (a draft), and the theme it makes. Plain data, no DOM.
import { THEME_COLOURS, THEME_FONTS, THEME_SIZES, type Colours, type FontFile, type Fonts, type Sizes, type Theme, type ThemeColour, type ThemeSize } from '@kuraa/feature-kit/theme';

/** The page's colours as people think of them, each in one group. A test keeps every colour in exactly one. */
export const GROUPS: { id: 'page' | 'text' | 'accent' | 'warnings' | 'code'; colours: ThemeColour[] }[] = [
  { id: 'page', colours: ['bg', 'panel', 'surface', 'border', 'selected'] },
  { id: 'text', colours: ['text', 'muted'] },
  { id: 'accent', colours: ['accent', 'accent-soft'] },
  { id: 'warnings', colours: ['warn', 'warn-soft'] },
  { id: 'code', colours: ['code-bg', ...THEME_COLOURS.filter((c) => c.startsWith('tok-'))] },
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
  return { label: theme.label, description: theme.description ?? '', light: colours(theme.light), dark: colours(theme.dark), fonts, sizes, fontFiles: (theme.fontFiles ?? []).map((f) => ({ ...f })), marks: theme.marks === 'shown' };
}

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
  return theme;
}

/** A colour written #rrggbb, as a colour picker takes it (#abc is #aabbcc). */
export const longHex = (v: string): string => (v.length === 4 ? `#${[...v.slice(1)].map((c) => c + c).join('')}` : v).toLowerCase();

/** What a theme is saved as: its name, in letters and dashes (`warm-paper.json`). */
export function fileName(theme: Theme, extension: 'json' | 'zip' = 'json'): string {
  const slug = theme.label.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  return `${slug || 'theme'}.${extension}`;
}

/** A theme as its file has it: what Add a theme from a file… takes, and a host's package's `theme`. */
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

/** A list of fonts with a family first in it, quoted where it has a space, unless it names it already. */
export function withFamilyFirst(list: string, family: string): string {
  const names = list.split(',').map((f) => f.trim().replace(/^(['"])(.*)\1$/, '$2').toLowerCase());
  if (names.includes(family.toLowerCase())) return list;
  return `${family.includes(' ') ? `'${family}'` : family}, ${list}`;
}
