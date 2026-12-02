// Notebooks on a device brought into the workspace (decision 0181, step 5; 0191; the Devices feature's since 0196 step
// 10, the core's before): as a copy, a new document the workspace's own from then; or linked, a document whose header
// names the notebook (`kuraa-<device>-notebook`) and who linked it, kept in step from the device by that person's
// Kuraa alone, read only here: the body and the drawings made again where its version changed, the header kept.
//
// What this computer keeps of each link (its version last brought in, who linked it) is beside the person's pairings
// (`devices/links/`: the `devices` service's `kept`), never in the workspace.
import { LINKED_DOCUMENTS_SERVICE, type FeatureContext, type Json, type LinkedDocumentsService, type OutsideLinks, type OutsideLinkView, type Person } from '@kuraa/feature-kit/host';
import { byView, fieldNames, isOwnFileName, kuraaField, linkerFields, linkerOf, pathForTitle, UNLINKED, whose, writingFields, type Linker } from '@kuraa/kernel';
import type { Capture, DeviceCaptures, DevicesService } from '@kuraa/run-kit';

/** The header field naming a device's notebook a document is linked to (0207: Kuraa's own). */
export const notebookField = (device: string) => kuraaField(`${device}-notebook`);
/** How often linked notebooks are looked at while the host runs (and a moment after the device says it changed). */
export const NOTEBOOK_SYNC_MS = 120_000;

/** A name a device can hold, and a document can be titled by: no folder separators or control characters, not too long. */
export const nameable = (s: string) => s.replace(/[\u0000-\u001f\u007f/\\]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Untitled';

/** What this computer keeps of a link: its version last brought in, and who linked it (credited with what comes in). */
interface Kept {
  version: string;
  by?: { name: string; email: string };
}

interface Linked {
  path: string;
  /** The header field naming the notebook, as the document has it (by its name now, or before 0207). */
  field: string;
  device: { id: string; label: string };
  id: string;
  by: Linker | null;
}

type Status = Pick<OutsideLinkView, 'state' | 'why' | 'at'> & { name?: string };

const othersNotebook = (by: Linker, label: string) => [`Kept in step by ${by.name}’s Kuraa: what changes in the notebook on their ${label} comes in when theirs next looks.`];
const credited = (by: { name: string; email: string } | undefined): Person | null => (by?.email ? { name: by.name, email: by.email, color: '' } : null);

/** Notebooks brought in and linked, for one workspace: kept in step while the host runs (`stop` ends it). */
export function notebooks(ctx: FeatureContext, devices: () => DevicesService | null) {
  const linked = () => ctx.service<LinkedDocumentsService>(LINKED_DOCUMENTS_SERVICE);
  const store = () => devices()?.kept('links', { workspace: true }) ?? null;
  const readStore = async (): Promise<Record<string, Kept>> => {
    try {
      const text = await store()?.read();
      return text ? ((JSON.parse(text) as { links?: Record<string, Kept> }).links ?? {}) : {};
    } catch {
      return {};
    }
  };
  const writeStore = async (links: Record<string, Kept>) => {
    await store()?.write(JSON.stringify({ links }));
  };

  const statuses = new Map<string, Status>();
  const said = (path: string, s: Status) => {
    const was = statuses.get(path);
    statuses.set(path, { ...(was?.name ? { name: was.name } : {}), ...s, at: new Date().toISOString() });
  };

  /** The device's connection, for bringing in; throws, in words, where it is not paired or brings nothing in. */
  const capturing = async (device: { id: string; label: string }) => {
    const svc = devices();
    const c = svc ? await svc.connection(device.id) : null;
    if (!c) throw new Error(`Pair your ${device.label} first, in Settings › Components › Devices.`);
    if (!c.captures) throw new Error(`Nothing can be brought in from a ${device.label}.`);
    return c.captures;
  };
  /**
   * A notebook by its id: among those in the component's own place (`listed`, else listed now), else anywhere on the
   * device where it can find one (0233: browsed in the Devices view, then brought in or linked); null where neither has it.
   */
  const captureOf = async (c: DeviceCaptures, id: string, listed?: Capture[]): Promise<Capture | null> =>
    (listed ?? await c.list()).find((x) => x.id === id) ?? (c.find ? await c.find(id) : null);
  /** What is said of a notebook not found: no longer on the device, or (one that finds only in its own place) not in it. */
  const goneFrom = (c: DeviceCaptures, label: string) => (c.find ? `no longer on your ${label}` : `no longer in the Kuraa folder on your ${label}`);
  const deviceOf = (id: string) => {
    const d = devices()?.devices().find((x) => x.id === id);
    if (!d) throw new Error('This host has no such device.');
    return d;
  };

  /** The workspace's documents linked to a notebook of a device the host has. */
  const linkedNotebooks = async (): Promise<Linked[]> => {
    const svc = devices();
    const all = svc?.devices() ?? [];
    const byField = new Map(all.flatMap((d) => fieldNames(notebookField(d.id)).map((f) => [f, d] as const)));
    if (!byField.size) return [];
    const found = (await linked()?.find(all.map((d) => notebookField(d.id)))) ?? [];
    return found.filter((d) => byField.has(d.field)).map((d) => ({ path: d.path, field: d.field, device: byField.get(d.field)!, id: d.value, by: linkerOf(d.fields) }));
  };

  /** What there is to bring in from every device paired that gives it: each with its device. */
  const captures = async (): Promise<(Capture & { device: { id: string; label: string } })[]> => {
    const svc = devices();
    const out: (Capture & { device: { id: string; label: string } })[] = [];
    for (const device of svc?.devices() ?? []) {
      if (!(await svc!.paired(device.id))) continue;
      const c = await svc!.connection(device.id);
      if (!c?.captures) continue;
      for (const capture of await c.captures.list()) out.push({ ...capture, device });
    }
    return out;
  };

  /**
   * A capture brought in as a new document in `folder` (the top level: ''), titled by its name, its drawings in the
   * document's own folder (0109), one commit, credited: the person chose to. A copy, the workspace's own from then; or,
   * with `link` (0191), linked to the capture: its header names the capture and who linked it. Its path, and the
   * capture brought in.
   */
  const bringIn = async (deviceId: string, id: string, folder: string, by: Person | null, link?: Record<string, string>) => {
    const device = deviceOf(deviceId);
    const c = await capturing(device);
    const capture = await captureOf(c, id);
    if (!capture) throw new Error(`That is ${goneFrom(c, device.label)}.`);
    const title = nameable(capture.name);
    const path = pathForTitle(title, '.md', folder, await ctx.list());
    const name = path.slice(path.lastIndexOf('/') + 1);
    const content = await c.take(capture, `${name}.files`);
    // Each of its files in the document's own folder, never elsewhere in the workspace, whatever the device calls it.
    const bad = content.files.find((f) => !isOwnFileName(f.name));
    if (bad) throw new Error(`${device.label} gave a file of ${title} a name that is not one: ${JSON.stringify(bad.name)}.`);
    const fields = Object.entries(link ?? {}).map(([k, v]) => `${k}: ${JSON.stringify(v)}\n`).join('');
    const header = `---\ntitle: ${JSON.stringify(title)}\n${fields}---\n\n`;
    await ctx.create([
      { path, text: header + content.markdown },
      ...content.files.map((f) => ({ path: `${path}.files/${f.name}`, bytes: f.bytes })),
    ], { message: `${link ? 'Link' : 'Copy'} ${title} from ${device.label}`, by });
    return { path, files: content.files.length, capture };
  };

  /** One linked notebook brought in again where its version changed: the body and the drawings made again, the header kept. */
  const syncOne = async (d: Linked, capture: Capture, links: Record<string, Kept>) => {
    const key = `${d.device.id}:${d.id}`;
    const kept = links[key];
    if (kept?.version === capture.version) return said(d.path, { state: 'in-step', name: capture.name });
    // Its body made again, its header kept: each asked of its type (0207).
    const header = ctx.typeOf(d.path)?.header;
    const withBody = header?.withBody;
    if (!header || !withBody) return said(d.path, { state: 'problem', why: [`No format here keeps ${d.path}’s header apart from its body, so it is not brought in again.`] });
    const c = await capturing(d.device).catch(() => null);
    if (!c) return said(d.path, { state: 'problem', why: [`Nothing can be brought in from a ${d.device.label}.`] });
    const content = await c.take(capture, `${d.path.slice(d.path.lastIndexOf('/') + 1)}.files`);
    const title = nameable(capture.name);
    await ctx.edit(d.path, (t) => {
      if (t === null) return null;
      // Renamed on the device: its title follows.
      return header.write(withBody.call(header, t, content.markdown), { title });
    }, { message: `From ${d.device.label}: ${title}`, by: credited(kept?.by), files: content.files.map((f) => ({ name: f.name, data: f.bytes })) });
    links[key] = { version: capture.version, ...(kept?.by ? { by: kept.by } : {}) };
    said(d.path, { state: 'in-step', name: capture.name });
  };

  let running: Promise<void> | null = null;
  /** Every notebook linked in the workspace that this person keeps, kept in step once (a round going is waited for). */
  const sync = (): Promise<void> => {
    if (running) return running;
    const run = (async () => {
      const svc = devices();
      if (!svc) return;
      const docs = await linkedNotebooks();
      if (!docs.length) return;
      const links = await readStore();
      const me = ctx.me();
      // Each device's notebooks listed once a round; one not among them looked for anywhere on it (0233).
      const listed = new Map<string, Promise<{ c: DeviceCaptures; found: Capture[] } | null>>();
      const list = (device: string) => {
        if (!listed.has(device)) {
          listed.set(device, (async () => {
            if (!(await svc.paired(device))) return null;
            const c = (await svc.connection(device))?.captures;
            return c ? { c, found: await c.list() } : null;
          })());
        }
        return listed.get(device)!;
      };
      for (const d of docs) {
        if (d.by && whose(me, d.by) === 'other') continue;
        try {
          const there = await list(d.device.id);
          if (!there) {
            said(d.path, { state: 'problem', why: [`Pair your ${d.device.label} on this computer (Settings › Components › Devices) to keep it in step here.`] });
            continue;
          }
          const capture = await captureOf(there.c, d.id, there.found);
          if (!capture) {
            said(d.path, { state: 'gone', why: [`The notebook is ${goneFrom(there.c, d.device.label)}: nothing comes in until it is back.`] });
            continue;
          }
          await syncOne(d, capture, links);
        } catch (e) {
          said(d.path, { state: 'problem', why: [(e as Error).message] });
          ctx.log(`could not keep ${d.path} in step with its notebook: ${(e as Error).message}`);
        }
      }
      await writeStore(links);
    })().finally(() => {
      running = null;
    });
    running = run;
    return run;
  };

  /** A notebook brought in as a document linked to it (0191): its path; the one already linked to it, if there is one. */
  const link = async (device: string, id: string, folder: string, by: Person | null): Promise<{ path: string; already?: boolean }> => {
    const already = (await linkedNotebooks()).find((d) => d.device.id === device && d.id === id);
    if (already) return { path: already.path, already: true };
    const made = await bringIn(device, id, folder, by, { [notebookField(device)]: id, ...linkerFields(ctx.me(), by) });
    const links = await readStore();
    links[`${device}:${id}`] = { version: made.capture.version, ...(by?.email ? { by: { name: by.name, email: by.email } } : {}) };
    await writeStore(links);
    said(made.path, { state: 'in-step', name: made.capture.name });
    return { path: made.path };
  };

  /** The notebooks linked in the workspace, by `<device>:<id>`: the path of the document linked to each. */
  const linksByNotebook = async (): Promise<Map<string, string>> => new Map((await linkedNotebooks()).map((d) => [`${d.device.id}:${d.id}`, d.path]));

  const views = async (): Promise<OutsideLinkView[]> => {
    const links = await readStore();
    const me = ctx.me();
    return (await linkedNotebooks()).map((d) => {
      const s = statuses.get(d.path);
      const other = d.by && whose(me, d.by) === 'other';
      const kept = !!links[`${d.device.id}:${d.id}`];
      const state: Status = other ? { state: 'elsewhere', why: othersNotebook(d.by!, d.device.label) } : s ?? { state: 'waiting' };
      return {
        path: d.path, field: d.field, source: d.device.label, what: 'notebook' as const, name: s?.name ?? null, both: false,
        by: byView(me, d.by, kept), keptHere: !other && kept,
        state: state.state, ...(state.why ? { why: state.why } : {}), ...(s?.at ? { at: s.at } : {}),
      };
    });
  };

  const unlink = async (path: string, by: Person | null): Promise<boolean> => {
    const d = (await linkedNotebooks()).find((x) => x.path === path);
    if (!d) return false;
    await ctx.setHeader(path, { ...writingFields({ [notebookField(d.device.id)]: null }), ...UNLINKED } as { [field: string]: Json }, { message: `Unlink ${path} from its notebook`, by });
    const links = await readStore();
    delete links[`${d.device.id}:${d.id}`];
    await writeStore(links);
    statuses.delete(path);
    return true;
  };

  // Kept in step while the host runs: a moment after a device says it changed (`nudge`, by whoever listens to the
  // devices), and every two minutes. Only on a host that is the person's own: on any other, their pairing is not
  // reached. Each round first tells whoever asked (`onRound`): the devices are listened to as they are first seen.
  const rounds = new Set<() => void>();
  const keep = () => {
    for (const fn of rounds) fn();
    void sync().catch((e: Error) => ctx.log(`could not keep linked notebooks in step: ${e.message}`));
  };
  let soon: ReturnType<typeof setTimeout> | null = null;
  const nudge = () => {
    if (soon) return;
    soon = setTimeout(() => {
      soon = null;
      keep();
    }, 2000);
    soon.unref?.();
  };
  const here = !!devices();
  const timer = here ? setInterval(keep, NOTEBOOK_SYNC_MS) : null;
  timer?.unref?.();
  const first = here ? setTimeout(keep, 5000) : null;
  first?.unref?.();
  const stop = () => {
    if (timer) clearInterval(timer);
    if (first) clearTimeout(first);
    if (soon) clearTimeout(soon);
  };

  const outside: OutsideLinks = { statuses: views, sync, unlink };
  return { captures, bringIn, link, linksByNotebook, outside, nudge, onRound: (fn: () => void) => void rounds.add(fn), stop };
}
