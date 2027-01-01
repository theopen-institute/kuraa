// Devices (docs/decisions/0181-devices.md, the Devices view): your paired devices (a reMarkable) in the sidebar's strip:
// what was sent there from the workspace and the marks made on it, notebooks to bring in, and the device's whole
// library to browse, a document of it opened in a tab of its own.
//
// What is done with the devices is this feature's (0196, step 10; the core's before): sending a document, the marks
// made on what was sent placed in its document, the overview and the device's library, notebooks brought in and
// linked. Since 0427 §4 it is the broker of devices: its person part (person-part.ts, broker.ts) reads the kinds of
// device its providers contribute (`devices.kinds`: a reMarkable, device-remarkable's, with that provider's own pairing)
// and offers them as its service (`devices.connections`), which this workspace part asks for (only on a host that is the
// person's own, or their server device: 0385). The PDF a document is sent as, and where it came from, are the core's
// (`kuraa.rendered`), as rendering is.
//
// Its routes, defined once in ./routes.ts (0417 §8) and asked by its page from the same definitions:
//
//   POST send      { device, path, comments? }: the document's latest PDF (a folder compiled: its path ending in `/`)
//                   sent to the device, with the comments given drawn in: where it went
//   GET  marks      ?path=&fresh=: the marks made on what was sent of a document, each placed in its text as it is now
//   GET  captures   what can be brought in (notebooks in the Kuraa folder), by device
//   POST take       { device, id, folder }: one brought in as a new document there: its path
//   POST link       { device, id, folder }: one brought in as a document linked to it (0191), kept in step from the
//                   device, read only here: its path (the one linked already, if any)
//   GET  overview   ?fresh=: each device, whose account it reaches, the documents sent to it from this workspace with
//                   their marks (and how many are not kept), its notebooks to bring in
//   GET  library    ?device=: every folder and document on it, to browse (names alone); whether folders may be made
//                   and things moved to its trash from here (`changes`), and its notebooks linked here (`linked`)
//   POST library/folder { device, parent, name }: a folder made there (0390): it, as listed; refused while the person
//                   has not allowed changing the device from Kuraa
//   POST library/trash  { device, ids }: folders and documents moved to its trash, never deleted for good (0390): how
//                   many; refused as library/folder is
//   POST library/file   ?device=&parent=&name= (&upload=&start=&size=, a part of a large one: 1157), the file's bytes: a PDF or an EPUB of the computer added in a folder
//                   of it (0720), told by its bytes: it, as listed; refused as library/folder is
//   GET  document   ?device=&id=: one document of its library, read now to show, as bytes: a PDF or an EPUB as it is
//                   there, a notebook's pages as JSON (`application/json`)
//   GET  pages      ?device=&id=: one document of its library, its pages as the device draws them (0252, step 2):
//                   each stroke, highlight and line of typed text where it is; null where the device cannot say;
//                   `editable`, whether its pages may be written from here now
//   POST edit       { device, id, edits }: edits made here written to the document's pages (0252, steps 3 and 4): its
//                   new version and the ids of the strokes and highlights added; refused while the person has not
//                   allowed it
//   GET  folder-links  the folders linked whole in this workspace (0465), as they stand
//   POST folder-link   { device, folder, path }: a device's folder ('' its whole library) linked whole to a folder of
//                   the workspace, kept in step from the tablet from the next round: where
//   POST folder-unlink { path }: a folder link undone, its documents copies from now
import { join } from 'node:path';
import { routeError, type RouteAnswer, type RouteDef } from '@kuraa-writer/feature-kit';
import { companionFolder, contribute, defineHost, OUTSIDE_LINKS, RENDERED_SERVICE, type RenderedService, type RouteCall } from '@kuraa-writer/host-kit';
import { DEVICE_CONNECTIONS, type DeviceConnections, type PageEdit } from './contract.js';
import { CAPTURES, DOCUMENT, EDIT, FOLDER_LINK, FOLDER_LINKS, FOLDER_UNLINK, LIBRARY, LIBRARY_FILE, LIBRARY_FOLDER, LIBRARY_MOVE, LIBRARY_RENAME, LIBRARY_RESTORE, LIBRARY_TRASH, LINK, MARKS, OVERVIEW, PAGES, SEND, TAKE } from './routes.js';
import { addedName, fileFormat, FileParts } from './added-file.js';
import { served as servedAs } from './served.js';
import { SentMarks } from './marks.js';
import { devicesPart } from './person-part.js';
import { nameable, notebooks } from './notebooks.js';
import { folderLinks } from './folder-links.js';
import { computerKeepers } from './keepers.js';

/** What is said where nobody's devices can be reached here. */
const NOT_HERE = 'Tablets can’t be paired on a host open to the network.';
/** The folder beside a document where its annotations are (the annotations feature's, 0082). */
const ANNOTATIONS = '.annotations';

/** When something was sent, as its name on the device says it: `30 Nov 14:05`. */
export const sentStamp = (d: Date) =>
  `${d.getDate()} ${d.toLocaleString('en-GB', { month: 'short' })} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** What is said where changing a device from Kuraa is off (0252, 0390). */
const offWords = (label: string) => `Changing your ${label} from Kuraa is off. Turn it on in Settings › Connections.`;

/** A folder a request names ('' the top level), as a prefix of paths in it; null where it is no folder of the workspace. */
function folderOf(given: string): string | null {
  const f = given.trim().replace(/^\/+|\/+$/g, '');
  if (!f) return '';
  return f.split('/').some((p) => p === '..' || p === '.' || p === '') ? null : `${f}/`;
}

export const devicesFeature = defineHost({
  id: 'devices',
  // The person's devices, its providers' (0427 §4: its own service, `devices.connections`), and the documents linked to
  // their notebooks; a linked notebook's document and drawings made again as it changes. Their reference libraries, for
  // their PDFs linked to a library's (0251), in the part that is theirs (0298).
  person: devicesPart,
  workspace(ctx) {
    const devices = () => ctx.service(DEVICE_CONNECTIONS);
    /** The core's renders (`kuraa.rendered`): the PDF a document is sent as, and this workspace as an origin names it. */
    const rendered = (): RenderedService => {
      const r = ctx.service(RENDERED_SERVICE);
      if (!r) throw routeError('not-found', 'This host renders nothing for a workspace.');
      return r;
    };
    const marks = new SentMarks(devices, async () => (await ctx.service(RENDERED_SERVICE)?.workspace()) ?? null, (p) => ctx.typeOf(p), (device) => {
      // Marks that came after their answer (1082): each page asks again, as when a device says it changed, and has them at once.
      ctx.tell({ type: 'changed', device });
    });
    // The folders linked whole (0465), kept in step first in each of the notebooks' rounds; their notebooks then kept as
    // any linked notebook is.
    let folders: ReturnType<typeof folderLinks> | null = null;
    // Which Kuraa on this computer keeps this workspace's linked notebooks and folders in step (0581): one at a time,
    // the workspace known by its first commit, the same in every copy of it; one with none yet, by each.
    const keepers = computerKeepers(join(ctx.cacheDir(), 'keepers'));
    const keeper = {
      mine: async () => {
        const w = await ctx.service(RENDERED_SERVICE)?.workspace().catch(() => null);
        return w ? keepers.mine(`workspace:${w}`) : true;
      },
      release: () => keepers.release(),
    };
    const books = notebooks(ctx, devices, {
      nameOf: (device, folder) => folders?.nameOf(device, folder) ?? null,
      leave: async (device, folder, id) => folders?.leave(device, folder, id),
      round: async () => folders?.round(),
    }, keeper);
    folders = folderLinks(ctx, devices, books);
    const linkedFolders = folders;
    /** A large file being sent to be added (1157). */
    const parts = new FileParts();
    // Each device listened to once it is first seen (the host has its devices only once its components are loaded,
    // after its features open): what it sent let go as it says it changed, its marks read afresh when next asked, and
    // its linked notebooks kept in step a moment after.
    const listening = new Map<string, () => void>();
    const listen = () => {
      const svc = devices();
      for (const d of svc?.devices() ?? []) {
        if (listening.has(d.id)) continue;
        listening.set(d.id, svc!.onChange(d.id, () => {
          marks.changed(d.id);
          books.nudge();
        }));
      }
    };
    books.onRound(listen);

    /** The person's devices, for a route only they may use; a refusal on a host that is not theirs. */
    const personal = (): DeviceConnections => {
      const s = devices();
      if (!s) throw routeError('not-found', NOT_HERE);
      return s;
    };
    /** A route of the person's devices: its devices listened to first, its failure said as a route's (`saidAs`). */
    const served = <D extends RouteDef>(def: D, handle: (call: RouteCall<D>, s: DeviceConnections) => RouteAnswer<D> | Promise<RouteAnswer<D>>) =>
      servedAs(def, (call) => {
        listen();
        return handle(call, personal());
      });
    /** The connection of a device the host has, paired here. */
    const connected = async (s: DeviceConnections, id: string) => {
      const device = s.devices().find((d) => d.id === id);
      if (!device) throw routeError('not-found', 'This host has no such device.');
      const c = await s.connection(id);
      if (!c) throw new Error(`Pair your ${device.label} first.`);
      return { device, c };
    };
    const browsable = async (s: DeviceConnections, id: string) => {
      const { device, c } = await connected(s, id);
      if (!c.library) throw new Error(`A ${device.label}’s library cannot be browsed.`);
      return c.library;
    };

    /** The mark ids the annotation files given name: each file's text read once. */
    const keptIn = async (files: string[], ids: string[]): Promise<Set<string>> => {
      const kept = new Set<string>();
      for (const f of files) {
        const text = await ctx.read(f);
        if (text === null) continue;
        for (const id of ids) if (text.includes(id)) kept.add(id);
      }
      return kept;
    };
    /** The folder of the workspace a request names; a refusal where it is none. */
    const folderIn = (given: string) => {
      const folder = folderOf(given);
      if (folder === null) throw routeError('bad-request', `${given} is not a folder of the workspace`);
      return folder;
    };

    return {
      contributes: [contribute(OUTSIDE_LINKS, books.outside), contribute(OUTSIDE_LINKS, linkedFolders.outside)],
      close: () => {
        parts.letGo();
        books.stop();
        linkedFolders.stop();
        for (const stop of listening.values()) stop();
        listening.clear();
      },
      routes: [
        served(SEND, async ({ body }, s) => {
          const comments = body.comments ?? [];
          const { device, c } = await connected(s, body.device);
          if (!c.send) throw new Error(`Documents cannot be sent to a ${device.label}.`);
          if (!c.send.formats.includes('pdf')) throw new Error(`A ${device.label} does not take PDFs.`);
          // The PDF as rendered; where it came from and its comments written and drawn in by the device (0242).
          const made = await rendered().pdf(body.path);
          const name = `${nameable(made.title)}${comments.length ? ' (with comments)' : ''} · ${sentStamp(new Date())}`;
          const item = await c.send.send(made.pdf, 'pdf', name, [nameable(made.workspace)], { origin: made.origin, ...(comments.length ? { comments } : {}) });
          // What it holds has changed, by this host's own doing: what was kept of it let go, so the document sent is
          // listed when its marks are next asked for, not a minute later (0780).
          marks.changed(device.id);
          return { name: item.name, folder: item.folder, device: device.label, ...(item.inMargin !== undefined ? { inMargin: item.inMargin, atEnd: item.atEnd ?? 0 } : {}) };
        }),

        served(MARKS, async ({ query }) => {
          const path = query.path ?? '';
          const source = path ? await ctx.read(path) : null;
          if (source === null) return { marks: [], problems: [] };
          return marks.marksFor(path, source, { fresh: query.fresh === '1' });
        }),

        served(CAPTURES, async () => ({ captures: await books.captures() })),

        served(TAKE, async ({ body, person }) => {
          const { path, files } = await books.bringIn(body.device, body.id, folderIn(body.folder), person);
          return { path, files };
        }),

        served(LINK, async ({ body, person }) => books.link(body.device, body.id, folderIn(body.folder), person)),

        // Every device the host has, as the Devices view shows it: those not paired here with nothing but their name.
        served(OVERVIEW, async ({ query }, s) => {
          const fresh = query.fresh === '1';
          const workspace = await rendered().workspace();
          const files = await ctx.list();
          const out = [];
          for (const device of s.devices()) {
            const paired = await s.paired(device.id);
            const c = paired ? await s.connection(device.id) : null;
            const view = {
              id: device.id, label: device.label, account: paired?.account ?? null, browse: !!c?.library,
              sent: [] as { id: string; name: string; folder: string[]; path: string; sent: string | null; highlights: number; drawings: number; notKept: number }[],
              notebooks: (c?.captures ? [] : null) as { id: string; name: string; folder: string[]; linked: string | null }[] | null,
              problems: [] as string[],
            };
            out.push(view);
            if (!c) continue;
            if (c.send && c.marks && workspace) {
              try {
                for (const item of await marks.sent(device.id, c, fresh)) {
                  const from = item.origin;
                  if (!from || from.workspace !== workspace) continue;
                  const pages = await marks.marksOf(device.id, c, item, fresh);
                  const all = pages.flatMap((p) => p.marks);
                  const ids = all.map((m) => `urn:kuraa:${device.id}:${item.id}:${m.id}`);
                  // A mark counts as kept where an annotation file of what it was made from names it (the annotations
                  // feature's: a mark kept is an annotation called by its own id): the document's, or every one's in the
                  // folder compiled.
                  const under = from.path === '/' ? '' : from.path;
                  const annotations = from.path.endsWith('/')
                    ? files.filter((f) => f.startsWith(under) && f.slice(0, f.lastIndexOf('/')).endsWith(ANNOTATIONS))
                    : files.filter((f) => f.startsWith(`${companionFolder(from.path, ANNOTATIONS)}/`));
                  const kept = ids.length ? await keptIn(annotations, ids) : new Set<string>();
                  view.sent.push({
                    id: item.id, name: item.name, folder: item.folder, path: from.path, sent: from.sent ?? null,
                    highlights: all.filter((m) => m.kind === 'highlight').length,
                    drawings: all.filter((m) => m.kind === 'ink').length,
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
                const linked = await books.linksByNotebook();
                view.notebooks = (await c.captures.list()).map(({ id, name, folder }) => ({ id, name, folder, linked: linked.get(`${device.id}:${id}`) ?? null }));
              } catch (e) {
                view.problems.push((e as Error).message);
              }
            }
          }
          return { devices: out };
        }),

        served(LIBRARY, async ({ query }, s) => {
          const library = await browsable(s, query.device);
          const listed = await library.list();
          // The notebooks linked to documents of this workspace (0191), so that moving one to the trash can say so (0390).
          const linked: string[] = [];
          for (const key of (await books.linksByNotebook()).keys()) if (key.startsWith(`${query.device}:`)) linked.push(key.slice(query.device.length + 1));
          // Its folders linked whole here (0465), and where, so that the view says so beside each.
          const folders = (await linkedFolders.views()).filter((l) => l.device.id === query.device).map((l) => ({ id: l.folder, path: l.path }));
          return {
            ...listed, changes: !!(library.makeFolder && library.trash), linked, folders, adds: !!library.add,
            moves: !!(library.move && library.rename), trashed: library.restore ? listed.trashed : undefined,
          };
        }),

        served(FOLDER_LINKS, async () => ({ links: await linkedFolders.views() })),

        // A device's folder linked whole (0465): kept in step from a round a moment after.
        served(FOLDER_LINK, async ({ body, person }) => {
          const path = folderIn(body.path);
          if (!path) throw routeError('bad-request', 'Choose a folder, not the workspace’s top level.');
          const made = await linkedFolders.link(body.device, body.folder, path, person);
          books.nudge();
          return made;
        }),

        served(FOLDER_UNLINK, async ({ body, person }) => {
          await linkedFolders.unlink(body.path, person);
          return { ok: true as const };
        }),

        // A folder made on the device, anywhere in its library (0390): only while the person allows changing it from here.
        served(LIBRARY_FOLDER, async ({ body }, s) => {
          const { device, c } = await connected(s, body.device);
          if (!c.library?.makeFolder) throw routeError('forbidden', offWords(device.label));
          return c.library.makeFolder(body.name, body.parent);
        }),

        // Folders and documents moved to the device's trash (0390), never deleted for good: as library/folder is allowed.
        served(LIBRARY_TRASH, async ({ body }, s) => {
          const { device, c } = await connected(s, body.device);
          if (!c.library?.trash) throw routeError('forbidden', offWords(device.label));
          return c.library.trash(body.ids);
        }),

        // Taken out of its trash again, moved to another folder, or renamed there (1134): as library/folder is allowed.
        served(LIBRARY_RESTORE, async ({ body }, s) => {
          const { device, c } = await connected(s, body.device);
          if (!c.library?.restore) throw routeError('forbidden', offWords(device.label));
          return c.library.restore(body.ids);
        }),
        served(LIBRARY_MOVE, async ({ body }, s) => {
          const { device, c } = await connected(s, body.device);
          if (!c.library?.move) throw routeError('forbidden', offWords(device.label));
          return c.library.move(body.ids, body.parent);
        }),
        served(LIBRARY_RENAME, async ({ body }, s) => {
          const { device, c } = await connected(s, body.device);
          if (!c.library?.rename) throw routeError('forbidden', offWords(device.label));
          return c.library.rename(body.id, body.name);
        }),

        // A file of the computer dropped on a folder of the device (0720): a PDF or an EPUB, told by its bytes, as the
        // device takes them; as library/folder is allowed.
        served(LIBRARY_FILE, async ({ query, body: part }, s) => {
          const { device, c } = await connected(s, query.device);
          if (!c.library?.add) throw routeError('forbidden', c.library?.makeFolder ? `Files cannot be added to your ${device.label} from Kuraa.` : offWords(device.label));
          const body = query.upload ? parts.take(query.upload, query.start, query.size ?? 0, part) : part;
          if (!body) return null;
          const format = fileFormat(body, query.name);
          const takes = c.send?.formats ?? ['pdf', 'epub'];
          if (!format || !takes.includes(format)) throw routeError('unprocessable', `“${query.name}” is not ${takes.length > 1 ? 'a PDF or an EPUB' : `a ${takes[0]?.toUpperCase() ?? 'PDF'}`}, which is what your ${device.label} takes.`);
          return c.library.add(addedName(query.name), body, format, query.parent);
        }),

        // One document of its library, read now, to show: as the workspace's own files are given (its type, nothing in
        // it run); a notebook's pages as JSON, with the document linked to it here, if one is (0233: Link, or Linked,
        // beside it).
        served(DOCUMENT, async ({ query }, s) => {
          const doc = await (await browsable(s, query.device)).open(query.id);
          if (doc.format === 'notebook') {
            const data = new TextEncoder().encode(JSON.stringify({ ...doc, linked: (await books.linksByNotebook()).get(`${query.device}:${query.id}`) ?? null }));
            return { data, type: 'application/json', size: data.length };
          }
          const epub = doc.format === 'epub';
          return { data: doc.bytes, type: epub ? 'application/epub+zip' : 'application/pdf', name: epub ? `${doc.name}.epub` : doc.name, size: doc.bytes.length, ...(epub ? { download: true } : {}) };
        }),

        // A document's pages as the device draws them (0252, step 2), to show each mark where it is; with the document
        // linked to it here, if one is. Null where the device cannot draw its pages (then its document is shown as before).
        served(PAGES, async ({ query }, s) => {
          const { device, id } = query;
          const { c } = await connected(s, device);
          if (!c.pages) return null;
          const doc = await c.pages.read(id);
          const linked = doc.format === 'notebook' ? (await books.linksByNotebook()).get(`${device}:${id}`) ?? null : null;
          // Whether its pages may be written from here (0252): the device can, and the person allows it (Devices' broker
          // gives `edit` only then). An EPUB's pages are the tablet's own layout: not written.
          return { ...doc, linked, editable: !!c.pages.edit && doc.format !== 'epub' };
        }),

        // Edits made here written to a document's pages (0252, step 3): only while the person allows it.
        served(EDIT, async ({ body }, s) => {
          const { device, c } = await connected(s, body.device);
          if (!c.pages?.edit) throw routeError('forbidden', offWords(device.label));
          return c.pages.edit(body.id, body.edits as PageEdit[]);
        }),
      ],
    };
  },
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default devicesFeature;
