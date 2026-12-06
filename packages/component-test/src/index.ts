// Testing a Kuraa component (docs/decisions/0196-components-from-elsewhere.md, step 11), as its author would, outside
// Kuraa's repository:
//
//   checkComponent(dir)      what is wrong with a built component's package before anyone adds it: its manifest, the
//                            points it names against the kits and contracts its package depends on (a point's
//                            contract told by its id, 0426 H3: `inspector.sections`'s is @kuraa-writer/inspector's),
//                            its files, what its built halves import against what the host and the page share
//                            (0403, step 6), the versions
//                            its manifest says against the members its sources use (their `@since`, read with
//                            TypeScript's checker), its class names (0426 §3: each its own, by its id, and each
//                            selector of its styles under one of them), and whether the host can load it (ids its
//                            publisher's, versions served, what it gives a component)
//   startTestHost({ ... })   a real Kuraa host on a workspace of its own (the files given), with the component and
//                            nothing else of Kuraa's but its formats: its routes asked, its features turned on, its
//                            themes and client halves served, as in the app
//
// The host is Kuraa's own, the same as the desktop app's and a server's.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import semver from 'semver';
import { POINTS as FEATURE_POINTS } from '@kuraa-writer/feature-kit';
import { POINTS as EDITOR_POINTS } from '@kuraa-writer/format-kit';
import { POINTS as RUN_POINTS } from '@kuraa-writer/run-kit';
import table from '@kuraa-writer/feature-kit/shared-modules.json' with { type: 'json' };
import { loadComponents, manifestProblem, repositoryAt, startHost, type RunningHost } from '@kuraa-writer/host';
import { importProblems } from './built.js';
import { classProblems } from './classes.js';
import { checkSources } from './sources.js';

export { importProblems, type BuiltParts } from './built.js';
export { importsOf } from './imports.js';
export { classPrefixes, classProblems, drawnClasses, stylesProblems, type DrawnClass } from './classes.js';
export { checkSources, pointsUsed, sourceFiles, versionProblems, type NamedPoints, type PointsUsed } from './sources.js';

/**
 * The kit that describes each of Kuraa's points (its `POINTS`, 0403): what a component's `peerDependencies` should
 * name for a point it requires or uses. Not a theme's, a style's or a language pack's: data, depending on no package.
 * A point declared in a contract is found by its id instead (declaredIn).
 */
const KIT_OF: { [point: string]: string } = Object.fromEntries([
  // The views of shown files' points (0417 §1): their versions in feature-kit's table, their tokens and types in the
  // editor's contract, whose id they do not start with.
  ...Object.keys(FEATURE_POINTS).map((p) => [p, /^shown\./.test(p) ? '@kuraa-writer/editor' : '@kuraa-writer/feature-kit']),
  ...Object.keys(EDITOR_POINTS).map((p) => [p, '@kuraa-writer/format-kit']),
  ...Object.keys(RUN_POINTS).map((p) => [p, '@kuraa-writer/run-kit']),
].filter(([p]) => !['kuraa.theme', 'kuraa.style', 'kuraa.language'].includes(p!)));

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
 * its version is kept in; else in the kit whose `POINTS` describe it. Null for a point of a component from elsewhere,
 * whose package its id does not say.
 */
function declaredIn(point: string): string | null {
  const owner = `@kuraa-writer/${point.slice(0, point.indexOf('.'))}`;
  if (point.includes('.') && CONTRACTS.has(owner)) return owner;
  return KIT_OF[point] ?? null;
}

/**
 * The points whose major is their kit's package's, so a peer range of another major is not of the point. The others (a
 * point for running code's, the platform's services, the block renderer's) have majors of their own; their kit's major goes up with
 * any of theirs (scripts/kit-versions.mjs, 0403 step 7), so a peer range names a kit that has them, not their major.
 */
const KIT_MAJOR = new Set(['kuraa.host', 'kuraa.page', 'kuraa.format']);

/**
 * What is wrong with a built component (its folder), each in words; none where it is ready to add. Its host half is
 * loaded, as a host loads it. Its sources (`src`, .ts files) are read with TypeScript's checker for the versions they
 * use, unless `sources` is false: slower than the rest, as it reads the kits' types too.
 */
export async function checkComponent(dir: string, o: { sources?: boolean } = {}): Promise<string[]> {
  const at = resolve(dir);
  const problems: string[] = [];
  let pkg: Record<string, unknown>;
  try {
    pkg = JSON.parse(readFileSync(join(at, 'package.json'), 'utf8')) as Record<string, unknown>;
  } catch {
    return [`${at} has no package.json that can be read`];
  }
  if (pkg.kuraa === undefined) return ['its package.json has no "kuraa" manifest'];
  const problem = manifestProblem(pkg.kuraa, typeof pkg.name === 'string' ? pkg.name : null);
  if (problem) return [problem];
  const m = pkg.kuraa as { id: string; host?: string; page?: string; theme?: string; style?: string; runtimes?: string[]; brings?: { features?: string[] }; requires?: { [p: string]: string }; uses?: { [p: string]: string }; provides?: { [p: string]: string }; label?: string };
  if (m.label === undefined) problems.push('it has no "label": Settings shows its package\'s name instead');
  for (const part of ['host', 'page', 'theme', 'style'] as const) {
    const file = m[part];
    if (file && !existsSync(join(at, file))) problems.push(`its "${part}" (${file}) is not there: build it first`);
  }
  // The kits and contracts of the points it names, among the packages it depends on: what npm installs it against. Of the same major
  // where the point's is its kit's; the minor a component needs is the manifest's to say, and the host's to check.
  const peers = (pkg.peerDependencies ?? {}) as { [name: string]: string };
  const named = new Set<string>();
  for (const [point, version] of Object.entries({ ...m.uses, ...m.requires })) {
    const name = declaredIn(point);
    if (!name) continue;
    const major = Number(version.split('.')[0]);
    const range = peers[name];
    if (!range) {
      if (!named.has(name)) problems.push(`it names ${point} ${version}, but no "${name}" in its peerDependencies${KIT_MAJOR.has(point) ? ` ("^${major}.0.0")` : ''}`);
      named.add(name);
      continue;
    }
    const least = semver.minVersion(range);
    if (KIT_MAJOR.has(point) && (!least || least.major !== major)) {
      problems.push(`its peerDependencies' "${name}": "${range}" is not of the ${point} it requires, ${version} ("^${major}.0.0")`);
    }
  }
  const built = !problems.some((p) => p.includes('is not there'));
  // What its built halves import, against what is shared (and what Bare gives, where it runs there).
  if (built) problems.push(...importProblems(at, m, pkg as Parameters<typeof importProblems>[2], named));
  // Its class names (0426 §3): what its page half draws, and its page part's styles, started with the fakes.
  if (built) problems.push(...(await classProblems(at, m)));
  // The versions its sources use, against those its manifest says.
  if (o.sources !== false) problems.push(...checkSources(at, m));
  // Loaded as a host loads it: what it gives, its ids, its versions.
  if (built) {
    const loaded = await loadComponents([at], { tolerant: true, from: 'folder' });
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
    running = await startHost({ dir, features: [], run: { engines: [], components: o.components.map((c) => resolve(c)) } });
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
