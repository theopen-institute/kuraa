// Documents in documents' routes (0417 §8), defined once: its host part serves them (./index.ts) and its page asks
// them (./client.ts), each typed from the same object.
import { defineRoute } from '@kuraa-writer/feature-kit';
import { z } from 'zod';

const DOCUMENT_SAID = 'path: a document of the workspace';
const SPLIT_SAID = 'A split needs the new document’s title and text';

/** The folders with text of their own. */
export const TEXTS = defineRoute({
  method: 'GET',
  path: 'texts',
  reply: z.object({ folders: z.array(z.string()) }),
});

/** The document after one in its folder (null: none, or not a document), and the folder's names in order. */
export const NEIGHBOURS = defineRoute({
  method: 'GET',
  path: 'neighbours',
  query: z.object({ path: z.string(DOCUMENT_SAID) }),
  reply: z.object({ next: z.object({ path: z.string(), title: z.string() }).nullable(), names: z.array(z.string()) }),
});

/** A document's text as it is now (its room's, else its file's), to be put in another (`into`): as it reads there, its own pictures and files copied beside that one. */
export const BRING = defineRoute({
  method: 'POST',
  path: 'bring',
  body: z.object({ path: z.string(DOCUMENT_SAID), into: z.string('into: the document it is merged into') }),
  reply: z.object({ text: z.string() }),
});

/** The new document a split makes, after the one split: its path, and its folder's names in order. */
export const SPLIT = defineRoute({
  method: 'POST',
  path: 'split',
  body: z.object({ path: z.string('path: the document split'), title: z.string(SPLIT_SAID), text: z.string(SPLIT_SAID) }),
  reply: z.object({ path: z.string(), names: z.array(z.string()) }),
});

/** A folder given a text of its own, titled by its name. */
export const GIVE_TEXT = defineRoute({
  method: 'POST',
  path: 'text',
  body: z.object({ folder: z.string('folder: a folder of the workspace') }),
  reply: z.object({ path: z.string() }),
});
