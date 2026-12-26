// A trial of this branch on a copy of a computer's real Kuraa state (1037, the owner's decision of 2026-12-26): the
// copy's host started on a network of its own, with a server of the trial's among its devices, and what it says of
// each workspace written down. README.md here says how the copy is made (copy.mts), what keeps the trial from the real
// state and from other computers, and that the copy is deleted once the trial is read. Run inside the sandbox:
//
//   sandbox-exec -D REAL_HOME="$HOME" -f dev/scripts/trial-on-copy/sandbox.sb \
//     env TMPDIR=<copy>/t node --import tsx dev/scripts/trial-on-copy/run.mts <copy> [--ask] [--server <workspace id>] [--stay <seconds>]
//
// Without --ask nothing is asked of the Keychain: the host is started, the names it wanted are written to
// <copy>/names.txt and printed, with their count, and it stops. With --ask, those names and no others are asked for,
// each once (a dialog on the screen for each, wanting the login password): never run before the person whose Keychain
// it is has seen the list and said yes.
import { spawn } from 'node:child_process';
import { appendFileSync, chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { World, freePort, sleep, until } from '../../tests/trials/harness.js';

const base = resolve(process.argv[2] ?? '');
const home = join(base, 'home');
if (!existsSync(join(home, '.kuraa'))) throw new Error(`no copy at ${home}`);
if (home.startsWith(homedir()) || homedir() === home) throw new Error('the copy is in the real home folder');
// Nor the real state under another name (a link to it): the copy's is a folder of its own.
const real = statSync(join(homedir(), '.kuraa'), { throwIfNoEntry: false });
const copied = statSync(join(home, '.kuraa'));
if (real && real.ino === copied.ino && real.dev === copied.dev) throw new Error('the copy’s .kuraa is the real one');
chmodSync(base, 0o700);
const ask = process.argv.includes('--ask');
const NAMES = join(base, 'names.txt');
// Never a credential for something outside Kuraa (a tablet's pairing, a library's key): the trial reaches nothing outside.
const ofDevice = (n: string) => !/(^|\/)features[./]/.test(n);
const MORE = join(base, 'names-more.txt');
const names = [NAMES, MORE].flatMap((f) => (existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean) : [])).filter(ofDevice).filter((n, i, all) => all.indexOf(n) === i);
if (ask) writeFileSync(NAMES, `${names.join('\n')}\n`, { mode: 0o600 });
if (ask) rmSync(MORE, { force: true });
if (ask && !names.length) throw new Error(`--ask, and no names to ask for in ${NAMES}: run without it first`);
const arg = (name: string) => ((i) => (i > 0 ? process.argv[i + 1] : undefined))(process.argv.indexOf(name));
const serverFor = arg('--server');
const stay = Number(arg('--stay') ?? 0);
const ROOT = resolve(import.meta.dirname, '../../..');
const LOG = join(base, 'run.log');
const TOKEN = 'tok-copy';
if (ask) console.log(`asking the Keychain for ${names.length} names, each once:\n${names.map((n) => `  ${n.replace(/[0-9a-f]{24,}/g, (h) => `${h.slice(0, 8)}…`)}`).join('\n')}\n`);
const say = (m: string) => {
  console.log(m);
  appendFileSync(LOG, `${m}\n`);
};

mkdirSync(process.env.TMPDIR ?? join(base, 't'), { recursive: true });
const world = await new World('copy').begin();
const port = await freePort();
const lines: string[] = [];
const child = spawn(process.execPath, ['--import', 'tsx', '--import', join(import.meta.dirname, 'preload.ts'), join(ROOT, 'apps/kuraa/src/host-cli.ts'), '--port', String(port), ...world.bootstrap.flatMap((b) => ['--bootstrap', b])], {
  cwd: ROOT,
  stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, HOME: home, KURAA_TOKEN: TOKEN, KURAA_KEYCHAIN: 'off', KURAA_DEVICE_NAME: '', KC_OVERLAY: join(base, 'key-store-overlay.json'), ...(ask ? { KC_NAMES: NAMES, KC_MOST: String(names.length), KC_WANTED: MORE } : { KC_NAMES: '', KC_MOST: '0', KC_WANTED: NAMES }), KC_PORTS: process.env.KC_PORTS ?? '', KURAA_PERSON: undefined, KURAA_YOU: undefined } as NodeJS.ProcessEnv,
});
let exited: string | number | null | undefined;
for (const s of [child.stdout, child.stderr]) {
  s.on('data', (b: Buffer) => {
    const text = b.toString();
    appendFileSync(LOG, text);
    lines.push(...text.split('\n').filter(Boolean));
  });
}
child.once('exit', (code, sig) => (exited = sig ?? code));
const call = async (path: string, init: RequestInit = {}) => {
  const r = await fetch(`http://127.0.0.1:${port}${path}`, { ...init, headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' } });
  const text = await r.text();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- whatever the hub answers
  let body: any = null;
  try {
    body = JSON.parse(text);
  } catch {
    // not JSON
  }
  return { status: r.status, body };
};
const device = { get: (p: string) => call(p), post: (p: string, b: unknown) => call(p, { method: 'POST', body: JSON.stringify(b) }) };
const end = async (code: number) => {
  child.kill('SIGTERM');
  await Promise.race([new Promise((r) => child.once('exit', r)), sleep(20_000)]);
  if (exited === undefined) child.kill('SIGKILL');
  await world.end().catch(() => undefined);
  say(`the copy's host stopped (${exited ?? 'killed'}); its lines are in ${LOG}`);
  process.exit(code);
};

try {
  await until(async () => (exited !== undefined ? 'gone' : (await call('/hub/api/workspaces').catch(() => null))?.status), (s) => s === 200 || s === 'gone', Number(process.env.KC_WAIT_S ?? 1800) * 1000, 'the copy’s host to serve (macOS may be asking, on the screen, whether node may read the keys Kuraa keeps: Allow)');
  if (exited !== undefined) throw new Error(`the copy's host stopped as it started (${exited}):\n${lines.slice(-25).join('\n')}`);
  type W = { id: string; name: string; error?: string; opening?: boolean; awaiting?: boolean; newer?: boolean };
  const list = async () => ((await call('/hub/api/workspaces')).body?.workspaces ?? []) as W[];
  await until(list, (ws) => ws.length > 0 && ws.every((w) => !w.opening), 240_000, 'every workspace to have opened or said why not').catch((e: Error) => say(`! ${e.message}`));
  const ws = await list();
  say(`\n${ws.length} workspaces listed`);
  for (const w of ws) {
    const peers = w.error ? null : (await call(`/w/${w.id}/api/peers`)).body;
    const devices = (peers?.devices ?? []) as { name?: string; online?: boolean; server?: boolean; own?: boolean }[];
    say(`- ${w.name} (${w.id}): ${w.error ? `could not open: ${w.error}` : w.newer ? 'needs a newer Kuraa' : `open${w.awaiting ? ', waiting for its history' : ''}; ${peers ? `${peers.removed ? 'THIS DEVICE READ AS REMOVED; ' : ''}${devices.length} devices in, ${devices.filter((d) => d.server).length} servers` : 'no peers said'}`}`);
  }
  const person = (await call('/api/person')).body?.person as { name?: string; removed?: boolean; keys?: { names?: string[] }[] } | undefined;
  say(`\nyou: ${person ? `${person.removed ? 'READ AS REMOVED; ' : ''}${person.keys?.length ?? 0} devices listed` : 'no person said'}`);
  const told = (re: RegExp) => lines.filter((l) => re.test(l));
  say(`\ncarried: ${told(/one key|carried|device-one-key|key of before/i).length} lines; failures said: ${told(/fail|could not|error|refused|removed/i).length}`);
  for (const l of told(/fail|could not|error|refused|removed|carr|one key/i).slice(0, 60)) say(`  ${l.slice(0, 260)}`);
  say(`\nkeys asked of the Keychain: ${told(/\[copy\] key store: asking/).length} (read ${told(/\[copy\] key store: read/).length}, nothing there ${told(/\[copy\] key store: nothing/).length}, refused ${told(/\[copy\] key store: refused/).length})`);
  if (!ask) {
    const wanted = existsSync(NAMES) ? readFileSync(NAMES, 'utf8').split('\n').filter(Boolean) : [];
    say(`\nnothing was asked of the Keychain. With --ask, ${wanted.length} names would be, each once (more may follow once these are had):`);
    for (const n of wanted.filter(ofDevice)) say(`  ${n.replace(/[0-9a-f]{24,}/g, (h) => `${h.slice(0, 8)}…`)}`);
  }
  if (ask && existsSync(MORE)) {
    const more = readFileSync(MORE, 'utf8').split('\n').filter(Boolean).filter(ofDevice).filter((n) => !names.includes(n));
    if (more.length) say(`\nwanted too, and not asked for this time (asked for at the next run with --ask): ${more.length}\n${more.map((n) => `  ${n.replace(/[0-9a-f]{24,}/g, (h) => `${h.slice(0, 8)}…`)}`).join('\n')}`);
  }
  // That the copy met nothing but this trial's own: every connection it tried elsewhere, refused, and where its
  // devices were reached from. Two hosts under one device's key must never meet (the real Kuraa runs beside it).
  const refused = new Map<string, number>();
  for (const l of told(/\[copy\] a connection refused here: to /)) refused.set(l.split(': to ')[1] ?? '?', (refused.get(l.split(': to ')[1] ?? '?') ?? 0) + 1);
  say(`\nconnections tried beyond this computer, all refused: ${[...refused].map(([to, n]) => `${to} ×${n}`).join(', ') || 'none'}`);
  const from = new Set(told(/ connected \(/).map((l) => /connected \(([^:,)]+)/.exec(l)?.[1] ?? '?'));
  say(`devices connected from: ${[...from].join(', ') || 'none'} (this computer's own addresses only, by the sandbox)`);

  if (serverFor) {
    say(`\na server of the trial's added to ${serverFor}`);
    const server = await world.server(device as never, serverFor);
    const name = `trial-on-copy-${Date.now()}.md`;
    await device.post(`/w/${serverFor}/api/files`, { path: name, content: '# Written in the copy\n' });
    const found = () => {
      const walk = (d: string, depth = 0): boolean => depth < 6 && readdirSync(d, { withFileTypes: true }).some((e) => (e.isDirectory() ? !e.name.startsWith('.git') && walk(join(d, e.name), depth + 1) : e.name === name));
      return walk(server.home);
    };
    const reached = await until(async () => found(), Boolean, Number(process.env.KC_SERVER_S ?? 180) * 1000, 'what the copy wrote to reach the server').then(() => true, () => false);
    appendFileSync(LOG, `\n[the server's lines]\n${server.lines.join('\n')}\n`);
    // A workspace sealed from its servers (0757): the server carries its sealed packs and reads none of it, so no file
    // of it is ever there in the clear. Then: how many devices' logs it carries.
    const carried = (() => {
      const find = (d: string, depth = 0): string | null => {
        if (depth > 7) return null;
        for (const e of readdirSync(d, { withFileTypes: true })) {
          if (e.isFile() && e.name === 'pack-logs.json') return join(d, e.name);
          const below = e.isDirectory() && e.name !== 'pack-logs' && e.name !== 'objects' ? find(join(d, e.name), depth + 1) : null;
          if (below) return below;
        }
        return null;
      };
      const file = find(server.home);
      return file ? Object.keys((JSON.parse(readFileSync(file, 'utf8')) as { carried?: object }).carried ?? {}).length : 0;
    })();
    if (!reached && carried) say(`- the server carries the workspace sealed, and reads none of it: ${carried} devices' logs carried (no file of it is there in the clear, by design)`);
    else say(reached ? '- the server has what the copy wrote after it joined' : `- THE SERVER DID NOT GET WHAT THE COPY WROTE\n${server.tail(15, /brought|fail|could not|refus|not taken|waits|copied|merged|moved to/i)}`);
  }
  if (stay) {
    say(`\nleft running ${stay} s`);
    await sleep(stay * 1000);
    for (const w of await list()) if (w.error) say(`- later, ${w.name}: ${w.error}`);
  }
  await end(0);
} catch (e) {
  say(`! ${(e as Error).message}`);
  await end(1);
}
