// Sections' routes (0417 §8), defined once: its host part serves them (./index.ts) and its page asks them (./client.ts),
// each typed from the same object.
import { defineRoute } from '@kuraa-writer/feature-kit';
import { z } from 'zod';

const FOLDER_SAID = 'folder: a folder of the workspace';
const Folder = z.object({ folder: z.string() });

/** The folders that are sections. */
export const SECTIONS = defineRoute({
  method: 'GET',
  path: 'sections',
  reply: z.object({ folders: z.array(z.string()) }),
});

/** A folder made a section; `new`, a new folder of that name made one (never where something of that name is). */
export const MAKE_SECTION = defineRoute({
  method: 'POST',
  path: 'section',
  body: z.object({ folder: z.string(FOLDER_SAID), new: z.boolean().optional() }),
  reply: Folder,
});

/** A section an ordinary folder again (what is in it stays). */
export const UNMAKE_SECTION = defineRoute({
  method: 'DELETE',
  path: 'section',
  query: z.object({ folder: z.string(FOLDER_SAID) }),
  reply: Folder,
});
