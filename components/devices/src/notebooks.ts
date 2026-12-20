// Notebooks on a device brought into the workspace (decision 0181, step 5; 0191; the Devices feature's since 0196 step
// 10, the core's before): as a copy, a new document the workspace's own from then; or linked, a document whose header
// names the notebook (`kuraa-<device>-notebook`) and who linked it, kept in step from the device by that person's
// Kuraa alone: the body and the drawings made again where its version changed, the header kept.
//
// Both ways since 0252 (step 5), where the person lets Kuraa write the device's pages: what is committed of the
// document's typed text is sent to the notebook, character by character by the ids its characters had when last in
// step (notebookText.ts), beside whatever was typed there meanwhile; then the body is made again from the notebook,
// both in it. Only what a notebook holds is sent: a document holding more says what, and nothing goes (nor comes,
// so that nothing of it is lost) until it is taken out. The body is not made again while something typed here is not
// yet committed. Where writing is off, the document is read only here, as before.
//
// What this computer keeps of each link (its version last brought in, who linked it; since step 5, the body last in
// step and the notebook's text then, each character with its id; since 0967, the document it is kept in) is beside the
// person's keys (`kept('links', { yours: true })`, `features/devices/links/`), never in the workspace. A notebook is kept
// in step only where this computer keeps something of its link (0967: linked here, by itself or with its folder), and in
// one document: so a document another member writes naming a notebook, whoever it says linked it, brings nothing in.
//
// A round reads only what changed (0465): a notebook whose version is the one last brought in, and whose document was
// not committed, merged or changed on disk since the last round, is left as it is, nothing of it read from the device
// or from git. Its pages (the text in step, to send what is typed here) are read only when it changed, or once where
// they were not kept and Kuraa may write to it. A document linked with its folder (0465: `kuraa-<device>-folder`, its
// folder link's, folder-links.ts) is kept in step here as any linked notebook; unlinked, its folder leaves it out.
import { LINKED_DOCUMENTS_SERVICE, type WorkspaceContext, type Json, type OutsideLinks, type OutsideLinkView, type Person } from '@kuraa-writer/host-kit';
import { byView, fieldIn, fieldNames, isOwnFileName, kuraaField, linkerFields, linkerOf, pathForTitle, UNLINKED, whose, writingFields, type Linker } from '@kuraa-writer/feature-kit/workspace';
import type { Capture, DeviceCaptures, DeviceConnections, DrawnDocument, PageTextEdit } from './contract.js';
import { readBody, textEdit, type Base, type Style } from './notebookText.js';
import { restAfterFailures } from './rest.js';

/** The header field naming a device's notebook a document is linked to (0207: Kuraa's own). */
export const notebookField = (device: string) => kuraaField(`${device}-notebook`);
/** The header field naming the device's folder a document is linked with (0465): its folder link's, `''` the whole library. */
export const folderField = (device: string) => kuraaField(`${device}-folder`);
/** How often linked notebooks are looked at while the host runs (and a moment after the device says it changed). */
export const NOTEBOOK_SYNC_MS = 120_000;
/**
 * After a round where a notebook failed, how long the rounds of the clock rest (0287): doubled by each such round in
 * a row, to the longest; a round with no failure ends it. A device's news of a change, and a commit, still start one.
 */
export const NOTEBOOK_REST = { first: 4 * 60_000, most: 15 * 60_000 };

/** A name a device can hold, and a document can be titled by: no folder separators or control characters, not too long. */
export const nameable = (s: string) => s.replace(/[\u0000-\u001f\u007f/\\]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Untitled';

/** What this computer keeps of a link: its version last brought in, and who linked it (credited with what comes in). */
interface Kept {
  version: string;
  /** The document it is kept in step in (0967); where unsaid (kept before), the only one naming it. */
  path?: string;
  /** The other documents naming it seen beside that one (0967): never its own, so never followed to. */
  others?: string[];
  by?: { name: string; email: string };
  /** The document's body last in step (0252, step 5): a body committed otherwise is a change made here. */
  doc?: string;
  /** The notebook's text then, page by page: its characters with their ids, its paragraphs' styles; whether the page is in the document. */
  base?: (Base & { page: string; inDoc: boolean })[];
}

/** A notebook's text page by page, as what was last in step is kept. A page is in its document where it has words or drawings. */
export const baseOf = (doc: DrawnDocument): NonNullable<Kept['base']> => doc.pages.map((p) => ({
  page: p.id,
  chars: p.text?.chars ?? '',
  ids: p.text?.ids ?? [],
  styles: (p.text?.paragraphs ?? []).map((x) => x.style as Style),
  inDoc: !!p.text?.paragraphs.some((x) => x.text.trim()) || p.strokes.length > 0 || p.groups.length > 0,
}));
/** Two bodies the same, but for the blank lines and spaces at their ends. */
const sameBody = (a: string, b: string) => a.replace(/\s+$/, '') === b.replace(/\s+$/, '');

interface Linked {
  path: string;
  /** The header field naming the notebook, as the document has it (by its name now, or before 0207). */
  field: string;
  device: { id: string; label: string };
  id: string;
  by: Linker | null;
  /** The device's folder it is linked with (0465), `''` the whole library; null where it is linked alone. */
  folder: string | null;
}

/** What a folder link (0465) tells the notebooks' rounds, and asks of them. */
export interface NotebookFolders {
  /** A folder link's name, as the banner says it ('Notes', or the device's whole library); null where none is here. */
  nameOf(device: string, folder: string): string | null;
  /** A document linked with its folder unlinked here: its notebook left out of the folder from then. */
  leave(device: string, folder: string, id: string): Promise<void>;
  /** Run first in each round (the folder links kept in step), its failure said in the log. */
  round(): Promise<void>;
}

/**
 * What is kept in step of a notebook as it is brought in by its folder link (0465): its version, and its body then; for
 * one made on the device for a document made here (step 2), its blank pages' text (`baseOf`), so that what is in the
 * document is sent at the next round.
 */
export interface NotebookKept { device: string; id: string; version: string; body: string; path: string; base?: ReturnType<typeof baseOf> }

type Status = Pick<OutsideLinkView, 'state' | 'why' | 'at'> & { name?: string };

/** A notebook's link, as the banner above its document says it (0329): in few words, and in full on hovering. */
const linkedTo = (device: string) => `Linked to your ${device}`;
const notebookAbout = (device: string, name: string | null, folder?: string | null) =>
  `${name ? `The notebook ${name}` : 'A notebook'} on your ${device}${folder ? `, linked with ${folder}` : ''}`;
const othersNotebook = (by: Linker, label: string) => [`Synced by ${by.name}’s Kuraa, from their ${label}.`];
/** Why a notebook this person may keep is not kept in step here (0967): linked on another computer (Library's words, 0191). */
const elsewhereWhy = (me: string | null, by: Linker | null) =>
  [whose(me, by) === 'you' ? 'Synced from your other computer.' : 'Synced from the computer it was linked on.'];
const credited = (by: { name: string; email: string } | undefined): Person | null => (by && (by.name || by.email) ? { name: by.name, email: by.email, color: '' } : null);

/** Notebooks brought in and linked, for one workspace: kept in step while the host runs (`stop` ends it). */
/**
 * `keeper`: whether this Kuraa keeps the workspace's linked notebooks and folders in step at this round, not another on
 * this computer with the same workspace (0581); and how it lets go as it closes. This one, unless said.
 */
export function notebooks(ctx: WorkspaceContext, devices: () => DeviceConnections | null, folders?: NotebookFolders, keeper?: { mine(): Promise<boolean>; release(): void }) {
  const linked = () => ctx.service(LINKED_DOCUMENTS_SERVICE);
  const store = () => ctx.kept('links', { yours: true });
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
    if (!c) throw new Error(`Pair your ${device.label} first.`);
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
    return found.filter((d) => byField.has(d.field)).map((d) => {
      const device = byField.get(d.field)!;
      const folder = fieldIn(d.fields, folderField(device.id));
      return { path: d.path, field: d.field, device, id: d.value, by: linkerOf(d.fields), folder: typeof folder === 'string' ? folder : null };
    });
  };

  /**
   * The document each notebook is kept in step in here (0967), by `<device>:<id>`: only where this computer keeps
   * something of its link (`links`, changed here as found). The document it was last kept in, the others naming it
   * remembered (`others`, those still there). That one gone: the only one naming it, where none other was seen beside it
   * (moved, here or elsewhere); else what is kept of it forgotten here, never picked up later by another document. Never
   * another person's. Only the notebooks of `devices`, those this host has.
   */
  const settle = (docs: Linked[], links: Record<string, Kept>, me: string | null, devices: Set<string>): Map<string, string> => {
    const of = new Map<string, Linked[]>();
    for (const d of docs) {
      if (d.by && whose(me, d.by) === 'other') continue;
      const key = `${d.device.id}:${d.id}`;
      of.set(key, [...(of.get(key) ?? []), d]);
    }
    const out = new Map<string, string>();
    for (const [key, kept] of Object.entries(links)) {
      if (!devices.has(key.slice(0, key.indexOf(':')))) continue;
      const ds = of.get(key) ?? [];
      const at = ds.find((d) => d.path === kept.path);
      if (at) {
        const rest = ds.filter((d) => d !== at).map((d) => d.path);
        const { others: _, ...was } = kept;
        links[key] = rest.length ? { ...was, others: rest } : was;
        out.set(key, at.path);
        continue;
      }
      const to = ds.length === 1 && !kept.others?.length ? ds[0]! : null;
      if (to) {
        links[key] = { ...kept, path: to.path };
        out.set(key, to.path);
        continue;
      }
      delete links[key];
    }
    return out;
  };
  /** The devices this host has, by their ids. */
  const deviceIds = () => new Set((devices()?.devices() ?? []).map((d) => d.id));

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
    return { path, files: content.files.length, capture, body: content.markdown };
  };

  /**
   * One linked notebook kept in step: what was committed here sent to it, where it changed here and may be (0252, step
   * 5); then, where the notebook changed (or was just written), the body and the drawings made again, the header kept.
   */
  const syncOne = async (d: Linked, found: Capture, c: DeviceCaptures, links: Record<string, Kept>, fresh = true) => {
    const key = `${d.device.id}:${d.id}`;
    const kept = links[key];
    let capture = found;
    const pages = (await devices()?.connection(d.device.id))?.pages;
    // Nothing changed on either side since it was last in step (0465): its version the same, its document not committed,
    // merged or changed on disk since, and its text in step kept where Kuraa may write to it. Nothing read.
    if (!fresh && kept && kept.version === capture.version && kept.doc !== undefined && (kept.base || !pages?.edit) && statuses.get(d.path)?.state === 'in-step') return;
    // Its body made again, its header kept: each asked of its type (0207).
    const header = ctx.typeOf(d.path)?.header;
    const withBody = header?.withBody;
    const bodyOf = header?.body;
    if (!header || !withBody || !bodyOf) return said(d.path, { state: 'problem', why: [`${d.path} can’t be read here, so it is not synced.`] });
    const files = `${d.path.slice(d.path.lastIndexOf('/') + 1)}.files`;
    const committed = (await ctx.history.read([{ commit: 'HEAD', path: d.path }]))[0] ?? null;
    const docBody = committed === null ? null : bodyOf.call(header, committed);
    let changedThere = kept?.version !== capture.version;

    // Changed here: sent, as edits of the notebook's characters as they were when last in step.
    if (kept?.doc !== undefined && kept.base && docBody !== null && !sameBody(docBody, kept.doc)) {
      if (!pages?.edit) return said(d.path, { state: 'not-sent', why: [`Changes here are not sent. Turn on Change it from Kuraa for your ${d.device.label}.`], name: capture.name });
      const read = readBody(docBody, files);
      if ('cannot' in read) return said(d.path, { state: 'not-sent', why: read.cannot.map((x) => `A notebook can’t hold ${x}. Take it out to send the rest.`), name: capture.name });
      // Nothing on the notebook yet (one just made for a document made here, 0465 step 2, or one left blank): its first
      // pages typed on, as many as the document has.
      const blank = !kept.base.some((b) => b.inDoc) && read.pages.length <= kept.base.length;
      const inDoc = blank ? kept.base.slice(0, read.pages.length) : kept.base.filter((b) => b.inDoc);
      if (read.pages.length !== inDoc.length) return said(d.path, { state: 'not-sent', why: ['Only typed text is sent, not added or removed pages.'], name: capture.name });
      const edits: PageTextEdit[] = inDoc.flatMap((b, i) => {
        const e = textEdit(b, read.pages[i]!);
        return e ? [{ kind: 'text' as const, page: b.page, ...e }] : [];
      });
      if (edits.length) await pages.edit(d.id, edits);
      // Read again, with what was sent: the body made again from it, both sides' changes in it.
      changedThere = true;
      capture = (await captureOf(c, d.id)) ?? capture;
    }

    let doc = kept?.doc;
    if (changedThere) {
      const content = await c.take(capture, files);
      const title = nameable(capture.name);
      let typing = false;
      let written: string | null = null;
      await ctx.edit(d.path, (t) => {
        if (t === null) return null;
        // Something typed here and not yet committed: left as it is, brought in once it is committed.
        if (docBody !== null && !sameBody(bodyOf.call(header, t), docBody)) {
          typing = true;
          return t;
        }
        // Renamed on the device: its title follows.
        written = header.write(withBody.call(header, t, content.markdown), { title });
        return written;
      }, { message: `From ${d.device.label}: ${title}`, by: credited(kept?.by), files: content.files.map((f) => ({ name: f.name, data: f.bytes })) });
      if (typing) return said(d.path, { state: 'waiting', why: ['Changes from the notebook come in once you stop typing here.'], name: capture.name });
      doc = written === null ? doc : bodyOf.call(header, written);
    } else if (doc === undefined && docBody !== null) doc = docBody;
    // What is in step now: the body, and the notebook's text with its characters' ids (where its pages can be read):
    // read again only where it changed, or where none is kept and Kuraa may write to it (0465). Unchanged, what was kept
    // is still the text of this version.
    const base = pages && (changedThere || (!kept?.base && pages.edit)) ? baseOf(await pages.read(d.id)) : kept?.base;
    links[key] = { version: capture.version, path: d.path, ...(kept?.others ? { others: kept.others } : {}), ...(kept?.by ? { by: kept.by } : {}), ...(doc !== undefined ? { doc } : {}), ...(base ? { base } : {}) };
    said(d.path, { state: 'in-step', name: capture.name });
  };

  let running: Promise<void> | null = null;
  /**
   * The documents committed, merged or changed on disk since the last round (0465): only these are read from git
   * again; `everything`, all of them (a host's first round, a branch switched, a document that failed).
   */
  const touched = new Set<string>();
  let everything = true;
  /** How the clock's rounds rest after rounds where a notebook failed (0287). */
  const rest = restAfterFailures(NOTEBOOK_REST);
  /** Every notebook linked in the workspace that this person keeps, kept in step once (a round going is waited for). */
  const sync = (): Promise<void> => {
    if (running) return running;
    const run = (async () => {
      const svc = devices();
      // The workspace's linked documents not known (the core's service not there): nothing kept or forgotten.
      if (!svc || !linked()) return;
      const docs = await linkedNotebooks();
      const links = await readStore();
      if (!docs.length && !Object.keys(links).length) return;
      const me = ctx.me();
      let failed = false;
      const all = everything;
      const fresh = new Set(touched);
      everything = false;
      touched.clear();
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
      const keptAt = settle(docs, links, me, deviceIds());
      for (const d of docs) {
        if (d.by && whose(me, d.by) === 'other') continue;
        // Not linked here (0967): left to the computer it was linked on, whoever its header names. Nothing asked of the device.
        if (keptAt.get(`${d.device.id}:${d.id}`) !== d.path) continue;
        try {
          const there = await list(d.device.id);
          if (!there) {
            said(d.path, { state: 'problem', why: [`Pair your ${d.device.label} on this computer to sync it here.`] });
            continue;
          }
          const capture = await captureOf(there.c, d.id, there.found);
          if (!capture) {
            said(d.path, { state: 'gone', why: [`The notebook is ${goneFrom(there.c, d.device.label)}.`] });
            continue;
          }
          await syncOne(d, capture, there.c, links, all || fresh.has(d.path));
        } catch (e) {
          const why = (e as Error).message;
          failed = true;
          touched.add(d.path);
          // Said once, not again each round while it is so.
          const was = statuses.get(d.path);
          const again = was?.state === 'problem' && was.why?.length === 1 && was.why[0] === why;
          said(d.path, { state: 'problem', why: [why] });
          if (!again) ctx.log(`could not keep ${d.path} in step with its notebook: ${why}`);
        }
      }
      // The device failing (reMarkable asking Kuraa to slow down, 0287): the clock's rounds rest a while.
      rest.after(failed);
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
    // What is in step from the start (0252, step 5): the body brought in, and the notebook's text with its characters'
    // ids, so what is typed here first is sent from it, whether or not a round has come between.
    const pages = (await devices()?.connection(device))?.pages;
    // Where they cannot be read now, the first round reads them.
    const base = pages ? await pages.read(id).then(baseOf, () => undefined) : undefined;
    const links = await readStore();
    links[`${device}:${id}`] = { version: made.capture.version, path: made.path, ...(by && (by.name || by.email) ? { by: { name: by.name, email: by.email } } : {}), doc: made.body, ...(base ? { base } : {}) };
    await writeStore(links);
    said(made.path, { state: 'in-step', name: made.capture.name });
    return { path: made.path };
  };

  /** The notebooks linked in the workspace, by `<device>:<id>`: the path of the document linked to each. */
  const linksByNotebook = async (): Promise<Map<string, string>> => new Map((await linkedNotebooks()).map((d) => [`${d.device.id}:${d.id}`, d.path]));

  /** Whether a device's pages may be written from here now (the person allows it): a notebook's document is then typed in. */
  const writable = async (device: string) => !!(await devices()?.connection(device).catch(() => null))?.pages?.edit;

  const views = async (): Promise<OutsideLinkView[]> => {
    const links = await readStore();
    const me = ctx.me();
    const docs = await linkedNotebooks();
    const writes = new Map<string, boolean>();
    for (const d of docs) if (!writes.has(d.device.id)) writes.set(d.device.id, await writable(d.device.id));
    // As the next round will find them, nothing written.
    const keptAt = settle(docs, { ...links }, me, deviceIds());
    return docs.map((d) => {
      const s = statuses.get(d.path);
      const other = d.by && whose(me, d.by) === 'other';
      const kept = keptAt.get(`${d.device.id}:${d.id}`) === d.path;
      const state: Status = other ? { state: 'elsewhere', why: othersNotebook(d.by!, d.device.label) } : !kept ? { state: 'elsewhere', why: elsewhereWhy(me, d.by) } : s ?? { state: 'waiting' };
      return {
        // Both ways (0252, step 5) where it is kept here and the person lets Kuraa write the device's pages.
        path: d.path, field: d.field, source: d.device.label, label: linkedTo(d.device.label), about: notebookAbout(d.device.label, s?.name ?? null, d.folder !== null ? folders?.nameOf(d.device.id, d.folder) : null), name: s?.name ?? null, both: !other && kept && !!writes.get(d.device.id),
        by: byView(me, d.by, kept), keptHere: !other && kept,
        state: state.state, ...(state.why ? { why: state.why } : {}), ...(s?.at ? { at: s.at } : {}),
      };
    });
  };

  const unlink = async (path: string, by: Person | null): Promise<boolean> => {
    const d = (await linkedNotebooks()).find((x) => x.path === path);
    if (!d) return false;
    await ctx.setHeader(path, { ...writingFields({ [notebookField(d.device.id)]: null, ...(d.folder !== null ? { [folderField(d.device.id)]: null } : {}) }), ...UNLINKED } as { [field: string]: Json }, { message: `Unlink ${path} from its notebook`, by });
    // Linked with its folder (0465): the folder leaves the notebook out from now, so it is not brought in again.
    if (d.folder !== null) await folders?.leave(d.device.id, d.folder, d.id);
    const links = await readStore();
    delete links[`${d.device.id}:${d.id}`];
    await writeStore(links);
    statuses.delete(path);
    return true;
  };

  // Kept in step while the host runs: a moment after a device says it changed (`nudge`, by whoever listens to the
  // devices), and every two minutes (less often after rounds that failed: NOTEBOOK_REST). Only on a host that is the person's own: on any other, their pairing is not
  // reached. Each round first tells whoever asked (`onRound`): the devices are listened to as they are first seen.
  // The rounds are the host's (ctx.every, 0417 §4): at their resting pace while the device saves its battery, and none
  // offline (0389); on the clock, none while they rest after failing (0287), though news of a change still starts one.
  // Whether this host is the person's own is asked at each round, not as the part starts: Devices' service is its
  // person part's (0427 §4), which may start after this part does.
  const rounds = new Set<() => void>();
  /** Whether the round coming was asked for by news of a change, not by the clock. */
  let news = false;
  /** Whether another Kuraa on this computer kept them in step at the last round (0581): said once as it starts. */
  let elsewhere = false;
  const round = ctx.every({
    ms: NOTEBOOK_SYNC_MS,
    first: 5000,
    due: async () => {
      const asked = news;
      news = false;
      if (!devices()) return;
      // The same workspace kept in step by another Kuraa on this computer (0581): left to it, news or not (it hears
      // the device's news too, and what is typed here reaches it as the workspace syncs).
      const mine = keeper ? await keeper.mine().catch(() => true) : true;
      if (!mine) {
        if (!elsewhere) ctx.log('linked notebooks and folders: synced by another Kuraa on this computer.');
        elsewhere = true;
        return;
      }
      elsewhere = false;
      if (!asked && rest.resting()) return;
      for (const fn of rounds) fn();
      // The folder links first (0465): what they bring in, move or take away, then every notebook kept in step.
      if (folders) await folders.round().catch((e: Error) => ctx.log(`could not keep linked folders in step: ${e.message}`));
      await sync().catch((e: Error) => ctx.log(`could not keep linked notebooks in step: ${e.message}`));
    },
  });
  const nudge = () => {
    news = true;
    round.nudge();
  };
  // A linked notebook's document committed (typed in here: 0252, step 5): kept in step a moment after.
  const offCommit = ctx.on('commit', async ({ paths }) => {
    for (const p of paths) touched.add(p);
    if (!paths.length || !devices()) return;
    const docs = await linkedNotebooks().catch(() => []);
    if (docs.some((d) => paths.includes(d.path))) nudge();
  });
  // Changed otherwise (0465): brought in from another device, or on disk; read from git again at the next round.
  const offMerge = ctx.on('merge', ({ paths }) => {
    for (const p of paths) touched.add(p);
  });
  const offDisk = ctx.on('disk', ({ paths, all }) => {
    if (all) everything = true;
    for (const p of paths) touched.add(p);
  });
  const stop = () => {
    round.stop();
    keeper?.release();
    offCommit();
    offMerge();
    offDisk();
  };

  /**
   * Notebooks brought in by a folder link (0465), what is in step with each kept as `link` keeps it: their version, the
   * body brought in, credited to who linked the folder. Their text in step is read at their first round, where Kuraa
   * may write to them.
   */
  const remember = async (made: NotebookKept[], by: { name: string; email: string } | null) => {
    if (!made.length) return;
    const links = await readStore();
    for (const m of made) links[`${m.device}:${m.id}`] = { version: m.version, path: m.path, ...(by && (by.name || by.email) ? { by } : {}), doc: m.body, ...(m.base ? { base: m.base } : {}) };
    await writeStore(links);
  };
  /** What is kept of notebooks no longer linked here (0465: a folder unlinked), forgotten. */
  const forget = async (keys: { device: string; id: string }[]) => {
    if (!keys.length) return;
    const links = await readStore();
    for (const k of keys) delete links[`${k.device}:${k.id}`];
    await writeStore(links);
  };

  const outside: OutsideLinks = { statuses: views, sync, unlink };
  return { captures, bringIn, link, linksByNotebook, outside, nudge, remember, forget, onRound: (fn: () => void) => void rounds.add(fn), stop };
}
