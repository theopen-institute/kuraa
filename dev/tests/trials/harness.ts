// The trials' devices (1040): real hosts, each a process of its own with a home of its own, on a DHT of the trial's
// own. A device is the command-line hub under Node (apps/kuraa/src/host-cli.ts) or the phone's hub under Bare
// (core/host-bare/dist/phone.bundle); a server is `kuraa` itself (apps/kuraa/src/main.ts). Each can be killed (SIGKILL:
// the app gone with no warning), stopped (SIGTERM: quit), frozen and thawed (SIGSTOP/SIGCONT: a phone put in the
// background, its sockets left open and silent), and started again on the same home. A Node device can be killed
// after the Nth file it gives its name to (stop-after.mjs, preloaded): after each durable step of what it does.
//
// What the host's own tests cannot ask, since they hold their hubs in one process: what is on disk when the process
// is gone at any moment, what a device does by itself when it starts again, and the same on the phone's runtime.
import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import createTestnet, { type Testnet } from 'hyperdht/testnet.js';

const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = join(HERE, '..', '..', '..');
const BARE_DIR = join(ROOT, 'core/host-bare');
const PHONE = join(BARE_DIR, 'dist', 'phone.bundle');
const STOP_AFTER = join(HERE, 'stop-after.mjs');
const CLOCK = join(HERE, 'clock.mjs');
/** A checkout of an earlier release, its phone's host packed, for the trials of two versions together (KURAA_TRIALS_BEFORE; RULES.md); null: those are passed over. */
export const BEFORE = process.env.KURAA_TRIALS_BEFORE || null;
/** How much longer to wait on a slow computer (KURAA_TEST_SLOW=2: twice as long). */
export const SLOW = Number(process.env.KURAA_TEST_SLOW ?? 1) || 1;

/** A checkout's version, as an app says it to the phone's host. */
const versionOf = (root: string) => (JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string }).version;

export type Runtime = 'node' | 'bare';
export interface Answer {
  status: number;
  // What the hub answers, as its pages read it: looked into by the trials, never typed here.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: any;
}
/** Where a Node device is killed: after (or before) the `nth` file given a name that matches `at`. */
export interface StopAfter {
  at: string;
  nth?: number;
  when?: 'before' | 'after';
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function until<T>(get: () => T | Promise<T>, ok: (v: T) => unknown, ms: number, what: string): Promise<T> {
  const end = Date.now() + ms * SLOW;
  let v: unknown;
  for (;;) {
    try {
      const got = await get();
      v = got;
      if (ok(got)) return got;
    } catch (e) {
      v = `threw: ${(e as Error).message}`;
    }
    if (Date.now() > end) throw new Error(`timed out (${ms} ms) waiting for ${what}; last: ${JSON.stringify(v)?.slice(0, 400)}`);
    await sleep(150);
  }
}

/** Whether it came true within `ms`: a rule checked, not a step awaited. */
export async function within<T>(get: () => T | Promise<T>, ok: (v: T) => unknown, ms: number): Promise<boolean> {
  try {
    await until(get, ok, ms, 'it');
    return true;
  } catch {
    return false;
  }
}

/** A port free now, for a process started in a moment. */
export const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const s = createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const port = (s.address() as { port: number }).port;
      s.close(() => resolve(port));
    });
  });

/**
 * The phone's host packed as the app packs it (core/host-bare/build.mjs), once for a run of the tests: the files that
 * use it, here and core/host-bare's own, may start together, and one's packing would be read half written by another.
 */
export function phonePacked(): void {
  const lock = join(tmpdir(), `kuraa-bare-pack-${Buffer.from(BARE_DIR).toString('hex').slice(-24)}`);
  const stamp = join(BARE_DIR, 'dist', `.packed-${process.ppid}`);
  const end = Date.now() + 300_000;
  for (;;) {
    try {
      mkdirSync(lock);
      break;
    } catch {
      // Another file's packing: waited for, and one left by a run that was killed is taken over.
      if (Date.now() > end || Date.now() - (statSync(lock, { throwIfNoEntry: false })?.mtimeMs ?? Date.now()) > 240_000) rmSync(lock, { recursive: true, force: true });
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500);
    }
  }
  try {
    if (existsSync(stamp) && existsSync(PHONE)) return;
    execFileSync(process.execPath, [join(BARE_DIR, 'build.mjs')], { stdio: 'ignore' });
    for (const n of readdirSync(join(BARE_DIR, 'dist'))) if (n.startsWith('.packed-')) rmSync(join(BARE_DIR, 'dist', n), { force: true });
    writeFileSync(stamp, '');
  } finally {
    rmSync(lock, { recursive: true, force: true });
  }
}

/** A process's lines, and its end. */
class Running {
  lines: string[] = [];
  /** When each line came (ms), for a failure's message: which wait took the time. */
  private readonly at: number[] = [];
  protected note(...lines: string[]): void {
    for (const l of lines) {
      this.lines.push(l);
      this.at.push(Date.now());
    }
  }
  child: ChildProcess | null = null;
  exited: Promise<string | number | null> = Promise.resolve(null);

  protected watch(child: ChildProcess): void {
    this.child = child;
    let rest = '';
    const take = (b: Buffer) => {
      const parts = (rest + b.toString()).split('\n');
      rest = parts.pop() ?? '';
      this.note(...parts);
    };
    child.stdout?.on('data', take);
    child.stderr?.on('data', take);
    this.exited = new Promise((r) =>
      child.once('exit', (code, sig) => {
        if (this.child === child) this.child = null;
        this.note(`--- exited ${sig ?? code} ---`);
        r(sig ?? code);
      }),
    );
  }

  /** Gone with no warning. */
  async kill(): Promise<void> {
    const c = this.child;
    if (!c) return;
    this.child = null;
    const gone = new Promise((r) => c.once('exit', r));
    c.kill('SIGCONT');
    c.kill('SIGKILL');
    await gone;
    this.note('--- killed ---');
  }

  /** Quit, as the app is. */
  async stop(): Promise<void> {
    const c = this.child;
    if (!c) return;
    const gone = new Promise((r) => c.once('exit', r));
    c.kill('SIGTERM');
    const t = setTimeout(() => c.kill('SIGKILL'), 15_000);
    await gone;
    clearTimeout(t);
    this.child = null;
    this.note('--- stopped ---');
  }

  /** The lines said since `from` that match. */
  said(re: RegExp, from = 0): string[] {
    return this.lines.slice(from).filter((l) => re.test(l));
  }

  /** Its last lines that match, for a failure's message. Never a secret: the hosts log none. */
  tail(n = 12, re = /./): string {
    return this.lines.map((l, i) => [l, this.at[i]!] as const).filter(([l]) => re.test(l)).slice(-n).map(([l, t]) => `  ${new Date(t).toISOString().slice(14, 23)} ${l.slice(0, 300)}`).join('\n');
  }
}

/** The environment of a process with a home of its own: nothing of whoever runs the tests, nor of the tests' own person. */
function envOf(home: string, more: Record<string, string>): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env, HOME: home, ...more };
  delete env.KURAA_PERSON;
  delete env.KURAA_YOU;
  return env;
}

export class World {
  readonly base: string;
  readonly devices: Device[] = [];
  readonly servers: Server[] = [];
  private net: Testnet | null = null;
  bootstrap: string[] = [];

  constructor(name: string) {
    this.base = mkdtempSync(join(tmpdir(), `kt-${name}-`));
  }

  async begin(): Promise<this> {
    this.net = await createTestnet(3);
    this.bootstrap = (this.net.bootstrap as { host: string; port: number }[]).map((b) => `${b.host}:${b.port}`);
    return this;
  }

  device(name: string, runtime: Runtime = 'node'): Device {
    const d = new Device(this, name, runtime);
    this.devices.push(d);
    return d;
  }

  /** A server of the workspace `id` on `owner`: started, and joined by a link for a server the owner makes. */
  async server(owner: Device, id: string): Promise<Server> {
    const s = new Server(this);
    this.servers.push(s);
    await s.start();
    const link = (await owner.post(`/w/${id}/api/peers/links`, { hours: 1, once: true, role: 'server' })).body?.link as string | undefined;
    if (!link) throw new Error('no link for a server');
    await s.join(link);
    await until(async () => (await owner.get(`/w/${id}/api/peers`)).body, (s_) => (s_?.devices ?? []).some((d: { server?: boolean; online?: boolean }) => d.server && d.online), 60_000, 'the server in the workspace, for its owner');
    return s;
  }

  /** What every process said last, for a failure's message. */
  said(n = Number(process.env.KURAA_TRIALS_SAID ?? 10)): string {
    return [...this.devices.map((d) => `[${d.name}]\n${d.tail(n)}`), ...this.servers.map((s) => `[server]\n${s.tail(n)}`)].join('\n');
  }

  async end(): Promise<void> {
    await Promise.all([...this.devices.map((d) => d.kill()), ...this.servers.map((s) => s.stop())]);
    await this.net?.destroy();
    if (!process.env.KURAA_TRIALS_KEEP) rmSync(this.base, { recursive: true, force: true });
  }
}

/**
 * A trial in a world of its own, ended whatever comes of it (trials run several at a time, each ending its own); where
 * it fails, what its processes said last goes with why.
 */
export async function trial(name: string, run: (w: World) => Promise<void>): Promise<void> {
  const w = await new World(name).begin();
  try {
    await run(w);
    // Asked for (KURAA_TRIALS_SHOW, a file): what its processes said, of one that passed too.
    if (process.env.KURAA_TRIALS_SHOW) appendFileSync(process.env.KURAA_TRIALS_SHOW, `${name}\n${w.said(100000)}\n`);
  } catch (e) {
    throw new Error(`${(e as Error).message}\n${w.said()}`, { cause: e });
  } finally {
    await w.end();
  }
}

/** `kuraa` as a server: a process of its own, its data in a home of its own, on the trial's DHT. */
export class Server extends Running {
  readonly home: string;
  private port = 0;

  constructor(private readonly world: World) {
    super();
    this.home = join(world.base, `server${world.servers.length + 1}`);
    mkdirSync(join(this.home, 'data'), { recursive: true });
  }

  private get env(): NodeJS.ProcessEnv {
    return envOf(this.home, { KURAA_TOKEN: 'tok-server' });
  }

  private args(...first: string[]): string[] {
    return ['--import', 'tsx', join(ROOT, 'apps/kuraa/src/main.ts'), ...first, '--data', join(this.home, 'data'), '--port', String(this.port)];
  }

  async start(): Promise<void> {
    this.port ||= await freePort();
    this.watch(spawn(process.execPath, [...this.args(), '--peer-port', '0', '--dht-port', '0', '--no-serve-dht', ...this.world.bootstrap.flatMap((b) => ['--bootstrap', b])], { stdio: ['ignore', 'pipe', 'pipe'], env: this.env, cwd: ROOT }));
    await until(async () => (await fetch(`http://127.0.0.1:${this.port}/`, { headers: { authorization: 'Bearer tok-server' } }).catch(() => null))?.status, (s) => typeof s === 'number', 90_000, `the server to serve (${this.lines.slice(-4).join(' / ')})`);
  }

  /** Joined by a link for a server, as its owner does on the command line. Not waited for in this thread: the trial's DHT nodes run in it. */
  join(link: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const c = spawn(process.execPath, this.args('join', '-'), { env: this.env, cwd: ROOT, stdio: ['pipe', 'pipe', 'pipe'] });
      let out = '';
      c.stdout.on('data', (b: Buffer) => (out += b.toString()));
      c.stderr.on('data', (b: Buffer) => (out += b.toString()));
      c.stdin.end(link);
      const t = setTimeout(() => c.kill('SIGKILL'), 150_000 * SLOW);
      c.once('exit', (code) => {
        clearTimeout(t);
        if (code === 0) resolve();
        else reject(new Error(`the server's join failed (${code}): ${out.slice(-900)}`));
      });
    });
  }
}

export class Device extends Running {
  readonly home: string;
  readonly token: string;
  private port = 0;
  starts = 0;
  /** The checkout it runs from: another release's (BEFORE), or this one. Changed while it is stopped: updated. */
  root = ROOT;
  /** How far ahead its clock is (ms), a Node device's alone: days passed without waiting for them. */
  ahead = 0;

  constructor(private readonly world: World, readonly name: string, readonly runtime: Runtime) {
    super();
    this.home = join(world.base, name);
    mkdirSync(this.home, { recursive: true });
    writeFileSync(join(this.home, '.gitconfig'), `[user]\n\tname = ${name}\n\temail = ${name}@trial.invalid\n[init]\n\tdefaultBranch = main\n`);
    this.token = `tok-${name}`;
  }

  get url(): string {
    return `http://127.0.0.1:${this.port}`;
  }

  /** Where its identity and settings are kept. */
  get kuraa(): string {
    return this.runtime === 'bare' ? join(this.home, 'Library', 'Kuraa') : join(this.home, '.kuraa');
  }

  /** Armed: its steps are counted, and written down, from now (stop-after.mjs). */
  arm(): void {
    writeFileSync(join(this.home, 'armed'), '');
  }

  /** The files it gave a name to since it was armed, in order; the last says where it was killed. */
  get trace(): string[] {
    const f = join(this.home, 'trace.txt');
    return existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean) : [];
  }

  clearTrace(): void {
    rmSync(join(this.home, 'trace.txt'), { force: true });
  }

  /** `stopAfter`: where it is killed, a Node device's alone; `trace`: its steps written down; `armed`: counted from its start. */
  async start(o: { wait?: boolean; stopAfter?: StopAfter | null; trace?: boolean; armed?: boolean } = {}): Promise<this> {
    if (this.child) throw new Error(`${this.name} is running`);
    this.port ||= await freePort();
    const env = envOf(this.home, { KURAA_DEVICE_NAME: this.name });
    let child: ChildProcess;
    if (this.runtime === 'bare') {
      if (this.ahead) throw new Error('a device on the phone’s runtime has the computer’s clock: the preload is Node’s');
      if (o.stopAfter || o.trace) throw new Error('a device on the phone’s runtime is stopped by time: the preload is Node’s');
      const bare = (createRequire(join(this.root, 'core/host-bare', 'package.json'))('bare-runtime') as () => string)();
      const settings: Record<string, string> = {
        KURAA_APP_DIR: join(this.home, 'Library', 'Kuraa'), KURAA_WORKSPACES_DIR: join(this.home, 'Documents'), KURAA_HOST_TOKEN: this.token,
        KURAA_HOST_PORT: String(this.port), KURAA_BOOTSTRAP: this.world.bootstrap.join(','), KURAA_GIT: 'libgit2-alone', KURAA_APP_VERSION: versionOf(this.root),
        KURAA_DEVICE_NAME: this.name, KURAA_HOST_TIMINGS: JSON.stringify({ flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000 }),
      };
      child = spawn(bare, [join(this.root, 'core/host-bare', 'dist', 'phone.bundle'), ...Object.entries(settings).map(([k, v]) => `${k}=${v}`)], { stdio: ['ignore', 'pipe', 'pipe'], env, cwd: this.home });
    } else {
      rmSync(join(this.home, 'armed'), { force: true });
      if (o.armed) this.arm();
      const s = o.stopAfter;
      const hooked = !!s || !!o.trace;
      if (hooked) Object.assign(env, { STOP_ARM: join(this.home, 'armed'), STOP_TRACE: join(this.home, 'trace.txt'), ...(s ? { STOP_AT: s.at, STOP_NTH: String(s.nth ?? 1), STOP_WHEN: s.when ?? 'after' } : {}) });
      if (this.ahead) env.CLOCK_AHEAD = String(this.ahead);
      const args = [...(this.ahead ? ['--import', CLOCK] : []), ...(hooked ? ['--import', STOP_AFTER] : []), '--import', 'tsx', join(this.root, 'apps/kuraa/src/host-cli.ts'), '--workspaces', join(this.home, 'Workspaces'), '--port', String(this.port),
        '--flush-ms', '100', '--commit-ms', '400', ...this.world.bootstrap.flatMap((b) => ['--bootstrap', b])];
      child = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'pipe'], env: { ...env, KURAA_TOKEN: this.token }, cwd: this.root });
    }
    this.starts++;
    this.note(`--- start ${this.starts} ---`);
    this.watch(child);
    if (o.wait !== false) await this.ready();
    return this;
  }

  /** Where its lines of this start begin. */
  get sinceStart(): number {
    return this.lines.lastIndexOf(`--- start ${this.starts} ---`);
  }

  async ready(ms = 90_000): Promise<void> {
    await until(async () => (await fetch(`${this.url}/hub/api/workspaces`, { headers: { authorization: `Bearer ${this.token}` } }).catch(() => null))?.status, (s) => s === 200, ms, `${this.name} to serve (${this.lines.slice(-4).join(' / ')})`);
  }

  freeze(): void {
    this.child?.kill('SIGSTOP');
    this.note('--- frozen ---');
  }

  thaw(): void {
    this.child?.kill('SIGCONT');
    this.note('--- thawed ---');
  }

  async call(method: string, path: string, body?: unknown, o: { ms?: number } = {}): Promise<Answer> {
    const r = await fetch(this.url + path, {
      method, headers: { authorization: `Bearer ${this.token}`, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout((o.ms ?? 180_000) * SLOW),
    });
    const text = await r.text();
    let json: unknown = null;
    try {
      json = JSON.parse(text);
    } catch {
      // Not JSON: its text.
    }
    return { status: r.status, body: json ?? text };
  }

  get = (path: string, o?: { ms?: number }) => this.call('GET', path, undefined, o);
  post = (path: string, body: unknown = {}, o?: { ms?: number }) => this.call('POST', path, body, o);

  waitSaid(re: RegExp, ms = 60_000, from = 0): Promise<string[]> {
    return until(() => this.said(re, from), (l) => l.length > 0, ms, `${this.name} to say ${re}`);
  }

  /** The files under its home, by path: no contents (some are secrets). History and programs are not gone into. */
  files(): string[] {
    const out: string[] = [];
    const walk = (dir: string) => {
      if (!existsSync(dir)) return;
      for (const n of readdirSync(dir)) {
        const p = join(dir, n);
        if (statSync(p, { throwIfNoEntry: false })?.isDirectory()) {
          if (n !== '.git' && n !== 'objects' && n !== 'node_modules') walk(p);
        } else out.push(relative(this.home, p));
      }
    };
    walk(this.home);
    return out.sort();
  }

  /** What You says of this device's person; null before there is one. */
  async person(): Promise<PersonSaid | null> {
    return ((await this.get('/api/person')).body?.person as PersonSaid | undefined) ?? null;
  }

  /** Its person's devices, as You lists them: each by its names. */
  async listed(): Promise<string[]> {
    return ((await this.person())?.keys ?? []).map((k) => (k.names ?? []).join('+') || k.key.slice(0, 8));
  }

  /** The device's one key taken away (1040), as on a device of before it: every folder's key is then one of before, and carried as it starts. Stopped first. */
  unkey(): number {
    if (this.child) throw new Error(`${this.name} is running`);
    const found = this.files().filter((f) => /(^|\/)\.?device-key\.json$/.test(f));
    for (const f of found) rmSync(join(this.home, f), { force: true });
    return found.length;
  }

  /** Where its settings are kept (their folder, a repository), as it stands on disk. */
  get you(): string {
    const f = this.files().find((x) => /(^|\/)you\/settings\.json$/.test(x));
    if (!f) throw new Error(`${this.name} keeps no settings yet`);
    return dirname(join(this.home, f));
  }

  has = async (workspace: string, path: string) => (await this.get(`/w/${workspace}/api/files?path=${encodeURIComponent(path)}`)).status === 200;
  write = (workspace: string, path: string, content = `# ${path}\n`) => this.post(`/w/${workspace}/api/files`, { path, content });
  /** What the workspace's syncing says: whether this device is removed, and the devices it lists. */
  peers = async (workspace: string): Promise<PeersSaid> => (await this.get(`/w/${workspace}/api/peers`)).body as PeersSaid;
  /** What its settings say of its person's other computers and workspaces. */
  yours = async (): Promise<YoursSaid> => (await this.get('/hub/api/yours')).body as YoursSaid;
}

export interface PersonSaid {
  removed?: boolean;
  identity?: { name?: string };
  keys?: { key: string; names?: string[]; thisComputer?: boolean }[];
}
export interface PeersSaid {
  removed?: boolean;
  devices?: { name: string; key: string; online?: boolean; server?: boolean }[];
  people?: { people?: { id: string; name: string; role: string; devices: unknown[] }[] };
}
export interface YoursSaid {
  workspaces?: { id: string; name: string }[];
  computers?: { name: string; online?: boolean }[];
}

// What the paths are made of, as the app's pages ask for them.

/** The first device: an identity made, and a workspace with it. */
export async function firstDevice(d: Device, o: { name?: string; workspace?: string } = {}): Promise<{ id: string }> {
  const made = await d.post('/api/person', { name: o.name ?? 'Ada' });
  if (made.status !== 201) throw new Error(`identity not made on ${d.name}: ${made.status} ${JSON.stringify(made.body)}`);
  await until(() => d.get('/hub/api/you'), (r) => r.status === 200, 40_000, `${d.name} to keep its settings`);
  return newWorkspace(d, o.workspace ?? 'Notes');
}

export async function newWorkspace(d: Device, name: string): Promise<{ id: string }> {
  const w = await d.post('/hub/api/workspaces', { kind: 'new', name });
  if (w.status !== 201) throw new Error(`workspace not made on ${d.name}: ${w.status} ${JSON.stringify(w.body)}`);
  return w.body.workspace as { id: string };
}

/** The device shows its words (Sign in here, Sign in again): the offer's id and its code. */
export async function showWords(device: Device): Promise<{ id: string; code: string }> {
  const o = await device.post('/api/pair', { kind: 'device' });
  if (o.status !== 201) throw new Error(`${device.name} could not show its words: ${o.status} ${JSON.stringify(o.body)}`);
  return o.body as { id: string; code: string };
}

/** The holder types them: what asks. */
export async function typeWords(holder: Device, code: string): Promise<{ asking: string }> {
  const a = await holder.post('/api/person/devices/add', { line: code });
  if (a.status !== 202) throw new Error(`${holder.name} could not read the words: ${a.status} ${JSON.stringify(a.body)}`);
  return a.body as { asking: string };
}

/** The holder's person says it is theirs: what the page is told. */
export const sayYes = (holder: Device, asking: string) => holder.post('/api/person/asking', { asking, yes: true });

/** A device signed in (or signed in again) by its words, typed on the holder; what the holder's page is told. */
export async function addByWords(holder: Device, device: Device): Promise<Answer> {
  const offer = await showWords(device);
  const asks = await typeWords(holder, offer.code);
  return sayYes(holder, asks.asking);
}

/** A person's device signed in by its words and the first workspace its settings offer copied to it: the workspace's id there. */
export async function bring(holder: Device, device: Device): Promise<string> {
  await addByWords(holder, device);
  await within(() => device.yours(), (x) => x.workspaces?.length === 1, 90_000);
  const y = (await device.yours()).workspaces?.[0];
  if (y) return (await device.post(`/hub/api/yours/${y.id}`)).body.workspace.id as string;
  return (await device.get('/hub/api/workspaces')).body.workspaces[0].id as string;
}

/** A device of the holder's person signed in, then removed as lost, and gone: no key of theirs is made anew for it (1056, 1058). */
export async function addedAndRemoved(world: World, holder: Device, name: string): Promise<number> {
  const p = await world.device(name).start();
  await bring(holder, p);
  await sleep(3000);
  const key = (await holder.person())?.keys?.find((k) => (k.names ?? []).includes(name))?.key;
  const r = await holder.post('/api/person/revoke', { key, elsewhere: true });
  await p.kill();
  await sleep(6000);
  return r.status;
}
