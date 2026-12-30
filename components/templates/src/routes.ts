// Templates' routes (0417 §8), defined once: its host part serves them (./index.ts) and its page asks them
// (./client.ts, ./store.ts, ./NewFromTemplate.vue), each typed from the same object.
import { defineRoute } from '@kuraa-writer/feature-kit';
import { z } from 'zod';
import { S } from './strings.js';

const FOLDER_SAID = 'folder: a folder of the workspace';
const Folder = z.object({ folder: z.string() });

/** The day it is for whoever asks, for a template's `{{date}}`: theirs, as the host may be elsewhere. */
const Today = z.iso.date().optional();

/**
 * The templates folders, their templates in order, and each folder's for new documents (by folder, '' the top level).
 * With `folder`, for a new document there: the title each template begins it with, where its own has words to fill in.
 */
export const TEMPLATES = defineRoute({
  method: 'GET',
  path: 'templates',
  query: z.object({ folder: z.string(FOLDER_SAID).optional(), date: Today }),
  reply: z.object({
    folders: z.array(z.string()),
    templates: z.array(z.object({ path: z.string(), title: z.string(), folder: z.string(), begins: z.string().optional() })),
    defaults: z.record(z.string(), z.string()),
    /** The shapes a document may be begun from by name (0591 §2), and the shape each folder's new documents begin with. */
    shapes: z.array(z.object({ id: z.string(), name: z.string() })),
    shapeDefaults: z.record(z.string(), z.string()),
    /** The folders whose new documents are blank whatever a folder above names (1110). */
    blanks: z.array(z.string()),
    /** With `folder`: what its new documents begin with where it says nothing itself, and the folder that says so. */
    above: z.object({ folder: z.string(), title: z.string() }).nullable(),
  }),
});

/** A new document from a template, or a shape (0591 §2), in a folder (none: the top level), with its title. */
export const NEW = defineRoute({
  method: 'POST',
  path: 'new',
  body: z.object({
    template: z.string('template: the template it is made from').optional(),
    shape: z.string('shape: the shape it is begun from').optional(),
    folder: z.string(FOLDER_SAID).optional(),
    title: z.string(S.needsTitle),
    date: Today,
  }),
  reply: z.object({ path: z.string() }),
});

/** A document copied into a templates folder (one made if there is none). */
export const SAVE = defineRoute({
  method: 'POST',
  path: 'save',
  body: z.object({ path: z.string('path: a document of the workspace') }),
  reply: z.object({ path: z.string(), folder: z.string(), title: z.string() }),
});

/** A folder made a templates folder. */
export const MAKE_FOLDER = defineRoute({
  method: 'POST',
  path: 'folder',
  body: z.object({ folder: z.string(FOLDER_SAID) }),
  reply: Folder,
});

/** A templates folder an ordinary one again (its documents stay). */
export const UNMAKE_FOLDER = defineRoute({
  method: 'DELETE',
  path: 'folder',
  query: z.object({ folder: z.string(FOLDER_SAID) }),
  reply: Folder,
});

/** The template a folder's new documents begin with ('' the top level), or a shape in its place (0591 §2), or none (null): as the folder above it, or `blank` (1110). */
export const DEFAULT = defineRoute({
  method: 'POST',
  path: 'default',
  body: z.object({ folder: z.string(FOLDER_SAID), template: z.string().nullable(), shape: z.string().nullable().optional(), blank: z.boolean().optional() }),
  reply: z.object({ folder: z.string(), template: z.string().nullable(), shape: z.string().nullable() }),
});
