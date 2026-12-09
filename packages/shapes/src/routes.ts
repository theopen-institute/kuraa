// Shapes' routes (0586; 0417 §8), defined once: its host part serves them (./index.ts) and its page asks them
// (./store.ts), each typed from the same object.
import { defineRoute } from '@kuraa-writer/feature-kit';
import { z } from 'zod';

/**
 * The shapes the components in use define, as each wrote them (read again on the page, by the same `readShape`), what
 * will not do in them, and each document of the workspace that a shape applies to: its path, the id it carries, its
 * title, and the shapes' ids. A link names a document by its id: so the page tells what a link names, and offers the
 * documents a link may name.
 */
export const SHAPES = defineRoute({
  method: 'GET',
  path: 'shapes',
  reply: z.object({
    shapes: z.array(z.object({ from: z.string(), value: z.unknown() })),
    problems: z.array(z.object({ from: z.string(), shape: z.string().nullable(), says: z.string() })),
    documents: z.array(z.object({ path: z.string(), id: z.string().nullable(), title: z.string().nullable(), shapes: z.array(z.string()) })),
  }),
});

/** A document given an id where it has none (0182), so that a link may name it: its id. */
export const DOCUMENT_ID = defineRoute({
  method: 'POST',
  path: 'id',
  body: z.object({ path: z.string() }),
  reply: z.object({ id: z.string() }),
});
