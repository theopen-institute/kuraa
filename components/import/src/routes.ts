// Import's routes (0417 §8), defined once: its host part serves them (./index.ts) and its dialog asks them
// (./ImportDialog.vue).
import { BYTES, defineRoute } from '@kuraa-writer/feature-kit';
import { z } from 'zod';

/** Which import: one session's files, staged until it runs or is cancelled. */
const Session = z.string().regex(/^[A-Za-z0-9-]{8,64}$/, 'session: which import');

/** A file, or the next part of one (`start`: where it goes on), sent as its bytes. */
export const UPLOAD = defineRoute({
  method: 'POST',
  path: 'upload',
  query: z.object({
    session: Session,
    path: z.string().min(1, 'path: the file’s place among what is sent').max(600, 'path: the file’s place among what is sent'),
    start: z.coerce.number().int().min(0).default(0),
  }),
  body: BYTES,
  reply: z.object({ path: z.string(), size: z.number() }),
});

/** What a session sent, forgotten. */
export const CANCEL = defineRoute({
  method: 'POST',
  path: 'cancel',
  body: z.object({ session: z.string().optional() }),
});

/** What was sent, made into a folder in `into` ('' the top). */
export const RUN = defineRoute({
  method: 'POST',
  path: 'run',
  body: z.object({
    session: Session,
    kind: z.enum(['word', 'scrivener', 'source'], 'kind: word, scrivener or source'),
    /** For another component's kind (0194): that component's id. */
    source: z.string().optional(),
    into: z.string().optional(),
    name: z.string().optional(),
    split: z.enum(['chapters', 'sections', 'none']).optional(),
    snapshots: z.boolean().optional(),
    /** Answers to what the source's planner asked (0957), by each question's id. */
    answers: z.record(z.string().max(100), z.string().max(100)).optional(),
    /** The locale of the person's system, for what a planner suggests. */
    locale: z.string().max(100).optional(),
  }),
  /** What it made; or what the source's planner asks first (0957), the files kept for the answer. */
  reply: z.union([z.object({
    folder: z.string(),
    first: z.string().nullable(),
    documents: z.number(),
    folders: z.number(),
    images: z.number(),
    others: z.number(),
    comments: z.number(),
    left: z.array(z.string()),
    /** Fields its documents have (Scrivener's custom metadata), for the workspace's own (1160). */
    fields: z.array(z.object({ key: z.string(), name: z.string(), type: z.enum(['text', 'checkbox', 'select', 'date']), options: z.array(z.string()).optional(), default: z.boolean().optional() })),
  }), z.object({
    ask: z.array(z.object({ id: z.string(), text: z.string(), choices: z.array(z.object({ value: z.string(), label: z.string() })), suggested: z.string().optional() })),
  })]),
});
