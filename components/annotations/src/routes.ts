// The annotations base's routes (0417 §8), defined once: its host part serves them (./index.ts), and the types' pages
// ask them through the base's context (comments' highlights and comments on a PDF, through its /contract).
import { defineRoute } from '@kuraa-writer/feature-kit';
import { z } from 'zod';

/** An annotation as JSON-LD (format.ts's Item): its own shape is the W3C model's, checked where it is taken. */
const Item = z.record(z.string(), z.json());

/**
 * Your annotations on a file shown as it is (0202: a PDF), which has no room: one added or changed (`put`, by its id),
 * or taken away (`remove`, an id), in your own file beside it, committed. What your file holds then.
 */
export const SHOWN = defineRoute({
  method: 'POST',
  path: 'shown',
  body: z.object({ path: z.string(), put: Item.optional(), remove: z.string().optional() }),
  reply: z.object({ file: z.string(), items: z.array(Item) }),
});
