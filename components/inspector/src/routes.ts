// The inspector's routes (0417 §8), defined once: its host part serves them (./index.ts) and its notes section asks
// them (./NotesSection.vue).
import { defineRoute } from '@kuraa-writer/feature-kit';
import { z } from 'zod';

/** Where a document's notes are (or, with none named, the workspace's), and whether they are there yet. */
export const NOTES = defineRoute({
  method: 'GET',
  path: 'notes',
  query: z.object({ document: z.string().optional() }),
  reply: z.object({ path: z.string(), there: z.boolean() }),
});

/** The notes file made, empty, where there is none. */
export const MAKE_NOTES = defineRoute({
  method: 'POST',
  path: 'notes',
  body: z.object({ document: z.string().optional() }),
  reply: z.object({ path: z.string(), made: z.boolean() }),
});
