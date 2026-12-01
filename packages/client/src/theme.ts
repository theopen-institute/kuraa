// The page's theme (docs/decisions/0196-components-from-elsewhere.md, step 4; 0202): its colours, fonts and sizes,
// chosen by each person in Settings › You, kept in this browser for them alone (0173). They choose among the themes the
// host's owner added (components, offered to everyone using the host) and their own, added here from a file or made in
// a theme editor, which never leave this browser. A theme is data, checked (themeProblem) before it is shown or kept:
// colours, font names and sizes, nothing that runs or fetches. Shown by setting the page's tokens on the document (`--bg`, `--serif`…), for the scheme the
// system is in now, again when it changes.
import { browserStorage } from '@kuraa/feature-kit/storage';
import { coloursOf, DEFAULT_FONTS, DEFAULT_SIZES, sizeValue, THEME_SIZES, themeProblem, themeTokens, type NamedTheme, type Theme, type ThemeSize } from '@kuraa/feature-kit/theme';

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

/**
 * A theme kept as one of this person's own (a theme editor's, 0202): replacing the one of theirs it was made from, if
 * given and still there, else added; checked first. Chosen, as what was just made is what they want to see.
 */
export function saveOwnTheme(theme: Theme, replacing: string | null): NamedTheme | { problem: string } {
  const problem = themeProblem(theme);
  if (problem) return { problem };
  const own = ownThemes();
  let saved: NamedTheme;
  if (replacing && own.some((t) => t.id === replacing)) {
    saved = { id: replacing, theme };
    browserStorage().local.set(OWN_KEY, JSON.stringify(own.map((t) => (t.id === replacing ? saved : t))));
  } else {
    let n = own.length + 1;
    while (own.some((t) => t.id === `own-${n}`)) n++;
    saved = { id: `own-${n}`, theme };
    browserStorage().local.set(OWN_KEY, JSON.stringify([...own, saved]));
  }
  chooseTheme({ from: 'own', id: saved.id, theme });
  return saved;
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
/** A theme being edited (0202), shown in place of the chosen one, in the scheme being edited, until it is left. */
let previewing: { theme: Theme; scheme: 'light' | 'dark' } | null = null;
let set: string[] = [];
let watching = false;

const systemScheme = (): 'light' | 'dark' => (typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

/** Every token a theme makes in a scheme, the app's own among them, and the scheme itself: nothing of the system's shows through. */
function allTokens(theme: Theme, scheme: 'light' | 'dark'): Record<string, string> {
  const out: Record<string, string> = { 'color-scheme': scheme };
  for (const [k, value] of Object.entries(coloursOf(theme, scheme))) out[`--${k}`] = value;
  for (const [k, value] of Object.entries({ ...DEFAULT_FONTS, ...theme.fonts })) out[`--${k}`] = value;
  for (const [k, n] of Object.entries({ ...DEFAULT_SIZES, ...theme.sizes })) out[`--${k}`] = sizeValue(k as ThemeSize, n);
  return out;
}

function paint(): void {
  const root = document.documentElement;
  for (const name of set) root.style.removeProperty(name);
  set = [];
  const tokens = previewing ? allTokens(previewing.theme, previewing.scheme) : shown ? themeTokens(shown, systemScheme()) : {};
  for (const [name, value] of Object.entries(tokens)) {
    root.style.setProperty(name, value);
    set.push(name);
  }
}

function watch(): void {
  if (!watching && typeof matchMedia === 'function') {
    watching = true;
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', paint);
  }
}

const COLOUR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const FONT = /^[A-Za-z0-9 ,'"-]{1,200}$/;

/** A theme being made, what is not yet a colour or a font name left out (half a colour typed): only those reach the page. */
function previewable(theme: Theme): Theme {
  const pick = (o: Record<string, unknown> | undefined, ok: RegExp) => Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => typeof v === 'string' && ok.test(v)));
  const sizes = Object.fromEntries(Object.entries(theme.sizes ?? {}).filter(([k, n]) => Object.hasOwn(THEME_SIZES, k) && typeof n === 'number' && n >= THEME_SIZES[k as ThemeSize].least && n <= THEME_SIZES[k as ThemeSize].most));
  return { label: theme.label, light: pick(theme.light, COLOUR), dark: pick(theme.dark, COLOUR), fonts: pick(theme.fonts, FONT), sizes };
}

/**
 * The page shown in a theme while it is edited (0202), in a scheme whatever the system's is: every token set, the
 * app's own among them. Not refused for legibility, as it is being made; but only colours, font names and sizes within
 * bounds reach the page, each as one token's value. Null: the theme chosen, again.
 */
export function previewTheme(theme: Theme | null, scheme: 'light' | 'dark' = systemScheme()): void {
  previewing = theme ? { theme: previewable(theme), scheme } : null;
  watch();
  paint();
}

/** Show a theme (null: the app's own) on this page, following the system's light or dark as it changes. */
export function applyTheme(theme: Theme | null): void {
  shown = theme && themeProblem(theme) === null ? theme : null;
  watch();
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
