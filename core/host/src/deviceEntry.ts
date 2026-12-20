// What a device's app does alike around the hubs it runs (0613 2G): a computer's (apps/tauri/src/host.ts, over its
// shell's stdin and stdout) and a phone's (host-bare's phone.ts, over Bare's channel to the app). Each entry keeps its
// transport and what is its own alone (a computer's flags, Components folder and data folder held; a phone's folders in
// and out of the Files app's sight, its rounds in the background); here: what the device's hubs share (what it saves,
// 0389; its memory, 0401; the app's platform, 0391), each person's hub started with what every device gives it, where
// it listens kept from one start to the next (0244), what is said on the console kept in the log, and errors nothing
// caught borne (lastresort.ts). Node's and Bare's alike: only Node's modules Bare's runtime maps.
import { chmodSync, createWriteStream, existsSync, mkdirSync, renameSync, statSync, writeFileSync, type WriteStream } from 'node:fs';
import { createServer } from 'node:net';
import { dirname } from 'node:path';
import { format } from 'node:util';
import { appPlatform, type AppCall, type AppPlatform } from './appPlatform.js';
import { DeviceBudget } from './budget.js';
import { randomBytes } from './base/crypto.js';
import { readIfThereSync } from './base/files.js';
import { DeviceHub, type DeviceHubOptions, type PersonStart } from './deviceHub.js';
import { FIRST } from './devicePeople.js';
import { startHub, type AppHubOptions, type RunningHub } from './hub.js';
import { lastResort } from './lastresort.js';
import { DeviceMemory } from './memory.js';
import { Device } from './device.js';
import { youDir } from './youStore.js';

// ---- Where a hub listens, kept (0244) ----

/** Where a hub is to listen, and with which access code. */
export interface HubAddress {
  /** The port to listen on: the one kept, if free; else 0, any. */
  port: number;
  token: string;
}

interface Kept {
  port?: unknown;
  token?: unknown;
}

function readKept(file: string): Kept {
  // None only where none is kept, or what is there is not one (0832): one that cannot be read now is thrown, never a
  // new code made over it.
  const text = readIfThereSync(file);
  if (text === null) return {};
  try {
    const kept = JSON.parse(text) as unknown;
    return kept && typeof kept === 'object' ? (kept as Kept) : {};
  } catch {
    return {};
  }
}

/**
 * Whether nothing listens on a port at an address: it is taken for a moment, and let go. By `listen(port, host)`, the
 * form Bare's net takes too (an options object it does not).
 */
export function portFree(port: number, host = '127.0.0.1'): Promise<boolean> {
  return new Promise((done) => {
    const probe = createServer();
    probe.once('error', () => done(false));
    probe.listen(port, host, () => probe.close(() => done(true)));
  });
}

/** An access code as the hub makes one (hub.ts). */
export const newHubToken = (): string => randomBytes(18).toString('base64url');

/** A port as one is kept: a whole number a program may listen on. */
const usablePort = (p: unknown): p is number => typeof p === 'number' && Number.isInteger(p) && p > 0 && p < 65536;

/** A code as one is kept: long enough not to be guessed. */
const usableToken = (t: unknown): t is string => typeof t === 'string' && t.trim().length >= 16;

/**
 * Where a hub listens and with which code, kept in `file` from one start to the next (0244), so that a page of its
 * (a browser it was opened in, a phone's web view) finds it again by its address and keeps what it keeps by it: the
 * port kept, if it is free (else any, kept once listened on: `keepPort`), the code made and kept the first time.
 */
export async function hubAddress(file: string, host = '127.0.0.1'): Promise<HubAddress> {
  const kept = readKept(file);
  const token = usableToken(kept.token) ? kept.token : newHubToken();
  const port = usablePort(kept.port) && (await portFree(kept.port, host)) ? kept.port : 0;
  if (token !== kept.token) keepAddress(file, { port: usablePort(kept.port) ? kept.port : undefined, token });
  return { port, token };
}

/** Keep the port a hub listens on (any, the first time, or since the one kept was taken), with its code. */
export function keepPort(file: string, url: string, token: string): void {
  const port = Number(new URL(url).port);
  if (!usablePort(port)) return;
  const kept = readKept(file);
  if (kept.port === port && kept.token === token) return;
  keepAddress(file, { port, token });
}

/** Kept whole (a file written beside it, then put in its place), readable by this user alone: it holds the code. */
function keepAddress(file: string, address: { port: number | undefined; token: string }): void {
  try {
    mkdirSync(dirname(file), { recursive: true });
    const partial = `${file}.${process.pid}.tmp`;
    // eslint-disable-next-line kuraa/write-whole -- written beside it and renamed; the hub's address, made again at each start
    writeFileSync(partial, `${JSON.stringify(address, null, 2)}\n`, { mode: 0o600 });
    chmodSync(partial, 0o600);
    renameSync(partial, file);
  } catch (e) {
    // Not kept: the hub still listens, at another address next time.
    console.error(`[device] could not keep the hub's address: ${(e as Error).message}`);
  }
}

// ---- The log ----

/** The console's levels, each of which is kept. */
export type ConsoleLevel = 'log' | 'info' | 'warn' | 'error' | 'debug';
const LEVELS: ConsoleLevel[] = ['log', 'info', 'warn', 'error', 'debug'];

/** How large a log grows before it is put aside (`<name>.old.log`) as the next start begins, and the most one start writes. */
export const LOG_MAX = 5 * 1024 * 1024;

/**
 * A line of the console as it is written out and kept (0966): a control character but a tab and a new line written as an
 * escape (`\x1b`), a line break of any other kind (`\r`, U+0085, U+2028, U+2029) made a new line, and each line after the
 * first indented, the first never beginning `@kuraa`: so that no line of it begins as one an app reading the host's
 * output takes for its own (the desktop app's), whatever it holds (a name of a file another device sent).
 */
export function consoleLine(text: string): string {
  const out = text
    .replace(/\r\n?|[\u0085\u2028\u2029]/g, '\n')
    .replace(/[\x00-\x08\x0b-\x1f\x7f]/g, (c) => `\\x${c.charCodeAt(0).toString(16).padStart(2, '0')}`)
    .replace(/\n/g, '\n  ');
  return out.startsWith('@kuraa') ? ` ${out}` : out;
}

/**
 * What the console says, from now on, also in a log file (`file`: put aside at its start where it has grown past
 * LOG_MAX, at most that written by this process, each line with its time) and to `also` (a phone's app, whose worklet
 * has no console anyone sees); and on, as consoleLine writes it. Returns the log file, or null where it could not be
 * opened (the console is then teed to `also` alone).
 */
export function keepConsole(o: { file?: string; also?: (line: string, level: ConsoleLevel) => void; max?: number }): string | null {
  const max = o.max ?? LOG_MAX;
  let out: WriteStream | null = null;
  if (o.file) {
    try {
      mkdirSync(dirname(o.file), { recursive: true });
      // eslint-disable-next-line kuraa/read-not-absent -- a log not turned over this once
      if (existsSync(o.file) && statSync(o.file).size > max) renameSync(o.file, o.file.replace(/(\.log)?$/, '.old.log'));
      out = createWriteStream(o.file, { flags: 'a' });
      out.on('error', () => undefined);
      // eslint-disable-next-line kuraa/read-not-absent -- the log file only
    } catch {
      out = null;
    }
  }
  if (!out && !o.also) return null;
  let written = 0;
  for (const level of LEVELS) {
    const was = console[level].bind(console);
    console[level] = (...args: unknown[]) => {
      // As one text, made safe (consoleLine), whatever it was given.
      const line = consoleLine(format(...args));
      was(line);
      if (out && written <= max) {
        const kept = `${new Date().toISOString()} ${line}\n`;
        written += kept.length;
        out.write(kept);
      }
      try {
        o.also?.(line, level);
      } catch {
        // The app's channel closed: the app is ending.
      }
    };
  }
  return out ? o.file! : null;
}

// ---- Each person's hub ----

/** What a device's hubs share: given each one it starts. */
export interface DeviceShared {
  /** What the device saves (0389), told by its app. */
  budget: DeviceBudget;
  /** What the device says of its memory (0401), told by its app. */
  memory: DeviceMemory;
  /** The app's platform, for the host (0391). */
  platform: AppPlatform;
  /** The device's own state (device.ts, 0831 R7): every hub's, closed as they all stop (DeviceHub.stop). */
  state: Device;
}

/** What every device's hubs are given here (startDeviceHub), not by their app. */
type GivenHere = 'host' | 'port' | 'token' | 'people' | 'systemSearch' | 'budget' | 'memory' | 'device' | 'platform' | 'you' | 'personFile';

/** A person's hub, as only their device's app says it. */
export interface DeviceHubFor {
  /**
   * Where it listens: a file it is kept in from one start to the next (0244: `hubAddress`, `keepPort`), or the port
   * and code given.
   */
  address: { keptIn: string } | HubAddress;
  /** Its other options: where their workspaces are, their settings, the features it has, what it serves, its log. */
  hub: Omit<AppHubOptions, GivenHere>;
}

/**
 * A person's hub on a device (0402, 0479), on loopback, its person's own: their identity's file (`personFile`), their
 * settings' workspace (`you`), who else is on the device (`people`) and their record of the system's search in their
 * own data; the device's budget, memory and platform; where it listens kept, where it is (`address.keptIn`).
 */
export async function startDeviceHub(person: PersonStart, shared: DeviceShared, own: DeviceHubFor): Promise<RunningHub> {
  const kept = 'keptIn' in own.address ? own.address.keptIn : null;
  const address = kept ? await hubAddress(kept) : (own.address as HubAddress);
  const started = await startHub({
    ...own.hub,
    // Who is signed in, and their system's search record, in their own data: each person's documents theirs (0479).
    ...(person.people ? { people: person.people, systemSearch: { owner: person.first ? FIRST : person.folder } } : {}),
    // Loopback: the person using the device is its owner (Preferences, Open a folder…, identity, online copy).
    host: '127.0.0.1',
    port: address.port,
    token: address.token,
    budget: shared.budget,
    memory: shared.memory,
    device: shared.state,
    // The app's platform, for the host (0391): the system's notifications, while no page is in front.
    platform: shared.platform.platform,
    // Your settings' workspace (0205), beside your identity.
    you: { dir: youDir(person.file) },
    // Whose hub it is (0479): their identity's file, never a default for the whole process.
    personFile: person.file,
  });
  if (kept) keepPort(kept, started.url, started.token);
  return started;
}

// ---- The device's hubs together ----

export interface DeviceEntryOptions extends Omit<DeviceHubOptions, 'start' | 'memory' | 'device'> {
  /** A line to the app, by the entry's transport: the platform's calls to it. */
  tell(call: AppCall): void;
  /** What the app offers its host of the platform (its report, KURAA_PLATFORM); none where no app is there to ask. */
  platform?: unknown;
  /** A person's hub, as only this device says it (after anything it does first). */
  hubFor(person: PersonStart): Promise<DeviceHubFor>;
  /** A person's hub started (after it is kept where it listens). */
  started?(person: PersonStart, hub: RunningHub): void;
}

/** A device's app's hubs (DeviceHub), with what they share and how the app tells them of it. */
export interface DeviceEntry extends DeviceShared {
  device: DeviceHub;
  /**
   * Errors nothing caught, from now on (lastresort.ts): said, every hub's edits saved that can be, and the app goes on;
   * errors coming too fast `stop` it, saving first.
   */
  bearErrors(o: { log(m: string): void; stop(): void }): () => void;
}

/** The device's hubs, each person's started by `startDeviceHub` with what the app says of it. */
export function deviceEntry(o: DeviceEntryOptions): DeviceEntry {
  const { tell, platform: report, hubFor, started, ...rest } = o;
  const shared: DeviceShared = { budget: new DeviceBudget(), memory: new DeviceMemory(), platform: appPlatform(report, tell), state: new Device() };
  const device = new DeviceHub({
    ...rest,
    memory: shared.memory,
    device: shared.state,
    start: async (person) => {
      const h = await startDeviceHub(person, shared, await hubFor(person));
      started?.(person, h);
      return h;
    },
  });
  return {
    ...shared,
    device,
    bearErrors: ({ log, stop }) => lastResort({ log, save: async () => void (await Promise.all(device.all().map((h) => h.hub.saveAll()))), stop }),
  };
}
