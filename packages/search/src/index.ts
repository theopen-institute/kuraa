// Search (docs/decisions/0089-preview-search-and-outline-are-components.md, 0124, 0154): every text file of the
// workspace, and open documents as they are being typed; PDFs by their text, as the host reads it (0213). Its host
// half searches, through the feature contract alone: by words, from an index it keeps of them (./workspace.ts), or
// for exact text, read from the files (./search.ts).
//
//   its routes   GET search?q=<words, "phrases">&from=<n>   by words: a page of files, after the first n
//                GET search?q=<text>&case=1                    the text exactly as typed (Match case)
//                GET properties                                what it can be narrowed by: fields and values in use (0217)
//   it writes    nothing
import { defineFeature, type Json } from '@kuraa/feature-kit/host';
import { badQuery, searchExact } from './search.js';
import { WorkspaceIndex } from './workspace.js';
import { PROPERTIES } from './contract.js';

export type { SearchFile, SearchLine, SearchResult } from './search.js';
export type { Comparison, Condition } from './keys.js';
export type { PropertyInfo, PropertyKind, PropertyList } from './properties.js';

/** The index is built this long after a workspace opens: not in the way of its opening. */
const BUILD_AFTER_MS = 2000;

export const searchFeature = defineFeature({
  id: 'search',
  label: 'Search',
  description: 'Search every file of the workspace (⇧⌘F).',
  onByDefault: true,
  // Properties other components add (0218).
  provides: [PROPERTIES],
  open(ctx) {
    const index = new WorkspaceIndex(ctx);
    const stops = [
      ctx.on('open', ({ path }) => index.opened(path)),
      ctx.on('save', ({ path, text }) => index.saved(path, text)),
      ctx.on('merge', ({ paths }) => index.changed(paths)),
      ctx.on('disk', ({ paths, all }) => index.changed(paths, all)),
    ];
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
          const result = req.query.get('case') === '1' ? await searchExact(ctx, query, (p) => index.hasShown(p)) : await index.search(query, from);
          return { body: result as unknown as Json };
        },
      }, {
        method: 'GET',
        path: 'properties',
        handle: async () => ({ body: (await index.properties()) as unknown as Json }),
      }],
      async close() {
        clearTimeout(timer);
        for (const stop of stops) stop();
        await index.close();
      },
    };
  },
});
