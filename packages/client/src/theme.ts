// The page's theme (docs/decisions/0196-components-from-elsewhere.md, step 4): its colours and fonts, chosen by each
// person in Settings › You, kept in this browser for them alone (0173). They choose among the themes the host's owner
// added (components, offered to everyone using the host) and their own, added here from a file, which never leave
// this browser. A theme is data, checked (themeProblem) before it is shown or kept: colours and font names, nothing
// that runs or fetches. Shown by setting the page's tokens on the document (`--bg`, `--serif`…), for the scheme the
// system is in now, again when it changes.
import { browserStorage } from '@kuraa/feature-kit/storage';
import { coloursOf, DEFAULT_FONTS, themeProblem, themeTokens, type NamedTheme, type Theme } from '@kuraa/feature-kit/theme';

/** The theme chosen: where it is from, its id, and the theme as it was when chosen (shown at once as the page opens). */
export interface ThemeChoice {
  from: 'host' | 'own';
  id: string;
  theme: Theme;
}

const CHOSEN_KEY = 'kuraa:theme';
const OWN_KEY = 'kuraa:themes';

const parse = (text: string | null): unknown => {
  try {
    return text === null ? null : (JSON.parse(text) as unknown);
  } catch {
    return null;
  }
};

/** The themes this person added in this browser, each checked again as it is read. */
export function ownThemes(): NamedTheme[] {
  const v = parse(browserStorage().local.get(OWN_KEY));
  if (!Array.isArray(v)) return [];
  return v.filter((t): t is NamedTheme => !!t && typeof (t as NamedTheme).id === 'string' && themeProblem((t as NamedTheme).theme) === null);
}

/** A theme added from a file's text: kept, and given an id of its own; else what is wrong with it, in words. */
export function addOwnTheme(text: string): NamedTheme | { problem: string } {
  const v = parse(text);
  if (v === null) return { problem: 'it is not JSON' };
  const problem = themeProblem(v);
  if (problem) return { problem };
  const own = ownThemes();
  let n = own.length + 1;
  while (own.some((t) => t.id === `own-${n}`)) n++;
  const added = { id: `own-${n}`, theme: v as Theme };
  browserStorage().local.set(OWN_KEY, JSON.stringify([...own, added]));
  return added;
}

/** One of this person's own themes forgotten; the app's own shown, where it was the one chosen. */
export function removeOwnTheme(id: string): void {
  browserStorage().local.set(OWN_KEY, JSON.stringify(ownThemes().filter((t) => t.id !== id)));
  const chosen = chosenTheme();
  if (chosen?.from === 'own' && chosen.id === id) chooseTheme(null);
}

/** The theme chosen in this browser, or null for the app's own. */
export function chosenTheme(): ThemeChoice | null {
  const v = parse(browserStorage().local.get(CHOSEN_KEY)) as ThemeChoice | null;
  if (!v || (v.from !== 'host' && v.from !== 'own') || typeof v.id !== 'string' || themeProblem(v.theme) !== null) return null;
  return v;
}

/** Choose a theme (null: the app's own), kept in this browser and shown now. */
export function chooseTheme(choice: ThemeChoice | null): void {
  if (choice) browserStorage().local.set(CHOSEN_KEY, JSON.stringify(choice));
  else browserStorage().local.remove(CHOSEN_KEY);
  applyTheme(choice?.theme ?? null);
}

let shown: Theme | null = null;
let set: string[] = [];
let watching = false;
const listeners = new Set<() => void>();

const isDark = () => typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;

function paint(): void {
  const root = document.documentElement;
  for (const name of set) root.style.removeProperty(name);
  set = [];
  if (shown) {
    for (const [name, value] of Object.entries(themeTokens(shown, isDark() ? 'dark' : 'light'))) {
      root.style.setProperty(name, value);
      set.push(name);
    }
  }
  for (const fn of [...listeners]) fn();
}

/**
 * The scheme and the theme's colours and fonts the page shows now, by their names in a theme (for block renderers:
 * 0196, step 12).
 */
export function shownTheme(): { scheme: 'light' | 'dark'; tokens: { [name: string]: string } } {
  const scheme = isDark() ? 'dark' : 'light';
  return { scheme, tokens: { ...coloursOf(shown ?? { label: '' }, scheme), ...DEFAULT_FONTS, ...(shown?.fonts ?? {}) } };
}

/** Kuraa's own light theme, the same for everyone: what drawings kept for renders are drawn with. */
export function keptTheme(): { scheme: 'light'; tokens: { [name: string]: string } } {
  return { scheme: 'light', tokens: { ...coloursOf({ label: '' }, 'light'), ...DEFAULT_FONTS } };
}

/** Told when the theme shown changes, or the system's scheme: returns how to stop. */
export function onThemeShown(fn: () => void): () => void {
  listeners.add(fn);
  if (!watching && typeof matchMedia === 'function') {
    watching = true;
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', paint);
  }
  return () => listeners.delete(fn);
}

/** Show a theme (null: the app's own) on this page, following the system's light or dark as it changes. */
export function applyTheme(theme: Theme | null): void {
  shown = theme && themeProblem(theme) === null ? theme : null;
  if (!watching && typeof matchMedia === 'function') {
    watching = true;
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', paint);
  }
  paint();
}

/**
 * As the page opens: the theme chosen shown at once, as it was when chosen; then, once the host has said which themes
 * it offers, one of the host's brought up to date, or the app's own where the host no longer offers it.
 */
export async function startTheme(hostThemes: () => Promise<NamedTheme[]>): Promise<void> {
  const chosen = chosenTheme();
  applyTheme(chosen?.theme ?? null);
  if (chosen?.from !== 'host') return;
  let offered: NamedTheme[];
  try {
    offered = await hostThemes();
  } catch {
    return;
  }
  const now = offered.find((t) => t.id === chosen.id);
  if (!now || themeProblem(now.theme) !== null) chooseTheme(null);
  else if (JSON.stringify(now.theme) !== JSON.stringify(chosen.theme)) chooseTheme({ ...chosen, theme: now.theme });
}
