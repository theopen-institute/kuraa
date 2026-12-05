// Documents linked to notes in a reference library (decision 0177, step 3; the Library's since 0196 step 10, the
// core's before): a Markdown document whose header names a note (`kuraa-reference-note: <address>`), kept in step with
// it both ways. The note's text is the document's: its first heading the document's title (where it begins with one),
// the rest its body; the header is the document's alone.
//
// - Linked from a note (the Library's Link into the workspace), only where the note goes to a document and back
//   unchanged (the source says why not); or a document linked to the note made from it (New note from this document).
// - Kept in step by the person who linked it (0191: its header names them, `kuraa-linked-by`), on the computer that
//   keeps for the link the note's version and text last in step (`references/links/`, beside the person's key: the
//   `references` service's `kept`): every minute while the host runs, a moment after the note changes or the document
//   is committed here (0236), and when asked. Another person's Kuraa shows the
//   link and leaves it alone; what they change in the document goes to the note when the linker's next keeps it in step.
// - A change in the note is merged into the document by the format's own three-way merge against the text last in
//   step, written as an outside change (an open room is told: `ctx.edit`), and committed as *From Zotero*. A committed
//   change in the document is sent back only if the note is still at the version last in step (the source's
//   precondition: 412 otherwise, merged at the next round).
// - Nothing that cannot reach the note the same is sent (a footnote, say): the link says why, and changes from the note
//   still come in. A conflict is never sent: once it is resolved, the text goes.
// - Nothing is deleted: unlinking takes the field out of the header; the note stays in the library, the document in the
//   workspace.
//
// Notes edited in place (step 3): the note in its library only, Kuraa its editor. Every citation in it is given a key
// for the editor (the workspace's, else the item's own, else one made as Pandoc makes them) without writing anything
// into the workspace; what is typed is kept beside the person's key (`references/drafts/`) until the library has taken
// it, and sent only from the version it was read at: changed meanwhile, merged against the text last read, a conflict
// shown in the editor and never sent.
import { createHash } from 'node:crypto';
import { roundDue } from '@kuraa/feature-kit';
import { LINKED_DOCUMENTS_SERVICE, WORKSPACE_BIBLIOGRAPHY, type WorkspaceContext, type FeatureResponse, type FeatureRoute, type Json, type LinkedDocumentsService, type OutsideLinks, type OutsideLinkView, type Person } from '@kuraa/feature-kit/host';
import { byView, countMarkers, fieldNames, linkerFields, linkerOf, othersLink, pathForTitle, relativeTarget, UNLINKED, whose, writingFields, type DocumentType, type Linker, type MergeResult, type MergeSide } from '@kuraa/kernel';
import type { CslItem, OpenedLibrary, ReferencesService } from '@kuraa/run-kit';
import { entriesText, makeKey, readEntries, withItem } from './cite.js';
import { fail, refuse, route, str, type Cited, type LibraryAccess } from './references.js';

/**
 * The header field naming the note a document is linked to: any library's (0196, step 10), the note's address saying
 * whose. Before, `kuraa-zotero-note` (and before 0207, `zotero-note`): read as it, taken away when a link is written.
 */
export const LINK_FIELD = 'kuraa-reference-note';
/** What the link was called before (each by its name now and before 0207). */
const FORMER_LINK_FIELD = 'kuraa-zotero-note';
/** Every name a document's header may name its note by: now, then those before. */
const LINK_NAMES = [...fieldNames(LINK_FIELD), ...fieldNames(FORMER_LINK_FIELD)];
/** The header's fields for a link to `note` (null: none), written by its name now, those before taken away. */
const linkFields = (note: string | null): { [field: string]: Json } => ({ ...writingFields({ [FORMER_LINK_FIELD]: null }), ...writingFields({ [LINK_FIELD]: note }) });
/** How often links are kept in step while the host runs. */
export const LINK_SYNC_MS = 60_000;
/** A file of the kind a note's text is (Markdown), for the type that reads one here. */
const NOTE_FILE = 'note.md';

// ---------------------------------------------------------------------------
// The document's text and the note's, each asked of the document's type (0207), never of a format's package: its
// title, its header's fields, its body apart from the header, its merge. A note's own text is Markdown (the references
// contract), merged as a Markdown file is here.

/** What keeping a document in step with a note asks of the document's type. */
export interface NoteText {
  title(text: string): string | null;
  withTitle(text: string, title: string): string;
  withFields(text: string, fields: Record<string, unknown>): string;
  body(text: string): string;
  withBody(text: string, body: string): string;
  merge(base: string, a: string, b: string, sides: [MergeSide, MergeSide]): MergeResult;
  conflicts(text: string): number;
}

/** What a type gives for it; null where it lacks a part (a document of it is then not kept in step with a note). */
export function noteTextOf(type: DocumentType | undefined): NoteText | null {
  const header = type?.header;
  const title = type?.title;
  if (!type?.markdown || !title || !header?.body || !header.withBody || !type.merge) return null;
  const { body, withBody } = header;
  return {
    title: (text) => title.read(text),
    withTitle: (text, t) => title.write(text, t),
    withFields: (text, fields) => header.write(text, fields),
    body: (text) => body.call(header, text),
    withBody: (text, b) => withBody.call(header, text, b),
    merge: (base, a, b, sides) => type.merge!(base, a, b, sides),
    conflicts: (text) => (type.conflicts ? type.conflicts(text) : countMarkers(text)),
  };
}

/** The note a document says: its title as the first heading (where the link began with one), then its body. */
export function noteOfDoc(md: NoteText, text: string, titled: boolean): string {
  const title = md.title(text);
  const body = md.body(text);
  return titled && title ? `# ${title}\n\n${body}` : body;
}

/** A note's text as a document's: its first heading the title (where it begins with one), the rest the body. */
export function docOfNote(note: string): { title: string | null; body: string; titled: boolean } {
  const m = /^# (.+)\n(?:\n|$)/.exec(note);
  return m ? { title: m[1]!.trim(), body: note.slice(m[0].length), titled: true } : { title: null, body: note, titled: false };
}

/** The document with this body (and title, where given), its header otherwise as it was. */
function withBody(md: NoteText, text: string, body: string, title: string | null): string {
  const next = md.withBody(text, body);
  return title !== null && title !== md.title(text) ? md.withTitle(next, title) : next;
}

/** The note a document's header fields name, if they name one (by its name now, else by a name before). */
function linkOf(fields: Record<string, unknown> | null | undefined): string | null {
  for (const name of LINK_NAMES) {
    const note = fields?.[name];
    if (typeof note === 'string' && note.trim()) return note.trim();
  }
  return null;
}

/** Each text ending in one line break, as files are written (git's answer drops it), so only what differs differs. */
const ending = (s: string) => `${s.replace(/\s+$/, '')}\n`;

/** A person as a commit credits them, from what a link keeps of them. */
const credited = (by: { name: string; email: string } | undefined): Person | null => (by?.email ? { name: by.name, email: by.email, color: '' } : null);
/** What a link keeps of who linked it, from who asked. */
const kept = (by: Person | null) => (by?.email ? { name: by.name, email: by.email } : undefined);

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
  /** The document last kept in step with it: the one kept where a copy of it names the note too. */
  path?: string;
}

export interface LinkStatus {
  path: string;
  note: string;
  /** The library the note is in, where known. */
  place?: string;
  state: OutsideLinkView['state'];
  why?: string[];
  at?: string;
}

interface Draft {
  text: string;
  base: string;
  version: number;
}

/** Why a link this person may keep is not kept in step here: another computer keeps it. */
function elsewhereWhy(me: string | null, linker: Linker | null): string[] {
  return [whose(me, linker) === 'you'
    ? 'Kept in step from your other computer, where you linked it. Keep it in step here instead, and that one stops.'
    : 'It is kept in step from the computer it was linked on.'];
}

/** Why a note may not be edited in place where the key could: the person has not said it may (0191). */
const editsOff = (label: string, library: string) =>
  `Editing ${library}’s notes from Kuraa is off. Switch it on in Settings › Components › Reference libraries (what you change goes to ${label} as you type).`;

const IMAGE_EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg', 'image/avif': 'avif' };

/** A folder a request names ('' the top level), as a prefix of paths in it. */
function folderOf(given: string): string {
  const f = given.trim().replace(/^\/+|\/+$/g, '');
  if (!f) return '';
  if (f.split('/').some((p) => p === '..' || p === '.' || p === '')) refuse(400, `${given} is not a folder of the workspace`);
  return `${f}/`;
}

/** A Markdown document a request names. */
function docPath(given: string): string {
  const p = given.trim().replace(/^\/+/, '');
  if (!p || p.split('/').some((x) => x === '..' || x === '.' || x === '')) refuse(400, `${given} is not a document of the workspace`);
  return p;
}

/**
 * Documents linked to notes, for one workspace: their routes, the banner's view of them (`outside`), and their being
 * kept in step while the host runs (`stop` ends it).
 */
export function noteLinks(ctx: WorkspaceContext, a: LibraryAccess): { routes: FeatureRoute[]; outside: OutsideLinks; stop(): void } {
  const { service, personal, findItem, citedIn } = a;
  const linked = () => ctx.service<LinkedDocumentsService>(LINKED_DOCUMENTS_SERVICE);
  /** What this computer keeps of the links, beside the person's key: none on a host that is not theirs. */
  const store = () => service()?.kept('links', { workspace: true }) ?? null;
  const readStore = async (): Promise<Record<string, LinkState>> => {
    try {
      const text = await store()?.read();
      return text ? ((JSON.parse(text) as { links?: Record<string, LinkState> }).links ?? {}) : {};
    } catch {
      return {};
    }
  };
  let storeTurn: Promise<unknown> = Promise.resolve();
  /**
   * One link's state changed (`change` gets it as kept and gives it as it is to be, undefined for none), one change at
   * a time, the rest of the store as it is then: a round that waits on a library between reading and writing never
   * undoes a link made or taken away meanwhile.
   */
  const changeLink = (note: string, change: (s: LinkState | undefined) => LinkState | undefined): Promise<void> => {
    const run = storeTurn.then(async () => {
      const links = await readStore();
      const next = change(links[note]);
      if (next === links[note]) return;
      if (next) links[note] = next;
      else delete links[note];
      await store()?.write(JSON.stringify({ links }));
    });
    storeTurn = run.catch(() => undefined);
    return run;
  };
  /** A document linked to a note, with the note as it is now as the text both sides start from. */
  const keepLink = (note: string, s: LinkState) => changeLink(note, () => s);

  /** The libraries' name for people, where a note's own library is not known: the sources here, together. */
  const l0label = () => service()?.sources().map((s) => s.label).join(' or ') || 'your library';
  const statuses = new Map<string, LinkStatus>();
  const saidOf = (s: LinkStatus) => statuses.set(s.note, { ...s, at: new Date().toISOString() });
  const said = (s: LinkStatus) => saidOf({ ...s, place: s.place ?? statuses.get(s.note)?.place });
  /** The item each note is on (its address, its title), as last read here: the banner's link to it (0236). */
  const items = new Map<string, { id: string; title: string }>();

  /** Who the document's header says linked it, if it says. */
  const linkerOfText = (path: string, text: string): Linker | null => linkerOf(ctx.typeOf(path)?.header?.read(text) ?? null);
  /** The note the document's header names, if it names one. */
  const noteOfText = (path: string, text: string): string | null => linkOf(ctx.typeOf(path)?.header?.read(text));
  /** What keeping a document in step with a note asks of its type, as this host opens it; null where it cannot. */
  const textOf = (path: string): NoteText | null => noteTextOf(ctx.typeOf(path));
  /** A note's own text, Markdown, as a Markdown file is read and merged here. */
  const noteText = (): NoteText | null => noteTextOf(ctx.typeOf(NOTE_FILE));
  const unreadable = (path: string) => `No format here reads ${path} as a Markdown document with a header, so it cannot be kept in step with a note.`;

  /** The workspace's documents linked to notes: each one's path, the note it names, and who linked it. */
  const linkedDocs = async (): Promise<{ path: string; note: string; by: Linker | null }[]> =>
    ((await linked()?.find([LINK_FIELD, FORMER_LINK_FIELD])) ?? []).map((d) => ({ path: d.path, note: d.value, by: linkerOf(d.fields) }));

  /**
   * The document kept in step with each note: the one last kept in step with it here, else the first that names it.
   * Any other naming it is a copy (made in Finder, or by git), left alone and said to be.
   */
  const keptDocs = (docs: { path: string; note: string }[], links: Record<string, LinkState>): Map<string, string> => {
    const first = new Map<string, string>();
    for (const d of docs) if (!first.has(d.note) || links[d.note]?.path === d.path) first.set(d.note, d.path);
    return first;
  };
  const copyWhy = (of: string) => [`${of} is linked to the same note, and only it is kept in step with it. Unlink this one (a copy, say), or link it to a note of its own.`];

  /** A document's text as last committed, or null where it is not yet. */
  const committedText = async (path: string): Promise<string | null> => (await ctx.history.read([{ commit: 'HEAD', path }]))[0] ?? null;

  // ---------------------------------------------------------------------------
  // Keeping them in step

  /**
   * What a round of keeping links in step asks of the workspace again for each linked document, asked once for the
   * round (0411): its files, and what its bibliographies cite. Each asked again once the round changes it (an item put
   * in the bibliography, a note's images added). Outside a round (`asNow`), each asked as it is now.
   */
  interface Round {
    files(): Promise<string[]>;
    cited(): Promise<Cited[]>;
    changed(): void;
  }
  const asNow: Round = { files: () => ctx.list(), cited: () => citedIn(), changed: () => {} };
  const newRound = (): Round => {
    let files: Promise<string[]> | null = null;
    let cited: Promise<Cited[]> | null = null;
    const round: Round = {
      files: () => (files ??= ctx.list().catch((e: Error) => {
        files = null;
        throw e;
      })),
      cited: () => (cited ??= round.files().then((f) => citedIn(f)).catch((e: Error) => {
        cited = null;
        throw e;
      })),
      changed: () => {
        files = null;
        cited = null;
      },
    };
    return round;
  };

  /**
   * What a note cites, by the keys the workspace has: items not yet cited put in the workspace's own bibliography
   * first (as citing does: 0195, read with every document, named in no header). Returns the keys, by the items' addresses.
   */
  const citeAll = async (libs: OpenedLibrary[], uris: string[], by: { name: string; email: string } | undefined, round: Round): Promise<Map<string, string>> => {
    const keys = new Map<string, string>();
    for (const c of await round.cited()) if (!keys.has(c.id)) keys.set(c.id, c.key);
    const missing = uris.filter((u) => !keys.has(u));
    const items: NonNullable<Awaited<ReturnType<typeof findItem>>>[] = [];
    for (const uri of missing) {
      const f = await findItem(libs, uri);
      if (f) items.push(f);
    }
    if (!items.length) return keys;
    const add = (entries: CslItem[]) => {
      let next = entries;
      for (const f of items) {
        const r = withItem(next, f.item, f.l.source.id);
        next = r.entries;
        keys.set(f.item.id, r.key);
      }
      return next;
    };
    try {
      await ctx.edit(WORKSPACE_BIBLIOGRAPHY, (text) => entriesText(add(readEntries(text, WORKSPACE_BIBLIOGRAPHY))), { message: 'Cite what a linked note cites', by: credited(by) });
      round.changed();
    } catch (e) {
      // Not theirs to change: the note's citations stay as the note has them.
      ctx.log(`what a linked note cites was not put in ${WORKSPACE_BIBLIOGRAPHY}: ${(e as Error).message}`);
    }
    return keys;
  };

  /**
   * A note's images in the document's own folder (`<doc>.files/`, as the app keeps a document's images): each fetched
   * from the library where it is not there yet, and committed. Returns where the document shows each from, by its key.
   */
  const bringImages = async (l: OpenedLibrary, uri: string, doc: string, images: string[], by: { name: string; email: string } | undefined, round: Round): Promise<(key: string) => string> => {
    const folder = `${doc}.files/`;
    const have = new Map<string, string>();
    for (const p of await round.files()) {
      if (!p.startsWith(folder)) continue;
      const key = /^([A-Z0-9]{8})\.[a-z]+$/.exec(p.slice(folder.length))?.[1];
      if (key) have.set(key, p);
    }
    const made: { path: string; bytes: Uint8Array }[] = [];
    for (const key of images) {
      // A key as the library gives its attachments' (and as `have` reads them back): never a path elsewhere.
      if (have.has(key) || !l.library.image || !/^[A-Z0-9]{8}$/.test(key)) continue;
      try {
        const f = await l.library.image(uri, key);
        const ext = f ? IMAGE_EXT[f.type] : undefined;
        if (!f || !ext) continue;
        const path = `${folder}${key}.${ext}`;
        made.push({ path, bytes: f.bytes });
        have.set(key, path);
      } catch (e) {
        ctx.log(`could not bring an image of a note: ${(e as Error).message}`);
      }
    }
    if (made.length) {
      const keyOf = (path: string) => /([A-Z0-9]{8})\.[a-z]+$/.exec(path)![1]!;
      try {
        // Each checked to be the picture it says it is (0116): one that is not is left out, and shown from its library.
        const r = await ctx.create(made, { message: `Images of a note from ${l.source.label}`, by: credited(by) });
        round.changed();
        for (const s of r.skipped) have.delete(keyOf(s.path));
      } catch (e) {
        ctx.log(`the images of a note were not added: ${(e as Error).message}`);
        for (const m of made) have.delete(keyOf(m.path));
      }
    }
    return (key) => (have.has(key) ? relativeTarget(doc, have.get(key)!) : `attachment:${key}`);
  };

  /** The note, read with the workspace's keys for what it cites (citing what is not yet cited), from whichever library has it. */
  const readNote = async (libs: OpenedLibrary[], uri: string, doc: string | null, by?: { name: string; email: string }, round = asNow) => {
    for (const l of libs) {
      const first = await l.library.note?.(uri, () => null);
      if (!first) continue;
      const keys = await citeAll(libs, first.cites, by, round);
      const src = doc && first.images?.length ? await bringImages(l, uri, doc, first.images, by, round) : undefined;
      const read = (await l.library.note!(uri, (u) => keys.get(u) ?? null, src ? { imageSrc: src } : {}))!;
      const parent = read.note.parent;
      if (!parent) items.delete(uri);
      else if (items.get(uri)?.id !== parent) {
        const item = (await l.library.item(parent).catch(() => null)) ?? null;
        if (item) items.set(uri, { id: parent, title: String(item.csl.title ?? '') });
      }
      return { l, read, keys };
    }
    return null;
  };

  /** The writing a source is given: the document's citations by address, each with its item's data. */
  const writingFor = async (libs: OpenedLibrary[], markdown: string, round = asNow) => {
    const byKey = new Map<string, string>();
    for (const c of await round.cited()) if (!byKey.has(c.key)) byKey.set(c.key, c.id);
    const data = new Map<string, CslItem>();
    for (const [key, uri] of byKey) {
      if (!markdown.includes(`@${key}`) && !markdown.includes(`@{${key}}`)) continue;
      const f = await findItem(libs, uri);
      if (f) data.set(uri, f.item.csl);
    }
    return { uriOf: (key: string) => byKey.get(key) ?? null, itemData: (uri: string) => data.get(uri) };
  };

  /**
   * One link kept in step: the note's change merged in, the document's sent back. `state` is what this computer keeps
   * of the link (none: kept elsewhere), changed here as the round goes.
   */
  const syncOne = async (libs: OpenedLibrary[], path: string, uri: string, linker: Linker | null, me: string | null, state: LinkState | undefined, round: Round): Promise<void> => {
    // Another person's link: theirs to keep in step (0191), whatever this computer kept of it.
    if (linker && whose(me, linker) === 'other') return void said({ path, note: uri, state: 'elsewhere', why: othersLink(linker, 'the note') });
    if (!state) return void said({ path, note: uri, state: 'elsewhere', why: elsewhereWhy(me, linker) });
    state.path = path;
    const md = textOf(path);
    if (!md) return void said({ path, note: uri, state: 'problem', why: [unreadable(path)] });
    const found = await readNote(libs, uri, path, state.by, round);
    if (!found) return void said({ path, note: uri, state: 'gone', why: [`The note is not in your libraries switched on (deleted or trashed in ${l0label()}, or its library switched off): nothing is kept in step.`] });
    const { l, read } = found;
    const place = l.info.name;
    // Only what is committed is sent: what is being typed goes once it is.
    const committed = await committedText(path);
    if (committed === null) return void said({ place, path, note: uri, state: 'waiting', why: ['Not yet committed.'] });
    const ours = ending(noteOfDoc(md, committed, state.titled));
    let now = ours;
    if (read.note.version !== state.version) {
      const base = ending(state.base);
      const theirs = ending(read.markdown);
      const sides: [{ by: string }, { by: string }] = [{ by: 'Kuraa' }, { by: l.source.label }];
      // The note's change merged into the document as it is now, what is being typed in its room with it (`edit` gives
      // the room's text, its edits flushed): merged into the committed text instead, it would write over all that was
      // typed since the room last committed (0177).
      let conflicted = false;
      await ctx.edit(path, (text) => {
        if (text === null) return null;
        const live = ending(noteOfDoc(md, text, state.titled));
        const merged = md.merge(base, live, theirs, sides);
        conflicted = merged.conflicts > 0;
        if (merged.text === live) return text;
        const { title, body } = state.titled ? docOfNote(merged.text) : { title: null, body: merged.text };
        return withBody(md, text, body, title);
      }, { message: `From ${l.source.label}: ${md.title(committed) ?? path}`, by: credited(state.by) });
      // What is sent: the note's change with what was committed; what was being typed goes at a round after.
      const sent = md.merge(base, ours, theirs, sides);
      state.version = read.note.version;
      state.base = theirs;
      if (conflicted) return void said({ place, path, note: uri, state: 'conflict', why: ['Changed on both sides in the same place: resolve it in the document, and it is sent.'] });
      if (sent.conflicts) return void said({ place, path, note: uri, state: 'waiting', why: ['Merged with what is being typed: sent at the next round.'] });
      now = sent.text;
    }
    if (ending(now) === ending(state.base)) return void said({ place, path, note: uri, state: 'in-step' });
    // A conflict is never sent: once it is resolved in the document, the text goes.
    if (md.conflicts(now)) return void said({ place, path, note: uri, state: 'conflict', why: ['Changed on both sides in the same place: resolve it in the document, and it is sent.'] });
    if (!l.info.write) return void said({ place, path, note: uri, state: 'not-sent', why: [`Your ${l.source.label} key may not change ${l.info.name}.`] });
    if (!l.library.updateNote) return void said({ place, path, note: uri, state: 'not-sent', why: [`${l.source.label} cannot be written to here.`] });
    const r = await l.library.updateNote(uri, now, state.version, await writingFor(libs, now, round));
    if ('cannot' in r) return void said({ place, path, note: uri, state: 'not-sent', why: r.cannot.map((c) => `It holds ${c}, which a note cannot.`) });
    if ('changed' in r) return void said({ place, path, note: uri, state: 'waiting', why: ['The note changed meanwhile: merged at the next round.'] });
    state.version = r.version;
    state.base = now;
    said({ place, path, note: uri, state: 'in-step' });
  };

  let running: Promise<void> | null = null;
  /** Every linked document kept in step, once (a round already going is waited for, not run twice). */
  const syncLinks = (): Promise<void> => {
    if (running) return running;
    const run = (async () => {
      const refs = service();
      if (!refs || !refs.sources().length) return;
      const docs = await linkedDocs();
      if (!docs.length) return;
      const libs = await refs.opened();
      if (!libs.length) return;
      // The libraries brought up to date first, so each note is read as it is now.
      await Promise.all(libs.map((l) => refs.refresh(l, { now: true })));
      const me = ctx.me();
      const keptPath = keptDocs(docs, await readStore());
      // The workspace's files and citations asked once for the round, not again for each document.
      const round = newRound();
      for (const d of docs) {
        // A copy of a linked document (by Finder, by git) names the note too: only one is kept in step with it, else
        // each would send its text into the note in turn, every round.
        if (keptPath.get(d.note) !== d.path) continue;
        // What this computer keeps of the link as it is now, and written back alone, and only if nothing changed it
        // meanwhile (unlinked, linked again).
        const was = (await readStore())[d.note];
        const state = was ? { ...was } : undefined;
        try {
          await syncOne(libs, d.path, d.note, d.by, me, state, round);
        } catch (e) {
          said({ path: d.path, note: d.note, state: 'problem', why: [(e as Error).message] });
          ctx.log(`could not keep ${d.path} in step with its note: ${(e as Error).message}`);
        } finally {
          if (state && JSON.stringify(state) !== JSON.stringify(was)) {
            await changeLink(d.note, (now) => (JSON.stringify(now) === JSON.stringify(was) ? state : now));
          }
        }
      }
    })().finally(() => {
      running = null;
    });
    running = run;
    return run;
  };

  /** How each linked document stands: of `docs`, where they were just found (linkViews), else found now. */
  const statusList = async (found?: Awaited<ReturnType<typeof linkedDocs>>): Promise<LinkStatus[]> => {
    const links = await readStore();
    const me = ctx.me();
    const docs = found ?? (await linkedDocs());
    const keptPath = keptDocs(docs, links);
    return docs.map((d) => {
      const s = statuses.get(d.note);
      const of = keptPath.get(d.note)!;
      if (of !== d.path) return { path: d.path, note: d.note, state: 'problem', why: copyWhy(of) };
      if (d.by && whose(me, d.by) === 'other') return { path: d.path, note: d.note, ...(s?.place ? { place: s.place } : {}), state: 'elsewhere', why: othersLink(d.by, 'the note') };
      if (s && s.path === d.path) return s;
      return { path: d.path, note: d.note, state: links[d.note] ? 'waiting' : 'elsewhere', ...(links[d.note] ? {} : { why: elsewhereWhy(me, d.by) }) };
    });
  };

  /** The item a note is on, as the Library's page shows it: the banner's link to it, where it is known here. */
  const shownAt = (note: string): { shownAt?: OutsideLinkView['shownAt'] } => {
    const item = items.get(note);
    if (!item) return {};
    return { shownAt: { page: 'item', arg: item.title ? { id: item.id, title: item.title } : { id: item.id }, label: item.title || 'Its item' } };
  };

  /** The links as the banner above a document shows them (0191), in the Library's words (0329). */
  const linkViews = async (): Promise<OutsideLinkView[]> => {
    const links = await readStore();
    const me = ctx.me();
    const docs = await linkedDocs();
    const by = new Map(docs.map((d) => [d.path, d.by]));
    const label = l0label();
    return (await statusList(docs)).map((s) => {
      const linker = by.get(s.path) ?? null;
      return {
        path: s.path, field: LINK_FIELD, source: label, label: `Linked to ${label}`, about: `A note in ${label}${s.place ? ` (${s.place})` : ''}`, name: null, both: true,
        by: byView(me, linker, !!links[s.note]), keptHere: !!links[s.note] && whose(me, linker) !== 'other',
        state: s.state, ...(s.why ? { why: s.why } : {}), ...(s.at ? { at: s.at } : {}),
        ...shownAt(s.note),
      };
    });
  };

  /** The document unlinked from its note, if it is linked to one: the fields taken out of its header; both stay. */
  /**
   * A link kept in step from another computer, taken over here: only where the document and the note are the same now
   * (else nothing tells which side changed since they last were), from the note as it is. False where the document is
   * not linked to a note; refused (an Answer, its words) where it cannot be taken over.
   */
  const takeOverNote = async (path: string, person: Person | null): Promise<boolean> => {
    const text = await ctx.read(path);
    const note = text ? noteOfText(path, text) : null;
    if (!text || !note) return false;
    const libs = await libsHere();
    const md = textOf(path);
    if (!md) refuse(409, unreadable(path));
    const linker = linkerOfText(path, text);
    const me = ctx.me();
    if (linker && whose(me, linker) === 'other') {
      refuse(403, `Only ${linker.name}, who linked it, keeps it in step. To keep it in step yourself, unlink it and link it again (the note’s text is then the document’s).`);
    }
    const links = await readStore();
    if (links[note]) return true;
    const who = kept(person);
    const found = await readNote(libs, note, path, who);
    if (!found) return refuse(404, 'The note is not in your libraries switched on.');
    const { read } = found;
    const committed = await committedText(path);
    if (committed === null) refuse(409, `${path} is not yet committed.`);
    const titled = docOfNote(read.markdown).titled;
    if (ending(noteOfDoc(md!, committed!, titled)) !== ending(read.markdown)) {
      refuse(409, `${path} and its note differ, and nothing here tells which changed since they were last the same. Keep it in step from the computer that linked it first, or unlink it and link it again here (the note’s text is then the document’s).`);
    }
    await changeLink(note, (now) => now ?? { version: read.note.version, base: ending(read.markdown), titled, ...(who ? { by: who } : {}), path });
    // A link from before 0191 names no one: it is this person's now, and says so.
    if (!linker?.id && me) await ctx.setHeader(path, linkerFields(me, person), { message: `Keep ${path} in step with its note here`, by: person });
    said({ path, note, state: 'in-step', place: found.l.info.name });
    return true;
  };

  const unlinkNote = async (path: string, by: Person | null): Promise<boolean> => {
    const text = await ctx.read(path);
    const note = text ? noteOfText(path, text) : null;
    if (!note) return false;
    // A copy unlinked: the document it is a copy of stays linked, and what is kept of the link with it.
    const others = (await linkedDocs()).some((d) => d.note === note && d.path !== path);
    await ctx.setHeader(path, { ...linkFields(null), ...UNLINKED } as { [field: string]: Json }, { message: `Unlink ${path} from its note`, by });
    if (others) return true;
    await changeLink(note, () => undefined);
    statuses.delete(note);
    items.delete(note);
    return true;
  };

  // ---------------------------------------------------------------------------
  // Kept in step while the host runs: every minute, and, while the workspace has any, a moment after a source tells
  // of a change (Zotero's streaming API, through the `references` service, with the person's key), or a linked
  // document is committed here (0236). The minute's rounds at their resting pace while the device saves its battery,
  // and none offline (0389: roundDue); news of a change still starts one.

  /** When the last round began. */
  let lastRound = 0;
  const keep = () => {
    lastRound = Date.now();
    void syncLinks().catch((e: Error) => ctx.log(`could not keep linked notes in step: ${e.message}`));
  };
  let soon: ReturnType<typeof setTimeout> | null = null;
  const nudge = () => {
    if (soon) return;
    soon = setTimeout(() => {
      soon = null;
      keep();
    }, 2000);
    soon.unref?.();
  };
  let watching: (() => void) | null = null;
  const tick = async () => {
    if (roundDue(ctx.budget(), lastRound)) keep();
    try {
      const refs = service();
      const any = !!refs && (await linkedDocs()).length > 0;
      if (any && !watching) watching = refs!.watch(nudge);
      if (!any && watching) {
        watching();
        watching = null;
      }
    } catch (e) {
      ctx.log(`could not watch for changes to linked notes: ${(e as Error).message}`);
    }
  };
  // Only on a host that is the person's own: on any other, their key is not reached, and nothing is kept in step.
  const here = !!service();
  // A linked document committed (its room's version, an edit here): sent a moment after, not at the next minute (0236).
  const offCommit = here
    ? ctx.on('commit', async ({ paths }) => {
        if (!paths.length) return;
        const docs = await linkedDocs().catch(() => []);
        if (docs.some((d) => paths.includes(d.path))) nudge();
      })
    : null;
  const timer = here ? setInterval(() => void tick(), LINK_SYNC_MS) : null;
  timer?.unref?.();
  const first = here ? setTimeout(() => void tick(), 5000) : null;
  first?.unref?.();
  const stop = () => {
    if (timer) clearInterval(timer);
    if (first) clearTimeout(first);
    if (soon) clearTimeout(soon);
    offCommit?.();
    watching?.();
    watching = null;
  };

  // ---------------------------------------------------------------------------
  // Notes edited in place

  /** The keys notes edited in place cite their items by, while the workspace is open: key → item's address. */
  const noteKeys = new Map<string, string>();

  /** A key for an item, for a note edited in place: the workspace's, else its own, else one made; kept for writing it back. */
  const keyForItem = async (libs: OpenedLibrary[], uri: string): Promise<string | null> => {
    for (const [k, u] of noteKeys) if (u === uri) return k;
    const all = await citedIn();
    const cited = all.find((c) => c.id === uri);
    const found = cited ? null : await findItem(libs, uri);
    if (!cited && !found) return null;
    const taken = new Set([...noteKeys.keys(), ...all.map((c) => c.key)]);
    const own = found?.item.citationKey;
    const key = cited?.key ?? (own && !taken.has(own) && /^[\p{L}\p{N}_][\p{L}\p{N}_:.#$%&+?<>~/-]*$/u.test(own) ? own : makeKey(found!.item.csl, taken));
    noteKeys.set(key, uri);
    return key;
  };

  /** The note read for editing in place: each item it cites given a key first. */
  const readForEditing = async (libs: OpenedLibrary[], uri: string) => {
    for (const l of libs) {
      const first = await l.library.note?.(uri, () => null);
      if (!first) continue;
      const keys = new Map<string, string>();
      for (const u of first.cites) {
        const k = await keyForItem(libs, u);
        if (k) keys.set(u, k);
      }
      return { l, read: (await l.library.note!(uri, (u) => keys.get(u) ?? null))! };
    }
    return null;
  };

  /** The writing for a note edited in place: the keys given here, and the workspace's. */
  const noteWriting = async (libs: OpenedLibrary[], markdown: string) => {
    const w = await writingFor(libs, markdown);
    const data = new Map<string, CslItem>();
    for (const [key, uri] of noteKeys) {
      if (!markdown.includes(`@${key}`) && !markdown.includes(`@{${key}}`)) continue;
      const f = await findItem(libs, uri);
      if (f) data.set(uri, f.item.csl);
    }
    return { uriOf: (key: string) => noteKeys.get(key) ?? w.uriOf(key), itemData: (uri: string) => data.get(uri) ?? w.itemData(uri) };
  };

  const draftOf = (refs: ReferencesService, uri: string) => refs.kept(`drafts/${createHash('sha256').update(uri).digest('hex').slice(0, 32)}`);
  const readDraft = async (refs: ReferencesService, uri: string): Promise<Draft | null> => {
    try {
      const text = await draftOf(refs, uri).read();
      return text ? (JSON.parse(text) as Draft) : null;
    } catch {
      return null;
    }
  };
  const keepDraft = (refs: ReferencesService, uri: string, d: Draft) => draftOf(refs, uri).write(JSON.stringify(d));
  const dropDraft = (refs: ReferencesService, uri: string) => draftOf(refs, uri).remove();

  const libsHere = async () => {
    const { libs } = await personal();
    return libs;
  };

  const routes: FeatureRoute[] = [
    // ── Links between documents and notes
    //
    //   GET  links              the workspace's linked documents, and how each stands
    //   POST links/sync         kept in step now: how each stands after
    //   POST links/take-over    { path }: a link kept in step from another computer, kept in step here instead
    //   POST links/unlink       { path }: the field taken out of its header (both stay)
    //   POST note/link          { id, folder }: a document made from the note, linked to it

    route('GET', 'links', async (): Promise<FeatureResponse> => ({ body: { links: (await statusList()) as unknown as Json } })),

    route('POST', 'links/sync', async (): Promise<FeatureResponse> => {
      await personal();
      await syncLinks();
      return { body: { links: (await statusList()) as unknown as Json } };
    }),

    // A link kept in step from another computer, taken over here (takeOverNote).
    route('POST', 'links/take-over', async ({ body, person }): Promise<FeatureResponse> => {
      const path = docPath(str((body as { path?: unknown } | undefined)?.path));
      if (!(await takeOverNote(path, person))) return fail(404, `${path} is not linked to a note.`);
      return { body: { links: (await statusList()) as unknown as Json } };
    }),

    route('POST', 'links/unlink', async ({ body, person }): Promise<FeatureResponse> => {
      const path = docPath(str((body as { path?: unknown } | undefined)?.path));
      if (!(await unlinkNote(path, person))) return fail(404, `${path} is not linked to a note.`);
      return { body: { ok: true } };
    }),

    route('POST', 'note/link', async ({ body, person }): Promise<FeatureResponse> => {
      const libs = await libsHere();
      const b = (body ?? {}) as { id?: unknown; folder?: unknown };
      const id = str(b.id);
      if (!id) return fail(400, 'Say which note');
      const who = kept(person);
      const already = (await linkedDocs()).find((d) => d.note === id);
      if (already) return { body: { path: already.path, already: true } };
      const folder = folderOf(str(b.folder));
      const found = await readNote(libs, id, null, who);
      if (!found) return fail(404, 'None of your libraries switched on has that note.');
      const { l, read, keys } = found;
      if (read.why?.length) return fail(409, `This note cannot be kept in step with a document: ${read.why.join('; ')}. Copy it into the workspace instead.`);
      const named = docOfNote(read.markdown);
      const name = named.title ?? read.note.title ?? 'Note';
      const path = pathForTitle(name, '.md', folder, await ctx.list());
      // Its images beside it, once its path is known; the note read again showing them from there.
      let markdown = read.markdown;
      if (read.images?.length) {
        const src = await bringImages(l, id, path, read.images, who, asNow);
        markdown = (await l.library.note!(id, (u) => keys.get(u) ?? null, { imageSrc: src }))!.markdown;
      }
      const { body: text, titled } = docOfNote(markdown);
      const linkedBy = Object.entries(linkerFields(ctx.me(), person)).map(([k, v]) => `${k}: ${JSON.stringify(v)}\n`).join('');
      const header = `---\ntitle: ${JSON.stringify(name)}\n${LINK_FIELD}: ${id}\n${linkedBy}---\n\n`;
      await ctx.create([{ path, text: header + text }], { message: `Link a note from ${l.source.label}: ${name}`, by: person });
      await keepLink(id, { version: read.note.version, base: markdown, titled, ...(who ? { by: who } : {}), path });
      said({ path, note: id, state: 'in-step', place: l.info.name });
      return { body: { path } };
    }),

    // ── Notes edited in place
    //
    //   GET  note/edit           ?id=: the note to edit, why it may not be (if not), what was typed and not yet taken
    //   POST note/save           { id, text, base, version }: what was typed, sent from the version it was read at
    //   GET  note/key            ?item=: a key for an item cited in a note edited in place (nothing written)
    //   POST note/link-document  { id, path }: a document of the workspace linked to a note there is already

    route('GET', 'note/edit', async ({ query }): Promise<FeatureResponse> => {
      const { refs, libs } = await personal();
      const uri = query.get('id') ?? '';
      const found = await readForEditing(libs, uri);
      if (!found) return fail(404, 'None of your libraries switched on has that note.');
      const { l, read } = found;
      const why = [
        ...(l.info.write ? [] : [`Your ${l.source.label} key may not change ${l.info.name}.`]),
        ...(l.info.write && !(await refs.editsOn(l)) ? [editsOff(l.source.label, l.info.name)] : []),
        ...(read.why ?? []).map((w) => `It holds ${w}, which the editor cannot keep the same.`),
      ];
      // What it lost on the way that is no reason not to edit it (0234: a note from an older editor of Zotero's): its
      // form, which saving writes as the library writes notes now. Said where it may be edited.
      const rewritten = why.length ? [] : read.lost.filter((w) => !(read.why ?? []).includes(w))
        .map((w) => `${w.charAt(0).toUpperCase()}${w.slice(1)}: saving writes it as ${l.source.label} writes notes now, as ${l.source.label} does once it is edited there, so its own layout may not all stay.`);
      const parent = read.note.parent ? await findItem(libs, read.note.parent) : null;
      return {
        body: {
          note: read.note, markdown: read.markdown, why, ...(rewritten.length ? { rewritten } : {}), label: l.source.label, library: l.info.name,
          item: parent ? String(parent.item.csl.title ?? '') : null, draft: await readDraft(refs, uri),
        } as unknown as Json,
      };
    }),

    route('POST', 'note/save', async ({ body }): Promise<FeatureResponse> => {
      const { refs, libs } = await personal();
      const b = (body ?? {}) as { id?: unknown; text?: unknown; base?: unknown; version?: unknown };
      const id = str(b.id);
      if (!id || typeof b.text !== 'string' || typeof b.base !== 'string' || !Number.isInteger(b.version)) return fail(400, 'Say the note, what was typed, the text it began from, and its version');
      const version = b.version as number;
      await keepDraft(refs, id, { text: b.text, base: b.base, version });
      const md = noteText();
      if (!md) return fail(409, 'No format here reads Markdown, so what was typed is kept on this computer and not sent.');
      if (md.conflicts(b.text)) return { body: { state: 'conflict', text: b.text, base: b.base, version } };
      // The note as it is now: the copies brought up to date first.
      for (const l of libs) await refs.refresh(l, { now: true });
      const found = await readForEditing(libs, id);
      if (!found) return fail(404, 'The note is not in your libraries switched on: what was typed is kept on this computer.');
      const { l, read } = found;
      const theirs = ending(read.markdown);
      let text = ending(b.text);
      let base = ending(b.base);
      let at = version;
      if (read.note.version !== version) {
        const merged = md.merge(base, text, theirs, [{ by: 'Kuraa' }, { by: l.source.label }]);
        text = merged.text;
        base = theirs;
        at = read.note.version;
        await keepDraft(refs, id, { text, base, version: at });
        if (merged.conflicts) return { body: { state: 'conflict', text, base, version: at } };
      }
      if (text === theirs) {
        await dropDraft(refs, id);
        return { body: { state: 'saved', text, base: theirs, version: at } };
      }
      if (!l.info.write || !l.library.updateNote) return { body: { state: 'not-sent', why: [`Your ${l.source.label} key may not change ${l.info.name}.`], text, base, version: at } };
      if (!(await refs.editsOn(l))) return { body: { state: 'not-sent', why: [editsOff(l.source.label, l.info.name)], text, base, version: at } };
      const r = await l.library.updateNote(id, text, at, await noteWriting(libs, text));
      if ('cannot' in r) return { body: { state: 'not-sent', why: r.cannot.map((c) => `It holds ${c}, which a note cannot.`), text, base, version: at } };
      if ('changed' in r) return { body: { state: 'waiting', text, base, version: at } };
      await dropDraft(refs, id);
      return { body: { state: 'saved', text, base: text, version: r.version } };
    }),

    route('GET', 'note/key', async ({ query }): Promise<FeatureResponse> => {
      const libs = await libsHere();
      const key = await keyForItem(libs, query.get('item') ?? '');
      if (!key) return fail(404, 'None of your libraries switched on has that item.');
      return { body: { key } };
    }),

    // A document of the workspace linked to a note there is already: the note's text the document's (the note is never
    // overwritten by linking; the document's own stays in its history).
    route('POST', 'note/link-document', async ({ body, person }): Promise<FeatureResponse> => {
      const libs = await libsHere();
      const b = (body ?? {}) as { id?: unknown; path?: unknown };
      const id = str(b.id);
      const path = docPath(str(b.path));
      if (!/\.(md|markdown)$/i.test(path)) return fail(400, 'Only a Markdown document can be linked to a note.');
      const md = textOf(path);
      if (!md) return fail(409, unreadable(path));
      const who = kept(person);
      const other = (await linkedDocs()).find((d) => d.note === id);
      if (other && other.path !== path) return fail(409, `The note is linked to ${other.path} already.`);
      const found = await readNote(libs, id, path, who);
      if (!found) return fail(404, 'None of your libraries switched on has that note.');
      const { l, read } = found;
      if (read.why?.length) return fail(409, `This note cannot be kept in step with a document: ${read.why.join('; ')}.`);
      const { title, body: text, titled } = docOfNote(read.markdown);
      const fields = { ...linkFields(id), ...UNLINKED, ...linkerFields(ctx.me(), person) };
      const message = `Link ${path} to a note in ${l.source.label}`;
      // What is being typed in it and not yet committed, committed first, with the link: the note's text written over
      // the document's straight away would take it with it, where the rest of its own text stays in its history.
      const live = await ctx.live(path);
      if (live !== null && live !== (await committedText(path))) await ctx.edit(path, (t) => (t === null ? null : md.withFields(t, fields)), { message, by: credited(who) });
      await ctx.edit(path, (t) => (t === null ? null : md.withFields(withBody(md, t, text, title), fields)), { message, by: credited(who) });
      await keepLink(id, { version: read.note.version, base: read.markdown, titled, ...(who ? { by: who } : {}), path });
      said({ path, note: id, state: 'in-step', place: l.info.name });
      return { body: { path } };
    }),

    // ── Notes made from documents, and copied into the workspace
    //
    //   POST note/new   { item, file }: a new note on an item, made from a document (it only adds; refused, saying why,
    //                   where a note cannot hold it), the document linked to it
    //   POST note/start { item }: a new note on an item, empty, to be written in place (0239: refused, saying why,
    //                   where the key may not write or editing the library's notes from Kuraa is off)
    //   POST note/copy  { id, folder }: made a document of its own (a copy, not linked), what it cites put in the
    //                   bibliography first

    route('POST', 'note/new', async ({ body, person }): Promise<FeatureResponse> => {
      const libs = await libsHere();
      const b = (body ?? {}) as { item?: unknown; file?: unknown };
      const found = await findItem(libs, str(b.item));
      if (!found) return fail(404, 'None of your libraries switched on has that item.');
      const l = found.l;
      if (!l.library.addNote) return fail(409, `${l.source.label} cannot be given notes here.`);
      if (!l.info.write) return fail(403, `Your ${l.source.label} key may not add notes to ${l.info.name}. Give it write access in ${l.source.label}’s settings, then add it again under Settings › Components › Reference libraries.`);
      const path = docPath(str(b.file));
      if (!/\.(md|markdown)$/i.test(path)) return fail(400, 'A note is made from a Markdown document.');
      const text = await ctx.read(path);
      if (text === null) return fail(404, `${path} is not there.`);
      const md = textOf(path);
      if (!md) return fail(409, unreadable(path));
      // Its title is the note's first line, as a library names notes; its header is not part of the note.
      const title = md.title(text);
      const bodyText = md.body(text);
      const markdown = `${title ? `# ${title}\n\n` : ''}${bodyText}`;
      if (!markdown.trim()) return fail(422, `Not sent to ${l.source.label}: the document has no text.`);
      // Its citations by the keys the workspace's bibliographies give them, each item's data with it, for its library to show.
      const byKey = new Map<string, Cited>();
      for (const c of await citedIn()) if (c.source === l.source.id && !byKey.has(c.key)) byKey.set(c.key, c);
      const data = new Map<string, CslItem>();
      for (const c of byKey.values()) {
        if (!markdown.includes(`@${c.key}`) && !markdown.includes(`@{${c.key}}`)) continue;
        const f = await findItem(libs, c.id, c.source);
        data.set(c.id, f?.item.csl ?? c.entry);
      }
      const r = await l.library.addNote(found.item.id, markdown, { uriOf: (key) => byKey.get(key)?.id ?? null, itemData: (uri) => data.get(uri) });
      if ('cannot' in r) return fail(422, `Not sent to ${l.source.label}: the document holds what a note cannot: ${r.cannot.join('; ')}.`);
      // The document linked to the note made from it: the two kept in step, and the Library opens it rather than a copy.
      let linkedTo: string | null = path;
      try {
        await ctx.setHeader(path, { ...linkFields(r.note.id), ...UNLINKED, ...linkerFields(ctx.me(), person) } as { [field: string]: Json }, { message: `Link ${path} to a new note in ${l.source.label}`, by: person });
        const keys = new Map((await citedIn()).map((c) => [c.id, c.key]));
        const read = await l.library.note?.(r.note.id, (uri) => keys.get(uri) ?? null);
        const who = kept(person);
        await keepLink(r.note.id, { version: read?.note.version ?? r.note.version, base: read?.markdown ?? markdown, titled: !!title, ...(who ? { by: who } : {}), path });
      } catch (e) {
        // Not theirs to change: the note is made, the document stays unlinked.
        ctx.log(`${path} was not linked to its new note: ${(e as Error).message}`);
        linkedTo = null;
      }
      return { body: { note: r.note as unknown as Json, linked: linkedTo } };
    }),

    // Started from the item's page (0239), as Zotero's own New Note: empty, then opened to be written in place, which
    // is why it is only made where what is typed in it may go to the library.
    route('POST', 'note/start', async ({ body }): Promise<FeatureResponse> => {
      const { refs, libs } = await personal();
      const found = await findItem(libs, str(((body ?? {}) as { item?: unknown }).item));
      if (!found) return fail(404, 'None of your libraries switched on has that item.');
      const l = found.l;
      if (!l.library.addNote || !l.library.updateNote) return fail(409, `${l.source.label} cannot be given notes here.`);
      if (!l.info.write) return fail(403, `Your ${l.source.label} key may not add notes to ${l.info.name}. Give it write access in ${l.source.label}’s settings, then add it again under Settings › Components › Reference libraries.`);
      if (!(await refs.editsOn(l))) return fail(409, editsOff(l.source.label, l.info.name));
      const r = await l.library.addNote(found.item.id, '', { uriOf: () => null });
      if ('cannot' in r) return fail(422, `Not sent to ${l.source.label}: ${r.cannot.join('; ')}.`);
      return { body: { note: r.note as unknown as Json } };
    }),

    route('POST', 'note/copy', async ({ body, person }): Promise<FeatureResponse> => {
      const libs = await libsHere();
      const b = (body ?? {}) as { id?: unknown; folder?: unknown };
      const id = str(b.id);
      let found: { l: OpenedLibrary; cites: string[] } | null = null;
      for (const l of libs) {
        const r = await l.library.note?.(id, () => null);
        if (r) {
          found = { l, cites: r.cites };
          break;
        }
      }
      if (!found) return fail(404, 'None of your libraries switched on has that note.');
      const { l } = found;
      const folder = folderOf(str(b.folder));
      // What it cites, put in the bibliography as citing does: its citations are then the workspace's own.
      const items: NonNullable<Awaited<ReturnType<typeof findItem>>>[] = [];
      for (const uri of found.cites) {
        const f = await findItem(libs, uri);
        if (f) items.push(f);
      }
      const keys = new Map<string, string>();
      if (items.length) {
        await ctx.edit(WORKSPACE_BIBLIOGRAPHY, (text) => {
          const before = readEntries(text, WORKSPACE_BIBLIOGRAPHY);
          let next = before;
          for (const f of items) {
            const r = withItem(next, f.item, f.l.source.id);
            next = r.entries;
            keys.set(f.item.id, r.key);
          }
          return next.length !== before.length || text === null ? entriesText(next) : text;
        }, { message: `Cite what a note from ${l.source.label} cites`, by: person });
      }
      // Its path, and its images beside it (fetched and committed first).
      const first = (await l.library.note!(id, () => null))!;
      const title = first.note.title || 'Note';
      const path = pathForTitle(title, '.md', folder, await ctx.list());
      const who = kept(person);
      const imageSrc = first.images?.length ? await bringImages(l, id, path, first.images, who, asNow) : undefined;
      const read = (await l.library.note!(id, (uri) => keys.get(uri) ?? null, imageSrc ? { imageSrc } : {}))!;
      // The note's first line is the document's title, in its header, as a document's is: not twice.
      const text = read.markdown.replace(new RegExp(`^#{1,6} ${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\n+`), '');
      // The workspace's own bibliography is read with every document (0195): the header need not name it.
      const header = `---\ntitle: ${JSON.stringify(title)}\n---\n\n`;
      await ctx.create([{ path, text: header + text }], { message: `Copy a note from ${l.source.label}: ${title}`, by: person });
      return { body: { path, lost: read.lost as unknown as Json } };
    }),
  ];

  const outside: OutsideLinks = { statuses: linkViews, sync: syncLinks, unlink: unlinkNote, takeOver: takeOverNote };
  return { routes, outside, stop };
}

