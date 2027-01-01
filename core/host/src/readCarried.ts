// What the person has made of their notifications (1113 §3: seen, dismissed), carried between their devices in their
// settings' store. Each device writes a file of its own there (`notifications/<its key>/read.json`), so that no two
// devices ever write one file and nothing is merged; what a device takes is the later of each entry across the files.
//
// A file is sealed with the settings key (0206, 0454), which the person's computers have and no server has: the store
// is kept by servers too, and the keys in it name workspaces, components and what a notification was about. And it is
// signed by the device that wrote it and taken only where a key of the person's signed it, as each of their settings
// is and by the same signature (0673: the file is a setting as it is kept, under a name of its device's own): a server
// could else say a notification was dismissed.
//
// A notification's key in a device's list names its workspace as that device does; in the store it names it by the
// workspace's own id, the same on every device. What is of a workspace not shared with other devices is not carried.
// A device's file only grows, but for what is thirty days old: what it wrote before stays there though the device
// cannot name its workspace now (its folder away, the workspace not open yet).
// One not written for thirty days says nothing any more, and a device you removed is not asked: another of your devices
// takes their files away as it writes its own (1142).
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { absent } from './base/files.js';
import { stable } from './featureFiles.js';
import type { HostPorts } from './host-ports.js';
import { EVENTS_KEPT_MS, type NotificationList, type ReadEntries, type ReadEntry } from './notificationList.js';
import { seal, unsealAny } from './sealing.js';
import { signKept, verdictOf, type Judge } from './settingsTaken.js';
import type { SigningKey } from './signer.js';
import type { Kept } from './you.js';

/** Where the devices' files are in the store, and each one's name in its device's folder. */
export const READ_DIR = 'notifications';
export const READ_FILE = 'read.json';
/** The most a device's file may be. */
const MOST_TEXT = 8_000_000;
const DEVICE = /^[0-9a-f]{64}$/;
/** The name a device's file is sealed and signed under, as a setting's (0673): none of your settings', and no other device's. */
const settingOf = (device: string) => `notifications-read:${device}`;

/** The settings key to seal with now, and those that open what was sealed (it among them, first). */
export interface ReadKeys {
  seal: Buffer;
  open: readonly Buffer[];
}

const when = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const later = (a: number | undefined, b: number | undefined): number | undefined => (a === undefined ? b : b === undefined ? a : Math.max(a, b));

/** Entries as they are: each a seen or a dismissed time, or both; anything else left out. */
function entriesOf(given: unknown): ReadEntries {
  const out: ReadEntries = {};
  if (!given || typeof given !== 'object' || Array.isArray(given)) return out;
  for (const [key, e] of Object.entries(given as Record<string, ReadEntry | null>)) {
    const seen = when(e?.seen);
    const dismissed = when(e?.dismissed);
    if (seen !== undefined || dismissed !== undefined) out[key] = { ...(seen !== undefined ? { seen } : {}), ...(dismissed !== undefined ? { dismissed } : {}) };
  }
  return out;
}

/** Entries written one way, whatever order they were made in: what two states are the same by. */
export const readCanonical = (read: ReadEntries): string => stable(read);

/** A device's file: what its person made of their notifications there and when, sealed with the settings key and signed by its key as a setting is (`signKept`). */
export function readFileText(read: ReadEntries, signing: SigningKey, at: number, key: Buffer): string {
  const name = settingOf(signing.publicKey.toString('hex'));
  return stable(signKept(name, { value: seal(key, entriesOf(read), name), at }, signing));
}

/**
 * What a device's file says, where it is to be taken: the file of the device it says it is (`device`, its folder's
 * name), signed by that key over what it holds, a key of the person's (this device's, or one of the judge's `mine`),
 * and opened by one of the settings keys here. Null otherwise.
 */
export function readFileSaid(text: string, device: string, judge: Judge, keys: readonly Buffer[]): ReadEntries | null {
  const file = signedFile(text, device, judge);
  const opened = file && unsealAny(keys, file.value, settingOf(device));
  return opened ? entriesOf(opened.value) : null;
}

/** A device's file as it is kept, where it is that device's and signed by its key, a key of the person's by `judge`; null otherwise. */
function signedFile(text: string, device: string, judge: Judge): { value: string; at: number } | null {
  if (text.length > MOST_TEXT) return null;
  let file: Partial<Kept> | null;
  try {
    file = JSON.parse(text) as Partial<Kept> | null;
  } catch {
    return null;
  }
  const at = when(file?.at);
  if (!file || typeof file !== 'object' || file.by !== device || typeof file.sig !== 'string' || typeof file.value !== 'string' || at === undefined) return null;
  // Signed for this device's file alone (its name is in what is signed): no setting of yours passes for it, nor another device's file.
  return verdictOf(settingOf(device), { value: file.value, at, by: device, sig: file.sig }, judge) === 'yours' ? { value: file.value, at } : null;
}

/** What the store is kept in, for a device's file to be written (0792 R1: its port). */
type ReadHost = Pick<HostPorts, 'dir' | 'replaceFolder'>;

/** Every device's entries in the store, those to be taken (`readFileSaid`), this device's among them. */
export async function readStatesSaid(dir: string, judge: Judge, keys: readonly Buffer[]): Promise<ReadEntries[]> {
  return (await deviceFiles(dir)).map(({ device, text }) => readFileSaid(text, device, judge, keys)).filter((e) => e !== null);
}

/** Each device's file in the store, as it is. */
async function deviceFiles(dir: string): Promise<{ device: string; text: string }[]> {
  // None only where there is no folder of them (0832): one that cannot be read now is thrown.
  const devices = (await readdir(join(dir, READ_DIR), { withFileTypes: true }).catch((e) => absent(e, []))).filter((e) => e.isDirectory() && DEVICE.test(e.name)).map((e) => e.name);
  const out: { device: string; text: string }[] = [];
  for (const device of devices) {
    const text = await readFile(join(dir, READ_DIR, device, READ_FILE), 'utf8').catch((e) => absent(e, null));
    if (text !== null) out.push({ device, text });
  }
  return out;
}

/**
 * The files of other devices that say nothing any more taken away (1142): one last written longer ago than anything is
 * kept (by its own signed date), and that of a device surely not yours now, which is not read. A device that comes back
 * writes its own again.
 */
export async function clearReadStates(host: ReadHost, judge: Judge, at: number): Promise<void> {
  for (const { device, text } of await deviceFiles(host.dir)) {
    if (device === judge.me) continue;
    // Its date as the device itself signed it, whoever's it is.
    const written = signedFile(text, device, { me: device, mine: null, gone: null })?.at;
    if (!judge.gone?.has(device) && (written === undefined || written >= at - EVENTS_KEPT_MS)) continue;
    await host.replaceFolder(`${READ_DIR}/${device}`, [], { message: 'What a device not used for a month had seen of your notifications, taken away', by: null });
  }
}

/**
 * This device's file written, committed at once, where it would say anything other than it does; none made to say
 * nothing. What it said before stays, the later of each, until thirty days old: a device that cannot name a
 * workspace now takes nothing it said of it back.
 */
export async function saveReadState(host: ReadHost, read: ReadEntries, signing: SigningKey, at: number, keys: ReadKeys): Promise<void> {
  const device = signing.publicKey.toString('hex');
  const folder = `${READ_DIR}/${device}`;
  const was = await readFile(join(host.dir, folder, READ_FILE), 'utf8').catch((e) => absent(e, null));
  const before = was === null ? null : readFileSaid(was, device, { me: device, mine: null, gone: null }, keys.open);
  const now = entriesOf(read);
  const since = at - EVENTS_KEPT_MS;
  for (const [key, e] of Object.entries(before ?? {})) {
    const seen = later(e.seen, now[key]?.seen);
    const dismissed = later(e.dismissed, now[key]?.dismissed);
    if (Math.max(seen ?? 0, dismissed ?? 0) >= since) now[key] = { ...(seen !== undefined ? { seen } : {}), ...(dismissed !== undefined ? { dismissed } : {}) };
  }
  if (before ? readCanonical(before) === readCanonical(now) : was === null && !Object.keys(now).length) return;
  await host.replaceFolder(folder, [{ path: `${folder}/${READ_FILE}`, text: readFileText(now, signing, at, keys.seal) }], { message: 'What you have seen of your notifications', by: null });
}

/** A key's source, its workspace and the rest, as it is written: `source:workspace:key`. */
function keyParts(key: string): { source: string; workspace: string; rest: string } | null {
  const a = key.indexOf(':');
  const b = a < 0 ? -1 : key.indexOf(':', a + 1);
  return b < 0 ? null : { source: key.slice(0, a), workspace: key.slice(a + 1, b), rest: key.slice(b + 1) };
}

/** Entries with their keys' workspaces named another way (`as`: undefined, the entry left out); those of no workspace as they are. */
function renamed(read: ReadEntries, as: (workspace: string) => string | undefined): ReadEntries {
  const out: ReadEntries = {};
  for (const [key, e] of Object.entries(read)) {
    const k = keyParts(key);
    if (!k) continue;
    const workspace = k.workspace ? as(k.workspace) : '';
    if (workspace !== undefined) out[`${k.source}:${workspace}:${k.rest}`] = e;
  }
  return out;
}

/** The store as the carrier reaches it: null where your settings are not kept here now, or nothing is signed here. */
export interface ReadStore {
  /** Every device's entries, as the person's keys said them; null where they cannot be read now. */
  all(): Promise<ReadEntries[] | null>;
  /** This device's written; false where it cannot be now. */
  save(read: ReadEntries): Promise<boolean>;
}

export interface ReadCarrierOptions {
  list: Pick<NotificationList, 'readState' | 'takeRead'>;
  store(): ReadStore | null;
  /**
   * The workspaces on this device that have an id of their own, the same on every device: that id, by each one's id
   * here. Asked at each round, as they are then.
   */
  ids(): Promise<ReadonlyMap<string, string>>;
  log(message: string): void;
}

/**
 * Carries the device's read state to the store and takes the other devices' from it, one round after another: a round
 * asked for while one runs is one more after it, however many asked. What was dismissed here is written at once;
 * what was only seen, with the next round there is (the store moved, a workspace opened, something dismissed, the hub
 * closing), so that looking through what is new is not a commit to the store for each.
 */
export class ReadCarrier {
  /** What was made of something here since the last write: written at the next round the store is there for. From the start, as what was kept from before may never have been written. */
  private waits = true;
  private turn: Promise<void> = Promise.resolve();
  private queued = false;

  constructor(private readonly o: ReadCarrierOptions) {}

  /** The person made something of a notification here: carried at the next round, which a dismissal asks for. */
  changedHere(by: 'seen' | 'dismissed'): void {
    this.waits = true;
    if (by === 'dismissed') this.look();
  }

  /** The store opened or changed, or a workspace opened here: a round. */
  look(): void {
    if (this.queued) return;
    this.queued = true;
    this.turn = this.turn.then(async () => {
      this.queued = false;
      await this.round().catch((e: Error) => this.o.log(`what you have seen of your notifications could not be carried: ${e.message}`));
    });
  }

  /** Once the rounds asked for so far are over. */
  settled(): Promise<void> {
    return this.turn;
  }

  /** What waits written, as the hub closes. */
  flush(): Promise<void> {
    if (this.waits) this.look();
    return this.turn;
  }

  private async round(): Promise<void> {
    const store = this.o.store();
    if (!store) return;
    const all = await store.all();
    if (!all) return;
    const own = await this.o.ids();
    const here = new Map([...own].map(([id, ownId]) => [ownId, id]));
    for (const read of all) this.o.list.takeRead(renamed(read, (ownId) => here.get(ownId)));
    if (!this.waits) return;
    this.waits = false;
    let saved = false;
    try {
      saved = await store.save(renamed(this.o.list.readState(), (workspace) => own.get(workspace)));
    } finally {
      // Not written (the store not open, or the write failed): at the next round.
      if (!saved) this.waits = true;
    }
  }
}
