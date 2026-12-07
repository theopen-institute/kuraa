// A device's folder linked whole to a folder of the workspace, or its whole library (decision 0465): declared once, in
// the workspace's folder (`.kuraa-link`: the device, its folder, who linked it, the notebooks left out), and kept so by
// the linker's Kuraa alone, as any link is (0191). What is where is the tablet's: each round, what is in the device's
// folder and its folders is made, renamed, moved or taken away in the workspace's folder as the tablet has it now, a
// device folder renamed as one move. A notebook is a linked document (its header naming it and the folder link it came
// by: notebooks.ts keeps its body in step); a PDF or an EPUB a small document naming it, never its file.
//
// A round reads what changed, not what is linked: the library listed once (one request where nothing changed, its
// small files kept by their hash), what each document is read once per version of it, the workspace's linked
// documents from the core's kept headers. Ten documents a commit, as many as five minutes allow, then the next round.
import { LINKED_DOCUMENTS_SERVICE, type Json, type LinkedDocumentsService, type OutsideLinks, type OutsideLinkView, type Person, type WorkspaceContext } from '@kuraa-writer/host-kit';
import { byView, fieldIn, folderName, kuraaField, linkerFields, linkerOf, pathForTitle, slugify, UNLINKED, whose, writingFields, type Linker } from '@kuraa-writer/feature-kit/workspace';
import type { DeviceConnection, DeviceConnections, FolderLinkView, LibraryEntry } from './contract.js';
import { folderField, nameable, notebookField, type NotebookKept } from './notebooks.js';

/** The file in the workspace's folder declaring its link (0465): an app's file about its folder (0093), not shown. */
export const LINK_FILE = '.kuraa-link';
/** The header field naming a device's PDF or EPUB a document stands for (0465: its folder link's). */
export const documentField = (device: string) => kuraaField(`${device}-document`);
/** Documents brought in a commit. */
export const FOLDER_BATCH = 10;
/** How long a round brings documents in before it leaves the rest to the next. */
export const FOLDER_ROUND_MS = 5 * 60_000;

/** A folder link, as its file declares it and where it is. */
export interface FolderLink {
  /** The workspace's folder, without a slash at its end. */
  path: string;
  device: string;
  /** The device's folder by its id; `''` its whole library. */
  folder: string;
  /** The device's folder's name when linked; `''` for the whole library. */
  name: string;
  by: Linker | null;
  /** Notebooks (and PDFs, EPUBs) unlinked here: not brought in again. */
  left: string[];
}

type State = FolderLinkView['state'];
interface Status { state: State; why: string[]; at: string | null; documents: number; waiting: number }

/** A document of the workspace linked to something on a device, as the core's kept headers say. */
interface LinkedDoc { path: string; id: string; folder: string | null; kind: 'notebook' | 'document' }

/** What the folder links need of the notebooks' part: what is kept in step of the notebooks they bring in. */
export interface FolderNotebooks {
  remember(made: NotebookKept[], by: { name: string; email: string } | null): Promise<void>;
  forget(keys: { device: string; id: string }[]): Promise<void>;
}

/** A path's folder, with its slash: `a/b.md` → `a/`, `b.md` → `''`. */
const folderOfPath = (p: string) => p.slice(0, p.lastIndexOf('/') + 1);
/** A document's name without its folder or `.md`. */
const stemOfPath = (p: string) => p.slice(p.lastIndexOf('/') + 1).replace(/\.md$/i, '');
/** Whether a document's file is named for a title, as `pathForTitle` names one (with a number added, where one was taken). */
const namedFor = (p: string, title: string) => {
  const base = slugify(title);
  const stem = stemOfPath(p);
  return stem === base || new RegExp(`^${base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-\\d+$`).test(stem);
};

/** A link file's declaration read; null where it is not one. */
export function readDeclared(path: string, text: string | null): FolderLink | null {
  if (text === null) return null;
  let d: Record<string, unknown>;
  try {
    d = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (!d || typeof d !== 'object' || typeof d.device !== 'string' || typeof d.folder !== 'string') return null;
  const folder = path === LINK_FILE ? '' : path.slice(0, -(LINK_FILE.length + 1));
  if (!folder) return null;
  const left = Array.isArray(d.left) ? d.left.filter((x): x is string => typeof x === 'string') : [];
  return { path: folder, device: d.device, folder: d.folder, name: typeof d.name === 'string' ? d.name : '', by: linkerOf(d), left };
}

/** A link file's text: its declaration, as JSON people can read. */
export const declared = (l: { device: string; folder: string; name: string; left: string[] }, linker: Record<string, string>) =>
  `${JSON.stringify({ device: l.device, folder: l.folder, name: l.name, ...linker, left: l.left }, null, 2)}\n`;

/** The small document a PDF or an EPUB of a folder link is (0465): its header, and words saying where it is. */
const stubBody = (format: 'pdf' | 'epub', label: string) =>
  `*${format === 'pdf' ? 'A PDF' : 'An EPUB'} on your ${label}, kept there rather than here: open it from Devices.*\n`;

/** The folder links of one workspace: kept in step in the notebooks' rounds (`round`), made and undone from the Devices view. */
export function folderLinks(ctx: WorkspaceContext, devices: () => DeviceConnections | null, notebooks: FolderNotebooks) {
  const linked = () => ctx.service<LinkedDocumentsService>(LINKED_DOCUMENTS_SERVICE);
  const queue = ctx.serial();
  /** The links as last read, by their folder. */
  let known = new Map<string, FolderLink>();
  const statuses = new Map<string, Status>();
  /**
   * The documents of each link missing from the device's folder at the last round, by the link's folder: taken away
   * here only when missing two rounds running, so that one listing leaving an item out (one the cloud could not read)
   * takes nothing away.
   */
  const missing = new Map<string, Set<string>>();
  /** What each document is, by its id, at the version it was read (0465: read once per version). */
  const formats = new Map<string, { version: string | undefined; format: 'pdf' | 'epub' | 'notebook' }>();

  const labelOf = (device: string) => devices()?.devices().find((d) => d.id === device)?.label ?? device;
  const what = (l: { folder: string; name: string }, label: string) => (l.folder ? `the folder ${l.name}` : `all of your ${label}`);
  const said = (path: string, s: Partial<Status> & { state: State }) => {
    const was = statuses.get(path);
    statuses.set(path, { why: [], documents: was?.documents ?? 0, waiting: 0, ...s, at: new Date().toISOString() });
  };

  /** The links declared in the workspace now, read from their files. */
  const read = async (files?: string[]): Promise<Map<string, FolderLink>> => {
    const out = new Map<string, FolderLink>();
    for (const f of files ?? await ctx.list()) {
      if (!f.endsWith(`/${LINK_FILE}`)) continue;
      const l = readDeclared(f, await ctx.read(f));
      if (l) out.set(l.path, l);
    }
    known = out;
    return out;
  };

  /** The workspace's documents linked to something of a device, by the core's kept headers. */
  const linkedDocs = async (device: string): Promise<LinkedDoc[]> => {
    const found = (await linked()?.find([notebookField(device), documentField(device)])) ?? [];
    const notebook = new Set([notebookField(device), notebookField(device).replace(/^kuraa-/, '')]);
    return found.map((d) => {
      const folder = fieldIn(d.fields, folderField(device));
      return { path: d.path, id: d.value, folder: typeof folder === 'string' ? folder : null, kind: notebook.has(d.field) ? 'notebook' : 'document' };
    });
  };

  /** What each document named is: those read at their version already from what is kept, the rest asked for together. */
  const formatsOf = async (c: DeviceConnection, entries: LibraryEntry[]) => {
    const ask = entries.filter((e) => formats.get(e.id)?.version !== e.version || e.version === undefined);
    if (ask.length) {
      if (!c.library?.formats) throw new Error('This device cannot say what its documents are, so its folders cannot be linked whole.');
      const got = await c.library.formats(ask.map((e) => e.id));
      for (const e of ask) {
        const f = got[e.id];
        if (f) formats.set(e.id, { version: e.version, format: f });
        else formats.delete(e.id);
      }
    }
  };

  /**
   * One folder link kept as the tablet has it (0465): what is there, in its folders, each where it goes in the
   * workspace's folder; then the workspace's made so: folders renamed, documents moved and renamed, those gone taken
   * away, those new brought in, ten a commit until `deadline`.
   */
  const keep = async (l: FolderLink, c: DeviceConnection, entries: LibraryEntry[], docs: LinkedDoc[], files: string[], deadline: number) => {
    const label = labelOf(l.device);
    const byId = new Map(entries.map((e) => [e.id, e]));
    if (l.folder && !byId.get(l.folder)?.folder) {
      said(l.path, { state: 'gone', why: [`${l.name || 'Its folder'} is no longer on your ${label} (or is in its trash): nothing is changed here until it is back.`] });
      return;
    }
    // Where each of the device's folders goes, and each document in them: a folder by its name (a number added where
    // two in one folder have one), a document by its title.
    const children = new Map<string, LibraryEntry[]>();
    for (const e of entries) children.set(e.parent, [...(children.get(e.parent) ?? []), e]);
    const root = `${l.path}/`;
    const dirOf = new Map<string, string>([[l.folder, root]]);
    const inside: { e: LibraryEntry; dir: string }[] = [];
    const walk = (id: string, dir: string, depth: number) => {
      const kids = [...(children.get(id) ?? [])].sort((a, b) => a.id.localeCompare(b.id));
      const taken: string[] = [];
      for (const k of kids) {
        if (!k.folder || depth > 64) continue;
        const name = folderName(k.name, taken);
        taken.push(name);
        dirOf.set(k.id, `${dir}${name}/`);
        walk(k.id, `${dir}${name}/`, depth + 1);
      }
      for (const k of kids) if (!k.folder) inside.push({ e: k, dir });
    };
    walk(l.folder, root, 0);
    await formatsOf(c, inside.map((x) => x.e));
    const left = new Set(l.left);
    const want = new Map(inside.flatMap((x) => {
      const f = formats.get(x.e.id)?.format;
      return f && !left.has(x.e.id) ? [[x.e.id, { ...x, format: f }] as const] : [];
    }));

    // Its documents here, each once (by the first found), and every one of the device's linked anywhere here.
    const mine = new Map<string, string>();
    for (const d of docs) if (d.folder === l.folder && !mine.has(d.id)) mine.set(d.id, d.path);
    const anywhere = new Set(docs.map((d) => d.id));
    const taken = [...files];
    const exists = (p: string) => taken.some((f) => f === p || f.startsWith(`${p}/`) || f.startsWith(`${p}.files/`));
    const moved = (from: string, to: string) => {
      for (let i = 0; i < taken.length; i++) {
        const f = taken[i]!;
        if (f === from || f.startsWith(`${from}/`) || f.startsWith(`${from}.files/`)) taken[i] = `${to}${f.slice(from.length)}`;
      }
      for (const [id, p] of mine) if (p === from || p.startsWith(`${from}/`)) mine.set(id, `${to}${p.slice(from.length)}`);
    };
    const placeOf = (w: { e: LibraryEntry; dir: string }, at: string | null) => {
      const title = nameable(w.e.name);
      if (at && folderOfPath(at) === w.dir && namedFor(at, title)) return at;
      return pathForTitle(title, '.md', w.dir, taken, at ?? undefined);
    };
    const why: string[] = [];

    // A device folder renamed or moved: its folder here moved as one, where its documents here are together in a folder
    // of their own and nothing is where it goes.
    for (const [id, dir] of [...dirOf].sort((a, b) => a[1].length - b[1].length)) {
      if (id === l.folder) continue;
      const ours = [...mine].filter(([doc]) => want.get(doc)?.e.parent === id).map(([, p]) => folderOfPath(p));
      const at = ours[0];
      if (!at || ours.some((x) => x !== at) || at === dir || at === root || !at.startsWith(root) || dir.startsWith(at)) continue;
      if ([...mine].some(([doc, p]) => folderOfPath(p) === at && want.get(doc)?.e.parent !== id)) continue;
      if (exists(dir.slice(0, -1))) continue;
      await ctx.rename(at.slice(0, -1), dir.slice(0, -1), { message: `From ${label}: the folder ${at.slice(0, -1)} is now ${dir.slice(0, -1)}` });
      moved(at.slice(0, -1), dir.slice(0, -1));
    }

    // Each document where the tablet has it, by its name there: moved, renamed (its title too).
    for (const [id, w] of want) {
      const at = mine.get(id);
      if (!at) continue;
      const to = placeOf(w, at);
      if (to === at) continue;
      if (exists(to)) {
        why.push(`${w.e.name} is not moved to ${to}: something is there.`);
        continue;
      }
      await ctx.rename(at, to, { title: nameable(w.e.name), message: `From ${label}: ${nameable(w.e.name)} moved to ${to}` });
      moved(at, to);
    }

    // Gone from the device's folder (moved out of it, into the trash, deleted) two rounds running: taken away here, as
    // the file tree deletes (undoable). One still there whatever it is (what it is not read) is not gone.
    const there = new Set(inside.map((x) => x.e.id));
    const before = missing.get(l.path) ?? new Set<string>();
    const now = new Set<string>();
    const forgotten: { device: string; id: string }[] = [];
    for (const [id, at] of [...mine]) {
      if (there.has(id) || left.has(id)) continue;
      now.add(id);
      if (!before.has(id)) continue;
      await ctx.remove(at, { message: `From ${label}: ${stemOfPath(at)} is no longer in ${what(l, label)}` });
      now.delete(id);
      mine.delete(id);
      forgotten.push({ device: l.device, id });
      for (let i = taken.length - 1; i >= 0; i--) if (taken[i] === at || taken[i]!.startsWith(`${at}.files/`)) taken.splice(i, 1);
    }
    missing.set(l.path, now);
    await notebooks.forget(forgotten);

    // New: brought in, ten a commit, while there is time. One linked anywhere here already is left where it is.
    const linker = l.by ? linkerFields(l.by.id, { name: l.by.name }) : {};
    const toMake = [...want].filter(([id]) => !anywhere.has(id));
    let made = 0;
    while (made < toMake.length && Date.now() < deadline) {
      const batch = toMake.slice(made, made + FOLDER_BATCH);
      const files: { path: string; text?: string; bytes?: Uint8Array }[] = [];
      const kept: NotebookKept[] = [];
      for (const [id, w] of batch) {
        const title = nameable(w.e.name);
        const path = placeOf(w, null);
        taken.push(path);
        const fields = { [w.format === 'notebook' ? notebookField(l.device) : documentField(l.device)]: id, [folderField(l.device)]: l.folder, ...linker };
        const header = `---\ntitle: ${JSON.stringify(title)}\n${Object.entries(fields).map(([k, v]) => `${k}: ${JSON.stringify(v)}\n`).join('')}---\n\n`;
        if (w.format === 'notebook') {
          if (!c.captures) throw new Error(`Nothing can be brought in from a ${label}.`);
          const content = await c.captures.take({ id, version: w.e.version ?? '', name: w.e.name, folder: [] }, `${path.slice(path.lastIndexOf('/') + 1)}.files`);
          files.push({ path, text: header + content.markdown }, ...content.files.map((f) => ({ path: `${path}.files/${f.name}`, bytes: f.bytes })));
          kept.push({ device: l.device, id, version: w.e.version ?? '', body: content.markdown });
        } else files.push({ path, text: header + stubBody(w.format, label) });
      }
      await ctx.create(files, { message: batch.length === 1 ? `From ${label}: ${nameable(batch[0]![1].e.name)}` : `From ${label}: ${batch.length} documents of ${what(l, label)}` });
      await notebooks.remember(kept, null);
      made += batch.length;
    }
    const documents = [...want.keys()].filter((id) => mine.has(id) || toMake.slice(0, made).some(([x]) => x === id)).length;
    const waiting = toMake.length - made;
    said(l.path, { state: waiting ? 'filling' : 'in-step', why, documents, waiting });
  };

  /** Every folder link this person keeps, kept as the tablet has it now (one round; another waits for it). */
  const round = () => queue(async () => {
    const svc = devices();
    if (!svc) return;
    const files = await ctx.list();
    const links = await read(files);
    if (!links.size) return;
    const me = ctx.me();
    const deadline = Date.now() + FOLDER_ROUND_MS;
    const listed = new Map<string, Promise<{ c: DeviceConnection; entries: LibraryEntry[]; docs: LinkedDoc[] } | null>>();
    const listing = (device: string) => {
      if (!listed.has(device)) {
        listed.set(device, (async () => {
          if (!(await svc.paired(device))) return null;
          const c = await svc.connection(device);
          if (!c?.library) return null;
          return { c, entries: (await c.library.list()).entries, docs: await linkedDocs(device) };
        })());
      }
      return listed.get(device)!;
    };
    let failed: Error | null = null;
    for (const l of links.values()) {
      if (l.by && whose(me, l.by) === 'other') {
        said(l.path, { state: 'elsewhere', why: [`Kept by ${l.by.name}’s Kuraa: what changes on their ${labelOf(l.device)} comes in when theirs next looks.`] });
        continue;
      }
      try {
        const there = await listing(l.device);
        if (!there) {
          said(l.path, { state: 'problem', why: [`Pair your ${labelOf(l.device)} on this computer (Settings › Components › You) to keep it in step here.`] });
          continue;
        }
        await keep(l, there.c, there.entries, there.docs, files, deadline);
      } catch (e) {
        failed = e as Error;
        const was = statuses.get(l.path);
        if (!(was?.state === 'problem' && was.why[0] === failed.message)) ctx.log(`could not keep ${l.path}/ in step with ${labelOf(l.device)}: ${failed.message}`);
        said(l.path, { state: 'problem', why: [failed.message] });
      }
    }
    if (failed) throw failed;
  });

  /**
   * A device's folder (`''`: its whole library) linked to a folder of the workspace (0465): declared there, kept in step
   * from the next round. Refused, in words, where it cannot be: not paired, the folder gone, the workspace's folder
   * linked already or in or around one that is, the device's folder in or around one linked here.
   */
  const link = (device: string, folder: string, path: string, by: Person | null) => queue(async () => {
    const svc = devices();
    const label = labelOf(device);
    const c = svc && (await svc.paired(device)) ? await svc.connection(device) : null;
    if (!c?.library) throw new Error(`Pair your ${label} first, in Settings › Components › You.`);
    if (!c.library.formats) throw new Error(`A ${label}’s folders cannot be linked whole.`);
    const entries = (await c.library.list()).entries;
    const byId = new Map(entries.map((e) => [e.id, e]));
    const target = folder ? byId.get(folder) : null;
    if (folder && !target?.folder) throw new Error(`That folder is no longer on your ${label}.`);
    const links = await read();
    const at = path.replace(/^\/+|\/+$/g, '');
    if (at.split('/').some((p) => p.startsWith('.'))) throw new Error(`${at}/ is a folder of the app's own: choose another.`);
    for (const o of links.values()) {
      if (o.path === at) throw new Error(`${at}/ is linked already.`);
      if (at.startsWith(`${o.path}/`) || o.path.startsWith(`${at}/`)) throw new Error(`${at}/ would be ${at.startsWith(`${o.path}/`) ? 'inside' : 'around'} ${o.path}/, which is linked already.`);
      if (o.device !== device) continue;
      // The device's folders above each: one linked inside or around the other would bring a document in twice.
      const above = (id: string) => {
        const out = new Set<string>(['']);
        for (let e = byId.get(id), n = 0; e && n < 64; e = byId.get(e.parent), n++) out.add(e.id);
        return out;
      };
      if (above(folder).has(o.folder) || above(o.folder).has(folder)) throw new Error(`${o.name || `All of your ${label}`} is linked already, at ${o.path}/: ${folder ? 'this folder is in it, or it in this one' : 'it is part of it'}.`);
    }
    const file = `${at}/${LINK_FILE}`;
    const name = target?.name ?? '';
    await ctx.create([{ path: file, text: declared({ device, folder, name, left: [] }, linkerFields(ctx.me(), by)) }], { message: `Link ${what({ folder, name }, label)} on ${label} to ${at}/`, by });
    await read();
    said(at, { state: 'waiting', documents: 0 });
    return { path: at };
  });

  /**
   * A folder link undone (0465): each of its documents a copy from now (its link fields taken out, one commit), the
   * declaration taken away; nothing else removed.
   */
  const unlink = (path: string, by: Person | null) => queue(async () => {
    const links = await read();
    const l = links.get(path.replace(/^\/+|\/+$/g, ''));
    if (!l) throw new Error(`${path} is not linked.`);
    const docs = (await linkedDocs(l.device)).filter((d) => d.folder === l.folder);
    const strip = writingFields({ [notebookField(l.device)]: null, [documentField(l.device)]: null, [folderField(l.device)]: null });
    if (docs.length) await ctx.setHeaders(docs.map((d) => ({ path: d.path, fields: { ...strip, ...UNLINKED } as { [field: string]: Json } })), { message: `Unlink ${l.path}/ from ${what(l, labelOf(l.device))}: its documents copies now`, by });
    await ctx.remove(`${l.path}/${LINK_FILE}`, { message: `Unlink ${l.path}/ from ${labelOf(l.device)}`, by });
    await notebooks.forget(docs.filter((d) => d.kind === 'notebook').map((d) => ({ device: l.device, id: d.id })));
    statuses.delete(l.path);
    await read();
  });

  /** A document of a folder link unlinked here: its notebook (or PDF, EPUB) left out of the folder from now. */
  const leave = (device: string, folder: string, id: string) => queue(async () => {
    const l = [...(await read()).values()].find((x) => x.device === device && x.folder === folder);
    if (!l || l.left.includes(id)) return;
    await ctx.edit(`${l.path}/${LINK_FILE}`, (t) => {
      const now = readDeclared(`${l.path}/${LINK_FILE}`, t);
      if (!now || now.left.includes(id)) return t;
      const d = JSON.parse(t!) as Record<string, unknown>;
      return `${JSON.stringify({ ...d, left: [...now.left, id] }, null, 2)}\n`;
    }, { message: `Leave ${id} out of ${l.path}/` });
    await read();
  });

  /** The folder links, as the Devices view shows them. */
  const views = async (): Promise<FolderLinkView[]> => {
    const me = ctx.me();
    return [...(await read()).values()].map((l) => {
      const s = statuses.get(l.path);
      const other = l.by && whose(me, l.by) === 'other';
      return {
        path: l.path, device: { id: l.device, label: labelOf(l.device) }, folder: l.folder, name: l.name,
        by: byView(me, l.by, !other), state: other ? 'elsewhere' : s?.state ?? 'waiting', why: s?.why ?? [], at: s?.at ?? null,
        documents: s?.documents ?? 0, waiting: s?.waiting ?? 0,
      };
    });
  };

  /** A folder link's name, as a banner says it: the folder's, or the whole library's; null where none is known here. */
  const nameOf = (device: string, folder: string) => {
    const l = [...known.values()].find((x) => x.device === device && x.folder === folder);
    if (!l) return null;
    return l.folder ? `the folder ${l.name} (${l.path}/)` : `all of it (${l.path}/)`;
  };

  // The PDFs and EPUBs of folder links (0465), each a small document: the banner above each, and its unlinking.
  const stubs = async () => {
    const out: (LinkedDoc & { device: string })[] = [];
    for (const d of devices()?.devices() ?? []) for (const x of await linkedDocs(d.id)) if (x.kind === 'document') out.push({ ...x, device: d.id });
    return out;
  };
  const outside: OutsideLinks = {
    statuses: async () => {
      const me = ctx.me();
      const out: OutsideLinkView[] = [];
      const all = await stubs();
      // Before the first round has read the links (the page asks soon after the host starts).
      if (all.length && !known.size) await read();
      for (const d of all) {
        const l = [...known.values()].find((x) => x.device === d.device && x.folder === d.folder);
        const label = labelOf(d.device);
        const other = !!(l?.by && whose(me, l.by) === 'other');
        const s = l ? statuses.get(l.path) : undefined;
        out.push({
          path: d.path, field: documentField(d.device), source: label, label: `Linked to your ${label}`,
          about: `A document on your ${label}${l ? `, linked with ${nameOf(d.device, d.folder ?? '')}` : ''}: open it from Devices`, name: null,
          both: false, by: byView(me, l?.by ?? null, !other), keptHere: !other && !!l,
          state: !l ? 'gone' : other ? 'elsewhere' : s?.state === 'in-step' || s?.state === 'filling' ? 'in-step' : s?.state === 'gone' ? 'gone' : s?.state === 'problem' ? 'problem' : 'waiting',
          ...(!l ? { why: ['Its folder is no longer linked.'] } : s?.why.length ? { why: s.why } : {}), ...(s?.at ? { at: s.at } : {}),
        });
      }
      return out;
    },
    sync: async () => {
      await round();
    },
    unlink: async (path, by) => {
      const d = (await stubs()).find((x) => x.path === path);
      if (!d) return false;
      await ctx.setHeader(path, { ...writingFields({ [documentField(d.device)]: null, [folderField(d.device)]: null }), ...UNLINKED } as { [field: string]: Json }, { message: `Unlink ${path} from its document`, by });
      if (d.folder !== null) await leave(d.device, d.folder, d.id);
      return true;
    },
  };

  return { round, link, unlink, leave, views, nameOf, outside };
}
