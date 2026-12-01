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
import { readFile, realpath, stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createRequire } from 'node:module';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { FEATURE_API_MINOR, FEATURE_API_VERSION, FEATURE_ID, publisherOf, type HostFeature } from '@kuraa/feature-kit/host';
import { THEME_API_MINOR, THEME_API_VERSION, themeProblem, type NamedTheme, type Theme } from '@kuraa/feature-kit/theme';
import { RUN_API_MINOR, RUN_API_VERSION, type RunComponent } from '@kuraa/run-kit';
import { FORMAT_API_MINOR, FORMAT_API_VERSION, isFormat, type Format } from '@kuraa/editor-kit';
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
  themes: NamedTheme[];
  /** Client halves, for the page to load (0196, step 6). */
  clients: ComponentClient[];
  /** Formats' types (0196, step 7), for the host's types after its own. */
  formats: FormatType[];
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
  format: { major: FORMAT_API_VERSION, minor: FORMAT_API_MINOR, label: 'format API' },
  theme: { major: THEME_API_VERSION, minor: THEME_API_MINOR, label: 'theme format' },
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
  for (const part of ['host', 'client', 'theme'] as const) {
    if (m[part] !== undefined && (typeof m[part] !== 'string' || !m[part])) return `its "${part}" is the path of a file in its package`;
  }
  if (m.host === undefined && m.client === undefined && m.theme === undefined) return 'it names nothing it brings: "host", "client", "theme"';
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
  return RUN_KINDS.flatMap((k) => (Array.isArray(item[k]) ? (item[k] as unknown[]) : []).map((x) => (isObject(x) && typeof x.id === 'string' ? x.id : '')));
}

/** A file a manifest names, in its package: not a path out of it. */
function inPackage(spec: string, dir: string, part: string, path: string): string {
  const file = resolve(dir, path);
  if (relative(dir, file).startsWith(`..${sep}`) || isAbsolute(relative(dir, file))) throw new Error(`The component ${spec}: its "${part}" is not in its package (${path}).`);
  return file;
}

/** A package's theme, by its manifest: read as JSON, checked, never run. */
async function themeFile(spec: string, dir: string, path: string): Promise<Theme> {
  let v: unknown;
  try {
    v = JSON.parse(await readFile(inPackage(spec, dir, 'theme', path), 'utf8'));
  } catch (e) {
    throw new Error(`The component ${spec}: its theme could not be read as JSON: ${(e as Error).message}`, { cause: e });
  }
  const problem = themeProblem(v);
  if (problem) throw new Error(`The component ${spec}: its theme: ${problem}.`);
  return v as Theme;
}

/** A package's host module, by its manifest: the module's default export (or the module), as a list. */
async function hostModule(spec: string, dir: string, path: string): Promise<unknown[]> {
  const file = inPackage(spec, dir, 'host', path);
  let mod: { default?: unknown };
  // What it imports of the contracts and ProseMirror by name: the host's own (host-shared.ts).
  shareWithComponents();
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
  const out: LoadedComponents = { run: [], features: [], themes: [], clients: [], formats: [] };
  const take = (item: unknown, from: string) => {
    if (isObject(item) && isRun(item)) out.run.push(item as unknown as RunComponent);
    else if (isFormat(item)) out.formats.push(checkedFormat(item, from));
    else if (isObject(item) && typeof item.id === 'string') out.features.push(item as unknown as HostFeature);
    else throw new Error(`${from} gives something that is not a component: a run component (defineRunComponent), a feature (defineFeature) or a format (defineFormat).`);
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
      out.themes.push({ id: m.id, theme: await themeFile(entry, found.dir, m.theme) });
    }
    if (m.client) {
      const file = inPackage(entry, found.dir, 'client', m.client);
      if (!(await stat(file).catch(() => null))?.isFile()) throw new Error(`The component ${entry}: its "client" is not a file in its package (${m.client}).`);
      if (out.clients.some((c) => c.id === m.id)) throw new Error(`Two components are "${m.id}" (the second is ${entry}).`);
      const version = typeof found.pkg.version === 'string' && /^[A-Za-z0-9._+-]{1,40}$/.test(found.pkg.version) ? found.pkg.version : '0';
      out.clients.push({ id: m.id, version, dir: dirname(file), module: basename(file) });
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

/**
 * Options with the components they name loaded: their run components in `run.components`, their features after
 * `features`, their themes after `themes`, their formats after the host's own types.
 */
export async function withComponents<T extends { features?: HostFeature[]; themes?: NamedTheme[]; clients?: ComponentClient[]; types?: FormatType[]; run?: { components?: (RunComponent | string)[] } }>(o: T): Promise<T> {
  const named = o.run?.components;
  if (!named?.some((c) => typeof c === 'string')) return o;
  const loaded = await loadComponents(named);
  return {
    ...o,
    features: [...(o.features ?? []), ...loaded.features],
    themes: [...(o.themes ?? []), ...loaded.themes],
    clients: [...(o.clients ?? []), ...loaded.clients],
    ...(loaded.formats.length ? { types: [...(o.types ?? standardTypes), ...loaded.formats] } : {}),
    run: { ...o.run, components: loaded.run },
  };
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
