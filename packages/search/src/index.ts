// Search (docs/decisions/0089-preview-search-and-outline-are-components.md, 0124, 0154): every text file of the
// workspace, and open documents as they are being typed; PDFs by their text, as the host reads it (0213). Its host
// half searches, through the feature contract alone: by words, from an index it keeps of them (./workspace.ts), or
// for exact text, read from the files (./search.ts).
//
//   its routes   GET search?q=<words, "phrases">&from=<n>   by words: a page of files, after the first n
//                GET search?q=<text>&case=1                    the text exactly as typed (Match case)
//                GET search?q=<words>&list=1                   as a list (0220): up to 1,000 files, their values, no lines
//                GET properties                                what it can be narrowed by: fields and values in use (0217)
//                GET searches                                  the workspace's saved searches (0220)
//                POST searches { save: { name, query } } | { remove: name }   one saved, or taken away
//   it writes    .kuraa-searches.yml, the workspace's saved searches (0220)
import { defineHost, type FeatureResponse, type Json } from '@kuraa/feature-kit/host';
import { badQuery, searchExact } from './search.js';
import { KEPT, KEPT_FORMAT, WorkspaceIndex } from './workspace.js';
import { savedSearch, withoutSaved, withSaved, type SavedSearch } from './saved.js';
import { readSaved, SEARCHES_FILE, writeSaved } from './savedFile.js';

export type { SearchFile, SearchLine, SearchResult } from './search.js';
export type { Comparison, Condition } from './keys.js';
export type { PropertyInfo, PropertyKind, PropertyList } from './properties.js';
export { type SavedSearch } from './saved.js';
export { SEARCHES_FILE } from './savedFile.js';

/** The index is built this long after a workspace opens: not in the way of its opening. */
const BUILD_AFTER_MS = 2000;

export const searchFeature = defineHost({
  id: 'search',
  acknowledges: [{ name: 'MiniSearch', licence: 'MIT', url: 'https://lucaong.github.io/minisearch/', about: 'Searching a workspace.', group: 'documents' }],
  // Properties other components add (0218).
  // The workspace's saved searches (0220).
  files: () => [SEARCHES_FILE],
  // The index it keeps on this device (0203): kept at an older format, let go, to be made again.
  format: KEPT_FORMAT,
  migrate: (_from, ctx) => ctx.kept(KEPT).remove(),
  workspace(ctx) {
    const index = new WorkspaceIndex(ctx);
    const stops = [
      ctx.on('open', ({ path }) => index.opened(path)),
      ctx.on('save', ({ path, text }) => index.saved(path, text)),
      ctx.on('merge', ({ paths }) => index.changed(paths)),
      ctx.on('disk', ({ paths, all }) => index.changed(paths, all)),
      // Memory short (0401): the index let go of, kept on the disk, read back at the next search.
      ctx.onMemoryLow(() => void index.letGo().catch((e: unknown) => ctx.log(`could not let go of the index: ${(e as Error).message}`))),
      // Saved searches changed from elsewhere (a merge, the disk): pages told, to read them again.
      ctx.on('merge', ({ paths }) => {
        if (paths.includes(SEARCHES_FILE)) ctx.tell({ searches: true });
      }),
      ctx.on('disk', ({ paths, all }) => {
        if (all || paths.includes(SEARCHES_FILE)) ctx.tell({ searches: true });
      }),
    ];
    // Saved searches changed one at a time: each reads what the last wrote.
    let queue: Promise<unknown> = Promise.resolve();
    const inTurn = <T>(fn: () => Promise<T>): Promise<T> => {
      const next = queue.then(fn, fn);
      queue = next.catch(() => undefined);
      return next;
    };
    /** The saved searches, or why they cannot be read (the file is left as it is). */
    const saved = async (): Promise<{ searches: SavedSearch[]; problem?: string }> => {
      const list = readSaved(await ctx.read(SEARCHES_FILE));
      return list ? { searches: list } : { searches: [], problem: `${SEARCHES_FILE} is not saved searches as it stands: put it right, or take it away, to save searches again` };
    };
    const timer = setTimeout(() => void index.build().catch((e: unknown) => ctx.log(`could not index the workspace: ${(e as Error).message}`)), BUILD_AFTER_MS);
    timer.unref?.();
    return {
      routes: [{
        method: 'GET',
        path: 'search',
        handle: async (req) => {
          const query = req.query.get('q') ?? '';
          const bad = badQuery(query);
          if (bad) return { status: 400, body: { message: bad } };
          const from = Math.max(0, Number.parseInt(req.query.get('from') ?? '0', 10) || 0);
          const result = req.query.get('case') === '1' ? await searchExact(ctx, query, (p) => index.hasShown(p)) : await index.search(query, from, { list: req.query.get('list') === '1' });
          return { body: result as unknown as Json };
        },
      }, {
        method: 'GET',
        path: 'properties',
        handle: async () => ({ body: (await index.properties()) as unknown as Json }),
      }, {
        method: 'GET',
        path: 'searches',
        handle: async (): Promise<FeatureResponse> => ({ body: (await saved()) as unknown as Json }),
      }, {
        // One search saved (in place of one of its name), or taken away; the file written and committed, pages told.
        method: 'POST',
        path: 'searches',
        handle: ({ body, person }): Promise<FeatureResponse> => inTurn(async () => {
          const b = (body ?? {}) as { save?: unknown; remove?: unknown };
          const save = b.save === undefined ? null : savedSearch(b.save);
          const remove = typeof b.remove === 'string' ? b.remove : null;
          if (!save && !remove) return { status: 400, body: { message: 'save: { name, query }, each something; or remove: a name' } };
          const now = await saved();
          if (now.problem) return { status: 409, body: { message: now.problem } };
          const next = save ? withSaved(now.searches, save) : withoutSaved(now.searches, remove!);
          if (JSON.stringify(next) !== JSON.stringify(now.searches)) {
            await ctx.write(SEARCHES_FILE, writeSaved(next), { by: person });
            ctx.tell({ searches: true });
          }
          return { body: { searches: next } as unknown as Json };
        }),
      }],
      async close() {
        clearTimeout(timer);
        for (const stop of stops) stop();
        await index.close();
      },
    };
  },
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default searchFeature;
