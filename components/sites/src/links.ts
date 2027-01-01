// A site linked to a place of the workspace, a folder or the whole workspace (decision 0873): declared once, in the
// place (`.kuraa-link`, as a tablet's folder link is, 0465: the kind, the site's address and name, who linked it, the
// documents left out), and kept in step by the linker's Kuraa alone, as any link is (0191): by the computer it was linked
// on (0967), as this computer keeps beside the person's keys (`here`), so that a `.kuraa-link` another member writes,
// whoever it names, has no one's Kuraa read their site into it. The site is canonical: each
// round, its documents are made, written again, moved or taken away in the place as the site has them now, and its own
// files (settings, tags, people) written in the site's folder. Step 1 keeps it one way: what is changed here is put
// back as the site has it at the next round (a document deleted here is made again, one moved or renamed is moved
// back); a document edited here is written over when the site's changes.
//
// A link claims only what its kind lays out in the place: each collection's folder (Posts, Pages) and the site's own
// folder (Site), never the place's other folders or files, so a workspace whose top is linked to a site holds other
// writing too, and another link (a tablet's folder) beside them. A site has no folders of its own: where each document
// goes in its collection's folder is its kind's to say (a post by its year, a draft among the drafts), the same on every
// computer.
//
// A round reads what changed, not what is linked: the site listed (a few requests), each document read and written only
// where its version there is not the one last written here (kept on the linker's computer, `kept('sites', { yours:
// true })`), ten a batch, as many as five minutes allow, the rest at the next round.
import type { Json, NewFile, OutsideLinks, OutsideLinkView, Person, WorkspaceContext } from '@kuraa-writer/host-kit';
import { LINKED_DOCUMENTS_SERVICE } from '@kuraa-writer/host-kit';
import { byView, fieldIn, linkerFields, linkerOf, sniffImage, UNLINKED, whose, writingFields, type Linker } from '@kuraa-writer/feature-kit/workspace';
import type { SiteConnection, SiteConnections, SiteDocument, SiteKindView, SiteLinkView, SiteListed } from './contract.js';
import { documentField, documentText, fileName, fileNameOf, headerValue, htmlPage, imagesIn, keepable, MOST_IMAGES, placeName, rawHtml, siteField, withImagesHere } from './writing.js';

/** The file declaring a place's link (0465's name: an app's file about its folder, 0093, not shown). */
export const LINK_FILE = '.kuraa-link';
/** Documents read and written in a batch: the made ones committed together. */
export const SITE_BATCH = 10;
/** How long a round brings documents in before it leaves the rest to the next. */
export const SITE_FILL_MS = 5 * 60_000;

/** A place's link, as its file declares it and where it is. */
export interface SiteLink {
  /** The workspace's folder, without a slash at its end; `''` for the whole workspace. */
  path: string;
  kind: string;
  /** The site's address, as its credential was entered with it. */
  site: string;
  /** The site's name when it was linked. */
  name: string;
  by: Linker | null;
  /** The site's documents unlinked here: not brought in again. */
  left: string[];
  /** The site's drafts come here too (1108): only when asked for. A link made before says nothing, and has them as it did. */
  drafts: boolean;
}

/** The place a link file declares a link for: its folder, `''` for the top; null where the file is not a link file. */
const placeOfFile = (file: string): string | null => (file === LINK_FILE ? '' : file.endsWith(`/${LINK_FILE}`) ? file.slice(0, -(LINK_FILE.length + 1)) : null);

/** A link file's declaration read, where it is a site's; null otherwise (a tablet's folder link, 0465, among them). */
export function readDeclared(file: string, text: string | null): SiteLink | null {
  const path = placeOfFile(file);
  if (path === null || text === null) return null;
  let d: Record<string, unknown>;
  try {
    d = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (!d || typeof d !== 'object' || typeof d.kind !== 'string' || typeof d.site !== 'string') return null;
  const left = Array.isArray(d.left) ? d.left.filter((x): x is string => typeof x === 'string') : [];
  return { path, kind: d.kind, site: d.site, name: typeof d.name === 'string' ? d.name : '', by: linkerOf(d), left, drafts: d.drafts !== false };
}

/** A link file's text: its declaration, as JSON people can read. */
export const declared = (l: { kind: string; site: string; name: string; left: string[]; drafts: boolean }, linker: Record<string, string>) =>
  `${JSON.stringify({ kind: l.kind, site: l.site, name: l.name, ...linker, drafts: l.drafts, left: l.left }, null, 2)}\n`;

/** A place as people read it: its folder, or the whole workspace. */
export const shownPlace = (path: string) => (path ? `${path}/` : 'the whole workspace');

/** The folders a site's link claims in its place: each collection's, and the site's own. */
export const claimsOf = (path: string, kind: Pick<SiteKindView, 'collections' | 'siteFolder'>) =>
  [...kind.collections.map((c) => c.folder), kind.siteFolder].map((f) => (path ? `${path}/${f}` : f));

/**
 * Whether the workspace holds nothing yet (1085): no file but Kuraa's and other apps' own (a name beginning with a dot).
 * Only then may a site be linked to all of it: elsewhere it goes in a folder, never among the workspace's own writing.
 */
export const isEmpty = (files: readonly string[]) => !files.some((f) => !f.split('/').some((p) => p.startsWith('.')));

/** Whether two folders are one, or one is inside the other (`''`, the top, holds every folder). */
const overlap = (a: string, b: string) => a === b || !a || !b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`);

/**
 * What to delete for a link's documents to go with it (1086): the fewest folders and files that cover what the link made
 * (its documents, each with its own files, and the site's folder), and hold nothing else. A folder with a file of the
 * person's own in it stays, with that file. `at`: the place linked (`''`: the whole workspace, never deleted itself).
 */
export function madeByLink(at: string, files: readonly string[], documents: ReadonlySet<string>, siteFolder: string | null): string[] {
  const link = at ? `${at}/${LINK_FILE}` : LINK_FILE;
  const own = (f: string) => {
    if (documents.has(f) || f === link || (siteFolder && f.startsWith(`${siteFolder}/`))) return true;
    for (let i = f.indexOf('.files/'); i >= 0; i = f.indexOf('.files/', i + 1)) if (documents.has(f.slice(0, i))) return true;
    // What Kuraa keeps of a folder (its order): the folder's, not a file of anyone's.
    return f.slice(f.lastIndexOf('/') + 1).startsWith('.kuraa');
  };
  const cover = (folder: string, within: readonly string[]): string[] => {
    // Its own, and not only Kuraa's files of a folder.
    if (folder && within.every(own) && (folder === at || within.some((f) => documents.has(f) || (siteFolder && f.startsWith(`${siteFolder}/`))))) return [folder];
    const root = folder ? folder.length + 1 : 0;
    const folders = new Map<string, string[]>();
    const out: string[] = [];
    for (const f of within) {
      const slash = f.indexOf('/', root);
      if (slash < 0) {
        if (documents.has(f)) out.push(f);
        continue;
      }
      const sub = f.slice(0, slash);
      // A document's own files go with it.
      if (sub.endsWith('.files') && documents.has(sub.slice(0, -'.files'.length))) continue;
      folders.set(sub, [...(folders.get(sub) ?? []), f]);
    }
    for (const [sub, inside] of folders) out.push(...cover(sub, inside));
    return out;
  };
  return cover(at, at ? files.filter((f) => f.startsWith(`${at}/`)) : files).concat([...documents].filter((d) => at && !d.startsWith(`${at}/`)));
}

type State = SiteLinkView['state'];
interface Status { state: State; why: string[]; at: string | null; documents: number; waiting: number }

/**
 * How documents are made here (`made`): kept with the version each was written from, so that a document made before a
 * change to how they are made (Ghost's Unsplash images kept beside it, 2) is made again once, though the site's is the same.
 */
const MADE = 2;
const written = (version: string) => `${MADE}:${version}`;

/** What a link last had in step, on the linker's computer: each document's version there (`written`) and path here. */
interface Seen {
  docs: Record<string, { version: string; path: string }>;
}

/** A document of the place as it is here: where, and what it is on the site. */
interface Here { id: string; path: string }

/** The places of one workspace linked to a site: kept in step in its rounds (`round`), linked and undone from its routes. */
export function siteLinks(ctx: WorkspaceContext, sites: () => SiteConnections | null) {
  const queue = ctx.serial();
  /** The links as last read; null until they are. */
  let known: Map<string, SiteLink> | null = null;
  const statuses = new Map<string, Status>();
  /** The documents of each link missing from the site at the last round: taken away here only when missing two rounds running. */
  const missing = new Map<string, Set<string>>();

  const keyOf = (l: { kind: string; site: string }) => `${l.kind}:${l.site}`;
  const store = () => ctx.kept('sites', { yours: true });
  /**
   * What this computer keeps of its links: what each last had in step (`links`), the links made here (`here`: each
   * one's place, by `<kind>:<site>`; null where kept before 0967 said them), and the other declarations of each seen
   * beside it (`others`: never its own, so never followed to).
   */
  interface KeptLinks { seen: Record<string, Seen>; here: Record<string, string>; others: Record<string, string[]> }
  const readKept = async (): Promise<KeptLinks> => {
    try {
      const text = await store()?.read();
      const d = text ? (JSON.parse(text) as { links?: Record<string, Seen>; here?: Record<string, string>; others?: Record<string, string[]> }) : {};
      return { seen: d.links ?? {}, here: d.here && typeof d.here === 'object' ? d.here : {}, others: d.others && typeof d.others === 'object' ? d.others : {} };
    } catch {
      return { seen: {}, here: {}, others: {} };
    }
  };
  const writeKept = async (k: KeptLinks) => {
    await store()?.write(JSON.stringify({ links: k.seen, here: k.here, ...(Object.keys(k.others).length ? { others: k.others } : {}) }));
  };
  const readSeen = async () => (await readKept()).seen;
  const writeSeen = async (links: Record<string, Seen>) => {
    await writeKept({ ...(await readKept()), seen: links });
  };
  /**
   * Which declaration of each link made here is its own now (0967), as a round finds them: the one at its place, its
   * others remembered (`others`, those of them still there). Its own gone: followed to where its place was moved (here,
   * on another computer, by someone else) where that is the only declaration of its site, none other was seen beside it,
   * and its documents went with it; else forgotten here, never picked up later by another declaration (which would have
   * this computer read the site into it).
   */
  const settle = (links: Map<string, SiteLink>, here: Record<string, string>, kept: KeptLinks, files: Set<string>) => {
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
      const was = at ? `${at}/` : '';
      const now = to ? `${to}/` : '';
      const docs = Object.values(seen[k]?.docs ?? {}).map((d) => d.path).filter((p) => p.startsWith(was));
      if (to !== null && docs.some((p) => files.has(`${now}${p.slice(was.length)}`)) && !docs.some((p) => files.has(p))) {
        here[k] = to;
        continue;
      }
      delete here[k];
      delete seen[k];
    }
    for (const k of Object.keys(others)) if (!(k in here)) delete others[k];
  };
  /** Why a link this person may keep is not kept in step here: it was made on another computer (Library's words, 0191). */
  const elsewhereWhy = (by: Linker | null) =>
    [whose(ctx.me(), by) === 'you' ? 'Synced from your other computer.' : 'Synced from the computer it was linked on.'];

  const kindOf = (id: string) => sites()?.kinds().find((k) => k.id === id) ?? null;
  const labelOf = (id: string) => kindOf(id)?.label ?? id;
  const said = (path: string, s: Partial<Status> & { state: State }) => {
    const was = statuses.get(path);
    statuses.set(path, { why: [], documents: was?.documents ?? 0, waiting: 0, ...s, at: new Date().toISOString() });
  };

  /** The site links declared in the workspace now, read from their files. */
  const read = async (files?: string[]): Promise<Map<string, SiteLink>> => {
    const out = new Map<string, SiteLink>();
    for (const f of files ?? await ctx.list()) {
      if (placeOfFile(f) === null) continue;
      const l = readDeclared(f, await ctx.read(f));
      if (l) out.set(l.path, l);
    }
    known = out;
    return out;
  };

  /** Every link declared here, a site's or a device's (0465), with what it claims: a device's folder link its whole folder. */
  const everyClaim = async (files: string[]) => {
    const out: { path: string; site: string | null; claims: string[] }[] = [];
    for (const f of files) {
      const path = placeOfFile(f);
      if (path === null) continue;
      const text = await ctx.read(f);
      const l = readDeclared(f, text);
      if (l) {
        const kind = kindOf(l.kind);
        out.push({ path, site: l.site, claims: kind ? claimsOf(path, kind) : [path] });
        continue;
      }
      try {
        const d = JSON.parse(text ?? '') as { device?: unknown };
        if (typeof d?.device === 'string') out.push({ path, site: null, claims: [path] });
      } catch {
        // Not a link anything here reads.
      }
    }
    return out;
  };

  /** The documents of a link here: where it last wrote each, where it is still there, then those the core's headers name. */
  const documentsHere = async (l: SiteLink, files: Set<string>, seen: Seen | undefined): Promise<Map<string, string>> => {
    const out = new Map<string, string>();
    for (const [id, s] of Object.entries(seen?.docs ?? {})) if (files.has(s.path)) out.set(id, s.path);
    const found = (await ctx.service(LINKED_DOCUMENTS_SERVICE)?.find([documentField(l.kind)]).catch(() => [])) ?? [];
    for (const d of found) {
      if (fieldIn(d.fields, siteField(l.kind)) !== l.site || out.has(d.value) || [...out.values()].includes(d.path)) continue;
      out.set(d.value, d.path);
    }
    return out;
  };

  /** What a document of the site becomes here: its text, and its own files (its images, the site's record of it). */
  const made = async (l: SiteLink, c: SiteConnection, d: SiteDocument, path: string) => {
    const own = `${path.slice(path.lastIndexOf('/') + 1)}.files`;
    const recordName = `${l.kind}.json`;
    const taken = new Set([recordName]);
    const here = new Map<string, string>();
    const files: { name: string; bytes: Uint8Array }[] = [];
    let notKept = 0;
    for (const url of [...new Set([...imagesIn(d.html), ...(d.image ? [d.image] : [])])].slice(0, MOST_IMAGES)) {
      const got = await c.asset(url);
      if (!got || !keepable(got.bytes)) {
        notKept++;
        continue;
      }
      const name = fileNameOf(url, taken, sniffImage(got.bytes));
      taken.add(name);
      files.push({ name, bytes: got.bytes });
      here.set(url, `${own}/${name}`);
    }
    const converted = await ctx.convert(`${fileName(d.name)}.html`, new TextEncoder().encode(htmlPage(withImagesHere(d.html, here))));
    const body = converted.ok ? converted.markdown : rawHtml(d.html);
    const image = d.image ? here.get(d.image) ?? d.image : null;
    const fields: { [field: string]: Json } = {
      ...d.fields,
      ...(image ? { image } : {}),
      ...(d.url ? { url: d.url } : {}),
      [documentField(l.kind)]: d.id,
      [siteField(l.kind)]: l.site,
      ...(l.by ? linkerFields(l.by.id, { name: l.by.name }) : {}),
    };
    files.push({ name: recordName, bytes: new TextEncoder().encode(`${JSON.stringify(d.record, null, 2)}\n`) });
    return { text: documentText(d.title, fields, body), files, notKept, converted: converted.ok };
  };

  /**
   * One link kept as the site has it now: the site's own files written; each of its documents moved where its kind
   * lays it out, written again where it changed there, made where it is not here; those gone there two rounds running
   * taken away here. What is in step now, and how many are still to bring in.
   */
  const keep = async (l: SiteLink, kind: SiteKindView, c: SiteConnection, files: string[], deadline: number, seen: Seen | undefined): Promise<{ next: Seen; waiting: number }> => {
    const label = kind.label;
    const root = l.path ? `${l.path}/` : '';
    const why: string[] = [];
    const listing = new Set(files);

    // The site's own files, in its folder, where they differ from what is there.
    const own = await c.files();
    const ownFolder = `${root}${kind.siteFolder}`;
    const wanted = own.files.map((f) => ({ path: `${ownFolder}/${fileName(f.name)}`, text: f.text }));
    const there = files.filter((f) => f.startsWith(`${ownFolder}/`));
    let same = there.length === wanted.length;
    for (const w of wanted) if (same) same = (await ctx.read(w.path)) === w.text;
    if (!same && wanted.length) await ctx.replaceFolder(ownFolder, wanted, { message: `From ${label}: ${l.name || l.site}’s own files` });
    for (const u of own.unread) why.push(`${u.name} not read: ${u.why}`);

    const listed = await c.list();
    const folderOf = new Map(kind.collections.map((x) => [x.id, x.folder]));
    const wantAt = (x: SiteListed) => `${root}${[folderOf.get(x.collection) ?? placeName(x.collection), ...x.place.map(placeName)].join('/')}/${fileName(x.name)}.md`;
    const docs = await documentsHere(l, listing, seen);
    const paths = new Set(docs.values());
    const left = new Set(l.left);
    const next: Seen = { docs: {} };
    const toWrite: { x: SiteListed; path: string; make: boolean }[] = [];

    /** A free path for a document: where its kind lays it out, else with a number, where something else is there. */
    const freePath = async (x: SiteListed, at: string): Promise<{ path: string; ours: boolean }> => {
      if (!listing.has(at)) return { path: at, ours: false };
      // Ours already, as its header says, and not yet found by the core's headers (just made, say).
      if (headerValue((await ctx.read(at)) ?? '', documentField(l.kind)) === x.id) return { path: at, ours: true };
      for (let n = 2; ; n++) {
        const p = at.replace(/\.md$/, `-${n}.md`);
        if (!listing.has(p)) return { path: p, ours: false };
      }
    };

    for (const x of listed) {
      if (left.has(x.id)) continue;
      const want = wantAt(x);
      let at = docs.get(x.id);
      // A draft not asked for (1108): not brought in; one here already (published once, or asked for then) is followed as ever.
      if (x.draft && !l.drafts && !at) continue;
      if (at && at !== want) {
        // Moved here, or there (a draft published, its year): moved where the site's kind lays it out, if that is free.
        if (listing.has(want)) why.push(`${at} is not moved to ${want}, where something else is.`);
        else {
          await ctx.rename(at, want, { message: `From ${label}: ${x.name} moved as on the site` });
          listing.delete(at);
          listing.add(want);
          paths.delete(at);
          paths.add(want);
          at = want;
        }
      }
      if (!at) {
        const free = await freePath(x, want);
        if (free.ours) {
          at = free.path;
          paths.add(at);
        } else {
          listing.add(free.path);
          toWrite.push({ x, path: free.path, make: true });
          continue;
        }
      }
      if (seen?.docs[x.id]?.version !== written(x.version)) toWrite.push({ x, path: at, make: false });
      else next.docs[x.id] = { version: written(x.version), path: at };
    }

    // Gone from the site two rounds running: taken away here, as the file tree deletes (undoable).
    const onSite = new Set(listed.map((x) => x.id));
    const missed = missing.get(l.path) ?? new Set<string>();
    const now = new Set<string>();
    for (const [id, at] of docs) {
      if (onSite.has(id) || left.has(id)) continue;
      if (!missed.has(id)) {
        now.add(id);
        next.docs[id] = seen?.docs[id] ?? { version: '', path: at };
        continue;
      }
      await ctx.remove(at, { message: `From ${label}: ${at.slice(at.lastIndexOf('/') + 1).replace(/\.md$/, '')} is no longer on the site` });
    }
    missing.set(l.path, now);

    // Read and written, ten a batch, while there is time; the made ones of a batch in one commit.
    let done = 0;
    let notKept = 0;
    let unconverted = 0;
    while (done < toWrite.length && Date.now() < deadline) {
      const batch = toWrite.slice(done, done + SITE_BATCH);
      const read = new Map((await c.read(batch.map((b) => b.x.id))).map((d) => [d.id, d]));
      const creates: NewFile[] = [];
      for (const b of batch) {
        const d = read.get(b.x.id);
        if (!d) continue;
        const m = await made(l, c, d, b.path);
        notKept += m.notKept;
        if (!m.converted) unconverted++;
        if (b.make) creates.push({ path: b.path, text: m.text }, ...m.files.map((f) => ({ path: `${b.path}.files/${f.name}`, bytes: f.bytes })));
        else await ctx.edit(b.path, () => m.text, { message: `From ${label}: ${d.title}`, files: m.files.map((f) => ({ name: f.name, data: f.bytes })) });
        next.docs[d.id] = { version: written(d.version), path: b.path };
      }
      if (creates.length) {
        const n = creates.filter((f) => f.text !== undefined).length;
        await ctx.create(creates, { message: n === 1 ? `From ${label}: ${batch[0]!.x.name}` : `From ${label}: ${n} documents of ${l.name || l.site}` });
      }
      done += batch.length;
    }
    // Those left for the next round: as they were, so that they are read then.
    for (const b of toWrite.slice(done)) {
      const was = seen?.docs[b.x.id];
      if (was && !b.make) next.docs[b.x.id] = { version: was.version, path: b.path };
    }
    if (notKept) why.push(`${notKept === 1 ? 'An image' : `${notKept} images`} not copied here, and shown from ${notKept === 1 ? 'its' : 'their'} own address.`);
    if (unconverted) why.push(`${unconverted === 1 ? 'A document is' : `${unconverted} documents are`} kept as HTML.`);
    const waiting = toWrite.length - done;
    said(l.path, { state: waiting ? 'filling' : 'in-step', why, documents: Object.keys(next.docs).length, waiting });
    return { next, waiting };
  };

  /** Every place this person links, kept as its site has it now (one round; another waits for it). Whether some are still filling. */
  const round = () => queue(async (): Promise<{ more: boolean }> => {
    const svc = sites();
    if (!svc) return { more: false };
    const files = await ctx.list();
    const links = await read(files);
    if (!links.size) return { more: false };
    const me = ctx.me();
    const kept = await readKept();
    const seen = kept.seen;
    const here = kept.here;
    settle(links, here, kept, new Set(files));
    const deadline = Date.now() + SITE_FILL_MS;
    let more = false;
    let failed: Error | null = null;
    for (const l of links.values()) {
      const label = labelOf(l.kind);
      if (l.by && whose(me, l.by) === 'other') {
        said(l.path, { state: 'elsewhere', why: [`Synced by ${l.by.name}’s Kuraa.`] });
        continue;
      }
      // Not made here (0967): left to the computer it was made on, whoever the declaration names. Nothing asked of the site.
      if (here[keyOf(l)] !== l.path) {
        said(l.path, { state: 'elsewhere', why: elsewhereWhy(l.by) });
        continue;
      }
      try {
        const kind = kindOf(l.kind);
        if (!kind) {
          said(l.path, { state: 'problem', why: [`Turn on the ${l.kind} component in Settings › Components.`] });
          continue;
        }
        const account = await svc.account(l.kind);
        const c = account ? await svc.connection(l.kind) : null;
        if (!account || !c) {
          said(l.path, { state: 'problem', why: [`Enter your ${label} site’s address and key in Settings › Connections.`] });
          continue;
        }
        if (account.address !== l.site) {
          said(l.path, { state: 'problem', why: [`Your ${label} key is for ${account.address}, not ${l.site}.`] });
          continue;
        }
        const kept = await keep(l, kind, c, await ctx.list(), deadline, seen[keyOf(l)]);
        seen[keyOf(l)] = kept.next;
        if (kept.waiting) more = true;
      } catch (e) {
        failed = e as Error;
        const was = statuses.get(l.path);
        if (!(was?.state === 'problem' && was.why[0] === failed.message)) ctx.log(`could not keep ${shownPlace(l.path)} in step with ${l.site}: ${failed.message}`);
        said(l.path, { state: 'problem', why: [failed.message] });
      }
    }
    const linkedNow = new Set([...links.values()].map(keyOf));
    for (const k of Object.keys(seen)) if (!linkedNow.has(k)) delete seen[k];
    for (const k of Object.keys(here)) if (!linkedNow.has(k)) delete here[k];
    for (const k of Object.keys(kept.others)) if (!(k in here)) delete kept.others[k];
    await writeKept({ ...kept, here });
    if (failed && !more) throw failed;
    return { more };
  });

  /**
   * The person's site of a kind linked to a place (`''`: the whole workspace): declared there, kept in step from the
   * next round. Refused, in words, where it cannot be: no credential for it here, the place linked already or inside a
   * place another link claims, a folder it would claim claimed by another or holding files already, the site linked
   * elsewhere here already; or the whole of a workspace that holds files (1085).
   */
  const link = (kindId: string, path: string, by: Person | null) => queue(async () => {
    const svc = sites();
    if (!svc) throw new Error('Link sites from a computer of yours that has the site’s key.');
    const kind = svc.kinds().find((k) => k.id === kindId);
    if (!kind) throw new Error(`The ${kindId} component is not on.`);
    const account = await svc.account(kindId);
    if (!account) throw new Error(`Enter your ${kind.label} site’s address and key first, in Settings › Connections.`);
    const at = path.trim().replace(/^\/+|\/+$/g, '');
    if (at.split('/').some((p) => p === '.' || p === '..' || (at && !p) || p.startsWith('.'))) throw new Error(`${at}/ can’t be linked. Choose another folder.`);
    const files = await ctx.list();
    if (!at && !isEmpty(files)) throw new Error('This workspace already has files. Link the site to a folder, or to a new, empty workspace.');
    const claims = claimsOf(at, kind);
    for (const o of await everyClaim(files)) {
      if (o.path === at) throw new Error(`${shownPlace(at)} is linked already.`);
      if (o.site === account.address) throw new Error(`${account.name} is linked already, to ${shownPlace(o.path)}.`);
      if (o.claims.some((c) => !c || at === c || at.startsWith(`${c}/`))) throw new Error(`${at}/ is inside ${shownPlace(o.path)}, which is linked already.`);
      const both = claims.find((c) => o.claims.some((x) => overlap(x, c)));
      if (both) throw new Error(`${both}/ is part of ${shownPlace(o.path)}, which is linked already.`);
    }
    const full = claims.find((c) => files.some((f) => f.startsWith(`${c}/`)));
    if (full) throw new Error(`${full}/ already has files. Choose another folder, or move them first.`);
    const file = at ? `${at}/${LINK_FILE}` : LINK_FILE;
    const kept = await readKept();
    const here = kept.here;
    await ctx.create([{ path: file, text: declared({ kind: kindId, site: account.address, name: account.name, left: [], drafts: false }, linkerFields(ctx.me(), by)) }], { message: `Link ${account.name} (${kind.label}) to ${shownPlace(at)}`, by });
    // Made here: kept in step here from the next round (0967).
    here[keyOf({ kind: kindId, site: account.address })] = at;
    await writeKept({ ...kept, here });
    await read();
    said(at, { state: 'waiting', documents: 0 });
    return { path: at };
  });

  /**
   * A place's link undone: each of its documents the workspace's own from now (its link's fields taken out, one commit),
   * the declaration taken away; or, asked to (1086), what the link made deleted with it, as the file tree deletes
   * (undoable), and nothing the person put there.
   */
  const unlink = (path: string, by: Person | null, o: { documents?: boolean } = {}) => queue(async () => {
    const at = path.trim().replace(/^\/+|\/+$/g, '');
    const links = await read();
    const l = links.get(at);
    if (!l) throw new Error(`${shownPlace(at)} is not linked to a site.`);
    const kept = await readKept();
    const seen = kept.seen;
    const here = kept.here;
    const files = new Set(await ctx.list());
    // Its documents as this computer last wrote them, where it was made here; else those its site's headers name, unless
    // it is a second declaration of a site linked here (0967), whose documents are that link's.
    const second = here[keyOf(l)] !== undefined && here[keyOf(l)] !== l.path && [...links.values()].some((x) => keyOf(x) === keyOf(l) && here[keyOf(x)] === x.path);
    const docs = second ? new Map<string, string>() : await documentsHere(l, files, here[keyOf(l)] === l.path ? seen[keyOf(l)] : undefined);
    const strip = writingFields({ [documentField(l.kind)]: null, [siteField(l.kind)]: null });
    let whole = false;
    if (o.documents) {
      // Its site's own files too, but for a second declaration, whose they are not.
      const kind = second ? null : kindOf(l.kind);
      const going = second ? [] : madeByLink(at, [...files], new Set(docs.values()), kind ? `${at ? `${at}/` : ''}${kind.siteFolder}` : null);
      for (const p of going) await ctx.remove(p, { message: `Unlink ${shownPlace(at)} from ${l.name || l.site}: ${p} deleted`, by });
      // The place itself, where it held nothing else: the declaration went with it.
      whole = !!at && going.includes(at);
    } else if (docs.size) await ctx.setHeaders([...docs.values()].map((p) => ({ path: p, fields: { ...strip, ...UNLINKED } as { [field: string]: Json } })), { message: `Unlink ${shownPlace(at)} from ${l.name || l.site}: its documents copies now`, by });
    if (!whole) await ctx.remove(at ? `${at}/${LINK_FILE}` : LINK_FILE, { message: `Unlink ${shownPlace(at)} from ${l.name || l.site}`, by });
    if (here[keyOf(l)] === l.path) {
      delete seen[keyOf(l)];
      delete here[keyOf(l)];
      delete kept.others[keyOf(l)];
    } else if (kept.others[keyOf(l)]) {
      // A second declaration taken away by the person: no longer one beside it.
      kept.others[keyOf(l)] = kept.others[keyOf(l)]!.filter((p) => p !== l.path);
    }
    await writeKept({ ...kept, here });
    statuses.delete(at);
    missing.delete(at);
    await read();
  });

  /** Whether a link's site brings its drafts here too (1108), said in its file: from the next round. Those here stay either way. */
  const drafts = (path: string, on: boolean, by: Person | null) => queue(async () => {
    const l = (await read()).get(path);
    if (!l) throw new Error(`${shownPlace(path)} is not linked to a site.`);
    if (l.drafts === on) return;
    const file = path ? `${path}/${LINK_FILE}` : LINK_FILE;
    await ctx.edit(file, (t) => (readDeclared(file, t) ? `${JSON.stringify({ ...(JSON.parse(t!) as object), drafts: on }, null, 2)}\n` : t), { message: `${on ? 'Bring' : 'Leave out'} the drafts of ${l.name || l.site}`, by });
    await read();
  });

  /** The links, as the page shows them. */
  const views = async (): Promise<SiteLinkView[]> => {
    const me = ctx.me();
    const links = await read();
    const here = (await readKept()).here;
    return [...links.values()].map((l) => {
      const s = statuses.get(l.path);
      const other = !!(l.by && whose(me, l.by) === 'other');
      // Kept here (0967): made here, as this computer keeps it.
      const mine = !other && here[keyOf(l)] === l.path;
      return {
        path: l.path, kind: { id: l.kind, label: labelOf(l.kind) }, site: l.site, name: l.name,
        by: byView(me, l.by, mine), state: mine ? s?.state ?? 'waiting' : 'elsewhere', why: !mine && !other && s?.state !== 'elsewhere' ? elsewhereWhy(l.by) : s?.why ?? [], at: s?.at ?? null,
        documents: s?.documents ?? 0, waiting: s?.waiting ?? 0, drafts: l.drafts,
      };
    });
  };

  /** Each linked document here, by its link, and whether this computer keeps it in step: from what was last written, where it is still there. */
  const linkedHere = async (): Promise<{ l: SiteLink; doc: Here; keptHere: boolean }[]> => {
    const { seen, here } = await readKept();
    // By the link made here alone (0967): another declaring the same site has none of its documents. With none, the
    // files are not listed: every page asks this every few seconds, and a listing is git's look at the whole workspace.
    const links = [...(known ?? await read()).values()];
    const mine = links.filter((l) => here[keyOf(l)] === l.path);
    const out: { l: SiteLink; doc: Here; keptHere: boolean }[] = [];
    // A link kept in step elsewhere (1152): its documents by their headers, as the core has read them, one for each site.
    // Shown only, as where it is kept: what is written in one here is written over as the site next changes.
    for (const l of new Map(links.filter((x) => !(keyOf(x) in here)).map((x) => [keyOf(x), x])).values()) {
      const found = (await ctx.service(LINKED_DOCUMENTS_SERVICE)?.find([documentField(l.kind)]).catch(() => [])) ?? [];
      for (const d of found) if (fieldIn(d.fields, siteField(l.kind)) === l.site && !l.left.includes(d.value)) out.push({ l, doc: { id: d.value, path: d.path }, keptHere: false });
    }
    if (!mine.length) return out;
    const files = new Set(await ctx.list());
    for (const l of mine) for (const [id, s] of Object.entries(seen[keyOf(l)]?.docs ?? {})) if (files.has(s.path)) out.push({ l, doc: { id, path: s.path }, keptHere: true });
    return out;
  };

  // The banner above each document of a place linked to a site, and a document's own unlinking.
  const outside: OutsideLinks = {
    statuses: async () => {
      const me = ctx.me();
      const out: OutsideLinkView[] = [];
      for (const { l, doc, keptHere } of await linkedHere()) {
        const label = labelOf(l.kind);
        const other = !!(l.by && whose(me, l.by) === 'other');
        const s = statuses.get(l.path);
        out.push({
          path: doc.path, field: documentField(l.kind), source: label, label: `Linked to ${l.name || l.site}`,
          about: `A document of your ${label} site ${l.name ? `${l.name} (${l.site})` : l.site}, linked with ${shownPlace(l.path)}. Read only here.`,
          name: null, both: false, by: byView(me, l.by, keptHere && !other), keptHere: keptHere && !other,
          state: other || !keptHere ? 'elsewhere' : s?.state === 'in-step' || s?.state === 'filling' ? 'in-step' : s?.state === 'problem' ? 'problem' : 'waiting',
          ...(s?.why.length ? { why: s.why } : other || keptHere ? {} : { why: elsewhereWhy(l.by) }), ...(s?.at ? { at: s.at } : {}),
        });
      }
      return out;
    },
    sync: async () => {
      await round();
    },
    unlink: async (path, by) => {
      const found = (await linkedHere()).find((x) => x.doc.path === path);
      if (!found) return false;
      const { l, doc } = found;
      await ctx.setHeader(path, { ...writingFields({ [documentField(l.kind)]: null, [siteField(l.kind)]: null }), ...UNLINKED } as { [field: string]: Json }, { message: `Unlink ${path} from ${l.name || l.site}`, by });
      await queue(async () => {
        const file = l.path ? `${l.path}/${LINK_FILE}` : LINK_FILE;
        await ctx.edit(file, (t) => {
          const now = readDeclared(file, t);
          if (!now || now.left.includes(doc.id)) return t;
          return `${JSON.stringify({ ...(JSON.parse(t!) as object), left: [...now.left, doc.id] }, null, 2)}\n`;
        }, { message: `Leave ${path} out of ${shownPlace(l.path)}` });
        const seen = await readSeen();
        delete seen[keyOf(l)]?.docs[doc.id];
        await writeSeen(seen);
        await read();
      });
      return true;
    },
  };

  /** Whether the whole workspace may be linked (isEmpty). */
  const empty = async () => isEmpty(await ctx.list());

  return { round, link, unlink, drafts, views, empty, outside };
}
