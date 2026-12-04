// Components the host's owner names (--component; decision 0196): every kind, from a package or a folder laid
// out as one, whose package.json says what it is in a `kuraa` field (its manifest), read before anything of it runs:
//
//   "kuraa": { "id": "acme.cloud", "host": "./dist/host.js", "client": "./dist/client.js",
//              "contracts": { "feature": "2.0" } }
//
// A component with no code says so: only a `theme` (a JSON file of the page's colours and fonts, step 4) or
// `languages` (language packs, JSON files of messages: 0269), read as data and checked, never run. It is safe to add;
// one with a `host` or `client` has the host's rights.
//
// Its `host` module's default export is a run component (defineRunComponent), a feature's host half
// (defineFeature), or a list of them. A component from elsewhere (a package not published as @kuraa/…) has ids
// with its publisher's word (acme.cloud, acme.backup), the manifest's: Kuraa's own ids, with no dot, are not
// for it to take. Its `client` half is the page's to load (not yet: 0196, step 7).
//
// A module named without a manifest is taken as before: a run component, its ids as it gives them.
// Every component runs with the host's rights, so only the owner names them, never a workspace (0091).
import { readdir, readFile, realpath, stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createRequire } from 'node:module';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { FEATURE_API_MINOR, FEATURE_API_VERSION, FEATURE_ID, publisherOf, type HostFeature } from '@kuraa/feature-kit/host';
import { FONT_FILE_LIMITS, isFontFile, STYLE_API_MINOR, STYLE_API_VERSION, STYLE_LIMIT, THEME_API_MINOR, THEME_API_VERSION, themeProblem, type NamedStyle, type NamedTheme, type Theme } from '@kuraa/feature-kit/theme';
import { LANGUAGE_API_MINOR, LANGUAGE_API_VERSION, LANGUAGE_LIMITS, languagePackProblem, type LanguagePack, type NamedLanguagePack } from '@kuraa/feature-kit/language';
import { RUN_API_MINOR, RUN_API_VERSION, RUN_KINDS as RUN_KIND_VERSIONS, type RunComponent } from '@kuraa/run-kit';
import { BLOCK_API_MINOR, BLOCK_API_VERSION, FORMAT_API_MINOR, FORMAT_API_VERSION, isFormat, type Format } from '@kuraa/editor-kit';
import { standardTypes } from '@kuraa/formats';
import { isShownType, type DocumentType, type FormatType, type ShownType } from '@kuraa/kernel';
import { shareWithComponents } from './host-shared.js';

/** What a component's package.json says of it (its `kuraa` field). */
export interface ComponentManifest {
  /** Its id (FEATURE_ID): 'acme.cloud' from elsewhere, a word for one of Kuraa's own. */
  id: string;
  /** Its module for the host, relative to the package. */
  host?: string;
  /** Its module for the page, relative to the package. */
  client?: string;
  /** Its theme (0196, step 4): a JSON file of the page's colours and fonts, relative to the package. Data, never run. */
  theme?: string;
  /**
   * Its style (0212, step 4): a CSS file, relative to the package. Full access, as code is: it can change anything on
   * the page. Shown only to those who choose it.
   */
  style?: string;
  /**
   * Its language packs (0269): JSON files of messages, relative to the package, each a language (`./fr.json`). Data,
   * never run: shown to those who choose the language, in Settings › You.
   */
  languages?: string[];
  /** The contracts it was written for, as `major.minor`: { feature: '2.0', run: '1.0' }. */
  contracts?: { [contract: string]: string };
  /** What people call it (0196, §7), up to 60 characters: Settings shows it, loaded or not. Absent, its package's name. */
  label?: string;
}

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
  /** What it brings, by kind. */
  brings: ('feature' | 'format' | 'theme' | 'style' | 'language' | 'run' | 'client')[];
  /** Why it is not in use (it could not be loaded, or is not what it says), or null where it is. */
  problem: string | null;
  /** Taken out of the Components folder: in use until the app starts again. */
  removed?: boolean;
}

/**
 * What components bring the host: run components (a module without a manifest still by its path, for
 * loadRunComponents), and features' host halves, in the order they were named.
 */
export interface LoadedComponents {
  run: (RunComponent | string)[];
  features: HostFeature[];
  /** Themes, each by its component's id. */
  themes: HostTheme[];
  /** Styles (0212, step 4), each by its component's id. */
  styles: HostStyle[];
  /** Language packs (0269), each by its component's id. */
  languages: HostLanguage[];
  /** Client halves, for the page to load (0196, step 6). */
  clients: ComponentClient[];
  /** Formats' types (0196, step 7), for the host's types after its own. */
  formats: FormatType[];
  /** Each package named, as Settings shows it, loaded or not (0196, step 8). */
  components: ComponentInfo[];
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
  version: string;
  /** The folder served. */
  dir: string;
  /** The module, by its path in that folder. */
  module: string;
}

/** Where the page asks for a component's client module. */
export const clientUrl = (c: ComponentClient) => `/components/${encodeURIComponent(c.id)}/${encodeURIComponent(c.version)}/${c.module.split('/').map(encodeURIComponent).join('/')}`;

/** The contracts a manifest may name, and the version this host speaks of each. */
const CONTRACTS: { [contract: string]: { major: number; minor: number; label: string } } = {
  feature: { major: FEATURE_API_VERSION, minor: FEATURE_API_MINOR, label: 'feature API' },
  run: { major: RUN_API_VERSION, minor: RUN_API_MINOR, label: 'run component API' },
  // Each kind of run component by its own version (0326): "run.devices": "1.0".
  ...Object.fromEntries(Object.entries(RUN_KIND_VERSIONS).map(([kind, v]) => [`run.${kind}`, { ...v, label: `run.${kind} API` }])),
  format: { major: FORMAT_API_VERSION, minor: FORMAT_API_MINOR, label: 'format API' },
  block: { major: BLOCK_API_VERSION, minor: BLOCK_API_MINOR, label: 'block renderer API' },
  theme: { major: THEME_API_VERSION, minor: THEME_API_MINOR, label: 'theme format' },
  style: { major: STYLE_API_VERSION, minor: STYLE_API_MINOR, label: 'style tokens' },
  language: { major: LANGUAGE_API_VERSION, minor: LANGUAGE_API_MINOR, label: 'language pack format' },
};

const RUN_KINDS = ['engines', 'environments', 'tools', 'syncs', 'renderers', 'references', 'devices', 'voices'] as const;

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** A run component (defineRunComponent: a name, and what it brings) or a feature's host half (defineFeature: an id). */
const isRun = (v: Record<string, unknown>) => typeof v.name === 'string' && !('id' in v);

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

const isDir = async (path: string) => (await stat(path).catch(() => null))?.isDirectory() ?? false;

/** A component named by path or package name: its folder and package.json, where it has them. */
async function locate(spec: string): Promise<{ dir: string; pkg: Record<string, unknown> } | null> {
  const dir = spec.startsWith('.') || isAbsolute(spec) ? ((await isDir(resolve(spec))) ? resolve(spec) : null) : packageDir(spec);
  if (!dir) return null;
  try {
    const pkg = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8')) as unknown;
    return isObject(pkg) ? { dir, pkg } : null;
  } catch {
    return null;
  }
}

/** A manifest checked: what is wrong with it, in words, or null. */
export function manifestProblem(m: unknown, packageName: string | null): string | null {
  if (!isObject(m)) return 'its "kuraa" field in package.json is not an object';
  if (typeof m.id !== 'string' || !FEATURE_ID.test(m.id)) return `its id ("kuraa": { "id" }) is lower-case letters, digits and dashes: its publisher's, a dot, and its own (acme.cloud)`;
  if (publisherOf(m.id) === null && !packageName?.startsWith('@kuraa/')) return `its id "${m.id}" is one of Kuraa's own, with no publisher: one from elsewhere is its publisher's, a dot, and its own (acme.${m.id})`;
  for (const part of ['host', 'client', 'theme', 'style'] as const) {
    if (m[part] !== undefined && (typeof m[part] !== 'string' || !m[part])) return `its "${part}" is the path of a file in its package`;
  }
  if (m.languages !== undefined && (!Array.isArray(m.languages) || !m.languages.length || m.languages.some((f) => typeof f !== 'string' || !f))) return 'its "languages" are the paths of files in its package: ["./fr.json"]';
  if (m.host === undefined && m.client === undefined && m.theme === undefined && m.style === undefined && m.languages === undefined) return 'it names nothing it brings: "host", "client", "theme", "style", "languages"';
  if (m.label !== undefined && (typeof m.label !== 'string' || !m.label.trim() || m.label.length > 60)) return 'its "label" is its name for people, up to 60 characters';
  if (m.contracts !== undefined) {
    if (!isObject(m.contracts)) return 'its "contracts" are an object, each a version: { "feature": "2.0" }';
    for (const [name, version] of Object.entries(m.contracts)) {
      const c = CONTRACTS[name];
      if (!c) return `it was written for a contract this host does not have ("${name}"; it has ${Object.keys(CONTRACTS).join(', ')})`;
      const v = typeof version === 'string' ? /^(\d+)\.(\d+)$/.exec(version) : null;
      if (!v) return `its version of the ${c.label} is major.minor ("${String(version)}")`;
      if (Number(v[1]) !== c.major || Number(v[2]) > c.minor) {
        return `it was written for version ${version} of the ${c.label}; this host speaks version ${c.major}.${c.minor}${Number(v[1]) === c.major ? ': it needs a newer Kuraa' : ''}`;
      }
    }
  }
  return null;
}

/** Every id a component brings: its features', its formats', and each thing its run components bring. */
function idsOf(item: Record<string, unknown>): string[] {
  if (isFormat(item)) return [item.type.id];
  if (!isRun(item)) return typeof item.id === 'string' ? [item.id] : [];
  const ids = RUN_KINDS.flatMap((k) => (Array.isArray(item[k]) ? (item[k] as unknown[]) : []).map((x) => (isObject(x) && typeof x.id === 'string' ? x.id : '')));
  // The formats its renderers describe (0196, step 9) are its publisher's too.
  const described = (Array.isArray(item.renderers) ? (item.renderers as unknown[]) : []).flatMap((x) => (isObject(x) && Array.isArray(x.describes) ? (x.describes as unknown[]) : []));
  return [...ids, ...described.map((d) => (isObject(d) && typeof d.id === 'string' ? d.id : ''))];
}

/** What each kind of run component's ids name, in words. */
const RUN_KIND_NAMES: { [k in (typeof RUN_KINDS)[number]]: string } = {
  engines: 'engine', environments: 'environment', tools: 'tool', syncs: 'sync', renderers: 'renderer', references: 'reference source', devices: 'device', voices: 'voice source',
};

const listOf = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/**
 * Every id loaded, by what it names (a component, a feature, a format, each kind a run component brings, a theme, a
 * style, a client half), and what brought it: one registry, each package checked against it as it is loaded, so that
 * two of one id never reach a workspace's host, which refuses the clash as it is made, and so every workspace with it.
 */
export type LoadedIds = Map<string, Map<string, string>>;

/** The ids a component brings (one item its host module gives, or one given as a module), each with what it names. */
function claimsOf(item: Record<string, unknown>): [kind: string, id: string][] {
  if (isFormat(item)) return [['format', item.type.id]];
  if (isRun(item)) {
    const out: [string, string][] = [];
    for (const k of RUN_KINDS) for (const x of listOf(item[k])) if (isObject(x) && typeof x.id === 'string') out.push([RUN_KIND_NAMES[k], x.id]);
    // A format service is known by the shown type it serves (components.ts).
    for (const x of listOf(item.formats)) if (isObject(x) && typeof x.type === 'string') out.push(['format service', x.type]);
    return out;
  }
  if (typeof item.id !== 'string') return [];
  // A feature's file types are registered with the formats', in one registry, whether it is on or off (features.ts).
  return [['feature', item.id], ...listOf(item.types).flatMap((t): [string, string][] => (isObject(t) && typeof t.id === 'string' ? [['format', t.id]] : []))];
}

function claim(ids: LoadedIds, kind: string, id: string, by: string): void {
  let of = ids.get(kind);
  if (!of) ids.set(kind, (of = new Map()));
  if (!of.has(id)) of.set(id, by);
}

/**
 * The ids a host's options have loaded already: their features (and those features' file types), their formats (the
 * host's own where they name none), the run components given as modules, the components named, and the themes,
 * styles and client halves. A run component named by its path alone is known by its ids only once it is loaded
 * (loadRunComponents, which refuses a clash among those).
 */
export function loadedIds(o: ComponentOptions): LoadedIds {
  const ids: LoadedIds = new Map();
  const here = 'this host';
  for (const t of o.types ?? standardTypes) claim(ids, 'format', t.id, here);
  for (const f of o.features ?? []) for (const [kind, id] of claimsOf(f as unknown as Record<string, unknown>)) claim(ids, kind, id, here);
  for (const r of o.run?.components ?? []) if (isObject(r)) for (const [kind, id] of claimsOf(r)) claim(ids, kind, id, here);
  // Each component in use: one taken out of the Components folder still is (a module once loaded stays), until the app starts again.
  for (const c of o.components ?? []) if (c.id && !c.problem) claim(ids, 'component', c.id, `the component ${c.label}`);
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
    throw new Error(`The component ${entry} brings the ${kind} "${id}", which ${by === undefined ? 'it brings twice' : `${by} brings already`}: one id is one ${kind}.`);
  }
  claim(mine, kind, id, `the component ${entry}`);
}

/** A file a manifest names, in its package: not a path out of it. */
function inPackage(spec: string, dir: string, part: string, path: string): string {
  const file = resolve(dir, path);
  if (relative(dir, file).startsWith(`..${sep}`) || isAbsolute(relative(dir, file))) throw new Error(`The component ${spec}: its "${part}" is not in its package (${path}).`);
  return file;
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
  // What it imports of the contracts and ProseMirror by name: the host's own (host-shared.ts).
  shareWithComponents();
  try {
    // Fresh (an author's quick loop, 0196 step 11): imported again, as a module of its own, at an address of its own.
    mod = (await import(`${pathToFileURL(file).href}${fresh ? `?fresh=${fresh}` : ''}`)) as { default?: unknown };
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
    brings: [],
    problem: null,
  };
}

const empty = (): LoadedComponents => ({ run: [], features: [], themes: [], styles: [], languages: [], clients: [], formats: [], components: [] });

/** One package, by its manifest, into what it brings; throws, saying why, where it cannot be loaded or is not what it says. */
async function loadPackage(entry: string, found: { dir: string; pkg: Record<string, unknown> }, ids: LoadedIds, mine: LoadedIds, into: LoadedComponents, info: ComponentInfo, fresh?: number): Promise<void> {
  const manifest = found.pkg.kuraa;
  const name = typeof found.pkg.name === 'string' ? found.pkg.name : null;
  const problem = manifestProblem(manifest, name);
  if (problem) throw new Error(`The component ${entry}: ${problem}.`);
  const m = manifest as ComponentManifest;
  const brings = new Set<ComponentInfo['brings'][number]>();
  if (m.theme) {
    claimNew(ids, mine, entry, 'theme', m.id, `Two components are the theme "${m.id}" (the second is ${entry}).`);
    into.themes.push({ id: m.id, ...(await themeFile(entry, found.dir, m.theme)) });
    brings.add('theme');
  }
  if (m.style) {
    claimNew(ids, mine, entry, 'style', m.id, `Two components are the style "${m.id}" (the second is ${entry}).`);
    const description = info.description && info.description.length <= 200 ? info.description : undefined;
    into.styles.push({ id: m.id, label: info.label, ...(description ? { description } : {}), css: await styleFile(entry, found.dir, m.style) });
    brings.add('style');
  }
  for (const path of m.languages ?? []) {
    const pack = await languageFile(entry, found.dir, path);
    claimNew(ids, mine, entry, 'language', `${m.id} ${pack.locale}`, `The component ${entry} brings two language packs for ${pack.locale}: one component, one pack for each language.`);
    into.languages.push({ id: m.id, pack });
    brings.add('language');
  }
  if (m.client) {
    const file = inPackage(entry, found.dir, 'client', m.client);
    if (!(await stat(file).catch(() => null))?.isFile()) throw new Error(`The component ${entry}: its "client" is not a file in its package (${m.client}).`);
    claimNew(ids, mine, entry, 'client', m.id, `Two components are "${m.id}" (the second is ${entry}).`);
    const version = typeof found.pkg.version === 'string' && /^[A-Za-z0-9._+-]{1,40}$/.test(found.pkg.version) ? found.pkg.version : '0';
    // Fresh, at an address of its own, so the page does not keep the one before.
    into.clients.push({ id: m.id, version: fresh ? `${version}-dev.${fresh}` : version, dir: dirname(file), module: basename(file) });
    brings.add('client');
  }
  // Itself by its id: Settings and Remove know a component by it.
  claimNew(ids, mine, entry, 'component', m.id, `Two components are "${m.id}" (the second is ${entry}).`);
  if (m.host) {
    const items = await hostModule(entry, found.dir, m.host, fresh);
    const publisher = publisherOf(m.id);
    for (const item of items) {
      if (!isObject(item)) throw new Error(`The component ${entry} gives something that is not a component.`);
      // From elsewhere: each id its publisher's, as its manifest's is (Kuraa's own are not for it to take).
      if (publisher !== null) {
        const theirs = idsOf(item).filter((id) => publisherOf(id) !== publisher);
        if (theirs.length) throw new Error(`The component ${entry} (${m.id}) brings ids that are not its publisher's: ${theirs.map((i) => `"${i}"`).join(', ')} (each is ${publisher}.…).`);
      }
      for (const [kind, id] of claimsOf(item)) claimNew(ids, mine, entry, kind, id);
      brings.add(take(item, `The component ${entry}`, into));
    }
  }
  info.brings = [...brings];
}

/** What a component gives, where it goes; throws, saying so, for what is not a component. */
function take(item: unknown, from: string, out: LoadedComponents): ComponentInfo['brings'][number] {
  if (isObject(item) && isRun(item)) {
    out.run.push(item as unknown as RunComponent);
    return 'run';
  }
  if (isFormat(item)) {
    out.formats.push(checkedFormat(item, from));
    return 'format';
  }
  if (isObject(item) && typeof item.id === 'string') {
    out.features.push(item as unknown as HostFeature);
    return 'feature';
  }
  throw new Error(`${from} gives something that is not a component: a run component (defineRunComponent), a feature (defineFeature) or a format (defineFormat).`);
}

/**
 * The components named, loaded: each a package with a manifest, or a module of a run component as before; those
 * given as modules already loaded pass as they are. A package that cannot be loaded, or is not what it says, brings
 * nothing at all: named on the command line, it stops the host from starting, saying which and why; `tolerant` (the
 * Components folder, 0196 step 8), it is listed with why, and the rest go on. One bringing an id that is loaded already
 * (`loaded`, the host's: loadedIds), or that one named before it brings, is such a package: the later of the two.
 */
export async function loadComponents(entries: readonly (RunComponent | HostFeature | string)[] = [], o: { tolerant?: boolean; from?: ComponentInfo['from']; fresh?: number; loaded?: LoadedIds } = {}): Promise<LoadedComponents> {
  const out = empty();
  const ids: LoadedIds = new Map([...(o.loaded ?? new Map<string, Map<string, string>>())].map(([k, v]) => [k, new Map(v)]));
  for (const entry of entries) {
    if (typeof entry !== 'string') {
      take(entry, 'a component', out);
      if (isObject(entry)) for (const [kind, id] of claimsOf(entry)) claim(ids, kind, id, 'this host');
      continue;
    }
    const found = await locate(entry);
    if (!found || found.pkg.kuraa === undefined) {
      // Without a manifest: a run component's module, as before (its checks are loadRunComponents's).
      out.run.push(entry);
      continue;
    }
    const info = infoOf(entry, found, o.from ?? 'flag');
    const one = empty();
    const mine: LoadedIds = new Map();
    try {
      await loadPackage(entry, found, ids, mine, one, info, o.fresh);
    } catch (e) {
      if (!o.tolerant) throw e;
      info.problem = (e as Error).message;
      out.components.push(info);
      continue;
    }
    for (const [kind, of] of mine) for (const [id, by] of of) claim(ids, kind, id, by);
    for (const k of ['run', 'features', 'themes', 'styles', 'languages', 'clients', 'formats'] as const) (out[k] as unknown[]).push(...one[k]);
    out.components.push(info);
  }
  return out;
}

/** The packages in a Components folder (0196, step 8): each folder in it with a package.json, by name. */
export async function componentsIn(dir: string): Promise<string[]> {
  let names: string[];
  try {
    names = await readdir(dir);
  } catch {
    return [];
  }
  const out: string[] = [];
  for (const n of names.sort()) {
    if (n.startsWith('.')) continue;
    const p = join(dir, n);
    if ((await isDir(p)) && (await stat(join(p, 'package.json')).catch(() => null))?.isFile()) out.push(p);
  }
  return out;
}

/** A format's type, once its version is one this host serves and it is a type the host can use (0196, step 7). */
function checkedFormat(f: Format, from: string): FormatType {
  const minor = f.apiMinor ?? 0;
  if (f.apiVersion !== FORMAT_API_VERSION || !Number.isInteger(minor) || minor > FORMAT_API_MINOR) {
    throw new Error(`${from}: its format "${f.type.id}" was written for version ${f.apiVersion}.${minor} of the format API; this host speaks version ${FORMAT_API_VERSION}.${FORMAT_API_MINOR}${f.apiVersion === FORMAT_API_VERSION ? ': it needs a newer Kuraa' : ''}.`);
  }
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
  themes?: HostTheme[];
  styles?: HostStyle[];
  /** Language packs (0269): Kuraa's own English (given by the program starting the host), then those components bring. */
  languages?: HostLanguage[];
  clients?: ComponentClient[];
  types?: FormatType[];
  /** Each package named, as Settings shows it (0196, step 8). */
  components?: ComponentInfo[];
  run?: { components?: (RunComponent | string)[] };
}

/** Options with what was loaded added: run components, features, themes, client halves, formats after the host's own types. */
export function withLoaded<T extends ComponentOptions>(o: T, loaded: LoadedComponents, run: (RunComponent | string)[]): T {
  return {
    ...o,
    features: [...(o.features ?? []), ...loaded.features],
    themes: [...(o.themes ?? []), ...loaded.themes],
    styles: [...(o.styles ?? []), ...loaded.styles],
    languages: [...(o.languages ?? []), ...loaded.languages],
    clients: [...(o.clients ?? []), ...loaded.clients],
    ...(loaded.formats.length ? { types: [...(o.types ?? standardTypes), ...loaded.formats] } : {}),
    components: [...(o.components ?? []), ...loaded.components],
    run: { ...o.run, components: run },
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
  if (from.without) return { ...o, run: { ...o.run, components: given.filter((c) => typeof c !== 'string') } };
  const inFolder = from.folder ? await componentsIn(from.folder) : [];
  if (!given.some((c) => typeof c === 'string') && !inFolder.length) return o;
  // The folder's checked against the host's and those named (0196): one of an id they have is listed, with why.
  const named = await loadComponents(given, { loaded: loadedIds(o) });
  const folder = await loadComponents(inFolder, { tolerant: true, from: 'folder', loaded: loadedIds(withLoaded(o, named, named.run)) });
  const both = empty();
  for (const k of ['features', 'themes', 'styles', 'languages', 'clients', 'formats', 'components'] as const) (both[k] as unknown[]).push(...named[k], ...folder[k]);
  return withLoaded(o, both, [...named.run, ...folder.run]);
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
  if (!c || parts.some((p) => !p || p.startsWith('.') || p.includes('\\'))) return notFound();
  const type = TYPES[extname(parts[parts.length - 1]!).toLowerCase()];
  if (!type || (req.method !== 'GET' && req.method !== 'HEAD')) return notFound();
  let file: string;
  try {
    const root = await realpath(c.dir);
    file = await realpath(join(root, ...parts));
    if (!file.startsWith(root + sep) || !(await stat(file)).isFile()) return notFound();
  } catch {
    return notFound();
  }
  const body = await readFile(file);
  res.writeHead(200, { 'content-type': type, 'content-length': body.length, 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' });
  res.end(req.method === 'HEAD' ? undefined : body);
  return true;
}
