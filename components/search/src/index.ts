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
//                each defined once in ./routes.ts, for the host part and its pages
//   it writes    .kuraa-searches.yml, the workspace's saved searches (0220)
//   it tells     { found: true }: what a search finds may have changed (0593), a document written from its room, a
//                merge, the disk; pages showing one search again. { searches: true }: the saved searches changed
import { routeError } from '@kuraa-writer/feature-kit';
import { defineHost, route } from '@kuraa-writer/host-kit';
import { badQuery, searchExact } from './search.js';
import { KEPT, KEPT_FORMAT, WorkspaceIndex } from './workspace.js';
import { savedSearch, withoutSaved, withSaved, type SavedSearch } from './saved.js';
import { readSaved, SEARCHES_FILE, writeSaved } from './savedFile.js';
import { PROPERTIES, SAVE_SEARCH, SEARCH, SEARCHES } from './routes.js';

export type { SearchFile, SearchLine, SearchResult } from './search.js';
export type { Comparison, Condition } from './keys.js';
export type { PropertyInfo, PropertyKind, PropertyList } from './properties.js';
export { type SavedSearch } from './saved.js';
export { SEARCHES_FILE } from './savedFile.js';

/** The index is built this long after a workspace opens: not in the way of its opening. */
const BUILD_AFTER_MS = 2000;
/** Pages are told that what is found may have changed at most this often (0593): a room writes every few seconds as it is typed in. */
export const TELL_FOUND_MS = 500;

export const searchFeature = defineHost({
  id: 'search',
  acknowledges: [
    { name: 'MiniSearch', licence: 'MIT', url: 'https://lucaong.github.io/minisearch/', about: 'Searching a workspace.', group: 'documents' },
    { name: 'franc', licence: 'MIT', url: 'https://github.com/wooorm/franc', about: 'Telling which language a text is in, so that search suits it.', group: 'documents' },
    { name: 're2js', licence: 'MIT', url: 'https://github.com/le0pard/re2js', about: 'Searching by regular expressions, in time that keeps in step with the text.', group: 'documents' },
  ],
  // Properties other components add (0218).
  // The workspace's saved searches (0220).
  files: () => [SEARCHES_FILE],
  // The index it keeps on this device (0203): kept at an older format, let go, to be made again.
  format: KEPT_FORMAT,
  migrate: (_from, ctx) => ctx.kept(KEPT).remove(),
  workspace(ctx) {
    const index = new WorkspaceIndex(ctx);
    // What is found kept live (0593): pages showing a search are told, a moment after files change, to ask again.
    let foundTimer: ReturnType<typeof setTimeout> | undefined;
    const tellFound = () => {
      if (foundTimer) return;
      foundTimer = setTimeout(() => {
        foundTimer = undefined;
        ctx.tell({ found: true });
      }, TELL_FOUND_MS);
      foundTimer.unref?.();
    };
    const stops = [
      ctx.on('save', tellFound),
      ctx.on('merge', tellFound),
      ctx.on('disk', tellFound),
      ctx.on('rename', tellFound),
      ctx.on('delete', tellFound),
      ctx.on('commit', tellFound),
      ctx.on('open', ({ path }) => index.opened(path)),
      ctx.on('save', ({ path, text }) => index.saved(path, text)),
      ctx.on('merge', ({ paths }) => index.changed(paths)),
      ctx.on('commit', ({ paths }) => index.committed(paths)),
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
    const inTurn = ctx.serial();
    /** The saved searches, or why they cannot be read (the file is left as it is). */
    const saved = async (): Promise<{ searches: SavedSearch[]; problem?: string }> => {
      const list = readSaved(await ctx.read(SEARCHES_FILE));
      return list ? { searches: list } : { searches: [], problem: `${SEARCHES_FILE} can’t be read. Mend or delete it to save searches again.` };
    };
    const timer = setTimeout(() => void index.build().catch((e: unknown) => ctx.log(`could not index the workspace: ${(e as Error).message}`)), BUILD_AFTER_MS);
    timer.unref?.();
    return {
      routes: [
        route(SEARCH, async ({ query: { q = '', from = 0, case: exact, list } }) => {
          const bad = badQuery(q);
          if (bad) throw routeError('bad-request', bad);
          return exact ? await searchExact(ctx, q, (p) => index.hasShown(p)) : await index.search(q, from, { list: !!list });
        }),
        route(PROPERTIES, () => index.properties()),
        route(SEARCHES, () => saved()),
        // One search saved (in place of one of its name), or taken away; the file written and committed, pages told.
        route(SAVE_SEARCH, ({ body, person }) => inTurn(async () => {
          const save = body.save ? savedSearch(body.save) : null;
          const remove = body.remove ?? null;
          if (!save && !remove) throw routeError('bad-request', 'save: { name, query }, each something; or remove: a name');
          const now = await saved();
          if (now.problem) throw routeError('conflict', now.problem);
          const next = save ? withSaved(now.searches, save) : withoutSaved(now.searches, remove!);
          if (JSON.stringify(next) !== JSON.stringify(now.searches)) {
            await ctx.write(SEARCHES_FILE, writeSaved(next), { by: person });
            ctx.tell({ searches: true });
          }
          return { searches: next };
        })),
      ],
      async close() {
        clearTimeout(timer);
        clearTimeout(foundTimer);
        for (const stop of stops) stop();
        await index.close();
      },
    };
  },
});

// Its manifest's host module (0333): the feature, as a component from elsewhere gives one.
export default searchFeature;
