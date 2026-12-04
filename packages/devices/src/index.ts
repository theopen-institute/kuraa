// Devices (docs/decisions/0181-devices.md, the Devices view): your paired devices (a reMarkable) in the sidebar's strip:
// what was sent there from the workspace and the marks made on it, notebooks to bring in, and the device's whole
// library to browse, a document of it opened in a tab of its own.
//
// What is done with the devices is this feature's (0196, step 10; the core's before): sending a document, the marks
// made on what was sent placed in its document, the overview and the device's library, notebooks brought in and
// linked. The devices and their pairings are the person's, the core's (Settings › Components › Devices), given to it
// as the core's `devices` service (only on a host that is the person's own, or their seat on a server: 0385), with the
// PDF a document is sent as and a PDF's text, which rendering makes.
//
//   POST send       { device, path, comments? }: the document's latest PDF (a folder compiled: its path ending in `/`)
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
//   GET  document   ?device=&id=: one document of its library, read now to show: a PDF or an EPUB as it is there, a
//                   notebook's pages as JSON
//   GET  pages      ?device=&id=: one document of its library, its pages as the device draws them (0252, step 2):
//                   each stroke, highlight and line of typed text where it is; null where the device cannot say;
//                   `editable`, whether its pages may be written from here now
//   POST edit       { device, id, edits }: edits made here written to the document's pages (0252, steps 3 and 4): its
//                   new version and the ids of the strokes and highlights added; refused while the person has not
//                   allowed it
import { LINKED_DOCUMENTS_SERVICE, companionFolder, defineFeature, type FeatureResponse, type FeatureRoute, type Json } from '@kuraa/feature-kit/host';
import { DEVICES_SERVICE, REFERENCES_SERVICE, type DevicesService, type PageEdit, type SentComment } from '@kuraa/run-kit';
import { SentMarks } from './marks.js';
import { devicesPart } from './person-part.js';
import { nameable, notebooks } from './notebooks.js';

/** What is said where nobody's devices can be reached here. */
const NOT_HERE = 'Devices are paired with your own account, on a computer of yours or in your seat on a server that allows it, not on a host open to the network.';
/** The folder beside a document where its annotations are (the annotations feature's, 0082). */
const ANNOTATIONS = '.annotations';

/** When something was sent, as its name on the device says it: `30 Nov 14:05`. */
export const sentStamp = (d: Date) =>
  `${d.getDate()} ${d.toLocaleString('en-GB', { month: 'short' })} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

const fail = (status: number, error: string): FeatureResponse => ({ status, body: { error } });
/** What is said where changing a device from Kuraa is off (0252, 0390). */
const offWords = (label: string) => `Changing your ${label} from Kuraa is off. Switch it on in Settings › Components › Devices.`;
const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** A folder a request names ('' the top level), as a prefix of paths in it; null where it is no folder of the workspace. */
function folderOf(given: string): string | null {
  const f = given.trim().replace(/^\/+|\/+$/g, '');
  if (!f) return '';
  return f.split('/').some((p) => p === '..' || p === '.' || p === '') ? null : `${f}/`;
}

/** Comments to draw into what is sent (step 4), as the annotations feature gives them, bounded as any request is; null where they are not. */
function commentsOf(v: unknown): SentComment[] | null {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v) || v.length > 2000) return null;
  const s = (x: unknown, most: number) => typeof x === 'string' && x.length <= most;
  for (const c of v as Record<string, unknown>[]) {
    if (!c || typeof c !== 'object' || !s(c.by, 200) || !s(c.text, 20_000)) return null;
    const q = c.quote as Record<string, unknown> | null;
    if (q !== null && (!q || typeof q !== 'object' || !s(q.exact, 20_000) || !(q.exact as string).length || (q.prefix !== undefined && !s(q.prefix, 200)) || (q.suffix !== undefined && !s(q.suffix, 200)))) return null;
    if (c.highlightOnly !== undefined && typeof c.highlightOnly !== 'boolean') return null;
    const replies = c.replies as Record<string, unknown>[];
    if (!Array.isArray(replies) || replies.length > 500 || replies.some((r) => !r || !s(r.by, 200) || !s(r.text, 20_000))) return null;
  }
  return v as SentComment[];
}

/** The most edits written at once, and points in a stroke: more than a person draws between two writes. */
const MOST_EDITS = 500;
const MOST_POINTS = 20_000;

/** Edits as a request gives them, bounded as any request is; null where they are not edits. */
function editsOf(v: unknown): PageEdit[] | null {
  if (!Array.isArray(v) || !v.length || v.length > MOST_EDITS) return null;
  const s = (x: unknown, most: number) => typeof x === 'string' && x.length > 0 && x.length <= most;
  const n = (x: unknown) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) < 100_000;
  for (const e of v as Record<string, unknown>[]) {
    if (!e || typeof e !== 'object' || !s(e.page, 100)) return null;
    if (e.kind === 'delete') {
      if (!s(e.id, 60)) return null;
    } else if (e.kind === 'text') {
      const id = (x: unknown) => typeof x === 'string' && /^(\d+:\d+|new:\d+:\d+)$/.test(x);
      const ins = e.inserts, del = e.deletes, st = e.styles;
      if (!Array.isArray(ins) || !Array.isArray(del) || !Array.isArray(st) || ins.length + del.length + st.length > 100_000) return null;
      if (!ins.every((i: Record<string, unknown>) => i && (i.after === null || id(i.after)) && typeof i.text === 'string' && i.text.length <= 100_000)) return null;
      if (!del.every(id)) return null;
      if (!st.every((x: Record<string, unknown>) => x && id(x.paragraph) && typeof x.style === 'string')) return null;
    } else if (e.kind === 'highlight') {
      const rects = e.rects;
      if (!s(e.text, 5000) || !/^#[0-9a-f]{6}$/i.test(String(e.colour))) return null;
      if (!Array.isArray(rects) || !rects.length || rects.length > 200) return null;
      if (!rects.every((r: Record<string, unknown>) => r && typeof r === 'object' && n(r.x) && n(r.y) && n(r.w) && n(r.h))) return null;
    } else if (e.kind === 'stroke') {
      const pts = e.points;
      if (!s(e.pen, 40) || !/^#[0-9a-f]{6}$/i.test(String(e.colour)) || !n(e.width) || (e.width as number) <= 0) return null;
      if (!Array.isArray(pts) || pts.length < 2 || pts.length % 2 || pts.length > MOST_POINTS * 2 || !pts.every(n)) return null;
    } else return null;
  }
  return v as PageEdit[];
}

export const devicesFeature = defineFeature({
  id: 'devices',
  label: 'Devices',
  description: 'Your paired devices (a reMarkable), in the sidebar: what was sent there and the marks made on it, notebooks to bring in, and its whole library to browse.',
  onByDefault: true,
  // The person's devices (0196, step 10: the core's service), and the documents linked to their notebooks; a linked
  // notebook's document and drawings made again as it changes. Their reference libraries, for their PDFs linked to a
  // library's (0251), in the part that is theirs (0298).
  uses: [DEVICES_SERVICE, REFERENCES_SERVICE, LINKED_DOCUMENTS_SERVICE, 'workspace.edit'],
  person: devicesPart,
  open(ctx) {
    const devices = () => ctx.service<DevicesService>(DEVICES_SERVICE);
    const marks = new SentMarks(devices, (p) => ctx.typeOf(p));
    const books = notebooks(ctx, devices);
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
    const personal = (): DevicesService | FeatureResponse => devices() ?? fail(404, NOT_HERE);
    const isAnswer = (v: DevicesService | FeatureResponse): v is FeatureResponse => !('devices' in v);
    /** A route whose failure, in words, is said as one (422), as the core's were. */
    const route = (method: FeatureRoute['method'], path: string, handle: FeatureRoute['handle']): FeatureRoute => ({
      method, path,
      handle: async (req) => {
        listen();
        try {
          return await handle(req);
        } catch (e) {
          // As its status says (the host's refusals carry theirs: not there, not allowed), else said as one (422).
          const status = (e as { status?: unknown }).status;
          return fail(typeof status === 'number' ? status : (e as Error).name === 'NotAllowed' ? 403 : 422, (e as Error).message);
        }
      },
    });
    /** The connection of a device the host has, paired here. */
    const connected = async (s: DevicesService, id: string) => {
      const device = s.devices().find((d) => d.id === id);
      if (!device) throw Object.assign(new Error('This host has no such device.'), { status: 404 });
      const c = await s.connection(id);
      if (!c) throw new Error(`Pair your ${device.label} first, in Settings › Components › Devices.`);
      return { device, c };
    };
    const browsable = async (s: DevicesService, id: string) => {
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

    return {
      outsideLinks: books.outside,
      close: () => {
        books.stop();
        for (const stop of listening.values()) stop();
        listening.clear();
      },
      routes: [
        route('POST', 'send', async ({ body }) => {
          const s = personal();
          if (isAnswer(s)) return s;
          const b = (body ?? {}) as { device?: unknown; path?: unknown; comments?: unknown };
          const comments = commentsOf(b.comments);
          if (!comments) return fail(400, 'The comments to draw in are not as the annotations feature gives them.');
          const { device, c } = await connected(s, str(b.device));
          if (!c.send) throw new Error(`Documents cannot be sent to a ${device.label}.`);
          if (!c.send.formats.includes('pdf')) throw new Error(`A ${device.label} does not take PDFs.`);
          // The PDF as rendered; where it came from and its comments written and drawn in by the device (0242).
          const made = await s.rendered(str(b.path));
          const name = `${nameable(made.title)}${comments.length ? ' (with comments)' : ''} · ${sentStamp(new Date())}`;
          const item = await c.send.send(made.pdf, 'pdf', name, [nameable(made.workspace)], { origin: made.origin, ...(comments.length ? { comments } : {}) });
          return { body: { name: item.name, folder: item.folder, device: device.label, ...(item.inMargin !== undefined ? { inMargin: item.inMargin, atEnd: item.atEnd ?? 0 } : {}) } };
        }),

        route('GET', 'marks', async ({ query }) => {
          const s = personal();
          if (isAnswer(s)) return s;
          const path = str(query.get('path'));
          const source = path ? await ctx.read(path) : null;
          if (source === null) return { body: { marks: [], problems: [] } };
          return { body: (await marks.marksFor(path, source, { fresh: query.get('fresh') === '1' })) as unknown as Json };
        }),

        route('GET', 'captures', async () => {
          const s = personal();
          if (isAnswer(s)) return s;
          return { body: { captures: (await books.captures()) as unknown as Json } };
        }),

        route('POST', 'take', async ({ body, person }) => {
          const s = personal();
          if (isAnswer(s)) return s;
          const b = (body ?? {}) as { device?: unknown; id?: unknown; folder?: unknown };
          const folder = folderOf(str(b.folder));
          if (folder === null) return fail(400, `${str(b.folder)} is not a folder of the workspace`);
          const { path, files } = await books.bringIn(str(b.device), str(b.id), folder, person);
          return { body: { path, files } };
        }),

        route('POST', 'link', async ({ body, person }) => {
          const s = personal();
          if (isAnswer(s)) return s;
          const b = (body ?? {}) as { device?: unknown; id?: unknown; folder?: unknown };
          const folder = folderOf(str(b.folder));
          if (folder === null) return fail(400, `${str(b.folder)} is not a folder of the workspace`);
          return { body: await books.link(str(b.device), str(b.id), folder, person) };
        }),

        // Every device the host has, as the Devices view shows it: those not paired here with nothing but their name.
        route('GET', 'overview', async ({ query }) => {
          const s = personal();
          if (isAnswer(s)) return s;
          const fresh = query.get('fresh') === '1';
          const workspace = await s.workspace();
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
          return { body: { devices: out } as unknown as Json };
        }),

        route('GET', 'library', async ({ query }) => {
          const s = personal();
          if (isAnswer(s)) return s;
          const device = str(query.get('device'));
          const library = await browsable(s, device);
          const listed = await library.list();
          // The notebooks linked to documents of this workspace (0191), so that moving one to the trash can say so (0390).
          const linked: string[] = [];
          for (const key of (await books.linksByNotebook()).keys()) if (key.startsWith(`${device}:`)) linked.push(key.slice(device.length + 1));
          return { body: { ...listed, changes: !!(library.makeFolder && library.trash), linked } as unknown as Json };
        }),

        // A folder made on the device, anywhere in its library (0390): only while the person allows changing it from here.
        route('POST', 'library/folder', async ({ body }) => {
          const s = personal();
          if (isAnswer(s)) return s;
          const b = (body ?? {}) as Record<string, unknown>;
          if (typeof b.name !== 'string' || typeof b.parent !== 'string' || b.parent.length > 200) return fail(400, 'That is not a folder to make.');
          const { device, c } = await connected(s, str(b.device));
          if (!c.library?.makeFolder) return fail(403, offWords(device.label));
          return { body: (await c.library.makeFolder(b.name, b.parent)) as unknown as Json };
        }),

        // Folders and documents moved to the device's trash (0390), never deleted for good: as library/folder is allowed.
        route('POST', 'library/trash', async ({ body }) => {
          const s = personal();
          if (isAnswer(s)) return s;
          const b = (body ?? {}) as Record<string, unknown>;
          const ids = b.ids;
          if (!Array.isArray(ids) || !ids.length || ids.length > MOST_EDITS || ids.some((id) => typeof id !== 'string' || !id || id.length > 200)) return fail(400, 'Those are not things on the device.');
          const { device, c } = await connected(s, str(b.device));
          if (!c.library?.trash) return fail(403, offWords(device.label));
          return { body: (await c.library.trash(ids as string[])) as unknown as Json };
        }),

        // One document of its library, read now, to show: as the workspace's own files are given (its type, nothing in
        // it run); a notebook's pages as JSON.
        route('GET', 'document', async ({ query }) => {
          const s = personal();
          if (isAnswer(s)) return s;
          const doc = await (await browsable(s, str(query.get('device')))).open(str(query.get('id')));
          // A notebook, with the document linked to it here, if one is (0233: Link, or Linked, beside it).
          if (doc.format === 'notebook') return { body: { ...doc, linked: (await books.linksByNotebook()).get(`${str(query.get('device'))}:${str(query.get('id'))}`) ?? null } as unknown as Json };
          const epub = doc.format === 'epub';
          return { file: { data: doc.bytes, type: epub ? 'application/epub+zip' : 'application/pdf', name: epub ? `${doc.name}.epub` : doc.name, size: doc.bytes.length, ...(epub ? { download: true } : {}) } };
        }),

        // A document's pages as the device draws them (0252, step 2), to show each mark where it is; with the document
        // linked to it here, if one is. Null where the device cannot draw its pages (then its document is shown as before).
        route('GET', 'pages', async ({ query }) => {
          const s = personal();
          if (isAnswer(s)) return s;
          const device = str(query.get('device'));
          const id = str(query.get('id'));
          const { c } = await connected(s, device);
          if (!c.pages) return { body: null };
          const doc = await c.pages.read(id);
          const linked = doc.format === 'notebook' ? (await books.linksByNotebook()).get(`${device}:${id}`) ?? null : null;
          // Whether its pages may be written from here (0252): the device can, and the person allows it (the core gives
          // `edit` only then). An EPUB's pages are the tablet's own layout: not written.
          return { body: { ...doc, linked, editable: !!c.pages.edit && doc.format !== 'epub' } as unknown as Json };
        }),

        // Edits made here written to a document's pages (0252, step 3): only while the person allows it.
        route('POST', 'edit', async ({ body }) => {
          const s = personal();
          if (isAnswer(s)) return s;
          const b = (body ?? {}) as Record<string, unknown>;
          const edits = editsOf(b.edits);
          if (!edits) return fail(400, 'Those are not edits of a page.');
          const { device, c } = await connected(s, str(b.device));
          if (!c.pages?.edit) return fail(403, offWords(device.label));
          return { body: (await c.pages.edit(str(b.id), edits)) as unknown as Json };
        }),
      ],
    };
  },
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default devicesFeature;
