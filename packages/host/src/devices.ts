// Devices (decision 0181): what a person reads, writes or records on away from
// Kuraa (a reMarkable), reached with their own pairing, and what sending a
// document to one puts there.
//
// - The pairing is the person's: a setting of theirs, not workspace data, kept on
//   this computer beside their key (`devices/<device>.json`, readable only by its
//   owner: credentials.ts), never in a workspace, a commit, a log or a page. The
//   page is told only whose account it reaches.
// - A device's data stays with the device. Sending adds a document there; nothing
//   of the device comes into the workspace by sending, and the workspace keeps no
//   record of what was sent: the PDF itself says where it came from, written in by
//   the device's component (0242: `DeviceSendOptions.origin`), so any of the
//   person's computers paired with the device can tell.
// - What is drawn into a PDF sent, or read from one, is the device component's
//   (0242); the core gives it the PDF's text where it lies, as the format it shows
//   PDFs with reads it (`DeviceContext.pdfText`).
//
// - Writing to a device's pages from Kuraa (0252) is off until the person switches
//   it on, device by device (`writes`, kept with the pairing on this computer, and
//   kept when it is made again). While it is off, the device is given to the
//   Devices feature without its pages' `edit` (devices-service.ts).
//
// What is done with the devices (sending, the marks made on what was sent, their
// libraries, notebooks brought in and linked) is the Devices feature's (0196, step
// 10), given them as the core's `devices` service (devices-service.ts).
import { dirname, join } from 'node:path';
import { shownTypeFor, type ShownType } from '@kuraa/kernel';
import { readWorkspaceFile, type Device, type DeviceAccount, type DeviceConnection, type DeviceContext } from '@kuraa/run-kit';
import { PersonCredentials, type CredentialKeeper } from './credentials.js';
import { personFile } from './peers/person.js';
import { bookName } from './renders.js';
import type { Host } from './host.js';

interface Kept {
  credential: string;
  account: DeviceAccount;
  /** Taken from your settings' store (0206): forgotten here when it is taken out there. */
  fromStore?: boolean;
  /** Its pages may be written from Kuraa (0252): switched on here, by the person. Never travels with the pairing. */
  writes?: boolean;
}

/** This computer's person's pairings, and each device opened once, shared by every workspace a process serves. */
export class PersonDevices {
  private readonly store: PersonCredentials<Kept>;
  private readonly open = new Map<string, DeviceConnection>();
  /** Who is told when a device says it changed, by device; and how to stop hearing it (one subscription each, however many listen). */
  private readonly listeners = new Map<string, Set<() => void>>();
  private readonly hearing = new Map<string, () => void>();

  /** The formats PDFs are read with (0242): the shown types of a host this process serves, the last to say. */
  shown: () => readonly ShownType[] = () => [];

  constructor(dir: string, private readonly log: (m: string) => void = () => undefined) {
    this.store = new PersonCredentials<Kept>(dir, (v) => !!v.account && typeof v.account.name === 'string');
  }

  /** What a device's component is given: its folder, the log, and the PDF format's reading of a PDF's text, bounded. */
  private async context(device: string): Promise<DeviceContext> {
    return {
      cacheDir: await this.store.cacheDir(device),
      log: this.log,
      pdfText: async (pdf) => {
        const type = shownTypeFor(this.shown().filter((t) => !!t.layout), 'sent.pdf');
        if (!type?.layout) throw new Error('No format here reads PDFs: the PDF format is off, or not here.');
        return type.layout(pdf, { signal: AbortSignal.timeout(PDF_TEXT_MS) });
      },
    };
  }

  /** The device's pairing and account, as kept here; null if it is not paired. */
  paired(device: string): Promise<Kept | null> {
    return this.store.read(device);
  }

  /**
   * A pairing kept (0298): as the device's component made it here from what the person entered, or as taken from your
   * settings' store (`fromStore`: 0206, sealed there by another computer of yours, forgotten here when it is taken out
   * there). Whether its pages are written stays as it was; whoever was listening for the device hears it through this
   * pairing.
   */
  async keepChecked(device: Device, checked: { credential: string; account: DeviceAccount }, o: { fromStore?: boolean } = {}): Promise<void> {
    const writes = (await this.paired(device.id))?.writes;
    this.forget(device.id);
    await this.store.keep(device.id, { credential: checked.credential, account: checked.account, ...(o.fromStore ? { fromStore: true } : {}), ...(writes ? { writes } : {}) });
    void this.hear(device);
  }

  /** Where the device's pairing is kept, as the core keeps every credential (credentialed.ts). */
  keeper(device: Device): CredentialKeeper {
    return {
      read: (id) => this.paired(id),
      keep: (_id, c, o) => this.keepChecked(device, c as { credential: string; account: DeviceAccount }, o),
      remove: (id) => this.unpair(id),
      ids: () => this.store.ids(),
      cacheDir: (id) => this.store.cacheDir(id),
    };
  }

  /** Whether the device's pages may be written from Kuraa (0252): off unless the person switched it on here. */
  async writes(device: string): Promise<boolean> {
    return !!(await this.paired(device))?.writes;
  }

  /** Writing to the device's pages from Kuraa switched on or off, for its pairing here. Refused where it is not paired. */
  async setWrites(device: string, on: boolean): Promise<void> {
    const k = await this.paired(device);
    if (!k) throw new Error('Pair it first.');
    const { writes: _was, ...rest } = k;
    await this.store.keep(device, on ? { ...rest, writes: true } : rest);
  }

  /** The pairing removed from this computer, with what the component remembered. */
  async unpair(device: string): Promise<void> {
    this.forget(device);
    await this.store.remove(device);
  }

  private forget(device: string): void {
    this.hearing.get(device)?.();
    this.hearing.delete(device);
    this.open.get(device)?.close();
    this.open.delete(device);
  }

  /**
   * Be told when a paired device says it changed (a tablet synced), as long as it is paired: one subscription to the
   * device however many listen (every workspace a process serves), made when the first listens, stopped when the last
   * goes. A device that tells nothing, or is not paired, tells nothing. Returns how to stop.
   */
  onChange(device: Device, fn: () => void): () => void {
    let set = this.listeners.get(device.id);
    if (!set) this.listeners.set(device.id, (set = new Set()));
    set.add(fn);
    void this.hear(device);
    return () => {
      set.delete(fn);
      if (set.size) return;
      this.hearing.get(device.id)?.();
      this.hearing.delete(device.id);
    };
  }

  /** Subscribe to the device's changes, where someone listens, it is paired and it can tell, if not already. */
  private async hear(device: Device): Promise<void> {
    if (this.hearing.has(device.id) || !this.listeners.get(device.id)?.size) return;
    const c = await this.connection(device);
    if (!c?.changes || this.hearing.has(device.id)) return;
    this.hearing.set(device.id, c.changes(() => {
      for (const fn of [...(this.listeners.get(device.id) ?? [])]) {
        try {
          fn();
        } catch (e) {
          this.log(`${device.label}: what listened for its changes failed: ${(e as Error).message}`);
        }
      }
    }));
  }

  /** The device opened with its pairing, once; null if it is not paired. */
  async connection(device: Device): Promise<DeviceConnection | null> {
    const have = this.open.get(device.id);
    if (have) return have;
    const k = await this.paired(device.id);
    if (!k) return null;
    const ctx = await this.context(device.id);
    // Asked for twice at once: the one opened while this waited is the one, not a second connection beside it.
    const meanwhile = this.open.get(device.id);
    if (meanwhile) return meanwhile;
    const c = device.open(k.credential, ctx);
    this.open.set(device.id, c);
    return c;
  }
}

/** The longest a PDF's text may take to read for a device. */
const PDF_TEXT_MS = 60_000;

const people = new Map<string, PersonDevices>();
/**
 * This computer's person's devices, shared by every workspace a process serves (beside their key); `shown`, the
 * formats of the host asking, which PDFs given to a device's component are read with.
 */
export function personDevices(log?: (m: string) => void, shown?: () => readonly ShownType[]): PersonDevices {
  const dir = join(dirname(personFile()), 'devices');
  let p = people.get(dir);
  if (!p) people.set(dir, (p = new PersonDevices(dir, log)));
  if (shown) p.shown = shown;
  return p;
}

// ---------------------------------------------------------------------------
// What a document sent is made from

/** The workspace's first commit: what names it in every copy (shared or not); null before anything is committed. */
export async function workspaceOrigin(host: Host): Promise<string | null> {
  return (await host.git.roots()).at(-1) ?? null;
}

/** A document's title (its header's, as its type reads it), else its file's name; a folder compiled, by its name. */
export async function titleOf(host: Host, path: string): Promise<string> {
  if (path.endsWith('/')) return path === '/' ? host.name : bookName(path);
  const file = path.split('/').pop() ?? path;
  try {
    const title = host.typeFor(path)?.title?.read((await readWorkspaceFile(host.dir, path)).toString('utf8'));
    if (title && title.trim()) return title.trim();
  } catch { /* the file's name, then */ }
  return file.replace(/\.[^.]*$/, '');
}

// ---------------------------------------------------------------------------
// Told when a device changes

/**
 * While a host runs (managing its person), told when a paired device says it changed: everyone with a document open
 * is told its marks may be others (`device-marks`), so the page asks the Devices feature again. Returns how to stop.
 */
export function watchDevices(host: Host): () => void {
  const people = personDevices((m) => host.log(m), () => host.shown);
  const stops = [...host.devices.values()].map((device) => people.onChange(device, () => {
    host.tellOpen({ type: 'device-marks', at: new Date().toISOString() });
    // And every page, through its change feed (0204): a notebook of the device's library shown alone has no room.
    host.changes?.deviceChanged();
  }));
  return () => {
    for (const stop of stops) stop();
  };
}
