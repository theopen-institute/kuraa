// Testing a Kuraa component (docs/decisions/0196-components-from-elsewhere.md, step 11), as its author would, outside
// Kuraa's repository:
//
//   checkComponent(dir)      what is wrong with a built component's package before anyone adds it: its manifest, the
//                            points it names against the kits and contracts its package depends on (a point's
//                            contract told by its id, 0426 H3: `inspector.sections`'s is @kuraa-writer/inspector's;
//                            the kits named loosely, `>=` a major, as its points alone say where it runs: 0434 §3),
//                            its files, what its built halves import against what the host and the page share
//                            (0403, step 6), the versions
//                            its manifest says against the members its sources use (their `@since`, read with
//                            TypeScript's checker), its class names (0426 §3: each its own, by its id, and each
//                            selector of its styles under one of them), and whether the host can load it (ids its
//                            publisher's, versions served, what it gives a component), and its own points against
//                            the version published (none taking a new major, 1000)
//   startTestHost({ ... })   a real Kuraa host on a workspace of its own (the files given), with the component and
//                            nothing else of Kuraa's but its formats: its routes asked, its features turned on, its
//                            themes and client halves served, as in the app
//
// The host is Kuraa's own, the same as the desktop app's and a server's.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import semver from 'semver';
import { pointOwner } from '@kuraa-writer/feature-kit';
import table from '@kuraa-writer/host/shared-modules.json' with { type: 'json' };
import { loadComponents, manifestProblem, repositoryAt, startHost, type RunningHost } from '@kuraa-writer/host';
import { standardFormatManifests, standardFormatServices, standardTypes } from '@kuraa-writer/own-components/formats';
import { importProblems } from './built.js';
import { classProblems } from './classes.js';
import { KIT_POINTS, KIT_RETIRED, KITS } from './kits.js';
import { checkSources } from './sources.js';

export { importProblems, type BuiltParts } from './built.js';
export { importsOf } from './imports.js';
export { classPrefixes, classProblems, drawnClasses, stylesProblems, type DrawnClass } from './classes.js';
export { checkSources, pointsUsed, sourceFiles, versionProblems, type NamedPoints, type PointsUsed, type PointTables } from './sources.js';

/**
 * The kits that declare each of Kuraa's points (their `POINTS`, 0403, 0434): what a component's `peerDependencies`
 * should name one of for a point it requires or uses. Not a theme's, a style's or a language pack's: data, depending on
 * no package. A point declared in a contract is found by its id instead (declaredIn).
 */
const KIT_OF: { [point: string]: string[] } = Object.fromEntries(
  // A retired point (0434 §5) among its kit's: a component naming it runs, served by that kit's translation.
  Object.entries(KIT_POINTS).flatMap(([kit, points]) => [...Object.keys(points), ...Object.keys(KIT_RETIRED[kit] ?? {})].flatMap((p) => {
    if (['kuraa.theme', 'kuraa.style', 'kuraa.export-style', 'kuraa.language'].includes(p)) return [];
    // The views of shown files' points (0417 §1): their versions in page-kit's table, their tokens and types in the
    // editor's contract, whose id they do not start with.
    if (/^shown\./.test(p)) return [[p, ['@kuraa-writer/editor']]];
    // The device's services, which a page half is given through page-kit's context (`ctx.platform`), their types
    // re-exported there.
    if (kit === '@kuraa-writer/platform-kit') return [[p, [kit, '@kuraa-writer/page-kit']]];
    return [[p, [kit]]];
  })),
);

/**
 * The packages of Kuraa's whose `/contract` is published and shared (0426, H3: the table of what is shared): the
 * editor's, and Kuraa's components' (`@kuraa-writer/inspector`).
 */
const CONTRACTS = new Set(
  (table.modules as { name: string; published?: boolean }[])
    .filter((m) => m.published !== false)
    .flatMap((m) => /^(@kuraa-writer\/[^/]+)\/contract$/.exec(m.name)?.[1] ?? []),
);

/**
 * Where a point is declared, from its id (0426, H3): a point `<owner>.<name>` whose owner has a published contract is
 * declared in it (`inspector.sections` in @kuraa-writer/inspector/contract, `editor.plugins` in the editor's), whatever
 * its version is kept in; else in the kits whose `POINTS` describe it (any of them will do). Null for a point of a
 * component from elsewhere, whose package its id does not say.
 */
export function declaredIn(point: string): string[] | null {
  const owner = `@kuraa-writer/${pointOwner(point)}`;
  if (point.includes('.') && CONTRACTS.has(owner)) return [owner];
  return KIT_OF[point] ?? null;
}

/**
 * Whether a peer range of a kit has an upper bound (`^1.0.0`, `1.x`, `<2`): it would keep the component off a later
 * kit that still serves its points (0434 §3), as no kit's major decides whether a component runs.
 */
const bounded = (range: string) => !semver.validRange(range) || !semver.satisfies('9999.0.0', range);

/**
 * Where a component's own point (its manifest's `provides`) has taken a new major since the version published (1000,
 * Not decided 4, settled): a component's point never does, as a major turns off every component naming the one before
 * (a component's point has one version served, no translation, 0434). What breaks it is a new point, the old one served
 * while its owner cares to. A point no longer provided is the owner's to drop, and is not said here.
 */
export function pointMajorProblems(provides: { readonly [point: string]: string }, published: { readonly [point: string]: string }): string[] {
  return Object.entries(published).flatMap(([point, was]) => {
    const now = provides[point];
    const major = (v: string | undefined) => (v && /^\d+\.\d+$/.test(v) ? Number(v.split('.')[0]) : null);
    const [before, after] = [major(was), major(now)];
    return before !== null && after !== null && after > before
      ? [`its own point ${point} is ${now} where the version published offers ${was}: a component's point never takes a new major, as every component naming ${point} ${before}.x would be turned off; give what breaks it a new point (${point}2, say), and keep ${point} at ${before}.x, served while you care to`]
      : [];
  });
}

/**
 * What pnpm compat knows of each package of Kuraa's with points (0434 §7, its kits.json): beside the published kit's
 * module as its release had it (build.mjs), so the version published; in Kuraa's repository, as committed.
 */
const COMPAT_RECORD = ['./compat-kits.json', '../../../../contracts/compat/declarations/kits.json'];

/** The points the version published of one of Kuraa's packages provides, as pnpm compat knows it; null for one it does not know. */
export function publishedPoints(name: string): { [point: string]: string } | null {
  const at = /^@kuraa-writer\/([^/]+)$/.exec(name);
  if (!at) return null;
  for (const file of COMPAT_RECORD) {
    try {
      const record = (JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8')) as { [pkg: string]: { points: { [point: string]: string } } | undefined })[at[1]!];
      return record ? { ...record.points } : null;
    } catch {
      // Not there.
    }
  }
  return null;
}

/**
 * What is wrong with a built component (its folder), each in words; none where it is ready to add. Its host half is
 * loaded, as a host loads it. Its sources (`src`, .ts files) are read with TypeScript's checker for the versions they
 * use, unless `sources` is false: slower than the rest, as it reads the kits' types too.
 */
export async function checkComponent(dir: string, o: { sources?: boolean; published?: { readonly [point: string]: string } | null } = {}): Promise<string[]> {
  const at = resolve(dir);
  const problems: string[] = [];
  let pkg: Record<string, unknown>;
  try {
    pkg = JSON.parse(readFileSync(join(at, 'package.json'), 'utf8')) as Record<string, unknown>;
  } catch {
    return [`${at} has no package.json that can be read`];
  }
  if (pkg.kuraa === undefined) return ['its package.json has no "kuraa" manifest'];
  const problem = manifestProblem(pkg.kuraa, typeof pkg.name === 'string' && pkg.name.startsWith('@kuraa-writer/'));
  if (problem) return [problem];
  const m = pkg.kuraa as { id: string; host?: string; page?: string; theme?: string; style?: string; runtimes?: string[]; brings?: { features?: string[] }; requires?: { [p: string]: string }; uses?: { [p: string]: string }; provides?: { [p: string]: string }; label?: string };
  if (m.label === undefined) problems.push('it has no "label": Settings shows its package\'s name instead');
  // Its own points against the version published (given; else, one of Kuraa's own, as pnpm compat knows it): none
  // taking a new major.
  const published = o.published !== undefined ? o.published : typeof pkg.name === 'string' ? publishedPoints(pkg.name) : null;
  if (published) problems.push(...pointMajorProblems(m.provides ?? {}, published));
  for (const part of ['host', 'page', 'theme', 'style'] as const) {
    const file = m[part];
    if (file && !existsSync(join(at, file))) problems.push(`its "${part}" (${file}) is not there: build it first`);
  }
  // The kits and contracts of the points it names, among the packages it depends on: what npm installs it against. Any
  // version from the major it was built with: the points its manifest names decide where it runs, which the host checks
  // (0434 §3), never the kit's number.
  const peers = (pkg.peerDependencies ?? {}) as { [name: string]: string };
  const named = new Set<string>();
  for (const [point, version] of Object.entries({ ...m.uses, ...m.requires })) {
    const names = declaredIn(point);
    if (!names || names.some((n) => peers[n])) continue;
    const name = names[0]!;
    if (!named.has(name)) problems.push(`it names ${point} ${version}, but no "${name}" in its peerDependencies (">=" the major it is built with)`);
    named.add(name);
  }
  for (const [name, range] of Object.entries(peers).sort(([a], [b]) => a.localeCompare(b))) {
    if (KITS.includes(name) && bounded(range)) {
      const least = semver.validRange(range) ? semver.minVersion(range) : null;
      problems.push(`its peerDependencies' "${name}": "${range}" has an upper bound, which would keep it off a later kit that still serves its points: say ">=${least ? `${least.major}.0.0` : '<the major it is built with>'}" (its manifest's points say where it runs)`);
    }
  }
  const built = !problems.some((p) => p.includes('is not there'));
  // What its built halves import, against what is shared (and what Bare gives, where it runs there).
  if (built) problems.push(...importProblems(at, m, pkg as Parameters<typeof importProblems>[2], named));
  // Its class names (0426 §3): what its page half draws, and its page part's styles, started with the fakes.
  if (built) problems.push(...(await classProblems(at, m)));
  // The versions its sources use, against those its manifest says.
  if (o.sources !== false) problems.push(...checkSources(at, m));
  // Loaded as a host loads it: what it gives, its ids, its versions. One of Kuraa's own as a host loads those, named on
  // its command line (`flag`): from the Components folder none may take an id of Kuraa's own (components-exec L-1).
  if (built) {
    const own = typeof pkg.name === 'string' && pkg.name.startsWith('@kuraa-writer/');
    const loaded = await loadComponents([at], { tolerant: true, from: own ? 'flag' : 'folder' });
    const why = loaded.components[0]?.problem;
    if (why) problems.push(why);
  }
  return problems;
}

/** A Kuraa host started for a test, with a component. */
export interface TestHost {
  /** Its address, and the access code its API takes. */
  url: string;
  token: string;
  /** Its workspace's folder. */
  dir: string;
  /** Ask its API, as the app does (`/api/features`, a feature's `/api/features/<id>/…`). */
  api(path: string, init?: RequestInit): Promise<Response>;
  /** Its API's answer as JSON, refused where it is not 2xx. */
  json<T = unknown>(path: string, init?: RequestInit): Promise<T>;
  /** Turn a feature on for its workspace, as a person does in Settings. */
  turnOn(featureId: string): Promise<void>;
  /** Write a file into its workspace (as another program would: the host is told). */
  write(path: string, text: string): void;
  close(): Promise<void>;
}

const PERSON = { name: 'Test', email: 'test@example.org', color: '#2f6f5e' };

/**
 * A real host on a workspace of its own (a git repository of the files given, committed), with the components
 * named (their folders) and nothing else of Kuraa's but its formats: no feature of Kuraa's, no code run.
 */
export async function startTestHost(o: { components: string[]; files?: { [path: string]: string } }): Promise<TestHost> {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-component-test-'));
  // Made by the host's own git (libgit2 where it loads, 0283): a component's tests need no git program (0285).
  const repo = repositoryAt(dir);
  await repo.init('main');
  await repo.setSetting('user.name', PERSON.name);
  await repo.setSetting('user.email', PERSON.email);
  const files = { 'README.md': '# A test workspace\n', ...o.files };
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  try {
    await repo.commitAll('A test workspace');
  } finally {
    repo.close();
  }
  let running: RunningHost;
  try {
    running = await startHost({ dir, types: standardTypes, formatServices: standardFormatServices, manifests: standardFormatManifests, features: [], run: { engines: [], components: o.components.map((c) => resolve(c)) } });
  } catch (e) {
    rmSync(dir, { recursive: true, force: true });
    throw e;
  }
  const api = (path: string, init: RequestInit = {}) =>
    fetch(running.url + path, { ...init, headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json', ...(init.headers ?? {}) } });
  const json = async <T>(path: string, init: RequestInit = {}): Promise<T> => {
    const r = await api(path, init);
    const body = (await r.json().catch(() => null)) as T & { error?: string };
    if (!r.ok) throw new Error(`${init.method ?? 'GET'} ${path}: ${r.status} ${body?.error ?? ''}`.trim());
    return body;
  };
  return {
    url: running.url,
    token: running.token,
    dir,
    api,
    json,
    async turnOn(featureId) {
      await json(`/api/features/${encodeURIComponent(featureId)}`, { method: 'PATCH', body: JSON.stringify({ on: true, by: PERSON }) });
    },
    write(path, text) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), text);
    },
    async close() {
      await running.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
