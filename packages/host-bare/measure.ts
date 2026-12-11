// pnpm exec tsx packages/host-bare/measure.ts [--files 5000] [--rounds 3]: the host under Bare measured against the
// host under Node, as 0221's step 7 asks before the desktop app would move to Bare (0323). The same bundle of the host
// (build.mjs: dist/host.cjs, which dist/host.bundle packs for Bare), started under each in turn, a round at a time:
//
//   first start the first start after packing (once: the system looks at a new program and its addons first)
//   start       from its process starting to serving (KURAA_READY), a workspace made
//   open        a large workspace (--files files, committed) opened: to serving, then to its list of files answered
//   memory      the most it held (resident), opening the large workspace and listing it
//   writes      200 files written, ten requests at a time, then until each is committed
//   join        the large workspace joined from a host under Node over a DHT of its own, to serving
//
// and each runtime's size, as a download would carry it (gzip). Run on a computer with libgit2 built for it.
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import crypto from 'hypercore-crypto';
import createTestnet from 'hyperdht/testnet.js';
import { initWorkspace, personKeys, startHost } from '@kuraa-writer/host';
import { standardTypes } from '@kuraa-writer/formats';
import { standardFormatServices } from '@kuraa-writer/formats/host';

const HERE = dirname(fileURLToPath(import.meta.url));
const DIST = join(HERE, 'dist');
const BARE = (createRequire(import.meta.url)('bare-runtime') as () => string)();
const NATIVE = join(HERE, '..', 'git-native', 'native', `es-git.${process.platform}-${process.arch}.node`);
/** The Node the desktop app carries (apps/tauri/scripts/fetch-node.mjs), where it is fetched; else this one. */
const APP_NODE = join(HERE, '..', '..', 'apps', 'tauri', 'src-tauri', 'binaries', `node-${process.arch === 'arm64' ? 'aarch64' : 'x86_64'}-apple-darwin`);
const NODE = existsSync(APP_NODE) ? APP_NODE : process.execPath;
const FAST = { flushMs: 100, idleCommitMs: 300, maxCommitMs: 2000 };
const arg = (name: string, d: number) => Number(process.argv[process.argv.indexOf(`--${name}`) + 1] || d) || d;
const FILES = arg('files', 5000);
const ROUNDS = arg('rounds', 3);
const ROOT = mkdtempSync(join(tmpdir(), 'kuraa-measure-'));
const say = (m: string) => process.stdout.write(`${m}\n`);

type Runtime = 'node' | 'bare';
interface Running { url: string; token: string; child: ChildProcess; peak: () => number; startedMs: number }

/** The host bundle started under `runtime`, its settings as an app gives them; resolved once it serves. */
function start(runtime: Runtime, settings: Record<string, string>): Promise<Running> {
  const home = mkdtempSync(join(ROOT, `${runtime}-`));
  const all = { KURAA_PERSON: join(home, 'person.json'), KURAA_GIT: 'libgit2-alone', KURAA_HOST_TIMINGS: JSON.stringify(FAST), ...settings };
  const t0 = performance.now();
  const child = runtime === 'bare'
    ? spawn(BARE, [join(DIST, 'host.bundle'), ...Object.entries(all).map(([k, v]) => `${k}=${v}`)], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, HOME: home } })
    : spawn(NODE, [join(DIST, 'host.cjs')], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, HOME: home, ...all, KURAA_GIT_WORKER: join(DIST, 'git-worker.cjs'), KURAA_GIT_NATIVE: NATIVE } });
  let peak = 0;
  const sample = setInterval(() => {
    try {
      peak = Math.max(peak, Number(execFileSync('ps', ['-o', 'rss=', '-p', String(child.pid)], { encoding: 'utf8' }).trim()) * 1024);
    } catch {
      // ended
    }
  }, 50);
  child.on('exit', () => clearInterval(sample));
  let out = '';
  return new Promise((resolve, reject) => {
    const look = (b: Buffer) => {
      out += b.toString();
      const ready = /^KURAA_READY (\S+) (\S+)$/m.exec(out);
      if (ready) resolve({ url: ready[1]!, token: ready[2]!, child, peak: () => peak, startedMs: performance.now() - t0 });
      if (/KURAA_FAILED/.test(out)) reject(new Error(out));
    };
    child.stdout!.on('data', look);
    child.stderr!.on('data', look);
    child.on('exit', (code) => reject(new Error(`ended (${code}): ${out}`)));
  });
}

async function stop(r: Running): Promise<void> {
  if (r.child.exitCode !== null) return;
  r.child.kill('SIGTERM');
  await new Promise<void>((done) => {
    const t = setTimeout(() => {
      r.child.kill('SIGKILL');
      done();
    }, 5000);
    r.child.once('exit', () => {
      clearTimeout(t);
      done();
    });
  });
}

const api = (r: { url: string; token: string }, path: string, init: RequestInit = {}) =>
  fetch(r.url + path, { ...init, headers: { authorization: `Bearer ${r.token}`, 'content-type': 'application/json' } });
const git = (dir: string, ...args: string[]) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' }).trim();

/** Text that reads as prose, different in each file. */
function prose(i: number): string {
  const words = ['field', 'notes', 'river', 'measure', 'sample', 'morning', 'site', 'water', 'level', 'observed', 'again', 'later', 'the', 'and', 'of', 'a'];
  let s = `# Note ${i}\n\n`;
  let x = i * 2654435761;
  for (let p = 0; p < 6; p++) {
    for (let w = 0; w < 80; w++) {
      x = (x * 1103515245 + 12345) >>> 0;
      s += `${words[x % words.length]} `;
    }
    s += '\n\n';
  }
  return s;
}

/** A large workspace, committed: `FILES` notes in folders of 100, and a picture in every tenth folder. */
async function largeWorkspace(): Promise<string> {
  const dir = join(ROOT, 'large');
  mkdirSync(dir);
  await initWorkspace(dir, 'Large');
  for (let i = 0; i < FILES; i++) {
    const folder = join(dir, `folder-${String(Math.floor(i / 100)).padStart(3, '0')}`);
    if (i % 100 === 0) {
      mkdirSync(folder);
      if (i % 1000 === 0) writeFileSync(join(folder, 'picture.png'), crypto.randomBytes(300_000));
    }
    writeFileSync(join(folder, `note-${i}.md`), prose(i));
  }
  git(dir, 'add', '-A');
  git(dir, '-c', 'gc.auto=0', '-c', 'user.name=Measure', '-c', 'user.email=measure@kuraa.invalid', 'commit', '-q', '-m', 'Many notes');
  // Packed, as a workspace in use for a while is (and not by a housekeeping of git's own in the background, which
  // would take loose objects away while the workspace is copied).
  git(dir, 'gc', '-q');
  return dir;
}

const results: Record<string, Record<Runtime, number[]>> = {};
const note = (what: string, runtime: Runtime, v: number) => (((results[what] ??= { node: [], bare: [] })[runtime]).push(v));
const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]!;

async function until(ok: () => Promise<boolean> | boolean, ms = 120_000): Promise<void> {
  const end = Date.now() + ms;
  while (!(await ok())) {
    if (Date.now() > end) throw new Error('timed out');
    await new Promise((r) => setTimeout(r, 25));
  }
}

async function round(runtime: Runtime, large: string, testnet: { bootstrap: { host: string; port: number }[] }, source: Awaited<ReturnType<typeof startHost>>): Promise<void> {
  // Start: a workspace made.
  const fresh = await start(runtime, { KURAA_HOST_DIR: join(mkdtempSync(join(ROOT, 'fresh-')), 'w') });
  note('start (ms)', runtime, fresh.startedMs);
  await stop(fresh);

  // Open: a copy of the large workspace (a clone of its files, where the disk can), to serving and then listed.
  const copy = join(mkdtempSync(join(ROOT, 'open-')), 'w');
  cpSync(large, copy, { recursive: true });
  const t0 = performance.now();
  const opened = await start(runtime, { KURAA_HOST_DIR: copy });
  note('open: serving (ms)', runtime, opened.startedMs);
  const tree = (await (await api(opened, '/api/tree')).json()) as { files: unknown[] };
  if (tree.files.length < FILES) throw new Error(`listed ${tree.files.length} files`);
  note('open: listed (ms)', runtime, performance.now() - t0);
  note('memory, opened and listed (MB)', runtime, opened.peak() / 2 ** 20);

  // Writes: 200 files, then each committed.
  const before = Number(git(copy, 'rev-list', '--count', 'HEAD'));
  const w0 = performance.now();
  // Ten at a time, as a page busy with several documents and a sync might ask.
  for (let i = 0; i < 200; i += 10) {
    await Promise.all(Array.from({ length: 10 }, async (_, j) => {
      const r = await api(opened, '/api/files', { method: 'POST', body: JSON.stringify({ path: `written/w-${i + j}.md`, content: prose(FILES + i + j) }) });
      if (r.status !== 201) throw new Error(`write ${i + j}: ${r.status}`);
    }));
  }
  note('writes: 200 taken (ms)', runtime, performance.now() - w0);
  await until(() => Number(git(copy, 'rev-list', '--count', 'HEAD')) > before && git(copy, 'status', '--porcelain') === '' && git(copy, 'ls-files', 'written').split('\n').length === 200);
  note('writes: 200 committed (ms)', runtime, performance.now() - w0);
  note('memory, after writes (MB)', runtime, opened.peak() / 2 ** 20);
  await stop(opened);

  // Join: the large workspace copied from a host under Node, to serving.
  const invitation = await source.host.peers!.inviteLink({ hours: 1, once: true });
  const joined = await start(runtime, { KURAA_HOST_DIR: join(mkdtempSync(join(ROOT, 'join-')), 'w'), KURAA_INVITE: invitation, KURAA_BOOTSTRAP: testnet.bootstrap.map((b) => `${b.host}:${b.port}`).join(',') });
  note('join: copied and serving (ms)', runtime, joined.startedMs);
  note('memory, joined (MB)', runtime, joined.peak() / 2 ** 20);
  await stop(joined);
}

async function main(): Promise<void> {
  if (!existsSync(NATIVE)) throw new Error(`No libgit2 for this computer at ${NATIVE}: build it (packages/git-native)`);
  say('Packing the host (build.mjs)…');
  execFileSync(process.execPath, [join(HERE, 'build.mjs')], { stdio: 'ignore' });
  say(`A workspace of ${FILES} notes…`);
  const large = await largeWorkspace();
  const size = Number(execFileSync('du', ['-sk', large], { encoding: 'utf8' }).split('\t')[0]) / 1024;
  say(`  ${size.toFixed(0)} MB on disk with its history`);
  const testnet = await createTestnet(3);
  const keys = await personKeys();
  const person = await keys.createPerson('Measure', join(ROOT, 'source-person.json'));
  const sourceDir = join(ROOT, 'source');
  cpSync(large, sourceDir, { recursive: true });
  const source = await startHost({ dir: sourceDir, types: standardTypes, formatServices: standardFormatServices, timings: FAST, peers: { bootstrap: testnet.bootstrap as never, person, signing: crypto.keyPair() } });
  try {
    for (const runtime of ['node', 'bare'] as Runtime[]) {
      const first = await start(runtime, { KURAA_HOST_DIR: join(mkdtempSync(join(ROOT, 'first-')), 'w') });
      note('first start, once packed (ms)', runtime, first.startedMs);
      await stop(first);
    }
    for (let i = 0; i < ROUNDS; i++) {
      for (const runtime of (i % 2 ? ['bare', 'node'] : ['node', 'bare']) as Runtime[]) {
        say(`Round ${i + 1}, ${runtime}…`);
        await round(runtime, large, testnet as never, source);
      }
    }
  } finally {
    await source.close();
    await testnet.destroy();
  }

  const gz = (f: string) => gzipSync(readFileSync(f), { level: 9 }).length / 2 ** 20;
  say(`\nMedians of ${ROUNDS} rounds, ${FILES} notes (${size.toFixed(0)} MB), on ${process.platform}-${process.arch}:\n`);
  const node = execFileSync(NODE, ['--version'], { encoding: 'utf8' }).trim();
  say(`| | Node ${node} | Bare ${execFileSync(BARE, ['--version'], { encoding: 'utf8' }).trim()} |`);
  say('|---|---:|---:|');
  for (const [what, by] of Object.entries(results)) say(`| ${what} | ${median(by.node).toFixed(0)} | ${median(by.bare).toFixed(0)} |`);
  const mb = (f: string) => statSync(f).size / 2 ** 20;
  say(`| runtime (MB) | ${mb(NODE).toFixed(1)} | ${mb(BARE).toFixed(1)} |`);
  say(`| runtime, gzipped (MB) | ${gz(NODE).toFixed(1)} | ${gz(BARE).toFixed(1)} |`);
  say(`| the host's code, gzipped (MB) | ${(gz(join(DIST, 'host.cjs')) + gz(join(DIST, 'git-worker.cjs'))).toFixed(1)} | ${(gz(join(DIST, 'host.bundle')) + gz(join(DIST, 'git-worker.bundle'))).toFixed(1)} |`);
  say(`\nEvery round: ${JSON.stringify(results)}`);
}

main()
  .catch((e: Error) => {
    process.stderr.write(`${e.stack ?? e.message}\n`);
    process.exitCode = 1;
  })
  .finally(() => rmSync(ROOT, { recursive: true, force: true }));
