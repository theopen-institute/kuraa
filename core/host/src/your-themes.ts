// Your own themes kept with your settings (0471, step 5; 0205's `themes/`): in your settings' store, each a folder of its
// own, `themes/<id>/theme.json` and the fonts it brings beside it under the names its `fontFiles` give them, as a theme's
// .zip holds them; so they follow you to each of your computers as the rest of your settings do. Checked as they are
// written and as they are read: a theme as theme-kit checks one, its fonts each a font, within a theme's limits.

import { readdir, readFile } from 'node:fs/promises';
import { absent } from './base/files.js';
import { join } from 'node:path';
import { FONT_FILE_LIMITS, isFontFile, themeBaseProblem, themeDraftProblem, themeProblem, type NamedTheme, type Theme, type ThemeBase, type ThemeDraft } from '@kuraa-writer/theme-kit';
import { HttpError } from './base/errors.js';
import type { HostPorts } from './host-ports.js';

/** What your themes are kept in (0792 R1: its port). */
type ThemesHost = Pick<HostPorts, 'dir' | 'replaceFolder'>;

/** Where your themes are in the store. */
export const THEMES_DIR = 'themes';
/** A theme's id in the store: a folder's name. */
export const THEME_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
/** The most a theme.json may be. */
const MOST_JSON = 200_000;
/** Beside a theme, the colours it waits on (0559): those last changed, while they cannot be read. */
const DRAFT_FILE = 'draft.json';
/** Beside a theme, the theme it was based on (0566), which the theme itself never names. */
const BASE_FILE = 'base.json';

/** What is wrong with the fonts given for a theme, or null: one for each of its font files, each a font, within the limits. */
export function fontsProblem(theme: Theme, fonts: Uint8Array[]): string | null {
  const files = theme.fontFiles ?? [];
  if (fonts.length !== files.length) return `it names ${files.length} font files, and ${fonts.length} came with it`;
  let total = 0;
  for (const [n, bytes] of fonts.entries()) {
    if (!isFontFile(bytes)) return `${files[n]!.file} is not a font (WOFF2, TrueType or OpenType)`;
    if (bytes.length > FONT_FILE_LIMITS.bytes) return `${files[n]!.file} is larger than a theme's font may be (${FONT_FILE_LIMITS.bytes / 1e6} MB)`;
    total += bytes.length;
  }
  return total > FONT_FILE_LIMITS.total ? `its fonts are larger together than a theme's may be (${FONT_FILE_LIMITS.total / 1e6} MB)` : null;
}

/** One of your themes, the colours it waits on (0559), where it has any, and the theme it was based on (0566), where one. */
export type YourTheme = NamedTheme & { draft?: ThemeDraft; base?: ThemeBase };

/** Your themes as the store has them, in their ids' order, each with its draft and base; one that is not a theme now passed over. */
export async function readThemes(dir: string): Promise<YourTheme[]> {
  const out: YourTheme[] = [];
  // None only where there is no folder of them (0832): one that cannot be read now is thrown, never your themes taken
  // for none and written over by those carried over.
  const ids = (await readdir(join(dir, THEMES_DIR), { withFileTypes: true }).catch((e) => absent(e, []))).filter((e) => e.isDirectory() && THEME_ID.test(e.name)).map((e) => e.name).sort();
  for (const id of ids) {
    const theme = await readTheme(dir, id);
    if (!theme) continue;
    const draft = await readBeside(dir, id, DRAFT_FILE, themeDraftProblem) as ThemeDraft | null;
    const base = await readBeside(dir, id, BASE_FILE, themeBaseProblem) as ThemeBase | null;
    out.push({ id, theme, ...(draft ? { draft } : {}), ...(base ? { base } : {}) });
  }
  return out;
}

/**
 * What is kept beside one of your themes: the colours it waits on (0559, `draft.json`), or the theme it was based on
 * (0566, `base.json`); null where it has none (or it is not one, as `problem` says).
 */
async function readBeside(dir: string, id: string, file: string, problem: (v: unknown) => string | null): Promise<unknown> {
  // eslint-disable-next-line kuraa/read-not-absent -- only shown
  const text = await readFile(join(dir, THEMES_DIR, id, file), 'utf8').catch(() => null);
  if (text === null || text.length > MOST_JSON) return null;
  try {
    const v = JSON.parse(text) as unknown;
    return problem(v) === null ? v : null;
  } catch {
    return null;
  }
}

/** One of your themes, or null where there is none by that id (or it is not one). */
export async function readTheme(dir: string, id: string): Promise<Theme | null> {
  if (!THEME_ID.test(id)) return null;
  // eslint-disable-next-line kuraa/read-not-absent -- only shown
  const text = await readFile(join(dir, THEMES_DIR, id, 'theme.json'), 'utf8').catch(() => null);
  if (text === null || text.length > MOST_JSON) return null;
  try {
    const v = JSON.parse(text) as unknown;
    return themeProblem(v) === null ? (v as Theme) : null;
  } catch {
    return null;
  }
}

/** A font one of your themes brings, by its file as its `fontFiles` names it; null where it names none such or it is not there. */
export async function readThemeFont(dir: string, id: string, file: string): Promise<Uint8Array | null> {
  const theme = await readTheme(dir, id);
  if (!theme?.fontFiles?.some((f) => f.file === file)) return null;
  // eslint-disable-next-line kuraa/read-not-absent -- only shown
  const bytes = await readFile(join(dir, THEMES_DIR, id, file)).catch(() => null);
  return bytes && isFontFile(bytes) ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength) : null;
}

/**
 * One of your themes kept, in one commit: its theme.json and the fonts it brings (in its `fontFiles`' order), or, with
 * none given, the fonts the one there has under the names it gives (the theme editor saves as it changes, 0405, mostly
 * what is not its fonts); the colours it waits on (0559: `draft`, beside it as draft.json), or none; and the theme it
 * was based on (0566: `base`, beside it as base.json), or none. Whatever else was in its folder taken away. Refused, in
 * words, where it is not a theme, its fonts are not its fonts, or its draft or base is not one.
 */
export async function saveTheme(host: ThemesHost, id: string, theme: unknown, fonts: Uint8Array[] | null, message: string, draft: unknown = null, base: unknown = null): Promise<void> {
  if (!THEME_ID.test(id)) throw new HttpError(400, `${id} is not a name for a theme of yours`);
  const problem = themeProblem(theme);
  if (problem) throw new HttpError(400, `It is not a theme: ${problem}`);
  const t = theme as Theme;
  const draftWrong = draft === null ? null : themeDraftProblem(draft);
  if (draftWrong) throw new HttpError(400, `Its draft is not one: ${draftWrong}`);
  const baseWrong = base === null ? null : themeBaseProblem(base);
  if (baseWrong) throw new HttpError(400, `Its base is not one: ${baseWrong}`);
  const folder = `${THEMES_DIR}/${id}`;
  let bytes = fonts;
  if (!bytes) {
    bytes = [];
    for (const f of t.fontFiles ?? []) {
      // eslint-disable-next-line kuraa/read-not-absent -- refused
      const there = await readFile(join(host.dir, folder, f.file)).catch(() => null);
      if (!there) throw new HttpError(400, `Its font ${f.file} is missing. Add the theme again with its fonts.`);
      bytes.push(new Uint8Array(there.buffer, there.byteOffset, there.byteLength));
    }
  }
  const wrong = fontsProblem(t, bytes);
  if (wrong) throw new HttpError(400, `Its fonts cannot be kept: ${wrong}`);
  const files = [{ path: `${folder}/theme.json`, text: `${JSON.stringify(t, null, 2)}\n` }, ...(t.fontFiles ?? []).map((f, n) => ({ path: `${folder}/${f.file}`, bytes: bytes[n]! }))];
  if (draft !== null) files.push({ path: `${folder}/${DRAFT_FILE}`, text: `${JSON.stringify(draft, null, 2)}\n` });
  if (base !== null) files.push({ path: `${folder}/${BASE_FILE}`, text: `${JSON.stringify(base, null, 2)}\n` });
  await host.replaceFolder(folder, files, { message, by: null });
}

/**
 * The themes of another store of yours (`from`: a lost identity's, 0752, or one put aside, 1110) kept in this one too,
 * each in a commit of its own, where it has none by that id: how many. One that cannot be kept is said (`log`), and the
 * rest are kept.
 */
export async function bringThemes(host: ThemesHost, from: string, whose: string, log: (m: string) => void): Promise<number> {
  const have = new Set((await readThemes(host.dir)).map((t) => t.id));
  let brought = 0;
  for (const t of await readThemes(from)) {
    if (have.has(t.id)) continue;
    try {
      const fonts: Uint8Array[] = [];
      for (const f of t.theme.fontFiles ?? []) {
        const bytes = await readThemeFont(from, t.id, f.file);
        if (!bytes) throw new Error(`its font ${f.file} is not there`);
        fonts.push(bytes);
      }
      await saveTheme(host, t.id, t.theme, fonts, `Your theme ${t.id}, from ${whose}`, t.draft ?? null, t.base ?? null);
      brought++;
    } catch (e) {
      log(`your theme ${t.id} from ${whose}: ${(e as Error).message}`);
    }
  }
  return brought;
}

/** One of your themes taken away, with its fonts, in one commit; nothing where there is none. Whether it was there. */
export async function removeTheme(host: ThemesHost, id: string): Promise<boolean> {
  if (!THEME_ID.test(id)) return false;
  // eslint-disable-next-line kuraa/read-not-absent -- nothing removed
  const there = await readdir(join(host.dir, THEMES_DIR, id)).catch(() => null);
  if (!there) return false;
  await host.replaceFolder(`${THEMES_DIR}/${id}`, [], { message: 'Remove a theme of yours', by: null });
  return true;
}
