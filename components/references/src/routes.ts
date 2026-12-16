// References' routes (0417 §8), defined once: its person part serves them (./part.ts) and its settings panel asks them
// (./client.ts). A provider's credential is never among them: it is its provider's, its row in Settings the core's,
// under the provider's feature (where the panel sends the person to add it).
import { defineRoute } from '@kuraa-writer/feature-kit';
import { z } from 'zod';

/** What the person chose of one library, where it differs from where each starts. */
const Choice = z.object({ on: z.boolean().optional(), edits: z.boolean().optional(), marks: z.boolean().optional() });
/** What the person chose of their libraries, by source, then library (the contract's `LibraryChoices`). */
export const Choices = z.record(z.string(), z.record(z.string(), Choice));

/** A library a source's credential reaches, as the person chose it, and its copy on this computer where it is on. */
const Library = z.object({
  id: z.string(),
  name: z.string(),
  read: z.boolean(),
  notes: z.boolean(),
  write: z.boolean(),
  on: z.boolean(),
  edits: z.boolean(),
  marks: z.boolean(),
  copy: z.object({ updated: z.string().nullable(), size: z.number(), problem: z.string().nullable() }).nullable(),
});

/**
 * Each source in use for the person: the provider's feature (whose credential it is, in Settings under that feature),
 * whose account it reaches (never the credential), its libraries as chosen; and what they chose, whole, for the panel
 * to change and keep.
 */
export const SOURCES = defineRoute({
  method: 'GET',
  path: 'sources',
  reply: z.object({
    sources: z.array(z.object({
      id: z.string(),
      label: z.string(),
      description: z.string(),
      feature: z.string(),
      account: z.object({ name: z.string(), libraries: z.array(Library) }).nullable(),
    })),
    choices: Choices,
  }),
});

/** What the person chose, whole, as the panel keeps it in their settings too: used here at once, and kept on this computer. */
export const CHOOSE = defineRoute({
  method: 'POST',
  path: 'choices',
  body: z.object({ libraries: Choices }),
});

/** The libraries switched on (of one source, or all) brought up to date now. */
export const UPDATE = defineRoute({
  method: 'POST',
  path: 'update',
  body: z.object({ source: z.string().optional() }),
  reply: z.object({ libraries: z.array(z.object({ source: z.string(), library: z.string(), updated: z.string().nullable(), size: z.number() })) }),
});
