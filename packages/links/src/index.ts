// Links between documents (docs/decisions/0182-links-between-documents.md): a
// document carries a permanent id in its header (`kuraa-document-id`), and a link
// names it (`<doc:k7f3q2>`, `[words](doc:k7f3q2)`). Nothing in a link changes
// when its document is renamed, retitled or moved, so no other document is ever
// written for it.
//
// Its host half keeps, on this device, which document carries which id: read
// from the documents' headers, brought up to date from what changes here, in a
// merge, or on the disk (Finder, git outside the app), never kept in the
// workspace. Its client halves are told when that changes.
//
//   its routes   GET ids        where each id is ({ ids, titles, twice }: IdLookup)
//                GET id?path=   the id a document carries now, or null
//                GET linked-from?path=   the documents that link to one ({ documents: { path, title }[] })
//                GET headings?path=      a document's headings as it is now, and what they were renamed from
//                GET bookmarks, POST bookmarks   the workspace's bookmarks (0210: `.kuraa-bookmarks.yml`), set whole
import { contribute, defineHost, NEW_DOCUMENT, OUTSIDE_LINKS, RENDER_LINKS, WORKSPACE_INDEX_SERVICE, type WorkspaceContext, type FeatureResponse, type OutsideLinkView, type RenderOf, type ResolvedLinks, type WorkspaceIndexService } from '@kuraa/feature-kit/host';
import { importOf, isImportPath, IMPORTED_FROM, type Imported } from '@kuraa/kernel';
import { idFields, idInHeader, newDocumentId, type IdLookup } from './contract.js';
import { DocumentIds, type Carried } from './ids.js';
import { createHash } from 'node:crypto';
import { LinksCache, linksTo } from './linked.js';
import { anchorNow, HeadingBook, headingsOf, type Heading } from './headings.js';
import { S } from './strings.js';
import { PROJECT_BOOKMARKS, readBookmarks, readBookmarksFile, writeBookmarksFile } from './bookmarks.js';

export { DocumentIds, type Carried } from './ids.js';
export { LinksCache, linksOut, linksTo, type LinksOut } from './linked.js';
export { anchorNow, HeadingBook, headingsOf, pandocIdentifier, reworded, type Heading } from './headings.js';
export { docHref, DOC_SCHEME, DOCUMENT_ID, ID_FIELD, idFields, idInHeader, newDocumentId, type IdLookup } from './contract.js';

/** A header is at a document's start: a file larger than this is not read for one (a book's worth of text). */
const MAX_BYTES = 4_000_000;

/** A path that names no file of a type with a header: a folder, most likely, or something the app does not open. */
const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);
const looksLikeFolder = (p: string) => !nameOf(p).includes('.');

/** The id and title a document's header gives it now (its room's text, else its file's); null for no id, or what has no header. */
async function carriedBy(ctx: WorkspaceContext, path: string, text?: string): Promise<Carried | null> {
  const type = ctx.typeOf(path);
  if (!type?.header || ctx.belongsTo(path) !== null) return null;
  const t = text ?? (await ctx.live(path)) ?? (await ctx.read(path, { maxBytes: MAX_BYTES }));
  const id = t === null ? null : idInHeader(type.header.read(t));
  return id === null ? null : { id, title: type.title?.read(t!) ?? null };
}

/** A document as a link may go to it: what its header carries (its id, its title), its headings, read from its text as it is now, and where it was imported from (0415). */
async function readDoc(ctx: WorkspaceContext, path: string, text?: string): Promise<{ carried: Carried | null; headings: Heading[] | null; imported?: Imported | null }> {
  const type = ctx.typeOf(path);
  if (!type?.header || ctx.belongsTo(path) !== null) return { carried: null, headings: null };
  const t = text ?? (await ctx.live(path)) ?? (await ctx.read(path, { maxBytes: MAX_BYTES }));
  const fields = t === null ? null : type.header.read(t);
  const id = idInHeader(fields);
  if (t === null || id === null) return { carried: null, headings: null };
  const imported = isImportPath(path) ? importOf(fields) : null;
  return { carried: { id, title: type.title?.read(t) ?? null }, headings: headingsOf(type.parse(t).doc, t), imported };
}

/** The banner over a document imported from another workspace (0415): where from, read only, as of when, who imported it. */
export function importView(path: string, i: Imported, me: string | null): OutsideLinkView {
  const workspace = i.workspace ?? S.anotherWorkspace;
  return {
    path,
    field: IMPORTED_FROM,
    source: workspace,
    label: S.importedFrom(workspace),
    about: S.importedAbout(workspace, i.path),
    name: null,
    both: false,
    by: i.by ? { name: i.by.name, you: !!me && i.by.id === me } : null,
    keptHere: false,
    state: 'pinned',
    ...(i.at ? { at: i.at } : {}),
  };
}

/** Which of several documents carrying one id a link goes to: the workspace's own before an import (0415), else the first by path. */
export const firstOwn = (paths: string[]): string => paths.find((p) => !isImportPath(p)) ?? paths[0]!;

/** The ids `doc:` links name in a text, and the headings after them (and anything else written as one: only links are resolved by what is found). */
const DOC_IDS = /\bdoc:([A-Za-z0-9][A-Za-z0-9_-]{0,63})(?:#([^\s#<>()[\]"'`\\]{1,200}))?/g;

/**
 * Links to documents in what is about to be rendered (0182): to a document's section of a book, where it is in
 * it; else its words alone, an autolink (`<doc:…>`) its document's title as it is now. One no document here
 * carries the id of: its words as written.
 */
export function resolvedLinks(of: RenderOf, lookup: Pick<IdLookup, 'ids' | 'titles' | 'headings' | 'aliases'>): ResolvedLinks {
  const out: ResolvedLinks = {};
  for (const m of of.text.matchAll(DOC_IDS)) {
    const href = `doc:${m[1]}${m[2] ? `#${m[2]}` : ''}`;
    if (href in out) continue;
    const path = lookup.ids[m[1]!] ?? null;
    const begins = path ? of.anchors[path] : undefined;
    const title = path ? lookup.titles[path] || nameOf(path) : null;
    if (!m[2] || !path) {
      out[href] = { to: begins ? `#${begins}` : null, text: title };
      continue;
    }
    // A heading in it, followed through what it was renamed from: in a book, there; else its words with the document's.
    const headings = lookup.headings?.[path] ?? [];
    const now = anchorNow(m[2], headings, lookup.aliases?.[path]);
    const heading = now ? headings.find((h) => h.anchor === now) : undefined;
    out[href] = { to: begins ? `#${now ?? begins}` : null, text: heading ? `${title} › ${heading.text}` : title };
  }
  return out;
}

export const linksFeature = defineHost({
  id: 'links',
  // The workspace's index (0196, step 14): what links to a document, read once for every component.
  // The workspace's bookmarks (0210), the one file it writes.
  files: () => [PROJECT_BOOKMARKS],
  workspace(ctx) {
    const ids = new DocumentIds();
    /** Documents imported from other workspaces (0415), by path: where each is from, for its banner. */
    const imports = new Map<string, Imported>();
    /** Linked documents' headings, and what they were renamed from, as this device saw them (the aliases kept on it). */
    let book = new HeadingBook();
    const loaded = ctx.kept('aliases').json().then((saved) => void (book = new HeadingBook(saved)), () => undefined);
    /** Where each id is, each such document's title, headings and what they were renamed from. */
    const lookup = (): IdLookup => {
      const l = ids.lookup(firstOwn);
      const headings: NonNullable<IdLookup['headings']> = {};
      const aliases: NonNullable<IdLookup['aliases']> = {};
      for (const p of new Set(Object.values(l.ids))) {
        const h = book.of(p);
        if (h) headings[p] = h.map(({ anchor, text, line }) => ({ anchor, text, line }));
        const a = book.aliasesOf(p);
        if (Object.keys(a).length) aliases[p] = a;
      }
      return { ...l, headings, aliases };
    };
    /** A document as read now: its id and title, and its headings (any reworded kept as aliases, on this device). */
    const note = (path: string, r: { carried: Carried | null; headings: Heading[] | null; imported?: Imported | null }) => {
      ids.set(path, r.carried);
      if (r.imported) imports.set(path, r.imported);
      else imports.delete(path);
      if (book.note(path, r.carried ? r.headings : null)) void ctx.kept('aliases').setJson(book.saved()).catch(() => undefined);
    };
    let sent = '';
    /** Its client halves told, where any id has moved, come or gone, or a linked document's headings changed. */
    const told = () => {
      const now = JSON.stringify(lookup());
      if (now === sent) return;
      sent = now;
      ctx.tell({ ids: true });
    };
    // One thing at a time, in the order things happened.
    const inTurn = ctx.serial();
    const then = (work: () => Promise<void>): Promise<void> =>
      inTurn(async () => {
        try {
          await work();
          told();
        } catch (e) {
          ctx.log(`links: ${(e as Error).message}`);
        }
      });
    /** Once what was asked for before is done. */
    const settled = () => inTurn(async () => undefined);
    const readAll = () => then(async () => {
      await loaded;
      ids.clear();
      imports.clear();
      book.clear();
      for (const path of await ctx.list()) note(path, await readDoc(ctx, path));
    });
    const read = (paths: readonly string[]) => {
      // A folder renamed or deleted outside the app is said as the folder alone: everything is read again.
      if (paths.some(looksLikeFolder)) return readAll();
      return then(async () => {
        for (const path of paths) note(path, await readDoc(ctx, path));
      });
    };
    /** Whether every document has been read once: until then, which ids are taken is not known (0189). */
    let allRead = false;
    /** Documents made, while it was not known, with an id of their own: looked at once it is. */
    const unsure: { path: string; id: string }[] = [];
    const ready = readAll().then(() => {
      allRead = true;
      // One made meanwhile with the id another document here carries (a copy): given one of its own, as a copy is.
      void then(async () => {
        for (const { path, id } of unsure.splice(0)) {
          // As its file says now (it may not have been read yet), and whoever else carries the id.
          if ((await carriedBy(ctx, path))?.id !== id) continue;
          const l = ids.lookup();
          const of = (l.twice[id] ?? (l.ids[id] ? [l.ids[id]] : [])).find((p) => p !== path);
          if (!of) continue;
          try {
            await ctx.setHeader(path, idFields(newDocumentId()), { message: S.copyGiven(path, of) });
          } catch (e) {
            ctx.log(`links: ${path}, a copy of ${of}, kept its id: ${(e as Error).message}`);
          }
        }
      });
    });
    /** Each document's links, kept while its text is the same: Linked from parses only what changed. */
    const outgoing = new LinksCache((text) => createHash('sha1').update(text).digest('hex'));

    /**
     * A copy made on this device outside the app (Finder, an editor's Save As) carries its original's id: given one of
     * its own, by this device alone, where the original is still there with it (else it was moved, not copied). One
     * that comes by a merge keeps it: two devices would each give it another (a link goes to the first by path).
     */
    const copiesOnDisk = (paths: readonly string[]) => {
      if (paths.some(looksLikeFolder)) return readAll();
      const copies: { path: string; of: string }[] = [];
      return then(async () => {
        const before = ids.lookup().ids;
        for (const path of paths) note(path, await readDoc(ctx, path));
        for (const path of paths) {
          const id = ids.idOf(path);
          const of = id ? before[id] : undefined;
          if (!id || !of || of === path) continue;
          const there = await readDoc(ctx, of);
          if (there.carried?.id === id) {
            copies.push({ path, of });
            continue;
          }
          // Moved, not copied: where it was, as it is now. The watcher may never say that path went: one the app made
          // and another program moved away a moment later (chokidar tells of a file gone only once it has seen it come).
          note(of, there);
        }
      }).then(async () => {
        for (const { path, of } of copies) {
          try {
            await ctx.setHeader(path, idFields(newDocumentId()), { message: S.copyGiven(path, of) });
          } catch (e) {
            ctx.log(`links: ${path}, a copy of ${of}, kept its id: ${(e as Error).message}`);
          }
        }
      });
    };

    const stops = [
      ctx.on('save', ({ path, text }) => then(async () => note(path, await readDoc(ctx, path, text)))),
      // What links to what may have changed too (a document's text): its client halves' Linked from asks again.
      ctx.on('commit', ({ paths }) => read(paths).then(() => ctx.tell({ texts: true }))),
      ctx.on('merge', ({ paths }) => read(paths).then(() => ctx.tell({ texts: true }))),
      ctx.on('rename', ({ from, to, folder }) => then(async () => {
        ids.move(from, to, folder);
        for (const [p, i] of [...imports]) {
          if (p !== from && !(folder && p.startsWith(`${from}/`))) continue;
          imports.delete(p);
          // Moved out of the imports folder: a document of the workspace's own from then.
          const now = p === from ? to : `${to}${p.slice(from.length)}`;
          if (isImportPath(now)) imports.set(now, i);
        }
        book.move(from, to, folder);
        void ctx.kept('aliases').setJson(book.saved()).catch(() => undefined);
      })),
      ctx.on('delete', ({ path, folder }) => then(async () => {
        ids.remove(path, folder);
        for (const p of [...imports.keys()]) if (p === path || (folder && p.startsWith(`${path}/`))) imports.delete(p);
        book.remove(path, folder);
        void ctx.kept('aliases').setJson(book.saved()).catch(() => undefined);
      })),
      ctx.on('disk', ({ paths, all }) => (all ? readAll() : copiesOnDisk(paths))),
    ];

    return {
      // Documents imported from other workspaces (0415): each one's banner. Nothing kept in step, nothing to unlink.
      contributes: [
        contribute(OUTSIDE_LINKS, {
          statuses: async () => {
            await ready;
            await settled();
            return [...imports].sort(([a], [b]) => (a < b ? -1 : 1)).map(([path, i]) => importView(path, i, ctx.me()));
          },
          sync: async () => undefined,
          unlink: async () => false,
        }),
        // A document made here is given its id as it is made (0182), in its first version: no change of anyone else's
        // later. One that comes with an id of its own keeps it, unless a document here has it already (a copy).
        contribute(NEW_DOCUMENT, {
          fields(path, text) {
            const type = ctx.typeOf(path);
            if (!type?.header || ctx.belongsTo(path) !== null) return null;
            const own = idInHeader(type.header.read(text));
            // Its own kept, unless a document here has it already; not known yet as the host starts: looked at once it is.
            if (own && !allRead) {
              unsure.push({ path, id: own });
              return null;
            }
            if (own && !(own in ids.lookup().ids)) return null;
            return idFields(newDocumentId());
          },
        }),
        // Links to documents in a render (Preview, Export, Compile): to their sections of a book, else words alone.
        contribute(RENDER_LINKS, {
          resolve: async (of) => {
            await ready;
            await settled();
            return resolvedLinks(of, lookup());
          },
        }),
      ],
      routes: [
        {
          // A document's headings as it is now (any document: the [[…# list, before it is given an id), and what they were renamed from.
          method: 'GET',
          path: 'headings',
          handle: async ({ query }): Promise<FeatureResponse> => {
            const path = query.get('path') ?? '';
            if (!path || path.startsWith('/') || path.split('/').some((s) => s === '..' || s === '.')) return { status: 400, body: { message: 'path: a document of the workspace' } };
            const type = ctx.typeOf(path);
            const text = type ? (await ctx.live(path)) ?? (await ctx.read(path, { maxBytes: MAX_BYTES })) : null;
            if (!type || text === null) return { status: 404, body: { message: `No document ${path} here` } };
            await ready;
            const headings = headingsOf(type.parse(text).doc, text).map(({ anchor, text: words, level, line }) => ({ anchor, text: words, level, line }));
            return { body: { headings, aliases: book.aliasesOf(path) } };
          },
        },
        {
          // What links to a document (0182): every document this device holds, read as it is now and parsed.
          method: 'GET',
          path: 'linked-from',
          handle: async ({ query }): Promise<FeatureResponse> => {
            const path = query.get('path') ?? '';
            if (!path || path.startsWith('/') || path.split('/').some((s) => s === '..' || s === '.')) return { status: 400, body: { message: 'path: a document of the workspace' } };
            await ready;
            await settled();
            // The workspace's index (0196, step 14), which reads each document once as it changes, for every component:
            // those linking to it by its path or by the id it carries.
            const index = ctx.service<WorkspaceIndexService>(WORKSPACE_INDEX_SERVICE);
            if (index) {
              const documents = (await index.linksTo(path)).map((d) => ({ path: d.path, title: d.title }));
              return { body: { documents } };
            }
            // A core without the index (none before 2.14): each document read and parsed here.
            const id = ids.idOf(path);
            const documents: { path: string; title: string | null }[] = [];
            const all = (await ctx.list()).sort();
            outgoing.keepOnly(all);
            for (const from of all) {
              const type = ctx.typeOf(from);
              if (from === path || !type?.title || ctx.belongsTo(from) !== null) continue;
              const text = (await ctx.live(from)) ?? (await ctx.read(from, { maxBytes: MAX_BYTES }));
              if (text === null) continue;
              if (linksTo(outgoing.of(from, text, () => type.parse(text).doc), path, id)) documents.push({ path: from, title: type.title.read(text) });
            }
            return { body: { documents } };
          },
        },
        {
          // The id a document carries now (its room's text, else its file's), before one is given it: never written over.
          method: 'GET',
          path: 'id',
          handle: async ({ query }): Promise<FeatureResponse> => {
            const path = query.get('path') ?? '';
            if (!path || path.startsWith('/') || path.split('/').some((s) => s === '..' || s === '.')) return { status: 400, body: { message: 'path: a document of the workspace' } };
            return { body: { id: (await carriedBy(ctx, path))?.id ?? null } };
          },
        },
        {
          // The workspace's bookmarks (0210).
          method: 'GET',
          path: 'bookmarks',
          handle: async (): Promise<FeatureResponse> => ({ body: { bookmarks: readBookmarksFile(await ctx.read(PROJECT_BOOKMARKS)) } }),
        },
        {
          // The workspace's bookmarks set, whole (none: the file taken away), and everyone's pages told.
          method: 'POST',
          path: 'bookmarks',
          handle: async ({ body, person }): Promise<FeatureResponse> => {
            const list = readBookmarks((body as { bookmarks?: unknown } | undefined)?.bookmarks);
            const was = await ctx.read(PROJECT_BOOKMARKS);
            if (JSON.stringify(readBookmarksFile(was)) !== JSON.stringify(list) || (was === null) !== !list.length) {
              await ctx.write(PROJECT_BOOKMARKS, list.length ? writeBookmarksFile(list) : null, { by: person });
              ctx.tell({ bookmarks: true });
            }
            return { body: { bookmarks: list } };
          },
        },
        {
          method: 'GET',
          path: 'ids',
          handle: async (): Promise<FeatureResponse> => {
            await ready;
            await settled();
            return { body: lookup() as unknown as FeatureResponse['body'] };
          },
        },
      ],
      close: () => stops.forEach((s) => s()),
    };
  },
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default linksFeature;
