// Compile's routes (0417 §8), defined once: its host part serves them (./index.ts) and its panel asks them
// (./CompilePanel.vue, ./store.ts), each typed from the same object.
import { defineRoute } from '@kuraa-writer/feature-kit';
import { z } from 'zod';
import { dayOf, FORMATS, NUMBERINGS } from './settings.js';

/** What Compile keeps of a folder (settings.ts, FolderCompile). */
const FolderCompile = z.object({
  folder: z.string(),
  title: z.string().nullable(),
  heading: z.boolean(),
  target: z.number().nullable(),
  targetDate: z.string().nullable(),
  format: z.enum(FORMATS).nullable(),
  exclude: z.array(z.string()),
  statuses: z.array(z.string()),
  frontMatter: z.array(z.string()),
  titles: z.boolean(),
  subtitle: z.string().nullable(),
  author: z.string().nullable(),
  toc: z.boolean(),
  lof: z.boolean(),
  lot: z.boolean(),
  numbering: z.enum(NUMBERINGS).nullable(),
  chapterWords: z.boolean(),
  chapterLine: z.boolean(),
  figuresByChapter: z.boolean(),
  parts: z.boolean(),
  separator: z.string().nullable(),
  style: z.string().nullable(),
  referenceDoc: z.string().nullable(),
  cover: z.string().nullable(),
});

/** What a folder's book could have, each row (compiling.ts, BookContent). */
const BookContent = z.object({
  kind: z.enum(['folder', 'document']),
  path: z.string(),
  title: z.string(),
  depth: z.number(),
  words: z.number().optional(),
  status: z.string().optional(),
});

const Folder = z.object({ folder: z.string() });

/** What Compile knows of each folder that says anything. */
export const FOLDERS = defineRoute({
  method: 'GET',
  path: 'folders',
  reply: z.object({ folders: z.array(FolderCompile) }),
});

const INCLUDE_SAID = 'path and include: what, and whether it is in';
/** A document or folder left out of compiles, or put back in. */
export const INCLUDE = defineRoute({
  method: 'POST',
  path: 'include',
  body: z.object({
    path: z.string(INCLUDE_SAID).refine((p) => !!p.replace(/\/+$/, ''), INCLUDE_SAID),
    include: z.boolean(INCLUDE_SAID),
  }),
  reply: z.object({ path: z.string() }),
});

const FRONT_SAID = 'path and front: which document, and whether it is front matter';
/** A document made front matter, between a book's title page and its contents, or no longer (1115). */
export const FRONT = defineRoute({
  method: 'POST',
  path: 'front-matter',
  body: z.object({ path: z.string(FRONT_SAID), front: z.boolean(FRONT_SAID) }),
  reply: z.object({ path: z.string() }),
});

/** A book's settings as the panel changes them: what the body names changes (null: none). */
const Settings = z.object({
  folder: z.string('folder: the folder'),
  title: z.string().nullable().optional(),
  format: z.enum(FORMATS).nullable().optional(),
  subtitle: z.string().nullable().optional(),
  author: z.string().nullable().optional(),
  toc: z.boolean().optional(),
  lof: z.boolean().optional(),
  lot: z.boolean().optional(),
  numbering: z.enum(NUMBERINGS).nullable().optional(),
  chapterWords: z.boolean().optional(),
  chapterLine: z.boolean().optional(),
  figuresByChapter: z.boolean().optional(),
  parts: z.boolean().optional(),
  statuses: z.array(z.string()).optional(),
  separator: z.string().nullable().optional(),
  style: z.string().nullable().optional(),
  referenceDoc: z.string().nullable().optional(),
  cover: z.string().nullable().optional(),
});
/** The settings a change may name, besides its folder. */
export type CompileSettings = Omit<z.input<typeof Settings>, 'folder'>;

/** The book's title and format, as it was last compiled, and its settings (0106). */
export const SETTINGS = defineRoute({
  method: 'POST',
  path: 'settings',
  body: Settings,
  reply: Folder,
});

/** What a folder's book could have (0093): its folders and documents in the file tree's order, each at its depth, with its words. */
export const CONTENTS = defineRoute({
  method: 'GET',
  path: 'contents',
  query: z.object({ folder: z.string().optional() }),
  reply: z.object({ items: z.array(BookContent) }),
});

/** What a book may take as its Word template or its cover (0106), or its style (0471): the workspace's Word documents, images and export styles. */
export const FILES = defineRoute({
  method: 'GET',
  path: 'files',
  reply: z.object({ templates: z.array(z.string()), images: z.array(z.string()), styles: z.array(z.object({ id: z.string(), name: z.string() })) }),
});

const TARGET_SAID = 'folder, target and by: which folder, its words (or null), and the day they are to be reached by (or null)';
/** The book's target in words (0094), and its day (1159); none: null. */
export const TARGET = defineRoute({
  method: 'POST',
  path: 'target',
  body: z.object({ folder: z.string(TARGET_SAID), target: z.number(TARGET_SAID).min(1, TARGET_SAID).nullable(), by: z.string(TARGET_SAID).refine((d) => dayOf(d) === d, TARGET_SAID).nullable() }),
  reply: Folder,
});

const HEADING_SAID = 'folder and heading: which folder, and whether its name is a heading';
/** A folder's name a heading where it is compiled inside another, or not. */
export const HEADING = defineRoute({
  method: 'POST',
  path: 'heading',
  body: z.object({
    folder: z.string(HEADING_SAID).refine((f) => !!f.replace(/^\/+|\/+$/g, ''), HEADING_SAID),
    heading: z.boolean(HEADING_SAID),
  }),
  reply: Folder,
});

const TITLES_SAID = 'folder and titles: which folder, and whether its documents’ titles are headings';
/** A folder's documents' titles headings in Compile, or not (0106); the top level ('') a folder too. */
export const TITLES = defineRoute({
  method: 'POST',
  path: 'titles',
  body: z.object({ folder: z.string(TITLES_SAID), titles: z.boolean(TITLES_SAID) }),
  reply: Folder,
});
