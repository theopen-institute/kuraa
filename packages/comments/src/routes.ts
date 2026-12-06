// Comments' routes (0417 §8), defined once: its host part serves them (./index.ts) and its page asks them
// (./client/comments.ts), each typed from the same object.
import { defineRoute } from '@kuraa-writer/feature-kit';
import { z } from 'zod';

/**
 * The workspace's newest comments and replies, everyone's, on the documents this device holds (up to `limit`, 50
 * where unsaid, 200 at most): each with whose own file it is in (`person`, which says who wrote it, 0136); `by` is the
 * name written inside, which proves nothing.
 */
export const RECENT = defineRoute({
  method: 'GET',
  path: 'recent',
  query: z.object({ limit: z.coerce.number().optional() }),
  reply: z.array(
    z.object({
      path: z.string(),
      person: z.string(),
      id: z.string(),
      kind: z.string(),
      text: z.string(),
      by: z.string(),
      created: z.string(),
      quote: z.string().nullable(),
      at: z.object({ from: z.number(), to: z.number() }).nullable(),
    }),
  ),
});
