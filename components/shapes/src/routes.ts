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
    shapes: z.array(z.object({ from: z.string(), value: z.unknown(), file: z.string().optional() })),
    problems: z.array(z.object({ from: z.string(), shape: z.string().nullable(), says: z.string(), file: z.string().optional() })),
    documents: z.array(z.object({ path: z.string(), id: z.string().nullable(), title: z.string().nullable(), shapes: z.array(z.string()) })),
  }),
});

/**
 * A new shape file of the workspace's (`.kuraa/shapes/<id>.yml`, 0586 step 4), to be edited as text: one extending a
 * shape (`extends`, a component's, to change it for this workspace), or one of its own (null). Its path.
 */
export const MAKE_SHAPE = defineRoute({
  method: 'POST',
  path: 'make',
  body: z.object({ extends: z.string().nullable() }),
  reply: z.object({ path: z.string() }),
});

/** The templates that lack something their shapes ask for (1156), each with its shapes' ids: asked by the page of shapes. */
export const TEMPLATES_BEHIND = defineRoute({
  method: 'GET',
  path: 'templates',
  reply: z.object({ templates: z.array(z.object({ path: z.string(), shapes: z.array(z.string()) })) }),
});

/** A template brought up to its shapes (./refresh.ts): whether anything in it changed. */
export const UPDATE_TEMPLATE = defineRoute({
  method: 'POST',
  path: 'template',
  body: z.object({ path: z.string() }),
  reply: z.object({ changed: z.boolean() }),
});

/** A document given an id where it has none (0182), so that a link may name it: its id. */
export const DOCUMENT_ID = defineRoute({
  method: 'POST',
  path: 'id',
  body: z.object({ path: z.string() }),
  reply: z.object({ id: z.string() }),
});
