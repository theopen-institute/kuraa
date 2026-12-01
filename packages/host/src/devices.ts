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
//   record of what was sent: the PDF itself says where it came from (its document
//   information, `KuraaOrigin`), so any of the person's computers paired with the
//   device can tell.
import { dirname, join } from 'node:path';
import { PDFDict, PDFDocument, PDFName, PDFString } from 'pdf-lib';
import { readWorkspaceFile, type Capture, type Device, type DeviceAccount, type DeviceConnection, type SentItem } from '@kuraa/run-kit';
import { pathForTitle } from '@kuraa/kernel';
import type { PresenceUser } from '@kuraa/session/server';
import { NotAllowed } from './errors.js';
import { PersonCredentials } from './credentials.js';
import { personFile } from './peers/person.js';
import { bookName } from './renders.js';
import type { Host } from './host.js';
import { withComments, type SentComment } from './device-comments.js';

interface Kept {
  credential: string;
  account: DeviceAccount;
}

/** This computer's person's pairings, and each device opened once, shared by every workspace a process serves. */
export class PersonDevices {
  private readonly store: PersonCredentials<Kept>;
  private readonly open = new Map<string, DeviceConnection>();
  /** Who is told when a device says it changed, by device; and how to stop hearing it (one subscription each, however many listen). */
  private readonly listeners = new Map<string, Set<() => void>>();
  private readonly hearing = new Map<string, () => void>();

  constructor(dir: string, private readonly log: (m: string) => void = () => undefined) {
    this.store = new PersonCredentials<Kept>(dir, (v) => !!v.account && typeof v.account.name === 'string');
  }

  /** The device's pairing and account, as kept here; null if it is not paired. */
  paired(device: string): Promise<Kept | null> {
    return this.store.read(device);
  }

  /** Pair with what the person entered, and keep the pairing: whose account it reaches. */
  async pair(device: Device, secret: string): Promise<DeviceAccount> {
    const { credential, account } = await device.pair(secret, { cacheDir: await this.store.cacheDir(device.id), log: this.log });
    this.forget(device.id);
    await this.store.keep(device.id, { credential, account });
    // Whoever was listening for it hears the new pairing's changes.
    void this.hear(device);
    return account;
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
    const c = device.open(k.credential, { cacheDir: await this.store.cacheDir(device.id), log: this.log });
    this.open.set(device.id, c);
    return c;
  }
}

const people = new Map<string, PersonDevices>();
/** This computer's person's devices, shared by every workspace a process serves (beside their key). */
export function personDevices(log?: (m: string) => void): PersonDevices {
  const dir = join(dirname(personFile()), 'devices');
  let p = people.get(dir);
  if (!p) people.set(dir, (p = new PersonDevices(dir, log)));
  return p;
}

// ---------------------------------------------------------------------------
// Where a document sent came from, in the PDF itself

/** The key in a PDF's document information that says where Kuraa made it from. */
export const ORIGIN_KEY = 'KuraaOrigin';

export interface Origin {
  /** The workspace, by its first commit: the same in every copy of it, shared or not. */
  workspace: string;
  /** What it is called, for people reading the PDF's properties. */
  name: string;
  /** The document, or the folder compiled (ending in `/`, the top level `/`: 0093). */
  path: string;
  /** The commit it was rendered at (null: none yet); files that differed from it are in the render's own record (0081). */
  commit: string | null;
  /** When it was sent (ISO). */
  sent: string;
}

/** A PDF's document information (pdf-lib's own, made where there is none: private in its types, public in its code). */
const infoOf = (doc: PDFDocument): PDFDict => (doc as unknown as { getInfoDict(): PDFDict }).getInfoDict();

/** The PDF with where it came from in its document information. Nothing else of it is changed. */
export async function withOrigin(pdf: Uint8Array, origin: Origin): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdf, { updateMetadata: false });
  infoOf(doc).set(PDFName.of(ORIGIN_KEY), PDFString.of(JSON.stringify(origin)));
  return doc.save();
}

/** Where a PDF says it came from; null where it says nothing Kuraa wrote. */
export async function originOf(pdf: Uint8Array): Promise<Origin | null> {
  try {
    const doc = await PDFDocument.load(pdf, { updateMetadata: false });
    const v = infoOf(doc).lookup(PDFName.of(ORIGIN_KEY));
    if (!(v instanceof PDFString)) return null;
    const o = JSON.parse(v.decodeText()) as Partial<Origin>;
    return typeof o.workspace === 'string' && typeof o.path === 'string' ? (o as Origin) : null;
  } catch {
    return null;
  }
}

/** The workspace's first commit: what names it in every copy (shared or not); null before anything is committed. */
export async function workspaceOrigin(host: Host): Promise<string | null> {
  const r = await host.git.run(['rev-list', '--max-parents=0', 'HEAD'], { allowFail: true });
  return r.code === 0 ? (r.stdout.trim().split('\n').pop() ?? null) || null : null;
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

/** When something was sent, as its name on the device says it: `30 Nov 14:05`. */
export const sentStamp = (d: Date) =>
  `${d.getDate()} ${d.toLocaleString('en-GB', { month: 'short' })} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** A name a device can hold: no folder separators or control characters, not too long. */
export const nameable = (s: string) => s.replace(/[\u0000-\u001f\u007f/\\]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Untitled';

/**
 * Send a document's latest PDF to a device: into `<workspace name>/` in the device's own place, named by its title
 * and when, with where it came from written into it; with its comments drawn in, where they are given (step 4:
 * device-comments.ts). Throws, in words, where it cannot be.
 */
export async function sendDocument(host: Host, device: Device, path: string, comments?: SentComment[]): Promise<SentItem & { inMargin?: number; atEnd?: number }> {
  const connection = await personDevices((m) => host.log(m)).connection(device);
  if (!connection) throw new Error(`Pair your ${device.label} first, in Settings › Components › Devices.`);
  if (!connection.send) throw new Error(`Documents cannot be sent to a ${device.label}.`);
  if (!connection.send.formats.includes('pdf')) throw new Error(`A ${device.label} does not take PDFs.`);
  const pdf = await host.renders.output(path, 'pdf');
  if (!pdf) throw new Error('Render it as a PDF first.');
  const workspace = await workspaceOrigin(host);
  const now = new Date();
  const made = await host.renders.madeFrom(path, 'pdf');
  const stamped = await withOrigin(new Uint8Array(pdf), { workspace: workspace ?? '', name: host.name, path, commit: made?.commit ?? null, sent: now.toISOString() });
  const drawn = comments?.length ? await withComments(stamped, comments) : null;
  const name = `${nameable(await titleOf(host, path))}${drawn ? ' (with comments)' : ''} · ${sentStamp(now)}`;
  const item = await connection.send.send(drawn?.pdf ?? stamped, 'pdf', name, [nameable(host.name)]);
  return drawn ? { ...item, inMargin: drawn.inMargin, atEnd: drawn.atEnd } : item;
}

// ---------------------------------------------------------------------------
// Bringing in what was made on a device (step 5: a notebook), as a new document

/** What there is to bring in from every device paired that gives it: each with its device. */
export async function capturesOf(host: Host): Promise<(Capture & { device: { id: string; label: string } })[]> {
  const people = personDevices((m) => host.log(m));
  const out: (Capture & { device: { id: string; label: string } })[] = [];
  for (const device of host.devices.values()) {
    if (!(await people.paired(device.id))) continue;
    const c = await people.connection(device);
    if (!c?.captures) continue;
    for (const capture of await c.captures.list()) out.push({ ...capture, device: { id: device.id, label: device.label } });
  }
  return out;
}

/**
 * Bring a capture in as a new document in `folder` (the top level: ''), titled by its name, its drawings in the
 * document's own folder (0109), one commit, credited: the person chose to (what a device holds stays with it
 * otherwise). A copy, the workspace's own from then; or, with `link` (0190), linked to the capture: its header names
 * the capture and who linked it (`link`'s fields), and it is kept in step from the device (device-links.ts). Its path,
 * and the capture brought in.
 */
export async function bringIn(host: Host, device: Device, id: string, folder: string, by: PresenceUser | null, link?: Record<string, string>): Promise<{ path: string; files: number; capture: Capture }> {
  const connection = await personDevices((m) => host.log(m)).connection(device);
  if (!connection) throw new Error(`Pair your ${device.label} first, in Settings › Components › Devices.`);
  if (!connection.captures) throw new Error(`Nothing can be brought in from a ${device.label}.`);
  const capture = (await connection.captures.list()).find((c) => c.id === id);
  if (!capture) throw new Error(`That is no longer in the Kuraa folder on your ${device.label}.`);
  const title = nameable(capture.name);
  const path = pathForTitle(title, '.md', folder, await host.listFiles());
  if (host.peers && !(await host.peers.access(path)).canWrite) throw new NotAllowed(`You may not add ${path}`);
  const own = `${path}.files`;
  const name = path.slice(path.lastIndexOf('/') + 1);
  const content = await connection.captures.take(capture, `${name}.files`);
  const fields = Object.entries(link ?? {}).map(([k, v]) => `${k}: ${JSON.stringify(v)}\n`).join('');
  const header = `---\ntitle: ${JSON.stringify(title)}\n${fields}---\n\n`;
  const files: { path: string; abs: string; data: string | Uint8Array }[] = [
    { path, abs: host.resolvePath(path), data: header + content.markdown },
    ...content.files.map((f) => ({ path: `${own}/${f.name}`, abs: host.resolvePath(`${own}/${f.name}`), data: f.bytes })),
  ];
  const message = `${link ? 'Link' : 'Bring in'} ${title} from ${device.label}`;
  const coAuthors = by && by.email ? [by] : [];
  const space = host.peers ? await host.peers.spaceForNew(path) : null;
  await host.serial(async () => {
    await host.requireWritable();
    return host.makeFiles(files, () => (space ? host.commitIntoSpace(space, files.map((f) => f.path), message, coAuthors) : host.commitPaths(files.map((f) => f.path), message, coAuthors)));
  });
  return { path, files: content.files.length, capture };
}
