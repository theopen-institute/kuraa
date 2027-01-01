// The people sim (dev/people): a dozen people (cast.ts), each at devices of their own running Kuraa's host, on networks of
// their own (dev/netsim's), using it through its page (hands.ts, acts.ts) for as long as asked. A few are on at once, by
// turns, the others' devices off. A day of theirs is some minutes: they write, move and comment, their devices sleep,
// travel, lose the network and crash, people come and go (comings.ts); then all is quiet, and what must be true then is
// looked at (watch.ts): each evening of those who are on, and every few days of everyone, called in by turns. What is
// wrong goes to findings.jsonl, with pictures; report.md is made again each evening. Someone outside may take a person
// over, tell them what to do next, or look (people.mjs).
//
//   node --import tsx dev/people/world.ts [--hours 8] [--day 20] [--seed N] [--at-once 5] [--meet 3] [--only episodes|comings]
//     --at-once   how many devices are on together: each takes 0.8 to 1 GB
//     --meet      everyone called in every so many days
//     --only      no days between: each episode, or each coming and going, once (or those named, a,b), then the end
import { execFile, execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { basename, join, resolve as resolvePath } from 'node:path';
import { parseArgs } from 'node:util';
import { Net, type Machine, type Router } from '../netsim/net.js';
import { runIn, stopAll, type Run } from '../netsim/proc.js';
import { people, servers as places, workspaces, type Mishap, type Person, type Server, type Shared } from './cast.js';
import { comings } from './comings.js';
import { episodes, type Episode, type Stage } from './episodes.js';
import { Watch, type Kept } from './watch.js';
import { between, pick, rngOf } from './words.js';

const { values } = parseArgs({ options: { older: { type: 'string' }, hours: { type: 'string', default: '8' }, day: { type: 'string', default: '20' }, seed: { type: 'string', default: '1' }, only: { type: 'string' }, 'at-once': { type: 'string', default: '5' }, meet: { type: 'string', default: '3' } } });
const SEED = Number(values.seed);
const DAY_MS = Number(values.day) * 60_000;
const END = Date.now() + Number(values.hours) * 3_600_000;
const AT_ONCE = Number(values['at-once']);
const MEET = Number(values.meet);
/** A released Kuraa, unpacked (people.mjs, --older): what everyone is on at first, until the day they update. */
const OLDER = values.older;
const DAYS = Math.max(1, Math.floor((Number(values.hours) * 60) / Number(values.day)));
const OUT = '/out';
const SIM = '/sim';
const ROOT = process.cwd();
const TOKEN = 'people-token';
const PORT = 4321;
/** The server's web side: accounts, and the app for whoever has a browser alone. */
const WEB_PORT = 4323;
const MAIL = join(SIM, 'mail');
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
  workspace?: string;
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
  /** How often it has slept: an act a sleep cut in two is no one's fault. */
  sleeps = 0;
  /** Taken over from outside: the script leaves them be. */
  taken = false;
  /** How many acts they are asked for and have not done. */
  doing = 0;
  /** How many things need them where they are: no turn of others sends them off meanwhile. */
  held = 0;
  /** Something is befalling it (`befall`). */
  befalling = false;
  /** In the middle of something that takes several acts: none of their own between. */
  led = false;
  /** Its programs ended until its person's next turn. */
  off = true;
  /** There is Kuraa on it, set up. */
  known = false;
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
  /** Whose device it is. */
  get person() {
    return this.p.person ?? this.p.name;
  }
  get busy() {
    return this.doing > 0;
  }
  /** The workspaces they are in, by what has been shared with them here. */
  readonly in = new Set<string>();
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
/** Whose each device is or was, those gone from the world too. */
const owners = new Map(people.map((p) => [p.name, p.person ?? p.name]));
const watch = new Watch(OUT, (who) => owners.get(who) ?? who);
/** On now: for their turn. */
const on = () => bodies.filter((b) => !b.off);
const devicesOf = (person: string) => bodies.filter((b) => b.person === person);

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
  runIn(m.ns, `${m.name} ${label}`, 'unshare', ['--uts', 'sh', '-c', 'hostname "$0" && exec "$@"', m.name, 'node', ...(script.endsWith('.ts') ? ['--import', 'tsx'] : []), resolvePath(ROOT, script), ...args], { env: { HOME: join(SIM, m.name), KURAA_TOKEN: TOKEN, KURAA_CATALOGUE_URL: 'off', ...env }, log: join(OUT, 'logs', `${m.name}-${label}-${++started}.log`), cwd: ROOT });

/** On which day each device and server updates, by its name: in the first two thirds of the run. Whoever comes later has the new one. */
const updates = new Map<string, number>();
const updated = new Set<string>();
/**
 * Kuraa started on a computer, as its host or as a server: the release it is still on, or this checkout's from the first
 * time it starts on the day it updates or after, as an app put in place is run at its next start.
 */
function kuraa(m: Machine, label: string, role: 'host' | 'server', args: string[], env: Record<string, string> = {}): Run {
  const on = OLDER ? updates.get(m.name) : undefined;
  if (OLDER && on !== undefined && day < on) return node(m, label, join(OLDER, 'kuraa-host.mjs'), [...(role === 'server' ? ['server'] : []), ...args], env);
  if (on !== undefined && label === role && !updated.has(m.name)) {
    updated.add(m.name);
    log(m.name, 'is updated', { said: `from ${basename(OLDER!)}` });
  }
  return node(m, label, role === 'server' ? 'apps/kuraa/src/main.ts' : 'apps/kuraa/src/host-cli.ts', args, env);
}
/** The page a computer's Kuraa serves: its own version's. */
const page = (name: string) => (OLDER && day < (updates.get(name) ?? 0) ? join(OLDER, 'web') : join(ROOT, 'apps/web/dist'));

async function startHost(b: Body): Promise<void> {
  b.host = kuraa(b.machine, 'host', 'host', ['--workspaces', join(SIM, b.p.name, 'Workspaces'), '--port', String(PORT), '--static', page(b.p.name), ...BOOTSTRAP]);
  if (!(await b.host.waitFor(/ready:|open:/, 120_000))) throw new Error(`${b.p.name}'s host did not start: ${b.host.lines.slice(-4).join(' / ')}`);
  b.wellSince = Date.now();
}
/** Each browser its own numbers: two with the same would type the same marks. */
let handed = 0;
async function startHands(b: Body, app = false): Promise<void> {
  const hands = node(b.machine, 'hands', 'dev/people/hands.ts', [b.p.name, b.socket, b.browser ? `http://localhost:${WEB_PORT}` : `http://127.0.0.1:${PORT}`, b.p.engine, b.p.size, join(OUT, 'evidence'), String(SEED * 10_000 + ++handed), join(SIM, b.p.name, 'browser'), ...(app ? [TOKEN] : [])]);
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
/**
 * The computer all this runs on slept, or had no time for it: the clock went on and nobody did. Everyone starts afresh from
 * there, and what is found within a few minutes says so, as it may be no more than that.
 */
let stood: { at: number; ms: number } | null = null;
let ticked = Date.now();
setInterval(() => {
  const gap = Date.now() - ticked - 2_000;
  ticked = Date.now();
  if (gap < 10_000) return;
  stood = { at: ticked, ms: gap };
  for (const b of bodies) b.wellSince = ticked;
  log('world', 'all stood still', { said: `for ${Math.round(gap / 1000)} s: the computer this runs on slept, or was busy` });
}, 2_000).unref();

async function found(kind: string, who: string, what: string, more: Record<string, unknown> = {}): Promise<void> {
  if (phase === 'ending') return;
  if (stood && Date.now() - stood.at < 180_000) what = `(just after all stood still for ${Math.round(stood.ms / 1000)} s) ${what}`;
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
  b.doing++;
  const before = b.host;
  const slept = b.sleeps;
  const comments = what === 'bin' ? watch.commentsOn(kept) : null;
  try {
    const s = await call<Said>(b.socket, '/act', { act: what, args: withTheirs(b, args) }, 240_000).catch((e: Error): Said => ({ ok: false, ms: 0, said: `the browser did not answer: ${e.message}` }));
    // Typed into a page whose host was gone under it: no one's fault where it is nowhere.
    if (s.wrote && !b.browser && b.host !== before) Object.assign(s, { unsure: [...(s.unsure ?? []), ...s.wrote], wrote: [] });
    watch.did(b.p.name, what, s, comments?.get(s.path ?? '') ?? []);
    log(b.p.name, `${what}${s.nothing ? ': nothing to do' : s.ok ? '' : ': FAILED'}`, { ms: s.ms, said: s.said, path: s.path, wrote: s.wrote, removed: s.removed, args: Object.keys(args).length ? args : undefined });
    if (what === 'join' && s.ok) await slowJoin(b.p.name, 'by a link', s.ms);
    // While their device was well throughout: a page whose host was stopped under it is not expected to do as told.
    if (!s.ok && (b.running || b.browser) && b.host === before && b.sleeps === slept) await found('act-failed', b.p.name, `${what}: ${s.said ?? ''}`, { args });
    return s;
  } finally {
    b.doing--;
  }
}
/** What their own hands know without being told: where they may only read, and where they are out. */
const withTheirs = (b: Body, args: Record<string, unknown>) => ({ reads: workspaces.filter((w) => w.reads?.includes(b.person)).map((w) => w.name), not: [...b.out], ...args });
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
  return (Array.isArray(list) ? list : (list.workspaces ?? [])).map((w) => ({ who: b.p.name, person: b.person, name: w.name, path: w.path }));
}
const kept: Kept[] = [];
/** The copies on devices that are on, and on those that are off. */
const present = () => kept.filter((k) => bodies.some((b) => b.p.name === k.who && !b.off));
const away = () => kept.filter((k) => !bodies.some((b) => b.p.name === k.who && !b.off));

/**
 * A device brought into the world, called by its person's name in it (Ana’s second is Ana2); its page the
 * desktop app's (`app`); or no Kuraa on it, a browser alone at the server's own page (`browser`).
 */
async function arrive(p: Person, how: 'web' | 'app' | 'browser' = 'web'): Promise<Body> {
  const b = new Body(p, 100 + day * 10 + bodies.length);
  owners.set(p.name, b.person);
  b.machine = net.behind(p.name, networks[p.home]!, p.line);
  // A device of a name there was before begins with nothing, as any new one.
  rmSync(join(SIM, p.name), { recursive: true, force: true });
  inHome(p.name);
  // An episode's: it stays on until it departs.
  Object.assign(b, { off: false, held: 1 });
  bodies.push(b);
  if (how === 'browser') {
    b.browser = true;
    await node(b.machine, 'forward', 'dev/people/beside.ts', ['forward', String(WEB_PORT), places.find((x) => x.web)!.address]).waitFor(/ready/, 30_000);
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
async function recount(one?: Body): Promise<void> {
  for (const b of one ? [one] : bodies.filter((x) => x.running && !x.browser && (x.known || !people.includes(x.p)))) {
    const now = (await foldersOf(b)).filter((k) => !b.out.has(k.name));
    for (let i = kept.length - 1; i >= 0; i--) if (kept[i]!.who === b.p.name) kept.splice(i, 1);
    kept.push(...now);
  }
}

/** A server: a machine of its own on the internet, and Kuraa's server on it. */
class Place {
  machine!: Machine;
  run: Run | null = null;
  /** Stopped, or off the network, on purpose. */
  away = false;
  constructor(readonly s: Server) {}
  get name() {
    return this.s.name;
  }
  async start(): Promise<void> {
    if (this.run && this.run.code === undefined) return;
    const web = this.s.web ? ['--name', this.s.label, '--web-domain', 'localhost', '--behind-proxy', '--trust-proxy', '11.0.0.0/8', '--web-host', '0.0.0.0', '--web-port', String(WEB_PORT), '--static', page(this.name), '--accounts', '--mail-from', 'server@sim.invalid'] : [];
    this.run = kuraa(this.machine, 'server', 'server', ['--public-address', this.s.address, ...BOOTSTRAP, ...web], { KURAA_SMTP: 'smtp://127.0.0.1:2525' });
    if (!(await this.run.waitFor(/bring a workspace here/, 120_000))) throw new Error(`${this.s.label} did not start: ${this.run.lines.slice(-3).join(' / ')}`);
    this.away = false;
  }
  async stop(): Promise<void> {
    this.away = true;
    await this.run?.stop(20_000);
  }
  async crash(): Promise<void> {
    this.away = true;
    this.run?.signal('SIGKILL');
    await this.run?.exited(5_000);
  }
  plug(yes: boolean): void {
    this.away = !yes;
    net.plug(this.machine, yes);
  }
  async command(...args: string[]): Promise<{ run: Run; lines: string[] }> {
    const run = kuraa(this.machine, args[0]!, 'server', args);
    return { run, lines: run.lines };
  }
  /** A workspace brought to it, by the link its person made. */
  async join(link: string, name: string): Promise<void> {
    const t0 = Date.now();
    const { run, lines } = await this.command('join', link);
    if ((await run.exited(240_000)) !== 0) throw new Error(`${this.s.label} did not join ${name}: ${lines.slice(-3).join(' / ')}`);
    await slowJoin(this.name, name, Date.now() - t0);
  }
}
const servers = places.map((s) => new Place(s));

/**
 * More memory than a Kuraa with these few documents has a use for. One that takes it is stopped and said, before it has
 * all there is: in the night of 31 December two did within seconds of starting (1151), and everything here stood still,
 * the computer it ran on too.
 */
const RUNAWAY_MB = 1_500;
setInterval(() => {
  const runs = [...servers.map((s) => ({ who: s.name, run: s.run })), ...bodies.map((b) => ({ who: b.p.name, run: b.host }))];
  for (const { who, run } of runs) {
    if (!run?.pid || run.code !== undefined) continue;
    let mb: number;
    try {
      mb = Math.round(Number(/^VmRSS:\s+(\d+)/m.exec(readFileSync(`/proc/${run.pid}/status`, 'utf8'))?.[1] ?? 0) / 1024);
    } catch {
      continue; // Ended just now.
    }
    if (mb < RUNAWAY_MB) continue;
    run.signal('SIGKILL');
    void found('memory', who, `its Kuraa had ${mb} MB and was stopped: ${run.lines.slice(-3).join(' / ')}`);
  }
}, 1_000).unref();
if (OLDER) for (const name of [...bodies.map((b) => b.p.name), ...servers.map((s) => s.name)]) updates.set(name, 1 + Math.floor(rngOf(SEED * 77 + updates.size)() * Math.max(1, (DAYS * 2) / 3)));
const serverOf = (name: string) => servers.find((s) => s.name === name)!;

// Turns: whose devices are on. One change of them at a time.
let turning: Promise<unknown> = Promise.resolve();
function inTurn<T>(fn: () => Promise<T>): Promise<T> {
  const done = turning.then(fn);
  turning = done.catch(() => undefined);
  return done;
}
/** A person opens Kuraa on a device: the first time it is made theirs. */
async function comeOn(b: Body): Promise<void> {
  if (!b.off) return;
  b.held++;
  try {
    // Made with its program: no act is asked of it before it is there.
    await startHost(b);
    await startHands(b);
    b.off = false;
    b.down = false;
    log(b.p.name, 'comes on', { said: `on ${b.at}` });
    // Another device of someone's is made theirs by the words it shows (`second`), not by a name.
    if (!b.known && !b.p.person) {
      await must(b, 'begin', { token: TOKEN, called: b.p.name });
      b.known = true;
    } else if (b.known) {
      await act(b, 'openApp');
      await elsewhere(b);
      await recount(b);
    }
  } finally {
    b.held--;
  }
}
/** And closes it: its window, then all of it. */
async function goOff(b: Body): Promise<void> {
  if (b.off) return;
  // What befalls it now is over first: a lid shut answers nothing.
  while (b.befalling) await sleep(200);
  b.down = true;
  while (b.busy) await sleep(200);
  await call(b.socket, '/act', { act: 'closeApp', args: {} }, 30_000).catch(() => undefined);
  const { host, hands } = b;
  b.off = true;
  b.host = b.hands = null;
  await Promise.all([host?.stop(20_000), hands?.stop(5_000)]);
  log(b.p.name, 'goes off');
}
/** Not left at a workspace they are out of, where they have another. */
async function elsewhere(b: Body): Promise<void> {
  if (b.out.size && b.in.size) await act(b, 'switchWorkspace', { to: pick(b.r, [...b.in]) });
}
/** These on, others sent off as far as there must be room: `spare` for who an episode brings. `only`: no one else. */
async function seat(names: string[], spare = 0, only = false): Promise<void> {
  await inTurn(async () => {
    const want = names.map(body);
    const others = on().filter((b) => !want.includes(b) && !b.held && !b.taken);
    const over = only ? others.length : on().length + want.filter((b) => b.off).length + spare - AT_ONCE;
    await Promise.all(others.slice(0, Math.max(0, over)).map(goOff));
    await Promise.all(want.map(comeOn));
  });
  // Awake and on a network: what befell them before runs its course first.
  for (const b of names.map(body)) for (let i = 0; i < 600 && !b.well && !b.browser; i++) await sleep(500);
}
const byTurn = (bs: Body[], weight: (b: Body) => number): Body | undefined => {
  let at = r() * bs.reduce((n, b) => n + weight(b), 0);
  return bs.find((b) => (at -= weight(b)) < 0);
};
/** Those who might have a turn: set up, and in some workspace. */
const mayCome = () => bodies.filter((b) => b.off && b.known && b.in.size && !b.held);
/** As the day goes, one person closes Kuraa and another opens it. */
async function rota(until: number): Promise<void> {
  while (Date.now() < until - 60_000) {
    await sleep(Math.min(between(r, 0.08, 0.2) * DAY_MS, Math.max(0, until - 60_000 - Date.now())));
    if (Date.now() >= until - 60_000) return;
    await inTurn(async () => {
      const comes = byTurn(mayCome(), (b) => b.p.around ?? 1);
      if (!comes) return;
      if (on().length >= AT_ONCE) {
        const goes = byTurn(on().filter((b) => !b.held && !b.taken && !b.asleep), (b) => 1 / (b.p.around ?? 1));
        if (!goes) return;
        await goOff(goes);
      }
      await comeOn(comes);
    }).catch((e: Error) => found('turn-failed', 'world', e.message.split('\n')[0]!));
  }
}

/** Someone is in a workspace from now, with all their devices; or out of it. What they have of it then no longer counts. */
function isIn(person: string, workspace: string): void {
  for (const b of devicesOf(person)) {
    b.out.delete(workspace);
    b.in.add(workspace);
  }
  watch.readBy(workspace, null, new Set([...(watch.knows(workspace) ? watch.readersOf(workspace) : []), person]));
}
function isOut(person: string, workspace: string): void {
  for (const b of devicesOf(person)) {
    b.in.delete(workspace);
    b.out.add(workspace);
    for (let i = kept.length - 1; i >= 0; i--) if (kept[i]!.who === b.p.name && kept[i]!.name === workspace) kept.splice(i, 1);
  }
  const without = (folder: string | null) => {
    const now = watch.readersOf(workspace, folder);
    if (now.delete(person)) watch.readBy(workspace, folder, now);
  };
  without(null);
  for (const f of watch.foldersIn(workspace)) without(f);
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
    b.doing++;
    const s = await call<Said>(b.socket, '/act', { act: what, args: withTheirs(b, args) }, 240_000).finally(() => b.doing--);
    log(b.p.name, `${what} (${s.ok ? 'done' : 'refused'})`, { said: s.said });
    return s;
  },
  go,
  found: (kind, who, what, more) => found(kind, who, what, more),
  say: (what, said) => log('episode', what, { said }),
  server: serverOf('server'),
  serverOf,
  servers: servers as Stage['servers'],
  seat: (names, spare) => seat(names, spare),
  off: (b) => inTurn(() => goOff(b)),
  comeOn: (b) => seat([b.p.name]),
  isIn,
  isOut,
  readBy: (workspace, folder, who) => watch.readBy(workspace, folder, who),
  readersOf: (workspace, folder) => watch.readersOf(workspace, folder),
  bodies: () => bodies,
  slow: (place, shape) => net.shape(serverOf(place).machine, shape),
  devicesOf,
  workspaces,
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
    let differs = watch.differs(present());
    while (differs.length && Date.now() - t0 < seconds * 1000) {
      await sleep(3_000);
      differs = watch.differs(present());
    }
    return differs;
  },
  catchesUp: async (b, from, workspace, seconds) => {
    const t0 = Date.now();
    const copy = (x: Body) => kept.find((k) => k.who === x.p.name && k.name === workspace);
    for (;;) {
      await Promise.all([recount(b), recount(from)]);
      const [to, of] = [copy(b), copy(from)];
      const lacks = to && of ? watch.lacks(of, to, t0) : ['no copy of it'];
      if (!lacks.length || Date.now() - t0 > seconds * 1000) return lacks;
      await sleep(3_000);
    }
  },
  holds: (who, mark) => watch.holds(kept.filter((k) => k.who === who), mark) || watch.holds(everyCopyOf(who), mark),
};
/** Every copy on a person's device, those of workspaces they are out of too. */
const everyCopyOf = (who: string): Kept[] => [{ who, person: owners.get(who) ?? who, name: '*', path: join(SIM, who, 'Workspaces') }];
let next = 0;
let nextComing = 0;
/** Played through; one that broke off is a finding, and the world put right after it. */
async function play(e: Episode): Promise<void> {
  log('episode', `▶ ${e.name}`, { said: e.about });
  const held = new Set<Body>();
  try {
    if (e.needs) {
      // Held first: no turn sends them off, nor does anything more befall them.
      for (const n of e.needs) {
        held.add(body(n));
        body(n).held++;
      }
      await seat(e.needs, e.brings ?? 0);
    }
    await e.play(stage);
    log('episode', `◀ ${e.name}`);
    watch.played(day, e.name, true);
  } catch (err) {
    watch.played(day, e.name, false);
    await found('episode-broken', 'episode', `${e.name} could not go on: ${(err as Error).message.split('\n')[0]}`);
    await e.clear?.(stage).catch((x: Error) => log('episode', 'and could not be cleared away', { said: x.message }));
  } finally {
    for (const b of held) b.held--;
  }
  await recount().catch(() => undefined);
}
async function episode(): Promise<void> {
  const e = episodes[next++ % episodes.length]!;
  phase = `episode: ${e.name}`;
  await play(e);
}
/** Through the day, one after another: people coming and going, and what befalls servers (comings.ts). */
async function comeAndGo(until: number): Promise<void> {
  await sleep(between(r, 0.05, 0.15) * DAY_MS);
  while (Date.now() < until - 0.3 * DAY_MS) {
    await play(comings[nextComing++ % comings.length]!);
    await sleep(between(r, 0.05, 0.15) * DAY_MS);
  }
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
  await Promise.all(servers.map(async (s) => {
    s.machine = net.publicMachine(s.name, [s.s.address]);
    inHome(s.name);
    if (s.s.web) await node(s.machine, 'mail', 'dev/people/beside.ts', ['mail', MAIL]).waitFor(/ready/, 30_000);
    await s.start();
  }));

  for (const w of workspaces) await share(w);
  for (const b of bodies.filter((x) => x.p.person)) await second(b);
  await recount();
  log('world', 'set up', { said: kept.map((k) => `${k.who}: ${k.name}`).join(', ') });
}
/** A workspace made, brought to its servers, and its people let in by a link each. */
async function share(w: Shared): Promise<void> {
  await seat([w.by]);
  const by = body(w.by);
  by.held++;
  try {
    await must(by, 'makeWorkspace', { called: w.name, sealed: w.sealed });
    watch.readBy(w.name, null, w.sealed ? [] : w.servers);
    isIn(w.by, w.name);
    await must(by, 'newDocument', { titled: `Read me first, ${w.name}` });
    for (const s of w.servers) await serverOf(s).join((await must(by, 'invite', { in: w.name, server: true })).made!, w.name);
    for (const name of w.with) {
      await seat([w.by, name]);
      const reads = !!w.reads?.includes(name);
      const link = (await must(by, 'invite', { in: w.name, onlyRead: reads })).made!;
      await must(body(name), 'join', { link });
      isIn(name, w.name);
      if (reads) watch.mayOnlyRead(name, w.name);
      await recount(body(name));
    }
    if (w.quiet) {
      await must(by, 'sealPrivate', { in: w.name });
      await must(by, 'makeFolder', { in: w.name, folder: w.quiet.folder });
      await must(by, 'limitFolder', { in: w.name, folder: w.quiet.folder, to: w.quiet.readers });
      watch.readBy(w.name, w.quiet.folder, w.quiet.readers);
      await must(by, 'workIn', { in: w.name, folder: w.quiet.folder });
    }
  } finally {
    by.held--;
  }
}
/** Someone's other device made theirs, by the words it shows. */
async function second(b: Body): Promise<void> {
  const first = devicesOf(b.person).find((x) => x !== b)!;
  await seat([first.p.name, b.p.name]);
  const { made } = await must(b, 'showWords', { token: TOKEN });
  await must(first, 'letDeviceIn', { words: made });
  await must(b, 'signedIn', { called: `${b.person}’s phone`, workspaces: first.in.size });
  // A release before 0.39.9 let go of a workspace still being copied as it stopped (1140): waited for, so the device is not without one all along.
  if (OLDER) for (let i = 0; i < 60 && (await foldersOf(b)).length < first.in.size; i++) await sleep(1_000);
  b.known = true;
  for (const w of first.in) b.in.add(w);
}

/** The lines a person takes: their next act, by habit. */
function habit(b: Body): string {
  const h = Object.entries(b.p.habits);
  if (quietOf(b)) h.push(['workIn', 3]);
  let at = b.r() * h.reduce((n, [, w]) => n + w, 0);
  for (const [what, w] of h) if ((at -= w) < 0) return what;
  return h[0]![0];
}

/** A folder few read that they do, of a workspace they are in. */
const quietOf = (b: Body): { in: string; folder: string } | null => {
  for (const w of b.in) for (const folder of watch.foldersIn(w)) if (watch.readersOf(w, folder).has(b.person)) return { in: w, folder };
  return null;
};
/** A person living their day, until it ends. */
async function live(b: Body, until: number): Promise<void> {
  await sleep(between(b.r, 0, 5_000));
  while (Date.now() < until) {
    if (b.taken || b.led || b.asleep || b.down || b.off || !b.running || !b.in.size) {
      await sleep(1_000);
      continue;
    }
    const told = b.told.shift();
    if (told) await act(b, told.act, told.args);
    else {
      const what = habit(b);
      await act(b, what, what === 'workIn' ? { ...quietOf(b)! } : {});
    }
    // In bursts, with a cup of tea now and then.
    await sleep(b.r() < 0.12 ? between(b.r, 20_000, 60_000) : between(b.r, 1_000, 9_000));
  }
}

/** What befalls a device, and its end. */
async function befall(b: Body, what: Mishap, ms: number): Promise<void> {
  if (b.taken || b.held || b.off || !b.running || b.asleep || !b.plugged) return;
  b.held++;
  b.befalling = true;
  try {
    await befallen(b, what, ms);
  } finally {
    b.befalling = false;
    b.held--;
  }
}
async function befallen(b: Body, what: Mishap, ms: number): Promise<void> {
  log(b.p.name, `— ${what}, for ${Math.round(ms / 1000)} s`);
  if (what === 'lid') {
    b.asleep = true;
    b.sleeps++;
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
    await elsewhere(b);
  }
  b.wellSince = Date.now();
  log(b.p.name, `— ${what} over`, { said: `on ${b.at}` });
}

/** A look at each page and each host as the day goes. */
async function look(): Promise<void> {
  for (const s of servers) {
    if (!s.run || s.run.code === undefined || s.away) continue;
    await found('host-died', s.name, `the server exited by itself (${s.run.code ?? 'a signal'}): ${s.run.lines.slice(-3).join(' / ')}`);
    await s.start().catch((e: Error) => log(s.name, 'does not start', { said: e.message }));
  }
  for (const s of servers) for (const f of watch.hostSaid(s.name, s.run?.lines ?? [], s.run)) await found(f.kind, s.name, f.what);
  for (const b of on()) {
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
      if (b.hands && b.hands.code === undefined && !b.asleep && !b.down && bodies.includes(b) && !/Execution context was destroyed/.test(e.message)) void found('not-watched', b.p.name, e.message.slice(0, 300));
      return null;
    });
    if (g) for (const f of watch.glanced(b.p.name, g, kept, b.well ? Date.now() - b.wellSince : 0)) await found(f.kind, b.p.name, f.what, f.more);
    for (const f of watch.hostSaid(b.p.name, b.host?.lines ?? [], b.host)) await found(f.kind, b.p.name, f.what);
  }
  for (const f of watch.twice(kept)) await found(f.kind, f.who, f.what, f.more);
  for (const f of watch.kept(kept, (who) => bodies.some((b) => b.p.name === who && b.running && !b.asleep))) await found(f.kind, f.who, f.what, f.more);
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
    differs = watch.differs(present());
    same = differs.length ? 0 : same + 1;
  }
  log('world', same >= 2 ? `the ${on().length} devices on agree, ${Math.round((Date.now() - t0) / 1000)} s after the last act` : 'the devices do not agree', { said: differs.join('; ') });
  watch.agreed(day, same >= 2 ? (Date.now() - t0) / 1000 : null);
  if (differs.length) await found('devices-differ', 'world', `three minutes after the last act: ${differs.slice(0, 6).join('; ')}`, { differs });
  for (const f of watch.reckon(present(), away())) await found(f.kind, f.who, f.what, f.more);
  // What is in the files is found by a search, on someone's page.
  const m = watch.someMark(r, kept);
  const b = m && bodies.find((x) => x.p.name === m.who);
  if (b && b.well && !b.off && !b.taken) {
    await act(b, 'switchWorkspace', { to: m.workspace });
    await act(b, 'search', { word: m.mark });
  }
  report();
}
function report(): void {
  watch.report({ seed: SEED, day, until: new Date(END).toISOString(), bodies: bodies.map((x) => `${x.p.name} (${x.p.engine}, ${x.p.size}) on ${x.at}`) });
}

/** Their device taken to another network. */
async function go(b: Body, place: string): Promise<void> {
  if (b.at === place) return;
  b.at = place;
  net.move(b.machine, networks[place]!, b.p.line);
  b.wellSince = Date.now();
  log(b.p.name, 'goes', { said: `to ${place}` });
  await sleep(10_000);
}

/**
 * Everyone called in, as many at a time as can be on, twice round: the first brings what they wrote while apart, the
 * second takes home what the others brought. Those of a workspace on no server with who made it, as nothing else carries it.
 * Then every device's copies are held to each other, and each device and server is looked through for what it may not have.
 */
async function rollCall(): Promise<void> {
  phase = 'roll call';
  const t0 = Date.now();
  const all = bodies.filter((b) => b.known && b.in.size);
  const rounds: Body[][] = [];
  for (let i = 0; i < all.length; i += AT_ONCE) rounds.push(all.slice(i, i + AT_ONCE));
  // Who made it on throughout, the others with them by turns.
  const alone = workspaces.filter((w) => !w.servers.length).flatMap((w) => {
    const [by, others] = [all.filter((b) => b.p.name === w.by), all.filter((b) => b.in.has(w.name) && b.p.name !== w.by)];
    const turns: Body[][] = [];
    for (let i = 0; i < others.length; i += AT_ONCE - 1) turns.push([...by, ...others.slice(i, i + AT_ONCE - 1)]);
    return turns.length > 1 ? [...turns, ...turns] : turns;
  });
  for (const round of [...rounds, ...rounds, ...alone]) {
    if (!round.length) continue;
    await seat(round.map((b) => b.p.name), 0, true);
    // Where a café lets only a server through, whoever sits there may lack one that came back under a new key meanwhile.
    for (const b of round.filter((x) => x.at === 'cafe')) await go(b, b.p.home === 'cafe' ? b.p.away : b.p.home);
    // Time for what a server has to come, whether or not they already agree with each other.
    await sleep(25_000);
    for (let i = 0; i < 30 && watch.differs(present()).length; i++) await sleep(4_000);
    await recount();
  }
  const differs = watch.differs(kept);
  log('world', differs.length ? 'called in, the devices do not all agree' : `called in, all ${all.length} devices agree`, { said: differs.slice(0, 20).join('; '), ms: Date.now() - t0 });
  watch.agreed(day, differs.length ? null : (Date.now() - t0) / 1000, true);
  if (differs.length) await found('devices-differ', 'world', `with everyone called in twice: ${differs.slice(0, 6).join('; ')}`, { differs });
  for (const f of watch.reckon(kept)) await found(f.kind, f.who, f.what, f.more);
  await outsiders();
  report();
}
/** Every device and server looked through, all of it (files, history, what a browser stored), for what was never for its person. */
async function outsiders(): Promise<void> {
  for (const who of [...bodies.filter((b) => b.known).map((b) => ({ name: b.p.name, person: b.person })), ...servers.map((s) => ({ name: s.name, person: s.name }))]) {
    const marks = watch.notFor(who.person);
    if (!marks.length) continue;
    const list = join(SIM, 'not-for.txt');
    writeFileSync(list, marks.join('\n'));
    const got = await new Promise<string>((resolve, reject) => execFile('bash', ['-c', `cd "$1" && { grep -raohF -D skip -f "$2" . 2>/dev/null; find . -type d -name objects 2>/dev/null | while read -r o; do g=$(dirname "$o"); [ -f "$g/HEAD" ] && git -c safe.directory='*' --git-dir="$g" cat-file --batch-all-objects --batch --buffer 2>/dev/null | grep -aoF -f "$2"; done; } | sort -u; true`, 'look', join(SIM, who.name), list], { encoding: 'utf8', timeout: 300_000, maxBuffer: 64 << 20 }, (e, out) => (e ? reject(e) : resolve(out))));
    const has = got.split('\n').filter(Boolean);
    log('world', `${who.name} looked through`, { said: `${marks.length} sentences not for ${who.person}, ${has.length} found` });
    if (has.length) await found('read-by-an-outsider', who.name, `has ${has.length} sentences that were never for ${who.person}: ${has.slice(0, 5).map((m) => `${m} (${watch.about(m)})`).join('; ')}`, { marks: has.slice(0, 50) });
  }
}

/** A fault made on purpose: a sentence never for them put in someone's history, as git keeps it (compressed), then looked for. */
async function leak(): Promise<object> {
  const b = bodies.find((x) => x.known && x.in.size && watch.notFor(x.person).length);
  const [mark] = b ? watch.notFor(b.person) : [];
  const copy = b && kept.find((k) => k.who === b.p.name);
  if (!copy || !mark) return { planted: null };
  execFileSync('git', ['-c', 'safe.directory=*', '-C', copy.path, 'hash-object', '-w', '--stdin'], { input: `A leak made on purpose (ref ${mark}).\n` });
  await outsiders();
  return { planted: 'leak', in: copy.path, mark };
}

async function days(): Promise<void> {
  if (values.only === 'comings' || values.only?.split(',').every((n) => comings.some((c) => c.name === n))) {
    const named = values.only === 'comings' ? comings : values.only!.split(',').map((n) => comings.find((c) => c.name === n)!);
    for (const c of named) {
      phase = `episode: ${c.name}`;
      await play(c);
    }
    await evening();
    await rollCall();
    return;
  }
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
    // Those on as the day begins, as many as there is room for.
    while (on().length < AT_ONCE) {
      const b = byTurn(mayCome(), (x) => x.p.around ?? 1);
      if (!b) break;
      await seat([b.p.name]);
    }
    // A server runs for weeks: updated as it is for real, stopped and started again with people at it.
    for (const p of servers) {
      if (!OLDER || updates.get(p.name) !== day || p.away) continue;
      await p.stop();
      await p.start();
    }
    await Promise.all([...falls, rota(until), comeAndGo(until), ...bodies.map((b) => live(b, until))]);
    await turning;
    await evening();
    if (day % MEET === 0) await rollCall();
    if (Date.now() < END) await episode();
  }
  if (day % MEET) await rollCall();
}

/** What someone outside asks (people.mjs). */
function control(): void {
  const path = join(SIM, 'world.sock');
  const does: Record<string, (a: Record<string, unknown>) => Promise<unknown>> = {
    status: async () => ({ phase, day, until: new Date(END).toISOString(), people: on().map((b) => ({ name: b.p.name, at: b.at, running: b.running, asleep: b.asleep, plugged: b.plugged, taken: b.taken, busy: b.busy })), ...watch.summary() }),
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
    comes: async (a) => (await seat([String(a.who)]), { on: on().map((b) => b.p.name) }),
    rollcall: async () => (await rollCall(), watch.summary()),
    // A fault made on purpose, to see that the watch sees it.
    plant: async (a) => (a.what === 'leak' ? leak() : watch.plant(String(a.what), kept)),
    // The next episode, or one by name, now: only between days would it not meet what the script does.
    episode: async (a) => {
      const coming = comings.find((c) => c.name === a.name);
      if (coming) return (await play(coming), watch.summary());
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
