// The links' routes (0417 §8), defined once: its host part serves them (./index.ts) and its pages ask them
// (./client.ts, ./linkedPanel.ts, ./BookmarksSection.vue), each typed from the same object.
import { defineRoute } from '@kuraa-writer/feature-kit';
import { z } from 'zod';

/** A document of the workspace, by its path: relative, and never stepping out of it. */
const documentPath = z.string().refine((p) => !!p && !p.startsWith('/') && !p.split('/').some((s) => s === '..' || s === '.'), 'a document of the workspace');
const ofDocument = z.object({ path: documentPath });

/** What a document's headings were renamed from, as this device saw them reworded: old anchor → new. */
const Aliases = z.record(z.string(), z.string());

/** Where each id is ({ ids, titles, twice }: IdLookup), each such document's headings and what they were renamed from. */
export const IDS = defineRoute({
  method: 'GET',
  path: 'ids',
  reply: z.object({
    ids: z.record(z.string(), z.string()),
    titles: z.record(z.string(), z.string().nullable()),
    twice: z.record(z.string(), z.array(z.string())),
    headings: z.record(z.string(), z.array(z.object({ anchor: z.string(), text: z.string(), line: z.number().nullable() }))).optional(),
    aliases: z.record(z.string(), Aliases).optional(),
  }),
});

/** The id a document carries now, or null. */
export const ID = defineRoute({
  method: 'GET',
  path: 'id',
  query: ofDocument,
  reply: z.object({ id: z.string().nullable() }),
});

/** The documents that link to one. */
export const LINKING_DOCUMENTS = defineRoute({
  method: 'GET',
  path: 'linked-from',
  query: ofDocument,
  reply: z.object({ documents: z.array(z.object({ path: z.string(), title: z.string().nullable() })) }),
});

/** A document's headings as it is now, and what they were renamed from. */
export const HEADINGS = defineRoute({
  method: 'GET',
  path: 'headings',
  query: ofDocument,
  reply: z.object({
    headings: z.array(z.object({ anchor: z.string(), text: z.string(), level: z.number(), line: z.number().nullable() })),
    aliases: Aliases,
  }),
});

const Bookmarks = z.object({ bookmarks: z.array(z.string()) });

/** The workspace's bookmarks (0210: `.kuraa-bookmarks.yml`). */
export const BOOKMARKS = defineRoute({ method: 'GET', path: 'bookmarks', reply: Bookmarks });

/** The workspace's bookmarks set, whole (none: the file taken away): those kept, as they were read. */
export const SET_BOOKMARKS = defineRoute({ method: 'POST', path: 'bookmarks', body: Bookmarks, reply: Bookmarks });
