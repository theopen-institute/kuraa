// Each server device's hub in a process of its own (docs/decisions/0795-each-server-device-in-a-process-of-its-own.md):
// started by the server as its person signs in, stopped as it was (serverDevices.ts), reached by the same proxy (web.ts)
// at the address it listens on, with its access code. Its own heap, its own LibreOffice (format-office's is one to a
// process), its own signer where the release carries one (apps/kuraa's release.ts), and its own memory limit; one that dies takes no
// one else's with it.
//
// Started by the server alone, with an IPC channel (fork): its command line and environment say nothing secret (its
// id, which its folder's name says too). What opens its keys, its vault key (0709), is given over that channel and
// nowhere else; it opens its sealed store and its sealed copy with it, and seals both again as it stops.
//
// What passes between the two, here and nowhere else:
//
//   server → device   start           what to start with (ServerDeviceStart), its vault key among it
//                     copyFrom        one of the server's workspaces its person is in, copied in (0170): { id, added }
//                     workUnderWay    whether work its person started runs still (0710)
//                     publishedPage   a page published from a sealed workspace, made by it (0757)
//                     stop            its vault key sealed for its person's devices (0073, step 4b), its hub closed,
//                                     its copy sealed; then it exits: { devices }
//   device → server   started         { url, token }: where its hub listens, and its access code
//                     failed          why it did not start
//                     here            this server as its person's Your servers shows it (0539), asked as shown, with
//                                     what its owner sets for the people using it (0699, 0950)
//                     log             a line for the server's log
import { fork, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { codeFeatures, codeManifests, deviceKindManifests, deviceKinds, standardFeatures, standardFormatManifests, standardFormatServices, standardManifests, standardTypes } from '@kuraa-writer/own-components/node';
import { standardLanguages } from '@kuraa-writer/language-en';
import { forServerDevice, forgetHeld, forgetKeyFile, lastResort, lockForProcess, optionFlags, lockHolder, readVouched, runProgramSync, sealToKey, SIGNING, startHub, storedPair, useFolderKeyStore, type DeviceServer, type DeviceSource, type OptionValue, type PeerOptions, type PublishedPage, type RunningHub, type SecretPair, type YouSource } from '@kuraa-writer/host';
import crypto from 'hypercore-crypto';
import { ServerDeviceKeyStore } from './serverDeviceVault.js';
import { openCopy, sealCopy } from './sealedCopy.js';
import { SERVER_DEVICE_STOP_MS } from './stopping.js';
import type { RunCode } from './index.js';

/** The program's first word that makes it a server device's process (apps/kuraa's release.ts), and what tells one in a list of processes. */
export const SERVER_DEVICE_COMMAND = 'server-device-process';
/** The lock a server device's process holds in its folder while it runs: never two on one folder, one left by a crash found. */
export const PROCESS_LOCK = 'process.lock';
/** How long a server device's process may take to stop (its copy sealed, which a large one takes a while for) before it is killed: within the server's own stop (stopping.ts). */
const STOP_MS = SERVER_DEVICE_STOP_MS;

/**
 * How long each call to a server device's process may go unanswered before it is refused (1000 B5), said in the server's
 * log and the process taken as unwell: one whose event loop is held (a long synchronous step) holds up no one waiting on
 * the others. A copy from the server's own, on this computer, may be large; a stop has its own bound (STOP_MS).
 */
const CALL_MS: Record<Exclude<Call['op'], 'stop'>, number> = { workUnderWay: 30_000, publishedPage: 60_000, copyFrom: 30 * 60_000 };

/**
 * How long a server device's process may take to be ready before it is given up on and killed (1000 B5): one that hangs
 * as it starts holds one of the few turns to start (serverDevices.ts), and whoever waits on it. Twice what sealing its copy
 * is given, as a start opens that copy and then its hub. Killed, it leaves its folder as a crash does (sealedCopy.ts).
 */
const START_MS = 2 * STOP_MS;

/** What a server device's process is given to start with: nothing secret but `vault`, given over its IPC channel alone. */
export interface ServerDeviceStart {
  id: string;
  /** Its folder (server-devices/<id>). */
  dir: string;
  /** Its person's identity, and their name. */
  person: string;
  name: string;
  /** What the server is called (`On <server>`). */
  server: string;
  staticDir?: string;
  peers: Pick<PeerOptions, 'bootstrap' | 'relays' | 'dialThisComputer'>;
  runCode?: RunCode;
  /** The options its server keeps for what runs code (codeComponents.ts), as they are when it starts. */
  codeOptions?: Record<string, Record<string, OptionValue>>;
  timings?: Record<string, number>;
  /** Its vault key (0709), where its keys are sealed: what opens its sealed store and its copy. None: one from before 0709. */
  vault: Uint8Array | null;
}

/** What a server device's process says as it stops: its vault key sealed for each of its person's devices, by box key (0073, step 4b). */
export interface ServerDeviceStopped {
  devices: Record<string, string> | null;
}

type Call =
  | { op: 'copyFrom'; args: [DeviceSource] }
  | { op: 'workUnderWay'; args: [] }
  | { op: 'publishedPage'; args: [string] }
  | { op: 'stop'; args: [boolean] };
type ToDevice =
  | { t: 'start'; start: ServerDeviceStart }
  | ({ t: 'call'; id: number } & Call)
  | { t: 'answer'; id: number; value?: unknown; error?: string };
type FromDevice =
  | { t: 'started'; url: string; token: string }
  | { t: 'failed'; error: string }
  | ({ t: 'stopped' } & ServerDeviceStopped)
  | { t: 'call'; id: number; op: 'here' }
  | { t: 'answer'; id: number; value?: unknown; error?: string }
  | { t: 'log'; m: string; own?: boolean };

/** Variables of the server's environment a server device's process is never given: the server's secrets (its access code, its mail's password, any key). */
const SECRET_NAME = /TOKEN|SECRET|PASSWORD|PASSPHRASE|PRIVATE|KEY|SMTP|CREDENTIAL/i;

/** The environment a server device's process is started with: the server's, without its secrets; its person's file its own (never the server's). */
export function deviceEnvironment(dir: string, env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const out: NodeJS.ProcessEnv = {};
  for (const [k, v] of Object.entries(env)) if (v !== undefined && !SECRET_NAME.test(k)) out[k] = v;
  out.KURAA_PERSON = join(dir, 'person.json');
  return out;
}

/** What starts a server device's process: from the repository, its entry by tsx; released, the program itself, told by its first word (apps/kuraa's release.ts). */
function program(): { file: string; execArgv: string[] } {
  const self = fileURLToPath(import.meta.url);
  if (self.endsWith('.ts')) return { file: join(dirname(self), 'serverDeviceMain.ts'), execArgv: ['--import', import.meta.resolve('tsx')] };
  const entry = join(dirname(self), 'kuraa-host.mjs');
  // eslint-disable-next-line kuraa/read-not-absent -- the process started from the server itself
  return { file: existsSync(entry) ? entry : self, execArgv: [] };
}

/** Server devices' processes running now: each asked to stop as the server's process ends, whatever ends it. */
const live = new Set<ChildProcess>();
let endsWithServer = false;
function endWithServer(child: ChildProcess): void {
  live.add(child);
  child.once('exit', () => live.delete(child));
  if (endsWithServer) return;
  endsWithServer = true;
  // Asked, not killed: each seals its copy as it stops, and ends itself within STOP_MS.
  process.once('exit', () => {
    for (const c of live) c.kill('SIGTERM');
  });
}

export interface ServerDeviceProcessOptions {
  /** Its JavaScript's memory, in MiB (`--max-old-space-size`). */
  memoryMb: number;
  /** This server as its person's Your servers shows it (0539). */
  here: () => DeviceServer | null | Promise<DeviceServer | null>;
  /** Its hub's log, and what the server's own log says of it. */
  log: (m: string) => void;
  said: (m: string) => void;
  /** Tests: how long every call may go unanswered (CALL_MS), and its start may take (START_MS). */
  callMs?: number;
  startMs?: number;
}

/** A server device's process, as the server reaches it: where its hub listens, and the calls it takes (above). */
export class ServerDeviceProcess {
  url = '';
  token = '';
  private nextId = 1;
  private readonly calls = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  private exitedWhy: string | null = null;
  private unwellWhy: string | null = null;
  private readonly onExit: ((why: string) => void)[] = [];
  private stopped: ServerDeviceStopped | null = null;
  private stopping: Promise<ServerDeviceStopped | null> | null = null;
  private readonly exited: Promise<void>;

  private constructor(readonly child: ChildProcess, private readonly o: ServerDeviceProcessOptions) {
    this.exited = new Promise((done) => child.once('exit', () => done()));
  }

  /** The process's number, for its log and its tests. */
  get pid(): number {
    return this.child.pid ?? 0;
  }

  /** Started, its hub listening: once it says so. Thrown, the process gone, where it does not start, or not within START_MS. */
  static start(start: ServerDeviceStart, o: ServerDeviceProcessOptions): Promise<ServerDeviceProcess> {
    const { file, execArgv } = program();
    // Its id alone on its command line (as its folder's name says it), by which a stale one is told apart (stopStale).
    const child = fork(file, [SERVER_DEVICE_COMMAND, start.id], {
      execArgv: [...execArgv, `--max-old-space-size=${Math.round(o.memoryMb)}`],
      env: deviceEnvironment(start.dir),
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
      // Buffers and Uint8Arrays as they are (its vault key, a page's HTML), not as JSON.
      serialization: 'advanced',
    });
    endWithServer(child);
    const p = new ServerDeviceProcess(child, o);
    const said: string[] = [];
    for (const stream of [child.stdout, child.stderr]) {
      if (!stream) continue;
      createInterface({ input: stream }).on('line', (line) => {
        said.push(line);
        if (said.length > 20) said.shift();
        o.log(line);
      });
    }
    return new Promise<ServerDeviceProcess>((resolve, reject) => {
      let settled = false;
      const limit = o.startMs ?? START_MS;
      let late: string | null = null;
      // Refused once it is gone (`exit`, below), so that none is started on its folder before.
      const timer = setTimeout(() => {
        late = `Its process was not ready within ${limit / 1000} s, and was stopped`;
        o.said(`a server device's process was not ready within ${limit / 1000} s of its start: killed`);
        child.kill('SIGKILL');
      }, limit);
      timer.unref();
      child.on('message', (m: FromDevice) => {
        if (m.t === 'started' && !settled) {
          settled = true;
          clearTimeout(timer);
          p.url = m.url;
          p.token = m.token;
          resolve(p);
        } else if (m.t === 'failed' && !settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error(m.error));
        } else p.heard(m);
      });
      child.once('exit', (code, signal) => {
        const why = signal ? `killed by ${signal}` : `ended (${code})`;
        p.gone(why);
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (late) return reject(new Error(late));
        const last = said.slice(-3).join(' / ');
        reject(new Error(`Its process ${why} as it started${last ? `: ${last}` : ''}`));
      });
      child.once('error', (e) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(e);
      });
      child.send({ t: 'start', start } satisfies ToDevice);
    });
  }

  private heard(m: FromDevice): void {
    if (m.t === 'log') return (m.own ? this.o.said : this.o.log)(m.m);
    if (m.t === 'stopped') {
      this.stopped = { devices: m.devices };
      return;
    }
    if (m.t === 'answer') {
      const c = this.calls.get(m.id);
      if (!c) return;
      this.calls.delete(m.id);
      if (m.error !== undefined) c.reject(new Error(m.error));
      else c.resolve(m.value);
      return;
    }
    if (m.t === 'call' && m.op === 'here') {
      void (async () => {
        let value: DeviceServer | null;
        try {
          value = await this.o.here();
        } catch {
          value = null;
        }
        this.send({ t: 'answer', id: m.id, value });
      })();
    }
  }

  private send(m: ToDevice): boolean {
    if (!this.child.connected) return false;
    try {
      this.child.send(m);
      return true;
    } catch {
      return false;
    }
  }

  private call<T>(op: Call['op'], ...args: Call['args']): Promise<T> {
    if (this.exitedWhy) return Promise.reject(new Error(`Its process ${this.exitedWhy}`));
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      // Not answered within its limit: refused, said, and the process taken as unwell (a stop is bounded by STOP_MS).
      const limit = op === 'stop' ? null : this.o.callMs ?? CALL_MS[op];
      const timer = limit === null ? null : setTimeout(() => {
        if (!this.calls.delete(id)) return;
        const why = `did not answer (${op}) within ${limit / 1000} s`;
        this.unwellWhy ??= why;
        this.o.said(`a server device's process ${why}: taken as unwell, stopped and started again at its next request`);
        reject(new Error(`Its process ${why}`));
      }, limit);
      timer?.unref();
      const settled = () => {
        if (timer) clearTimeout(timer);
      };
      this.calls.set(id, {
        resolve: (v) => {
          settled();
          resolve(v as T);
        },
        reject: (e) => {
          settled();
          reject(e);
        },
      });
      if (!this.send({ t: 'call', id, op, args } as ToDevice)) {
        this.calls.delete(id);
        settled();
        reject(new Error('Its process is not there'));
      }
    });
  }

  /** The process gone: whatever was asked of it refused, and whoever waits on it told. */
  private gone(why: string): void {
    this.exitedWhy = why;
    for (const c of this.calls.values()) c.reject(new Error(`Its process ${why}`));
    this.calls.clear();
    for (const fn of this.onExit.splice(0)) fn(why);
  }

  /** Whether it runs still. */
  get running(): boolean {
    return this.exitedWhy === null;
  }

  /** Why it is taken as unwell (a call it did not answer within its limit), or null: stopped and started again, as one that died is. */
  get unwell(): string | null {
    return this.unwellWhy;
  }

  /** Call `fn` once it has ended, however it did (at once, where it has). */
  exit(fn: (why: string) => void): void {
    if (this.exitedWhy !== null) fn(this.exitedWhy);
    else this.onExit.push(fn);
  }

  /** One of the server's workspaces its person is in copied in (0170), unless held already: its id there, and whether it is new. */
  copyFrom(src: DeviceSource): Promise<{ id: string; added: boolean }> {
    return this.call('copyFrom', src);
  }

  /** What it said as it stopped, however it stopped (asked, or by a signal of its own); null where it said nothing. */
  get said(): ServerDeviceStopped | null {
    return this.stopped;
  }

  workUnderWay(): Promise<boolean> {
    return this.call('workUnderWay');
  }

  async publishedPage(id: string): Promise<PublishedPage | null> {
    const page = await this.call<PublishedPage | null>('publishedPage', id);
    // Its HTML as a Buffer again (the channel gives a Uint8Array).
    return page && 'html' in page ? { ...page, html: Buffer.from(page.html) } : page;
  }

  /**
   * Stopped: its hub closed and, `seal`, its vault key sealed for its person's devices and its copy sealed (not for a
   * server device being removed, whose folder goes); gone once it is, or killed after STOP_MS. What it said as it stopped.
   */
  stop(seal = true): Promise<ServerDeviceStopped | null> {
    this.stopping ??= (async () => {
      if (this.running) {
        const kill = setTimeout(() => {
          this.o.said(`a server device's process did not stop within ${STOP_MS / 60_000} minutes: killed`);
          this.child.kill('SIGKILL');
        }, STOP_MS);
        kill.unref();
        try {
          await this.call('stop', seal).catch(() => undefined);
          await this.exited;
        } finally {
          clearTimeout(kill);
        }
      }
      return this.stopped;
    })();
    return this.stopping;
  }
}

/**
 * A server device's process left by a server that is gone (a crash; a start before the last one's had stopped), found by
 * the lock it holds in its folder: asked to stop (sealing its copy), then killed if it has not within STOP_MS. Only one
 * whose command line says it is one (SERVER_DEVICE_COMMAND and its id): never another process that took its number.
 * Whether one was found.
 */
export async function stopStale(dir: string, id: string, log: (m: string) => void = () => undefined): Promise<boolean> {
  // eslint-disable-next-line kuraa/read-not-absent -- the lock still guards
  const text = await readFile(join(dir, PROCESS_LOCK), 'utf8').catch(() => '');
  const pid = text ? lockHolder(text) : 0;
  if (!pid) return false;
  let args = '';
  try {
    // ps by its whole path (0968), never one in the folder the server was started in.
    args = runProgramSync('ps', ['-o', 'args=', '-p', String(pid)], { timeout: 5000 });
  } catch {
    // No ps (Windows), or gone meanwhile.
  }
  if (!args.includes(SERVER_DEVICE_COMMAND) || !args.includes(id)) return false;
  log(`a server device's process left running (process ${pid}) asked to stop, before its own is started`);
  try {
    process.kill(pid, 'SIGTERM');
  } catch {
    return true;
  }
  const end = Date.now() + STOP_MS;
  while (Date.now() < end) {
    await new Promise((r) => setTimeout(r, 200));
    try {
      process.kill(pid, 0);
    } catch {
      return true;
    }
  }
  try {
    process.kill(pid, 'SIGKILL');
  } catch {
    // Gone.
  }
  return true;
}

// The server device's side ---------------------------------------------------------------------------------------------

/** A server device's signing keys (its own, each workspace's device key): never made anew where its sealed store has lost one. */
const SERVER_DEVICE_SIGNING = { ...SIGNING, lost: 'refuse' as const };
export const serverDeviceKey = (file: string): Promise<SecretPair> => storedPair(file, SERVER_DEVICE_SIGNING, () => crypto.keyPair());
/** Its keys' names in its sealed store, which keep the word of before 0713 (a seat): each is in what seals its key. */
export const storePrefix = (id: string): string => `seat/${id}/`;

/**
 * A server device's process (apps/kuraa's release.ts: `kuraa server-device-process <id>`; serverDeviceMain.ts from the repository):
 * its hub, started as the server says, over the IPC channel the server started it with. Settled, with the code to exit
 * with, once it has stopped.
 */
export function runServerDeviceProcess(): Promise<number> {
  if (!process.send) {
    console.error(`[kuraa] ${SERVER_DEVICE_COMMAND} is started by a server alone, for each person signed in to it`);
    return Promise.resolve(2);
  }
  // What it writes, for whoever runs the server alone (0099), as the server's own.
  process.umask(0o077);
  return new Promise<number>((done) => new DeviceSide(done).listen());
}

class DeviceSide {
  private s: ServerDeviceStart | null = null;
  private vault: Buffer | null = null;
  private hub: RunningHub | null = null;
  private unlock: (() => Promise<void>) | null = null;
  /** Whether its copy was opened (openCopy, by its vault key, under its lock): sealed again as it stops, though its start failed after. */
  private copyOpened = false;
  private stopping: Promise<ServerDeviceStopped> | null = null;
  private nextId = 1;
  private readonly asks = new Map<number, (v: unknown) => void>();

  constructor(private readonly done: (code: number) => void) {}

  private send(m: FromDevice, then?: () => void): void {
    if (!process.connected) return void then?.();
    try {
      process.send!(m, undefined, undefined, () => then?.());
    } catch {
      then?.();
    }
  }

  private log(m: string, own = false): void {
    this.send({ t: 'log', m, ...(own ? { own } : {}) });
  }

  listen(): void {
    process.on('message', (m: ToDevice) => void this.heard(m));
    // The server gone (its channel closed: it crashed, or was killed): stopped as asked to, never left running.
    process.on('disconnect', () => void this.stop(true).then(() => this.done(0)));
    for (const signal of ['SIGTERM', 'SIGINT'] as const) process.on(signal, () => void this.stop(true).then(() => this.done(0)));
    lastResort({ log: (m) => this.log(m), save: async () => this.hub?.hub.saveAll(), stop: () => void this.stop(true).then(() => this.done(1)), stopOnException: true });
  }

  private async heard(m: ToDevice): Promise<void> {
    if (m.t === 'start') {
      try {
        const { url, token } = await this.start(m.start);
        this.send({ t: 'started', url, token });
      } catch (e) {
        // Its copy sealed again where this start had opened it (a vouch that cannot be read, a hub that does not start):
        // nothing of its person's left plain on the disk until some later start succeeds and stops (sealedCopy.ts).
        await this.stop(this.copyOpened).catch(() => undefined);
        this.send({ t: 'failed', error: (e as Error).message }, () => this.done(1));
      }
      return;
    }
    if (m.t === 'answer') {
      this.asks.get(m.id)?.(m.value ?? null);
      this.asks.delete(m.id);
      return;
    }
    try {
      const value = await this.answer(m);
      this.send({ t: 'answer', id: m.id, value }, m.op === 'stop' ? () => this.done(0) : undefined);
    } catch (e) {
      this.send({ t: 'answer', id: m.id, error: (e as Error).message }, m.op === 'stop' ? () => this.done(1) : undefined);
    }
  }

  private async answer(m: Call): Promise<unknown> {
    const hub = this.hub?.hub;
    if (m.op === 'stop') {
      await this.stop(m.args[0]);
      return null;
    }
    if (!hub) throw new Error('Not started');
    if (m.op === 'workUnderWay') return hub.workUnderWay();
    if (m.op === 'publishedPage') return hub.nodes.publishedPage(m.args[0]);
    if (m.op === 'copyFrom') {
      const before = new Set(hub.list().map((x) => x.id));
      const got = await hub.joining.copyFrom(m.args[0]);
      return { id: got.id, added: !before.has(got.id) };
    }
    throw new Error('No such call');
  }

  /** How long the server is given to say what `here` asks: a page's Your servers not held up by a server that is going. */
  private static readonly HERE_MS = 5000;

  /** This server as its person's Your servers shows it (0539), asked of the server. */
  private here(): Promise<DeviceServer | null> {
    if (!process.connected) return Promise.resolve(null);
    const id = this.nextId++;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.asks.delete(id);
        resolve(null);
      }, DeviceSide.HERE_MS);
      timer.unref();
      this.asks.set(id, (v) => {
        clearTimeout(timer);
        resolve(v as DeviceServer | null);
      });
      this.send({ t: 'call', id, op: 'here' });
    });
  }

  private async start(s: ServerDeviceStart): Promise<{ url: string; token: string }> {
    if (this.s) throw new Error('Started already');
    this.s = s;
    const dir = s.dir;
    // One process to a server device's folder: another holding it (one left by a crash) refuses this one.
    const lock = await lockForProcess(join(dir, PROCESS_LOCK));
    if ('heldBy' in lock) throw new Error(`Another process (${lock.heldBy}) runs this server device still`);
    this.unlock = lock.release;
    if (s.vault) {
      this.vault = Buffer.from(s.vault);
      // Its keys sealed (0709): opened by what its person brought, for as long as it runs, in this process alone.
      useFolderKeyStore(dir, new ServerDeviceKeyStore(dir, s.id, this.vault), { prefix: storePrefix(s.id), log: (m) => this.log(`server devices: ${m}`, true) });
      // Its copy, sealed as it last stopped (0073, step 4b), opened with the same key, before its hub reads it.
      const at = Date.now();
      const opened = await openCopy(dir, s.id, this.vault);
      this.copyOpened = true;
      if (opened === 'opened') this.log(`${s.name}'s copy on their server device opened, in ${Date.now() - at} ms`, true);
      else if (opened === 'plain') this.log(`${s.name}'s server device found its copy plain, as a stop cut short left it: used, and sealed as it next stops`, true);
    }
    const signing = await serverDeviceKey(join(dir, 'signing.json'));
    const vouched = readVouched(JSON.parse(await readFile(join(dir, 'vouch.json'), 'utf8')), signing.publicKey.toString('hex'));
    if (!vouched) throw new Error('Make this server one of your devices again');
    // A device of its person's, by their identity's statement for it (0702), never a key held for them.
    const who: Pick<PeerOptions, 'person' | 'vouched' | 'revokedFile'> = { vouched, person: null, revokedFile: join(dir, 'revoked.json') };
    const run = s.runCode;
    const deviceKeyOf = (workspace: string) => {
      if (!/^[0-9a-f]{16,64}$/.test(workspace)) throw new Error('Not a workspace id');
      return join(dir, 'devices', `${workspace}.json`);
    };
    this.hub = await startHub({
      root: join(dir, 'workspaces'),
      // Its own folder its person's (0781): the box and X-Wing keys its statement names (box.json, xwing.json, beside its
      // signing key), never those of the server process's own person.
      personFile: join(dir, 'person.json'),
      host: '127.0.0.1',
      port: 0,
      owner: false,
      create: false,
      // Its person's backups (0382): their tokens in the server device's own folder, beside its keys. Its person's devices
      // (0385): their pairings, and what the Devices feature keeps for them, in the same folder. Each component on or off
      // as its person and the server's owner set it (0699, 0950), no longer by a switch of the server's.
      deviceBackups: { credentials: join(dir, 'credentials') },
      deviceCredentials: { folder: join(dir, 'credentials') },
      deviceName: `On ${s.server}`,
      ...(s.staticDir ? { staticDir: s.staticDir } : {}),
      deviceKeyFor: (workspace) => serverDeviceKey(deviceKeyOf(workspace)),
      // Taken out of it and invited back, it joins as a new device, as the server does (0933).
      forgetDeviceKey: (workspace) => forgetKeyFile(deviceKeyOf(workspace)),
      // Formats and features to read with, and what renders (0427 §6: the features that run code, their engines on
      // only where the server runs code, 0368, for its person alone: 0073, step 4b). The kinds of device where server devices keep their people's
      // credentials (0385: a tablet's pairing, 0427 §4), each on as its person and the server's owner set it (0950). The
      // personal backup (0382) is the core's since 0422, with deviceBackups above. Zotero and the voices are a computer's (0427): not a server device's.
      // Its code components' options (1000 M1), as the server's.
      componentOptions: run ? optionFlags({ option: run.options, podman: run.podman }) : [],
      ...(s.codeOptions ? { keptComponentOptions: () => s.codeOptions! } : {}),
      hosts: {
        // Kuraa's formats (0634: the host has none of its own), their services and manifests.
        types: standardTypes,
        formatServices: standardFormatServices,
        features: [...standardFeatures, ...codeFeatures, ...deviceKinds],
        manifests: [...standardManifests, ...codeManifests, ...deviceKindManifests, ...standardFormatManifests],
        languages: standardLanguages,
        ...(s.timings ? { timings: s.timings } : {}),
        // Its person's code, where the server runs code (0073, step 4b): with its engines, sandboxed as it is, for their
        // devices alone; none where it runs none.
        run: run ? {
          engines: run.engines,
          runFor: 'own',
          ...(run.environment ? { environment: run.environment } : {}),
          ...(run.maxRunMinutes !== undefined ? { maxRunMs: run.maxRunMinutes * 60_000 } : {}),
          ...(run.components ? { components: run.components } : {}),
        } : { engines: [] },
      },
      peers: { ...s.peers, ...who, signing, lan: false, computer: `server-device:${s.id}` } as PeerOptions,
      // Its person's settings (0384): taken from the store their identity's word names.
      you: { dir: join(dir, 'you'), serverDevice: { source: () => youSource(dir) } },
      deviceServer: () => this.here(),
      // Your workspaces as last listed for it (0649), kept beside its keys, so its page offers them after it starts again.
      serverDeviceListed: join(dir, 'yours-listed.json'),
      log: (m) => this.log(m),
    });
    this.log(`${s.name}'s server device started (process ${process.pid})`, true);
    return { url: this.hub.url, token: this.hub.token };
  }

  /**
   * Stopped, once: its vault key sealed for each device of its person's as their workspaces name them now (0073, step 4b),
   * read from its hub before it closes; its hub closed; its copy sealed (`seal`): nothing of its person's left plain on the
   * disk, and where that fails, left plain and said, sealed as it next stops; its keys let go of.
   */
  private stop(seal: boolean): Promise<ServerDeviceStopped> {
    this.stopping ??= (async () => {
      // Never longer than the server waits for it.
      setTimeout(() => this.done(1), STOP_MS).unref();
      const s = this.s;
      const vault = this.vault;
      let devices: Record<string, string> | null = null;
      if (this.hub && s && vault && seal) {
        try {
          devices = {};
          for (const [box, key] of await this.hub.hub.nodes.sealsOf(s.person)) {
            // To X-Wing keys alone (0871): a device of theirs that names none is sealed nothing.
            if (/^[0-9a-f]{64}$/.test(box) && /^[0-9a-f]{2432}$/.test(key)) devices[box] = sealToKey(key, vault, 'kuraa-server-device-vault');
          }
        } catch (e) {
          devices = null;
          this.log(`could not seal a server device's key for its person's devices: ${(e as Error).message}`, true);
        }
      }
      await this.hub?.close().catch((e: Error) => this.log(`could not stop a server device: ${e.message}`, true));
      this.hub = null;
      if (s && vault && seal) {
        const at = Date.now();
        try {
          const size = await sealCopy(s.dir, s.id, vault);
          if (size !== null) this.log(`${s.name}'s copy on their server device sealed (${Math.round(size / 1024)} KiB, in ${Date.now() - at} ms)`, true);
        } catch (e) {
          this.log(`could not seal ${s.name}'s copy on their server device, left plain until it next stops: ${(e as Error).message}`, true);
        }
      }
      // Its keys closed again (0709): nothing of them open once it stops.
      if (s) {
        useFolderKeyStore(s.dir, null, { prefix: storePrefix(s.id) });
        forgetHeld(storePrefix(s.id));
      }
      vault?.fill(0);
      this.vault = null;
      await this.unlock?.().catch(() => undefined);
      this.unlock = null;
      // Said, whatever stopped it (the server asking, or a signal of its own): the server keeps these seals (vault.json).
      await new Promise<void>((r) => this.send({ t: 'stopped', devices }, r));
      return { devices };
    })();
    return this.stopping;
  }
}

/** Where a server device takes its person's settings' store from (0384): what their computer gave with its approval, checked again. */
async function youSource(dir: string): Promise<YouSource | null> {
  try {
    return forServerDevice(JSON.parse(await readFile(join(dir, 'you-source.json'), 'utf8')));
    // eslint-disable-next-line kuraa/read-not-absent -- no settings source
  } catch {
    return null;
  }
}
