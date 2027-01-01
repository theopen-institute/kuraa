// Components the host's owner names (--component; decision 0196): every kind, from a package or a folder laid
// out as one, whose package.json says what it is in a `kuraa` field (its manifest, 0403), read before anything of it
// runs:
//
//   "kuraa": { "id": "acme.cloud", "host": "./dist/host.js", "page": "./dist/page.js", "runtimes": ["node", "bare"],
//              "brings": { "features": ["acme.cloud"] }, "requires": { "kuraa.page": "6.0" } }
//
// A component with no code says so: only a `theme` (a JSON file of the page's colours and fonts, step 4) or
// `languages` (language packs, JSON files of messages: 0269), read as data and checked, never run. It is safe to add;
// one with a `host` or `page` has the host's rights.
//
// Its `host` module's default export is a feature's host half (defineHost), a format (defineFormat), or a list of
// them: each what its manifest's `brings` says, and together all it says, or it is not loaded. What runs code is a
// feature's (0427 §6), and a kind of device a provider's of Devices (0427 §4): the engines,
// environments, tools and renderers it contributes are its publisher's ids, one each among those loaded. A component from elsewhere (a package not published as @kuraa-writer/…) has ids with its
// publisher's word (acme.cloud, acme.backup), the manifest's: Kuraa's own ids, with no dot, are not for it to take.
// Its `page` half is the page's to load (0196, step 7: served at /components/<id>/<version>/, the page told by
// /api/component-clients).
//
// A module named without a manifest is no component (0403): one way of being one, not two.
// Every component runs with the host's rights, so only the owner names them, never a workspace (0091).
import type { ComponentSource, ComponentUpdate } from '@kuraa-writer/core-routes';
import { hashing } from './base/crypto.js';
import { readdir, readFile, realpath, stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createRequire } from 'node:module';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { publisherOf, type BroughtExportStyle, type HostFeature } from '@kuraa-writer/host-kit';
import { FONT_FILE_LIMITS, isFontFile, STYLE_LIMIT, themeProblem, type NamedStyle, type NamedTheme, type Theme } from '@kuraa-writer/theme-kit';
import { LANGUAGE_LIMITS, languagePackProblem, type LanguagePack, type NamedLanguagePack } from '@kuraa-writer/language-kit';
import { CODE_POINTS } from '@kuraa-writer/run-kit';
import { isFormat, type Format } from '@kuraa-writer/format-kit';
import { isFormatService, type FormatService } from '@kuraa-writer/format-kit/host';
import { versionParts, type PointVersion } from '@kuraa-writer/kernel/points';
import { isShownType, type DocumentType, type FormatType, type ShownType } from '@kuraa-writer/kernel';
import { hostHalfRuntime, loadHostHalf } from './host-halves.js';
import { broughtBy, manifestProblem, manifestSchema, scopeOf, scopeProblem, type BringsKind, type Manifest, type Runtime } from './manifest-schema.js';
import { featureProblem, manifestsLoop } from './feature-shape.js';

/**
 * What a component's package.json says of it (its `kuraa` field, 0403): its modules (`host`, `page`) and its data
 * (`theme`; `style`, full access, shown only to those who choose it; `languages`), where its host half runs, what it
 * brings, the points it requires, uses and provides, and what it may do. manifest-schema.ts says each.
 */
export type ComponentManifest = Manifest;

/**
 * A component as Settings shows it (0196, step 8), read from its package without running it: what it says it is,
 * where it was named, what it brings, and whether it is in use, or why not.
 */
export interface ComponentInfo {
  /** Its id, where its manifest says one. */
  id: string | null;
  label: string;
  version: string | null;
  /** What it does, in a phrase (its package's description). */
  description: string | null;
  author: string | null;
  /** Its page, and where to support it: web addresses only (http, https). */
  homepage: string | null;
  funding: string | null;
  /** Named on the command line (`--component`), or in the Components folder. */
  from: 'flag' | 'folder';
  /** Its folder. */
  path: string;
  /** What it brings, by kind, as its manifest says (loaded or not). */
  brings: ('feature' | 'format' | 'theme' | 'style' | 'export-style' | 'language' | 'block' | 'client')[];
  /** Its manifest's points (0403), each `major.minor`: those it is nothing without, those it uses, its own. */
  requires: { [point: string]: string };
  uses: { [point: string]: string };
  provides: { [point: string]: string };
  /** What it may do to the workspace and the world, apart from points. */
  may: string[];
  /** Where its host half runs; null where it has none. */
  runtimes: Runtime[] | null;
  /** Why it is not in use (it could not be loaded, or is not what it says), or null where it is. */
  problem: string | null;
  /** Taken out of the Components folder: in use until the app starts again. */
  removed?: boolean;
  /** Where it came from, the update found for it, when that was looked for, and one waiting for a restart (0925). */
  source?: ComponentSource;
  update?: ComponentUpdate | null;
  checked?: number;
  versions?: string[];
  updated?: string;
}

/** What components bring the host: features' host halves, formats and data, in the order they were named. */
export interface LoadedComponents {
  features: HostFeature[];
  /** Themes, each by its component's id. */
  themes: HostTheme[];
  /** Styles (0212, step 4), each by its component's id. */
  styles: HostStyle[];
  /** Language packs (0269), each by its component's id. */
  languages: HostLanguage[];
  /** Export styles (0471, step 4), each its component's and its folder's. */
  exportStyles: BroughtExportStyle[];
  /** Client halves, for the page to load (0196, step 6). */
  clients: ComponentClient[];
  /** Formats' types (0196, step 7), for the host's types after its own. */
  formats: FormatType[];
  /** Shown types' services (0428 §6: a format's host half's `service`), by the type each serves. */
  formatServices: [type: string, service: FormatService][];
  /** Each package named, as Settings shows it, loaded or not (0196, step 8). */
  components: ComponentInfo[];
  /** The manifests of those loaded (0403), for the host to give each feature what its manifest names. */
  manifests: Manifest[];
}

/** A style as the host has it: its CSS, read as the host started. */
export interface HostStyle extends NamedStyle {
  css: string;
}

/** A language pack as the host has it (0269): by the id of the component that brings it, checked as the host started. */
export type HostLanguage = NamedLanguagePack;

/** A theme as the host has it: and the bytes of the fonts it brings (0212, step 3), in its `fontFiles`' order, checked. */
export interface HostTheme extends NamedTheme {
  fontBytes?: Uint8Array[];
}

/**
 * A component's client half, as the host serves it to the page: under `/components/<id>/<version>/`, the files of
 * the folder its module is in (and nothing else of its package), the module among them.
 */
export interface ComponentClient {
  id: string;
  /**
   * Its address's version: its package's, and a stamp of what its folder serves as loaded (pageStamp, 1000 K8), so that
   * what changes at the same version is another address.
   */
  version: string;
  /** The folder served. */
  dir: string;
  /** The module, by its path in that folder. */
  module: string;
  /** The points its manifest requires (0403): the page uses the module only where it serves the core's among them. */
  requires?: { [point: string]: string };
  /** The points its manifest uses, where it names any: the page gives each core service in the major named (0434 §4). */
  uses?: { [point: string]: string };
  /** The features its manifest brings (1000 K3): the page runs a page part of its module only under one of these ids. */
  features?: string[];
}

/** The most files of a page half's folder a stamp reads; past it, the rest are not read (its module still is). */
const STAMP_MOST_FILES = 2000;

/**
 * What a page half's address is made from beside its version (1000 K8): a hash of its module's bytes, and of each file
 * its folder serves as it is now (its path, size and time of change; dotfiles and `node_modules` left out, at most
 * STAMP_MOST_FILES, in the order of their names): another wherever what is served changed, its version or not.
 */
export async function pageStamp(dir: string, module: string): Promise<string> {
  const hash = hashing('sha256').update(await readFile(join(dir, module)));
  let files = 0;
  const walk = async (rel: string): Promise<void> => {
    const entries = (await readdir(join(dir, rel), { withFileTypes: true })).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const e of entries) {
      if (e.name.startsWith('.') || e.name === 'node_modules' || files >= STAMP_MOST_FILES) continue;
      const path = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) await walk(path);
      else if (e.isFile()) {
        files++;
        const st = await stat(join(dir, path));
        hash.update(`\n${path}\0${st.size}\0${st.mtimeMs}`);
      }
    }
  };
  await walk('');
  return hash.digest('hex').slice(0, 12);
}

/** Where the page asks for a component's client module. */
export const clientUrl = (c: ComponentClient) => `/components/${encodeURIComponent(c.id)}/${encodeURIComponent(c.version)}/${c.module.split('/').map(encodeURIComponent).join('/')}`;

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** The folder of a package named by its name, found as Node finds it from where the host is run; null if none. */
function packageDir(name: string): string | null {
  const require = createRequire(join(process.cwd(), 'noop.js'));
  try {
    return dirname(require.resolve(`${name}/package.json`));
  } catch {
    // A package whose `exports` keep package.json to itself: up from its entry to the package.json that names it.
  }
  try {
    let dir = dirname(require.resolve(name));
    for (;;) {
      const up = dirname(dir);
      if (requireJson(join(dir, 'package.json'))?.name === name) return dir;
      if (up === dir) return null;
      dir = up;
    }
  } catch {
    return null;
  }
}

function requireJson(path: string): Record<string, unknown> | null {
  try {
    const v = createRequire(import.meta.url)(path) as unknown;
    return isObject(v) ? v : null;
  } catch {
    return null;
  }
}

// eslint-disable-next-line kuraa/read-not-absent -- not found, not loaded
const isDir = async (path: string) => (await stat(path).catch(() => null))?.isDirectory() ?? false;

/** A component named by path or package name: its folder and package.json, where it has them. */
async function locate(spec: string): Promise<{ dir: string; pkg: Record<string, unknown> } | null> {
  const dir = spec.startsWith('.') || isAbsolute(spec) ? ((await isDir(resolve(spec))) ? resolve(spec) : null) : packageDir(spec);
  if (!dir) return null;
  try {
    const pkg = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8')) as unknown;
    return isObject(pkg) ? { dir, pkg } : null;
    // eslint-disable-next-line kuraa/read-not-absent -- not found, not loaded
  } catch {
    return null;
  }
}

// What is wrong with a manifest (0344: its schema, and what the schema cannot say): manifest-schema.ts.
export { manifestProblem };

const listOf = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/**
 * What a feature contributes to the core's points for running code (0427 §6), as [what, id]: each an id of its
 * publisher's, and one among those loaded.
 */
function codeOf(item: Record<string, unknown>): [what: string, id: string][] {
  return listOf(item.contributes).flatMap((c): [string, string][] => {
    if (!isObject(c) || !isObject(c.point)) return [];
    const code = CODE_POINTS.find((p) => p.point.id === (c.point as { id?: unknown }).id);
    return code && isObject(c.contribution) && typeof c.contribution.id === 'string' ? [[code.what, c.contribution.id]] : [];
  });
}

/** The ids of what a list declares to download (`Download.id`), where it declares any. */
const downloadIds = (list: unknown): string[] => listOf(list).flatMap((d) => (isObject(d) && typeof d.id === 'string' ? [d.id] : []));

/**
 * Every id a component brings: its features' (and what they give to run code), its formats', and what each downloads
 * (1000 K10: a feature's, a renderer's, a shown type's service's), one namespace for the computer.
 */
function idsOf(item: Record<string, unknown>): string[] {
  if (isFormat(item)) return [item.type.id, ...fetchedOf(item)];
  if (typeof item.id !== 'string') return [];
  // The formats its renderers describe (0196, step 9) are its publisher's too.
  const renderers = listOf(item.contributes).filter((c) => isObject(c) && isObject(c.point) && c.point.id === 'kuraa.run.renderers').map((c) => (c as { contribution?: unknown }).contribution);
  const described = renderers.flatMap((x) => (isObject(x) && Array.isArray(x.describes) ? (x.describes as unknown[]) : []));
  return [item.id, ...codeOf(item).map(([, id]) => id), ...described.map((d) => (isObject(d) && typeof d.id === 'string' ? d.id : '')), ...fetchedOf(item)];
}

/** The ids of what a component's item downloads: a feature's and its renderers', a shown type's service's. */
function fetchedOf(item: Record<string, unknown>): string[] {
  if (isFormat(item)) return isObject(item.service) ? downloadIds(item.service.downloads) : [];
  const renderers = listOf(item.contributes).filter((c) => isObject(c) && isObject(c.point) && c.point.id === 'kuraa.run.renderers').map((c) => (c as { contribution?: unknown }).contribution);
  return [...downloadIds(item.downloads), ...renderers.flatMap((x) => (isObject(x) ? downloadIds(x.downloads) : []))];
}

/**
 * Whether a component from elsewhere was built before a download's id took its publisher's name (kuraa.host.downloads
 * 1.3, 1000 K10): it names an older version of the point, or none. Its plain ids (`model`) are taken still, as the
 * version it was built against works on (0434), but none that Kuraa's own or another loaded has.
 */
function plainDownloads(requires: { [point: string]: string } | undefined): boolean {
  const named = requires?.['kuraa.host.downloads'];
  if (!named) return true;
  const { major, minor } = versionParts(named as PointVersion);
  return major < 1 || (major === 1 && minor < 3);
}

/**
 * Every id loaded, by what it names (a component, a feature, a format, what features give to run code, a theme, a
 * style, a client half), and what brought it: one registry, each package checked against it as it is loaded, so that
 * two of one id never reach a workspace's host, which refuses the clash as it is made, and so every workspace with it.
 */
export type LoadedIds = Map<string, Map<string, string>>;

/** The ids a component brings (one item its host module gives, or one given as a module), each with what it names. */
function claimsOf(item: Record<string, unknown>): [kind: string, id: string][] {
  if (isFormat(item)) return [['format', item.type.id]];
  if (typeof item.id !== 'string') return [];
  // A feature's file types are registered with the formats', in one registry, whether it is on or off (features.ts);
  // what it gives to run code (0427 §6), each id one among those loaded; its companions' suffixes, each one feature's
  // (1000 K2: checked here, so that two never reach a workspace's host, which refuses them as it is made).
  return [
    ['feature', item.id], ...listOf(item.types).flatMap((t): [string, string][] => (isObject(t) && typeof t.id === 'string' ? [['format', t.id]] : [])), ...codeOf(item),
    ...listOf(item.companions).flatMap((c): [string, string][] => (typeof c === 'string' ? [['companion suffix', c]] : [])),
  ];
}

/** A claim's kind (claimsOf) as a manifest's `brings` names it; what a feature gives to run code is the feature's, named by none. */
const BRINGS_OF: { [claim: string]: BringsKind | undefined } = { feature: 'features', format: 'formats' };

function claim(ids: LoadedIds, kind: string, id: string, by: string): void {
  let of = ids.get(kind);
  if (!of) ids.set(kind, (of = new Map()));
  if (!of.has(id)) of.set(id, by);
}

/**
 * The ids a host's options have loaded already: their features (and those features' file types, what they give to
 * run code and what they download), their formats (the types given), the components named,
 * and the themes, styles and client halves.
 */
export function loadedIds(o: ComponentOptions): LoadedIds {
  const ids: LoadedIds = new Map();
  const here = 'this host';
  for (const t of o.types ?? []) claim(ids, 'format', t.id, here);
  for (const f of o.features ?? []) {
    const item = f as unknown as Record<string, unknown>;
    for (const [kind, id] of claimsOf(item)) claim(ids, kind, id, here);
    for (const id of fetchedOf(item)) claim(ids, 'download', id, here);
  }
  // Each component in use: one taken out of the Components folder still is (a module once loaded stays), until the app starts again.
  for (const c of o.components ?? []) if (c.id && !c.problem) claim(ids, 'component', c.id, `the component ${c.label}`);
  // Kuraa's own, by their manifests (0944 §4): one of their ids from elsewhere is refused, as a feature of theirs is.
  for (const m of o.manifests ?? []) if (isObject(m) && typeof m.id === 'string') claim(ids, 'component', m.id, here);
  for (const [kind, list] of [['theme', o.themes], ['style', o.styles], ['client', o.clients]] as const) for (const x of list ?? []) claim(ids, kind, x.id, here);
  for (const l of o.languages ?? []) claim(ids, 'language', `${l.id} ${l.pack.locale}`, here);
  return ids;
}

/**
 * An id a package brings, checked against those loaded and those it brought already, and kept as its: refused, saying
 * which id and what has it (or as `twice` says).
 */
function claimNew(ids: LoadedIds, mine: LoadedIds, entry: string, kind: string, id: string, twice?: string): void {
  const by = ids.get(kind)?.get(id);
  if (by !== undefined || mine.get(kind)?.has(id)) {
    if (twice) throw new Error(twice);
    throw new Error(`The component ${entry} brings the ${kind} "${id}", which ${by === undefined ? 'it brings twice' : `${by} brings already`}: ${kind === 'companion suffix' ? 'a companion suffix is one feature’s' : `one id is one ${kind}`}.`);
  }
  claim(mine, kind, id, `the component ${entry}`);
}

/** A file a manifest names, in its package: not a path out of it. */
function inPackage(spec: string, dir: string, part: string, path: string): string {
  const file = resolve(dir, path);
  if (relative(dir, file).startsWith(`..${sep}`) || isAbsolute(relative(dir, file))) throw new Error(`The component ${spec}: its "${part}" is not in its package (${path}).`);
  return file;
}

/** The most an export style's folder may hold (0471, step 4), as a style file may. */
const EXPORT_STYLE_LIMITS = { files: 64, bytes: 32 * 1024 * 1024 };

/**
 * A package's export style (0471, step 4): a folder in it holding a style.yml, its files read (hidden ones left out, a
 * link refused, at most 64 files and 32 MB). What they say is checked by whoever copies the style in, and as it renders.
 */
async function exportStyleFolder(spec: string, dir: string, path: string): Promise<{ id: string; files: { name: string; bytes: Uint8Array }[] }> {
  const folder = inPackage(spec, dir, 'exportStyles', path);
  const id = basename(folder);
  if (!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(id)) throw new Error(`The component ${spec}: its export style ${path} is not in a folder named as a style is (lowercase letters, digits, - and _).`);
  const files: { name: string; bytes: Uint8Array }[] = [];
  let total = 0;
  const walk = async (at: string, prefix: string): Promise<void> => {
    let entries;
    try {
      entries = await readdir(at, { withFileTypes: true });
    } catch (e) {
      throw new Error(`The component ${spec}: its export style ${path} is not a folder in its package.`, { cause: e });
    }
    for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      if (e.name.startsWith('.')) continue;
      const name = `${prefix}${e.name}`;
      if (e.isDirectory()) await walk(join(at, e.name), `${name}/`);
      else if (e.isFile()) {
        const bytes = await readFile(join(at, e.name));
        total += bytes.byteLength;
        if (files.length >= EXPORT_STYLE_LIMITS.files || total > EXPORT_STYLE_LIMITS.bytes) throw new Error(`The component ${spec}: its export style ${path} holds more than a style may (${EXPORT_STYLE_LIMITS.files} files, 32 MB).`);
        files.push({ name, bytes: new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength) });
      } else throw new Error(`The component ${spec}: its export style ${path} holds ${name}, which is not a file or a folder.`);
    }
  };
  await walk(folder, '');
  if (!files.some((f) => f.name === 'style.yml')) throw new Error(`The component ${spec}: its export style ${path} has no style.yml.`);
  return { id, files };
}

/** A package's theme, by its manifest: read as JSON, checked, never run; the fonts it brings read beside it, checked to be fonts. */
async function themeFile(spec: string, dir: string, path: string): Promise<{ theme: Theme; fontBytes?: Uint8Array[] }> {
  let v: unknown;
  try {
    v = JSON.parse(await readFile(inPackage(spec, dir, 'theme', path), 'utf8'));
  } catch (e) {
    throw new Error(`The component ${spec}: its theme could not be read as JSON: ${(e as Error).message}`, { cause: e });
  }
  const problem = themeProblem(v);
  if (problem) throw new Error(`The component ${spec}: its theme: ${problem}.`);
  const theme = v as Theme;
  if (!theme.fontFiles?.length) return { theme };
  // Beside the theme, in the package; each a WOFF2 font, no larger than a theme's fonts may be (0212, step 3).
  const beside = dirname(inPackage(spec, dir, 'theme', path));
  const fontBytes: Uint8Array[] = [];
  let total = 0;
  for (const f of theme.fontFiles) {
    let bytes: Uint8Array;
    try {
      bytes = await readFile(inPackage(spec, dir, 'theme', relative(dir, resolve(beside, f.file))));
    } catch (e) {
      throw new Error(`The component ${spec}: its theme's font ${f.file} could not be read: ${(e as Error).message}`, { cause: e });
    }
    if (!isFontFile(bytes)) throw new Error(`The component ${spec}: its theme's font ${f.file} is not a WOFF2, TTF or OTF font.`);
    if (bytes.byteLength > FONT_FILE_LIMITS.bytes) throw new Error(`The component ${spec}: its theme's font ${f.file} is larger than a theme's font may be (${FONT_FILE_LIMITS.bytes / 1e6} MB).`);
    total += bytes.byteLength;
    if (total > FONT_FILE_LIMITS.total) throw new Error(`The component ${spec}: its theme's fonts are larger together than a theme's may be (${FONT_FILE_LIMITS.total / 1e6} MB).`);
    fontBytes.push(bytes);
  }
  return { theme, fontBytes };
}

/** A package's language pack, by its manifest (0269): read as JSON, checked, never run. */
async function languageFile(spec: string, dir: string, path: string): Promise<LanguagePack> {
  let bytes: Uint8Array;
  try {
    bytes = await readFile(inPackage(spec, dir, 'languages', path));
  } catch (e) {
    throw new Error(`The component ${spec}: its language pack ${path} could not be read: ${(e as Error).message}`, { cause: e });
  }
  if (bytes.byteLength > LANGUAGE_LIMITS.bytes) throw new Error(`The component ${spec}: its language pack ${path} is larger than a language pack may be (${LANGUAGE_LIMITS.bytes / 1e6} MB).`);
  let v: unknown;
  try {
    v = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch (e) {
    throw new Error(`The component ${spec}: its language pack ${path} could not be read as JSON: ${(e as Error).message}`, { cause: e });
  }
  const problem = languagePackProblem(v);
  if (problem) throw new Error(`The component ${spec}: its language pack ${path}: ${problem}.`);
  return v as LanguagePack;
}

/** A package's style, by its manifest (0212, step 4): CSS, as text, no larger than a style may be. */
async function styleFile(spec: string, dir: string, path: string): Promise<string> {
  let bytes: Uint8Array;
  try {
    bytes = await readFile(inPackage(spec, dir, 'style', path));
  } catch (e) {
    throw new Error(`The component ${spec}: its style could not be read: ${(e as Error).message}`, { cause: e });
  }
  if (bytes.byteLength > STYLE_LIMIT) throw new Error(`The component ${spec}: its style is larger than a style may be (${STYLE_LIMIT / 1000} KB).`);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error(`The component ${spec}: its style is not text (UTF-8).`);
  }
}

/** A package's host module, by its manifest: the module's default export (or the module), as a list. */
async function hostModule(spec: string, dir: string, path: string, fresh?: number): Promise<unknown[]> {
  const file = inPackage(spec, dir, 'host', path);
  let mod: { default?: unknown };
  try {
    // By the runtime's way, given the host's own shared modules (host-halves.ts); fresh (an author's quick loop, 0196
    // step 11): loaded again, as a module of its own.
    mod = await loadHostHalf(file, fresh);
  } catch (e) {
    throw new Error(`Could not load the component ${spec}: ${(e as Error).message}`, { cause: e });
  }
  const v = mod.default ?? mod;
  return Array.isArray(v) ? v : [v];
}

const text = (v: unknown, max = 300): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const webAddress = (v: unknown): string | null => {
  const s = typeof v === 'string' ? v : isObject(v) && typeof v.url === 'string' ? v.url : null;
  return s && /^https?:\/\/[^\s]+$/.test(s) ? s : null;
};

/** What a package says it is, for Settings, without running it. */
function infoOf(spec: string, found: { dir: string; pkg: Record<string, unknown> } | null, from: ComponentInfo['from']): ComponentInfo {
  const pkg = found?.pkg ?? {};
  const m = isObject(pkg.kuraa) ? pkg.kuraa : {};
  // What it says of itself, as far as it says it in the manifest's shape.
  const said = manifestSchema.safeParse(m);
  const v: Partial<Manifest> = said.success ? said.data : {};
  const brings = new Set<ComponentInfo['brings'][number]>();
  for (const [kind] of broughtBy(v)) brings.add(kind === 'features' ? 'feature' : kind === 'formats' ? 'format' : 'block');
  if (v.page) brings.add('client');
  if (v.theme) brings.add('theme');
  if (v.style) brings.add('style');
  if (v.exportStyles) brings.add('export-style');
  if (v.languages) brings.add('language');
  return {
    id: typeof m.id === 'string' ? m.id : null,
    label: text(m.label, 60) ?? text(pkg.name, 100) ?? basename(spec),
    version: text(pkg.version, 40),
    description: text(pkg.description),
    author: text(pkg.author, 100) ?? (isObject(pkg.author) ? text(pkg.author.name, 100) : null),
    homepage: webAddress(pkg.homepage),
    funding: webAddress(Array.isArray(pkg.funding) ? pkg.funding[0] : pkg.funding),
    from,
    path: found?.dir ?? spec,
    brings: [...brings],
    requires: { ...v.requires },
    uses: { ...v.uses },
    provides: { ...v.provides },
    may: [...(v.may ?? [])],
    runtimes: v.host ? (v.runtimes ?? ['node']) : null,
    problem: null,
  };
}

const empty = (): LoadedComponents => ({ features: [], themes: [], styles: [], languages: [], exportStyles: [], clients: [], formats: [], formatServices: [], components: [], manifests: [] });

/** One package, by its manifest, into what it brings; throws, saying why, where it cannot be loaded or is not what it says. */
async function loadPackage(entry: string, found: { dir: string; pkg: Record<string, unknown> }, ids: LoadedIds, mine: LoadedIds, into: LoadedComponents, info: ComponentInfo, loadedManifests: readonly unknown[], fresh?: number): Promise<void> {
  const manifest = found.pkg.kuraa;
  // Kuraa's own ids only for what came from where Kuraa's own come from: a package of Kuraa's named on the command line
  // (as it starts, or --component-dev), or fetched from Kuraa's catalogue (catalogue-start.ts, its package's name the
  // catalogue's); never one put in the Components folder (from a folder, git or a zip), whatever it calls itself.
  const name = typeof found.pkg.name === 'string' ? found.pkg.name : null;
  const own = info.from !== 'folder' && !!name?.startsWith('@kuraa-writer/');
  const problem = manifestProblem(manifest, own);
  if (problem) throw new Error(`The component ${entry}: ${problem}.`);
  const m = manifestSchema.parse(manifest);
  // Where its host half runs: this runtime among them, or it is not loaded (Node alone where it does not say).
  if (m.host && !(m.runtimes ?? ['node']).includes(hostHalfRuntime())) {
    throw new Error(`The component ${entry}: its host half runs under ${(m.runtimes ?? ['node']).join(' and ')} ("runtimes"), and this host runs under ${hostHalfRuntime()}.`);
  }
  if (m.theme) {
    claimNew(ids, mine, entry, 'theme', m.id, `Two components are the theme "${m.id}" (the second is ${entry}).`);
    into.themes.push({ id: m.id, ...(await themeFile(entry, found.dir, m.theme)) });
  }
  if (m.style) {
    claimNew(ids, mine, entry, 'style', m.id, `Two components are the style "${m.id}" (the second is ${entry}).`);
    const description = info.description && info.description.length <= 200 ? info.description : undefined;
    into.styles.push({ id: m.id, label: info.label, ...(description ? { description } : {}), css: await styleFile(entry, found.dir, m.style) });
  }
  for (const path of m.exportStyles ?? []) {
    const style = await exportStyleFolder(entry, found.dir, path);
    claimNew(ids, mine, entry, 'export-style', `${m.id} ${style.id}`, `The component ${entry} brings two export styles in folders named ${style.id}.`);
    into.exportStyles.push({ component: m.id, label: info.label ?? m.id, ...style });
  }
  for (const path of m.languages ?? []) {
    const pack = await languageFile(entry, found.dir, path);
    claimNew(ids, mine, entry, 'language', `${m.id} ${pack.locale}`, `The component ${entry} brings two language packs for ${pack.locale}: one component, one pack for each language.`);
    into.languages.push({ id: m.id, pack });
  }
  if (m.page) {
    const file = inPackage(entry, found.dir, 'page', m.page);
    // eslint-disable-next-line kuraa/read-not-absent -- refused
    if (!(await stat(file).catch(() => null))?.isFile()) throw new Error(`The component ${entry}: its "page" is not a file in its package (${m.page}).`);
    claimNew(ids, mine, entry, 'client', m.id, `Two components are "${m.id}" (the second is ${entry}).`);
    const said = typeof found.pkg.version === 'string' && /^[A-Za-z0-9._+-]{1,40}$/.test(found.pkg.version) ? found.pkg.version : '0';
    // At an address made from what was loaded (1000 K8): kept for good by the browser, so an update at the same version
    // (a repository's newer commit, a zip or folder given again) is another. Fresh, too, so the page does not keep the one before.
    const version = `${said}-${await pageStamp(dirname(file), basename(file))}`;
    into.clients.push({ id: m.id, version: fresh ? `${version}-dev.${fresh}` : version, dir: dirname(file), module: basename(file), requires: { ...m.requires }, ...(m.uses && Object.keys(m.uses).length ? { uses: { ...m.uses } } : {}), features: [...(m.brings?.features ?? [])] });
  }
  // Itself by its id: Settings and Remove know a component by it.
  claimNew(ids, mine, entry, 'component', m.id, `Two components are "${m.id}" (the second is ${entry}).`);
  // A feature with a page half alone (0417 §4): known by its manifest, its id claimed here, as a host half's is below.
  if (!m.host) for (const id of m.brings?.features ?? []) claimNew(ids, mine, entry, 'feature', id);
  if (m.host) {
    const items = await hostModule(entry, found.dir, m.host, fresh);
    const publisher = publisherOf(m.id);
    // What its manifest says its host half brings, each [kind, id] once it is given.
    const said = new Set(broughtBy(m).filter(([kind]) => kind !== 'blocks').map(([kind, id]) => `${kind} ${id}`));
    const given = new Set<string>();
    for (const item of items) {
      if (!isObject(item)) throw new Error(`The component ${entry} gives something that is not a component.`);
      // From elsewhere: each id its publisher's, as its manifest's is (the formats its renderers describe among them).
      if (publisher !== null) {
        const plain = plainDownloads(m.requires) ? new Set(fetchedOf(item).filter((id) => !id.includes('.') && !ids.get('download')?.has(id))) : null;
        const theirs = idsOf(item).filter((id) => publisherOf(id) !== publisher && !plain?.has(id));
        if (theirs.length) throw new Error(`The component ${entry} (${m.id}) brings ids that are not its publisher's: ${theirs.map((i) => `"${i}"`).join(', ')} (each is ${publisher}.…).`);
      }
      // A feature's own shape, as the contract says it (1000 K2): checked here, so that a faulty one is this component's
      // problem alone, not every workspace's as its host refuses it.
      if (!isFormat(item)) {
        const problem = featureProblem(item);
        if (problem) throw new Error(`The component ${entry}: ${problem}`);
      }
      const claims = claimsOf(item);
      const unsaid = claims.filter(([kind, id]) => BRINGS_OF[kind] && !said.has(`${BRINGS_OF[kind]} ${id}`));
      if (unsaid.length) throw new Error(`The component ${entry} brings what its manifest does not say ("brings"): ${unsaid.map(([kind, id]) => `the ${kind} "${id}"`).join(', ')}.`);
      for (const [kind, id] of claims) {
        claimNew(ids, mine, entry, kind, id);
        if (BRINGS_OF[kind]) given.add(`${BRINGS_OF[kind]} ${id}`);
      }
      for (const id of fetchedOf(item)) claim(mine, 'download', id, `the component ${entry}`);
      // A feature's host part as its scope allows (0417 §10): a device's none, a person's no room or companions (0592).
      const scoped = !isFormat(item) && typeof item.id === 'string' ? scopeProblem(item as Partial<HostFeature>, scopeOf(m.scope, item as Partial<HostFeature>)) : null;
      if (scoped) throw new Error(`The component ${entry}: the feature "${String(item.id)}"${scoped}`);
      take(item, `The component ${entry}`, into);
    }
    const missing = [...said].filter((k) => !given.has(k));
    if (missing.length) throw new Error(`The component ${entry}: its manifest says it brings what its host half does not give: ${missing.map((k) => `"${k.replace(' ', '" › "')}"`).join(', ')}.`);
  }
  // Its features and those loaded before it requiring each other (1000 K2): none of them could ever be on, and a host
  // given them refuses them all, so it is refused here, the later of them.
  const loop = m.brings?.features?.length ? manifestsLoop([...loadedManifests, m]) : null;
  if (loop) throw new Error(`The component ${entry}: its features and those loaded require each other, so none of them could ever be on: ${loop.join(' requires ')}.`);
  into.manifests.push(m);
}

/** What a component gives, where it goes; throws, saying so, for what is not a component. */
function take(item: unknown, from: string, out: LoadedComponents): void {
  if (isFormat(item)) {
    out.formats.push(checkedFormat(item, from));
    // Its service in the host (0428 §6), a shown type's.
    if (item.service !== undefined) {
      if (!isShownType(item.type) || !isFormatService(item.service)) throw new Error(`${from}: its format "${item.type.id}" gives a service, which is a shown type's, with a label and open().`);
      out.formatServices.push([item.type.id, item.service]);
    }
    return;
  }
  if (isObject(item) && typeof item.id === 'string') {
    out.features.push(item as unknown as HostFeature);
    return;
  }
  throw new Error(`${from} gives something that is not a component: a feature (defineHost) or a format (defineFormat).`);
}

/**
 * The components named, loaded: each a package with a manifest (a module without one is no component, 0403); those
 * given as modules already loaded pass as they are. A package that cannot be loaded, or is not what it says, brings
 * nothing at all: named on the command line, it stops the host from starting, saying which and why; `tolerant` (the
 * Components folder, 0196 step 8), it is listed with why, and the rest go on. One bringing an id that is loaded already
 * (`loaded`, the host's: loadedIds), or that one named before it brings, is such a package: the later of the two; so is
 * one whose host half's features are not what the contract says, take a companion suffix another has, or require
 * features requiring them (against `manifests`, those the host has loaded, and those named before it: 1000 K2).
 */
export async function loadComponents(entries: readonly (HostFeature | string)[] = [], o: { tolerant?: boolean; from?: ComponentInfo['from']; fresh?: number; loaded?: LoadedIds; manifests?: readonly unknown[] } = {}): Promise<LoadedComponents> {
  const out = empty();
  const ids: LoadedIds = new Map([...(o.loaded ?? new Map<string, Map<string, string>>())].map(([k, v]) => [k, new Map(v)]));
  for (const entry of entries) {
    if (typeof entry !== 'string') {
      take(entry, 'a component', out);
      if (isObject(entry)) {
        for (const [kind, id] of claimsOf(entry)) claim(ids, kind, id, 'this host');
        for (const id of fetchedOf(entry)) claim(ids, 'download', id, 'this host');
      }
      continue;
    }
    const found = await locate(entry);
    const info = infoOf(entry, found, o.from ?? 'flag');
    if (!found || found.pkg.kuraa === undefined) {
      // Without a manifest: no component (0403), whatever its module would give.
      const why = `The component ${entry} is not a package with a manifest ("kuraa" in its package.json): a component is named by its folder or its package's name, and says what it is there.`;
      if (!o.tolerant) throw new Error(why);
      info.problem = why;
      out.components.push(info);
      continue;
    }
    const one = empty();
    const mine: LoadedIds = new Map();
    try {
      await loadPackage(entry, found, ids, mine, one, info, [...(o.manifests ?? []), ...out.manifests], o.fresh);
    } catch (e) {
      if (!o.tolerant) throw e;
      info.problem = (e as Error).message;
      out.components.push(info);
      continue;
    }
    for (const [kind, of] of mine) for (const [id, by] of of) claim(ids, kind, id, by);
    for (const k of ['features', 'themes', 'styles', 'languages', 'exportStyles', 'clients', 'formats', 'formatServices', 'manifests'] as const) (out[k] as unknown[]).push(...one[k]);
    out.components.push(info);
  }
  return out;
}

/** The packages in a Components folder (0196, step 8): each folder in it with a package.json, by name. */
export async function componentsIn(dir: string): Promise<string[]> {
  let names: string[];
  try {
    names = await readdir(dir);
    // eslint-disable-next-line kuraa/read-not-absent -- not found, not loaded
  } catch {
    return [];
  }
  const out: string[] = [];
  for (const n of names.sort()) {
    if (n.startsWith('.')) continue;
    const p = join(dir, n);
    // eslint-disable-next-line kuraa/read-not-absent -- not found, not loaded
    if ((await isDir(p)) && (await stat(join(p, 'package.json')).catch(() => null))?.isFile()) out.push(p);
  }
  return out;
}

/** A format's type, once it is a type the host can use (0196, step 7); its version is its manifest's (0403). */
function checkedFormat(f: Format, from: string): FormatType {
  const t = f.type as Partial<DocumentType> & Partial<ShownType>;
  if (typeof t.label !== 'string' || typeof t.match !== 'function') throw new Error(`${from}: its format "${f.type.id}" needs a label and match().`);
  if (!isShownType(f.type) && (typeof t.parse !== 'function' || typeof t.serialize !== 'function' || !t.schema || typeof t.version !== 'number')) {
    throw new Error(`${from}: its format "${f.type.id}" is a document type, and needs a version, a schema, parse() and serialize().`);
  }
  return f.type;
}

/** Options a host is given components by. */
export interface ComponentOptions {
  features?: HostFeature[];
  /** The manifests of the components that bring them (0403). */
  manifests?: readonly unknown[];
  themes?: HostTheme[];
  styles?: HostStyle[];
  /** Language packs (0269): Kuraa's own English (given by the program starting the host), then those components bring. */
  languages?: HostLanguage[];
  /** Export styles components bring (0471, step 4). */
  exportStyles?: BroughtExportStyle[];
  clients?: ComponentClient[];
  types?: FormatType[];
  /** Shown types' services (0428 §6), by the type each serves: given with the types, by whoever starts the host (0634). */
  formatServices?: [type: string, service: FormatService][];
  /** Each package named, as Settings shows it (0196, step 8). */
  components?: ComponentInfo[];
  /** Components named by path or package name (--component), loaded with their manifests (withComponents). */
  run?: { components?: string[] };
}

/** Options with what was loaded added: features, themes, client halves, and formats after the host's own types. */
export function withLoaded<T extends ComponentOptions>(o: T, loaded: LoadedComponents): T {
  return {
    ...o,
    features: [...(o.features ?? []), ...loaded.features],
    manifests: [...(o.manifests ?? []), ...loaded.manifests],
    themes: [...(o.themes ?? []), ...loaded.themes],
    styles: [...(o.styles ?? []), ...loaded.styles],
    languages: [...(o.languages ?? []), ...loaded.languages],
    exportStyles: [...(o.exportStyles ?? []), ...loaded.exportStyles],
    clients: [...(o.clients ?? []), ...loaded.clients],
    ...(loaded.formats.length ? { types: [...(o.types ?? []), ...loaded.formats] } : {}),
    ...(loaded.formatServices.length ? { formatServices: [...(o.formatServices ?? []), ...loaded.formatServices] } : {}),
    components: [...(o.components ?? []), ...loaded.components],
  };
}

/**
 * Options with the components they name loaded: those named on the command line (`run.components`, each stopping the
 * host where it fails), then those in the Components folder (`folder`, each listed where it fails, the rest going on).
 * `without` (0196, §7: started without components from elsewhere): neither, only what the program starting the
 * host gives as modules.
 */
export async function withComponents<T extends ComponentOptions>(o: T, from: { folder?: string; without?: boolean } = {}): Promise<T> {
  const given = o.run?.components ?? [];
  // Loaded once: the names are taken out of the options as what they bring is put in.
  const done = { ...o, run: { ...o.run, components: [] } };
  if (from.without) return done;
  const inFolder = from.folder ? await componentsIn(from.folder) : [];
  if (!given.length && !inFolder.length) return o;
  // The folder's checked against the host's and those named (0196): one of an id they have is listed, with why.
  const named = await loadComponents(given, { loaded: loadedIds(o), manifests: o.manifests });
  const folder = await loadComponents(inFolder, { tolerant: true, from: 'folder', loaded: loadedIds(withLoaded(o, named)), manifests: withLoaded(o, named).manifests });
  const both = empty();
  for (const k of ['features', 'themes', 'styles', 'languages', 'exportStyles', 'clients', 'formats', 'formatServices', 'components', 'manifests'] as const) (both[k] as unknown[]).push(...named[k], ...folder[k]);
  return withLoaded(done, both);
}

const TYPES: { [ext: string]: string } = {
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.map': 'application/json', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.woff2': 'font/woff2', '.woff': 'font/woff',
};

/**
 * A file of a component's client half (`/components/<id>/<version>/<path>`): only from the folder its module is
 * in, only a file there (not a folder, not one reached by a link out of it, not a dotfile), and only of the kinds a
 * page loads. Kept by the browser for good: a new version is another address. Whether the path was one of these.
 */
export async function serveComponentFile(clients: readonly ComponentClient[] | undefined, req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  const m = /^\/components\/([^/]+)\/([^/]+)\/(.+)$/.exec(new URL(req.url ?? '/', 'http://x').pathname);
  if (!m) return false;
  const notFound = () => {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('Not found');
    return true;
  };
  let id: string, version: string, parts: string[];
  try {
    [id, version, parts] = [decodeURIComponent(m[1]!), decodeURIComponent(m[2]!), m[3]!.split('/').map(decodeURIComponent)];
  } catch {
    return notFound();
  }
  const c = clients?.find((x) => x.id === id && x.version === version);
  // Each part a name (0792 A5): not `..` nor a dotfile, nor a `/` or `\` decoded from an escape, nor a NUL.
  if (!c || parts.some((p) => !p || p.startsWith('.') || p.includes('/') || p.includes('\\') || p.includes('\0'))) return notFound();
  const type = TYPES[extname(parts[parts.length - 1]!).toLowerCase()];
  if (!type || (req.method !== 'GET' && req.method !== 'HEAD')) return notFound();
  let file: string;
  try {
    const root = await realpath(c.dir);
    file = await realpath(join(root, ...parts));
    if (!file.startsWith(root + sep) || !(await stat(file)).isFile()) return notFound();
    // eslint-disable-next-line kuraa/read-not-absent -- 404
  } catch {
    return notFound();
  }
  const body = await readFile(file);
  res.writeHead(200, { 'content-type': type, 'content-length': body.length, 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' });
  res.end(req.method === 'HEAD' ? undefined : body);
  return true;
}
