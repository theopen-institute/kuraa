// What a device's app does alike around the hubs it runs (0613 2G): a computer's (apps/tauri/src/host.ts, over its
// shell's stdin and stdout) and a phone's (host-bare's phone.ts, over Bare's channel to the app). Each entry keeps its
// transport and what is its own alone (a computer's flags, Components folder and data folder held; a phone's folders in
// and out of the Files app's sight, its rounds in the background); here: what the device's hubs share (what it saves,
// 0389; its memory, 0401; the app's platform, 0391), each person's hub started with what every device gives it, and
// where it listens kept from one start to the next (0244). What every device's host does alike before (its log kept,
// errors nothing caught borne, its memory and network heard, its data folder held) is its start's, which the entry is
// given (deviceStart.ts, 1000 S1). Node's and Bare's alike: only Node's modules Bare's runtime maps.
import { dirname, join } from 'node:path';
import { createServer } from 'node:net';
import { appPlatform, type AppCall, type AppPlatform } from './appPlatform.js';
import { DeviceBudget } from './budget.js';
import { randomBytes } from './base/crypto.js';
import { JsonStore } from './json-store.js';
import { DeviceHub, type DeviceHubOptions, type PersonStart } from './deviceHub.js';
import { FIRST } from './devicePeople.js';
import { startHub, type AppHubOptions, type RunningHub } from './hub.js';
import type { DeviceStart } from './deviceStart.js';
import type { DeviceMemory } from './memory.js';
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

/**
 * Where a hub listens, kept in its file: in the file's turn, written whole and readable by this user alone, for it holds
 * the code (JsonStore, 1000 S6). None only where none is kept, or what is there is not one (set aside before one is
 * written in its place); one that cannot be read now is thrown, never a new code made over it (0832).
 */
const addressIn = (file: string) =>
  new JsonStore<Kept>(() => file, {
    private: true,
    read: (text) => {
      const kept = text === null ? {} : (JSON.parse(text) as unknown);
      if (!kept || typeof kept !== 'object' || Array.isArray(kept)) throw new Error('not an address');
      return kept as Kept;
    },
    write: (v) => `${JSON.stringify(v, null, 2)}\n`,
  });

/**
 * Whether nothing listens on a port at an address: it is taken for a moment, and let go. By `listen(port, host)`, the
 * form Bare's net takes too (an options object it does not). Said in a turn after the one it closed in (1091): Bare's
 * TCP tells that a server has closed before it has let go of it, and one made meanwhile, as a hub listening at once is,
 * may be given its memory and refused ("Teardown callback has already been registered").
 */
export function portFree(port: number, host = '127.0.0.1'): Promise<boolean> {
  return new Promise((done) => {
    const said = (free: boolean) => setImmediate(() => done(free));
    const probe = createServer();
    probe.once('error', () => said(false));
    probe.listen(port, host, () => probe.close(() => said(true)));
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
  const kept = await addressIn(file).get();
  const token = usableToken(kept.token) ? kept.token : newHubToken();
  const port = usablePort(kept.port) && (await portFree(kept.port, host)) ? kept.port : 0;
  if (token !== kept.token) await keepAddress(file, { port: usablePort(kept.port) ? kept.port : undefined, token });
  return { port, token };
}

/** Keep the port a hub listens on (any, the first time, or since the one kept was taken), with its code. */
export async function keepPort(file: string, url: string, token: string): Promise<void> {
  const port = Number(new URL(url).port);
  if (!usablePort(port)) return;
  await keepAddress(file, { port, token }, (kept) => kept.port === port && kept.token === token);
}

/** Kept whole, in the file's turn (`already`: nothing written where what is kept says it already). */
async function keepAddress(file: string, address: { port: number | undefined; token: string }, already?: (kept: Kept) => boolean): Promise<void> {
  try {
    await addressIn(file).change((kept) => (already?.(kept) ? undefined : address));
  } catch (e) {
    // Not kept: the hub still listens, at another address next time.
    console.error(`[device] could not keep the hub's address: ${(e as Error).message}`);
  }
}

// ---- The log ----

// Kept by the start every device's host passes through (deviceStart.ts, 1000 S1).
export { consoleLine, keepConsole, LOG_MAX, type ConsoleLevel } from './deviceStart.js';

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
    // The device's one key (1040), this person's here: beside their identity.
    deviceKeyFile: join(dirname(person.file), 'device-key.json'),
  });
  if (kept) await keepPort(kept, started.url, started.token);
  return started;
}

// ---- The device's hubs together ----

export interface DeviceEntryOptions extends Omit<DeviceHubOptions, 'start' | 'memory' | 'device'> {
  /**
   * The device's host as it started (deviceStart): its memory the hubs', errors nothing caught saving every hub's edits,
   * the network changing told each hub.
   */
  begun: DeviceStart;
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
}

/** The device's hubs, each person's started by `startDeviceHub` with what the app says of it. */
export function deviceEntry(o: DeviceEntryOptions): DeviceEntry {
  const { begun, tell, platform: report, hubFor, started, ...rest } = o;
  const shared: DeviceShared = { budget: new DeviceBudget(), memory: begun.memory, platform: appPlatform(report, tell), state: new Device() };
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
  // An error nothing caught: every hub's edits saved that can be (deviceStart's errors).
  begun.saves(async () => void (await Promise.all(device.all().map((h) => h.hub.saveAll()))));
  // The network changed under the device (0985): each hub's workspaces' devices looked up in a moment.
  begun.onNetwork(() => {
    for (const h of device.all()) h.hub.networkChanged();
  });
  return { ...shared, device };
}
