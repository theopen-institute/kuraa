// Links between documents (docs/decisions/0179-links-between-documents.md): a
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
import { defineFeature, type FeatureContext, type FeatureResponse } from '@kuraa/feature-kit/host';
import { ID_FIELD, idInHeader, newDocumentId } from './contract.js';
import { DocumentIds, type Carried } from './ids.js';
import { S } from './strings.js';

export { DocumentIds, type Carried } from './ids.js';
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
    const ready = readAll();

    const stops = [
      ctx.on('save', ({ path, text }) => then(async () => void ids.set(path, await carriedBy(ctx, path, text)))),
      ctx.on('commit', ({ paths }) => read(paths)),
      ctx.on('merge', ({ paths }) => read(paths)),
      ctx.on('rename', ({ from, to, folder }) => then(async () => void ids.move(from, to, folder))),
      ctx.on('delete', ({ path, folder }) => then(async () => void ids.remove(path, folder))),
      ctx.on('disk', ({ paths, all }) => (all ? readAll() : read(paths))),
    ];

    return {
      // A document made here is given its id as it is made (0179), in its first version: no change of anyone else's
      // later. One that comes with an id of its own keeps it, unless a document here has it already (a copy).
      newDocument(path, text) {
        const type = ctx.typeOf(path);
        if (!type?.header || ctx.belongsTo(path) !== null) return null;
        const own = idInHeader(type.header.read(text));
        if (own && !(own in ids.lookup().ids)) return null;
        return { [ID_FIELD]: newDocumentId() };
      },
      routes: [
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
