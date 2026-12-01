// Documents linked to what was made on a device (decision 0191): a notebook in
// the Kuraa folder of a reMarkable, brought in as a document whose header names
// it (`kuraa-<device>-notebook: <id>`, `kuraa-remarkable-notebook`; without
// `kuraa-` before 0203) and who linked it, and
// kept in step from the device, one way. A device takes no changes back to a
// notebook (0181: a notebook's text written so the tablet accepts it is not
// built), so the document is the notebook's: read only in Kuraa, its body and
// its drawings made again from the notebook each time its version changes on the
// device. The header is the document's alone, and stays. Unlinked, the document
// is the workspace's own, as one brought in is.
//
// - Kept in step by the person who linked it (`kuraa-linked-by`), on any of their
//   computers paired with the device: the document is made from the notebook
//   whole, so nothing is merged, and no computer has to take it over. This
//   computer keeps only the version last brought in (`devices/links/`, beside
//   the person's key), so a notebook not changed is not read again.
// - Looked at a moment after the device says it changed, and every two minutes
//   while the workspace has a linked notebook; and when asked.
import { createHash } from 'node:crypto';
import { basename, dirname, join } from 'node:path';
import { mkdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { withHeaderFields } from '@kuraa/format-pandoc';
import { fieldNames, kuraaField, writingFields } from '@kuraa/kernel';
import type { Capture, Device } from '@kuraa/run-kit';
import type { Host } from './host.js';
import { NotAllowed } from './errors.js';
import { writePrivate } from './keys.js';
import { personFile } from './peers/person.js';
import { bringIn, nameable, personDevices } from './devices.js';
import type { PresenceUser } from '@kuraa/session/server';
import { addLinkKind, byView, linkedBy, linkerFields, linkerOf, UNLINKED, whose, type Linker, type OutsideLinkView } from './outside-links.js';

/** The header field naming a device's notebook a document is linked to (0203: Kuraa's own). */
export const notebookField = (device: string) => kuraaField(`${device}-notebook`);
/** How often linked notebooks are looked at while the host runs (and a moment after the device says it changed). */
export const NOTEBOOK_SYNC_MS = 120_000;

const HEADER = /^---\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/;

// ---------------------------------------------------------------------------
// What this computer keeps: each link's version last brought in

interface Kept {
  version: string;
  /** Who linked it: credited with what comes from the device. */
  by?: { name: string; email: string };
}

const storeFile = (host: Host) => join(dirname(personFile()), 'devices', 'links', `${createHash('sha256').update(host.dir).digest('hex').slice(0, 24)}.json`);

async function readStore(host: Host): Promise<Record<string, Kept>> {
  try {
    return (JSON.parse(await readFile(storeFile(host), 'utf8')) as { links?: Record<string, Kept> }).links ?? {};
  } catch {
    return {};
  }
}

async function writeStore(host: Host, links: Record<string, Kept>): Promise<void> {
  await mkdir(dirname(storeFile(host)), { recursive: true });
  await writePrivate(storeFile(host), JSON.stringify({ links }));
}

// ---------------------------------------------------------------------------
// The linked documents, and how each stands

interface Linked {
  path: string;
  /** The header field naming the notebook, as the document has it (by its name now, or before 0203). */
  field: string;
  device: Device;
  id: string;
  by: Linker | null;
}

/** The workspace's documents linked to a notebook of a device the host has. */
export async function linkedNotebooks(host: Host): Promise<Linked[]> {
  const byField = new Map([...host.devices.values()].flatMap((d) => fieldNames(notebookField(d.id)).map((f) => [f, d] as const)));
  if (!byField.size) return [];
  return (await linkedBy(host, (f) => byField.has(f))).map((d) => ({ path: d.path, field: d.field, device: byField.get(d.field)!, id: d.value, by: linkerOf(d.fields) }));
}

type Status = Pick<OutsideLinkView, 'state' | 'why' | 'at'> & { name?: string };
const statuses = new WeakMap<Host, Map<string, Status>>();
const said = (host: Host, path: string, s: Status) => {
  if (!statuses.has(host)) statuses.set(host, new Map());
  const was = statuses.get(host)!.get(path);
  statuses.get(host)!.set(path, { ...(was?.name ? { name: was.name } : {}), ...s, at: new Date().toISOString() });
};

const othersNotebook = (by: Linker, label: string) => [`Kept in step by ${by.name}’s Kuraa: what changes in the notebook on their ${label} comes in when theirs next looks.`];

async function views(host: Host): Promise<OutsideLinkView[]> {
  const store = await readStore(host);
  const me = await host.personId();
  const known = statuses.get(host) ?? new Map<string, Status>();
  return (await linkedNotebooks(host)).map((d) => {
    const s = known.get(d.path);
    const other = d.by && whose(me, d.by) === 'other';
    const kept = !!store[`${d.device.id}:${d.id}`];
    const state: Status = other ? { state: 'elsewhere', why: othersNotebook(d.by!, d.device.label) } : s ?? { state: 'waiting' };
    return {
      path: d.path, field: d.field, source: d.device.label, what: 'notebook' as const, name: s?.name ?? null, both: false,
      by: byView(me, d.by, kept), keptHere: !other && kept,
      state: state.state, ...(state.why ? { why: state.why } : {}), ...(s?.at ? { at: s.at } : {}),
    };
  });
}

// ---------------------------------------------------------------------------
// Keeping them in step

/** One linked notebook brought in again where its version changed: the body and the drawings made again, the header kept. */
async function syncOne(host: Host, d: Linked, capture: Capture, store: Record<string, Kept>): Promise<void> {
  const key = `${d.device.id}:${d.id}`;
  const kept = store[key];
  if (kept?.version === capture.version) return said(host, d.path, { state: 'in-step', name: capture.name });
  const connection = await personDevices((m) => host.log(m)).connection(d.device);
  if (!connection?.captures) return said(host, d.path, { state: 'problem', why: [`Nothing can be brought in from a ${d.device.label}.`] });
  const content = await connection.captures.take(capture, `${basename(d.path)}.files`);
  const title = nameable(capture.name);
  const by = kept?.by ? [{ ...kept.by, color: '' }] : [];
  await host.serial(async () => {
    await host.requireWritable();
    const files = await host.replaceOwnFiles(d.path, content.files.map((f) => ({ name: f.name, data: f.bytes })));
    const changed = existsSync(host.resolvePath(d.path)) && await host.changeText(d.path, (t) => {
      const header = HEADER.exec(t)?.[0] ?? '';
      const next = header ? `${header}\n${content.markdown}` : content.markdown;
      // Renamed on the device: its title follows.
      return withHeaderFields(next, { title });
    });
    if (!files.length && !changed) return null;
    return host.commitPaths([d.path, ...files], `From ${d.device.label}: ${title}`, by);
  });
  store[key] = { version: capture.version, ...(kept?.by ? { by: kept.by } : {}) };
  said(host, d.path, { state: 'in-step', name: capture.name });
}

const running = new WeakMap<Host, Promise<void>>();

/** Every notebook linked in the workspace that this person keeps, kept in step once (a round going is waited for). */
export function syncNotebooks(host: Host): Promise<void> {
  const going = running.get(host);
  if (going) return going;
  const run = (async () => {
    if (!host.options.managePerson) return;
    const docs = await linkedNotebooks(host);
    if (!docs.length) return;
    const people = personDevices((m) => host.log(m));
    const store = await readStore(host);
    const me = await host.personId();
    // Each device's notebooks listed once a round.
    const listed = new Map<string, Promise<Capture[] | null>>();
    const list = (device: Device) => {
      if (!listed.has(device.id)) {
        listed.set(device.id, (async () => {
          if (!(await people.paired(device.id))) return null;
          const c = await people.connection(device);
          return c?.captures ? c.captures.list() : null;
        })());
      }
      return listed.get(device.id)!;
    };
    for (const d of docs) {
      if (d.by && whose(me, d.by) === 'other') continue;
      try {
        const captures = await list(d.device);
        if (!captures) {
          said(host, d.path, { state: 'problem', why: [`Pair your ${d.device.label} on this computer (Settings › Components › Devices) to keep it in step here.`] });
          continue;
        }
        const capture = captures.find((c) => c.id === d.id);
        if (!capture) {
          said(host, d.path, { state: 'gone', why: [`The notebook is no longer in the Kuraa folder on your ${d.device.label}: nothing comes in until it is back.`] });
          continue;
        }
        await syncOne(host, d, capture, store);
      } catch (e) {
        said(host, d.path, { state: 'problem', why: [(e as Error).message] });
        host.log(`could not keep ${d.path} in step with its notebook: ${(e as Error).message}`);
      }
    }
    await writeStore(host, store);
  })().finally(() => running.delete(host));
  running.set(host, run);
  return run;
}

/** A notebook brought in as a document linked to it (0191): its path; the one already linked to it, if there is one. */
export async function linkNotebook(host: Host, device: Device, id: string, folder: string, by: PresenceUser | null): Promise<{ path: string; already?: boolean }> {
  const already = (await linkedNotebooks(host)).find((d) => d.device.id === device.id && d.id === id);
  if (already) return { path: already.path, already: true };
  const made = await bringIn(host, device, id, folder, by, { [notebookField(device.id)]: id, ...linkerFields(await host.personId(), by) });
  const store = await readStore(host);
  store[`${device.id}:${id}`] = { version: made.capture.version, ...(by?.email ? { by: { name: by.name, email: by.email } } : {}) };
  await writeStore(host, store);
  said(host, made.path, { state: 'in-step', name: made.capture.name });
  return { path: made.path };
}

/** The notebooks linked in the workspace, by `<device>:<id>`: the path of the document linked to each. */
export async function notebookLinks(host: Host): Promise<Map<string, string>> {
  return new Map((await linkedNotebooks(host)).map((d) => [`${d.device.id}:${d.id}`, d.path]));
}

async function unlink(host: Host, path: string, by: PresenceUser | null): Promise<boolean> {
  const d = (await linkedNotebooks(host)).find((x) => x.path === path);
  if (!d) return false;
  if (host.peers && !(await host.peers.access(path)).canWrite) throw new NotAllowed(`You may not change ${path}`);
  await host.serial(async () => {
    await host.requireWritable();
    if (!(await host.setHeader(path, { ...writingFields({ [notebookField(d.device.id)]: null }), ...UNLINKED }))) return null;
    return host.commitPaths([path], `Unlink ${path} from its notebook`, by && by.email ? [by] : []);
  });
  const store = await readStore(host);
  delete store[`${d.device.id}:${d.id}`];
  await writeStore(host, store);
  statuses.get(host)?.delete(path);
  return true;
}

addLinkKind({ statuses: views, sync: syncNotebooks, unlink });

/**
 * Linked notebooks kept in step while the host runs: a moment after a device says it changed, and every two minutes,
 * while the workspace has any. Returns how to stop.
 */
export function startNotebookLinks(host: Host): () => void {
  const keep = () => void syncNotebooks(host).catch((e: Error) => host.log(`could not keep linked notebooks in step: ${e.message}`));
  let soon: ReturnType<typeof setTimeout> | null = null;
  const nudge = () => {
    if (soon) return;
    soon = setTimeout(() => {
      soon = null;
      keep();
    }, 2000);
    soon.unref?.();
  };
  const people = personDevices((m) => host.log(m));
  const stops = [...host.devices.values()].map((device) => people.onChange(device, nudge));
  const timer = setInterval(keep, NOTEBOOK_SYNC_MS);
  timer.unref?.();
  const first = setTimeout(keep, 5000);
  first.unref?.();
  return () => {
    clearInterval(timer);
    clearTimeout(first);
    if (soon) clearTimeout(soon);
    for (const stop of stops) stop();
  };
}
