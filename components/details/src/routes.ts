// Details' routes (0417 §8), defined once: its host part serves them (./index.ts) and its page asks them
// (./store.ts), each typed from the same object.
import { defineRoute } from '@kuraa-writer/feature-kit';
import { z } from 'zod';

/** Every document's details, by path: only those with any. */
export const DOCUMENTS = defineRoute({
  method: 'GET',
  path: 'documents',
  reply: z.object({
    documents: z.record(z.string(), z.object({ synopsis: z.string().nullable(), label: z.string().nullable(), status: z.string().nullable(), keywords: z.array(z.string()) })),
  }),
});
