// What a release of one of Kuraa's components on its own is tested by (1034), in place of the whole suite (0944 §3):
//
//   pnpm component-tests <id>                 what tests it, as JSON: `unit` (vitest's files) and `specs` (the browser's)
//                                             here, and `releases`, the released Kuraas to try it in
//   pnpm component-tests --of <tag>           the same, as the workflow Component takes it: a line for each of the job's outputs
//   pnpm component-tests <id> --in <version>  it, built and zipped as its release would be, inside that release of
//     [Playwright's options]                  the app, as people have it: any component's test (released.spec.ts), and its own
//                                             spec (<id>.spec.ts). One too old to take it (its points not served there)
//                                             refuses it, as it would for anyone, and is passed over; the newest may not.
//
// The workflow Component runs these on a component's tag before it is published; the whole suite is main's and the
// app's release's.
import { spawnSync, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { fromTag, ownComponents } from './component-release.js';

const ROOT = join(import.meta.dirname, '../..');
const E2E = 'dev/tests/e2e';
/** Where the specs for a released app are gathered: beside e2e, so that what they import is found as from there; each release's its own, so that two may run at once. */
const gathered = (version: string) => `dev/tests/e2e-released-${version}`;
const git = (...args: string[]) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

/** The tests every component goes through with the others: the check an outside one gets, their manifests, each built alone, and the app with all of them on. */
const TOGETHER = {
  unit: ['core/host/test/own-components.test.ts', 'core/host/test/kuraa-manifests.test.ts', 'dev/tools/component-test/test/sealed.test.ts', 'dev/tools/component-test/test/component-release.test.ts'],
  specs: [`${E2E}/app.spec.ts`, `${E2E}/components.spec.ts`],
};

/** The first release whose app takes a component from the catalogue (0944, step 4). */
const FIRST = '0.35.0';
/** How many of the app's minor versions a component is tried in, the newest patch of each: the app updates itself, and devices more apart than this do not work together. */
const MINORS = 3;

/** Two of the app's versions (x.y.z), the older first. */
const compare = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true });

/** Of the app's published versions, those to try a component in: the newest patch of each of the last minors, newest first. */
export function releasesToTry(published: readonly string[]): string[] {
  const newest = new Map<string, string>();
  for (const v of published.filter((x) => /^\d+\.\d+\.\d+$/.test(x) && compare(x, FIRST) >= 0).sort(compare)) newest.set(v.split('.').slice(0, 2).join('.'), v);
  return [...newest.values()].sort(compare).reverse().slice(0, MINORS);
}

/** Whether a test outside a component's folder is about it: named after it, or importing its package or its files. */
export function isAbout(path: string, text: string, own: { id: string; dir: string; package: string }): boolean {
  const name = path.split('/').at(-1)!;
  return name === `${own.id}.test.ts` || new RegExp(`['"\`]${own.package}(?:/[^'"\`]*)?['"\`]`).test(text) || text.includes(`components/${own.dir}/`);
}

const ownOf = (id: string) => {
  const own = ownComponents().find((c) => c.m.id === id);
  if (!own) throw new Error(`${id} is none of Kuraa's components with code`);
  return { id, dir: own.dir, package: own.pkg.name, at: relative(ROOT, own.at).split(sep).join('/') };
};

function publishedVersions(): string[] {
  return execFileSync('gh', ['api', 'repos/theopen-institute/kuraa/releases?per_page=100', '--jq', '.[] | select((.draft or .prerelease) | not) | .tag_name'], { encoding: 'utf8' })
    .split('\n').filter((t) => /^v\d/.test(t)).map((t) => t.slice(1));
}

export function testsOf(id: string): { unit: string[]; specs: string[] } {
  const own = ownOf(id);
  const tests = git('ls-files', '*.test.ts').split('\n').filter(Boolean);
  const unit = tests.filter((p) => p.startsWith(`${own.at}/`) || isAbout(p, readFileSync(join(ROOT, p), 'utf8'), own));
  const sources = git('ls-files', `${own.at}/src`).split('\n').filter(Boolean);
  // e2e-for says why on stderr: for a person asking about a change, not here.
  const specs = execFileSync(process.execPath, [join(ROOT, 'dev/scripts/e2e-for.mjs'), ...sources], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split(/\s+/).filter(Boolean);
  const once = (l: string[]) => [...new Set(l)].filter((p) => existsSync(join(ROOT, p))).sort();
  return { unit: once([...unit, ...TOGETHER.unit]), specs: once([...specs, ...TOGETHER.specs]) };
}

/**
 * The specs for a released app, gathered: any component's and its own, as they are here, with what they share (how
 * Settings is opened, …) as that release had it, whose app they are to find their way in; what it had not, and env.ts,
 * from here.
 */
function gather(id: string, version: string): void {
  const to = join(ROOT, gathered(version));
  rmSync(to, { recursive: true, force: true });
  mkdirSync(to, { recursive: true });
  const tag = `v${version}`;
  if (spawnSync('git', ['cat-file', '-e', `${tag}^{commit}`], { cwd: ROOT, stdio: 'ignore' }).status) git('fetch', '--quiet', '--depth', '1', 'origin', 'tag', tag);
  const then = new Set(git('ls-tree', '--name-only', tag, `${E2E}/`).split('\n').map((p) => p.slice(E2E.length + 1)));
  for (const f of readdirSync(join(ROOT, E2E)).filter((n) => n.endsWith('.ts') && !n.includes('.spec.') && !/^(serve|released|tauri-app)/.test(n))) {
    writeFileSync(join(to, f), f !== 'env.ts' && then.has(f) ? git('show', `${tag}:${E2E}/${f}`) : readFileSync(join(ROOT, E2E, f)));
  }
  const own = join(ROOT, E2E, `${id}.spec.ts`);
  // One that starts a host of its own does it from the sources here: nothing of a release in it.
  const spec = existsSync(own) ? readFileSync(own, 'utf8') : null;
  if (spec && !/from '\.\.\/\.\.\/\.\.\/(core|components|apps)\//.test(spec)) writeFileSync(join(to, `${id}.spec.ts`), spec);
  writeFileSync(join(to, 'released.spec.ts'), readFileSync(join(ROOT, E2E, 'released.spec.ts')));
}

/** A component tried in a release of the app; the exit code. */
function tryIn(id: string, version: string, rest: string[]): number {
  ownOf(id);
  const env = { ...process.env, KURAA_E2E_RELEASED: version, KURAA_E2E_COMPONENT: id };
  // Whether that app takes it at all, asked of the app itself. With keys of its own, never those of whoever runs this.
  const keys = mkdtempSync(join(tmpdir(), 'kuraa-released-keys-'));
  const asked = spawnSync('pnpm', ['exec', 'tsx', `${E2E}/serve-released.ts`, '--ask'], { cwd: ROOT, stdio: 'inherit', env: { ...env, KURAA_PERSON: join(keys, 'person.json') } }).status;
  rmSync(keys, { recursive: true, force: true });
  if (asked === 3) {
    if (releasesToTry(publishedVersions())[0] !== version) return 0;
    console.error(`The newest Kuraa released does not take it, so nobody's would: ${id} goes out with the app's next release instead.`);
    return 1;
  }
  if (asked) return asked;
  try {
    gather(id, version);
    return spawnSync('pnpm', ['exec', 'playwright', 'test', '--config', `${E2E}/released.config.ts`, ...rest], { cwd: ROOT, stdio: 'inherit', env }).status ?? 1;
  } finally {
    rmSync(join(ROOT, gathered(version)), { recursive: true, force: true });
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [id, flag, version, ...rest] = process.argv.slice(2);
  try {
    if (id === '--of') {
      const tagged = fromTag(flag ?? '');
      const own = ownComponents().find((c) => c.m.id === tagged.id);
      if (own?.pkg.version !== tagged.version) throw new Error(`${flag} says ${tagged.version}, and ${tagged.id}'s package.json ${own?.pkg.version} at that commit`);
      const { unit, specs } = testsOf(tagged.id);
      console.log([`id=${tagged.id}`, `unit=${unit.join(' ')}`, `specs=${specs.join(' ')}`, `releases=${JSON.stringify(releasesToTry(publishedVersions()))}`].join('\n'));
      process.exit(0);
    }
    if (!id || (flag && (flag !== '--in' || !/^\d+\.\d+\.\d+$/.test(version ?? '')))) throw new Error('pnpm component-tests <id> [--in <version> [Playwright’s options]]');
    if (flag) process.exitCode = tryIn(id, version!, rest);
    else console.log(JSON.stringify({ ...testsOf(id), releases: releasesToTry(publishedVersions()) }));
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  }
}
