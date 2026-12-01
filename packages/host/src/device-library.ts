// The Devices view's questions (decision 0181, the Devices view): what each
// device paired here holds, read from it as it is asked, and written nowhere.
//
// - The overview: for each device, whose account it reaches, the documents sent
//   to it from this workspace (each with the marks made on it, and how many of
//   them are not kept yet), and the notebooks in the Kuraa folder to bring in.
// - The library: every folder and document on it, to browse; a document of it
//   read only when it is opened, to show (never into the workspace: bringing in
//   is its own act).
//
// A mark counts as kept where an annotation file of the document it was sent from
// (or of a document in the folder compiled) names it: a mark kept is an
// annotation called by the mark's own id (the annotations feature, 0082; its
// files beside the document, `<doc>.annotations/`). One kept a moment ago, still
// in its document's room, counts once its file is written.
import { readWorkspaceFile, type Device, type OpenedDocument } from '@kuraa/run-kit';
import { companionFolder } from '@kuraa/feature-kit';
import { personDevices, workspaceOrigin } from './devices.js';
import { marksOfItem, sentFile, sentOf } from './device-marks.js';
import { notebookLinks } from './device-links.js';
import type { Host } from './host.js';

/** The folder beside a document where its annotations are (the annotations feature's, 0082). */
const ANNOTATIONS = '.annotations';

/** A document sent from this workspace, as the Devices view lists it. */
export interface SentView {
  id: string;
  /** Its name on the device, and the folders below Kuraa's it is in. */
  name: string;
  folder: string[];
  /** What it was made from: a document, or a folder compiled (ending in `/`, the top level `/`). */
  path: string;
  /** When it was sent (ISO), as the PDF says. */
  sent: string | null;
  highlights: number;
  drawings: number;
  /** The marks on it no annotation keeps yet. */
  notKept: number;
}

export interface DeviceOverview {
  id: string;
  label: string;
  /** Whose account the pairing reaches; null where it is not paired here. */
  account: string | null;
  /** Whether its whole library can be browsed. */
  browse: boolean;
  sent: SentView[];
  /** Notebooks in the Kuraa folder, to bring in (null where it brings in nothing). */
  notebooks: { id: string; name: string; folder: string[] }[] | null;
  /** What could not be read of it, in words. */
  problems: string[];
}

/** The mark ids the annotation files under `paths` name: each file's text read once. */
async function keptIn(host: Host, files: string[], ids: string[]): Promise<Set<string>> {
  const kept = new Set<string>();
  for (const f of files) {
    let text: string;
    try {
      text = (await readWorkspaceFile(host.dir, f)).toString('utf8');
    } catch {
      continue;
    }
    for (const id of ids) if (text.includes(id)) kept.add(id);
  }
  return kept;
}

/** Every device the host has, as the Devices view shows it: those not paired here with nothing but their name. */
export async function overviewOf(host: Host, o: { fresh?: boolean } = {}): Promise<DeviceOverview[]> {
  const people = personDevices((m) => host.log(m));
  const workspace = await workspaceOrigin(host);
  const files = await host.listFiles();
  const out: DeviceOverview[] = [];
  for (const device of host.devices.values()) {
    const k = await people.paired(device.id);
    const c = k ? await people.connection(device) : null;
    const view: DeviceOverview = { id: device.id, label: device.label, account: k?.account.name ?? null, browse: !!c?.library, sent: [], notebooks: c?.captures ? [] : null, problems: [] };
    out.push(view);
    if (!c) continue;
    if (c.send && c.marks && workspace) {
      try {
        for (const item of await sentOf(device, c, !!o.fresh)) {
          const from = await sentFile(device, c, item).origin;
          if (!from || from.workspace !== workspace) continue;
          const pages = await marksOfItem(device, c, item, !!o.fresh);
          const marks = pages.flatMap((p) => p.marks);
          const ids = marks.map((m) => `urn:kuraa:${device.id}:${item.id}:${m.id}`);
          // The annotation files of what it was made from: the document's, or those of every document in the folder.
          const under = from.path === '/' ? '' : from.path;
          const annotations = from.path.endsWith('/')
            ? files.filter((f) => f.startsWith(under) && f.slice(0, f.lastIndexOf('/')).endsWith(ANNOTATIONS))
            : files.filter((f) => f.startsWith(`${companionFolder(from.path, ANNOTATIONS)}/`));
          const kept = ids.length ? await keptIn(host, annotations, ids) : new Set<string>();
          view.sent.push({
            id: item.id, name: item.name, folder: item.folder, path: from.path, sent: from.sent ?? null,
            highlights: marks.filter((m) => m.kind === 'highlight').length,
            drawings: marks.filter((m) => m.kind === 'ink').length,
            notKept: ids.filter((id) => !kept.has(id)).length,
          });
        }
        // The latest sent first.
        view.sent.sort((a, b) => (b.sent ?? '').localeCompare(a.sent ?? ''));
      } catch (e) {
        view.problems.push((e as Error).message);
      }
    }
    if (c.captures) {
      try {
        const linked = await notebookLinks(host);
        view.notebooks = (await c.captures.list()).map(({ id, name, folder }) => ({ id, name, folder, linked: linked.get(`${device.id}:${id}`) ?? null }));
      } catch (e) {
        view.problems.push((e as Error).message);
      }
    }
  }
  return out;
}

/** The device's connection, for browsing its library; throws, in words, where it is not paired or cannot be browsed. */
async function browsable(host: Host, device: Device) {
  const c = await personDevices((m) => host.log(m)).connection(device);
  if (!c) throw new Error(`Pair your ${device.label} first, in Settings › Components › Devices.`);
  if (!c.library) throw new Error(`A ${device.label}’s library cannot be browsed.`);
  return c.library;
}

/** Every folder and document on the device, to browse. */
export async function libraryOf(host: Host, device: Device) {
  return (await browsable(host, device)).list();
}

/** One document of the device's library, read now, to show. */
export async function openOn(host: Host, device: Device, id: string): Promise<OpenedDocument> {
  return (await browsable(host, device)).open(id);
}
