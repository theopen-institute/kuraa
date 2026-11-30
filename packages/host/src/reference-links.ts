// Documents linked to notes in a reference library (decision 0177, step 3):
// a Markdown document whose header names a note (`zotero-note: <address>`),
// kept in step with it both ways. The note's text is the document's: its first
// heading the document's title (where it begins with one), the rest its body;
// the header is the document's alone.
//
// - Linked from a note (the Library's Link into the workspace), only where the
//   note goes to a document and back unchanged (the source says why not); or a
//   document linked to the note made from it (New note from this document).
// - Kept in step by this computer, which keeps for each link the note's version
//   and text last in step (`references/links/`, beside the person's key): every
//   minute while the host runs, and when asked.
// - A change in the note is merged into the document by the format's own
//   three-way merge against the text last in step, written as an outside change
//   (an open room is told), and committed as *From Zotero*. A committed change in
//   the document is sent back only if the note is still at the version last in
//   step (the source's precondition: 412 otherwise, merged at the next round).
// - Nothing that cannot reach the note the same is sent (a footnote, say): the
//   link says why, and changes from the note still come in. A conflict is
//   never sent: once it is resolved, the text goes.
// - Nothing is deleted: unlinking takes the field out of the header; the note
//   stays in the library, the document in the workspace.
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { mkdir, readFile, stat } from 'node:fs/promises';
import { z } from 'zod';
import { pandocMarkdown, pandocTitle, withHeaderFields } from '@kuraa/format-pandoc';
import { pathForTitle, relativeTarget } from '@kuraa/kernel';
import type { CslItem } from '@kuraa/run-kit';
import type { Context, Route } from './http.js';
import { readChecked, send } from './http.js';
import { body, given, opaque, personOf } from './input.js';
import { HttpError, NotAllowed } from './errors.js';
import type { Host } from './host.js';
import { writePrivate } from './keys.js';
import { personFile } from './peers/person.js';
import { DEFAULT_BIBLIOGRAPHY, entriesText, readEntries, withItem } from './references.js';
import { bibliographyPath, citedIn, findItem, personal, refs, textOf } from './reference-routes.js';

/** The header field naming the note a document is linked to. */
export const LINK_FIELD = 'zotero-note';
/** How often links are kept in step while the host runs. */
export const LINK_SYNC_MS = 60_000;

const route = (method: Route['method'], path: string, handle: (c: Context) => Promise<void>): Route => ({ method, path, handle });

// ---------------------------------------------------------------------------
// The document's text and the note's

const HEADER = /^---\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/;

/** A document's header (as written) and body. */
function splitDoc(text: string): { header: string; body: string } {
  const m = HEADER.exec(text);
  return { header: m ? m[0] : '', body: (m ? text.slice(m[0].length) : text).replace(/^\s*\n/, '') };
}

/** The note a document says: its title as the first heading (where the link began with one), then its body. */
export function noteOfDoc(text: string, titled: boolean): string {
  const title = pandocTitle.read(text);
  const { body } = splitDoc(text);
  return titled && title ? `# ${title}\n\n${body}` : body;
}

/** A note's text as a document's: its first heading the title (where it begins with one), the rest the body. */
export function docOfNote(note: string): { title: string | null; body: string; titled: boolean } {
  const m = /^# (.+)\n(?:\n|$)/.exec(note);
  return m ? { title: m[1]!.trim(), body: note.slice(m[0].length), titled: true } : { title: null, body: note, titled: false };
}

/** The document with this body (and title, where given), its header otherwise as it was. */
function withBody(text: string, body: string, title: string | null): string {
  const { header } = splitDoc(text);
  const next = header ? `${header}\n${body}` : body;
  return title !== null && title !== pandocTitle.read(text) ? withHeaderFields(next, { title }) : next;
}

/** The note a document's header names, if it names one. */
function linkOf(text: string): string | null {
  const m = HEADER.exec(text);
  return m ? new RegExp(`^${LINK_FIELD}:[ \\t]*["']?(\\S+?)["']?[ \\t]*$`, 'm').exec(m[0])?.[1] ?? null : null;
}

// ---------------------------------------------------------------------------
// What this computer keeps of each link: the note's version and text last in step

interface LinkState {
  version: number;
  /** The note as Markdown, as it was at `version`: what both sides are merged against. */
  base: string;
  /** Whether the note begins with its title (a heading), which is the document's title. */
  titled: boolean;
  /** Who linked it: credited with what comes from the note. */
  by?: { name: string; email: string };
}

const storeFile = (host: Host) => join(dirname(personFile()), 'references', 'links', `${createHash('sha256').update(host.dir).digest('hex').slice(0, 24)}.json`);

async function readStore(host: Host): Promise<Record<string, LinkState>> {
  try {
    const v = JSON.parse(await readFile(storeFile(host), 'utf8')) as { links?: Record<string, LinkState> };
    return v.links ?? {};
  } catch {
    return {};
  }
}

async function writeStore(host: Host, links: Record<string, LinkState>): Promise<void> {
  await mkdir(dirname(storeFile(host)), { recursive: true });
  await writePrivate(storeFile(host), JSON.stringify({ links }));
}

// ---------------------------------------------------------------------------
// How each link stands, as last kept in step

export interface LinkStatus {
  path: string;
  note: string;
  /**
   * in-step: the same both sides; not-sent: the document holds what the note cannot (why), or the key may not write;
   * conflict: both changed the same part, to be resolved in the document; elsewhere: kept in step by another computer;
   * gone: the note is not in the libraries switched on; problem: the last try failed (why); waiting: not yet tried.
   */
  state: 'in-step' | 'not-sent' | 'conflict' | 'elsewhere' | 'gone' | 'problem' | 'waiting';
  why?: string[];
  at?: string;
}

const statuses = new WeakMap<Host, Map<string, LinkStatus>>();
const said = (host: Host, s: LinkStatus) => {
  if (!statuses.has(host)) statuses.set(host, new Map());
  statuses.get(host)!.set(s.note, { ...s, at: new Date().toISOString() });
};

/** The workspace's documents linked to notes: each one's path and the note it names, read again only when it changes. */
const linkCache = new Map<string, { stamp: string; note: string | null }>();
async function linkedDocs(host: Host): Promise<{ path: string; note: string }[]> {
  const out: { path: string; note: string }[] = [];
  for (const path of await host.listFiles()) {
    if (!/\.(md|markdown)$/i.test(path) || /^(\.kuraa|\.git)\//.test(path)) continue;
    let st;
    try {
      st = await stat(host.resolvePath(path));
    } catch {
      continue;
    }
    const key = `${host.dir}\0${path}`;
    const stamp = `${st.size}:${st.mtimeMs}`;
    let have = linkCache.get(key);
    if (have?.stamp !== stamp) {
      const text = await textOf(host, path).catch(() => null);
      linkCache.set(key, (have = { stamp, note: text ? linkOf(text) : null }));
    }
    if (have.note) out.push({ path, note: have.note });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Keeping them in step

type Libs = Awaited<ReturnType<ReturnType<typeof refs>['onOpened']>>;

/**
 * What a note cites, by the keys the workspace has: items not yet cited put in the bibliography first (as citing
 * does), and named in the document's header where it does not name it. Returns the keys, by the items' addresses.
 */
async function citeAll(host: Host, libs: Libs, uris: string[], doc: string | null, by: { name: string; email: string } | undefined): Promise<Map<string, string>> {
  const keys = new Map<string, string>();
  for (const c of await citedIn(host)) if (!keys.has(c.id)) keys.set(c.id, c.key);
  const missing = uris.filter((u) => !keys.has(u));
  const items: NonNullable<Awaited<ReturnType<typeof findItem>>>[] = [];
  for (const uri of missing) {
    const f = await findItem(libs, uri);
    if (f) items.push(f);
  }
  if (!items.length) return keys;
  const bib = bibliographyPath(host, DEFAULT_BIBLIOGRAPHY);
  if (host.peers && !(await host.peers.access(bib)).canWrite) return keys;
  await host.serial(async () => {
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
    const paths = [bib];
    if (await textOf(host, bib) !== null) await host.changeText(bib, (text) => entriesText(add(readEntries(text, bib))));
    else await host.makeFiles([{ path: bib, abs: host.resolvePath(bib), data: entriesText(add([])) }], async () => undefined);
    // The document names the bibliography, where it did not.
    if (doc) {
      const rel = relativeTarget(doc, bib);
      await host.changeText(doc, (text) => {
        const m = HEADER.exec(text);
        if (m && new RegExp(`^bibliography:.*${rel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'm').test(m[0])) return text;
        return m && /^bibliography:/m.test(m[0]) ? text : withHeaderFields(text, { bibliography: rel });
      });
      paths.push(doc);
    }
    return host.commitPaths(paths, 'Cite what a linked note cites', by?.email ? [{ ...by, color: '' }] : []);
  });
  return keys;
}

/** The note, read with the workspace's keys for what it cites (citing what is not yet cited), from whichever library has it. */
async function readNote(host: Host, libs: Libs, uri: string, doc: string | null, by?: { name: string; email: string }) {
  for (const l of libs) {
    const first = await l.lib.note?.(uri, () => null);
    if (!first) continue;
    const keys = await citeAll(host, libs, first.cites, doc, by);
    const read = (await l.lib.note!(uri, (u) => keys.get(u) ?? null))!;
    return { l, read, keys };
  }
  return null;
}

/** The writing a source is given: the document's citations by address, each with its item's data. */
async function writingFor(host: Host, libs: Libs, markdown: string) {
  const byKey = new Map<string, string>();
  for (const c of await citedIn(host)) if (!byKey.has(c.key)) byKey.set(c.key, c.id);
  const data = new Map<string, CslItem>();
  for (const [key, uri] of byKey) {
    if (!markdown.includes(`@${key}`) && !markdown.includes(`@{${key}}`)) continue;
    const f = await findItem(libs, uri);
    if (f) data.set(uri, f.item.csl);
  }
  return { uriOf: (key: string) => byKey.get(key) ?? null, itemData: (uri: string) => data.get(uri) };
}

/** One link kept in step: the note's change merged in, the document's sent back. */
async function syncOne(host: Host, libs: Libs, path: string, uri: string, store: Record<string, LinkState>): Promise<void> {
  const state = store[uri];
  if (!state) return said(host, { path, note: uri, state: 'elsewhere', why: ['It is kept in step from the computer it was linked on.'] });
  const found = await readNote(host, libs, uri, path, state.by);
  if (!found) return said(host, { path, note: uri, state: 'gone', why: ['The note is not in your libraries switched on (deleted or trashed in Zotero, or its library switched off): nothing is kept in step.'] });
  const { l, read } = found;
  // Only what is committed is sent: what is being typed goes once it is.
  let committed: string;
  try {
    committed = await host.git.out(['show', `HEAD:${path}`]);
  } catch {
    return said(host, { path, note: uri, state: 'waiting', why: ['Not yet committed.'] });
  }
  // Each text ending in one line break, as files are written (git's answer drops it), so only what differs differs.
  const ending = (s: string) => `${s.replace(/\s+$/, '')}\n`;
  const ours = ending(noteOfDoc(committed, state.titled));
  let now = ours;
  if (read.note.version !== state.version) {
    const theirs = ending(read.markdown);
    const merged = pandocMarkdown.merge!(ending(state.base), ours, theirs, [{ by: 'Kuraa' }, { by: l.source.label }]);
    if (merged.text !== ours) {
      const { title, body } = state.titled ? docOfNote(merged.text) : { title: null, body: merged.text };
      const by = state.by?.email ? [{ ...state.by, color: '' }] : [];
      await host.serial(async () => {
        await host.requireWritable();
        await host.changeText(path, (text) => withBody(text, body, title));
        return host.commitPaths([path], `From ${l.source.label}: ${pandocTitle.read(committed) ?? path}`, by);
      });
    }
    state.version = read.note.version;
    state.base = theirs;
    if (merged.conflicts) return said(host, { path, note: uri, state: 'conflict', why: ['Changed on both sides in the same place: resolve it in the document, and it is sent.'] });
    now = merged.text;
  }
  if (ending(now) === ending(state.base)) return said(host, { path, note: uri, state: 'in-step' });
  if (!l.info.write) return said(host, { path, note: uri, state: 'not-sent', why: [`Your ${l.source.label} key may not change ${l.info.name}.`] });
  if (!l.lib.updateNote) return said(host, { path, note: uri, state: 'not-sent', why: [`${l.source.label} cannot be written to here.`] });
  const r = await l.lib.updateNote(uri, now, state.version, await writingFor(host, libs, now));
  if ('cannot' in r) return said(host, { path, note: uri, state: 'not-sent', why: r.cannot.map((c) => `It holds ${c}, which a note cannot.`) });
  if ('changed' in r) return said(host, { path, note: uri, state: 'waiting', why: ['The note changed meanwhile: merged at the next round.'] });
  state.version = r.version;
  state.base = now;
  said(host, { path, note: uri, state: 'in-step' });
}

const running = new WeakMap<Host, Promise<void>>();

/** Every linked document kept in step, once (a round already going is waited for, not run twice). */
export function syncLinks(host: Host): Promise<void> {
  const going = running.get(host);
  if (going) return going;
  const run = (async () => {
    if (!host.options.managePerson || !host.referenceSources.size) return;
    const docs = await linkedDocs(host);
    if (!docs.length) return;
    const libs = await refs(host).onOpened(host.referenceSources.values());
    if (!libs.length) return;
    // The libraries brought up to date first, so each note is read as it is now.
    await Promise.all(libs.map((l) => refs(host).refresh(l.source, l.lib, l.info.id, { now: true })));
    const store = await readStore(host);
    for (const d of docs) {
      try {
        await syncOne(host, libs, d.path, d.note, store);
      } catch (e) {
        said(host, { path: d.path, note: d.note, state: 'problem', why: [(e as Error).message] });
        host.log(`could not keep ${d.path} in step with its note: ${(e as Error).message}`);
      }
    }
    await writeStore(host, store);
  })().finally(() => running.delete(host));
  running.set(host, run);
  return run;
}

/** A document linked to a note, with the note as it is now as the text both sides start from. */
export async function keepLink(host: Host, note: string, s: LinkState): Promise<void> {
  const store = await readStore(host);
  store[note] = s;
  await writeStore(host, store);
}

async function statusList(host: Host): Promise<LinkStatus[]> {
  const known = statuses.get(host) ?? new Map<string, LinkStatus>();
  const store = await readStore(host);
  return (await linkedDocs(host)).map((d) => {
    const s = known.get(d.note);
    if (s && s.path === d.path) return s;
    return { path: d.path, note: d.note, state: store[d.note] ? 'waiting' : 'elsewhere', ...(store[d.note] ? {} : { why: ['It is kept in step from the computer it was linked on.'] }) };
  });
}

// ---------------------------------------------------------------------------
// Routes
//
//   GET  /api/references/links          the workspace's linked documents, and how each stands
//   POST /api/references/links/sync     kept in step now: how each stands after
//   POST /api/references/links/unlink   { path, by }: the field taken out of its header (both stay)
//   POST /api/references/note/link      { id, folder, by }: a document made from the note, linked to it

export const referenceLinkRoutes: Route[] = [
  route('GET', '/api/references/links', async ({ host, res }) => {
    send(res, 200, { links: await statusList(host) });
  }),

  route('POST', '/api/references/links/sync', async ({ host, res }) => {
    personal(host);
    await syncLinks(host);
    send(res, 200, { links: await statusList(host) });
  }),

  route('POST', '/api/references/links/unlink', async ({ host, req, res }) => {
    const b = await readChecked(req, body({ path: given('path'), by: opaque }));
    const path = host.relPath(b.path);
    const text = await textOf(host, path);
    const note = text ? linkOf(text) : null;
    if (!note) throw new HttpError(404, `${path} is not linked to a note.`);
    if (host.peers && !(await host.peers.access(path)).canWrite) throw new NotAllowed(`You may not change ${path}`);
    const by = personOf(b.by);
    await host.serial(async () => {
      await host.requireWritable();
      if (!(await host.setHeader(path, { [LINK_FIELD]: null }))) return null;
      return host.commitPaths([path], `Unlink ${path} from its note`, by && by.email ? [by] : []);
    });
    const store = await readStore(host);
    delete store[note];
    await writeStore(host, store);
    statuses.get(host)?.delete(note);
    send(res, 200, { ok: true });
  }),

  route('POST', '/api/references/note/link', async ({ host, req, res }) => {
    personal(host);
    const b = await readChecked(req, body({ id: given('id'), folder: z.string().catch(''), by: opaque }));
    const by = personOf(b.by);
    const who = by?.email ? { name: by.name, email: by.email } : undefined;
    const already = (await linkedDocs(host)).find((d) => d.note === b.id);
    if (already) return send(res, 200, { path: already.path, already: true });
    const libs = await refs(host).onOpened(host.referenceSources.values());
    const folder = b.folder.trim() ? `${host.relPath(b.folder.replace(/\/+$/, ''))}/` : '';
    const found = await readNote(host, libs, b.id, null, who);
    if (!found) throw new HttpError(404, 'None of your libraries switched on has that note.');
    const { l, read, keys } = found;
    if (read.why?.length) throw new HttpError(409, `This note cannot be kept in step with a document: ${read.why.join('; ')}. Copy it into the workspace instead.`);
    const { title, body: text, titled } = docOfNote(read.markdown);
    const name = title ?? read.note.title ?? 'Note';
    const path = pathForTitle(name, '.md', folder, await host.listFiles());
    if (host.peers && !(await host.peers.access(path)).canWrite) throw new NotAllowed(`You may not add ${path}`);
    const cites = read.cites.some((u) => keys.has(u));
    const header = `---\ntitle: ${JSON.stringify(name)}\n${LINK_FIELD}: ${b.id}\n${cites ? `bibliography: ${relativeTarget(path, DEFAULT_BIBLIOGRAPHY)}\n` : ''}---\n\n`;
    const space = host.peers ? await host.peers.spaceForNew(path) : null;
    const coAuthors = who ? [{ ...who, color: '' }] : [];
    await host.serial(async () => {
      await host.requireWritable();
      return host.makeFiles([{ path, abs: host.resolvePath(path), data: header + text }], () => {
        const message = `Link a note from ${l.source.label}: ${name}`;
        return space ? host.commitIntoSpace(space, [path], message, coAuthors) : host.commitPaths([path], message, coAuthors);
      });
    });
    await keepLink(host, b.id, { version: read.note.version, base: read.markdown, titled, ...(who ? { by: who } : {}) });
    said(host, { path, note: b.id, state: 'in-step' });
    send(res, 200, { path });
  }),
];
