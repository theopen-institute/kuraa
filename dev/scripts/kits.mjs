// The kits as they would be published (0926): every package a component's author installs (the contracts: the kits,
// the editor's, Kuraa's components' own, the look's feature-ui, as build:contracts builds them; and component-test, to
// build and test with) built and packed by `pnpm pack`, which writes each package as npm would serve it (its
// publishConfig's exports, its workspace ranges made versions), into one folder an author installs from until they are
// on npm. The tests that build a component outside the repository (component-test's outside.test.ts, the host's
// outside-component.test.ts) pack theirs by this same function, so what they prove is what an author gets.
//
//   pnpm kits                    into dist/kits/
//   pnpm kits --out <folder>     into that folder (an author's, beside their component)
//   pnpm kits --release <tag>    as a release carries them (0928): the checkout must be that tag, with nothing changed;
//                                component-test with every platform's libgit2, pinned; and kits.txt beside them, each
//                                file's address in that release, a line each, for `npm install $(curl … kits.txt)`
//   pnpm kits --check            that they can be built, no more: none depends on itself by way of others, which pnpm refuses
//                                (0.36.1 and 0.39.6 were tagged so, and their kits not made); `pnpm lint` runs it
import { execFileSync } from 'node:child_process';
import console from 'node:console';
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { ROOT, kits, packageDir } from './shared-table.mjs';

/** The kit to build and test a component with, published with the contracts (0196, step 11). */
export const COMPONENT_TEST = '@kuraa-writer/component-test';

/** Every package an author installs, by name: the contracts, then component-test. */
export const kitPackages = () => [...kits().keys(), COMPONENT_TEST];

/**
 * Held while kits are built and packed, so that two at once (two test files, or one and `pnpm kits`) do not: a build
 * empties a kit's dist first, so one packing while another builds packed kits with no declarations (0.28.1's candidate).
 */
const LOCK = join(ROOT, 'node_modules', '.kuraa-kits-build.lock');
/** A lock older than this was left by a run that died holding it. */
const STALE_MS = 15 * 60_000;
const nap = new Int32Array(new SharedArrayBuffer(4));

/** Runs `work` while nothing else builds or packs the kits. */
export function withKitsBuilt(work) {
  for (;;) {
    try {
      mkdirSync(LOCK);
      break;
    } catch (e) {
      if (e?.code !== 'EEXIST') throw e;
      try {
        if (Date.now() - statSync(LOCK).mtimeMs > STALE_MS) rmSync(LOCK, { recursive: true, force: true });
      } catch {
        // Let go of between the two: tried again.
      }
      Atomics.wait(nap, 0, 0, 250);
    }
  }
  try {
    return work();
  } finally {
    rmSync(LOCK, { recursive: true, force: true });
  }
}

const short = (name) => name.replace(/^@kuraa-writer\//, '');

/**
 * The packages built and packed into `into` (made where it is not there): every one an author installs, or those
 * `only` names (`host-kit`, or `@kuraa-writer/host-kit`). Each one's file and version, by name.
 */
export function packKits(into, { only, release = false } = {}) {
  const all = kitPackages();
  const names = only ? only.map((n) => (n.startsWith('@') ? n : `@kuraa-writer/${n}`)) : all;
  for (const n of names) if (!all.includes(n)) throw new Error(`${n} is not among the kits (${all.map(short).join(', ')})`);
  mkdirSync(into, { recursive: true });
  return withKitsBuilt(() => {
    const contracts = names.filter((n) => n !== COMPONENT_TEST);
    if (contracts.length) execFileSync('pnpm', [...contracts.flatMap((n) => ['--filter', n]), 'build'], { cwd: ROOT, stdio: 'pipe' });
    if (names.includes(COMPONENT_TEST)) execFileSync('pnpm', ['build'], { cwd: packageDir(COMPONENT_TEST), stdio: 'pipe', env: { ...process.env, ...(release ? { KURAA_KIT_RELEASE: '1' } : {}) } });
    const out = {};
    for (const n of names) {
      const dir = packageDir(n);
      const { version } = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
      const file = `${short(n).replace(/\//g, '-')}`;
      execFileSync('pnpm', ['pack', '--pack-destination', into], { cwd: dir, stdio: 'pipe' });
      const tgz = readdirSync(into).find((f) => f === `kuraa-writer-${file}-${version}.tgz`);
      if (!tgz) throw new Error(`pnpm pack made no kuraa-writer-${file}-${version}.tgz for ${n}`);
      out[n] = { file: tgz, version };
    }
    return out;
  });
}

/** Packages that depend on each other in a ring, by whatever kind of dependency pnpm orders a build by: the first found, else null. */
function cycleAmong(names, needs) {
  const done = new Set();
  const visit = (name, path) => {
    if (path.includes(name)) return [...path.slice(path.indexOf(name)), name];
    if (done.has(name)) return null;
    for (const next of needs(name)) {
      const found = visit(next, [...path, name]);
      if (found) return found;
    }
    done.add(name);
    return null;
  };
  for (const name of names) {
    const found = visit(name, []);
    if (found) return found;
  }
  return null;
}

/** The kits another of them needs built first, as its package.json says. */
function kitsNeeded(name) {
  const p = JSON.parse(readFileSync(join(packageDir(name), 'package.json'), 'utf8'));
  return Object.keys({ ...p.dependencies, ...p.devDependencies, ...p.optionalDependencies }).filter((n) => kits().has(n));
}

/** The commit the kits were packed from, and whether it had changes not committed: said in kits.json. */
function commitOf() {
  try {
    const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
    const changed = execFileSync('git', ['status', '--porcelain', '--', 'contracts', 'components', 'core', 'dev/tools'], { cwd: ROOT, encoding: 'utf8' }).trim() !== '';
    const tag = execFileSync('git', ['tag', '--points-at', 'HEAD', '--list', 'v*'], { cwd: ROOT, encoding: 'utf8' }).trim().split('\n').filter(Boolean)[0] ?? null;
    return { commit, tag, changed };
  } catch {
    return { commit: null, tag: null, changed: null };
  }
}

/** Where a release's files are downloaded from: this repository's, or the one GitHub's runner names. */
export const releaseDownloads = (tag, repository = process.env.GITHUB_REPOSITORY || 'theopen-institute/kuraa') => `https://github.com/${repository}/releases/download/${tag}`;

const option = (name) => {
  const at = process.argv.indexOf(name);
  return at >= 0 ? process.argv[at + 1] ?? null : null;
};

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv.includes('--check')) {
    const ring = cycleAmong([...kits().keys()], kitsNeeded);
    if (ring) console.error(`the kits cannot be built, as these depend on each other: ${ring.map(short).join(' → ')}`);
    process.exit(ring ? 1 : 0);
  }
  const into = resolve(option('--out') ?? join(ROOT, 'dist/kits'));
  const release = option('--release');
  if (release) {
    const from = commitOf();
    if (from.tag !== release || from.changed !== false) {
      console.error(`pnpm kits --release ${release}: the checkout is ${from.tag ?? from.commit ?? 'not a git checkout'}${from.changed ? ', with changes not committed' : ''}, not the tag ${release} as it is`);
      process.exit(1);
    }
  }
  // A folder of these alone: what an earlier packing left is taken away, so that `npm install <folder>/*.tgz` takes
  // only this commit's.
  mkdirSync(into, { recursive: true });
  for (const f of readdirSync(into)) if (/^kuraa-writer-.+\.tgz$/.test(f) || f === 'kits.json' || f === 'kits.txt') rmSync(join(into, f));
  console.log(`Building and packing ${kitPackages().length} packages…`);
  const packed = packKits(into, { release: !!release });
  const from = commitOf();
  writeFileSync(join(into, 'kits.json'), `${JSON.stringify({ ...from, packages: packed }, null, 2)}\n`);
  if (release) writeFileSync(join(into, 'kits.txt'), Object.values(packed).map((p) => `${releaseDownloads(release)}/${p.file}\n`).join(''));
  console.log(`\nInto ${into}${from.tag ? `, from ${from.tag}` : from.commit ? `, from ${from.commit.slice(0, 9)}` : ''}${from.changed ? ' (with changes not committed)' : ''}:`);
  for (const [n, p] of Object.entries(packed)) console.log(`  ${n} ${p.version}`);
  console.log(release ? `\nkits.txt: each file's address in ${release}` : `\nIn your component: npm install --save-dev ${join(into, '*.tgz')}`);
}
