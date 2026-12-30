// The corkboard's routes (0417 §8), defined once: its host part serves them (./index.ts) and its view asks them
// (./CorkboardView.vue), each typed from the same object.
import { defineRoute } from '@kuraa-writer/feature-kit';
import { z } from 'zod';

/**
 * What a folder's cards show ('' the top level): its documents' details, words and targets, and its folders'. And, of its
 * documents' headers, the fields the outline has columns for (1118: the workspace's own), their keys with commas between.
 */
export const CARDS = defineRoute({
  method: 'GET',
  path: 'cards',
  query: z.object({ folder: z.string().refine((f) => !f.split('/').includes('..'), 'a folder of the workspace').optional(), fields: z.string().optional() }),
  reply: z.object({
    documents: z.record(
      z.string(),
      z.object({
        synopsis: z.string().nullable(),
        label: z.string().nullable(),
        status: z.string().nullable(),
        keywords: z.array(z.string()),
        words: z.number(),
        target: z.number().nullable(),
        fields: z.record(z.string(), z.json()),
      }),
    ),
    folders: z.record(z.string(), z.object({ documents: z.number(), words: z.number(), synopsis: z.string().nullable().optional() })),
  }),
});
