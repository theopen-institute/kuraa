// The graph's route (0417 §8), defined once: its host part serves it (./index.ts) and its view asks it
// (./GraphView.vue), each typed from the same object.
import { defineRoute } from '@kuraa-writer/feature-kit';
import { z } from 'zod';

/**
 * The workspace as a graph has it: each document with a title (its path, its title, its header's fields as words), each
 * link from one document to a path of the workspace (a document's, a file's, or one with nothing there), from its text
 * or its header, and every file there is.
 */
export const GRAPH = defineRoute({
  method: 'GET',
  path: 'graph',
  reply: z.object({
    documents: z.array(z.object({ path: z.string(), title: z.string().nullable(), fields: z.record(z.string(), z.array(z.string())) })),
    links: z.array(z.object({ from: z.string(), to: z.string() })),
    files: z.array(z.string()),
  }),
});
