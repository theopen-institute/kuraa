// The HTTP routes for reference libraries (decision 0177; references.ts keeps
// them), added to http.ts's table. A credential is its person's, and so is what
// they cite from (every library their key reaches, less those they switch off),
// so connecting one, and searching or citing with it, is only where the host
// manages its person (managePerson: a hub on this computer, 0047), as their
// identity is: on a host open to the network, nobody uses its owner's key.
// Nothing here is a workspace's but the bibliography citing writes into.
//
//   GET    /api/references           the sources, whose key each has (never the key), its libraries, which are on
//   POST   /api/references/key       { source, key }: checked with the source and kept on this computer
//   DELETE /api/references/key       ?source=: removed, with the copies kept with it
//   POST   /api/references/library   { source, library, on }: a library switched on or off
//   POST   /api/references/update    { source? }: the libraries switched on brought up to date now
//   GET    /api/references/search    ?q=&file=&limit=: items of the libraries switched on, less those `file` cites
//   POST   /api/references/cite      { item, file, by }: the item put in the bibliography `file` (or the
//                                    workspace's own, .kuraa/references.json: 0195): its key there
//
// Browsing (step 2):
//
//   GET    /api/references/collections   ?source=&library=: its collections, and how its copy stands
//   GET    /api/references/items         ?source=&library=&collection=&q=&sort=&start=&limit=: a page of
//                                        its items, each with the key the workspace cites it by, if it does
//   GET    /api/references/item          ?id=: one item, whole, and where the workspace cites it
//   GET    /api/references/cited         the entries the workspace's CSL JSON files cite from a library,
//                                        and whether each says other than the item does now
//   POST   /api/references/cited/update  { entries?, by }: those (else every one that does) made as the
//                                        item is now, their keys kept; committed and credited
//
// Notes (step 3):
//
//   GET    /api/references/notes         ?item=: its notes (each its address, first line, version)
//   GET    /api/references/note          ?id=: one read: as Markdown, as safe HTML, what it cites, what a
//                                        document cannot hold the same
//   POST   /api/references/note/new      { item, file, by }: a new note on an item, made from a document
//                                        (it only adds; refused, saying why, where a note cannot hold it)
//   POST   /api/references/note/copy     { id, folder, by }: made a document of its own (a copy, not
//                                        linked), what it cites put in the bibliography first
import { existsSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { z } from 'zod';
import { readWorkspaceFile, type CslItem, type ReferenceItem, type ReferenceSource } from '@kuraa/run-kit';
import type { Context, Route } from './http.js';
import { readChecked, send } from './http.js';
import { body, given, opaque, personOf } from './input.js';
import { HttpError, NotAllowed } from './errors.js';
import { unportablePath } from './files.js';
import type { Host } from './host.js';
import { pathForTitle, writingFields } from '@kuraa/kernel';
import { pandocTitle } from '@kuraa/format-pandoc';
import { bringImages, keepLink, LINK_FIELD } from './reference-links.js';
import { linkerFields, UNLINKED } from './outside-links.js';
import { citedEntry, citedFrom, DEFAULT_BIBLIOGRAPHY, entriesText, personReferences, readEntries, summary, withItem } from './references.js';

const route = (method: Route['method'], path: string, handle: (c: Context) => Promise<void>): Route => ({ method, path, handle });

export const refs = (host: Host) => personReferences((m) => host.log(m));

const NOT_HERE = 'Reference libraries are reached with your own key, only on the computer running this host, while it is not open to the network.';

export function personal(host: Host): void {
  if (!host.options.managePerson) throw new HttpError(404, NOT_HERE);
}

function sourceOf(host: Host, id: unknown) {
  const s = typeof id === 'string' ? host.referenceSources.get(id) : undefined;
  if (!s) throw new HttpError(404, 'This host has no such reference library.');
  return s;
}

/** A bibliography a request names: a CSL JSON file in the workspace, not among its own settings but its own bibliography (0195). */
export function bibliographyPath(host: Host, file: string): string {
  const path = host.relPath(file);
  if (path === DEFAULT_BIBLIOGRAPHY) return path;
  if (!/\.json$/i.test(path)) throw new HttpError(400, 'Entries are added to a CSL JSON bibliography (a .json file)');
  if (/^(\.kuraa|\.git)(\/|$)/.test(path)) throw new HttpError(400, `${path} is not a bibliography`);
  const why = unportablePath(path);
  if (why) throw new HttpError(400, why);
  return path;
}

/** The text of a workspace file, or null if there is none. Never through a link (0037). */
export async function textOf(host: Host, path: string): Promise<string | null> {
  if (!existsSync(host.resolvePath(path))) return null;
  return (await readWorkspaceFile(host.dir, path)).toString('utf8');
}

/** Why nothing can be searched, where nothing can: not here, no key, or every library switched off. */
async function whyNone(host: Host): Promise<string> {
  if (!host.options.managePerson) return NOT_HERE;
  const labels = [...host.referenceSources.values()].map((s) => s.label);
  for (const s of host.referenceSources.values()) if (await refs(host).credential(s.id)) return 'Every library your key reaches is switched off, in Settings › Components › Reference libraries.';
  return labels.length ? `Add your ${labels.join(' or ')} key in Settings › Components › Reference libraries to cite from your library.` : 'This host has no reference libraries.';
}

/** A library switched on, opened: by its source and id, from a request; 404 otherwise. */
async function onLibrary(host: Host, source: string | null, library: string | null) {
  personal(host);
  const l = (await refs(host).onOpened(host.referenceSources.values())).find((x) => x.source.id === source && x.info.id === library);
  if (!l) throw new HttpError(404, 'That library is not one of yours switched on.');
  return l;
}

// ---------------------------------------------------------------------------
// What the workspace cites (step 2): the entries of its CSL JSON files that say where they came from

export interface Cited {
  file: string;
  key: string;
  source: string;
  /** The item's address at its source. */
  id: string;
  entry: CslItem;
}

/** The entries read from each file, while it is as it was (its size and time). */
const citedCache = new Map<string, { stamp: string; cited: Cited[] }>();
/** The most a bibliography is read at: larger .json files are not bibliographies to look into. */
const BIBLIOGRAPHY_MAX = 8 * 1024 * 1024;

/** Every entry in the workspace's CSL JSON files cited from a source (`custom.<source>`), by file. */
export async function citedIn(host: Host): Promise<Cited[]> {
  const sources = [...host.referenceSources.keys()];
  const out: Cited[] = [];
  for (const path of await host.listFiles()) {
    if (!/\.json$/i.test(path) || (path !== DEFAULT_BIBLIOGRAPHY && /^(\.kuraa|\.git|node_modules)\//.test(path)) || path.includes('/node_modules/')) continue;
    let st;
    try {
      st = await stat(host.resolvePath(path));
    } catch {
      continue;
    }
    if (!st.isFile() || st.size > BIBLIOGRAPHY_MAX) continue;
    const stamp = `${st.size}:${st.mtimeMs}`;
    const key = `${host.dir}\0${path}`;
    let have = citedCache.get(key);
    if (have?.stamp !== stamp) {
      let entries: CslItem[] = [];
      try {
        entries = readEntries(await textOf(host, path), path);
      } catch { /* not a bibliography */ }
      const cited: Cited[] = [];
      for (const e of entries) {
        const custom = (e.custom ?? {}) as Record<string, unknown>;
        for (const s of sources) if (typeof custom[s] === 'string' && typeof e.id === 'string') cited.push({ file: path, key: e.id, source: s, id: custom[s], entry: e });
      }
      citedCache.set(key, (have = { stamp, cited }));
    }
    out.push(...have.cited);
  }
  return out;
}

/** Two entries the same, whatever the order of their fields. */
function sameEntry(a: unknown, b: unknown): boolean {
  const norm = (v: unknown): unknown => (Array.isArray(v) ? v.map(norm) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => x.localeCompare(y)).map(([k, x]) => [k, norm(x)])) : v);
  return JSON.stringify(norm(a)) === JSON.stringify(norm(b));
}

/** An item from whichever library switched on has it. */
export async function findItem(libs: Awaited<ReturnType<ReturnType<typeof refs>['onOpened']>>, id: string, source?: string) {
  for (const l of libs) {
    if (source && l.source.id !== source) continue;
    const item = await l.lib.item(id);
    if (item) return { item, source: l.source, library: l.info };
  }
  return null;
}

/** What a list shows of an item, with the key it is cited by in the workspace, if it is. */
function listed(item: ReferenceItem, cited: Map<string, string>) {
  return { ...summary(item), cited: cited.get(item.id) ?? null, notes: item.notes ?? 0, attachments: item.attachments ?? 0 };
}

/** Lists taken in turns, so that each library's best matches come first. */
function inTurns<T>(lists: T[][]): T[] {
  const out: T[] = [];
  for (let i = 0; lists.some((l) => i < l.length); i++) for (const l of lists) if (i < l.length) out.push(l[i]!);
  return out;
}

export const referenceRoutes: Route[] = [
  route('GET', '/api/references', async ({ host, res }) => {
    const manage = !!host.options.managePerson;
    const sources = await Promise.all([...host.referenceSources.values()].map(async (s) => {
      const k = manage ? await refs(host).credential(s.id) : null;
      if (!k) return { id: s.id, label: s.label, description: s.description ?? '', credential: s.credential, account: null };
      const libraries = await Promise.all(k.account.libraries.map(async (l) => {
        const on = l.read && !k.off?.includes(l.id);
        const edits = !!k.edits?.includes(l.id);
        const lib = on ? await refs(host).library(s, l.id) : null;
        // Looked at: brought up to date in the background, if it has never been or is stale.
        if (lib) void refs(host).refresh(s, lib, l.id, { background: true });
        return { ...l, on, edits, copy: lib ? { updated: lib.updated(), size: lib.size(), problem: refs(host).problem(s.id, l.id) } : null };
      }));
      return { id: s.id, label: s.label, description: s.description ?? '', credential: s.credential, account: { name: k.account.name, libraries } };
    }));
    send(res, 200, { canConnect: manage, sources });
  }),

  route('POST', '/api/references/key', async ({ host, req, res }) => {
    personal(host);
    const b = await readChecked(req, body({ source: given('source'), key: given('key') }));
    const source = sourceOf(host, b.source);
    try {
      const account = await refs(host).connect(source, b.key);
      send(res, 200, { account });
    } catch (e) {
      throw new HttpError(422, (e as Error).message);
    }
  }),

  route('DELETE', '/api/references/key', async ({ host, res, q }) => {
    personal(host);
    await refs(host).disconnect(sourceOf(host, q.get('source')).id);
    send(res, 200, { ok: true });
  }),

  route('POST', '/api/references/library', async ({ host, req, res }) => {
    personal(host);
    const b = await readChecked(req, body({ source: given('source'), library: given('library'), on: z.boolean().optional(), edits: z.boolean().optional() }));
    const source = sourceOf(host, b.source);
    try {
      if (b.on !== undefined) await refs(host).setOn(source.id, b.library, b.on);
      if (b.edits !== undefined) await refs(host).setEdits(source.id, b.library, b.edits);
    } catch (e) {
      throw new HttpError(400, (e as Error).message);
    }
    send(res, 200, { ok: true });
  }),

  route('POST', '/api/references/update', async ({ host, req, res }) => {
    personal(host);
    const b = await readChecked(req, body({ source: z.string().optional() }));
    const sources = b.source ? [sourceOf(host, b.source)] : [...host.referenceSources.values()];
    const libs = await refs(host).onOpened(sources);
    if (!libs.length) throw new HttpError(409, await whyNone(host));
    await Promise.all(libs.map((l) => refs(host).refresh(l.source, l.lib, l.info.id, { now: true })));
    const problems = libs.map((l) => refs(host).problem(l.source.id, l.info.id)).filter((p): p is string => !!p);
    if (problems.length) throw new HttpError(502, [...new Set(problems)].join(' '));
    send(res, 200, { libraries: libs.map((l) => ({ source: l.source.id, library: l.info.id, updated: l.lib.updated(), size: l.lib.size() })) });
  }),

  route('GET', '/api/references/search', async ({ host, res, q }) => {
    const libs = host.options.managePerson ? await refs(host).onOpened(host.referenceSources.values()) : [];
    if (!libs.length) return send(res, 200, { items: [], reason: await whyNone(host) });
    // Each brought up to date in the background (begun if never made, again once stale): what is searched is the
    // copies there are, so one library still being copied (many, the first time, for a key reaching many groups)
    // keeps none of the others from @.
    for (const l of libs) void refs(host).refresh(l.source, l.lib, l.info.id, { background: true });
    // What the bibliography the document cites from has already is offered as its own entry, not again.
    const file = q.get('file');
    let entries: ReturnType<typeof readEntries> = [];
    if (file) {
      try {
        entries = readEntries(await textOf(host, bibliographyPath(host, file)), file);
      } catch { /* not one to read: nothing is left out */ }
    }
    const cited = new Map<string, Map<string, string>>();
    for (const l of libs) if (!cited.has(l.source.id)) cited.set(l.source.id, citedFrom(entries, l.source.id));
    const limit = Math.min(50, Math.max(1, Number(q.get('limit')) || 8));
    const several = libs.length > 1;
    const found = await Promise.all(libs.map(async (l) => {
      const leftOut = cited.get(l.source.id)!;
      const items = await l.lib.search(q.get('q') ?? '', limit + leftOut.size);
      return items.filter((i) => !leftOut.has(i.id)).map((i) => ({ ...summary(i), ...(several ? { library: l.info.name } : {}) }));
    }));
    const labels = [...new Set(libs.map((l) => l.source.label))];
    send(res, 200, { label: labels.join(', '), items: inTurns(found).slice(0, limit) });
  }),

  route('POST', '/api/references/cite', async ({ host, req, res }) => {
    const b = await readChecked(req, body({ item: given('item'), file: z.string().catch(''), by: opaque }));
    const libs = host.options.managePerson ? await refs(host).onOpened(host.referenceSources.values()) : [];
    if (!libs.length) throw new HttpError(409, await whyNone(host));
    // The item, from whichever library switched on has it (its id is its address, the same in no two).
    let found: { item: ReferenceItem; source: ReferenceSource } | null = null;
    for (const l of libs) {
      const item = await l.lib.item(b.item);
      if (item) {
        found = { item, source: l.source };
        break;
      }
    }
    if (!found) throw new HttpError(404, 'None of your libraries switched on has that item.');
    const { item, source } = found;
    const path = bibliographyPath(host, b.file || DEFAULT_BIBLIOGRAPHY);
    if (host.peers && !(await host.peers.access(path)).canWrite) throw new NotAllowed(`You may not change ${path}`);
    const by = personOf(b.by);
    const coAuthors = by && by.email ? [by] : [];
    const abs = host.resolvePath(path);
    const message = (key: string) => `Cite ${key} from ${source.label}`;
    let key = '';
    let commit: string | null;
    if (existsSync(abs)) {
      commit = await host.serial(async () => {
        await host.requireWritable();
        let added = false;
        try {
          await host.changeText(path, (text) => {
            const r = withItem(readEntries(text, path), item, source.id);
            key = r.key;
            added = r.added;
            return r.added ? entriesText(r.entries) : text;
          });
        } catch (e) {
          if (e instanceof HttpError) throw e;
          throw new HttpError(409, (e as Error).message);
        }
        return added ? host.commitPaths([path], message(key), coAuthors) : null;
      });
    } else {
      // Made in a folder fewer read: into their space, never onto the workspace's own branch (0069).
      const space = host.peers ? await host.peers.spaceForNew(path) : null;
      const r = withItem([], item, source.id);
      key = r.key;
      commit = await host.serial(async () => {
        await host.requireWritable();
        return host.makeFiles([{ path, abs, data: entriesText(r.entries) }], () => (space ? host.commitIntoSpace(space, [path], message(key), coAuthors) : host.commitPaths([path], message(key), coAuthors)));
      });
    }
    send(res, 200, { key, file: path, entry: { ...summary(item), key }, commit });
  }),

  // ── Browsing (step 2): a library's collections, a page of its items, one item, and what the workspace cites

  route('GET', '/api/references/collections', async ({ host, res, q }) => {
    const l = await onLibrary(host, q.get('source'), q.get('library'));
    void refs(host).refresh(l.source, l.lib, l.info.id, { background: true });
    const collections = l.lib.collections ? await l.lib.collections() : [];
    send(res, 200, { collections, updated: l.lib.updated(), size: l.lib.size(), problem: refs(host).problem(l.source.id, l.info.id) });
  }),

  route('GET', '/api/references/items', async ({ host, res, q }) => {
    const l = await onLibrary(host, q.get('source'), q.get('library'));
    const asked = q.get('sort');
    const sort = asked === 'year' || asked === 'title' || asked === 'added' ? asked : 'author';
    const start = Math.max(0, Number(q.get('start')) || 0);
    const limit = Math.min(200, Math.max(1, Number(q.get('limit')) || 50));
    const text = q.get('q') ?? '';
    let page: { total: number; items: ReferenceItem[] };
    if (l.lib.items) page = await l.lib.items({ collection: q.get('collection') || null, text, sort, start, limit });
    else {
      // A source written before browsing: its search, as far as it goes.
      const all = await l.lib.search(text, start + limit);
      page = { total: all.length, items: all.slice(start) };
    }
    const cited = new Map((await citedIn(host)).filter((c) => c.source === l.source.id).map((c) => [c.id, c.key]));
    send(res, 200, { total: page.total, items: page.items.map((i) => listed(i, cited)) });
  }),

  route('GET', '/api/references/item', async ({ host, res, q }) => {
    personal(host);
    const libs = await refs(host).onOpened(host.referenceSources.values());
    const found = await findItem(libs, q.get('id') ?? '');
    if (!found) throw new HttpError(404, 'None of your libraries switched on has that item.');
    const { item, source, library } = found;
    const lib = libs.find((l) => l.source.id === source.id && l.info.id === library.id)!.lib;
    const names = new Map((lib.collections ? await lib.collections() : []).map((c) => [c.id, c.name]));
    const cited = (await citedIn(host)).filter((c) => c.source === source.id && c.id === item.id);
    send(res, 200, {
      ...summary(item),
      source: { id: source.id, label: source.label },
      library: { id: library.id, name: library.name },
      // Your own library, on your own computer, to you: the whole of it (the abstract too), not what citing writes.
      csl: item.csl,
      kind: item.kind ?? null,
      added: item.added ?? null,
      notes: item.notes ?? 0,
      attachments: item.attachments ?? 0,
      openIn: item.openIn ?? null,
      collections: (item.collections ?? []).map((id) => names.get(id)).filter((n): n is string => !!n),
      cited: cited.map((c) => ({ file: c.file, key: c.key, changed: !sameEntry(c.entry, citedEntry(item, source.id, c.key)) })),
      files: item.files ?? [],
    });
  }),

  // One of an item's files kept at its source (0179: a PDF shown): fetched once and kept on this computer. As the
  // workspace's own files are given (`/api/raw`): its type, never sniffed, nothing in it run, and only a download
  // where its type is not one the page shows. Given as it comes from the source (0185), its size said where the
  // source says it, so the page can show how far it has come.
  route('GET', '/api/references/file', async ({ host, res, q }) => {
    personal(host);
    const libs = await refs(host).onOpened(host.referenceSources.values());
    const found = await findItem(libs, q.get('item') ?? '');
    if (!found) throw new HttpError(404, 'None of your libraries switched on has that item.');
    const lib = libs.find((l) => l.source.id === found.source.id && l.info.id === found.library.id)!.lib;
    const key = q.get('key') ?? '';
    let f: { type: string; name: string | null; size: number | null; body: AsyncIterable<Uint8Array> | Iterable<Uint8Array> } | null;
    try {
      if (lib.fileStream) f = await lib.fileStream(found.item.id, key);
      else {
        const whole = lib.file ? await lib.file(found.item.id, key) : null;
        f = whole && { type: whole.type, name: whole.name, size: whole.bytes.length, body: [whole.bytes] };
      }
    } catch (e) {
      throw new HttpError(502, (e as Error).message);
    }
    if (!f) throw new HttpError(404, 'That item has no such file kept at its library.');
    const shown = /^(application\/pdf|image\/(png|jpeg|gif|webp|avif)|text\/plain)$/.test(f.type);
    res.writeHead(200, {
      'content-type': shown ? f.type : 'application/octet-stream',
      ...(f.size !== null ? { 'content-length': String(f.size) } : {}),
      'x-content-type-options': 'nosniff',
      'cache-control': 'no-store',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:",
      ...(shown ? {} : { 'content-disposition': `attachment${f.name ? `; filename*=UTF-8''${encodeURIComponent(f.name)}` : ''}` }),
    });
    // The page gone (its tab closed) stops the fetch; the source failing midway ends the answer short, which the
    // page takes for a failure.
    try {
      await pipeline(Readable.from(f.body, { objectMode: false }), res);
    } catch (e) {
      if (!res.destroyed) res.destroy(e as Error);
    }
  }),

  route('GET', '/api/references/cited', async ({ host, res }) => {
    const libs = host.options.managePerson ? await refs(host).onOpened(host.referenceSources.values()) : [];
    const out = [];
    for (const c of await citedIn(host)) {
      const found = libs.length ? await findItem(libs, c.id, c.source) : null;
      out.push({
        file: c.file, key: c.key, source: c.source, id: c.id, title: String(c.entry.title ?? ''),
        // Whether Zotero's item says other than the entry: null where none of your libraries switched on has it.
        changed: found ? !sameEntry(c.entry, citedEntry(found.item, c.source, c.key)) : null,
      });
    }
    send(res, 200, { cited: out });
  }),

  route('POST', '/api/references/cited/update', async ({ host, req, res }) => {
    personal(host);
    const b = await readChecked(req, body({ entries: z.array(z.object({ file: z.string(), key: z.string() })).optional(), by: opaque }));
    const libs = await refs(host).onOpened(host.referenceSources.values());
    const chosen = b.entries ? new Set(b.entries.map((e) => `${e.file}\0${e.key}`)) : null;
    // Each entry asked for (else every one) whose item says other than it now: by file.
    const byFile = new Map<string, Map<string, CslItem>>();
    for (const c of await citedIn(host)) {
      if (chosen && !chosen.has(`${c.file}\0${c.key}`)) continue;
      const found = await findItem(libs, c.id, c.source);
      if (!found) continue;
      const fresh = citedEntry(found.item, c.source, c.key);
      if (sameEntry(c.entry, fresh)) continue;
      if (!byFile.has(c.file)) byFile.set(c.file, new Map());
      byFile.get(c.file)!.set(c.key, fresh);
    }
    const by = personOf(b.by);
    const coAuthors = by && by.email ? [by] : [];
    let updated = 0;
    const commits: string[] = [];
    for (const [file, fresh] of byFile) {
      const path = bibliographyPath(host, file);
      if (host.peers && !(await host.peers.access(path)).canWrite) throw new NotAllowed(`You may not change ${path}`);
      const labels = new Set<string>();
      const commit = await host.serial(async () => {
        await host.requireWritable();
        let n = 0;
        await host.changeText(path, (text) => {
          const next = readEntries(text, path).map((e) => {
            const f = typeof e.id === 'string' ? fresh.get(e.id) : undefined;
            if (!f) return e;
            n++;
            labels.add(Object.keys(f.custom as object)[0] ?? '');
            return f;
          });
          return n ? entriesText(next) : text;
        });
        updated += n;
        const from = [...labels].map((s) => host.referenceSources.get(s)?.label ?? s).join(', ');
        return n ? host.commitPaths([path], `Update ${n === 1 ? 'an entry' : `${n} entries`} from ${from}`, coAuthors) : null;
      });
      if (commit) commits.push(commit);
    }
    send(res, 200, { updated, commits });
  }),

  // ── Notes (step 3): an item's notes read, and one copied into the workspace as a document of its own

  route('GET', '/api/references/notes', async ({ host, res, q }) => {
    personal(host);
    const libs = await refs(host).onOpened(host.referenceSources.values());
    // A library's notes on their own (no item's), by the library.
    if (!q.get('item')) {
      const l = libs.find((x) => x.source.id === q.get('source') && x.info.id === q.get('library'));
      if (!l) throw new HttpError(404, 'That library is not one of yours switched on.');
      return send(res, 200, { notes: l.lib.notes ? await l.lib.notes(null) : [], read: l.info.notes });
    }
    const found = await findItem(libs, q.get('item') ?? '');
    if (!found) throw new HttpError(404, 'None of your libraries switched on has that item.');
    const lib = libs.find((l) => l.source.id === found.source.id && l.info.id === found.library.id)!;
    const notes = lib.lib.notes ? await lib.lib.notes(found.item.id) : [];
    send(res, 200, { notes, read: lib.info.notes });
  }),

  route('GET', '/api/references/note', async ({ host, res, q }) => {
    personal(host);
    const libs = await refs(host).onOpened(host.referenceSources.values());
    // Its citations by the keys the workspace cites them by; else the items' own; else as the text Zotero shows.
    const cited = new Map((await citedIn(host)).map((c) => [c.id, c.key]));
    const own = new Map<string, string | null>();
    const keyOf = (uri: string) => cited.get(uri) ?? own.get(uri) ?? null;
    for (const l of libs) {
      const first = await l.lib.note?.(q.get('id') ?? '', () => null);
      if (!first) continue;
      for (const uri of first.cites) if (!cited.has(uri)) own.set(uri, (await findItem(libs, uri))?.item.citationKey ?? null);
      const read = (await l.lib.note!(first.note.id, keyOf))!;
      return send(res, 200, { ...read, source: { id: l.source.id, label: l.source.label }, library: { id: l.info.id, name: l.info.name } });
    }
    throw new HttpError(404, 'None of your libraries switched on has that note.');
  }),

  route('POST', '/api/references/note/new', async ({ host, req, res }) => {
    personal(host);
    const b = await readChecked(req, body({ item: given('item'), file: given('file'), by: opaque }));
    const libs = await refs(host).onOpened(host.referenceSources.values());
    const found = await findItem(libs, b.item);
    if (!found) throw new HttpError(404, 'None of your libraries switched on has that item.');
    const l = libs.find((x) => x.source.id === found.source.id && x.info.id === found.library.id)!;
    if (!l.lib.addNote) throw new HttpError(409, `${l.source.label} cannot be given notes here.`);
    if (!l.info.write) throw new HttpError(403, `Your ${l.source.label} key may not add notes to ${l.info.name}. Give it write access in ${l.source.label}’s settings, then add it again under Settings › Components › Reference libraries.`);
    const path = host.relPath(b.file);
    if (!/\.(md|markdown)$/i.test(path)) throw new HttpError(400, 'A note is made from a Markdown document.');
    const text = await textOf(host, path);
    if (text === null) throw new HttpError(404, `${path} is not there.`);
    // Its title is the note's first line, as Zotero names notes; its header is not part of the note.
    const title = pandocTitle.read(text);
    const bodyText = text.replace(/^---\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/, '').replace(/^\s*\n/, '');
    const markdown = `${title ? `# ${title}\n\n` : ''}${bodyText}`;
    // Its citations by the keys the workspace's bibliographies give them, each item's data with it, for Zotero to show.
    const cited = await citedIn(host);
    const byKey = new Map<string, Cited>();
    for (const c of cited) if (c.source === l.source.id && !byKey.has(c.key)) byKey.set(c.key, c);
    const data = new Map<string, CslItem>();
    for (const c of byKey.values()) {
      if (!markdown.includes(`@${c.key}`) && !markdown.includes(`@{${c.key}}`)) continue;
      const f = await findItem(libs, c.id, c.source);
      data.set(c.id, f?.item.csl ?? c.entry);
    }
    const r = await l.lib.addNote(found.item.id, markdown, { uriOf: (key) => byKey.get(key)?.id ?? null, itemData: (uri) => data.get(uri) });
    if ('cannot' in r) throw new HttpError(422, `Not sent to ${l.source.label}: the document holds what a note cannot: ${r.cannot.join('; ')}.`);
    // The document linked to the note made from it: the two kept in step, and the Library opens it rather than a copy.
    const by = personOf(b.by);
    const linked = !host.peers || (await host.peers.access(path)).canWrite;
    if (linked) {
      const me = await host.personId();
      await host.serial(async () => {
        await host.requireWritable();
        if (!(await host.setHeader(path, { ...writingFields({ [LINK_FIELD]: r.note.id }), ...UNLINKED, ...linkerFields(me, by) }))) return null;
        return host.commitPaths([path], `Link ${path} to a new note in ${l.source.label}`, by && by.email ? [by] : []);
      });
      const keys = new Map((await citedIn(host)).map((c) => [c.id, c.key]));
      const read = await l.lib.note?.(r.note.id, (uri) => keys.get(uri) ?? null);
      await keepLink(host, r.note.id, { version: read?.note.version ?? r.note.version, base: read?.markdown ?? markdown, titled: !!title, ...(by?.email ? { by: { name: by.name, email: by.email } } : {}) });
    }
    send(res, 200, { note: r.note, linked: linked ? path : null });
  }),

  route('POST', '/api/references/note/copy', async ({ host, req, res }) => {
    personal(host);
    const b = await readChecked(req, body({ id: given('id'), folder: z.string().catch(''), by: opaque }));
    const libs = await refs(host).onOpened(host.referenceSources.values());
    let found: { l: (typeof libs)[number]; cites: string[] } | null = null;
    for (const l of libs) {
      const r = await l.lib.note?.(b.id, () => null);
      if (r) {
        found = { l, cites: r.cites };
        break;
      }
    }
    if (!found) throw new HttpError(404, 'None of your libraries switched on has that note.');
    const { l } = found;
    const folder = b.folder.trim() ? `${host.relPath(b.folder.replace(/\/+$/, ''))}/` : '';
    // What it cites, put in the bibliography as citing does: its citations are then the workspace's own.
    const items: NonNullable<Awaited<ReturnType<typeof findItem>>>[] = [];
    for (const uri of found.cites) {
      const f = await findItem(libs, uri);
      if (f) items.push(f);
    }
    const bib = bibliographyPath(host, DEFAULT_BIBLIOGRAPHY);
    const by = personOf(b.by);
    const coAuthors = by && by.email ? [by] : [];
    for (const p of items.length ? [bib] : []) if (host.peers && !(await host.peers.access(p)).canWrite) throw new NotAllowed(`You may not change ${p}`);
    const keys = new Map<string, string>();
    // Its path, and its images beside it (fetched and committed first: they queue their own writing).
    const first = (await l.lib.note!(b.id, () => null))!;
    const title = first.note.title || 'Note';
    const path = pathForTitle(title, '.md', folder, await host.listFiles());
    if (host.peers && !(await host.peers.access(path)).canWrite) throw new NotAllowed(`You may not add ${path}`);
    const imageSrc = first.images?.length ? await bringImages(host, l, b.id, path, first.images, by?.email ? { name: by.name, email: by.email } : undefined) : undefined;
    const result = await host.serial(async () => {
      await host.requireWritable();
      const add = (entries: CslItem[]) => {
        let next = entries;
        for (const f of items) {
          const r = withItem(next, f.item, f.source.id);
          next = r.entries;
          keys.set(f.item.id, r.key);
        }
        return next;
      };
      const files: { path: string; abs: string; data: string }[] = [];
      let bibChanged = false;
      if (items.length) {
        if (existsSync(host.resolvePath(bib))) {
          try {
            await host.changeText(bib, (text) => {
              const before = readEntries(text, bib);
              const next = add(before);
              bibChanged = next.length !== before.length;
              return bibChanged ? entriesText(next) : text;
            });
          } catch (e) {
            if (e instanceof HttpError) throw e;
            throw new HttpError(409, (e as Error).message);
          }
        } else files.push({ path: bib, abs: host.resolvePath(bib), data: entriesText(add([])) });
      }
      const read = (await l.lib.note!(b.id, (uri) => keys.get(uri) ?? null, imageSrc ? { imageSrc } : {}))!;
      // The note's first line is the document's title, in its header, as a document's is: not twice.
      const body = read.markdown.replace(new RegExp(`^#{1,6} ${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\n+`), '');
      // The workspace's own bibliography is read with every document (0195): the header need not name it.
      const header = `---\ntitle: ${JSON.stringify(title)}\n---\n\n`;
      files.push({ path, abs: host.resolvePath(path), data: header + body });
      const space = host.peers ? await host.peers.spaceForNew(path) : null;
      const message = `Copy a note from ${l.source.label}: ${title}`;
      const commit = await host.makeFiles(files, async () => {
        if (!space) return host.commitPaths([...files.map((f) => f.path), ...(bibChanged ? [bib] : [])], message, coAuthors);
        if (bibChanged || files.some((f) => f.path === bib)) await host.commitPaths([bib], `Cite what a note from ${l.source.label} cites`, coAuthors);
        return host.commitIntoSpace(space, [path], message, coAuthors);
      });
      return { path, commit, lost: read.lost };
    });
    send(res, 200, result);
  }),
];
