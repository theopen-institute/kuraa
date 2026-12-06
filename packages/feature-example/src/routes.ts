// The example's routes (0417 §8), defined once: its host part serves them (./index.ts) and its page asks them
// (./client.ts), each typed from the same object. Schemas in zod; any validator that speaks Standard Schema will do.
import { defineRoute } from '@kuraa-writer/feature-kit';
import { z } from 'zod';

/** A mark as `all` lists it, with the notes other components add (`marks.notes`). */
const ListedMark = z.object({
  id: z.string(),
  start: z.number().nullable(),
  end: z.number().nullable(),
  quote: z.string(),
  by: z.string(),
  color: z.string(),
  notes: z.array(z.string()).optional(),
});

/** Everyone's marks on every document: by document and person. */
export const ALL = defineRoute({
  method: 'GET',
  path: 'all',
  reply: z.array(z.object({ path: z.string(), person: z.string(), marks: z.array(ListedMark) })),
});

/** Your marks on one document, cleared. */
export const CLEAR = defineRoute({
  method: 'POST',
  path: 'clear',
  body: z.object({ path: z.string().min(1, 'Which document?') }),
  reply: z.object({ cleared: z.string() }),
});
