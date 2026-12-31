// Document sets' routes (0417 §8), defined once: its host part serves them (./index.ts) and its page asks them
// (./client.ts, ./store.ts, ./SetView.vue, ./SetSection.vue, ./SetUnderTitle.vue), each typed from the same object.
import { defineRoute } from '@kuraa-writer/feature-kit';
import { z } from 'zod';
import { OPEN_AS, OPS, PROPERTY_TYPES } from './set.js';

const FOLDER_SAID = 'folder: a folder of the workspace';

/** A property's value (set.ts, Value). */
const Value = z.union([z.boolean(), z.number(), z.string(), z.array(z.string()), z.null()]);

/** A set as its file says it (set.ts, DocumentSet). */
const DocumentSet = z.object({
  folder: z.string(),
  properties: z.array(z.object({
    key: z.string(),
    name: z.string(),
    type: z.enum(PROPERTY_TYPES),
    default: Value,
    options: z.array(z.string()),
    finishes: z.boolean(),
    page: z.boolean().optional(),
    hidden: z.boolean().optional(),
  })),
  list: z.object({
    body: z.boolean(),
    titleAt: z.number(),
    hideFinished: z.boolean(),
    // Where a document clicked opens (0490): as a page where a host from before it does not say.
    open: z.enum(OPEN_AS).catch('page'),
    // A document added opened at once (1002): unsaid by a host from before it.
    openAdded: z.boolean().optional(),
    filters: z.array(z.object({ key: z.string(), op: z.enum(OPS), value: Value })),
    // What comes after it (1122): unsaid by a host from before it.
    sort: z.object({ key: z.string(), descending: z.boolean(), then: z.object({ key: z.string(), descending: z.boolean() }).optional() }).nullable(),
  }),
  // Shown as a board (1116): unsaid by a host from before it, and where it is shown as its list.
  board: z.string().optional(),
  // As a calendar (1117), the same.
  calendar: z.string().optional(),
});

/** A moment in a document's history (values.ts, Stamp). */
const Stamp = z.object({ date: z.string(), by: z.array(z.string()) });

/** A document of a set, as the list shows it (values.ts, SetItem). */
const SetItem = z.object({
  path: z.string(),
  title: z.string().nullable(),
  fields: z.record(z.string(), z.unknown()),
  body: z.string(),
  images: z.number().int().positive().optional(),
  history: z.object({ created: Stamp.nullable(), modified: Stamp.nullable(), people: z.array(z.string()).optional() }).optional(),
});

/** The folders that are sets. */
export const SETS = defineRoute({
  method: 'GET',
  path: 'sets',
  reply: z.object({ sets: z.array(z.string()) }),
});

/**
 * A set and its documents: null for a folder that is not one. `items: 'no'`: the set alone, its documents not read
 * (the line under a document's title, 0375, asked again at every save).
 */
export const SET = defineRoute({
  method: 'GET',
  path: 'set',
  query: z.object({ folder: z.string(FOLDER_SAID), items: z.literal('no').optional() }),
  // `files`: the fields of the folder's files that are not documents (1115), by path, of those that have any.
  reply: z.object({ set: DocumentSet.nullable(), items: z.array(SetItem), files: z.record(z.string(), z.record(z.string(), z.unknown())).optional() }),
});

/**
 * A set made, with no columns (where the folder is not one yet: the folder made if it is not there; `new`: never a
 * folder that is there already), or its properties and list changed (what the body names). Each property and
 * condition is read as the file is: one that will not do is passed over.
 */
export const SAVE_SET = defineRoute({
  method: 'POST',
  path: 'set',
  body: z.object({
    folder: z.string(FOLDER_SAID),
    new: z.boolean().optional(),
    properties: z.array(z.unknown(), 'properties: a list of properties').optional(),
    list: z.object({
      body: z.boolean().optional(),
      titleAt: z.number().optional(),
      hideFinished: z.boolean().optional(),
      open: z.enum(OPEN_AS).optional(),
      openAdded: z.boolean().optional(),
      filters: z.array(z.unknown()).optional(),
      sort: z.object({ key: z.string(), descending: z.boolean().optional(), then: z.object({ key: z.string(), descending: z.boolean().optional() }).optional() }).nullable().optional(),
    }).optional(),
    // Shown as a board by this choice (1116); null, as its list.
    board: z.string().nullable().optional(),
    // As a calendar by this date (1117), in the board's place; null, not.
    calendar: z.string().nullable().optional(),
  }),
  reply: z.object({ set: DocumentSet }),
});

/** A folder no longer a set: its file removed, its documents and their fields as they are. */
export const UNSET = defineRoute({
  method: 'DELETE',
  path: 'set',
  query: z.object({ folder: z.string(FOLDER_SAID) }),
  reply: z.object({ folder: z.string() }),
});

const TITLE_SAID = 'title: what the new document is called';
/** The pictures a new document may be made with (0679), by type: the extension its file is given. */
export const PICTURE_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' } as const;
export type PictureType = keyof typeof PICTURE_TYPES;
/**
 * A new document in a set, by its title (0278: its header what the list's conditions set); with a picture pasted where
 * its title is typed (0679), the picture in its text, kept beside it (its bytes in base64); added in a column of its
 * board (1116) or on a day of its calendar (1117), with that column's value or that day (`field`).
 */
export const ADD_ITEM = defineRoute({
  method: 'POST',
  path: 'item',
  body: z.object({
    folder: z.string(FOLDER_SAID),
    title: z.string(TITLE_SAID),
    picture: z.object({ type: z.enum(Object.keys(PICTURE_TYPES) as [PictureType, ...PictureType[]]), data: z.string() }).optional(),
    field: z.object({ key: z.string(), value: Value }).optional(),
  }),
  reply: z.object({ path: z.string() }),
});
