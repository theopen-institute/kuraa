// The theme editor's model (0202): a theme as it is being made (a draft), and the theme it makes. Plain data, no DOM.
import { THEME_COLOURS, THEME_FONTS, THEME_SIZES, type Colours, type Fonts, type Sizes, type Theme, type ThemeColour, type ThemeSize } from '@kuraa/feature-kit/theme';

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
}

const COLOUR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const FONT = /^[A-Za-z0-9 ,'"-]{1,200}$/;

export const isColour = (v: string): boolean => COLOUR.test(v);
export const isFont = (v: string): boolean => FONT.test(v);
/** A size the page has, within its bounds (0202, step 2). */
export const isSize = (k: string, n: unknown): n is number => Object.hasOwn(THEME_SIZES, k) && typeof n === 'number' && n >= THEME_SIZES[k as ThemeSize].least && n <= THEME_SIZES[k as ThemeSize].most;

/** A theme to start from, as a draft: only what it gives, and only what the page has. */
export function draftOf(theme: Theme): Draft {
  const colours = (c: Partial<Colours> | undefined) => Object.fromEntries(Object.entries(c ?? {}).filter(([k]) => (THEME_COLOURS as readonly string[]).includes(k))) as Partial<Colours>;
  const fonts = Object.fromEntries(Object.entries(theme.fonts ?? {}).filter(([k]) => (THEME_FONTS as readonly string[]).includes(k))) as Partial<Fonts>;
  const sizes = Object.fromEntries(Object.entries(theme.sizes ?? {}).filter(([k, n]) => isSize(k, n))) as Partial<Sizes>;
  return { label: theme.label, description: theme.description ?? '', light: colours(theme.light), dark: colours(theme.dark), fonts, sizes };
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
  return theme;
}

/** A colour written #rrggbb, as a colour picker takes it (#abc is #aabbcc). */
export const longHex = (v: string): string => (v.length === 4 ? `#${[...v.slice(1)].map((c) => c + c).join('')}` : v).toLowerCase();

/** What a theme is saved as: its name, in letters and dashes (`warm-paper.json`). */
export function fileName(theme: Theme): string {
  const slug = theme.label.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  return `${slug || 'theme'}.json`;
}

/** A theme as its file has it: what Add a theme from a file… takes, and a host's package's `theme`. */
export const themeText = (theme: Theme): string => `${JSON.stringify(theme, null, 2)}\n`;
