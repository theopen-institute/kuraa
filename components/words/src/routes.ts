// Words' routes (0417 §8), defined once: its host part serves them (./index.ts) and its page asks them
// (./session.ts), each typed from the same object.
import { defineRoute } from '@kuraa-writer/feature-kit';
import { z } from 'zod';

/** Words written each day, by person, from a day on (WordsDay): the history, and what is typed here not committed yet. */
export const DAYS_WRITTEN = defineRoute({
  method: 'GET',
  path: 'days',
  query: z.object({ since: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'a day, as YYYY-MM-DD') }),
  reply: z.object({
    days: z.array(z.object({ date: z.string(), people: z.array(z.object({ name: z.string(), email: z.string(), net: z.number(), added: z.number() })) })),
  }),
});
