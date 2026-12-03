// Testing a Kuraa component (docs/decisions/0196-components-from-elsewhere.md, step 11), as its author would, outside
// Kuraa's repository:
//
//   checkComponent(dir)      what is wrong with a built component's package before anyone adds it: its manifest, the
//                            contracts it names against those its package depends on, its files, and whether the
//                            host can load it (ids its publisher's, versions served, what it gives a component)
//   startTestHost({ ... })   a real Kuraa host on a workspace of its own (the files given), with the component and
//                            nothing else of Kuraa's but its formats: its routes asked, its features turned on, its
//                            themes and client halves served, as in the app
//
// The host is Kuraa's own, the same as the desktop app's and a server's.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import semver from 'semver';
import { loadComponents, manifestProblem, repositoryAt, startHost, type RunningHost } from '@kuraa/host';

/** Each contract a manifest names, and the package that is it: what a component's `peerDependencies` should name. */
const CONTRACT_PACKAGES: { [contract: string]: string } = {
  feature: '@kuraa/feature-kit',
  run: '@kuraa/run-kit',
  format: '@kuraa/editor-kit',
  block: '@kuraa/editor-kit',
  theme: '@kuraa/feature-kit',
};

/**
 * What is wrong with a built component (its folder), each in words; none where it is ready to add. Its host half is
 * loaded, as a host loads it.
 */
export async function checkComponent(dir: string): Promise<string[]> {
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
  const m = pkg.kuraa as { id: string; host?: string; client?: string; theme?: string; contracts?: { [c: string]: string }; label?: string };
  if (m.label === undefined) problems.push('it has no "label": Settings shows its package\'s name instead');
  for (const part of ['host', 'client', 'theme'] as const) {
    const file = m[part];
    if (file && !existsSync(join(at, file))) problems.push(`its "${part}" (${file}) is not there: build it first`);
  }
  // The contracts it names, and the packages of them it depends on, the same versions: what npm installs it against.
  const peers = (pkg.peerDependencies ?? {}) as { [name: string]: string };
  for (const [contract, version] of Object.entries(m.contracts ?? {})) {
    const name = CONTRACT_PACKAGES[contract];
    if (!name) continue;
    const range = peers[name];
    if (!range) {
      problems.push(`it is written for the ${contract} contract ${version}, but names no "${name}" in its peerDependencies ("^${version}.0")`);
      continue;
    }
    const least = semver.minVersion(range);
    const [major, minor] = version.split('.').map(Number);
    if (!least || least.major !== major || least.minor !== minor) {
      problems.push(`its peerDependencies' "${name}": "${range}" is not the ${contract} contract it names, ${version} ("^${version}.0")`);
    }
  }
  if (!m.contracts || !Object.keys(m.contracts).length) problems.push('it names no "contracts": a host cannot tell whether it can serve it');
  // Loaded as a host loads it: what it gives, its ids, its versions.
  if (!problems.some((p) => p.includes('is not there'))) {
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
