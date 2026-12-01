// Components the host's owner names (--component; decision 0196): every kind, from a package or a folder laid
// out as one, whose package.json says what it is in a `kuraa` field (its manifest), read before anything of it runs:
//
//   "kuraa": { "id": "acme.cloud", "host": "./dist/host.js", "client": "./dist/client.js",
//              "contracts": { "feature": "2.0" } }
//
// A component with no code says so: only a `theme` (a JSON file of the page's colours and fonts, step 4), read as
// data and checked, never run. It is safe to add; one with a `host` or `client` has the host's rights.
//
// Its `host` module's default export is a run component (defineRunComponent), a feature's host half
// (defineFeature), or a list of them. A component from elsewhere (a package not published as @kuraa/…) has ids
// with its publisher's word (acme.cloud, acme.backup), the manifest's: Kuraa's own ids, with no dot, are not
// for it to take. Its `client` half is the page's to load (not yet: 0196, step 7).
//
// A module named without a manifest is taken as before: a run component, its ids as it gives them.
// Every component runs with the host's rights, so only the owner names them, never a workspace (0091).
import { readFile, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { FEATURE_API_MINOR, FEATURE_API_VERSION, FEATURE_ID, publisherOf, type HostFeature } from '@kuraa/feature-kit/host';
import { FONT_FILE_LIMITS, isWoff2, STYLE_API_MINOR, STYLE_API_VERSION, STYLE_LIMIT, THEME_API_MINOR, THEME_API_VERSION, themeProblem, type NamedStyle, type NamedTheme, type Theme } from '@kuraa/feature-kit/theme';
import { RUN_API_MINOR, RUN_API_VERSION, type RunComponent } from '@kuraa/run-kit';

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
   * Its style (0202, step 4): a CSS file, relative to the package. Full access, as code is: it can change anything on
   * the page. Shown only to those who choose it.
   */
  style?: string;
  /** Its name for people, up to 60 characters: a style's, where it is chosen. */
  label?: string;
  /** The contracts it was written for, as `major.minor`: { feature: '2.0', run: '1.0' }. */
  contracts?: { [contract: string]: string };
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
  /** Styles (0202, step 4), each by its component's id. */
  styles: HostStyle[];
}

/** A style as the host has it: its CSS, read as the host started. */
export interface HostStyle extends NamedStyle {
  css: string;
}

/** A theme as the host has it: and the bytes of the fonts it brings (0202, step 3), in its `fontFiles`' order, checked. */
export interface HostTheme extends NamedTheme {
  fontBytes?: Uint8Array[];
}

/** The contracts a manifest may name, and the version this host speaks of each. */
const CONTRACTS: { [contract: string]: { major: number; minor: number; label: string } } = {
  feature: { major: FEATURE_API_VERSION, minor: FEATURE_API_MINOR, label: 'feature API' },
  run: { major: RUN_API_VERSION, minor: RUN_API_MINOR, label: 'run component API' },
  theme: { major: THEME_API_VERSION, minor: THEME_API_MINOR, label: 'theme format' },
  style: { major: STYLE_API_VERSION, minor: STYLE_API_MINOR, label: 'style tokens' },
};

const RUN_KINDS = ['engines', 'environments', 'tools', 'syncs', 'renderers', 'references', 'devices'] as const;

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
  if (m.host === undefined && m.client === undefined && m.theme === undefined && m.style === undefined) return 'it names nothing it brings: "host", "client", "theme", "style"';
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

/** Every id a component brings: its features', and each thing its run components bring. */
function idsOf(item: Record<string, unknown>): string[] {
  if (!isRun(item)) return typeof item.id === 'string' ? [item.id] : [];
  return RUN_KINDS.flatMap((k) => (Array.isArray(item[k]) ? (item[k] as unknown[]) : []).map((x) => (isObject(x) && typeof x.id === 'string' ? x.id : '')));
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
  // Beside the theme, in the package; each a WOFF2 font, no larger than a theme's fonts may be (0202, step 3).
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
    if (!isWoff2(bytes)) throw new Error(`The component ${spec}: its theme's font ${f.file} is not a WOFF2 font.`);
    if (bytes.byteLength > FONT_FILE_LIMITS.bytes) throw new Error(`The component ${spec}: its theme's font ${f.file} is larger than a theme's font may be (${FONT_FILE_LIMITS.bytes / 1e6} MB).`);
    total += bytes.byteLength;
    if (total > FONT_FILE_LIMITS.total) throw new Error(`The component ${spec}: its theme's fonts are larger together than a theme's may be (${FONT_FILE_LIMITS.total / 1e6} MB).`);
    fontBytes.push(bytes);
  }
  return { theme, fontBytes };
}

/** A package's style, by its manifest (0202, step 4): CSS, as text, no larger than a style may be. */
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
async function hostModule(spec: string, dir: string, path: string): Promise<unknown[]> {
  const file = inPackage(spec, dir, 'host', path);
  let mod: { default?: unknown };
  try {
    mod = (await import(pathToFileURL(file).href)) as { default?: unknown };
  } catch (e) {
    throw new Error(`Could not load the component ${spec}: ${(e as Error).message}`, { cause: e });
  }
  const v = mod.default ?? mod;
  return Array.isArray(v) ? v : [v];
}

/**
 * The components named (`--component`), loaded: each a package with a manifest, or a module of a run component as
 * before; those given as modules already loaded pass as they are. Throws, saying which and why, for one that cannot
 * be loaded or is not what it says: the host does not start with it.
 */
export async function loadComponents(entries: readonly (RunComponent | HostFeature | string)[] = []): Promise<LoadedComponents> {
  const out: LoadedComponents = { run: [], features: [], themes: [], styles: [] };
  const take = (item: unknown, from: string) => {
    if (isObject(item) && isRun(item)) out.run.push(item as unknown as RunComponent);
    else if (isObject(item) && typeof item.id === 'string') out.features.push(item as unknown as HostFeature);
    else throw new Error(`${from} gives something that is neither a run component (defineRunComponent) nor a feature (defineFeature).`);
  };
  for (const entry of entries) {
    if (typeof entry !== 'string') {
      take(entry, 'a component');
      continue;
    }
    const found = await locate(entry);
    const manifest = found?.pkg.kuraa;
    if (!found || manifest === undefined) {
      // Without a manifest: a run component's module, as before (its checks are loadRunComponents's).
      out.run.push(entry);
      continue;
    }
    const name = typeof found.pkg.name === 'string' ? found.pkg.name : null;
    const problem = manifestProblem(manifest, name);
    if (problem) throw new Error(`The component ${entry}: ${problem}.`);
    const m = manifest as ComponentManifest;
    if (m.theme) {
      if (out.themes.some((t) => t.id === m.id)) throw new Error(`Two components are the theme "${m.id}" (the second is ${entry}).`);
      out.themes.push({ id: m.id, ...(await themeFile(entry, found.dir, m.theme)) });
    }
    if (m.style) {
      if (out.styles.some((t) => t.id === m.id)) throw new Error(`Two components are the style "${m.id}" (the second is ${entry}).`);
      const description = typeof found.pkg.description === 'string' && found.pkg.description.length <= 200 ? found.pkg.description : undefined;
      out.styles.push({ id: m.id, label: m.label?.trim() ?? m.id, ...(description ? { description } : {}), css: await styleFile(entry, found.dir, m.style) });
    }
    if (!m.host) continue;
    const items = await hostModule(entry, found.dir, m.host);
    const publisher = publisherOf(m.id);
    for (const item of items) {
      if (!isObject(item)) throw new Error(`The component ${entry} gives something that is not a component.`);
      // From elsewhere: each id its publisher's, as its manifest's is (Kuraa's own are not for it to take).
      if (publisher !== null) {
        const theirs = idsOf(item).filter((id) => publisherOf(id) !== publisher);
        if (theirs.length) throw new Error(`The component ${entry} (${m.id}) brings ids that are not its publisher's: ${theirs.map((i) => `"${i}"`).join(', ')} (each is ${publisher}.…).`);
      }
      take(item, `The component ${entry}`);
    }
  }
  return out;
}

/**
 * Options with the components they name loaded: their run components in `run.components`, their features after
 * `features`, their themes after `themes`.
 */
export async function withComponents<T extends { features?: HostFeature[]; themes?: HostTheme[]; styles?: HostStyle[]; run?: { components?: (RunComponent | string)[] } }>(o: T): Promise<T> {
  const named = o.run?.components;
  if (!named?.some((c) => typeof c === 'string')) return o;
  const loaded = await loadComponents(named);
  return { ...o, features: [...(o.features ?? []), ...loaded.features], themes: [...(o.themes ?? []), ...loaded.themes], styles: [...(o.styles ?? []), ...loaded.styles], run: { ...o.run, components: loaded.run } };
}
