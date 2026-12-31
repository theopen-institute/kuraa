// The people sim (dev/people): a few people, each at a device of their own running Kuraa's host, on networks of their
// own (dev/netsim's), using it through its page (hands.ts, acts.ts) for as long as asked. A day of theirs is some minutes:
// they write, move and comment, their devices sleep, travel, lose the network and crash; then all is quiet, and what
// must be true then is looked at (watch.ts). What is wrong goes to findings.jsonl, with pictures; report.md is made again
// each evening. Someone outside may take a person over, tell them what to do next, or look (people.mjs).
//
//   node --import tsx dev/people/world.ts [--hours 8] [--day 20] [--seed N] [--only episodes]
//     --only episodes   no days between: each episode once (or those named, a,b), then the end
import { execFile, execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { Net, type Machine, type Router } from '../netsim/net.js';
import { runIn, stopAll, type Run } from '../netsim/proc.js';
import { people, type Mishap, type Person } from './cast.js';
import { episodes, type Stage } from './episodes.js';
import { Watch, type Kept } from './watch.js';
import { between, rngOf } from './words.js';

const { values } = parseArgs({ options: { hours: { type: 'string', default: '8' }, day: { type: 'string', default: '20' }, seed: { type: 'string', default: '1' }, only: { type: 'string' } } });
const SEED = Number(values.seed);
const DAY_MS = Number(values.day) * 60_000;
const END = Date.now() + Number(values.hours) * 3_600_000;
const OUT = '/out';
const SIM = '/sim';
const ROOT = process.cwd();
const TOKEN = 'people-token';
const PORT = 4321;
/** The server's web side: accounts, and the app for whoever has a browser alone. */
const WEB_PORT = 4323;
const MAIL = join(SIM, 'mail');
const SERVER = '11.0.0.20';
const DHT = ['11.0.0.11', '11.0.0.12', '11.0.0.13', '11.0.0.14', '11.0.0.15'].map((a) => `${a}:49737`);
const BOOTSTRAP = DHT.slice(0, 2).flatMap((b) => ['--bootstrap', b]);
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const r = rngOf(SEED);

interface Beat {
  who: string;
  act: string;
  args?: Record<string, unknown>;
}
export interface Said {
  ok: boolean;
  ms: number;
  said?: string;
  nothing?: boolean;
  wrote?: string[];
  removed?: string[];
  unsure?: string[];
  path?: string | null;
  made?: string;
}

/** One person and their device. */
export class Body {
  machine!: Machine;
  host: Run | null = null;
  hands: Run | null = null;
  at: string;
  plugged = true;
  asleep = false;
  /** Taken over from outside: the script leaves them be. */
  taken = false;
  busy = false;
  /** Quit or crashed, until its page is opened again: its host may be up before, and its person cannot use it. */
  down = false;
  /** No host of its own: a browser at the server's page. */
  browser = false;
  /** The workspaces they have been taken out of, or left: their copy stays, and no longer counts. */
  readonly out = new Set<string>();
  told: Beat[] = [];
  /** Since when their device has been running, awake and on a network. */
  wellSince = 0;
  readonly r;
  readonly socket: string;
  constructor(readonly p: Person, n: number) {
    this.at = p.home;
    this.r = rngOf(SEED * 1000 + n);
    this.socket = join(SIM, `${p.name}.sock`);
  }
  get running() {
    return !!this.host && this.host.code === undefined;
  }
  get well() {
    return this.running && this.plugged && !this.asleep && !this.down;
  }
}

const net = (Net.clearLeftovers(), new Net());
const networks: Record<string, Router> = {};
/** Everyone with a device in the world now: the cast, and who an episode brought. */
const bodies = people.map((p, i) => new Body(p, i + 1));
const body = (name: string) => {
  const b = bodies.find((x) => x.p.name.toLowerCase() === name.toLowerCase());
  if (!b) throw new Error(`No one called ${name}: ${bodies.map((x) => x.p.name).join(', ')}`);
  return b;
};
let phase = 'setting up';
let day = 0;
const watch = new Watch(OUT);

const log = (who: string, what: string, more: object = {}) => {
  appendFileSync(join(OUT, 'diary.jsonl'), `${JSON.stringify({ t: new Date().toISOString(), day, who, what, ...more })}\n`);
  console.log(`${new Date().toISOString().slice(11, 19)} ${who}: ${what}${'said' in more && more.said ? ` (${String(more.said).split('\n')[0]!.slice(0, 140)})` : ''}`);
};

function call<T>(socketPath: string, path: string, body: unknown, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const req = request({ socketPath, path, method: 'POST', timeout: ms }, (res) => {
      let text = '';
      res.on('data', (c: Buffer) => (text += c.toString()));
      res.on('end', () => (res.statusCode === 200 ? resolve(JSON.parse(text) as T) : reject(new Error(text))));
    });
    req.on('timeout', () => req.destroy(new Error(`no answer within ${ms / 1000} s`)));
    req.on('error', reject);
    req.end(JSON.stringify(body));
  });
}

function ask<T>(m: Machine, method: string, path: string): Promise<T> {
  return new Promise((resolve, reject) => execFile('ip', ['netns', 'exec', m.ns, 'node', join(ROOT, 'dev/netsim/ask.mjs'), method, `http://127.0.0.1:${PORT}${path}`, TOKEN], { encoding: 'utf8', timeout: 20_000, killSignal: 'SIGKILL' }, (e, out, err) => (e ? reject(new Error(err.trim() || e.message)) : resolve(JSON.parse(out) as T))));
}

const inHome = (name: string) => {
  const dir = join(SIM, name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, '.gitconfig'), `[user]\n\tname = ${name}\n\temail = ${name.toLowerCase()}@sim.invalid\n[init]\n\tdefaultBranch = main\n`);
  return dir;
};
let started = 0;
const node = (m: Machine, label: string, script: string, args: string[], env: Record<string, string> = {}) =>
  // Each computer called by its own name: Kuraa calls a device by its computer's until told otherwise.
  runIn(m.ns, `${m.name} ${label}`, 'unshare', ['--uts', 'sh', '-c', 'hostname "$0" && exec "$@"', m.name, 'node', '--import', 'tsx', join(ROOT, script), ...args], { env: { HOME: join(SIM, m.name), KURAA_TOKEN: TOKEN, KURAA_CATALOGUE_URL: 'off', ...env }, log: join(OUT, 'logs', `${m.name}-${label}-${++started}.log`), cwd: ROOT });

async function startHost(b: Body): Promise<void> {
  b.host = node(b.machine, 'host', 'apps/kuraa/src/host-cli.ts', ['--workspaces', join(SIM, b.p.name, 'Workspaces'), '--port', String(PORT), '--static', join(ROOT, 'apps/web/dist'), ...BOOTSTRAP]);
  if (!(await b.host.waitFor(/ready:|open:/, 120_000))) throw new Error(`${b.p.name}'s host did not start: ${b.host.lines.slice(-4).join(' / ')}`);
  b.wellSince = Date.now();
}
/** Each browser its own numbers: two with the same would type the same marks. */
let handed = 0;
async function startHands(b: Body, app = false): Promise<void> {
  const hands = node(b.machine, 'hands', 'dev/people/hands.ts', [b.p.name, b.socket, b.browser ? `http://localhost:${WEB_PORT}` : `http://127.0.0.1:${PORT}`, b.p.engine, b.p.size, join(OUT, 'evidence'), String(SEED * 10_000 + ++handed), ...(app ? [TOKEN] : [])]);
  if (!(await hands.waitFor(/^hands ready/, 60_000))) throw new Error(`${b.p.name}'s browser did not start: ${hands.lines.slice(-4).join(' / ')}`);
  b.hands = hands;
}

/** Pictures of what everyone sees, for a finding. */
async function evidence(as: string): Promise<string[]> {
  const got: string[] = [];
  for (const b of bodies.filter((x) => x.hands && !x.asleep)) {
    const file = `${as}-${b.p.name}`;
    if (await call(b.socket, '/shot', { as: file }, 25_000).then(() => true, () => false)) got.push(`evidence/${file}.png`);
  }
  return got;
}
async function found(kind: string, who: string, what: string, more: Record<string, unknown> = {}): Promise<void> {
  if (phase === 'ending') return;
  const f = watch.finding(kind, who, what, day, more);
  if (!f) return;
  log(who, `FOUND #${f.n} ${kind}: ${what}`);
  if (Array.isArray(more.paths)) pastOf(String(more.workspace), more.paths as string[], `${f.n}-past.txt`);
  watch.evidence(f, await evidence(String(f.n)), bodies.map((b) => ({ who: b.p.name, at: b.at, plugged: b.plugged, asleep: b.asleep, running: b.running, host: b.host?.lines.slice(-25) ?? [] })));
}

/** What git has of some files, in each device's copy: who made, renamed and took away what, and when. */
function pastOf(workspace: string, paths: string[], as: string): void {
  const text = kept.filter((k) => k.name === workspace).map((k) => {
    try {
      return `== ${k.who}\n${execFileSync('git', ['-c', 'safe.directory=*', '-C', k.path, 'log', '--all', '-m', '--date=iso-strict', '--format=%h %cd %cn | %s | parents %p', '--name-status', '--', ...paths], { encoding: 'utf8', maxBuffer: 32 << 20 })}`;
    } catch (e) {
      return `== ${k.who}: ${(e as Error).message}`;
    }
  });
  writeFileSync(join(OUT, 'evidence', as), text.join('\n'));
}

/** One act by one person, noted. */
async function act(b: Body, what: string, args: Record<string, unknown> = {}): Promise<Said> {
  b.busy = true;
  const before = b.host;
  const comments = what === 'bin' ? watch.commentsOn(kept) : null;
  try {
    const s = await call<Said>(b.socket, '/act', { act: what, args }, 240_000).catch((e: Error): Said => ({ ok: false, ms: 0, said: `the browser did not answer: ${e.message}` }));
    // Typed into a page whose host was gone under it: no one's fault where it is nowhere.
    if (s.wrote && !b.browser && b.host !== before) Object.assign(s, { unsure: [...(s.unsure ?? []), ...s.wrote], wrote: [] });
    watch.did(b.p.name, what, s, comments?.get(s.path ?? '') ?? []);
    log(b.p.name, `${what}${s.nothing ? ': nothing to do' : s.ok ? '' : ': FAILED'}`, { ms: s.ms, said: s.said, path: s.path, wrote: s.wrote, removed: s.removed, args: Object.keys(args).length ? args : undefined });
    if (what === 'join' && s.ok) await slowJoin(b.p.name, 'by a link', s.ms);
    // While their device was well throughout: a page whose host was stopped under it is not expected to do as told.
    if (!s.ok && (b.running || b.browser) && b.host === before && !b.asleep) await found('act-failed', b.p.name, `${what}: ${s.said ?? ''}`, { args });
    return s;
  } finally {
    b.busy = false;
  }
}
/** A join is done in seconds, or something stood still: how often, and how long, is what a field report cannot say. */
async function slowJoin(who: string, what: string, ms: number): Promise<void> {
  log(who, 'joined', { ms, said: `${what}, in ${Math.round(ms / 100) / 10} s` });
  watch.joined(who, what, ms);
  if (ms > 20_000) await found('slow-join', who, `joining ${what} took ${Math.round(ms / 1000)} s`, { ms });
}
/** An act the sim cannot go on without. */
async function must(b: Body, what: string, args: Record<string, unknown> = {}): Promise<Said> {
  const s = await act(b, what, args);
  if (!s.ok) throw new Error(`setting up, ${b.p.name} could not ${what}: ${s.said}`);
  return s;
}

/** A device's workspaces: their names and folders. */
async function foldersOf(b: Body): Promise<Kept[]> {
  const list = await ask<{ workspaces?: { name: string; path: string }[] } | { name: string; path: string }[]>(b.machine, 'GET', '/hub/api/workspaces');
  return (Array.isArray(list) ? list : (list.workspaces ?? [])).map((w) => ({ who: b.p.name, name: w.name, path: w.path }));
}
const kept: Kept[] = [];

/**
 * A device brought into the world, called by its person's name in it (Ana’s second is Ana2); its page the
 * desktop app's (`app`); or no Kuraa on it, a browser alone at the server's own page (`browser`).
 */
async function arrive(p: Person, how: 'web' | 'app' | 'browser' = 'web'): Promise<Body> {
  const b = new Body(p, 100 + day * 10 + bodies.length);
  b.machine = net.behind(p.name, networks[p.home]!, p.line);
  // A device of a name there was before begins with nothing, as any new one.
  rmSync(join(SIM, p.name), { recursive: true, force: true });
  inHome(p.name);
  bodies.push(b);
  if (how === 'browser') {
    b.browser = true;
    await node(b.machine, 'forward', 'dev/people/beside.ts', ['forward', String(WEB_PORT), SERVER]).waitFor(/ready/, 30_000);
  } else await startHost(b);
  await startHands(b, how === 'app');
  log(p.name, 'arrives', { said: `${p.engine}, ${p.size}, on ${b.at}` });
  return b;
}
/** And taken out of it: its programs ended, its copies no longer counted. */
async function depart(b: Body): Promise<void> {
  // No longer looked at, before its page closes.
  bodies.splice(bodies.indexOf(b), 1);
  await b.hands?.stop(5_000);
  await b.host?.stop(15_000);
  net.unplugForGood(b.machine);
  for (let i = kept.length - 1; i >= 0; i--) if (kept[i]!.who === b.p.name) kept.splice(i, 1);
  log(b.p.name, 'departs');
}
/** What is where, asked again of every device: after someone joined, left or was taken out. */
async function recount(): Promise<void> {
  for (const b of bodies.filter((x) => x.running)) {
    const now = (await foldersOf(b)).filter((k) => !b.out.has(k.name));
    for (let i = kept.length - 1; i >= 0; i--) if (kept[i]!.who === b.p.name) kept.splice(i, 1);
    kept.push(...now);
  }
}

let serverAt!: Machine;
let server: Run | null = null;
async function startServer(): Promise<void> {
  if (server && server.code === undefined) return;
  server = node(serverAt, 'server', 'apps/kuraa/src/main.ts', ['--public-address', SERVER, ...BOOTSTRAP,
    '--web-domain', 'localhost', '--behind-proxy', '--trust-proxy', '11.0.0.0/8', '--web-host', '0.0.0.0', '--web-port', String(WEB_PORT), '--name', 'Field server', '--static', join(ROOT, 'apps/web/dist'),
    '--accounts', '--mail-from', 'server@sim.invalid'], { KURAA_SMTP: 'smtp://127.0.0.1:2525' });
  if (!(await server.waitFor(/bring a workspace here/, 120_000))) throw new Error(`the server did not start: ${server.lines.slice(-3).join(' / ')}`);
}

/** One episode: something that happens to a workspace's people now and then, and what must come of it (episodes.ts). */
const stage: Stage = {
  r,
  token: TOKEN,
  body: (name) => bodies.find((b) => b.p.name === name) ?? null,
  arrive,
  depart,
  recount,
  act,
  must,
  attempt: async (b, what, args = {}) => {
    const s = await call<Said>(b.socket, '/act', { act: what, args }, 240_000);
    log(b.p.name, `${what} (${s.ok ? 'done' : 'refused'})`, { said: s.said });
    return s;
  },
  go: async (b, place) => {
    if (b.at === place) return;
    b.at = place;
    net.move(b.machine, networks[place]!, b.p.line);
    b.wellSince = Date.now();
    log(b.p.name, 'goes', { said: `to ${place}` });
    await sleep(10_000);
  },
  found: (kind, who, what, more) => found(kind, who, what, more),
  say: (what, said) => log('episode', what, { said }),
  server: {
    command: async (...args) => {
      const run = node(serverAt, args[0]!, 'apps/kuraa/src/main.ts', args);
      return { run, lines: run.lines };
    },
    stop: async () => server?.stop(20_000),
    crash: async () => {
      server?.signal('SIGKILL');
      await server?.exited(5_000);
    },
    start: startServer,
  },
  passcode: async (email) => {
    for (let i = 0; i < 60; i++) {
      const letters = readdirSync(MAIL).filter((f) => f.includes(email)).sort();
      const code = letters.length && /\b(\d{3}) ?(\d{3})\b/.exec(readFileSync(join(MAIL, letters.at(-1)!), 'utf8').replace(/=\n/g, '').split('\n\n').slice(1).join('\n'));
      if (code) return code[1]! + code[2]!;
      await sleep(1_000);
    }
    throw new Error(`no passcode was mailed to ${email} within a minute`);
  },
  agree: async (seconds) => {
    const t0 = Date.now();
    let differs = watch.differs(kept);
    while (differs.length && Date.now() - t0 < seconds * 1000) {
      await sleep(3_000);
      differs = watch.differs(kept);
    }
    return differs;
  },
  holds: (who, mark) => watch.holds(kept.filter((k) => k.who === who), mark) || watch.holds(everyCopyOf(who), mark),
};
/** Every copy on a person's device, those of workspaces they are out of too. */
const everyCopyOf = (who: string): Kept[] => [{ who, name: '*', path: join(SIM, who, 'Workspaces') }];
let next = 0;
async function episode(): Promise<void> {
  const e = episodes[next++ % episodes.length]!;
  phase = `episode: ${e.name}`;
  log('episode', `▶ ${e.name}`, { said: e.about });
  try {
    await e.play(stage);
    log('episode', `◀ ${e.name}`);
    watch.played(day, e.name, true);
  } catch (err) {
    watch.played(day, e.name, false);
    await found('episode-broken', 'episode', `${e.name} could not go on: ${(err as Error).message.split('\n')[0]}`);
    await e.clear?.(stage).catch((x: Error) => log('episode', 'and could not be cleared away', { said: x.message }));
  }
  await recount().catch(() => undefined);
}

async function setUp(): Promise<void> {
  mkdirSync(join(OUT, 'logs'), { recursive: true });
  const dht = net.publicMachine('dht', DHT.map((d) => d.split(':')[0]!));
  inHome('dht');
  const nodes = node(dht, 'dht', 'dev/netsim/dht.ts', DHT);
  if (!(await nodes.waitFor(/^dht ready/, 60_000))) throw new Error(`the DHT did not start: ${nodes.lines.slice(-3).join(' / ')}`);
  const carrier = net.router('r-carrier', 'home', '11.0.1.9', '100.64.1');
  networks['ana-home'] = net.router('r-ana', 'home', '11.0.1.1', '192.168.1');
  networks['ben-home'] = net.router('r-ben', 'home', '100.64.1.20', '192.168.2', carrier);
  networks.hotspot = net.router('r-hotspot', 'random', '11.0.1.3', '192.168.3');
  networks.cafe = net.router('r-cafe', 'no-udp', '11.0.1.4', '192.168.4');
  for (const b of bodies) {
    b.machine = net.behind(b.p.name, networks[b.p.home]!, b.p.line);
    inHome(b.p.name);
  }
  serverAt = net.publicMachine('server', [SERVER]);
  inHome('server');
  await node(serverAt, 'mail', 'dev/people/beside.ts', ['mail', MAIL]).waitFor(/ready/, 30_000);
  await Promise.all([startServer(), ...bodies.map(async (b) => {
    await startHost(b);
    await startHands(b);
  })]);

  const [ana, ben, carla] = bodies as [Body, Body, Body];
  for (const b of bodies) await must(b, 'begin', { token: TOKEN, called: b.p.name });
  const share = async (from: Body, name: string, to: Body[]) => {
    await must(from, 'makeWorkspace', { called: name });
    await must(from, 'newDocument', { titled: `Read me first, ${name}` });
    const { made } = await must(from, 'invite', { server: true });
    const t0 = Date.now();
    const joining = node(serverAt, 'join', 'apps/kuraa/src/main.ts', ['join', made!]);
    if ((await joining.exited(240_000)) !== 0) throw new Error(`the server did not join ${name}: ${joining.lines.slice(-3).join(' / ')}`);
    await slowJoin('server', name, Date.now() - t0);
    for (const t of to) {
      const link = (await must(from, 'invite')).made!;
      await must(t, 'join', { link });
    }
  };
  await share(ana, 'Harbour book', [ben, carla]);
  await share(ben, 'Grant proposal', [carla]);
  for (const b of bodies) kept.push(...(await foldersOf(b)));
  log('world', 'set up', { said: kept.map((k) => `${k.who}: ${k.name}`).join(', ') });
}

/** The lines a person takes: their next act, by habit. */
function habit(b: Body): string {
  const h = Object.entries(b.p.habits);
  let at = b.r() * h.reduce((n, [, w]) => n + w, 0);
  for (const [what, w] of h) if ((at -= w) < 0) return what;
  return h[0]![0];
}

/** A person living their day, until it ends. */
async function live(b: Body, until: number): Promise<void> {
  await sleep(between(b.r, 0, 5_000));
  while (Date.now() < until) {
    if (b.taken || b.asleep || b.down || !b.running) {
      await sleep(1_000);
      continue;
    }
    const told = b.told.shift();
    if (told) await act(b, told.act, told.args);
    else await act(b, habit(b));
    // In bursts, with a cup of tea now and then.
    await sleep(b.r() < 0.12 ? between(b.r, 20_000, 60_000) : between(b.r, 1_000, 9_000));
  }
}

/** What befalls a device, and its end. */
async function befall(b: Body, what: Mishap, ms: number): Promise<void> {
  if (b.taken || !b.running || b.asleep || !b.plugged) return;
  log(b.p.name, `— ${what}, for ${Math.round(ms / 1000)} s`);
  if (what === 'lid') {
    b.asleep = true;
    b.hands?.signal('SIGSTOP');
    b.host?.signal('SIGSTOP');
    net.plug(b.machine, false);
    await sleep(ms);
    net.plug(b.machine, true);
    b.host?.signal('SIGCONT');
    b.hands?.signal('SIGCONT');
    b.asleep = false;
  } else if (what === 'offline') {
    net.plug(b.machine, false);
    b.plugged = false;
    await sleep(ms);
    net.plug(b.machine, true);
    b.plugged = true;
  } else if (what === 'travel') {
    b.at = b.at === b.p.home ? b.p.away : b.p.home;
    net.move(b.machine, networks[b.at]!, b.p.line);
  } else {
    const host = b.host!;
    // Not running from here on: what its page cannot do meanwhile is no fault of the page's.
    b.host = null;
    b.down = true;
    if (what === 'crash') {
      watch.crashed(b.p.name);
      host.signal('SIGKILL');
      await host.exited(5_000);
    } else {
      // Quit as an app is: its window first, once what its person was doing in it is done.
      while (b.busy) await sleep(200);
      await call(b.socket, '/act', { act: 'closeApp', args: {} }, 30_000).catch(() => undefined);
      await host.stop(20_000);
    }
    while (b.busy) await sleep(200);
    await sleep(ms);
    await startHost(b);
    // Opened first: an act of theirs after this waits its turn behind it.
    b.down = false;
    await act(b, 'openApp');
  }
  b.wellSince = Date.now();
  log(b.p.name, `— ${what} over`, { said: `on ${b.at}` });
}

/** A look at each page and each host as the day goes. */
async function look(): Promise<void> {
  if (server && server.code !== undefined && !phase.includes('server-down')) {
    await found('host-died', 'server', `the server exited by itself (${server.code ?? 'a signal'}): ${server.lines.slice(-3).join(' / ')}`);
    await startServer().catch((e: Error) => log('server', 'does not start', { said: e.message }));
  }
  for (const b of bodies) {
    // A host that ended with nobody ending it.
    if (b.host && b.host.code !== undefined && b.host.code !== 0) {
      await found('host-died', b.p.name, `its host exited by itself (${b.host.code ?? 'a signal'}): ${b.host.lines.slice(-3).join(' / ')}`);
      await startHost(b).catch((e: Error) => log(b.p.name, 'its host does not start', { said: e.message }));
    }
    if (b.asleep || !b.hands) continue;
    // Its browser gone (out of memory, most likely): the sim's own trouble, said, and another opened.
    if (b.hands.code !== undefined && !phase.startsWith('episode')) {
      await found('browser-died', b.p.name, `its browser's program ended: ${b.hands.lines.slice(-3).join(' / ')}`);
      await startHands(b).then(() => act(b, 'openApp')).catch((e: Error) => log(b.p.name, 'its browser does not start', { said: e.message }));
      continue;
    }
    const g = await call<Parameters<Watch['glanced']>[1]>(b.socket, '/glance', {}, 15_000).catch((e: Error) => {
      // A look that fails is a page not watched: said, once for each way it fails.
      // (Not one that met the page as it loaded again: the next look, in seconds, sees it.)
      if (b.hands?.code === undefined && !b.asleep && bodies.includes(b) && !/Execution context was destroyed/.test(e.message)) void found('not-watched', b.p.name, e.message.slice(0, 300));
      return null;
    });
    if (g) for (const f of watch.glanced(b.p.name, g, kept, b.well ? Date.now() - b.wellSince : 0)) await found(f.kind, b.p.name, f.what, f.more);
    for (const f of watch.hostSaid(b.p.name, b.host?.lines ?? [], b.host)) await found(f.kind, b.p.name, f.what);
  }
  for (const f of watch.twice(kept)) await found(f.kind, f.who, f.what, f.more);
  for (const f of watch.kept(kept, (who) => body(who).running && !body(who).asleep)) await found(f.kind, f.who, f.what, f.more);
}
let looking = true;
async function lookOut(): Promise<void> {
  while (looking) {
    if (phase !== 'setting up') await look().catch((e: Error) => log('world', 'could not look', { said: e.message }));
    await sleep(5_000);
  }
}

/** Evening: everyone puts down what they do, every device on and on a network; soon all have the same, and nothing is lost. */
async function evening(): Promise<void> {
  phase = 'evening';
  const t0 = Date.now();
  let differs: string[] = [];
  // Two minutes for a poor line and a device just back, and the same twice, seconds apart: settled, not passing through.
  let same = 0;
  while (Date.now() - t0 < 180_000 && same < 2) {
    await sleep(4_000);
    differs = watch.differs(kept);
    same = differs.length ? 0 : same + 1;
  }
  log('world', same >= 2 ? `all devices agree, ${Math.round((Date.now() - t0) / 1000)} s after the last act` : 'the devices do not agree', { said: differs.join('; ') });
  watch.agreed(day, same >= 2 ? (Date.now() - t0) / 1000 : null);
  if (differs.length) await found('devices-differ', 'world', `three minutes after the last act: ${differs.slice(0, 6).join('; ')}`, { differs });
  for (const f of watch.reckon(kept)) await found(f.kind, f.who, f.what, f.more);
  // What is in the files is found by a search, on someone's page.
  const m = watch.someMark(r, kept);
  const b = m && body(m.who);
  if (b && b.well && !b.taken) {
    await act(b, 'switchWorkspace', { to: m.workspace });
    await act(b, 'search', { word: m.mark });
  }
  watch.report({ seed: SEED, day, until: new Date(END).toISOString(), bodies: bodies.map((x) => `${x.p.name} (${x.p.engine}, ${x.p.size}) on ${x.at}`) });
}

async function days(): Promise<void> {
  if (values.only) {
    const named = values.only === 'episodes' ? episodes.map((e) => e.name) : values.only.split(',');
    for (const name of named) {
      next = episodes.findIndex((e) => e.name === name);
      if (next < 0) throw new Error(`no episode ${name}: ${episodes.map((e) => e.name).join(', ')}`);
      await episode();
    }
    await evening();
    return;
  }
  while (Date.now() < END) {
    day++;
    phase = 'day';
    log('world', `day ${day}`);
    const until = Date.now() + DAY_MS;
    const mishaps = bodies.flatMap((b) => (Object.entries(b.p.mishaps) as [Mishap, number][]).filter(([, chance]) => r() < chance).map(([what]) => ({ b, what, at: between(r, 0.05, 0.75) * DAY_MS, ms: between(r, 0.03, 0.2) * DAY_MS })));
    // One thing at a time for each device, in the order they fall.
    const falls = bodies.map(async (b) => {
      const t0 = Date.now();
      for (const m of mishaps.filter((x) => x.b === b).sort((x, y) => x.at - y.at)) {
        await sleep(Math.max(0, m.at - (Date.now() - t0)));
        if (Date.now() < until - 10_000) await befall(b, m.what, Math.min(m.ms, until - Date.now()));
      }
    });
    await Promise.all([...falls, ...bodies.map((b) => live(b, until))]);
    await evening();
    if (Date.now() < END) await episode();
  }
}

/** What someone outside asks (people.mjs). */
function control(): void {
  const path = join(SIM, 'world.sock');
  const does: Record<string, (a: Record<string, unknown>) => Promise<unknown>> = {
    status: async () => ({ phase, day, until: new Date(END).toISOString(), people: bodies.map((b) => ({ name: b.p.name, at: b.at, running: b.running, asleep: b.asleep, plugged: b.plugged, taken: b.taken, busy: b.busy })), ...watch.summary() }),
    take: async (a) => ((body(String(a.who)).taken = true), { taken: a.who }),
    give: async (a) => ((body(String(a.who)).taken = false), { given: a.who }),
    look: async (a) => ({ ...(await call<object>(body(String(a.who)).socket, '/shot', { as: `look-${String(a.who)}` }, 25_000)), ...(await call<object>(body(String(a.who)).socket, '/glance', {}, 15_000)) }),
    do: async (a) => act(body(String(a.who)), String(a.act), (a.args as Record<string, unknown>) ?? {}),
    // Beats for one or several people, done in their turn by the script.
    tell: async (a) => {
      for (const beat of a.beats as Beat[]) body(beat.who).told.push(beat);
      return { told: (a.beats as Beat[]).length };
    },
    befall: async (a) => (void befall(body(String(a.who)), a.what as Mishap, Number(a.s ?? 30) * 1000), { begun: a.what }),
    // A fault made on purpose, to see that the watch sees it.
    plant: async (a) => watch.plant(String(a.what), kept),
    // The next episode, or one by name, now: only between days would it not meet what the script does.
    episode: async (a) => {
      const i = a.name ? episodes.findIndex((e) => e.name === a.name) : next;
      if (i < 0) throw new Error(`one of: ${episodes.map((e) => e.name).join(', ')}`);
      next = i;
      await episode();
      return watch.summary();
    },
    evening: async () => (await evening(), watch.summary()),
  };
  rmSync(path, { force: true });
  createServer((req, res) => {
    let text = '';
    req.on('data', (c: Buffer) => (text += c.toString()));
    req.on('end', () => {
      const fn = does[req.url!.slice(1)];
      if (!fn) return void res.writeHead(404).end(JSON.stringify({ error: `one of: ${Object.keys(does).join(', ')}` }));
      void fn(text ? (JSON.parse(text) as Record<string, unknown>) : {}).then((v) => res.end(JSON.stringify(v, null, 1)), (e: Error) => res.writeHead(500).end(JSON.stringify({ error: e.message })));
    });
  }).listen(path);
}

async function end(code: number): Promise<never> {
  looking = false;
  phase = 'ending';
  await stopAll();
  net.destroy();
  process.exit(code);
}
process.once('SIGTERM', () => void end(130));
process.once('SIGINT', () => void end(130));

control();
try {
  await setUp();
  void lookOut();
  await days();
  log('world', 'the run is over');
  await end(0);
} catch (e) {
  log('world', 'the run ended early', { said: (e as Error).stack });
  await evidence('ended').catch(() => []);
  await end(1);
}
