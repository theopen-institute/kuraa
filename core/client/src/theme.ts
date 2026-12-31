// The page's theme (docs/decisions/0196-components-from-elsewhere.md, step 4; 0212): its colours, fonts and sizes,
// chosen by each person in Settings › You, kept in this browser for them alone (0173). They choose among the themes the
// host's owner added (components, offered to everyone using the host) and their own, added here from a file or made in
// a theme editor, which never leave this browser. A theme is data, checked (themeProblem) before it is shown or kept:
// colours, font names, sizes and fonts it brings as files, nothing that runs or fetches. Shown by setting the page's
// tokens on the document (`--bg`, `--serif`…), for the scheme chosen in Settings › You (0302): light, dark, or the
// system's, followed as it changes. A document's fonts are the theme's alone (0302: no font of one's own over it).
import { unzipSync } from 'fflate';
import { browserStorage } from '@kuraa-writer/feature-kit/storage';
import { axesTokens, BUNDLED_FACES, coloursOf, DEFAULT_FONTS, DEFAULT_SIZES, FONT_FILE_LIMITS, fontFileFamily, fontNames, holdUnreadable, isFontFile, sizeValue, THEME_SIZES, themeBaseProblem, themeFonts, themeDraftProblem, themeProblem, themeTokens, type FontFile, type NamedTheme, type Theme, type ThemeBase, type ThemeDraft, type ThemeSize } from '@kuraa-writer/theme-kit';
import { S } from './strings.js';
import { forgetOwnFonts, keepOwnFonts, ownFont } from './themeFonts.js';
import { measureDocChar } from './docMeasure.js';
import type { OwnTheme } from '@kuraa-writer/core-routes';

/**
 * The theme chosen: where it is from (a host's, your own, or one that comes with the app, 0558), its id, and the theme
 * as it was when chosen (shown at once as the page opens).
 */
export interface ThemeChoice {
  from: 'host' | 'own' | 'kuraa';
  id: string;
  theme: Theme;
}

/**
 * What a theme editor starts from (0212): a theme, the person's own one it changes (null: one made anew), and the
 * theme whose fonts it brings, wherever those are kept (null: none); and the theme it is based on (0566: null, Kuraa's
 * own), and every theme it could be based on, as the chooser has them.
 */
export interface EditStart {
  theme: Theme;
  own: string | null;
  source: ThemeChoice | null;
  base: ThemeBase | null;
  bases: ThemeChoice[];
}

/** What went wrong, in words for the person, where a theme was not kept. */
export type Refused = { problem: string };

/**
 * One of your own themes, the colours it waits on (0559: those last changed, while they cannot be read), and the theme
 * it was based on (0566), kept beside it, never in it: as your settings' routes send it (core-routes' HUB_YOURS).
 */
export type { OwnTheme } from '@kuraa-writer/core-routes';

/**
 * Where your own themes are kept where the hub keeps your settings (0471, step 5; 0205's `themes/`): in your settings'
 * store, so that they follow you to each of your computers. This browser keeps a copy of the list (shown at once as a
 * page opens); their fonts are had from the store. Elsewhere, this browser keeps them, as before.
 */
export interface ThemeKeeper {
  list(): Promise<OwnTheme[]>;
  /** One kept, with its fonts in its `fontFiles`' order, or (null) those it has, its draft (0559), or none, and its base (0566), or none; your themes now. */
  save(id: string, theme: Theme, fonts: ArrayBuffer[] | null, draft: ThemeDraft | null, base: ThemeBase | null): Promise<OwnTheme[]>;
  remove(id: string): Promise<OwnTheme[]>;
  font(id: string, file: string): Promise<ArrayBuffer>;
}
let keeper: ThemeKeeper | null = null;

/** The themes this browser had sent to your settings' store, once (0471, step 5): a computer joining takes yours. */
const SENT_KEY = 'kuraa:themes-sent';

/**
 * Your themes kept by your settings' store from now (null: in this browser). The first time, those this browser kept are
 * added to it (under an id of their own where the store has another theme by theirs), and the copy here made the store's.
 */
export async function setThemeKeeper(k: ThemeKeeper | null): Promise<void> {
  keeper = k;
  if (!k) return;
  try {
    if (browserStorage().local.get(SENT_KEY) !== '1') {
      let there = await k.list();
      for (const t of ownThemes()) {
        const same = there.find((x) => x.id === t.id);
        if (same && JSON.stringify(same.theme) === JSON.stringify(t.theme)) continue;
        const fonts = await Promise.all((t.theme.fontFiles ?? []).map((_, n) => ownFont(t.id, n))).catch(() => null);
        // Its fonts not kept here (a shared computer keeps none): it goes as it was shown here, without them.
        const { fontFiles: _files, ...bare } = t.theme;
        const id = same ? newId(there) : t.id;
        there = await k.save(id, fonts ? t.theme : bare, fonts ?? [], t.draft ?? null, t.base ?? null);
        const chosen = chosenTheme();
        if (id !== t.id && chosen?.from === 'own' && chosen.id === t.id) setChosen({ ...chosen, id });
      }
      browserStorage().local.set(SENT_KEY, '1');
    }
    await refreshOwnThemes();
  } catch {
    // Not reached now: asked again as your settings are.
  }
}

/** An id for a theme of yours none of `own` has: random, so two computers making one apart never make the same. */
function newId(own: NamedTheme[]): string {
  for (;;) {
    const id = `own-${Math.random().toString(36).slice(2, 10)}`;
    if (!own.some((t) => t.id === id)) return id;
  }
}

/**
 * Your themes as your settings' store has them now (another computer of yours may have changed them): the copy here
 * made theirs, the one chosen shown as it is now, or the app's own where it is gone.
 */
export async function refreshOwnThemes(): Promise<void> {
  if (!keeper) return;
  const k = keeper;
  const list = await k.list().catch(() => null);
  if (!list || keeper !== k) return;
  takeOwnList(list);
}

function takeOwnList(list: OwnTheme[]): void {
  const before = browserStorage().local.get(OWN_KEY);
  const now = JSON.stringify(list);
  if (before !== now) browserStorage().local.set(OWN_KEY, now);
  const chosen = chosenTheme();
  if (chosen?.from === 'own') {
    const there = list.find((t) => t.id === chosen.id);
    if (!there) setChosen(null);
    else if (JSON.stringify(there.theme) !== JSON.stringify(chosen.theme)) setChosen({ ...chosen, theme: there.theme });
  }
  if (before !== now) told();
}

const CHOSEN_KEY = 'kuraa:theme';
const OWN_KEY = 'kuraa:themes';
const SCHEME_KEY = 'kuraa:scheme';
/** The colours of the page's first screen, before its code runs (1134): read by apps/web/public/first-screen.js. */
const FIRST_KEY = 'kuraa:first-screen';

/** Light or dark, or the system's (0302): chosen in Settings › You, kept in this browser for this person alone. */
export type SchemeChoice = 'light' | 'dark' | 'system';

const parse = (text: string | null): unknown => {
  try {
    return text === null ? null : (JSON.parse(text) as unknown);
  } catch {
    return null;
  }
};

/** The themes this person added in this browser, each checked again as it is read; a draft (0559) or base (0566) that is not one, left out. */
export function ownThemes(): OwnTheme[] {
  const v = parse(browserStorage().local.get(OWN_KEY));
  if (!Array.isArray(v)) return [];
  return v
    .filter((t): t is OwnTheme => !!t && typeof (t as OwnTheme).id === 'string' && themeProblem((t as OwnTheme).theme) === null)
    .map(({ draft, base, ...t }) => ({
      ...t,
      ...(draft !== undefined && themeDraftProblem(draft) === null ? { draft } : {}),
      ...(base !== undefined && themeBaseProblem(base) === null ? { base } : {}),
    }));
}

/** A theme as a base (0566): where it is from, its id and its name; null for Kuraa's own. */
export const baseOf = (choice: ThemeChoice | null): ThemeBase | null => (choice ? { from: choice.from, id: choice.id, label: choice.theme.label } : null);
/** A base's key, as the theme chooser's list has them: '' for Kuraa's own, else `<from>:<id>`. */
export const baseKey = (base: Pick<ThemeBase, 'from' | 'id'> | null): string => (base ? `${base.from}:${base.id}` : '');

/** The colours one of your themes waits on (0559), or null: for its editor to start from, and the chooser to say so. */
export function ownDraft(id: string): ThemeDraft | null {
  return ownThemes().find((t) => t.id === id)?.draft ?? null;
}

/** What is wrong with the fonts given for a theme (0212, step 3), or null: one for each of its font files, each a font (WOFF2, TTF or OTF) within the limits. */
function fontsProblem(theme: Theme, fonts: ArrayBuffer[]): string | null {
  const files = theme.fontFiles ?? [];
  if (fonts.length !== files.length) return `it names ${files.length} font files, and ${fonts.length} came with it`;
  let total = 0;
  for (const [n, bytes] of fonts.entries()) {
    if (!isFontFile(new Uint8Array(bytes, 0, Math.min(4, bytes.byteLength)))) return `its font ${files[n]!.file} is not a WOFF2, TTF or OTF font`;
    if (bytes.byteLength > FONT_FILE_LIMITS.bytes) return `its font ${files[n]!.file} is larger than a theme's font may be (${FONT_FILE_LIMITS.bytes / 1e6} MB)`;
    total += bytes.byteLength;
  }
  return total > FONT_FILE_LIMITS.total ? `its fonts are larger together than a theme's may be (${FONT_FILE_LIMITS.total / 1e6} MB)` : null;
}

/**
 * A theme kept as one of this person's own, with the fonts it brings (in its `fontFiles`' order): replacing the one of
 * theirs it was made from, if given and still there, else added; checked first. Chosen, as what was just made or added
 * is what they want to see. `fontsKept`: the fonts are those `replacing` has kept already, not written again (the theme
 * editor saves as it changes, 0405, mostly what is not its fonts). `hold` (the theme editor's, 0559): where only its
 * colours cannot be read, kept all the same, those of each such scheme held back as its draft and the version kept last's
 * (or the app's own) in use meanwhile; `held` says why. Else, as from a file, refused. `base` (0566): the theme it was
 * based on, kept beside it (null: Kuraa's own, or none known, as for one from a file).
 */
export async function saveOwnTheme(theme: Theme, replacing: string | null, fonts: ArrayBuffer[] = [], fontsKept = false, hold = false, base: ThemeBase | null = null): Promise<(OwnTheme & { held?: string }) | Refused> {
  const own = ownThemes();
  const kept = (replacing && own.find((t) => t.id === replacing)?.theme) || null;
  const held = hold ? holdUnreadable(theme, kept) : null;
  const usable = held?.theme ?? theme;
  const draft = held?.draft ?? null;
  const problem = (held ? null : themeProblem(theme)) ?? fontsProblem(usable, fonts);
  if (problem) return { problem };
  const why = draft ? (themeProblem(theme) ?? undefined) : undefined;
  let id = replacing && own.some((t) => t.id === replacing) ? replacing : null;
  if (!id && keeper) id = newId(own);
  if (!id) {
    let n = own.length + 1;
    while (own.some((t) => t.id === `own-${n}`)) n++;
    id = `own-${n}`;
  }
  if (keeper) {
    try {
      takeOwnList(await keeper.save(id, usable, fontsKept && id === replacing ? null : fonts, draft, base));
    } catch (e) {
      return { problem: `it could not be kept with your settings: ${(e as Error).message}` };
    }
    chooseTheme({ from: 'own', id, theme: usable });
    return { id, theme: usable, ...(draft ? { draft } : {}), ...(base ? { base } : {}), ...(why ? { held: why } : {}) };
  }
  try {
    if (!(fontsKept && id === replacing) && !(await keepOwnFonts(id, fonts))) return { problem: 'the fonts it brings cannot be kept in this browser (it keeps nothing past the page here)' };
  } catch (e) {
    return { problem: `the fonts it brings could not be kept: ${(e as Error).message}` };
  }
  const saved: OwnTheme = { id, theme: usable, ...(draft ? { draft } : {}), ...(base ? { base } : {}) };
  const now = ownThemes();
  browserStorage().local.set(OWN_KEY, JSON.stringify(now.some((t) => t.id === id) ? now.map((t) => (t.id === id ? saved : t)) : [...now, saved]));
  chooseTheme({ from: 'own', id, theme: usable });
  return { ...saved, ...(why ? { held: why } : {}) };
}

const changeListeners = new Set<() => void>();
/**
 * Told each time a theme is chosen, or one of one's own removed: the theme chooser, drawn again as the theme editor is
 * left while its last save is under way (0405), or a theme it made forgotten (0409), shows what is so now.
 */
export function onThemesChanged(fn: () => void): () => void {
  changeListeners.add(fn);
  return () => changeListeners.delete(fn);
}
const told = () => {
  for (const fn of changeListeners) fn();
};

/** The largest theme file taken: a .zip with its fonts, or its JSON. */
const MOST_FILE = FONT_FILE_LIMITS.total + 1_000_000;

/**
 * A theme added from a file: its JSON, or a .zip of it (`theme.json`, at the top or in one folder) with the fonts it
 * brings beside it (0212, step 3). Kept and chosen; else what is wrong with it, in words.
 */
export async function addOwnThemeFile(file: Blob & { name?: string }): Promise<NamedTheme | Refused> {
  if (file.size > MOST_FILE) return { problem: `it is larger than a theme with its fonts may be (${MOST_FILE / 1e6} MB)` };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const zipped = bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (!zipped) {
    const v = parse(new TextDecoder().decode(bytes));
    if (v === null) return { problem: 'it is not JSON, nor a .zip of a theme' };
    if ((v as Theme).fontFiles?.length && themeProblem(v) === null) return { problem: 'it brings fonts: add it as a .zip with them beside its theme.json' };
    return saveOwnTheme(v as Theme, null);
  }
  let entries: Record<string, Uint8Array>;
  try {
    // Only what a theme may hold is unpacked, each no larger than it may be, nor all of them together.
    let room = MOST_FILE;
    entries = unzipSync(bytes, { filter: (f) => {
      const most = /(^|\/)theme\.json$/.test(f.name) ? 200_000 : /\.(?:woff2|ttf|otf)$/i.test(f.name) ? FONT_FILE_LIMITS.bytes : 0;
      if (f.originalSize > Math.min(most, room)) return false;
      room -= f.originalSize;
      return true;
    } });
  } catch (e) {
    return { problem: `it could not be read as a .zip: ${(e as Error).message}` };
  }
  const json = Object.keys(entries).filter((n) => /(^|\/)theme\.json$/.test(n) && n.split('/').length <= 2).sort((a, b) => a.length - b.length)[0];
  if (!json) return { problem: 'the .zip has no theme.json, at its top or in one folder' };
  const v = parse(new TextDecoder().decode(entries[json]));
  if (v === null) return { problem: `its ${json} is not JSON` };
  const problem = themeProblem(v);
  if (problem) return { problem };
  const theme = v as Theme;
  const folder = json.slice(0, json.length - 'theme.json'.length);
  const fonts: ArrayBuffer[] = [];
  for (const f of theme.fontFiles ?? []) {
    const found = entries[folder + f.file];
    if (!found) return { problem: `its font ${f.file} is not in the .zip beside its theme.json` };
    fonts.push(found.slice().buffer);
  }
  return saveOwnTheme(theme, null, fonts);
}

/** One of this person's own themes forgotten, with its fonts; the app's own shown, where it was the one chosen. */
export function removeOwnTheme(id: string): void {
  browserStorage().local.set(OWN_KEY, JSON.stringify(ownThemes().filter((t) => t.id !== id)));
  if (keeper) void keeper.remove(id).then(takeOwnList, () => undefined);
  else void forgetOwnFonts(id).catch(() => undefined);
  const chosen = chosenTheme();
  if (chosen?.from === 'own' && chosen.id === id) chooseTheme(null);
  told();
}

/**
 * The themes that come with Kuraa beside its own (0558), each a whole set of a document's face and sizes over the app's
 * colours: Kuraa Sans, in Inter; Kuraa Serif, in Literata, titles and all (0820); Kuraa Draft, in IBM Plex Mono, as
 * Kuraa's own was until 0558. Chosen as any theme is, and always as they are here now, whatever was kept when one was
 * chosen.
 */
export function kuraaThemes(): NamedTheme[] {
  const face = (id: string) => BUNDLED_FACES.find((f) => f.id === id)!.stack;
  return [
    { id: 'sans', theme: { label: S.theme.kuraaSans, description: S.theme.kuraaSansAbout, fonts: { serif: face('inter') }, sizes: { 'doc-text': 17, 'doc-leading': 1.6, 'doc-measure': 66, 'doc-paragraph': 0.75 } } },
    { id: 'serif', theme: { label: S.theme.kuraaSerif, description: S.theme.kuraaSerifAbout, fonts: { serif: face('literata') }, sizes: { 'doc-text': 18, 'doc-leading': 1.6, 'doc-measure': 66, 'doc-paragraph': 0.75 } } },
    { id: 'draft', theme: { label: S.theme.kuraaDraft, description: S.theme.kuraaDraftAbout, fonts: { serif: face('mono') }, sizes: { 'doc-text': 17, 'doc-leading': 1.65, 'doc-measure': 64, 'doc-paragraph': 0.75 } } },
  ];
}

/** The theme chosen in this browser, or null for the app's own. */
export function chosenTheme(): ThemeChoice | null {
  const v = parse(browserStorage().local.get(CHOSEN_KEY)) as ThemeChoice | null;
  if (v?.from === 'kuraa') {
    const now = kuraaThemes().find((t) => t.id === v.id);
    return now ? { from: 'kuraa', id: now.id, theme: now.theme } : null;
  }
  if (!v || (v.from !== 'host' && v.from !== 'own') || typeof v.id !== 'string' || themeProblem(v.theme) !== null) return null;
  return v;
}

/** Choose a theme (null: the app's own), kept in this browser and shown now; your settings told (`onThemeChosen`). */
export function chooseTheme(choice: ThemeChoice | null): void {
  setChosen(choice);
  for (const fn of chosenListeners) fn(choice);
}

/** The theme chosen kept and shown, nothing told but the theme chooser. */
function setChosen(choice: ThemeChoice | null): void {
  if (choice) browserStorage().local.set(CHOSEN_KEY, JSON.stringify(choice));
  else browserStorage().local.remove(CHOSEN_KEY);
  applyTheme(choice);
  told();
}

const chosenListeners = new Set<(choice: ThemeChoice | null) => void>();
/** Told when a theme is chosen here (not when one chosen on another computer of yours is taken): for your settings (0471, step 5). */
export function onThemeChosen(fn: (choice: ThemeChoice | null) => void): () => void {
  chosenListeners.add(fn);
  return () => chosenListeners.delete(fn);
}

/** The theme your settings say you chose (on another computer of yours, or here), taken and shown where it is another. */
export function takeChosenTheme(setting: { from: 'app' } | ThemeChoice): void {
  const choice = setting.from === 'app' ? null : (setting as ThemeChoice);
  if (choice && themeProblem(choice.theme) !== null) return;
  if (JSON.stringify(choice) === JSON.stringify(chosenTheme())) return;
  setChosen(choice);
}

// ── Fonts a theme brings (0212, step 3): loaded from their bytes, under the app's own name for each
// (fontFileFamily), so nothing is fetched from elsewhere and the interface's font is never one of them. Until a font
// has loaded, the next in its list is drawn.

/** Where a theme's font files come from, by where the theme is from, its id, and the file's place in its list. */
export type FontSource = (from: ThemeChoice['from'], id: string, n: number) => Promise<ArrayBuffer>;
/** A host's from the host (set as the page starts); one's own from this browser; the app's bring none. */
let hostFonts: ((id: string, n: number) => Promise<ArrayBuffer>) | null = null;
const fontSource: FontSource = (from, id, n) => (from === 'own' ? yourFont(id, n) : from === 'kuraa' ? Promise.reject(new Error('the app’s themes bring no fonts')) : hostFonts ? hostFonts(id, n) : Promise.reject(new Error('no host yet')));
/** A font of a theme of your own: from your settings' store where it keeps them, else this browser. */
function yourFont(id: string, n: number): Promise<ArrayBuffer> {
  if (!keeper) return ownFont(id, n);
  const chosen = chosenTheme();
  const file = (ownThemes().find((t) => t.id === id)?.theme ?? (chosen?.from === 'own' && chosen.id === id ? chosen.theme : null))?.fontFiles?.[n]?.file;
  return file ? keeper.font(id, file) : Promise.reject(new Error('no such font'));
}

/** The fonts a theme brings, as their bytes, in its `fontFiles`' order: for a theme editor to start from (0212). */
export async function fontsOf(choice: ThemeChoice): Promise<ArrayBuffer[]> {
  return Promise.all((choice.theme.fontFiles ?? []).map((_, n) => fontSource(choice.from, choice.id, n)));
}

/** Fonts loaded into the page for one purpose: those loaded last, and how often they were asked for. */
interface FontSlot {
  faces: FontFace[];
  asked: number;
}
/** The theme's shown (or being edited). */
const themeSlot: FontSlot = { faces: [], asked: 0 };

/**
 * The fonts of the theme shown (or being edited) loaded, those of the one before let go. A family no document's list
 * names (0556) is not loaded for a theme shown; while one is edited, every family is, to be drawn as soon as it is
 * chosen (its fonts are loaded again only as its files change, not as its lists do).
 */
function loadFonts(theme: Theme | null, get: (n: number) => Promise<ArrayBuffer>, all = false): Promise<void> {
  const named = new Set((['serif', 'title', 'mono'] as const).flatMap((f) => fontNames(theme?.fonts?.[f] ?? '').map((x) => x.toLowerCase())));
  const files = (theme?.fontFiles ?? []).map((file, n) => ({ file, n })).filter(({ file }) => all || named.has(file.family.toLowerCase()));
  return loadInto(themeSlot, files, get);
}

/** Font files loaded into a slot from their bytes, those it had let go. */
async function loadInto(slot: FontSlot, files: { file: FontFile; n: number }[], get: (n: number) => Promise<ArrayBuffer>): Promise<void> {
  const asked = ++slot.asked;
  if (typeof document === 'undefined' || !document.fonts || typeof FontFace === 'undefined') return;
  for (const face of slot.faces) document.fonts.delete(face);
  slot.faces = [];
  let total = 0;
  for (const { file, n } of files) {
    try {
      const bytes = await get(n);
      if (asked !== slot.asked) return;
      total += bytes.byteLength;
      // Checked here too, wherever they came from: a font, and no larger than a theme's may be.
      if (!isFontFile(new Uint8Array(bytes, 0, Math.min(4, bytes.byteLength))) || bytes.byteLength > FONT_FILE_LIMITS.bytes || total > FONT_FILE_LIMITS.total) throw new Error('not a font within the limits');
      const face = new FontFace(fontFileFamily(file.family), bytes, { weight: file.weight ?? 'normal', style: file.style ?? 'normal', ...(file.unicodeRange ? { unicodeRange: file.unicodeRange } : {}) });
      await face.load();
      if (asked !== slot.asked) return;
      document.fonts.add(face);
      slot.faces.push(face);
    } catch (e) {
      console.warn(`[kuraa] the theme's font ${file.file} was not loaded: ${(e as Error).message}`);
    }
  }
}

let shown: ThemeChoice | null = null;
/** A theme being edited (0212), shown in place of the chosen one, in the scheme being edited, until it is left. */
let previewing: { theme: Theme; scheme: 'light' | 'dark'; fonts: ArrayBuffer[] } | null = null;
let set: string[] = [];
let watching = false;
const listeners = new Set<() => void>();

const systemScheme = (): 'light' | 'dark' => (typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

/** The scheme chosen in this browser (0302): light, dark, or the system's (none kept). */
export function chosenScheme(): SchemeChoice {
  const v = browserStorage().local.get(SCHEME_KEY);
  return v === 'light' || v === 'dark' ? v : 'system';
}

/** Choose light, dark or the system's (0302), kept in this browser and shown now. */
export function chooseScheme(choice: SchemeChoice): void {
  if (choice === 'system') browserStorage().local.remove(SCHEME_KEY);
  else browserStorage().local.set(SCHEME_KEY, choice);
  watch();
  paint();
}

/** The scheme the page is in: the one chosen, else the system's now. */
export const pageScheme = (): 'light' | 'dark' => {
  const c = chosenScheme();
  return c === 'system' ? systemScheme() : c;
};

/** Every token a theme makes in a scheme, the app's own among them, and the scheme itself: nothing of the system's shows through. */
function allTokens(theme: Theme, scheme: 'light' | 'dark'): Record<string, string> {
  const out: Record<string, string> = { 'color-scheme': scheme };
  for (const [k, value] of Object.entries(coloursOf(theme, scheme))) out[`--${k}`] = value;
  for (const [k, value] of Object.entries(themeFonts(theme))) out[`--${k}`] = value;
  for (const [k, n] of Object.entries({ ...DEFAULT_SIZES, ...theme.sizes })) out[`--${k}`] = sizeValue(k as ThemeSize, n);
  // Its axes (0561), where it sets them; the page's own (style.css) for the rest.
  return { ...out, ...axesTokens(theme) };
}

/**
 * The tokens of the theme shown (null: the app's own) in the page's scheme. Following the system's, style.css has the
 * app's own colours for it, and the theme's are set over them; a scheme chosen (0302), every colour is set, and the
 * scheme itself, so the system's never shows through.
 */
function schemeTokens(theme: Theme | null): Record<string, string> {
  const scheme = pageScheme();
  const own = theme ? themeTokens(theme, scheme) : {};
  if (chosenScheme() === 'system') return own;
  const out: Record<string, string> = { 'color-scheme': scheme };
  for (const [k, value] of Object.entries(coloursOf(theme ?? { label: '' }, scheme))) out[`--${k}`] = value;
  return { ...out, ...own };
}

function paint(): void {
  const root = document.documentElement;
  for (const name of set) root.style.removeProperty(name);
  set = [];
  const tokens = previewing ? allTokens(previewing.theme, previewing.scheme) : schemeTokens(shown?.theme ?? null);
  for (const [name, value] of Object.entries(tokens)) {
    root.style.setProperty(name, value);
    set.push(name);
  }
  // A document's Markdown marks shown, where the theme (or the one being edited) says so (0274, step 7): drawn by
  // style.css under this attribute.
  if ((previewing?.theme ?? shown?.theme)?.marks === 'shown') root.dataset.docMarks = 'shown';
  else delete root.dataset.docMarks;
  if (!previewing) keepFirstScreen(shown?.theme ?? { label: '' });
  for (const fn of [...listeners]) fn();
  // The column in characters of the face now shown (0274).
  measureDocChar();
}

/** The page's and its quiet text's colours, in each scheme, kept for the next opening's first screen (1134). */
function keepFirstScreen(theme: Theme): void {
  const colours = (scheme: 'light' | 'dark') => [coloursOf(theme, scheme).bg, coloursOf(theme, scheme).muted];
  const now = JSON.stringify({ scheme: chosenScheme(), light: colours('light'), dark: colours('dark') });
  const { local } = browserStorage();
  if (local.get(FIRST_KEY) !== now) local.set(FIRST_KEY, now);
}

/**
 * The scheme and the theme's colours and fonts the page shows now, by their names in a theme (for block renderers:
 * 0196, step 12).
 */
export function shownTheme(): { scheme: 'light' | 'dark'; tokens: { [name: string]: string } } {
  // A theme being edited (0212), as the page shows it, in the scheme being edited.
  const theme = previewing?.theme ?? shown?.theme ?? { label: '' };
  const scheme = previewing?.scheme ?? pageScheme();
  const fonts = { ...DEFAULT_FONTS, ...(theme.fonts ?? {}) };
  // The title's: the text's where the theme names a face for it and none for the title (0567), else Kuraa Default's; a
  // list, never the page's var().
  fonts.title = theme.fonts?.title ?? (theme.fonts?.serif ? fonts.serif : DEFAULT_FONTS.title);
  return { scheme, tokens: { ...coloursOf(theme, scheme), ...fonts } };
}

/** Kuraa's own light theme, the same for everyone: what drawings kept for renders are drawn with. */
export function keptTheme(): { scheme: 'light'; tokens: { [name: string]: string } } {
  return { scheme: 'light', tokens: { ...coloursOf({ label: '' }, 'light'), ...DEFAULT_FONTS } };
}

/** Told when the theme shown changes, or the system's scheme: returns how to stop. */
export function onThemeShown(fn: () => void): () => void {
  listeners.add(fn);
  watch();
  return () => listeners.delete(fn);
}

function watch(): void {
  if (!watching && typeof matchMedia === 'function') {
    watching = true;
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', paint);
  }
}

const COLOUR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const FONT = /^[A-Za-z0-9 ,'"-]{1,200}$/;

/**
 * A theme being made, what is not yet a colour, a font name or a size within bounds left out (half a colour typed):
 * only those reach the page. Its fonts brought as files only where the theme would be taken with them.
 */
function previewable(theme: Theme): Theme {
  const pick = (o: Record<string, unknown> | undefined, ok: RegExp) => Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => typeof v === 'string' && ok.test(v)));
  const sizes = Object.fromEntries(Object.entries(theme.sizes ?? {}).filter(([k, n]) => Object.hasOwn(THEME_SIZES, k) && typeof n === 'number' && n >= THEME_SIZES[k as ThemeSize].least && n <= THEME_SIZES[k as ThemeSize].most));
  const out: Theme = { label: theme.label, light: pick(theme.light, COLOUR), dark: pick(theme.dark, COLOUR), fonts: pick(theme.fonts, FONT), sizes };
  if (theme.marks === 'shown') out.marks = 'shown';
  if (theme.fontFiles?.length && themeProblem({ label: 'x', fonts: out.fonts, fontFiles: theme.fontFiles }) === null) out.fontFiles = theme.fontFiles;
  // Its axes (0561), each font's where they are ones a theme may give.
  const axes = Object.fromEntries(Object.entries(theme.axes ?? {}).filter(([f, set]) => themeProblem({ label: 'x', axes: { [f]: set } }) === null));
  if (Object.keys(axes).length) out.axes = axes;
  return out;
}

/**
 * The page shown in a theme while it is edited (0212), in a scheme whatever the system's is: every token set, the
 * app's own among them, and the fonts it brings loaded from the bytes given. Not refused for legibility, as it is being
 * made; but only colours, font names and sizes within bounds reach the page, each as one token's value. Null: the
 * theme chosen, again.
 */
export function previewTheme(theme: Theme | null, scheme: 'light' | 'dark' = pageScheme(), fonts: ArrayBuffer[] = []): void {
  const before = previewing;
  previewing = theme ? { theme: previewable(theme), scheme, fonts } : null;
  watch();
  paint();
  // Fonts loaded again only where they changed, not as each colour is picked.
  const now = previewing;
  if (now && before && before.fonts === now.fonts && JSON.stringify(before.theme.fontFiles) === JSON.stringify(now.theme.fontFiles)) return;
  if (now) void loadFonts(now.theme, (n) => (now.fonts[n] ? Promise.resolve(now.fonts[n]!) : Promise.reject(new Error('not given'))), true);
  else void loadFonts(shown?.theme ?? null, (n) => fontSource(shown!.from, shown!.id, n));
}

/** Show a theme (null: the app's own) on this page, in the scheme chosen (or the system's, as it changes); its fonts loaded. */
export function applyTheme(choice: ThemeChoice | null): void {
  shown = choice && themeProblem(choice.theme) === null ? choice : null;
  watch();
  paint();
  const now = shown;
  if (!previewing) void loadFonts(now?.theme ?? null, (n) => fontSource(now!.from, now!.id, n));
}

/**
 * As the page opens: the theme chosen shown at once, as it was when chosen; then, once the host has said which themes
 * it offers, one of the host's brought up to date, or the app's own where the host no longer offers it. `fonts`: where
 * a host's theme's fonts are had from.
 */
export async function startTheme(hostThemes: () => Promise<NamedTheme[]>, fonts: (id: string, n: number) => Promise<ArrayBuffer>): Promise<void> {
  hostFonts = fonts;
  const chosen = chosenTheme();
  applyTheme(chosen);
  if (chosen?.from !== 'host') return;
  let offered: NamedTheme[];
  try {
    offered = await hostThemes();
  } catch {
    return;
  }
  // Another chosen while the host was asked (or this one changed): that choice stands.
  const still = chosenTheme();
  if (still?.from !== 'host' || still.id !== chosen.id || JSON.stringify(still.theme) !== JSON.stringify(chosen.theme)) return;
  const now = offered.find((t) => t.id === chosen.id);
  if (!now || themeProblem(now.theme) !== null) chooseTheme(null);
  else if (JSON.stringify(now.theme) !== JSON.stringify(chosen.theme)) chooseTheme({ ...chosen, theme: now.theme });
}
