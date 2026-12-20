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
//
// Kept in step only by the computer it was linked on, or taken over on (0967): which links those are is kept on this
// computer beside the person's keys (`kept('folder-links', { yours: true })`, `here`: each by its folder here), never
// in the workspace, so that a `.kuraa-link` another member writes, whoever it names, is not kept in step by anyone's Kuraa.
//
// Both ways since step 2, while the person lets Kuraa change the device (the switch of 0252): what was last in step is
// kept on this computer (the same file's `links`: each document's folder and name there and path here, each folder's),
// so that a change made here is told from one made there. Made here, it is sent: a document or folder
// moved or renamed in the link's folder is moved or renamed on the device (its folders made where none is), one taken
// away here two rounds running moved to the device's trash (a folder with it, where all in it went), and a document
// made here after the folder was linked made a notebook there, its typed text sent as any linked notebook's is.
// Changed on both sides: the device's kept, and said. With the switch off, put back as in step 1. A document moved out
// of the link's folder leaves the folder link (its notebook still linked, alone), whatever the switch says.
import { LINKED_DOCUMENTS_SERVICE, type Json, type OutsideLinks, type OutsideLinkView, type Person, type WorkspaceContext } from '@kuraa-writer/host-kit';
import { byView, fieldIn, folderName, kuraaField, linkerFields, linkerOf, pathForTitle, slugify, UNLINKED, whose, writingFields, type Linker } from '@kuraa-writer/feature-kit/workspace';
import type { DeviceConnection, DeviceConnections, FolderLinkView, LibraryEntry } from './contract.js';
import { baseOf, folderField, nameable, notebookField, type NotebookKept } from './notebooks.js';
import { readBody } from './notebookText.js';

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
interface LinkedDoc { path: string; id: string; folder: string | null; kind: 'notebook' | 'document'; title: string | null }

/**
 * What a folder link last had in step (0465, step 2), its paths from the link's folder (so that the folder renamed
 * here changes nothing of it): a change made here is told from one made on the device by it.
 */
interface Seen {
  /** Each document: its folder and name on the device, its version there where known, its path here. */
  docs: Record<string, { parent: string; name: string; version?: string; path: string }>;
  /** Each of the device's folders in it: its folder and name there, its folder here (with its slash). */
  folders: Record<string, { parent: string; name: string; dir: string }>;
  /** The workspace's documents in the folder linked to nothing: one not among them is made here, and made on the device. */
  others: string[];
}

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
  return (
    stem === base ||
    new RegExp(`^${base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-\\d+$`).test(stem) ||
    // TRANSITION(0946, until 0.38): named for its title before 0946, which pathForTitle given its path knows.
    pathForTitle(title, '.md', folderOfPath(p), [], p) === p
  );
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

/**
 * The small document a PDF or an EPUB of a folder link is (0465): its header, and words saying where it is and how it
 * is opened (0668: by the link in the banner above it).
 */
const stubBody = (format: 'pdf' | 'epub', label: string) =>
  `*${format === 'pdf' ? 'A PDF' : 'An EPUB'} on your ${label}, not copied here. ${format === 'pdf' ? 'Open the PDF' : 'Open the EPUB'}, above, shows it.*\n`;

/** The folder links of one workspace: kept in step in the notebooks' rounds (`round`), made and undone from the Devices view. */
export function folderLinks(ctx: WorkspaceContext, devices: () => DeviceConnections | null, notebooks: FolderNotebooks) {
  const linked = () => ctx.service(LINKED_DOCUMENTS_SERVICE);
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
  /** The documents of each link taken away here at the last round (step 2), by `<device>:<folder>`: moved to the device's trash at the second. */
  const goneHere = new Map<string, Set<string>>();
  /** Files and folders renamed here since the last round: the documents linked to nothing followed through them. */
  const renamed: { from: string; to: string }[] = [];
  const offRename = ctx.on('rename', ({ from, to }) => void renamed.push({ from, to }));
  /** A path as it is after the renames given. */
  const through = (p: string, moves: { from: string; to: string }[]) => {
    for (const m of moves) if (p === m.from || p.startsWith(`${m.from}/`)) p = `${m.to}${p.slice(m.from.length)}`;
    return p;
  };
  const keyOf = (l: { device: string; folder: string }) => `${l.device}:${l.folder}`;
  const seenStore = () => ctx.kept('folder-links', { yours: true });
  /**
   * What this computer keeps of its folder links: what each last had in step (`links`), the links made or taken over
   * here (`here`: each one's folder in the workspace, by `<device>:<folder>`; null where kept before 0967 said them),
   * and the other declarations of each seen beside it (`others`: never its own, so never followed to).
   */
  interface KeptLinks { seen: Record<string, Seen>; here: Record<string, string> | null; others: Record<string, string[]> }
  const readKept = async (): Promise<KeptLinks> => {
    try {
      const text = await seenStore()?.read();
      const d = text ? (JSON.parse(text) as { links?: Record<string, Seen>; here?: Record<string, string>; others?: Record<string, string[]> }) : {};
      return { seen: d.links ?? {}, here: d.here && typeof d.here === 'object' ? d.here : text ? null : {}, others: d.others && typeof d.others === 'object' ? d.others : {} };
    } catch {
      return { seen: {}, here: null, others: {} };
    }
  };
  const writeKept = async (k: KeptLinks) => {
    await seenStore()?.write(JSON.stringify({ links: k.seen, ...(k.here ? { here: k.here } : {}), ...(Object.keys(k.others).length ? { others: k.others } : {}) }));
  };
  /**
   * The links made here, as kept; else, kept before 0967, those this computer kept in step then.
   * TRANSITION(0967, until 0.37): before 0967 nothing said which links a computer made. One this computer already keeps
   * something of (`seen`), that names this person or no one and is the only declaration of its device's folder, is taken
   * as made here; any other is kept in step from now only once linked here again.
   */
  const hereOf = (kept: KeptLinks, links: Map<string, FolderLink>): Record<string, string> => {
    if (kept.here) return kept.here;
    const me = ctx.me();
    const out: Record<string, string> = {};
    for (const l of links.values()) {
      const k = keyOf(l);
      if (kept.seen[k] && whose(me, l.by) !== 'other' && [...links.values()].filter((x) => keyOf(x) === k).length === 1) out[k] = l.path;
    }
    return out;
  };
  /**
   * Which declaration of each link made here is its own now (0967), as a round finds them: the one at its folder, its
   * others remembered (`others`, those of them still there). Its own gone: followed to where its folder was moved (here,
   * on another computer, by someone else) where that is the only declaration of its device's folder, none other was
   * seen beside it, and its documents went with it; else forgotten here, never picked up later by another declaration.
   */
  const settle = (links: Map<string, FolderLink>, here: Record<string, string>, kept: KeptLinks, files: Set<string>) => {
    const { seen, others } = kept;
    for (const k of Object.keys(here)) {
      const at = here[k]!;
      const same = [...links.values()].filter((x) => keyOf(x) === k);
      if (same.some((x) => x.path === at)) {
        const rest = same.filter((x) => x.path !== at).map((x) => x.path);
        if (rest.length) others[k] = rest;
        else delete others[k];
        continue;
      }
      const to = same.length === 1 && !others[k]?.length ? same[0]!.path : null;
      const docs = Object.values(seen[k]?.docs ?? {}).map((d) => d.path);
      if (to !== null && docs.some((p) => files.has(`${to}/${p}`)) && !docs.some((p) => files.has(`${at}/${p}`))) {
        here[k] = to;
        continue;
      }
      delete here[k];
      delete seen[k];
      goneHere.delete(k);
    }
    for (const k of Object.keys(others)) if (!(k in here)) delete others[k];
  };
  /** Why a link this person may keep is not kept in step here: it was made on another computer (Library's words, 0191). */
  const elsewhereWhy = (by: Linker | null) =>
    [whose(ctx.me(), by) === 'you' ? 'Synced from your other computer.' : 'Synced from the computer it was linked on.'];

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
      const title = d.fields.title;
      return { path: d.path, id: d.value, folder: typeof folder === 'string' ? folder : null, kind: notebook.has(d.field) ? 'notebook' : 'document', title: typeof title === 'string' && title.trim() ? title : null };
    });
  };

  /** What each document named is: those read at their version already from what is kept, the rest asked for together. */
  const formatsOf = async (c: DeviceConnection, entries: LibraryEntry[]) => {
    const ask = entries.filter((e) => formats.get(e.id)?.version !== e.version || e.version === undefined);
    if (ask.length) {
      if (!c.library?.formats) throw new Error('This device’s folders can’t be linked.');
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
   * workspace's folder; then, since step 2, what was changed here since the last round sent to the device where the
   * person lets Kuraa change it (`seen`: what was in step then; `moves`, renames made here since); then the workspace's
   * made as the device has it: folders renamed, documents moved and renamed, those gone taken away, those new brought
   * in, ten a commit until `deadline`. What is in step now, for the next round; null where nothing was looked at.
   */
  const keep = async (l: FolderLink, c: DeviceConnection, entries: LibraryEntry[], docs: LinkedDoc[], files: string[], deadline: number, seen: Seen | undefined, moves: { from: string; to: string }[]): Promise<Seen | null> => {
    const label = labelOf(l.device);
    const lib = c.library!;
    const byId = new Map(entries.map((e) => [e.id, e]));
    if (l.folder && !byId.get(l.folder)?.folder) {
      said(l.path, { state: 'gone', why: [`${l.name || 'Its folder'} is no longer on your ${label} (or is in its trash): nothing is changed here until it is back.`] });
      return null;
    }
    const root = `${l.path}/`;
    /** A path from the link's folder; null where it is not in it. */
    const rel = (p: string) => (p.startsWith(root) ? p.slice(root.length) : null);
    // Where each of the device's folders goes, and each document in them: a folder by its name (a number added where
    // two in one folder have one), a document by its title. Laid out again as the device is changed from here.
    let dirOf = new Map<string, string>();
    let inside: { e: LibraryEntry; dir: string }[] = [];
    const lay = () => {
      const children = new Map<string, LibraryEntry[]>();
      for (const e of byId.values()) children.set(e.parent, [...(children.get(e.parent) ?? []), e]);
      dirOf = new Map<string, string>([[l.folder, root]]);
      inside = [];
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
    };
    lay();
    await formatsOf(c, inside.map((x) => x.e));
    const left = new Set(l.left);
    const wanted = () => new Map(inside.flatMap((x) => {
      const f = formats.get(x.e.id)?.format;
      return f && !left.has(x.e.id) ? [[x.e.id, { ...x, format: f }] as const] : [];
    }));
    let want = wanted();

    // Its documents here, each once (by the first found), and every one of the device's linked anywhere here.
    const mine = new Map<string, string>();
    for (const d of docs) if (d.folder === l.folder && !mine.has(d.id)) mine.set(d.id, d.path);
    const anywhere = new Set(docs.map((d) => d.id));
    const titles = new Map(docs.map((d) => [d.path, d.title]));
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

    // Step 2: what was changed here sent to the device, where the person lets Kuraa change it.
    const writes = !!(lib.move && lib.rename && lib.makeFolder && lib.trash);
    const notSent = `turn on Change it from Kuraa for your ${label} to change it there too`;
    /** The device's folder for a folder here in the link (with its slash): made, with those above it, where none is. */
    const folderFor = async (dir: string): Promise<string> => {
      for (const [id, d] of dirOf) if (d === dir) return id;
      const up = dir.slice(0, dir.slice(0, -1).lastIndexOf('/') + 1);
      const parent = await folderFor(up);
      const made = await lib.makeFolder!(dir.slice(up.length, -1), parent);
      byId.set(made.id, made);
      entries.push(made);
      lay();
      return made.id;
    };
    /** An item changed on the device from here: its version there is another, read at the next round. */
    const changed = (e: LibraryEntry, to: Partial<LibraryEntry>) => {
      Object.assign(e, to);
      delete e.version;
    };

    if (seen) {
      // A folder of the device's moved or renamed here: its documents, each where it was in it, together in another.
      for (const [id, s] of Object.entries(seen.folders)) {
        const e = byId.get(id);
        if (!e?.folder || !dirOf.has(id) || exists(`${root}${s.dir}`.slice(0, -1))) continue;
        let to: string | null = null;
        let together = true;
        for (const [doc, sd] of Object.entries(seen.docs)) {
          const at = mine.get(doc);
          if (!at || !sd.path.startsWith(s.dir)) continue;
          const tail = sd.path.slice(s.dir.length);
          const there = at.endsWith(`/${tail}`) ? at.slice(0, at.length - tail.length) : null;
          if (there === null || (to !== null && to !== there)) {
            together = false;
            break;
          }
          to = there;
        }
        if (!together || to === null || to === `${root}${s.dir}` || rel(to) === null || rel(to) === '') continue;
        if (e.parent !== s.parent || e.name !== s.name) {
          why.push(`The folder ${s.dir.slice(0, -1)} changed here and on your ${label}. Your ${label}’s was kept.`);
          continue;
        }
        if (!writes) {
          why.push(`The folder ${to.slice(root.length, -1)} was put back as on your ${label}: ${notSent}.`);
          continue;
        }
        const up = to.slice(0, to.slice(0, -1).lastIndexOf('/') + 1);
        const name = to.slice(up.length, -1);
        const parent = await folderFor(up);
        if (name !== folderName(e.name)) {
          await lib.rename!(id, name);
          changed(e, { name });
        }
        if (parent !== e.parent) {
          await lib.move!([id], parent);
          changed(e, { parent });
        }
        lay();
      }
      want = wanted();

      // A document moved or renamed here: so on the device; moved out of the link's folder, it leaves the folder link.
      const leaving: { id: string; path: string }[] = [];
      for (const [id, w] of want) {
        const at = mine.get(id);
        const s = seen.docs[id];
        if (!at || !s) continue;
        const now = rel(at);
        if (now === s.path) continue;
        if (now === null) {
          leaving.push({ id, path: at });
          continue;
        }
        if (w.e.parent !== s.parent || w.e.name !== s.name) {
          why.push(`${stemOfPath(at)} was moved here and on your ${label}. Your ${label}’s was kept.`);
          continue;
        }
        if (!writes) {
          why.push(`${stemOfPath(at)} is put back where it is on your ${label}: ${notSent}.`);
          continue;
        }
        const parent = await folderFor(folderOfPath(at));
        // Its name there: its title here, where that changed; else its file's name, where that is not the title's.
        const title = titles.get(at);
        const name = title && title !== nameable(w.e.name) ? title
          : stemOfPath(at) !== stemOfPath(s.path) && !namedFor(at, nameable(w.e.name)) ? stemOfPath(at) : null;
        if (name) {
          await lib.rename!(id, nameable(name));
          changed(w.e, { name: nameable(name) });
        }
        if (parent !== w.e.parent) {
          await lib.move!([id], parent);
          changed(w.e, { parent });
        }
      }
      lay();
      if (leaving.length) {
        await ctx.setHeaders(leaving.map((x) => ({ path: x.path, fields: writingFields({ [folderField(l.device)]: null }) as { [field: string]: Json } })), {
          message: `${leaving.length === 1 ? stemOfPath(leaving[0]!.path) : `${leaving.length} documents`} moved out of ${l.path}/: no longer linked with ${what(l, label)}`,
        });
        await addLeft(l, leaving.map((x) => x.id));
        for (const x of leaving) {
          left.add(x.id);
          mine.delete(x.id);
        }
      }
      want = wanted();
    }

    // Taken away here (step 2), two rounds running and not on disk: moved to the device's trash, a folder with it where
    // everything in it went; changed there meanwhile, or with the switch off, brought back.
    const before = goneHere.get(keyOf(l)) ?? new Set<string>();
    const goneNow = new Set<string>();
    const trashing = new Set<string>();
    if (seen) {
      for (const [id, w] of want) {
        const s = seen.docs[id];
        if (!s || anywhere.has(id) || exists(`${root}${s.path}`)) continue;
        if (w.e.parent !== s.parent || w.e.name !== s.name || (s.version !== undefined && w.e.version !== undefined && w.e.version !== s.version)) {
          why.push(`${nameable(w.e.name)} was removed here but changed on your ${label}, so it is back.`);
          continue;
        }
        if (!writes) {
          why.push(`${nameable(w.e.name)} is brought back from your ${label}: ${notSent}.`);
          continue;
        }
        goneNow.add(id);
        if (before.has(id)) trashing.add(id);
      }
    }
    if (trashing.size) {
      const ids = [...trashing];
      for (const [id, s] of Object.entries(seen!.folders)) {
        const dir = dirOf.get(id);
        if (!dir || id === l.folder || exists(dir.slice(0, -1)) || exists(`${root}${s.dir}`.slice(0, -1))) continue;
        const under = inside.filter((x) => x.dir.startsWith(dir));
        if (under.length && under.every((x) => trashing.has(x.e.id))) ids.push(id);
      }
      await lib.trash!(ids);
      for (const id of trashing) {
        want.delete(id);
        goneNow.delete(id);
      }
      await notebooks.forget([...trashing].map((id) => ({ device: l.device, id })));
    }
    goneHere.set(keyOf(l), goneNow);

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
    const missed = missing.get(l.path) ?? new Set<string>();
    const now = new Set<string>();
    const forgotten: { device: string; id: string }[] = [];
    for (const [id, at] of [...mine]) {
      if (there.has(id) || left.has(id)) continue;
      now.add(id);
      if (!missed.has(id)) continue;
      await ctx.remove(at, { message: `From ${label}: ${stemOfPath(at)} is no longer in ${what(l, label)}` });
      now.delete(id);
      mine.delete(id);
      forgotten.push({ device: l.device, id });
      for (let i = taken.length - 1; i >= 0; i--) if (taken[i] === at || taken[i]!.startsWith(`${at}.files/`)) taken.splice(i, 1);
    }
    missing.set(l.path, now);
    await notebooks.forget(forgotten);

    // New: brought in, ten a commit, while there is time. One linked anywhere here already is left where it is; one
    // taken away here at this round, not brought back until the next says whether it goes to the trash.
    const linker = l.by ? linkerFields(l.by.id, { name: l.by.name }) : {};
    const toMake = [...want].filter(([id]) => !anywhere.has(id) && !goneNow.has(id));
    let made = 0;
    while (made < toMake.length && Date.now() < deadline) {
      const batch = toMake.slice(made, made + FOLDER_BATCH);
      const files: { path: string; text?: string; bytes?: Uint8Array }[] = [];
      const kept: NotebookKept[] = [];
      for (const [id, w] of batch) {
        const title = nameable(w.e.name);
        const path = placeOf(w, null);
        taken.push(path);
        mine.set(id, path);
        const fields = { [w.format === 'notebook' ? notebookField(l.device) : documentField(l.device)]: id, [folderField(l.device)]: l.folder, ...linker };
        const header = `---\ntitle: ${JSON.stringify(title)}\n${Object.entries(fields).map(([k, v]) => `${k}: ${JSON.stringify(v)}\n`).join('')}---\n\n`;
        if (w.format === 'notebook') {
          if (!c.captures) throw new Error(`Nothing can be brought in from a ${label}.`);
          const content = await c.captures.take({ id, version: w.e.version ?? '', name: w.e.name, folder: [] }, `${path.slice(path.lastIndexOf('/') + 1)}.files`);
          files.push({ path, text: header + content.markdown }, ...content.files.map((f) => ({ path: `${path}.files/${f.name}`, bytes: f.bytes })));
          kept.push({ device: l.device, id, version: w.e.version ?? '', body: content.markdown, path });
        } else files.push({ path, text: header + stubBody(w.format, label) });
      }
      await ctx.create(files, { message: batch.length === 1 ? `From ${label}: ${nameable(batch[0]![1].e.name)}` : `From ${label}: ${batch.length} documents of ${what(l, label)}` });
      await notebooks.remember(kept, null);
      made += batch.length;
    }
    for (const [id] of toMake.slice(made)) mine.delete(id);

    // Made here since the folder was linked (step 2), linked to nothing: made a notebook on the device, in its folder
    // there, its text sent at the notebooks' round. Those here when it was linked, or unlinked here since, are left alone.
    const linkedHere = new Set([...docs.map((d) => d.path), ...mine.values()]);
    const wasLinked = new Set(Object.values(seen?.docs ?? {}).map((x) => `${root}${x.path}`));
    const known = seen ? new Set(seen.others.map((p) => through(`${root}${p}`, moves))) : null;
    const others: string[] = [];
    const fresh: string[] = [];
    for (const p of taken) {
      const r = rel(p);
      if (r === null || !/\.md$/i.test(p) || r.split('/').some((x) => x.startsWith('.') || x.endsWith('.files')) || linkedHere.has(p)) continue;
      (known === null || known.has(p) || wasLinked.has(p) ? others : fresh).push(p);
    }
    const makes = writes && !!lib.makeNotebook && !!c.pages?.edit;
    if (fresh.length && !makes) why.push(`${fresh.length === 1 ? `${stemOfPath(fresh[0]!)} is` : `${fresh.length} documents made here are`} not on your ${label}: ${notSent}.`);
    const madeHere: { id: string; path: string; e: LibraryEntry }[] = [];
    for (const p of makes ? fresh : []) {
      if (madeHere.length >= FOLDER_BATCH || Date.now() >= deadline) break;
      const header = ctx.typeOf(p)?.header;
      const text = await ctx.read(p);
      if (!header?.body || text === null) {
        others.push(p);
        continue;
      }
      const fields = header.read(text) ?? {};
      // Linked to something else (another device's): left alone.
      if (Object.keys(fields).some((k) => /^(kuraa-)?[\w-]+-(notebook|document|folder)$/.test(k))) {
        others.push(p);
        continue;
      }
      const read = readBody(header.body(text), `${p.slice(p.lastIndexOf('/') + 1)}.files`);
      if ('cannot' in read) {
        why.push(`${stemOfPath(p)} is not made a notebook on your ${label}: it holds ${read.cannot.join(', ')}, which a notebook cannot.`);
        continue;
      }
      const title = typeof fields.title === 'string' && fields.title.trim() ? fields.title : stemOfPath(p);
      const parent = await folderFor(folderOfPath(p));
      const nb = await lib.makeNotebook!(nameable(title), parent, Math.max(1, read.pages.length));
      // Linked at once, so that a round failing after never makes it again.
      await ctx.setHeader(p, { [notebookField(l.device)]: nb.id, [folderField(l.device)]: l.folder, ...linker }, { message: `To ${label}: ${nameable(title)}, a notebook there now` });
      const base = await c.pages!.read(nb.id).then(baseOf, () => undefined);
      await notebooks.remember([{ device: l.device, id: nb.id, version: nb.version ?? '', body: '', path: p, ...(base ? { base } : {}) }], null);
      byId.set(nb.id, nb);
      entries.push(nb);
      madeHere.push({ id: nb.id, path: p, e: nb });
    }

    const documents = [...want.keys()].filter((id) => mine.has(id)).length + madeHere.length;
    const waiting = toMake.length - made;
    said(l.path, { state: waiting ? 'filling' : 'in-step', why, documents, waiting });

    // What is in step now, for the next round: a document taken away here at this one kept, to be moved to the trash.
    const next: Seen = { docs: {}, folders: {}, others: others.map((p) => p.slice(root.length)) };
    for (const [id, w] of want) {
      const at = mine.get(id);
      const r = at ? rel(at) : null;
      if (r !== null) next.docs[id] = { parent: w.e.parent, name: w.e.name, ...(w.e.version ? { version: w.e.version } : {}), path: r };
      else if (goneNow.has(id) && seen?.docs[id]) next.docs[id] = seen.docs[id]!;
    }
    for (const m of madeHere) next.docs[m.id] = { parent: m.e.parent, name: m.e.name, path: m.path.slice(root.length) };
    for (const [id, dir] of dirOf) {
      const e = byId.get(id);
      if (id !== l.folder && e) next.folders[id] = { parent: e.parent, name: e.name, dir: dir.slice(root.length) };
    }
    return next;
  };

  /** Every folder link this person keeps, kept as the tablet has it now (one round; another waits for it). */
  const round = () => queue(async () => {
    const svc = devices();
    if (!svc) return;
    const files = await ctx.list();
    const links = await read(files);
    const moves = renamed.splice(0);
    if (!links.size) return;
    const me = ctx.me();
    const kept = await readKept();
    const seen = kept.seen;
    const here = hereOf(kept, links);
    // Renamed here since the last round: what was made here followed, and what was seen beside it.
    for (const k of Object.keys(here)) here[k] = through(here[k]!, moves);
    for (const k of Object.keys(kept.others)) kept.others[k] = kept.others[k]!.map((p) => through(p, moves));
    settle(links, here, kept, new Set(files));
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
      // Not made here (0967): left to the computer it was made on, whoever the declaration names. Nothing asked of the device.
      if (here[keyOf(l)] !== l.path) {
        said(l.path, { state: 'elsewhere', why: elsewhereWhy(l.by) });
        continue;
      }
      try {
        const there = await listing(l.device);
        if (!there) {
          said(l.path, { state: 'problem', why: [`Pair your ${labelOf(l.device)} on this computer to sync it here.`] });
          continue;
        }
        const next = await keep(l, there.c, there.entries, there.docs, files, deadline, seen[keyOf(l)], moves);
        if (next) seen[keyOf(l)] = next;
      } catch (e) {
        failed = e as Error;
        const was = statuses.get(l.path);
        if (!(was?.state === 'problem' && was.why[0] === failed.message)) ctx.log(`could not keep ${l.path}/ in step with ${labelOf(l.device)}: ${failed.message}`);
        said(l.path, { state: 'problem', why: [failed.message] });
      }
    }
    // Those no longer linked forgotten.
    const linkedNow = new Set([...links.values()].map(keyOf));
    for (const k of Object.keys(seen)) if (!linkedNow.has(k)) delete seen[k];
    for (const k of Object.keys(here)) if (!linkedNow.has(k)) delete here[k];
    for (const k of Object.keys(kept.others)) if (!(k in here)) delete kept.others[k];
    await writeKept({ ...kept, here });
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
    if (!c?.library) throw new Error(`Pair your ${label} first.`);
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
    const kept = await readKept();
    const here = hereOf(kept, links);
    await ctx.create([{ path: file, text: declared({ device, folder, name, left: [] }, linkerFields(ctx.me(), by)) }], { message: `Link ${what({ folder, name }, label)} on ${label} to ${at}/`, by });
    // Made here: kept in step here from the next round (0967).
    here[keyOf({ device, folder })] = at;
    await writeKept({ ...kept, here });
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
    const kept = await readKept();
    const here = hereOf(kept, links);
    // A second declaration of a folder linked here (0967) taken away alone: the documents are that link's.
    const second = here[keyOf(l)] !== undefined && here[keyOf(l)] !== l.path && [...links.values()].some((x) => keyOf(x) === keyOf(l) && here[keyOf(x)] === x.path);
    const docs = second ? [] : (await linkedDocs(l.device)).filter((d) => d.folder === l.folder);
    const strip = writingFields({ [notebookField(l.device)]: null, [documentField(l.device)]: null, [folderField(l.device)]: null });
    if (docs.length) await ctx.setHeaders(docs.map((d) => ({ path: d.path, fields: { ...strip, ...UNLINKED } as { [field: string]: Json } })), { message: `Unlink ${l.path}/ from ${what(l, labelOf(l.device))}: its documents copies now`, by });
    await ctx.remove(`${l.path}/${LINK_FILE}`, { message: `Unlink ${l.path}/ from ${labelOf(l.device)}`, by });
    await notebooks.forget(docs.filter((d) => d.kind === 'notebook').map((d) => ({ device: l.device, id: d.id })));
    if (!second) {
      delete kept.seen[keyOf(l)];
      delete here[keyOf(l)];
      delete kept.others[keyOf(l)];
    } else if (kept.others[keyOf(l)]) {
      // A second declaration taken away by the person: no longer one beside it.
      kept.others[keyOf(l)] = kept.others[keyOf(l)]!.filter((p) => p !== l.path);
    }
    await writeKept({ ...kept, here });
    if (!second) goneHere.delete(keyOf(l));
    statuses.delete(l.path);
    await read();
  });

  /** A document of a folder link unlinked here: its notebook (or PDF, EPUB) left out of the folder from now. */
  const leave = (device: string, folder: string, id: string) => queue(async () => {
    const links = await read();
    const here = hereOf(await readKept(), links);
    // The declaration made here, where another declares the same folder too (0967).
    const of = [...links.values()].filter((x) => x.device === device && x.folder === folder);
    const l = of.find((x) => here[keyOf(x)] === x.path) ?? of[0];
    if (l) await addLeft(l, [id]);
  });

  /** Notebooks (and PDFs, EPUBs) left out of a folder link from now: declared in its file, one commit. */
  async function addLeft(l: FolderLink, ids: string[]) {
    if (ids.every((id) => l.left.includes(id))) return;
    await ctx.edit(`${l.path}/${LINK_FILE}`, (t) => {
      const now = readDeclared(`${l.path}/${LINK_FILE}`, t);
      const add = ids.filter((id) => !now?.left.includes(id));
      if (!now || !add.length) return t;
      const d = JSON.parse(t!) as Record<string, unknown>;
      return `${JSON.stringify({ ...d, left: [...now.left, ...add] }, null, 2)}\n`;
    }, { message: `Leave ${ids.length === 1 ? ids[0] : `${ids.length} documents`} out of ${l.path}/` });
    await read();
  }

  /** The folder links, as the Devices view shows them. */
  const views = async (): Promise<FolderLinkView[]> => {
    const me = ctx.me();
    const links = await read();
    const here = hereOf(await readKept(), links);
    return [...links.values()].map((l) => {
      const s = statuses.get(l.path);
      const other = !!(l.by && whose(me, l.by) === 'other');
      // Kept here (0967): made or taken over here, as this computer keeps it.
      const mine = !other && here[keyOf(l)] === l.path;
      return {
        path: l.path, device: { id: l.device, label: labelOf(l.device) }, folder: l.folder, name: l.name,
        by: byView(me, l.by, mine), state: mine ? s?.state ?? 'waiting' : 'elsewhere', why: !mine && !other && s?.state !== 'elsewhere' ? elsewhereWhy(l.by) : s?.why ?? [], at: s?.at ?? null,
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
      const here = all.length ? hereOf(await readKept(), known) : {};
      for (const d of all) {
        // The declaration made here, where there are two (0967), else the one there is.
        const l = [...known.values()].find((x) => x.device === d.device && x.folder === d.folder && here[keyOf(x)] === x.path)
          ?? [...known.values()].find((x) => x.device === d.device && x.folder === d.folder);
        const label = labelOf(d.device);
        const s = l ? statuses.get(l.path) : undefined;
        // Another's, or not made here (0967): kept in step elsewhere.
        const other = !!(l?.by && whose(me, l.by) === 'other') || (!!l && here[keyOf(l)] !== l.path);
        // The banner's link to it (0668): the document's page, shown from the device as Devices shows it, in this pane.
        const format = formats.get(d.id)?.format;
        const open = format === 'pdf' ? 'Open the PDF' : format === 'epub' ? 'Open the EPUB' : 'Open it';
        out.push({
          path: d.path, field: documentField(d.device), source: label, label: `Linked to your ${label}`,
          about: `A document on your ${label}${l ? `, linked with ${nameOf(d.device, d.folder ?? '')}` : ''}, shown from there`, name: null,
          shownAt: { page: 'document', arg: { device: d.device, label, id: d.id, name: d.title ?? stemOfPath(d.path) }, label: open },
          both: false, by: byView(me, l?.by ?? null, !other), keptHere: !other && !!l,
          state: !l ? (d.folder === null ? 'in-step' : 'gone') : other ? 'elsewhere' : s?.state === 'in-step' || s?.state === 'filling' ? 'in-step' : s?.state === 'gone' ? 'gone' : s?.state === 'problem' ? 'problem' : 'waiting',
          ...(!l ? (d.folder === null ? {} : { why: ['Its folder is no longer linked.'] }) : s?.why.length ? { why: s.why } : {}), ...(s?.at ? { at: s.at } : {}),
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

  return { round, link, unlink, leave, views, nameOf, outside, stop: offRename };
}
