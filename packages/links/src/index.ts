// Links between documents (docs/decisions/0182-links-between-documents.md): a
// document carries a permanent id in its header (`document-id`), and a link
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
import { defineFeature, type FeatureContext, type FeatureResponse, type RenderOf, type ResolvedLinks } from '@kuraa/feature-kit/host';
import { ID_FIELD, idInHeader, newDocumentId } from './contract.js';
import { DocumentIds, type Carried } from './ids.js';
import { linksTo } from './linked.js';
import { S } from './strings.js';

export { DocumentIds, type Carried } from './ids.js';
export { linksTo } from './linked.js';
export { docHref, DOC_SCHEME, DOCUMENT_ID, ID_FIELD, idInHeader, newDocumentId, type IdLookup } from './contract.js';

/** A header is at a document's start: a file larger than this is not read for one (a book's worth of text). */
const MAX_BYTES = 4_000_000;

/** A path that names no file of a type with a header: a folder, most likely, or something the app does not open. */
const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);
const looksLikeFolder = (p: string) => !nameOf(p).includes('.');

/** The id and title a document's header gives it now (its room's text, else its file's); null for no id, or what has no header. */
async function carriedBy(ctx: FeatureContext, path: string, text?: string): Promise<Carried | null> {
  const type = ctx.typeOf(path);
  if (!type?.header || ctx.belongsTo(path) !== null) return null;
  const t = text ?? (await ctx.live(path)) ?? (await ctx.read(path, { maxBytes: MAX_BYTES }));
  const id = t === null ? null : idInHeader(type.header.read(t));
  return id === null ? null : { id, title: type.title?.read(t!) ?? null };
}

/** The ids `doc:` links name in a text (and anything else written as one: only links are resolved by what is found). */
const DOC_IDS = /\bdoc:([A-Za-z0-9][A-Za-z0-9_-]{0,63})/g;

/**
 * Links to documents in what is about to be rendered (0182): to a document's section of a book, where it is in
 * it; else its words alone, an autolink (`<doc:…>`) its document's title as it is now. One no document here
 * carries the id of: its words as written.
 */
export function resolvedLinks(of: RenderOf, lookup: { ids: { [id: string]: string }; titles: { [path: string]: string | null } }): ResolvedLinks {
  const out: ResolvedLinks = {};
  for (const m of of.text.matchAll(DOC_IDS)) {
    const href = `doc:${m[1]}`;
    if (href in out) continue;
    const path = lookup.ids[m[1]!] ?? null;
    const anchor = path ? of.anchors[path] : undefined;
    out[href] = { to: anchor ? `#${anchor}` : null, text: path ? lookup.titles[path] || nameOf(path) : null };
  }
  return out;
}

export const linksFeature = defineFeature({
  id: 'links',
  label: S.label,
  description: S.description,
  onByDefault: true,
  open(ctx) {
    const ids = new DocumentIds();
    let sent = '';
    /** Its client halves told, where any id has moved, come or gone. */
    const told = () => {
      const now = JSON.stringify(ids.lookup());
      if (now === sent) return;
      sent = now;
      ctx.tell({ ids: true });
    };
    // One thing at a time, in the order things happened.
    let queue: Promise<unknown> = Promise.resolve();
    const then = (work: () => Promise<void>): Promise<void> => {
      const next = queue.then(work).then(told, (e) => ctx.log(`links: ${(e as Error).message}`));
      queue = next;
      return next;
    };
    const readAll = () => then(async () => {
      ids.clear();
      for (const path of await ctx.list()) ids.set(path, await carriedBy(ctx, path));
    });
    const read = (paths: readonly string[]) => {
      // A folder renamed or deleted outside the app is said as the folder alone: everything is read again.
      if (paths.some(looksLikeFolder)) return readAll();
      return then(async () => {
        for (const path of paths) ids.set(path, await carriedBy(ctx, path));
      });
    };
    /** Whether every document has been read once: until then, which ids are taken is not known (0189). */
    let loaded = false;
    /** Documents made, while it was not known, with an id of their own: looked at once it is. */
    const unsure: { path: string; id: string }[] = [];
    const ready = readAll().then(() => {
      loaded = true;
      // One made meanwhile with the id another document here carries (a copy): given one of its own, as a copy is.
      void then(async () => {
        for (const { path, id } of unsure.splice(0)) {
          // As its file says now (it may not have been read yet), and whoever else carries the id.
          if ((await carriedBy(ctx, path))?.id !== id) continue;
          const l = ids.lookup();
          const of = (l.twice[id] ?? (l.ids[id] ? [l.ids[id]] : [])).find((p) => p !== path);
          if (!of) continue;
          try {
            await ctx.setHeader?.(path, { [ID_FIELD]: newDocumentId() }, { message: S.copyGiven(path, of) });
          } catch (e) {
            ctx.log(`links: ${path}, a copy of ${of}, kept its id: ${(e as Error).message}`);
          }
        }
      });
    });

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
        for (const path of paths) ids.set(path, await carriedBy(ctx, path));
        for (const path of paths) {
          const id = ids.idOf(path);
          const of = id ? before[id] : undefined;
          if (!id || !of || of === path || (await carriedBy(ctx, of))?.id !== id) continue;
          copies.push({ path, of });
        }
      }).then(async () => {
        for (const { path, of } of copies) {
          try {
            await ctx.setHeader?.(path, { [ID_FIELD]: newDocumentId() }, { message: S.copyGiven(path, of) });
          } catch (e) {
            ctx.log(`links: ${path}, a copy of ${of}, kept its id: ${(e as Error).message}`);
          }
        }
      });
    };

    const stops = [
      ctx.on('save', ({ path, text }) => then(async () => void ids.set(path, await carriedBy(ctx, path, text)))),
      // What links to what may have changed too (a document's text): its client halves' Linked from asks again.
      ctx.on('commit', ({ paths }) => read(paths).then(() => ctx.tell({ texts: true }))),
      ctx.on('merge', ({ paths }) => read(paths).then(() => ctx.tell({ texts: true }))),
      ctx.on('rename', ({ from, to, folder }) => then(async () => void ids.move(from, to, folder))),
      ctx.on('delete', ({ path, folder }) => then(async () => void ids.remove(path, folder))),
      ctx.on('disk', ({ paths, all }) => (all ? readAll() : copiesOnDisk(paths))),
    ];

    return {
      // A document made here is given its id as it is made (0182), in its first version: no change of anyone else's
      // later. One that comes with an id of its own keeps it, unless a document here has it already (a copy).
      newDocument(path, text) {
        const type = ctx.typeOf(path);
        if (!type?.header || ctx.belongsTo(path) !== null) return null;
        const own = idInHeader(type.header.read(text));
        // Its own kept, unless a document here has it already; not known yet as the host starts: looked at once it is.
        if (own && !loaded) {
          unsure.push({ path, id: own });
          return null;
        }
        if (own && !(own in ids.lookup().ids)) return null;
        return { [ID_FIELD]: newDocumentId() };
      },
      // Links to documents in a render (Preview, Export, Compile): to their sections of a book, else words alone.
      renderLinks: async (of) => {
        await ready;
        await queue;
        return resolvedLinks(of, ids.lookup());
      },
      routes: [
        {
          // What links to a document (0182): every document this device holds, read as it is now and parsed.
          method: 'GET',
          path: 'linked-from',
          handle: async ({ query }): Promise<FeatureResponse> => {
            const path = query.get('path') ?? '';
            if (!path || path.startsWith('/') || path.split('/').some((s) => s === '..' || s === '.')) return { status: 400, body: { message: 'path: a document of the workspace' } };
            await ready;
            await queue;
            const id = ids.idOf(path);
            const documents: { path: string; title: string | null }[] = [];
            for (const from of (await ctx.list()).sort()) {
              const type = ctx.typeOf(from);
              if (from === path || !type?.title || ctx.belongsTo(from) !== null) continue;
              const text = (await ctx.live(from)) ?? (await ctx.read(from, { maxBytes: MAX_BYTES }));
              // Only what might link to it is parsed: its id, or its name, written in it.
              if (text === null || !((id && text.includes(id)) || text.includes(nameOf(path)) || text.includes(encodeURI(nameOf(path))))) continue;
              if (linksTo(type.parse(text).doc, from, path, id)) documents.push({ path: from, title: type.title.read(text) });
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
          method: 'GET',
          path: 'ids',
          handle: async (): Promise<FeatureResponse> => {
            await ready;
            await queue;
            return { body: ids.lookup() as unknown as FeatureResponse['body'] };
          },
        },
      ],
      close: () => stops.forEach((s) => s()),
    };
  },
});
