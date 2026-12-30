// What the person has made of their notifications (1113 §3: seen, dismissed), carried between their devices in their
// settings' store. Each device writes a file of its own there (`notifications/<its key>/read.json`), so that no two
// devices ever write one file and nothing is merged; what a device takes is the later of each entry across the files.
// A file is signed by the device that wrote it and taken only where a key of the person's signed it, as each of their
// settings is and by the same signature (0673: the file is a setting as it is kept, under a name of its device's own):
// the store is kept by servers too, and one could else say a notification was dismissed.
//
// A notification's key in a device's list names its workspace as that device does; in the store it names it by the
// workspace's own id, the same on every device. What is of a workspace not shared with other devices is not carried.
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { absent } from './base/files.js';
import { stable } from './featureFiles.js';
import type { HostPorts } from './host-ports.js';
import type { NotificationList, ReadEntries, ReadEntry } from './notificationList.js';
import { signKept, verdictOf, type Judge } from './settingsTaken.js';
import type { SigningKey } from './signer.js';
import type { Kept } from './you.js';

/** Where the devices' files are in the store, and each one's name in its device's folder. */
export const READ_DIR = 'notifications';
export const READ_FILE = 'read.json';
/** The most a device's file may be. */
const MOST_TEXT = 2_000_000;
const DEVICE = /^[0-9a-f]{64}$/;
/** The name a device's file is signed under, as a setting's (0673): none of your settings', and no other device's. */
const settingOf = (device: string) => `notifications-read:${device}`;

const when = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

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

/** A device's file: what its person made of their notifications there and when, signed by its key as a setting is (`signKept`). */
export function readFileText(read: ReadEntries, signing: SigningKey, at: number): string {
  return stable(signKept(settingOf(signing.publicKey.toString('hex')), { value: entriesOf(read), at }, signing));
}

/**
 * What a device's file says, where it is to be taken: the file of the device it says it is (`device`, its folder's
 * name), signed by that key over what it holds, a key of the person's (this device's, or one of the judge's `mine`).
 * Null otherwise.
 */
export function readFileSaid(text: string, device: string, judge: Judge): ReadEntries | null {
  if (text.length > MOST_TEXT) return null;
  let file: Partial<Kept> | null;
  try {
    file = JSON.parse(text) as Partial<Kept> | null;
  } catch {
    return null;
  }
  const at = when(file?.at);
  if (!file || typeof file !== 'object' || file.by !== device || typeof file.sig !== 'string' || at === undefined) return null;
  // Signed for this device's file alone (its name is in what is signed): no setting of yours passes for it, nor another device's file.
  const kept: Kept = { value: file.value, at, by: device, sig: file.sig };
  return verdictOf(settingOf(device), kept, judge) === 'yours' ? entriesOf(kept.value) : null;
}

/** What the store is kept in, for a device's file to be written (0792 R1: its port). */
type ReadHost = Pick<HostPorts, 'dir' | 'replaceFolder'>;

/** Every device's entries in the store, those to be taken (`readFileSaid`), this device's among them. */
export async function readStatesSaid(dir: string, judge: Judge): Promise<ReadEntries[]> {
  // None only where there is no folder of them (0832): one that cannot be read now is thrown.
  const devices = (await readdir(join(dir, READ_DIR), { withFileTypes: true }).catch((e) => absent(e, []))).filter((e) => e.isDirectory() && DEVICE.test(e.name)).map((e) => e.name);
  const out: ReadEntries[] = [];
  for (const device of devices) {
    const text = await readFile(join(dir, READ_DIR, device, READ_FILE), 'utf8').catch((e) => absent(e, null));
    const read = text === null ? null : readFileSaid(text, device, judge);
    if (read) out.push(read);
  }
  return out;
}

/** This device's file written, committed at once, where it would say anything other than it does; none made to say nothing. */
export async function saveReadState(host: ReadHost, read: ReadEntries, signing: SigningKey, at: number): Promise<void> {
  const device = signing.publicKey.toString('hex');
  const folder = `${READ_DIR}/${device}`;
  const was = await readFile(join(host.dir, folder, READ_FILE), 'utf8').catch((e) => absent(e, null));
  const before = was === null ? null : readFileSaid(was, device, { me: device, mine: null, gone: null });
  const now = entriesOf(read);
  if (before ? readCanonical(before) === readCanonical(now) : was === null && !Object.keys(now).length) return;
  await host.replaceFolder(folder, [{ path: `${folder}/${READ_FILE}`, text: readFileText(read, signing, at) }], { message: 'What you have seen of your notifications', by: null });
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
  /** A workspace's own id, the same on every device, by its id here; undefined where it is not shared. */
  ownIdOf(workspace: string): string | undefined;
  /** A workspace's id here by its own id; undefined where it is not on this device. */
  hereOf(own: string): string | undefined;
  log(message: string): void;
}

/**
 * Carries the device's read state to the store and takes the other devices' from it, one round after another: a round
 * asked for while one runs is one more after it, however many asked.
 */
export class ReadCarrier {
  /** What was made of something here since the last write: written at the next round the store is there for. From the start, as what was kept from before may never have been written. */
  private waits = true;
  /** Taking in what others said: what the list tells of meanwhile is not this device's to write. */
  private taking = false;
  private turn: Promise<void> = Promise.resolve();
  private queued = false;

  constructor(private readonly o: ReadCarrierOptions) {}

  /** The person made something of a notification here: carried at the next round. Not what was just taken from elsewhere. */
  changedHere(): void {
    if (this.taking) return;
    this.waits = true;
    this.look();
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

  private async round(): Promise<void> {
    const store = this.o.store();
    if (!store) return;
    const all = await store.all();
    if (!all) return;
    this.taking = true;
    try {
      for (const read of all) this.o.list.takeRead(renamed(read, (own) => this.o.hereOf(own)));
    } finally {
      this.taking = false;
    }
    if (!this.waits) return;
    this.waits = false;
    let saved = false;
    try {
      saved = await store.save(renamed(this.o.list.readState(), (workspace) => this.o.ownIdOf(workspace)));
    } finally {
      // Not written (the store not open, or the write failed): at the next round.
      if (!saved) this.waits = true;
    }
  }
}
