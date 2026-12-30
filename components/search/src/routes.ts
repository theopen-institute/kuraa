// Search's routes (0417 §8), defined once: its host part serves them (./index.ts) and its pages ask them
// (./SearchResults.vue, ./SavedPage.vue), each typed from the same object.
import { defineRoute } from '@kuraa-writer/feature-kit';
import { z } from 'zod';

const Condition = z.object({
  key: z.string(),
  op: z.enum([':', '<', '<=', '>', '>=']),
  value: z.string(),
  to: z.string().optional(),
  not: z.boolean(),
  from: z.string().optional(),
});

const SearchLine = z.object({
  line: z.number(),
  text: z.string(),
  marks: z.array(z.tuple([z.number(), z.number()])),
  at: z.number(),
  found: z.string(),
  page: z.number().optional(),
});

const SearchFile = z.object({
  path: z.string(),
  type: z.string().nullable(),
  title: z.string().nullable().optional(),
  live: z.boolean(),
  lines: z.array(SearchLine),
  more: z.boolean(),
  values: z.array(z.object({ key: z.string(), value: z.string() })).optional(),
  fields: z.array(z.object({
    key: z.string(),
    field: z.string(),
    value: z.union([z.boolean(), z.number(), z.string(), z.array(z.string()), z.null()]),
    imputed: z.literal(true).optional(),
    kind: z.enum(['checkbox', 'text', 'number', 'date', 'select', 'tags']).optional(),
    options: z.array(z.string()).optional(),
  })).optional(),
});

/**
 * By words (a page of files, after the first `from`), as a list (`list`, 0220: up to 1,000 files, their values, no
 * lines), or the text exactly as typed (`case`, Match case): SearchResult.
 */
export const SEARCH = defineRoute({
  method: 'GET',
  path: 'search',
  query: z.object({
    q: z.string().optional(),
    from: z.coerce.number().int().nonnegative().optional(),
    case: z.literal('1').optional(),
    list: z.literal('1').optional(),
  }),
  reply: z.object({
    mode: z.enum(['words', 'exact']),
    files: z.array(SearchFile),
    truncated: z.boolean(),
    total: z.number().nullable().optional(),
    conditions: z.array(Condition).optional(),
    reading: z.number().optional(),
    problem: z.string().optional(),
  }),
});

const PropertyInfo = z.object({
  key: z.string(),
  name: z.string().optional(),
  count: z.number(),
  kind: z.enum(['number', 'date', 'checkbox', 'tags', 'text']),
  values: z.array(z.object({ value: z.string(), count: z.number() })),
});

/** What a search can be narrowed by (0217): fields and values in use, and what other components add (PropertyList). */
export const PROPERTIES = defineRoute({
  method: 'GET',
  path: 'properties',
  reply: z.object({
    fields: z.array(PropertyInfo),
    added: z.array(PropertyInfo.extend({ about: z.string(), from: z.string() })).optional(),
    folders: z.array(z.string()),
    types: z.array(z.object({ id: z.string(), label: z.string(), count: z.number() })),
  }),
});

const SavedSearches = z.object({ searches: z.array(z.object({ name: z.string(), query: z.string() })) });

/** The workspace's saved searches (0220), or why they cannot be read (`problem`). */
export const SEARCHES = defineRoute({
  method: 'GET',
  path: 'searches',
  reply: SavedSearches.extend({ problem: z.string().optional() }),
});

/** One search saved (in place of one of its name), or taken away: the saved searches then. */
export const SAVE_SEARCH = defineRoute({
  method: 'POST',
  path: 'searches',
  body: z.object({ save: z.object({ name: z.string(), query: z.string() }).optional(), remove: z.string().optional() }),
  reply: SavedSearches,
});
