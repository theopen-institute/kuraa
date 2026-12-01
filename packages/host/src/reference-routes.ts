// The HTTP routes for reference libraries (decision 0177; references.ts keeps
// them), added to http.ts's table. A credential is its person's, and so is what
// they cite from (every library their key reaches, less those they switch off),
// so connecting one, and using it, is only where the host manages its person
// (managePerson: a hub on this computer, 0047), as their identity is: on a host
// open to the network, nobody uses its owner's key.
//
// What is the person's stays here: their key, and which libraries are on. What is
// done with the libraries (searching, citing, browsing, reading notes) is the
// Library feature's (0196, step 10: @kuraa/library's references.ts), given them as
// the core's `references` service (referencesService, below).
//
//   GET    /api/references           the sources, whose key each has (never the key), its libraries, which are on
//   POST   /api/references/key       { source, key }: checked with the source and kept on this computer
//   DELETE /api/references/key       ?source=: removed, with the copies kept with it
//   POST   /api/references/library   { source, library, on }: a library switched on or off
//   POST   /api/references/update    { source? }: the libraries switched on brought up to date now
//
// Notes made from documents, and copied into the workspace (step 3), here until the
// links between notes and documents go to the Library too (0196, step 10, part 3):
//
//   POST   /api/references/note/new      { item, file, by }: a new note on an item, made from a document
//                                        (it only adds; refused, saying why, where a note cannot hold it)
//   POST   /api/references/note/copy     { id, folder, by }: made a document of its own (a copy, not
//                                        linked), what it cites put in the bibliography first
import { existsSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { z } from 'zod';
import { readWorkspaceFile, type CslItem } from '@kuraa/run-kit';
import { NOT_HERE, refs, whyNone } from './references-service.js';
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
import { DEFAULT_BIBLIOGRAPHY, entriesText, readEntries, withItem } from './references.js';

const route = (method: Route['method'], path: string, handle: (c: Context) => Promise<void>): Route => ({ method, path, handle });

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

/**
 * The core's `references` service (0196 §5, step 10): the person's libraries switched on, with their own key, for the
 * Library feature, which cites, browses and reads notes with them. Given only where the host manages its person.
 */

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

/** An item from whichever library switched on has it. */
export async function findItem(libs: Awaited<ReturnType<ReturnType<typeof refs>['onOpened']>>, id: string, source?: string) {
  for (const l of libs) {
    if (source && l.source.id !== source) continue;
    const item = await l.lib.item(id);
    if (item) return { item, source: l.source, library: l.info };
  }
  return null;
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
