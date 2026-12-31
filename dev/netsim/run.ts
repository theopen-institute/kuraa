// The network sim's runner (decision 0921), inside its container as root (netsim.mjs starts it there): for each
// scenario, the sim's networks made afresh, its own DHT, a device that runs its host and invites as the app does (by
// its API), the workspace's server first where the scenario has one, and a device that joins by the link; then a
// report of what happened against what the design promises.
//
//   node --import tsx dev/netsim/run.ts [scenario...] [--times N] [--join-by app|cli] [--out <folder>] [--keep]
//     --times N  each scenario N times, each in networks made afresh: how often it joins, and how long it takes
//     --join-by  app (the default): the joiner's own hub running, asked to add the workspace by the link, as the app
//                asks it; cli: `kuraa join <link>`, a process of its own
//     --keep     leave the networks and programs of the last run going, to look at by hand
import { execFile, execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { Net, type Machine } from './net.js';
import { runIn, stopAll, type Run } from './proc.js';
import { resetNumbering, scenarios, SERVER, type Scenario } from './scenarios.js';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { out: { type: 'string', default: '/out' }, keep: { type: 'boolean', default: false }, times: { type: 'string', default: '1' }, 'join-by': { type: 'string', default: 'app' } },
});
const JOIN_BY = values['join-by'] === 'cli' ? 'cli' : 'app';
const OUT = values.out!;
const TIMES = Math.max(1, Number(values.times) || 1);
const SIM = '/sim';
const ROOT = process.cwd();
/** The sim's DHT: five nodes at addresses of their own (hyperdht samples a NAT from four). */
const DHT = ['11.0.0.11', '11.0.0.12', '11.0.0.13', '11.0.0.14', '11.0.0.15'].map((a) => `${a}:49737`);
const BOOTSTRAP = DHT.slice(0, 2).flatMap((b) => ['--bootstrap', b]);
/** The owner's host's access code, so the sim can ask its API as the app does. */
const TOKEN = 'netsim-token';
const HOST_PORT = 4321;

const chosen = positionals.length ? positionals.map((n) => {
  const s = scenarios.find((x) => x.name === n);
  if (!s) throw new Error(`No scenario ${n}: ${scenarios.map((x) => x.name).join(', ')}`);
  return s;
}) : scenarios;

/** One run of a scenario. */
interface Attempt {
  joined: boolean;
  seconds: number;
  /** What the joining device said last. */
  said: string;
  /** How the device that let it in met it: on the local network, directly through the routers, through a relay, or over TCP. */
  path: string;
  how: string[];
}

const node = (m: Machine, label: string, script: string, args: string[], log: string): Run =>
  runIn(m.ns, `${m.name} ${label}`, 'node', ['--import', 'tsx', join(ROOT, script), ...args], { env: { HOME: join(SIM, m.name), KURAA_TOKEN: TOKEN }, log, cwd: ROOT });
const kuraa = (m: Machine, label: string, args: string[], log: string) => node(m, label, 'apps/kuraa/src/host-cli.ts', args, log);
const server = (m: Machine, label: string, args: string[], log: string) => node(m, label, 'apps/kuraa/src/main.ts', args, log);

/** A host's API, asked from inside its namespace as the app asks it; within `ms` (a join is answered once joined). */
function ask(m: Machine, method: string, path: string, body?: unknown, ms = 60_000): Promise<unknown> {
  const args = ['netns', 'exec', m.ns, 'node', join(ROOT, 'dev/netsim/ask.mjs'), method, `http://127.0.0.1:${HOST_PORT}${path}`, TOKEN, ...(body ? [JSON.stringify(body)] : [])];
  return new Promise((resolve, reject) => execFile('ip', args, { encoding: 'utf8', timeout: ms, killSignal: 'SIGKILL' }, (e, out, err) => {
    if (e) reject(new Error(`${m.name}'s API: ${err.trim() || (e.killed ? `no answer within ${ms / 1000} s` : e.message)}`, { cause: e }));
    else resolve(JSON.parse(out));
  }));
}

/** How a join went: whether it joined, what the joining device said last, and everything it said. */
interface Joining {
  joined: boolean;
  said: string;
  lines: string[];
}

/** `kuraa join <link>`, a process of its own. */
async function joinByCli(joiner: Machine, link: string, limitS: number, logs: string): Promise<Joining> {
  const joining = kuraa(joiner, 'join', ['join', link, '--dir', join(SIM, joiner.name, 'ws'), '--name', joiner.name, ...BOOTSTRAP], join(logs, 'joiner-join.log'));
  const code = await joining.exited(limitS * 1000);
  if (code === undefined) await joining.stop(5_000);
  const joined = code === 0 && joining.lines.some((l) => /joined:|copied:/.test(l));
  const said = joining.lines.filter((l) => l.startsWith('[kuraa]')).at(-1)?.replace(/^\[kuraa\] /, '') ?? (code === undefined ? `still going after ${limitS} s` : `exited ${code}`);
  return { joined, said, lines: joining.lines };
}

/** As the app joins: the joiner's hub, running already, asked to add the workspace by the link (Join a workspace…). */
async function joinByApp(joiner: Machine, hub: Run, link: string, limitS: number): Promise<Joining> {
  const before = hub.lines.length;
  try {
    await ask(joiner, 'POST', '/hub/api/workspaces', { kind: 'join', invitation: link, progress: 'netsim' }, limitS * 1000);
    const said = hub.lines.slice(before).filter((l) => /joined:|copied:/.test(l)).at(-1) ?? 'joined';
    return { joined: true, said: said.replace(/^\[kuraa\] /, ''), lines: hub.lines.slice(before) };
  } catch (e) {
    // What the app shows: the error's first line (its Details, the rest, kept in the lines).
    const message = (e as Error).message;
    const error = /"error":"((?:[^"\\]|\\.)*)"/.exec(message);
    const text = error ? (JSON.parse(`"${error[1]}"`) as string) : message;
    return { joined: false, said: text.split('\n')[0]!, lines: [...hub.lines.slice(before), ...text.split('\n').slice(1).filter(Boolean)] };
  }
}

/** A new workspace on a device, as the app makes one: its id there. */
async function newWorkspace(m: Machine, name: string): Promise<string> {
  const { workspace } = (await ask(m, 'POST', '/hub/api/workspaces', { kind: 'new', name })) as { workspace: { id: string } };
  return workspace.id;
}

/** A server given a workspace by a link for one (Add a server…), by its command: how long it took, in ms; an error where it did not join. */
async function serverJoins(at: Machine, link: string, log: string): Promise<{ ms: number; lines: string[] }> {
  const t0 = Date.now();
  const joining = server(at, 'join', ['join', link], log);
  const code = await joining.exited(180_000);
  if (code !== 0) throw new Error(`the server did not join the workspace (${code === undefined ? 'still going after 180 s' : `exited ${code}`}): ${joining.lines.slice(-2).join(' / ')}`);
  return { ms: Date.now() - t0, lines: joining.lines };
}

function home(m: Machine): string {
  const dir = join(SIM, m.name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, '.gitconfig'), `[user]\n\tname = ${m.name}\n\temail = ${m.name}@sim.invalid\n[init]\n\tdefaultBranch = main\n`);
  return dir;
}

/** The way a device says it was connected to the joiner (peers.ts, PeerLink.way), named by who has that address. */
function pathOf(lines: string[], joiner: Machine, machines: Machine[]): string | null {
  const re = new RegExp(`peers: ${joiner.name} \\(.*\\) connected \\((?:::ffff:)?([^:]+):(\\d+), (UDP|TCP)\\)`);
  const m = lines.map((l) => re.exec(l)).find(Boolean);
  if (!m) return null;
  const [, addr, , over] = m;
  if (addr === joiner.address) return `local network (${over})`;
  if (addr === Net.publicAddressOf(joiner)) return `direct, through the routers (${over})`;
  const other = machines.find((x) => x !== joiner && (x.address === addr || Net.publicAddressOf(x) === addr));
  return `through ${other ? other.name : addr} (${over}${over === 'UDP' ? ': its relay' : ''})`;
}

/**
 * The joiner's device lost, their identity looked for on a new one (0828): with their recovery key, and a new link of the
 * owner's, half a minute after they joined, their device having synced meanwhile.
 */
async function recovers(s: Scenario, owner: Machine, joiner: Machine, joinerHub: Run, again: Machine, links: string, logs: string): Promise<Attempt> {
  const key = kuraa(joiner, 'recovery', ['person', 'recovery'], join(logs, 'joiner-recovery.log'));
  await key.exited(30_000);
  const line = key.lines.map((l) => /kuraa-recovery:\S+/.exec(l)?.[0]).find(Boolean);
  if (!line) throw new Error(`the joiner has no recovery key to save: ${key.lines.slice(-2).join(' / ')}`);
  await new Promise((r) => setTimeout(r, (s.joinAfterS ?? 30) * 1000));
  await joinerHub.stop();
  home(again);
  const hub = kuraa(again, 'host', ['--workspaces', join(SIM, again.name, 'Workspaces'), '--port', String(HOST_PORT), ...BOOTSTRAP], join(logs, 'again-host.log'));
  if (!(await hub.waitFor(/ready:/, 90_000))) throw new Error(`the new device's hub did not start: ${hub.lines.slice(-3).join(' / ')}`);
  const { link } = (await ask(owner, 'POST', links, { hours: 168, once: true })) as { link: string };
  const t0 = Date.now();
  const since = () => Math.round((Date.now() - t0) / 100) / 10;
  try {
    const found = (await ask(again, 'POST', '/hub/api/recover/find', { line, address: link }, 120_000)) as { members?: string[]; servers: string[]; workspaces: unknown[] };
    return { joined: true, seconds: since(), said: `found by ${[...(found.members ?? []), ...found.servers].join(', ')}, ${found.workspaces.length} workspace`, path: '', how: [] };
  } catch (e) {
    return { joined: false, seconds: since(), said: (e as Error).message, path: '', how: [] };
  }
}

async function attempt(s: Scenario, logs: string, keep: boolean): Promise<Attempt> {
  rmSync(logs, { recursive: true, force: true });
  mkdirSync(logs, { recursive: true });
  rmSync(SIM, { recursive: true, force: true });
  resetNumbering();
  const net = new Net();
  try {
    const dhtMachine = net.publicMachine('dht', DHT.map((d) => d.split(':')[0]!));
    const dht = runIn(dhtMachine.ns, 'dht', 'node', ['--import', 'tsx', join(ROOT, 'dev/netsim/dht.ts'), ...DHT], { log: join(logs, 'dht.log'), cwd: ROOT });
    if (!(await dht.waitFor(/^dht ready/, 30_000))) throw new Error(`the sim's DHT did not start: ${dht.lines.slice(-3).join(' / ')}`);

    const pair = s.build(net);
    const { owner, joiner } = pair;
    const ownerHome = home(owner);
    home(joiner);

    // The owner's workspace: a folder with a file, a git repository, served by its host.
    const ws = join(ownerHome, 'ws');
    mkdirSync(ws);
    writeFileSync(join(ws, 'hello.md'), '# Hello\n\nA workspace the sim joins.\n');
    // A workspace of some size: pictures, say, a megabyte each, of bytes git cannot compress.
    for (let i = 0; i < (s.workspaceMB ?? 0); i++) writeFileSync(join(ws, `picture-${i + 1}.bin`), randomBytes(1 << 20));
    const git = (...a: string[]) => execFileSync('git', ['-C', ws, ...a], { env: { ...process.env, HOME: ownerHome }, stdio: 'pipe' });
    git('init', '-q');
    git('add', '.');
    git('commit', '-q', '-m', 'Begin');
    // One that makes a second is a hub of several, its first made as the app makes one.
    const several = s.then === 'another-workspace';
    const host = kuraa(owner, 'host', [...(several ? ['--workspaces', join(ownerHome, 'Workspaces')] : ['--dir', ws]), '--port', String(HOST_PORT), ...BOOTSTRAP], join(logs, 'owner-host.log'));
    if (!(await host.waitFor(/ready:/, 90_000))) throw new Error(`the owner's host did not start: ${host.lines.slice(-3).join(' / ')}`);
    const first = several ? await newWorkspace(owner, 'First') : 'ws';
    const links = `/w/${first}/api/peers/links`;

    // The joiner's app, open (its hub running, with its workspaces folder) before the link comes.
    let joinerHub: Run | null = null;
    if (JOIN_BY === 'app') {
      joinerHub = kuraa(joiner, 'host', ['--workspaces', join(SIM, joiner.name, 'Workspaces'), '--port', String(HOST_PORT), ...BOOTSTRAP], join(logs, 'joiner-host.log'));
      if (!(await joinerHub.waitFor(/ready:/, 90_000))) throw new Error(`the joiner's hub did not start: ${joinerHub.lines.slice(-3).join(' / ')}`);
      // Named, as in Settings, so the others' logs say who it is.
      await ask(joiner, 'PUT', '/hub/api/device', { name: joiner.name });
    }

    // The server, given the workspace by a link for a server (Add a server…), before the joiner's link is made.
    let serverRun: Run | null = null;
    if (pair.server) {
      home(pair.server);
      serverRun = server(pair.server, 'server', ['--public-address', SERVER, ...BOOTSTRAP], join(logs, 'server.log'));
      if (!(await serverRun.waitFor(/bring a workspace here/, 90_000))) throw new Error(`the server did not start: ${serverRun.lines.slice(-3).join(' / ')}`);
      const { link } = (await ask(owner, 'POST', links, { hours: 168, once: true, role: 'server' })) as { link: string };
      await serverJoins(pair.server, link, join(logs, 'server-join.log'));
    }

    // The joiner's link, as Invite people… makes it: for one person, a week.
    const made = (await ask(owner, 'POST', links, { hours: 168, once: true })) as { link: string; throughServer?: boolean };
    if (pair.server && !made.throughServer) host.lines.push('[netsim] the link does not go through the server (throughServer false)');
    if (s.ownerOffline) await host.stop();
    if (s.joinAfterS) await new Promise((r) => setTimeout(r, s.joinAfterS! * 1000));

    const limit = (s.expect.joins ? s.expect.withinS : 120) + 60;
    const t0 = Date.now();
    const { joined, said, lines } = JOIN_BY === 'cli' ? await joinByCli(joiner, made.link, limit, logs) : await joinByApp(joiner, joinerHub!, made.link, limit);
    const seconds = Math.round((Date.now() - t0) / 100) / 10;
    if (s.then && !joined) throw new Error(`the joiner did not join: ${said}`);
    if (s.then === 'another-workspace') {
      const { link } = (await ask(owner, 'POST', `/w/${await newWorkspace(owner, 'Second')}/api/peers/links`, { hours: 168, once: true, role: 'server' })) as { link: string };
      const before = serverRun!.lines.length;
      const { ms } = await serverJoins(pair.server!, link, join(logs, 'server-join-2.log'));
      return { joined: true, seconds: Math.round(ms / 100) / 10, said: 'the server joined the second', path: '', how: serverRun!.lines.slice(before).filter((l) => /DHT to|let in/.test(l)).slice(0, 12) };
    }
    if (s.then === 'recovers') return await recovers(s, owner, joiner, joinerHub!, pair.again!, links, logs);
    const machines = [dhtMachine, owner, joiner, ...(pair.server ? [pair.server] : [])];
    const path = pathOf(host.lines, joiner, machines) ?? (serverRun && pathOf(serverRun.lines, joiner, machines)?.replace(/^/, 'the server, ')) ?? (joined ? 'not said' : '');
    const how = [...lines, ...host.lines, ...(serverRun?.lines ?? [])]
      .filter((l) => /relay|local network|TCP|slow|direct|punch|connected|left:|\[netsim\]/i.test(l)).map((l) => l.replace(/^\[kuraa\] /, '')).slice(0, 12);
    return { joined, seconds, said, path, how };
  } catch (e) {
    return { joined: false, seconds: 0, said: `sim error: ${(e as Error).message}`, path: '', how: [] };
  } finally {
    if (!keep) {
      await stopAll();
      net.destroy();
    }
  }
}

/** Whether an attempt did what the scenario promises: joined in time; or not, telling the person what it promises. */
function asPromisedBy(s: Scenario, a: Attempt): boolean {
  if (s.expect.joins) return a.joined && a.seconds <= s.expect.withinS;
  return !a.joined && (!s.expect.says || s.expect.says.test(a.said));
}

interface Result {
  scenario: string;
  about: string;
  promised: string;
  attempts: Attempt[];
  /** Whether every attempt did what the design promises. */
  asPromised: boolean;
}

const stop = () => void stopAll().then(() => {
  Net.clearLeftovers();
  process.exit(130);
});
process.once('SIGINT', stop);
process.once('SIGTERM', stop);

Net.clearLeftovers();
mkdirSync(OUT, { recursive: true });
const results: Result[] = [];
for (const [i, s] of chosen.entries()) {
  console.log(`\n▶ ${s.name}: ${s.about}`);
  const promised = s.expect.joins ? `joins within ${s.expect.withinS} s` : `no join: ${s.expect.why}${s.expect.says ? `, telling them so (${s.expect.says.source})` : ''}`;
  const attempts: Attempt[] = [];
  for (let t = 0; t < TIMES; t++) {
    const a = await attempt(s, join(OUT, s.name, TIMES > 1 ? String(t + 1) : ''), values.keep! && i === chosen.length - 1 && t === TIMES - 1);
    attempts.push(a);
    const ok = asPromisedBy(s, a);
    console.log(`  ${ok ? '✓' : '✗'} ${TIMES > 1 ? `${t + 1}. ` : ''}${a.joined ? `joined in ${a.seconds} s` : 'did not join'}${a.path ? `, met: ${a.path}` : ''}`);
    if (!a.joined || TIMES === 1) {
      console.log(`    last said: ${a.said}`);
      for (const h of a.how) console.log(`    · ${h}`);
    }
  }
  const asPromised = attempts.every((a) => asPromisedBy(s, a));
  results.push({ scenario: s.name, about: s.about, promised, attempts, asPromised });
}

function happened(r: Result): string {
  const joined = r.attempts.filter((a) => a.joined);
  const times = joined.map((a) => a.seconds).sort((a, b) => a - b);
  const spread = times.length ? (times.length === 1 ? `${times[0]} s` : `${times[0]}–${times.at(-1)} s, median ${times[Math.floor(times.length / 2)]} s`) : '';
  if (r.attempts.length === 1) return joined.length ? `joined in ${spread}` : `no join: ${r.attempts[0]!.said}`;
  return `${joined.length} of ${r.attempts.length} joined${spread ? ` (${spread})` : ''}`;
}
const paths = (r: Result) => [...new Set(r.attempts.map((a) => a.path).filter(Boolean))].join('; ') || '–';
const table = [
  '| Scenario | Promised | Happened | Met | As promised |',
  '|---|---|---|---|---|',
  ...results.map((r) => `| ${r.scenario} | ${r.promised} | ${happened(r)} | ${paths(r)} | ${r.asPromised ? 'yes' : '**no**'} |`),
].join('\n');
writeFileSync(join(OUT, 'report.md'), `# Network sim, ${new Date().toISOString()}\n\n${TIMES > 1 ? `Each scenario ${TIMES} times.\n\n` : ''}${table}\n\nEach scenario's logs are in its folder.\n`);
writeFileSync(join(OUT, 'report.json'), JSON.stringify(results, null, 2));
console.log(`\n${table}\n`);
const broken = results.filter((r) => !r.asPromised).length;
console.log(broken ? `${broken} of ${results.length} not as promised.` : `All ${results.length} as promised.`);
if (!values.keep) process.exit(broken ? 1 : 0);
