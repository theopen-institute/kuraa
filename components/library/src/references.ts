// The Library's reference routes (0177; moved from the host's core, 0196 step 10): searching and citing from the
// person's libraries, browsing them, what the workspace cites from them, and reading notes. The libraries are
// References' (`references.libraries`, 0427: the person's own, each source's with its own key, only on a host that is
// theirs); what is done with them is the Library's. Each file changed through `ctx.edit` (`workspace.edit`): the person's right to change it
// checked, through its room where it is open, committed and credited.
//
//   (each defined in ./routes.ts)
//   GET  search      ?q=&file=&limit=&source=&library=: items of the libraries switched on (of one, where named:
//                    0600), less those `file` cites
//   POST cite        { item, file }: the item put in the bibliography `file` (else the workspace's own): its key there
//   GET  collections ?source=&library=: its collections, and how its copy stands
//   GET  items       ?source=&library=&collection=&q=&sort=&start=&limit=: a page of its items, each with the key the
//                    workspace cites it by, if it does
//   GET  item        ?id=: one item, whole, and where the workspace cites it
//   GET  file        ?item=&key=: one of its files, as it comes from its library
//   GET  cited       the entries the workspace's CSL JSON files cite from a library, and whether each says other than
//                    the item does now
//   POST cited/update { entries? }: those (else every one that does) made as the item is now, their keys kept
//   GET  notes       ?item= (or ?source=&library=): its notes
//   GET  note        ?id=: one read: as Markdown, as safe HTML, what it cites, what a document cannot hold the same
import { route, routeError, RouteError, WORKSPACE_BIBLIOGRAPHY, type PartRoute, type Person, type WorkspaceContext } from '@kuraa-writer/host-kit';
import { REFERENCE_LIBRARIES, type CslItem, type OpenedLibrary, type ReferenceItem, type ReferenceLibraries } from '@kuraa-writer/references/contract';
import { citedEntry, citedFrom, entriesText, readEntries, summary, withItem } from './cite.js';
import { isPdf } from './files.js';
import { ANNOTATIONS, CITE, CITED, COLLECTIONS, FILE, ITEM, ITEMS, NOTE, NOTES, SEARCH, UPDATE_CITED } from './routes.js';

/** What is said where nobody's libraries can be reached here. */
export const NOT_HERE = 'Libraries open only on the computer running Kuraa, while it is not open to the network.';

/** The most a bibliography is read at: larger .json files are not bibliographies to look into. */
const BIBLIOGRAPHY_MAX = 8 * 1024 * 1024;

/** An entry of a CSL JSON file in the workspace cited from a library (`custom.<source>`). */
export interface Cited {
  file: string;
  key: string;
  source: string;
  /** The item's address at its library. */
  id: string;
  entry: CslItem;
}

/** Two entries the same, whatever the order of their fields. */
export function sameEntry(a: unknown, b: unknown): boolean {
  const norm = (v: unknown): unknown => (Array.isArray(v) ? v.map(norm) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => x.localeCompare(y)).map(([k, x]) => [k, norm(x)])) : v);
  return JSON.stringify(norm(a)) === JSON.stringify(norm(b));
}

/** Lists taken in turns, so that each library's best matches come first. */
function inTurns<T>(lists: T[][]): T[] {
  const out: T[] = [];
  for (let i = 0; lists.some((l) => i < l.length); i++) for (const l of lists) if (i < l.length) out.push(l[i]!);
  return out;
}

/** What a list shows of an item, with the key it is cited by in the workspace, if it is, and its first PDF kept at the library. */
function listed(item: ReferenceItem, cited: Map<string, string>) {
  const pdf = item.files?.find((f) => f.kind === 'stored' && isPdf(f));
  return {
    ...summary(item), cited: cited.get(item.id) ?? null, notes: item.notes ?? 0, attachments: item.attachments ?? 0,
    ...(pdf ? { pdf: { key: pdf.key, title: pdf.title, type: pdf.type, name: pdf.name } } : {}),
  };
}

/** A bibliography a request names: a CSL JSON file in the workspace, not among its own settings but its own bibliography (0195). */
export function bibliographyPath(file: string): string {
  const path = file.replace(/^\/+/, '');
  if (path === WORKSPACE_BIBLIOGRAPHY) return path;
  if (!/\.json$/i.test(path)) throw routeError('bad-request', 'Entries are added to a CSL JSON bibliography (a .json file)');
  if (/^(\.kuraa|\.git)(\/|$)/.test(path) || path.split('/').some((p) => p === '..' || p === '.' || p === '')) throw routeError('bad-request', `${path} is not a bibliography`);
  return path;
}

/** What the Library's routes reach, for one workspace: the person's libraries, and what the workspace cites from them. */
export type LibraryAccess = ReturnType<typeof libraryAccess>;

/** The person's libraries and what the workspace cites from them, for one workspace. */
export function libraryAccess(ctx: WorkspaceContext) {
  /** The person's libraries service; null on a host that is not theirs. */
  const service = () => ctx.service(REFERENCE_LIBRARIES);
  /** Their libraries switched on, opened: none on a host that is not theirs. */
  const opened = async (): Promise<OpenedLibrary[]> => (await service()?.opened()) ?? [];
  /** Their libraries switched on, for a route only they may use: refused on a host that is not theirs. */
  const personal = async (): Promise<{ refs: ReferenceLibraries; libs: OpenedLibrary[] }> => {
    const refs = service();
    if (!refs) throw routeError('not-found', NOT_HERE);
    return { refs, libs: await refs.opened() };
  };
  const whyNone = async () => (await service()?.whyNone()) ?? NOT_HERE;
  /** An item from whichever library switched on has it (its id is its address, the same in no two). */
  const findItem = async (libs: OpenedLibrary[], id: string, source?: string) => {
    for (const l of libs) {
      if (source && l.source.id !== source) continue;
      const item = await l.library.item(id);
      if (item) return { item, l };
    }
    return null;
  };

  /** The entries read from each file, while its text is as it was. */
  const citedCache = new Map<string, { text: string; cited: Cited[] }>();
  /** Every entry in the workspace's CSL JSON files cited from a library, by file: of `files`, where they were just listed. */
  const citedIn = async (files?: string[]): Promise<Cited[]> => {
    const sources = service()?.sources().map((s) => s.id) ?? [];
    const out: Cited[] = [];
    for (const path of files ?? (await ctx.list())) {
      if (!/\.json$/i.test(path) || (path !== WORKSPACE_BIBLIOGRAPHY && /^(\.kuraa|\.git|node_modules)\//.test(path)) || path.includes('/node_modules/')) continue;
      const text = await ctx.read(path, { maxBytes: BIBLIOGRAPHY_MAX });
      if (text === null) continue;
      let have = citedCache.get(path);
      if (have?.text !== text) {
        let entries: CslItem[] = [];
        try {
          entries = readEntries(text, path);
        } catch { /* not a bibliography */ }
        const cited: Cited[] = [];
        for (const e of entries) {
          const custom = (e.custom ?? {}) as Record<string, unknown>;
          for (const s of sources) if (typeof custom[s] === 'string' && typeof e.id === 'string') cited.push({ file: path, key: e.id, source: s, id: custom[s], entry: e });
        }
        citedCache.set(path, (have = { text, cited }));
      }
      out.push(...have.cited);
    }
    return out;
  };

  return { service, opened, personal, whyNone, findItem, citedIn };
}

/**
 * Each source, whose account its key reaches (never the key), its libraries as the person switched them, and each
 * switched on's copy on this computer: refused, saying why, on a host that is not theirs.
 */
export async function yourSources(a: LibraryAccess) {
  const { refs, libs: opened } = await a.personal();
  const sources = await Promise.all(refs.sources().map(async (s) => {
    const account = await refs.account(s.id);
    if (!account) return { id: s.id, label: s.label, account: null };
    const libraries = account.libraries.map((l) => {
      const o = l.on ? opened.find((x) => x.source.id === s.id && x.info.id === l.id) : undefined;
      // Looked at: brought up to date in the background, if it has never been or is stale.
      if (o) void refs.refresh(o);
      const copy = o ? { updated: o.library.updated(), size: o.library.size(), problem: refs.problem(o) } : null;
      return { ...l, copy };
    });
    return { id: s.id, label: s.label, account: { name: account.name, libraries } };
  }));
  return { sources };
}

/** Why a library named is not searched (0600): the person's key does not reach it, or it is switched off. */
async function notOn(refs: ReferenceLibraries, source: string, library: string): Promise<string> {
  const account = await refs.account(source).catch(() => null);
  const known = account?.libraries.find((l) => l.id === library);
  return known ? `“${known.name}” is switched off, in Settings › Connections.` : 'Your key does not reach that library.';
}

/** The routes for searching, citing, browsing and reading notes. */
export function referenceRoutes(ctx: WorkspaceContext, a: LibraryAccess): PartRoute[] {
  const { service, opened, personal, whyNone, findItem, citedIn } = a;
  /** A library switched on, by its source and id. */
  const onLibrary = async (source: string | undefined, library: string | undefined) => {
    const { refs, libs } = await personal();
    const l = libs.find((x) => x.source.id === source && x.info.id === library);
    if (!l) throw routeError('not-found', 'That library is not one of yours switched on.');
    return { refs, l };
  };

  return [
    route(SEARCH, async ({ query }) => {
      const refs = service();
      const on = await opened();
      if (!refs || !on.length) return { items: [], reason: await whyNone() };
      // One library named (0600: a Khaani project's group): that one alone, and none where it is not among those
      // switched on, saying why, never the others instead.
      const one = query.source && query.library ? { source: query.source, library: query.library } : null;
      const libs = one ? on.filter((l) => l.source.id === one.source && l.info.id === one.library) : on;
      if (!libs.length) return { items: [], reason: await notOn(refs, one!.source, one!.library) };
      // Each brought up to date in the background (begun if never made, again once stale): what is searched is the
      // copies there are, so one library still being copied keeps none of the others from @.
      for (const l of libs) void refs.refresh(l);
      // What the bibliography the document cites from has already is offered as its own entry, not again.
      const file = query.file;
      let entries: CslItem[] = [];
      if (file) {
        try {
          entries = readEntries(await ctx.read(bibliographyPath(file)), file);
        } catch { /* not one to read: nothing is left out */ }
      }
      const cited = new Map<string, Map<string, string>>();
      for (const l of libs) if (!cited.has(l.source.id)) cited.set(l.source.id, citedFrom(entries, l.source.id));
      const limit = Math.min(50, Math.max(1, query.limit || 8));
      const several = libs.length > 1;
      const found = await Promise.all(libs.map(async (l) => {
        const leftOut = cited.get(l.source.id)!;
        const items = await l.library.search(query.q ?? '', limit + leftOut.size);
        return items.filter((i) => !leftOut.has(i.id)).map((i) => ({ ...summary(i), ...(several ? { library: l.info.name } : {}) }));
      }));
      const labels = [...new Set(libs.map((l) => l.source.label))];
      return { label: labels.join(', '), items: inTurns(found).slice(0, limit) };
    }),

    route(CITE, async ({ body, person }) => {
      const libs = await opened();
      if (!libs.length) throw routeError('conflict', await whyNone());
      const found = await findItem(libs, body.item);
      if (!found) throw routeError('not-found', 'None of your libraries switched on has that item.');
      const { item, l } = found;
      const path = bibliographyPath(body.file || WORKSPACE_BIBLIOGRAPHY);
      let key = '';
      try {
        await editCiting(ctx, path, person, (k) => `Cite ${k} from ${l.source.label}`, (entries) => {
          const r = withItem(entries, item, l.source.id);
          key = r.key;
          return r.added ? r.entries : null;
        }, () => key);
      } catch (e) {
        if (e instanceof RouteError) throw e;
        if (e instanceof SyntaxError || (e as Error).message.includes(path)) throw routeError('conflict', (e as Error).message);
        throw e;
      }
      return { key, file: path, entry: { ...summary(item), key } };
    }),

    // ── Browsing: a library's collections, a page of its items, one item, one of its files, what the workspace cites

    route(COLLECTIONS, async ({ query }) => {
      const { refs, l } = await onLibrary(query.source, query.library);
      void refs.refresh(l);
      const collections = l.library.collections ? await l.library.collections() : [];
      return { collections, updated: l.library.updated(), size: l.library.size(), problem: refs.problem(l) };
    }),

    route(ITEMS, async ({ query }) => {
      const { l } = await onLibrary(query.source, query.library);
      const sort = query.sort ?? 'author';
      const start = Math.max(0, query.start || 0);
      const limit = Math.min(200, Math.max(1, query.limit || 50));
      const text = query.q ?? '';
      let page: { total: number; items: ReferenceItem[] };
      if (l.library.items) page = await l.library.items({ collection: query.collection || null, text, sort, start, limit });
      else {
        // A source written before browsing: its search, as far as it goes.
        const all = await l.library.search(text, start + limit);
        page = { total: all.length, items: all.slice(start) };
      }
      const cited = new Map((await citedIn()).filter((c) => c.source === l.source.id).map((c) => [c.id, c.key]));
      return { total: page.total, items: page.items.map((i) => listed(i, cited)) };
    }),

    route(ITEM, async ({ query }) => {
      const { libs } = await personal();
      const found = await findItem(libs, query.id);
      if (!found) throw routeError('not-found', 'None of your libraries switched on has that item.');
      const { item, l } = found;
      const names = new Map((l.library.collections ? await l.library.collections() : []).map((c) => [c.id, c.name]));
      const cited = (await citedIn()).filter((c) => c.source === l.source.id && c.id === item.id);
      return {
        ...summary(item),
        source: { id: l.source.id, label: l.source.label },
        library: { id: l.info.id, name: l.info.name },
        // Your own library, on your own computer, to you: the whole of it (the abstract too), not what citing writes.
        csl: item.csl,
        kind: item.kind ?? null,
        added: item.added ?? null,
        notes: item.notes ?? 0,
        attachments: item.attachments ?? 0,
        openIn: item.openIn ?? null,
        collections: (item.collections ?? []).map((id) => names.get(id)).filter((n): n is string => !!n),
        cited: cited.map((c) => ({ file: c.file, key: c.key, changed: !sameEntry(c.entry, citedEntry(item, l.source.id, c.key)) })),
        files: item.files ?? [],
      };
    }),

    // One of an item's files kept at its library (0179: a PDF shown), as it comes (0185), its size said where the
    // library says it: shown only where its type is one the page shows, else bytes.
    route(FILE, async ({ query }) => {
      const { libs } = await personal();
      const found = await findItem(libs, query.item);
      if (!found) throw routeError('not-found', 'None of your libraries switched on has that item.');
      const lib = found.l.library;
      let f: { type: string; name: string | null; size: number | null; body: AsyncIterable<Uint8Array> | Iterable<Uint8Array> } | null;
      try {
        if (lib.fileStream) f = await lib.fileStream(found.item.id, query.key);
        else {
          const whole = lib.file ? await lib.file(found.item.id, query.key) : null;
          f = whole && { type: whole.type, name: whole.name, size: whole.bytes.length, body: [whole.bytes] };
        }
      } catch (e) {
        // The library not reached, or refusing: said as its words.
        throw routeError('unavailable', (e as Error).message);
      }
      if (!f) throw routeError('not-found', 'That item has no such file kept at its library.');
      const shown = /^(application\/pdf|image\/(png|jpeg|gif|webp|avif)|text\/plain)$/.test(f.type);
      const body = f.body;
      const data = (async function* () {
        for await (const piece of body) yield piece;
      })();
      // Shown as the page shows it; else only saved, by its name.
      return { data, type: shown ? f.type : 'application/octet-stream', ...(shown ? {} : { download: true, ...(f.name ? { name: f.name } : {}) }), ...(f.size !== null ? { size: f.size } : {}) };
    }),

    // What is marked on one of them at its library, as it is there now (1118).
    route(ANNOTATIONS, async ({ query }) => {
      const { libs } = await personal();
      const found = await findItem(libs, query.item);
      // Only one of that item's own files.
      if (!found?.item.files?.some((f) => f.key === query.key && f.kind === 'stored')) throw routeError('not-found', 'That item has no such file kept at its library.');
      try {
        return { annotations: (await found.l.library.annotations?.(query.key) ?? []).map(({ version: _version, text: _text, ...a }) => a) };
      } catch (e) {
        throw routeError('unavailable', (e as Error).message);
      }
    }),

    route(CITED, async () => {
      const libs = await opened();
      const out = [];
      for (const c of await citedIn()) {
        const found = libs.length ? await findItem(libs, c.id, c.source) : null;
        out.push({
          file: c.file, key: c.key, source: c.source, id: c.id, title: String(c.entry.title ?? ''),
          // Whether the library's item says other than the entry: null where none of your libraries switched on has it.
          changed: found ? !sameEntry(c.entry, citedEntry(found.item, c.source, c.key)) : null,
        });
      }
      return { cited: out };
    }),

    route(UPDATE_CITED, async ({ body, person }) => {
      const { refs, libs } = await personal();
      const chosen = body.entries ? new Set(body.entries.map((e) => `${e.file}\0${e.key}`)) : null;
      // Each entry asked for (else every one) whose item says other than it now: by file.
      const byFile = new Map<string, Map<string, CslItem>>();
      for (const c of await citedIn()) {
        if (chosen && !chosen.has(`${c.file}\0${c.key}`)) continue;
        const found = await findItem(libs, c.id, c.source);
        if (!found) continue;
        const fresh = citedEntry(found.item, c.source, c.key);
        if (sameEntry(c.entry, fresh)) continue;
        if (!byFile.has(c.file)) byFile.set(c.file, new Map());
        byFile.get(c.file)!.set(c.key, fresh);
      }
      const labelOf = new Map(refs.sources().map((s) => [s.id, s.label]));
      let updated = 0;
      for (const [file, fresh] of byFile) {
        const path = bibliographyPath(file);
        let n = 0;
        const labels = new Set<string>();
        await ctx.edit(path, (text) => {
          n = 0;
          const next = readEntries(text, path).map((e) => {
            const f = typeof e.id === 'string' ? fresh.get(e.id) : undefined;
            if (!f) return e;
            n++;
            labels.add(Object.keys(f.custom as object)[0] ?? '');
            return f;
          });
          return n ? entriesText(next) : text;
        }, { message: `Update ${fresh.size === 1 ? 'an entry' : `${fresh.size} entries`} from ${[...new Set([...fresh.values()].map((f) => Object.keys(f.custom as object)[0] ?? ''))].map((s) => labelOf.get(s) ?? s).join(', ')}`, by: person });
        updated += n;
      }
      return { updated };
    }),

    // ── Notes: an item's notes, a library's own, one read

    route(NOTES, async ({ query }) => {
      const { libs } = await personal();
      // A library's notes on their own (no item's), by the library.
      if (!query.item) {
        const l = libs.find((x) => x.source.id === query.source && x.info.id === query.library);
        if (!l) throw routeError('not-found', 'That library is not one of yours switched on.');
        return { notes: l.library.notes ? await l.library.notes(null) : [], read: l.info.notes };
      }
      const found = await findItem(libs, query.item);
      if (!found) throw routeError('not-found', 'None of your libraries switched on has that item.');
      const notes = found.l.library.notes ? await found.l.library.notes(found.item.id) : [];
      return { notes, read: found.l.info.notes };
    }),

    route(NOTE, async ({ query }) => {
      const { libs } = await personal();
      // Its citations by the keys the workspace cites them by; else the items' own; else as the text its library shows.
      const cited = new Map((await citedIn()).map((c) => [c.id, c.key]));
      const own = new Map<string, string | null>();
      const keyOf = (uri: string) => cited.get(uri) ?? own.get(uri) ?? null;
      for (const l of libs) {
        const first = await l.library.note?.(query.id, () => null);
        if (!first) continue;
        for (const uri of first.cites) if (!cited.has(uri)) own.set(uri, (await findItem(libs, uri))?.item.citationKey ?? null);
        const read = (await l.library.note!(first.note.id, keyOf))!;
        return { ...read, source: { id: l.source.id, label: l.source.label }, library: { id: l.info.id, name: l.info.name } };
      }
      throw routeError('not-found', 'None of your libraries switched on has that note.');
    }),
  ];
}

/**
 * A bibliography changed by citing: its entries read (none where there is no file), `add` given them, and the new
 * entries written where it returns any; committed with `message(key)` once the key is known.
 */
async function editCiting(ctx: WorkspaceContext, path: string, by: Person | null, message: (key: string) => string, add: (entries: CslItem[]) => CslItem[] | null, key: () => string): Promise<void> {
  let next: CslItem[] | null = null;
  // The change is worked out first, so that the message can name the key it gives.
  const work = (text: string | null) => {
    next = add(readEntries(text, path));
    return next ? entriesText(next) : text;
  };
  const before = await ctx.read(path);
  work(before);
  if (!next) return;
  await ctx.edit(path, (text) => work(text), { message: message(key()), by });
}
