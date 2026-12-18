// node scripts/e2e-for.mjs [files…]: the browser specs worth running for a change (decision 0193).
//
// Without files, the change is this branch's: what differs from where it left main, committed or
// not, and new files. Prints the specs on stdout, one line (for `pnpm test:e2e <specs> --project web`),
// and on stderr why each was chosen. Prints nothing on stdout when no spec covers the change.
//
// Specs find the app's parts by data-testid, so a source file leads to the specs that use the test
// ids it defines (by their stem: `file:notes.md` is `file`). Ids nearly every spec waits on (the
// file list, the editor: in more than COMMON specs) say nothing about a change, so they don't count.
// A file defining no other id leads to the specs AREAS names for its package (the host, the formats:
// packages without ids of their own), else to what its package's other files lead to, unless that
// is more than COMMON specs; a change that touches everything that way (a stylesheet, the shell)
// leads to SMOKE. A source file may name its specs itself, where its ids do not lead to them (it
// defines none: the page alone), in a comment line `// Browser specs: composition.spec.ts, …`.
// A spec leads to itself; the specs' shared setup (tests/e2e's other files,
// playwright.config.ts) to every spec. It is a choice for working, not a proof: CI runs them all.
import { execFileSync } from 'node:child_process';
import console from 'node:console';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { PACKAGE_FOLDERS } from './package-folders.mjs';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const E2E = 'tests/e2e';

// Packages with no test ids of their own, and the specs that go through them.
const AREAS = {
  host: ['app', 'collab', 'devices', 'conflicts', 'versions', 'rules', 'only-read', 'spaces'],
  server: ['hub', 'signin', 'preferences'],
  kernel: ['app', 'collab'],
  session: ['collab', 'run', 'render'],
  'session-prosemirror': ['collab', 'app'],
  'sync-git': ['backup', 'collab', 'devices', 'conflicts', 'versions'],
  files: ['newfile', 'navigation'],
  'format-pandoc': ['cues', 'notes', 'tables', 'source', 'click', 'find'],
  'format-text': ['text', 'source'],
  'format-rmarkdown': ['run', 'source'],
  'format-kit': ['cues', 'click', 'find', 'notes', 'tables'],
  'render-pandoc': ['render-builtin', 'export'],
  'run-kit': ['run', 'render', 'tools', 'components'],
  'engine-r': ['run', 'render'],
  'env-podman': ['run', 'render', 'components'],
  'tool-tinytex': ['tools', 'export'],
  'feature-kit': ['features', 'feature-hooks', 'feature-contexts'],
  'host-kit': ['features', 'feature-hooks', 'feature-contexts'],
  'page-kit': ['features', 'feature-hooks', 'feature-contexts'],
  'theme-kit': ['themes', 'features'],
  'language-kit': ['languages', 'features'],
  'platform-kit': ['features', 'touch'],
  'prosemirror-kit': ['cues', 'click', 'find', 'notes', 'tables'],
  'feature-example': ['features', 'feature-hooks', 'feature-contexts'],
  // Kuraa's own components as the programs pass them (0841).
  'own-components': ['features', 'feature-hooks', 'feature-contexts', 'run', 'render', 'tools', 'components'],
};

const read = (f) => readFileSync(join(ROOT, f), 'utf8');
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' });
const lines = (s) => s.split('\n').filter(Boolean);
const stem = (id) => id.split(/:|\$\{/)[0];

/** The test ids a source file defines, by stem. */
function defined(text) {
  const ids = new Set();
  for (const re of [
    /(?<![:\w])data-testid="([^"`{]+)"/g, // data-testid="files-list", "file:title"
    /:data-testid="`([^`$:]+)/g, // :data-testid="`set-column:${p.key}`"
    /testid['"]?\s*[:=]\s*['"`]([\w-]+)/gi, // { testid: 'auth-make-passkey' }, dataset.testid = 'x'
    /['"]data-testid['"],\s*['"`]([\w-]+)/g, // setAttribute('data-testid', 'x')
  ]) for (const m of text.matchAll(re)) if (stem(m[1])) ids.add(stem(m[1]));
  return ids;
}

/** The test ids a spec uses, by stem. */
function used(text) {
  const ids = new Set();
  for (const re of [/getByTestId\(\s*['"`]([^'"`]+)/g, /data-testid\^?=\\?["']([^"'\\]+)/g]) {
    for (const m of text.matchAll(re)) if (stem(m[1])) ids.add(stem(m[1]));
  }
  return ids;
}

function walk(dir, out = []) {
  for (const name of readdirSync(join(ROOT, dir))) {
    if (name === 'node_modules' || name === 'dist' || name.startsWith('.')) continue;
    const path = `${dir}/${name}`;
    if (statSync(join(ROOT, path)).isDirectory()) walk(path, out);
    else if (/\.(vue|ts|tsx|js|mjs)$/.test(name) && !name.endsWith('.d.ts')) out.push(path);
  }
  return out;
}

const specs = readdirSync(join(ROOT, E2E)).filter((f) => f.endsWith('.spec.ts')).map((f) => f.replace(/\.spec\.ts$/, ''));
const specIds = new Map(specs.map((s) => [s, used(read(`${E2E}/${s}.spec.ts`))]));
const COMMON = 12;
const SMOKE = ['app', 'navigation', 'panes'];
const uses = (id) => specs.filter((s) => specIds.get(s).has(id)).length;
/** Ids that pick specs out: used by some spec, but not by nearly all of them. */
const telling = (ids) => [...ids].filter((id) => { const n = uses(id); return n > 0 && n <= COMMON; });
const specsFor = (ids) => specs.filter((s) => telling(ids).some((id) => specIds.get(s).has(id)));

// Which package a path belongs to: <core, contracts, components or tools>/<name>/… (0844), tests/fixtures/<name>/… (0839, 0884),
// apps/<name>/…, or own-components/… (0841).
const pkgOf = (path) => (path.startsWith('own-components/') ? 'own-components' : path.match(/^(?:core|contracts|components|tools|tests\/fixtures|apps)\/([^/]+)\//)?.[1]);
const pkgIds = new Map();
function idsOfPackage(pkg) {
  if (!pkgIds.has(pkg)) {
    const dir = [...PACKAGE_FOLDERS, 'apps'].map((d) => `${d}/${pkg}/src`).find((d) => {
      try { return statSync(join(ROOT, d)).isDirectory(); } catch { return false; }
    });
    const ids = new Set();
    if (dir) for (const f of walk(dir)) for (const id of defined(read(f))) ids.add(id);
    pkgIds.set(pkg, ids);
  }
  return pkgIds.get(pkg);
}

function changedFiles() {
  const base = git('merge-base', 'main', 'HEAD').trim();
  return [...new Set([...lines(git('diff', '--name-only', base)), ...lines(git('ls-files', '--others', '--exclude-standard'))])];
}

/** The specs a source file names itself (`// Browser specs: a.spec.ts, b.spec.ts`). */
function named(text) {
  const m = /^\s*\/\/ Browser specs?: (.+)$/m.exec(text);
  return m ? [...m[1].matchAll(/([\w-]+)\.spec\.ts/g)].map((x) => x[1]).filter((s) => specs.includes(s)) : [];
}

/** The specs a changed file leads to, and why. */
function choose(path) {
  const spec = path.match(/^tests\/e2e\/([^/]+)\.spec\.ts$/)?.[1];
  if (spec) return { specs: specs.includes(spec) ? [spec] : [], why: 'the spec itself' };
  if (path.startsWith(`${E2E}/`) || path === 'playwright.config.ts') return { specs, why: "the specs' shared setup" };
  const pkg = pkgOf(path);
  if (!pkg || !path.includes('/src/')) return { specs: [], why: 'not app code' };
  let exists = true;
  try { statSync(join(ROOT, path)); } catch { exists = false; }
  const own = exists ? defined(read(path)) : new Set();
  const itself = exists ? named(read(path)) : [];
  if (itself.length) return { specs: [...new Set([...itself, ...specsFor(own)])], why: 'the specs it names' };
  const byOwn = specsFor(own);
  if (byOwn.length) {
    const ids = telling(own);
    return { specs: byOwn, why: `its test ids: ${ids.slice(0, 4).join(', ')}${ids.length > 4 ? ', …' : ''}` };
  }
  const area = [...new Set([...(AREAS[pkg] ?? []), ...specs.filter((s) => s === pkg)])].filter((s) => specs.includes(s));
  if (area.length) return { specs: area, why: `the specs going through ${pkg}` };
  const byPkg = specsFor(idsOfPackage(pkg));
  if (byPkg.length && byPkg.length <= COMMON) return { specs: byPkg, why: `its package's test ids (${pkg})` };
  if (byPkg.length || own.size) return { specs: SMOKE, why: `${pkg} reaches most of the app: the smoke specs` };
  return { specs: [], why: `no spec found for ${pkg}` };
}

const files = process.argv.length > 2 ? process.argv.slice(2) : changedFiles();
const chosen = new Set();
for (const f of files) {
  const { specs: s, why } = choose(f);
  s.forEach((x) => chosen.add(x));
  console.error(`${f}: ${s.length === specs.length ? 'every spec' : s.join(' ') || '–'}  (${why})`);
}
const list = specs.filter((s) => chosen.has(s));
console.error(list.length ? `${list.length} of ${specs.length} specs` : 'No browser spec covers this change.');
if (list.length) console.log(list.map((s) => `${E2E}/${s}.spec.ts`).join(' '));
