// pnpm exec tsx packages/host-bare/profile.ts <what> [options]: where the host's time goes under Node and under Bare
// (the investigation after 0323, which measured the difference but not its causes). Builds the bundles first
// (build.mjs --measure) unless --no-build. Each run says the machine's load as it began and ended: other work on the
// computer moves these numbers, so compare runs taken under like loads.
//
//   micro [--runs 3]           the parts a runtime gives the host, each timed alone (src/micro.ts), under each runtime
//                              in turn --runs times (alternating which goes first); plus HTTP: 2000 POSTs of 3 kB, ten
//                              at a time, from this process (Node's fetch, as measure.ts's) to a server under each
//   start [--runs 5] [--existing]  a process started to serving a new workspace (with --existing, one it made before, as
//                              an app opens one) (src/start-main.ts), with its marks: the
//                              runtime up, the host's code evaluated, serving; and the runtime alone (`-e 0`)
//   bench [--files N] [--rounds N] [--profile]
//                              src/bench.ts in one process under each runtime (as 0327 ran it on a phone); with
//                              --profile, a CPU profile of each (profiles/bench-<runtime>.cpuprofile), summarized
//   startprofile               a CPU profile of a start under each (profiles/start-<runtime>.cpuprofile), summarized
//   measureprofile [--files 5000]
//                              measure.ts's open and writes (a host in a process of its own on a copy of a workspace of
//                              --files notes, its files listed, 200 written ten at a time and committed), its main
//                              thread profiled throughout (profiles/measure-<runtime>.cpuprofile), summarized
//   (--only node|bare: bench and measureprofile under one runtime alone)
//   typing [--chars 400] [--rate 20]
//                              live editing: a host (dist/host, a workspace of --files notes, 2000) under each runtime;
//                              two clients in one document's room, from this process, as two pages; one types
//                              --chars characters, --rate a second, each its own change, as an editor sends them; the
//                              time until the other has each (the host's relay: received, applied, sent on). Idle,
//                              then busy: files written meanwhile, five requests at a time, each committed
//   soak [--minutes 20]        memory over a long session: a host under each runtime, side by side, each on its own copy
//                              of a workspace of --files notes (2000), each given the same work: typing at 10 characters
//                              a second, a file written every 2 s, the files listed every 10 s; memory (a Mac's footprint, else resident) every
//                              15 s, said as it goes and summed up at the end
//   summary <a.cpuprofile> [<b.cpuprofile>]
//                              a profile's self time by where its code is from (a Bare module, a package, the host's
//                              own, the runtime's native work, the collector), and its heaviest functions; two side
//                              by side
//
// Node is the one the desktop app carries (apps/tauri/scripts/fetch-node.mjs) where fetched, else this one; Bare is
// bare-runtime's. libgit2 must be built for this computer (packages/git-native), as for measure.ts.
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { loadavg, tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync } from 'node:zlib';
import { initWorkspace } from '@kuraa-writer/host';

const HERE = dirname(fileURLToPath(import.meta.url));
const DIST = join(HERE, 'dist');
const PROFILES = join(HERE, 'profiles');
const BARE = (createRequire(import.meta.url)('bare-runtime') as () => string)();
const NATIVE = join(HERE, '..', 'git-native', 'native', `es-git.${process.platform}-${process.arch}.node`);
const ARCH = process.arch === 'arm64' ? 'aarch64' : 'x86_64';
const APP_NODE = [join(HERE, '..', '..', 'apps', 'tauri', 'src-tauri', 'binaries', `node-${ARCH}-apple-darwin`), join(HERE, '..', '..', 'apps', 'tauri', 'src-tauri', 'binaries', `node-${ARCH}-unknown-linux-gnu`)].find(existsSync);
const NODE = process.env.KURAA_NODE ?? APP_NODE ?? process.execPath;
const args = process.argv.slice(2);
const what = args[0];
const opt = (name: string, d: number) => {
  const i = args.indexOf(`--${name}`);
  return i < 0 ? d : Number(args[i + 1]) || d;
};
const flag = (name: string) => args.includes(`--${name}`);
const say = (m: string) => process.stdout.write(`${m}\n`);
const load = () => loadavg()[0]!.toFixed(1);
const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]!;
const ROOT = mkdtempSync(join(tmpdir(), 'kuraa-profile-'));

type Runtime = 'node' | 'bare';
/** The runtimes a step runs under: both, or the one --only names. */
const runtimes = (): Runtime[] => (args.includes('--only') ? [args[args.indexOf('--only') + 1] as Runtime] : ['node', 'bare']);

/** An entry of dist/ run under `runtime` with `settings` (NAME=value arguments under Bare, as an app gives them). */
function run(runtime: Runtime, entry: string, settings: Record<string, string>, o: { onLine?: (l: string, ms: number) => boolean | void; nodeArgs?: string[]; ctl?: { kill?: () => void } } = {}): Promise<{ out: string; ms: number; started: number }> {
  const t0 = performance.now();
  const started = Date.now();
  const child = runtime === 'bare'
    ? spawn(BARE, [join(DIST, `${entry}.bundle`), ...Object.entries(settings).map(([k, v]) => `${k}=${v}`)], { stdio: ['ignore', 'pipe', 'pipe'] })
    : spawn(NODE, [...(o.nodeArgs ?? []), join(DIST, `${entry}.cjs`)], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...settings, KURAA_GIT_WORKER: join(DIST, 'git-worker.cjs'), KURAA_GIT_NATIVE: NATIVE } });
  if (o.ctl) o.ctl.kill = () => child.kill('SIGKILL');
  let out = '';
  let pending = '';
  return new Promise((resolve, reject) => {
    const take = (b: Buffer) => {
      out += b.toString();
      pending += b.toString();
      let nl: number;
      while ((nl = pending.indexOf('\n')) >= 0) {
        const line = pending.slice(0, nl);
        pending = pending.slice(nl + 1);
        if (o.onLine?.(line, performance.now() - t0)) child.kill('SIGKILL');
      }
    };
    child.stdout.on('data', take);
    child.stderr.on('data', take);
    child.on('exit', (code, signal) => (code === 0 || signal === 'SIGKILL' ? resolve({ out, ms: performance.now() - t0, started }) : reject(new Error(`${runtime} ${entry} ended (${code ?? signal}):\n${out.slice(-3000)}`))));
  });
}

function table(rows: Record<string, Record<Runtime, number[]>>, unit = 'ms'): void {
  say(`| | Node (${unit}) | Bare (${unit}) | Bare ÷ Node |`);
  say('|---|---:|---:|---:|');
  for (const [name, by] of Object.entries(rows)) {
    const n = median(by.node);
    const b = median(by.bare);
    say(`| ${name} | ${n.toFixed(n < 10 ? 2 : 0)} | ${b.toFixed(b < 10 ? 2 : 0)} | ${(b / n).toFixed(2)}× |`);
  }
}

const order = (i: number): Runtime[] => (i % 2 ? ['bare', 'node'] : ['node', 'bare']);

/** A file packed with Brotli for micro.ts to unpack (some 5 MB: text, and bytes that do not pack), beside what it unpacks to. */
function brotliFile(): string {
  const file = join(ROOT, 'brotli.bin');
  if (!existsSync(`${file}.br`)) {
    const text = Buffer.from('The tide came in, and the boats lifted on it. '.repeat(60_000));
    const noise = Buffer.alloc(2_000_000);
    for (let i = 0, x = 7; i < noise.length; i++) noise[i] = x = (x * 1103515245 + 12345) & 0xff;
    const whole = Buffer.concat([text, noise]);
    writeFileSync(file, whole);
    writeFileSync(`${file}.br`, brotliCompressSync(whole));
  }
  return `${file}.br`;
}

async function micro(): Promise<void> {
  const runs = opt('runs', 3);
  const rows: Record<string, Record<Runtime, number[]>> = {};
  const note = (name: string, rt: Runtime, ms: number) => (rows[name] ??= { node: [], bare: [] })[rt].push(ms);
  for (let i = 0; i < runs; i++) {
    for (const rt of order(i)) {
      say(`micro, run ${i + 1}, ${rt} (load ${load()})…`);
      const settings: Record<string, string> = { KURAA_MICRO_DIR: join(ROOT, `micro-${rt}`), KURAA_MICRO_WORKER: join(DIST, `micro-worker.${rt === 'bare' ? 'bundle' : 'cjs'}`) };
      if (process.env.KURAA_MICRO_ONLY) settings.KURAA_MICRO_ONLY = process.env.KURAA_MICRO_ONLY;
      settings.KURAA_MICRO_BROTLI = brotliFile();
      await run(rt, 'micro', settings, { onLine: (l) => void (/^MICRO (.+) ([\d.]+)$/.exec(l) && note(/^MICRO (.+) ([\d.]+)$/.exec(l)![1]!, rt, Number(/^MICRO (.+) ([\d.]+)$/.exec(l)![2]))) });
      // libgit2 in place, not on its thread: what a call costs without the trip between threads.
      if (!process.env.KURAA_MICRO_ONLY || /libgit2/.test(process.env.KURAA_MICRO_ONLY)) {
        await run(rt, 'micro', { ...settings, KURAA_MICRO_ONLY: 'libgit2', KURAA_GIT_THREAD: '0' }, { onLine: (l) => void (/^MICRO (.+) ([\d.]+)$/.exec(l) && note(/^MICRO (.+) ([\d.]+)$/.exec(l)![1]!, rt, Number(/^MICRO (.+) ([\d.]+)$/.exec(l)![2]))) });
      }
      // HTTP: the server under this runtime, the requests from here.
      let port = 0;
      const server = run(rt, 'micro', { ...settings, KURAA_MICRO_SERVE: '1' }, { onLine: (l) => void (/^MICRO_PORT (\d+)/.test(l) && (port = Number(/^MICRO_PORT (\d+)/.exec(l)![1]))) });
      const until = Date.now() + 20_000;
      while (!port && Date.now() < until) await new Promise((r) => setTimeout(r, 20));
      const body = JSON.stringify({ path: 'folder/note.md', content: 'x'.repeat(3000) });
      const post = async () => {
        const r = await fetch(`http://127.0.0.1:${port}/api/files`, { method: 'POST', headers: { 'content-type': 'application/json' }, body });
        await r.text();
        if (r.status !== 201) throw new Error(`HTTP ${r.status}`);
      };
      for (let k = 0; k < 200; k++) await post();
      const t0 = performance.now();
      for (let k = 0; k < 2000; k += 10) await Promise.all(Array.from({ length: 10 }, post));
      note('http: 2000 POSTs of 3 kB, ten at a time', rt, performance.now() - t0);
      const t1 = performance.now();
      for (let k = 0; k < 1000; k++) await post();
      note('http: 1000 POSTs of 3 kB, one at a time', rt, performance.now() - t1);
      await fetch(`http://127.0.0.1:${port}/quit`).catch(() => {});
      await server;
    }
  }
  say(`\nMedians of ${runs} runs (each a median of 5 rounds), load ${load()} at the end, ${process.platform}-${process.arch}, Node ${version('node')}, Bare ${version('bare')}:\n`);
  table(rows);
}

function version(rt: Runtime): string {
  return execFileSync(rt === 'node' ? NODE : BARE, ['--version'], { encoding: 'utf8' }).trim().replace(/^v/, '');
}

async function start(): Promise<void> {
  const runs = opt('runs', 5);
  const rows: Record<string, Record<Runtime, number[]>> = {};
  const note = (name: string, rt: Runtime, ms: number) => (rows[name] ??= { node: [], bare: [] })[rt].push(ms);
  // A run first, to warm the system's caches of each program and its addons (0323: the first start after a build).
  for (const rt of ['node', 'bare'] as Runtime[]) await startOnce(rt, () => {});
  for (let i = 0; i < runs; i++) {
    for (const rt of order(i)) {
      const t = performance.now();
      execFileSync(rt === 'node' ? NODE : BARE, ['-e', '0']);
      note('the runtime alone (-e 0)', rt, performance.now() - t);
      await startOnce(rt, (name, ms) => note(name, rt, ms));
    }
  }
  say(`\nMedians of ${runs} starts, load ${load()} at the end, ${process.platform}-${process.arch}:\n`);
  table(rows);
}

/** With --existing, each runtime's starts open one workspace, made by its first start (the warm-up), as an app opens one. */
const homes: Partial<Record<Runtime, string>> = {};

async function startOnce(rt: Runtime, note: (name: string, ms: number) => void, profile?: string): Promise<void> {
  const home = flag('existing') ? (homes[rt] ??= mkdtempSync(join(ROOT, `start-${rt}-`))) : mkdtempSync(join(ROOT, `start-${rt}-`));
  const marks: Record<string, number> = {};
  const settings: Record<string, string> = { KURAA_HOST_DIR: join(home, 'w'), KURAA_PERSON: join(home, 'person.json'), KURAA_PROFILE_EXIT: '1' };
  if (profile) settings.KURAA_PROFILE = profile;
  const r = await run(rt, 'start', settings, { onLine: (l) => {
    const m = /^KURAA_MARK (\S+) (\d+)$/.exec(l);
    if (m) marks[m[1]!] = Number(m[2]);
  } });
  note('to the entry running (runtime and bundle loaded)', marks.entry! - r.started);
  note('to the host’s code evaluated', marks.evaluated! - r.started);
  note(flag('existing') ? 'to serving (a workspace opened)' : 'to serving (a workspace made)', marks.serving! - r.started);
}

async function bench(): Promise<void> {
  const files = opt('files', 5000);
  const rounds = opt('rounds', 3);
  const profile = flag('profile');
  if (profile) mkdirSync(PROFILES, { recursive: true });
  const rows: Record<string, Record<Runtime, number[]>> = {};
  for (const rt of runtimes()) {
    say(`bench, ${rt} (load ${load()})…`);
    const settings: Record<string, string> = { KURAA_BENCH_DIR: join(ROOT, `bench-${rt}`), KURAA_BENCH: String(files), KURAA_BENCH_ROUNDS: String(rounds), ...(flag('no-watch') ? { KURAA_BENCH_WATCH: '0' } : {}) };
    if (profile) settings.KURAA_PROFILE = join(PROFILES, `bench-${rt}.cpuprofile`);
    const r = await run(rt, 'bench', settings, { onLine: (l) => void (/^bench: [a-zA-Z]/.test(l) && say(`  ${rt}: ${l.slice(7)}`)) });
    const done = r.out.slice(r.out.indexOf('bench: done'));
    for (const line of done.split('\n').slice(2)) {
      const m = /^(.+): ([\d.]+)$/.exec(line.trim());
      if (m) (rows[m[1]!] ??= { node: [], bare: [] })[rt].push(Number(m[2]));
    }
  }
  say(`\n${files} notes, medians of ${rounds} rounds, load ${load()} at the end:\n`);
  table(rows, 'ms or MB');
  if (profile) summary(join(PROFILES, 'bench-node.cpuprofile'), join(PROFILES, 'bench-bare.cpuprofile'));
}

async function startProfile(): Promise<void> {
  mkdirSync(PROFILES, { recursive: true });
  for (const rt of ['node', 'bare'] as Runtime[]) await startOnce(rt, () => {});
  for (const rt of ['node', 'bare'] as Runtime[]) await startOnce(rt, (n, ms) => say(`${rt}: ${n}: ${ms} ms`), join(PROFILES, `start-${rt}.cpuprofile`));
  summary(join(PROFILES, 'start-node.cpuprofile'), join(PROFILES, 'start-bare.cpuprofile'));
}

// —— Live editing and a long session: a host serving, asked from here ——

interface Served { url: string; token: string; pid: number; stop: () => Promise<void> }

/** dist/host under `rt` on `dir`, resolved once it serves. */
function serveHost(rt: Runtime, dir: string): Promise<Served> {
  const home = mkdtempSync(join(ROOT, `host-${rt}-`));
  const all: Record<string, string> = { KURAA_HOST_DIR: dir, KURAA_PERSON: join(home, 'person.json'), KURAA_HOST_TIMINGS: JSON.stringify({ flushMs: 1000, idleCommitMs: 3000, maxCommitMs: 30_000 }) };
  const child = rt === 'bare'
    ? spawn(BARE, [join(DIST, 'host.bundle'), ...Object.entries(all).map(([k, v]) => `${k}=${v}`)], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, HOME: home } })
    : spawn(NODE, [join(DIST, 'host.cjs')], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, HOME: home, ...all, KURAA_GIT_WORKER: join(DIST, 'git-worker.cjs'), KURAA_GIT_NATIVE: NATIVE } });
  let out = '';
  return new Promise((resolve, reject) => {
    const look = (b: Buffer) => {
      out = (out + b.toString()).slice(-20_000);
      const ready = /^KURAA_READY (\S+) (\S+)$/m.exec(out);
      if (ready) resolve({
        url: ready[1]!,
        token: ready[2]!,
        pid: child.pid!,
        stop: () => new Promise<void>((done) => {
          if (child.exitCode !== null) return done();
          child.once('exit', () => done());
          child.kill('SIGTERM');
          setTimeout(() => child.kill('SIGKILL'), 10_000);
        }),
      });
    };
    child.stdout.on('data', look);
    child.stderr.on('data', look);
    child.on('exit', (code) => reject(new Error(`${rt} host ended (${code}): ${out.slice(-3000)}`)));
  });
}

/**
 * A process's memory: on a Mac its footprint as the system reckons it (what Activity Monitor shows: dirty memory,
 * compressed or not), since its resident size drops as macOS compresses idle pages under pressure from other work;
 * elsewhere its resident size.
 */
const rss = (pid: number) => {
  try {
    if (process.platform === 'darwin') {
      const m = /Footprint: ([\d.]+) (KB|MB|GB)/.exec(execFileSync('footprint', [String(pid)], { encoding: 'utf8' }));
      return m ? Number(m[1]) * 2 ** { KB: 10, MB: 20, GB: 30 }[m[2] as 'KB' | 'MB' | 'GB'] : 0;
    }
    return Number(execFileSync('ps', ['-o', 'rss=', '-p', String(pid)], { encoding: 'utf8' }).trim()) * 1024;
  } catch {
    return 0;
  }
};

/** A workspace of `files` notes in folders of 100, committed by the git program (as measure.ts's, smaller). */
async function workspace(files: number): Promise<string> {
  const dir = join(ROOT, `workspace-${files}`);
  if (existsSync(dir)) return dir;
  mkdirSync(dir);
  await initWorkspace(dir, 'Measured');
  for (let i = 0; i < files; i++) {
    const folder = join(dir, `folder-${String(Math.floor(i / 100)).padStart(3, '0')}`);
    if (i % 100 === 0) mkdirSync(folder);
    writeFileSync(join(folder, `note-${i}.md`), `# Note ${i}\n\n${'field notes river measure sample morning site water level observed again later '.repeat(30)}\n`);
  }
  writeFileSync(join(dir, 'typed.md'), '# Typed\n\nWritten here: \n');
  const git = (...a: string[]) => execFileSync('git', ['-C', dir, '-c', 'user.name=Measure', '-c', 'user.email=measure@kuraa.invalid', ...a], { stdio: 'ignore' });
  git('init', '-q', '-b', 'main');
  git('add', '-A');
  git('commit', '-q', '-m', 'Notes');
  git('gc', '-q');
  return dir;
}

/** A copy of `dir` of its own. */
function copyOf(dir: string): string {
  const to = join(mkdtempSync(join(ROOT, 'copy-')), 'w');
  cpSync(dir, to, { recursive: true });
  return to;
}

type Y = typeof import('yjs');
interface Page { doc: InstanceType<Y['Doc']>; text: () => { length: number; insert: (at: number, s: string) => void }; close: () => void }

/** A page's connection to a document's room (Hocuspocus, as the page's editor has it), its text where it types. */
async function page(h: Served, path: string): Promise<Page> {
  const from = createRequire(join(HERE, '..', 'session', 'package.json'));
  const { HocuspocusProvider } = (await import(from.resolve('@hocuspocus/provider'))) as typeof import('@hocuspocus/provider');
  const Yjs = (await import(createRequire(from.resolve('@hocuspocus/provider')).resolve('yjs'))) as Y;
  const { room } = (await (await fetch(`${h.url}/api/rooms?path=${encodeURIComponent(path)}`, { headers: { authorization: `Bearer ${h.token}` } })).json()) as { room: string };
  const doc = new Yjs.Doc();
  let synced!: () => void;
  const ready = new Promise<void>((r) => (synced = r));
  const provider = new HocuspocusProvider({ url: `${h.url.replace(/^http/, 'ws')}/collab?name=Measure&email=m%40kuraa.invalid&color=%23d33`, name: room, document: doc, token: h.token, onSynced: ({ state }) => void (state && synced()) });
  await ready;
  // The last paragraph's text, where it types (y-prosemirror: an element per block, its text a Y.XmlText).
  const text = () => {
    const blocks = doc.getXmlFragment('doc').toArray() as unknown as { toArray(): unknown[] }[];
    const last = blocks[blocks.length - 1]!.toArray();
    return last[last.length - 1] as { length: number; insert: (at: number, s: string) => void };
  };
  return { doc, text, close: () => provider.destroy() };
}

const pct = (v: number[], p: number) => [...v].sort((a, b) => a - b)[Math.min(v.length - 1, Math.floor((v.length * p) / 100))]!;

async function typing(): Promise<void> {
  const chars = opt('chars', 400);
  const rate = opt('rate', 20);
  const base = await workspace(opt('files', 2000));
  const rows: Record<string, Record<Runtime, number[]>> = {};
  for (const busy of [false, true]) {
    for (const rt of ['node', 'bare'] as Runtime[]) {
      say(`typing, ${rt}, ${busy ? 'busy' : 'idle'} (load ${load()})…`);
      const h = await serveHost(rt, copyOf(base));
      const a = await page(h, 'typed.md');
      const b = await page(h, 'typed.md');
      const start = a.text().length;
      const sent: number[] = [];
      const lat: number[] = [];
      b.doc.on('update', () => {
        const now = performance.now();
        const n = b.text().length - start;
        while (lat.length < n && lat.length < sent.length) lat.push(now - sent[lat.length]!);
      });
      let writing = busy;
      const writer = (async () => {
        let k = 0;
        while (writing) {
          await Promise.all(Array.from({ length: 5 }, () => fetch(`${h.url}/api/files`, { method: 'POST', headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ path: `busy/b-${k++}.md`, content: `# Busy ${k}\n\n${'words '.repeat(500)}\n` }) }).then((r) => r.text())));
        }
      })();
      for (let i = 0; i < chars; i++) {
        sent.push(performance.now());
        a.doc.transact(() => a.text().insert(a.text().length, 'abcdefghijklmnopqrstuvwxyz '[i % 27]!));
        await new Promise((r) => setTimeout(r, 1000 / rate));
      }
      const until = Date.now() + 10_000;
      while (lat.length < chars && Date.now() < until) await new Promise((r) => setTimeout(r, 20));
      writing = false;
      await writer;
      const what = busy ? 'busy (files written meanwhile)' : 'idle';
      for (const p of [50, 95, 99]) (rows[`${what}: p${p}`] ??= { node: [], bare: [] })[rt].push(pct(lat, p));
      (rows[`${what}: most`] ??= { node: [], bare: [] })[rt].push(Math.max(...lat));
      if (lat.length < chars) say(`  only ${lat.length} of ${chars} arrived`);
      a.close();
      b.close();
      await h.stop();
    }
  }
  say(`\nA keystroke from one page to the other through the host, ${chars} at ${rate} a second, load ${load()} at the end:\n`);
  table(rows);
}

async function soak(): Promise<void> {
  const minutes = opt('minutes', 20);
  const base = await workspace(opt('files', 2000));
  const hosts = {} as Record<Runtime, Served>;
  const samples: Record<Runtime, [number, number][]> = { node: [], bare: [] };
  for (const rt of ['node', 'bare'] as Runtime[]) hosts[rt] = await serveHost(rt, copyOf(base));
  const pages = {} as Record<Runtime, Page>;
  for (const rt of ['node', 'bare'] as Runtime[]) pages[rt] = await page(hosts[rt], 'typed.md');
  const t0 = performance.now();
  const end = t0 + minutes * 60_000;
  let tick = 0;
  say(`soak: ${minutes} minutes, Node pid ${hosts.node.pid}, Bare pid ${hosts.bare.pid} (load ${load()})`);
  while (performance.now() < end) {
    tick++;
    for (const rt of ['node', 'bare'] as Runtime[]) {
      const p = pages[rt];
      // A paragraph of its own every 200 characters, as one types on.
      p.doc.transact(() => p.text().insert(p.text().length, 'abcdefghijklmnopqrstuvwxyz '[tick % 27]!));
      const h = hosts[rt];
      if (tick % 20 === 0) void fetch(`${h.url}/api/files`, { method: 'POST', headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ path: `soak/s-${tick}.md`, content: `# Soak ${tick}\n\n${'words '.repeat(400)}\n` }) }).then((r) => r.text()).catch(() => {});
      if (tick % 100 === 0) void fetch(`${h.url}/api/tree`, { headers: { authorization: `Bearer ${h.token}` } }).then((r) => r.text()).catch(() => {});
      if (tick % 150 === 0) {
        samples[rt].push([(performance.now() - t0) / 60_000, rss(h.pid) / 2 ** 20]);
        if (rt === 'bare') say(`  ${((performance.now() - t0) / 60_000).toFixed(1)} min: Node ${samples.node.at(-1)![1].toFixed(0)} MB, Bare ${samples.bare.at(-1)![1].toFixed(0)} MB (load ${load()})`);
      }
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  for (const rt of ['node', 'bare'] as Runtime[]) {
    pages[rt].close();
    await hosts[rt].stop();
  }
  const at = (rt: Runtime, min: number) => samples[rt].find(([m]) => m >= min)?.[1] ?? samples[rt].at(-1)![1];
  const peak = (rt: Runtime) => Math.max(...samples[rt].map(([, mb]) => mb));
  // Growth after the first five minutes (warmed up), by least squares, in MB an hour.
  const slope = (rt: Runtime) => {
    const s = samples[rt].filter(([m]) => m >= Math.min(5, minutes / 4));
    const mx = s.reduce((a, [m]) => a + m, 0) / s.length;
    const my = s.reduce((a, [, y]) => a + y, 0) / s.length;
    const k = s.reduce((a, [m, y]) => a + (m - mx) * (y - my), 0) / s.reduce((a, [m]) => a + (m - mx) ** 2, 0);
    return k * 60;
  };
  say(`\nMemory over ${minutes} minutes (MB; ${process.platform === 'darwin' ? 'footprint' : 'resident'}), load ${load()} at the end:\n`);
  say('| | Node | Bare |');
  say('|---|---:|---:|');
  for (const m of [1, 5, 10, 20, 30, 60].filter((m) => m <= minutes)) say(`| at ${m} min | ${at('node', m).toFixed(0)} | ${at('bare', m).toFixed(0)} |`);
  say(`| the most | ${peak('node').toFixed(0)} | ${peak('bare').toFixed(0)} |`);
  say(`| growth after warming up (MB an hour) | ${slope('node').toFixed(0)} | ${slope('bare').toFixed(0)} |`);
  say(`\nEvery sample: ${JSON.stringify(samples)}`);
}

async function until(ok: () => unknown, ms = 180_000): Promise<void> {
  const end = Date.now() + ms;
  while (!(await ok())) {
    if (Date.now() > end) throw new Error('timed out');
    await new Promise((r) => setTimeout(r, 25));
  }
}

/** measure.ts's open and writes, in a process of its own under each runtime, its CPU profiled throughout. */
async function measureProfile(): Promise<void> {
  mkdirSync(PROFILES, { recursive: true });
  const files = opt('files', 5000);
  const base = await workspace(files);
  const rows: Record<string, Record<Runtime, number[]>> = {};
  const note = (name: string, rt: Runtime, ms: number) => (rows[name] ??= { node: [], bare: [] })[rt].push(ms);
  const git = (dir: string, ...a: string[]) => execFileSync('git', ['-C', dir, ...a], { encoding: 'utf8' }).trim();
  for (const rt of runtimes()) {
    say(`measureprofile, ${rt} (load ${load()})…`);
    const copy = copyOf(base);
    const prof = join(PROFILES, `measure-${rt}.cpuprofile`);
    rmSync(`${prof}.stop`, { force: true });
    rmSync(prof, { force: true });
    const home = mkdtempSync(join(ROOT, `measure-${rt}-`));
    const settings = { KURAA_HOST_DIR: copy, KURAA_PERSON: join(home, 'person.json'), KURAA_HOST_TIMINGS: JSON.stringify({ flushMs: 100, idleCommitMs: 300, maxCommitMs: 2000 }), KURAA_PROFILE: prof };
    let ready: { url: string; token: string } | null = null;
    let profiled = false;
    const ctl: { kill?: () => void } = {};
    const t0 = performance.now();
    const proc = run(rt, 'start', settings, { ctl, onLine: (l) => {
      const m = /^KURAA_READY (\S+) (\S+)$/.exec(l);
      if (m) ready = { url: m[1]!, token: m[2]! };
      if (l === 'KURAA_PROFILED') profiled = true;
    } });
    await until(() => ready);
    const h = ready! as { url: string; token: string };
    note('open: serving (ms)', rt, performance.now() - t0);
    const api = (path: string, init: RequestInit = {}) => fetch(h.url + path, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
    const tree = (await (await api('/api/tree')).json()) as { files: unknown[] };
    if (tree.files.length < files) throw new Error(`listed ${tree.files.length}`);
    note('open: listed (ms)', rt, performance.now() - t0);
    const before = Number(git(copy, 'rev-list', '--count', 'HEAD'));
    const w0 = performance.now();
    for (let i = 0; i < 200; i += 10) {
      await Promise.all(Array.from({ length: 10 }, async (_, j) => {
        const r = await api('/api/files', { method: 'POST', body: JSON.stringify({ path: `written/w-${i + j}.md`, content: `# Written ${i + j}\n\n${'field notes river measure sample morning '.repeat(60)}\n` }) });
        if (r.status !== 201) throw new Error(`write ${i + j}: ${r.status}`);
      }));
    }
    note('writes: 200 taken (ms)', rt, performance.now() - w0);
    await until(() => Number(git(copy, 'rev-list', '--count', 'HEAD')) > before && git(copy, 'status', '--porcelain') === '' && git(copy, 'ls-files', 'written').split('\n').length === 200);
    note('writes: 200 committed (ms)', rt, performance.now() - w0);
    writeFileSync(`${prof}.stop`, '');
    await until(() => profiled, 60_000);
    ctl.kill!();
    await proc;
  }
  say(`\n${files} notes, one run each, load ${load()} at the end:\n`);
  table(rows);
  const have = runtimes().map((rt) => join(PROFILES, `measure-${rt}.cpuprofile`));
  summary(...have);
}

// —— A profile summarized ——

interface Node {
  id: number;
  callFrame: { functionName: string; url: string; lineNumber: number };
  children?: number[];
}
interface Profile {
  nodes: Node[];
  samples: number[];
  timeDeltas: number[];
  startTime: number;
  endTime: number;
}

/** Where a function's code is from: a Bare module, a package, the host's own, or the runtime's own work. */
function origin(n: Node): string {
  const { url, functionName } = n.callFrame;
  if (!url) {
    if (['(garbage collector)', '(idle)', '(program)', '(root)'].includes(functionName)) return functionName;
    return `(native: ${functionName || 'anonymous'})`;
  }
  const bare = /\/(bare-[a-z0-9-]+)\//.exec(url);
  if (bare) return bare[1]!;
  if (url.startsWith('node:')) return `node:${url.slice(5).split('/')[0]}`;
  // The esbuild bundle (host.cjs and the like): the host's own and its bundled packages, one file. Its functions are
  // told apart by name only.
  if (/dist\/[a-z-]+\.cjs$/.test(url) || /\.bundle\/.+\.cjs$/.test(url)) return 'the host bundle (host and its bundled packages)';
  const pkg = /node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(url.replace(/.*node_modules\/\.pnpm\/[^/]+\/node_modules\//, 'node_modules/'));
  if (pkg) return pkg[1]!;
  return basename(url);
}

function selfTimes(p: Profile): { total: number; byOrigin: Map<string, number>; byFunction: Map<string, number> } {
  const byId = new Map(p.nodes.map((n) => [n.id, n]));
  const self = new Map<number, number>();
  for (let i = 0; i < p.samples.length; i++) self.set(p.samples[i]!, (self.get(p.samples[i]!) ?? 0) + (p.timeDeltas[i + 1] ?? 0));
  const byOrigin = new Map<string, number>();
  const byFunction = new Map<string, number>();
  let total = 0;
  for (const [id, us] of self) {
    const n = byId.get(id)!;
    const o = origin(n);
    if (o === '(idle)') continue;
    total += us;
    byOrigin.set(o, (byOrigin.get(o) ?? 0) + us);
    const f = `${n.callFrame.functionName || '(anonymous)'} · ${o === 'the host bundle (host and its bundled packages)' ? 'bundle' : o}${n.callFrame.url ? `:${n.callFrame.lineNumber + 1}` : ''}`;
    byFunction.set(f, (byFunction.get(f) ?? 0) + us);
  }
  return { total, byOrigin, byFunction };
}

function summary(...files: string[]): void {
  const s = files.map((f) => ({ f, ...selfTimes(JSON.parse(readFileSync(f, 'utf8')) as Profile) }));
  const p0 = JSON.parse(readFileSync(files[0]!, 'utf8')) as Profile;
  void p0;
  say(`\nSelf time on the main thread, not idle (ms), by where the code is from:\n`);
  say(`| | ${s.map((x) => basename(x.f)).join(' | ')} |`);
  say(`|---|${s.map(() => '---:').join('|')}|`);
  const origins = [...new Set(s.flatMap((x) => [...x.byOrigin.keys()]))].sort((a, b) => Math.max(...s.map((x) => x.byOrigin.get(b) ?? 0)) - Math.max(...s.map((x) => x.byOrigin.get(a) ?? 0)));
  say(`| all | ${s.map((x) => (x.total / 1000).toFixed(0)).join(' | ')} |`);
  for (const o of origins.slice(0, 30)) say(`| ${o} | ${s.map((x) => ((x.byOrigin.get(o) ?? 0) / 1000).toFixed(0)).join(' | ')} |`);
  for (const x of s) {
    say(`\nHeaviest functions, ${basename(x.f)} (ms self):\n`);
    for (const [f, us] of [...x.byFunction].sort((a, b) => b[1] - a[1]).slice(0, 40)) say(`  ${(us / 1000).toFixed(0).padStart(6)}  ${f}`);
  }
}

async function main(): Promise<void> {
  if (what === 'summary') return summary(...args.slice(1));
  if (!existsSync(NATIVE)) throw new Error(`No libgit2 for this computer at ${NATIVE}: build it (packages/git-native)`);
  if (!flag('no-build')) {
    say('Building (build.mjs --measure)…');
    execFileSync(process.execPath, [join(HERE, 'build.mjs'), '--measure', ...(flag('eager-globals') ? ['--eager-globals'] : [])], { stdio: 'ignore' });
  }
  say(`Node ${version('node')} (${NODE}), Bare ${version('bare')}, load ${load()}`);
  if (what === 'micro') await micro();
  else if (what === 'start') await start();
  else if (what === 'bench') await bench();
  else if (what === 'startprofile') await startProfile();
  else if (what === 'measureprofile') await measureProfile();
  else if (what === 'typing') await typing();
  else if (what === 'soak') await soak();
  else throw new Error('micro, start, bench, startprofile, typing, soak or summary');
}

main()
  .catch((e: Error) => {
    process.stderr.write(`${e.stack ?? e.message}\n`);
    process.exitCode = 1;
  })
  .finally(() => rmSync(ROOT, { recursive: true, force: true }));
