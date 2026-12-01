// Documents linked to notes in a reference library (decision 0177, step 3):
// a Markdown document whose header names a note (`zotero-note: <address>`),
// kept in step with it both ways. The note's text is the document's: its first
// heading the document's title (where it begins with one), the rest its body;
// the header is the document's alone.
//
// - Linked from a note (the Library's Link into the workspace), only where the
//   note goes to a document and back unchanged (the source says why not); or a
//   document linked to the note made from it (New note from this document).
// - Kept in step by the person who linked it (0191: its header names them,
//   `linked-by`), on the computer that keeps for the link the note's version and
//   text last in step (`references/links/`, beside the person's key): every
//   minute while the host runs, and when asked. Another person's Kuraa shows the
//   link and leaves it alone; what they change in the document goes to the note
//   when the linker's next keeps it in step.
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
import { mkdir, readFile, rm } from 'node:fs/promises';
import { z } from 'zod';
import { countConflicts, pandocMarkdown, pandocTitle, withHeaderFields } from '@kuraa/format-pandoc';
import { pathForTitle, relativeTarget } from '@kuraa/kernel';
import type { CslItem } from '@kuraa/run-kit';
import type { Context, Route } from './http.js';
import { readChecked, send } from './http.js';
import { body, given, opaque, personOf } from './input.js';
import { HttpError, NotAllowed } from './errors.js';
import type { Host } from './host.js';
import { writePrivate } from './keys.js';
import { personFile } from './peers/person.js';
import { DEFAULT_BIBLIOGRAPHY, entriesText, makeKey, readEntries, withItem } from './references.js';
import { bibliographyPath, citedIn, findItem, personal, refs, textOf } from './reference-routes.js';
import { addLinkKind, byView, linkedBy, linkerFields, linkerOf, othersLink, UNLINKED, whose, type Linker, type OutsideLinkView } from './outside-links.js';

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

/** Who the document's header says linked it, if it says. */
function linkerOfText(host: Host, path: string, text: string): Linker | null {
  return linkerOf(host.typeFor(path)?.header?.read(text) ?? null);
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
  /** The library the note is in, where known. */
  place?: string;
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
const said = (host: Host, s: LinkStatus) => saidOf(host, { ...s, place: s.place ?? statuses.get(host)?.get(s.note)?.place });
const saidOf = (host: Host, s: LinkStatus) => {
  if (!statuses.has(host)) statuses.set(host, new Map());
  statuses.get(host)!.set(s.note, { ...s, at: new Date().toISOString() });
};

/** Why a link this person may keep is not kept in step here: another computer keeps it. */
function elsewhereWhy(me: string | null, linker: Linker | null): string[] {
  return [whose(me, linker) === 'you'
    ? 'Kept in step from your other computer, where you linked it. Keep it in step here instead, and that one stops.'
    : 'It is kept in step from the computer it was linked on.'];
}

/** The workspace's documents linked to notes: each one's path, the note it names, and who linked it. */
async function linkedDocs(host: Host): Promise<{ path: string; note: string; by: Linker | null }[]> {
  return (await linkedBy(host, (f) => f === LINK_FIELD)).map((d) => ({ path: d.path, note: d.value, by: linkerOf(d.fields) }));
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
    const src = doc && first.images?.length ? await bringImages(host, l, uri, doc, first.images, by) : undefined;
    const read = (await l.lib.note!(uri, (u) => keys.get(u) ?? null, src ? { imageSrc: src } : {}))!;
    return { l, read, keys };
  }
  return null;
}

const IMAGE_EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg', 'image/avif': 'avif' };

/**
 * A note's images in the document's own folder (`<doc>.files/`, as the app keeps a document's images): each fetched
 * from the library where it is not there yet, and committed. Returns where the document shows each from, by its key.
 */
export async function bringImages(host: Host, l: Libs[number], uri: string, doc: string, images: string[], by?: { name: string; email: string }): Promise<(key: string) => string> {
  const folder = `${doc}.files/`;
  const have = new Map<string, string>();
  for (const p of await host.listFiles()) {
    if (!p.startsWith(folder)) continue;
    const name = p.slice(folder.length);
    const key = /^([A-Z0-9]{8})\.[a-z]+$/.exec(name)?.[1];
    if (key) have.set(key, p);
  }
  const made: { path: string; abs: string; data: Uint8Array }[] = [];
  for (const key of images) {
    if (have.has(key) || !l.lib.image) continue;
    try {
      const f = await l.lib.image(uri, key);
      const ext = f ? IMAGE_EXT[f.type] : undefined;
      if (!f || !ext) continue;
      const path = `${folder}${key}.${ext}`;
      made.push({ path, abs: host.resolvePath(path), data: f.bytes });
      have.set(key, path);
    } catch (e) {
      host.log(`could not bring an image of a note: ${(e as Error).message}`);
    }
  }
  if (made.length && (!host.peers || (await host.peers.access(made[0]!.path)).canWrite)) {
    await host.serial(async () => {
      await host.requireWritable();
      return host.makeFiles(made, () => host.commitPaths(made.map((m) => m.path), `Images of a note from ${l.source.label}`, by?.email ? [{ ...by, color: '' }] : []));
    });
  }
  return (key) => (have.has(key) ? relativeTarget(doc, have.get(key)!) : `attachment:${key}`);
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
async function syncOne(host: Host, libs: Libs, path: string, uri: string, linker: Linker | null, me: string | null, store: Record<string, LinkState>): Promise<void> {
  // Another person's link: theirs to keep in step (0191), whatever this computer kept of it.
  if (linker && whose(me, linker) === 'other') return said(host, { path, note: uri, state: 'elsewhere', why: othersLink(linker, 'the note') });
  const state = store[uri];
  if (!state) return said(host, { path, note: uri, state: 'elsewhere', why: elsewhereWhy(me, linker) });
  const found = await readNote(host, libs, uri, path, state.by);
  if (!found) return said(host, { path, note: uri, state: 'gone', why: ['The note is not in your libraries switched on (deleted or trashed in Zotero, or its library switched off): nothing is kept in step.'] });
  const { l, read } = found;
  const place = l.info.name;
  // Only what is committed is sent: what is being typed goes once it is.
  let committed: string;
  try {
    committed = await host.git.out(['show', `HEAD:${path}`]);
  } catch {
    return said(host, { place, path, note: uri, state: 'waiting', why: ['Not yet committed.'] });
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
    if (merged.conflicts) return said(host, { place, path, note: uri, state: 'conflict', why: ['Changed on both sides in the same place: resolve it in the document, and it is sent.'] });
    now = merged.text;
  }
  if (ending(now) === ending(state.base)) return said(host, { place, path, note: uri, state: 'in-step' });
  if (!l.info.write) return said(host, { place, path, note: uri, state: 'not-sent', why: [`Your ${l.source.label} key may not change ${l.info.name}.`] });
  if (!l.lib.updateNote) return said(host, { place, path, note: uri, state: 'not-sent', why: [`${l.source.label} cannot be written to here.`] });
  const r = await l.lib.updateNote(uri, now, state.version, await writingFor(host, libs, now));
  if ('cannot' in r) return said(host, { place, path, note: uri, state: 'not-sent', why: r.cannot.map((c) => `It holds ${c}, which a note cannot.`) });
  if ('changed' in r) return said(host, { place, path, note: uri, state: 'waiting', why: ['The note changed meanwhile: merged at the next round.'] });
  state.version = r.version;
  state.base = now;
  said(host, { place, path, note: uri, state: 'in-step' });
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
    const me = await host.personId();
    for (const d of docs) {
      try {
        await syncOne(host, libs, d.path, d.note, d.by, me, store);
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

/**
 * Linked documents kept in step while the host runs: every minute, and, while the workspace has any, a moment after
 * a source tells of a change (Zotero's streaming API, `ReferenceSource.watch`, with the person's key). Returns how
 * to stop.
 */
export function startLinks(host: Host): () => void {
  const watchers = new Map<string, { credential: string; stop: () => void }>();
  const keep = () => void syncLinks(host).catch((e: Error) => host.log(`could not keep linked notes in step: ${e.message}`));
  let soon: ReturnType<typeof setTimeout> | null = null;
  const nudge = () => {
    if (soon) return;
    soon = setTimeout(() => {
      soon = null;
      keep();
    }, 2000);
    soon.unref?.();
  };
  const tick = async () => {
    keep();
    try {
      const any = (await linkedDocs(host)).length > 0;
      for (const s of host.referenceSources.values()) {
        const k = any && s.watch ? await refs(host).credential(s.id) : null;
        const w = watchers.get(s.id);
        if (w && w.credential !== k?.credential) {
          w.stop();
          watchers.delete(s.id);
        }
        if (k && s.watch && !watchers.has(s.id)) {
          const ctx = { cacheDir: join(dirname(personFile()), 'references', 'cache', s.id), log: (m: string) => host.log(m) };
          watchers.set(s.id, { credential: k.credential, stop: s.watch(k.credential, () => nudge(), ctx) });
        }
      }
    } catch (e) {
      host.log(`could not watch for changes to linked notes: ${(e as Error).message}`);
    }
  };
  const timer = setInterval(() => void tick(), LINK_SYNC_MS);
  timer.unref?.();
  const first = setTimeout(() => void tick(), 5000);
  first.unref?.();
  return () => {
    clearInterval(timer);
    clearTimeout(first);
    if (soon) clearTimeout(soon);
    for (const w of watchers.values()) w.stop();
    watchers.clear();
  };
}

async function statusList(host: Host): Promise<LinkStatus[]> {
  const known = statuses.get(host) ?? new Map<string, LinkStatus>();
  const store = await readStore(host);
  const me = await host.personId();
  return (await linkedDocs(host)).map((d) => {
    const s = known.get(d.note);
    if (d.by && whose(me, d.by) === 'other') return { path: d.path, note: d.note, ...(s?.place ? { place: s.place } : {}), state: 'elsewhere', why: othersLink(d.by, 'the note') };
    if (s && s.path === d.path) return s;
    return { path: d.path, note: d.note, state: store[d.note] ? 'waiting' : 'elsewhere', ...(store[d.note] ? {} : { why: elsewhereWhy(me, d.by) }) };
  });
}

/** The links as the banner above a document shows them (0191). */
async function linkViews(host: Host): Promise<OutsideLinkView[]> {
  const store = await readStore(host);
  const me = await host.personId();
  const by = new Map((await linkedDocs(host)).map((d) => [d.path, d.by]));
  return (await statusList(host)).map((s) => {
    const linker = by.get(s.path) ?? null;
    const label = [...host.referenceSources.values()][0]?.label ?? 'Zotero';
    return {
      path: s.path, field: LINK_FIELD, source: label, what: 'note' as const, name: s.place ?? null, both: true,
      by: byView(me, linker, !!store[s.note]), keptHere: !!store[s.note] && whose(me, linker) !== 'other',
      state: s.state, ...(s.why ? { why: s.why } : {}), ...(s.at ? { at: s.at } : {}),
    };
  });
}

/** The document unlinked from its note, if it is linked to one: the fields taken out of its header; both stay. */
async function unlinkNote(host: Host, path: string, by: ReturnType<typeof personOf>): Promise<boolean> {
  const text = await textOf(host, path);
  const note = text ? linkOf(text) : null;
  if (!note) return false;
  if (host.peers && !(await host.peers.access(path)).canWrite) throw new NotAllowed(`You may not change ${path}`);
  await host.serial(async () => {
    await host.requireWritable();
    if (!(await host.setHeader(path, { [LINK_FIELD]: null, ...UNLINKED }))) return null;
    return host.commitPaths([path], `Unlink ${path} from its note`, by && by.email ? [by] : []);
  });
  const store = await readStore(host);
  delete store[note];
  await writeStore(host, store);
  statuses.get(host)?.delete(note);
  return true;
}

addLinkKind({ statuses: linkViews, sync: syncLinks, unlink: unlinkNote });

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

  // A link kept in step from another computer, taken over here: only where the document and the note are the same now
  // (else nothing tells which side changed since they last were), from the note as it is.
  route('POST', '/api/references/links/take-over', async ({ host, req, res }) => {
    personal(host);
    const b = await readChecked(req, body({ path: given('path'), by: opaque }));
    const path = host.relPath(b.path);
    const text = await textOf(host, path);
    const note = text ? linkOf(text) : null;
    if (!text || !note) throw new HttpError(404, `${path} is not linked to a note.`);
    const linker = linkerOfText(host, path, text);
    const me = await host.personId();
    if (linker && whose(me, linker) === 'other') {
      throw new HttpError(403, `Only ${linker.name}, who linked it, keeps it in step. To keep it in step yourself, unlink it and link it again (the note’s text is then the document’s).`);
    }
    const store = await readStore(host);
    if (store[note]) return send(res, 200, { links: await statusList(host) });
    const libs = await refs(host).onOpened(host.referenceSources.values());
    const by = personOf(b.by);
    const who = by?.email ? { name: by.name, email: by.email } : undefined;
    const found = await readNote(host, libs, note, path, who);
    if (!found) throw new HttpError(404, 'The note is not in your libraries switched on.');
    const { read } = found;
    let committed: string;
    try {
      committed = await host.git.out(['show', `HEAD:${path}`]);
    } catch {
      throw new HttpError(409, `${path} is not yet committed.`);
    }
    const titled = docOfNote(read.markdown).titled;
    if (ending(noteOfDoc(committed, titled)) !== ending(read.markdown)) {
      throw new HttpError(409, `${path} and its note differ, and nothing here tells which changed since they were last the same. Keep it in step from the computer that linked it first, or unlink it and link it again here (the note’s text is then the document’s).`);
    }
    store[note] = { version: read.note.version, base: ending(read.markdown), titled, ...(who ? { by: who } : {}) };
    await writeStore(host, store);
    // A link from before 0191 names no one: it is this person's now, and says so.
    if (!linker?.id && me) {
      await host.serial(async () => {
        await host.requireWritable();
        if (!(await host.setHeader(path, linkerFields(me, by)))) return null;
        return host.commitPaths([path], `Keep ${path} in step with its note here`, by && by.email ? [by] : []);
      });
    }
    said(host, { path, note, state: 'in-step', place: found.l.info.name });
    send(res, 200, { links: await statusList(host) });
  }),

  route('POST', '/api/references/links/unlink', async ({ host, req, res }) => {
    const b = await readChecked(req, body({ path: given('path'), by: opaque }));
    const path = host.relPath(b.path);
    if (!(await unlinkNote(host, path, personOf(b.by)))) throw new HttpError(404, `${path} is not linked to a note.`);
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
    const named = docOfNote(read.markdown);
    const name = named.title ?? read.note.title ?? 'Note';
    const path = pathForTitle(name, '.md', folder, await host.listFiles());
    if (host.peers && !(await host.peers.access(path)).canWrite) throw new NotAllowed(`You may not add ${path}`);
    // Its images beside it, once its path is known; the note read again showing them from there.
    let markdown = read.markdown;
    if (read.images?.length) {
      const src = await bringImages(host, l, b.id, path, read.images, who);
      markdown = (await l.lib.note!(b.id, (u) => keys.get(u) ?? null, { imageSrc: src }))!.markdown;
    }
    const { body: text, titled } = docOfNote(markdown);
    const cites = read.cites.some((u) => keys.has(u));
    const linked = Object.entries(linkerFields(await host.personId(), by)).map(([k, v]) => `${k}: ${JSON.stringify(v)}\n`).join('');
    const header = `---\ntitle: ${JSON.stringify(name)}\n${LINK_FIELD}: ${b.id}\n${linked}${cites ? `bibliography: ${relativeTarget(path, DEFAULT_BIBLIOGRAPHY)}\n` : ''}---\n\n`;
    const space = host.peers ? await host.peers.spaceForNew(path) : null;
    const coAuthors = who ? [{ ...who, color: '' }] : [];
    await host.serial(async () => {
      await host.requireWritable();
      return host.makeFiles([{ path, abs: host.resolvePath(path), data: header + text }], () => {
        const message = `Link a note from ${l.source.label}: ${name}`;
        return space ? host.commitIntoSpace(space, [path], message, coAuthors) : host.commitPaths([path], message, coAuthors);
      });
    });
    await keepLink(host, b.id, { version: read.note.version, base: markdown, titled, ...(who ? { by: who } : {}) });
    said(host, { path, note: b.id, state: 'in-step', place: l.info.name });
    send(res, 200, { path });
  }),
];

// ---------------------------------------------------------------------------
// Notes edited in place (decision 0177, step 3): the note in Zotero only, Kuraa
// its editor (the core's editor of text that is not a file, in the Library's
// window). Every citation in it is given a key for the editor (the workspace's,
// else the item's own, else one made as Pandoc makes them) without writing
// anything into the workspace; what is typed is kept on this computer
// (`references/drafts/`) until Zotero has taken it, and sent only from the
// version it was read at: changed meanwhile, merged against the text last read,
// a conflict shown in the editor and never sent.

/** The keys notes edited in place cite their items by, while this process runs: key → item's address. */
const noteKeys = new Map<string, string>();

/** A key for an item, for a note edited in place: the workspace's, else its own, else one made; kept for writing it back. */
async function keyForItem(host: Host, libs: Libs, uri: string): Promise<string | null> {
  for (const [k, u] of noteKeys) if (u === uri) return k;
  const all = await citedIn(host);
  const cited = all.find((c) => c.id === uri);
  const found = cited ? null : await findItem(libs, uri);
  if (!cited && !found) return null;
  const taken = new Set([...noteKeys.keys(), ...all.map((c) => c.key)]);
  const own = found?.item.citationKey;
  const key = cited?.key ?? (own && !taken.has(own) && /^[\p{L}\p{N}_][\p{L}\p{N}_:.#$%&+?<>~/-]*$/u.test(own) ? own : makeKey(found!.item.csl, taken));
  noteKeys.set(key, uri);
  return key;
}

/** The note read for editing in place: each item it cites given a key first. */
async function readForEditing(host: Host, libs: Libs, uri: string) {
  for (const l of libs) {
    const first = await l.lib.note?.(uri, () => null);
    if (!first) continue;
    const keys = new Map<string, string>();
    for (const u of first.cites) {
      const k = await keyForItem(host, libs, u);
      if (k) keys.set(u, k);
    }
    return { l, read: (await l.lib.note!(uri, (u) => keys.get(u) ?? null))! };
  }
  return null;
}

/** The writing for a note edited in place: the keys given here, and the workspace's. */
async function noteWriting(host: Host, libs: Libs, markdown: string) {
  const w = await writingFor(host, libs, markdown);
  const data = new Map<string, CslItem>();
  for (const [key, uri] of noteKeys) {
    if (!markdown.includes(`@${key}`) && !markdown.includes(`@{${key}}`)) continue;
    const f = await findItem(libs, uri);
    if (f) data.set(uri, f.item.csl);
  }
  return { uriOf: (key: string) => noteKeys.get(key) ?? w.uriOf(key), itemData: (uri: string) => data.get(uri) ?? w.itemData(uri) };
}

interface Draft {
  text: string;
  base: string;
  version: number;
}
const draftFile = (uri: string) => join(dirname(personFile()), 'references', 'drafts', `${createHash('sha256').update(uri).digest('hex').slice(0, 32)}.json`);
async function readDraft(uri: string): Promise<Draft | null> {
  try {
    return JSON.parse(await readFile(draftFile(uri), 'utf8')) as Draft;
  } catch {
    return null;
  }
}
async function keepDraft(uri: string, d: Draft): Promise<void> {
  await mkdir(dirname(draftFile(uri)), { recursive: true });
  await writePrivate(draftFile(uri), JSON.stringify(d));
}
const dropDraft = (uri: string) => rm(draftFile(uri), { force: true });

const ending = (s: string) => `${s.replace(/\s+$/, '')}\n`;

/** Why a note may not be edited in place where the key could: the person has not said it may (0191). */
const editsOff = (label: string, library: string) =>
  `Editing ${library}’s notes from Kuraa is off. Switch it on in Settings › Components › Reference libraries (what you change goes to ${label} as you type).`;

export const noteEditingRoutes: Route[] = [
  // The note to edit: its text, its version, why it may not be edited here (if not), and what was typed and not yet taken.
  route('GET', '/api/references/note/edit', async ({ host, res, q }) => {
    personal(host);
    const uri = q.get('id') ?? '';
    const libs = await refs(host).onOpened(host.referenceSources.values());
    const found = await readForEditing(host, libs, uri);
    if (!found) throw new HttpError(404, 'None of your libraries switched on has that note.');
    const { l, read } = found;
    const why = [
      ...(l.info.write ? [] : [`Your ${l.source.label} key may not change ${l.info.name}.`]),
      ...(l.info.write && !(await refs(host).editsOn(l.source.id, l.info.id)) ? [editsOff(l.source.label, l.info.name)] : []),
      ...(read.why ?? []).map((w) => `It holds ${w}, which the editor cannot keep the same.`),
    ];
    const parent = read.note.parent ? await findItem(libs, read.note.parent) : null;
    send(res, 200, {
      note: read.note, markdown: read.markdown, why, label: l.source.label, library: l.info.name,
      item: parent ? String(parent.item.csl.title ?? '') : null, draft: await readDraft(uri),
    });
  }),

  // What was typed, sent from the version it was read at (merged where the note changed meanwhile).
  route('POST', '/api/references/note/save', async ({ host, req, res }) => {
    personal(host);
    const b = await readChecked(req, body({ id: given('id'), text: z.string(), base: z.string(), version: z.number().int() }));
    await keepDraft(b.id, { text: b.text, base: b.base, version: b.version });
    if (countConflicts(b.text)) return send(res, 200, { state: 'conflict', text: b.text, base: b.base, version: b.version });
    const libs = await refs(host).onOpened(host.referenceSources.values());
    // The note as it is now: the copies brought up to date first.
    for (const l of libs) await refs(host).refresh(l.source, l.lib, l.info.id, { now: true });
    const found = await readForEditing(host, libs, b.id);
    if (!found) throw new HttpError(404, 'The note is not in your libraries switched on: what was typed is kept on this computer.');
    const { l, read } = found;
    const theirs = ending(read.markdown);
    let text = ending(b.text);
    let base = ending(b.base);
    let at = b.version;
    if (read.note.version !== b.version) {
      const merged = pandocMarkdown.merge!(base, text, theirs, [{ by: 'Kuraa' }, { by: l.source.label }]);
      text = merged.text;
      base = theirs;
      at = read.note.version;
      await keepDraft(b.id, { text, base, version: at });
      if (merged.conflicts) return send(res, 200, { state: 'conflict', text, base, version: at });
    }
    if (text === theirs) {
      await dropDraft(b.id);
      return send(res, 200, { state: 'saved', text, base: theirs, version: at });
    }
    if (!l.info.write || !l.lib.updateNote) return send(res, 200, { state: 'not-sent', why: [`Your ${l.source.label} key may not change ${l.info.name}.`], text, base, version: at });
    if (!(await refs(host).editsOn(l.source.id, l.info.id))) return send(res, 200, { state: 'not-sent', why: [editsOff(l.source.label, l.info.name)], text, base, version: at });
    const r = await l.lib.updateNote(b.id, text, at, await noteWriting(host, libs, text));
    if ('cannot' in r) return send(res, 200, { state: 'not-sent', why: r.cannot.map((c) => `It holds ${c}, which a note cannot.`), text, base, version: at });
    if ('changed' in r) return send(res, 200, { state: 'waiting', text, base, version: at });
    await dropDraft(b.id);
    send(res, 200, { state: 'saved', text, base: text, version: r.version });
  }),

  // A key for an item cited in a note edited in place (by @): nothing written into the workspace.
  route('GET', '/api/references/note/key', async ({ host, res, q }) => {
    personal(host);
    const libs = await refs(host).onOpened(host.referenceSources.values());
    const key = await keyForItem(host, libs, q.get('item') ?? '');
    if (!key) throw new HttpError(404, 'None of your libraries switched on has that item.');
    send(res, 200, { key });
  }),

  // A document of the workspace linked to a note there is already: the note's text the document's (the note is never
  // overwritten by linking; the document's own stays in its history).
  route('POST', '/api/references/note/link-document', async ({ host, req, res }) => {
    personal(host);
    const b = await readChecked(req, body({ id: given('id'), path: given('path'), by: opaque }));
    const path = host.relPath(b.path);
    if (!/\.(md|markdown)$/i.test(path)) throw new HttpError(400, 'Only a Markdown document can be linked to a note.');
    if (host.peers && !(await host.peers.access(path)).canWrite) throw new NotAllowed(`You may not change ${path}`);
    const by = personOf(b.by);
    const who = by?.email ? { name: by.name, email: by.email } : undefined;
    const other = (await linkedDocs(host)).find((d) => d.note === b.id);
    if (other && other.path !== path) throw new HttpError(409, `The note is linked to ${other.path} already.`);
    const libs = await refs(host).onOpened(host.referenceSources.values());
    const found = await readNote(host, libs, b.id, path, who);
    if (!found) throw new HttpError(404, 'None of your libraries switched on has that note.');
    const { l, read } = found;
    if (read.why?.length) throw new HttpError(409, `This note cannot be kept in step with a document: ${read.why.join('; ')}.`);
    const { title, body: text, titled } = docOfNote(read.markdown);
    const me = await host.personId();
    await host.serial(async () => {
      await host.requireWritable();
      await host.changeText(path, (t) => withHeaderFields(withBody(t, text, title), { [LINK_FIELD]: b.id, ...UNLINKED, ...linkerFields(me, by) }));
      return host.commitPaths([path], `Link ${path} to a note in ${l.source.label}`, who ? [{ ...who, color: '' }] : []);
    });
    await keepLink(host, b.id, { version: read.note.version, base: read.markdown, titled, ...(who ? { by: who } : {}) });
    said(host, { path, note: b.id, state: 'in-step', place: l.info.name });
    send(res, 200, { path });
  }),
];
