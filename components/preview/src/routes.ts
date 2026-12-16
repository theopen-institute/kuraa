// Preview's routes (0471, step 3), defined once: its host part serves them (./index.ts) and its panel asks them
// (./PreviewPanel.vue, ./StyleEditor.vue), each typed from the same object. Export styles: those a document may take,
// the one it takes, the workspace's default, and a style's settings as the panel edits them. The settings are checked
// here as render-pandoc reads them (components/render-pandoc/src/style.ts), so what the panel saves is what renders.
import { BYTES, defineRoute } from '@kuraa-writer/feature-kit';
import { z } from 'zod';

/** A style's id: its folder's name in .kuraa/styles/ (as render-pandoc reads it). */
export const STYLE_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;
/**
 * A style as the panel chooses one: a workspace's or Kuraa's by its id, a component's by its key (acme.house/manuscript),
 * another workspace's by its (@<its key>/memo).
 */
export const STYLE_KEY = /^(?:[a-z0-9][a-z0-9_-]{0,63}|@?[A-Za-z0-9][A-Za-z0-9._-]{0,127}\/[a-z0-9][a-z0-9_-]{0,63})$/;
const FONT_NAME = /^[\p{L}\p{N}][\p{L}\p{N} .'&+_-]{0,79}$/u;
/** A length as a style gives one: 2.5cm, 1in, 72pt, 20mm. */
export const LENGTH = /^\d{1,4}(?:\.\d{1,3})?(?:pt|mm|cm|in)$/;

const font = z.string().regex(FONT_NAME, 'the name of a font').nullable();
export const FIELDS = z.object({
  mainfont: font,
  monofont: font,
  fontsize: z.number().min(5, 'a size from 5pt to 72pt').max(72, 'a size from 5pt to 72pt').nullable(),
  linestretch: z.number().min(0.5, 'a line spacing from 0.5 to 4').max(4, 'a line spacing from 0.5 to 4').nullable(),
  papersize: z.string().regex(/^[a-z0-9-]{2,24}$/, 'a paper size (a4, us-letter …)').nullable(),
  margin: z.string().regex(LENGTH, 'a length (2.5cm, 1in, 72pt)').nullable(),
  sides: z.boolean(),
  columns: z.number().int().min(1, 'from 1 to 4 columns').max(4, 'from 1 to 4 columns').nullable(),
  pageNumbering: z.string().regex(/^[^"\\\n]{1,16}$/, 'a page numbering (1, i, 1 / 1)').nullable(),
  toc: z.boolean().nullable(),
  numbered: z.boolean().nullable(),
});
export type Fields = z.infer<typeof FIELDS>;

const Style = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  /** A workspace's style imported from another workspace: which, whether it is on this computer, and whether it has changed there since. */
  imported: z.object({ from: z.string(), yours: z.boolean(), here: z.boolean(), behind: z.boolean() }).optional(),
  fields: FIELDS.extend({
    // As a file has them, which may be what the editor would not save: shown, and checked when the style renders.
    mainfont: z.string().nullable(),
    monofont: z.string().nullable(),
    fontsize: z.number().nullable(),
    linestretch: z.number().nullable(),
    papersize: z.string().nullable(),
    margin: z.string().nullable(),
    columns: z.number().nullable(),
    pageNumbering: z.string().nullable(),
  }),
});
export type StyleView = z.infer<typeof Style>;

/**
 * The styles a document may take: the workspace's, Kuraa's starting ones and the components' (0471, step 4) it has not
 * yet taken, its default, and the one the document names.
 */
export const STYLES = defineRoute({
  method: 'GET',
  path: 'styles',
  query: z.object({ path: z.string().optional() }),
  reply: z.object({
    styles: z.array(Style),
    starters: z.array(Style),
    /** Those the host's components bring, each by its key (its `id` here), with who brings it. */
    brought: z.array(Style.extend({ from: z.string() })),
    /** Those of the person's other workspaces on this computer, each by its key (its `id` here), with the workspace's name. */
    others: z.array(Style.extend({ from: z.string() })),
    /** Your own (0471, step 5), kept with your settings, each by its key as another workspace's is. */
    yours: z.array(Style.extend({ from: z.string() })),
    /** Whether a style can be kept as one of yours here (where this host keeps your settings). */
    keepsYours: z.boolean(),
    default: z.string().nullable(),
    /** What the document's header names (`style:`), as written: an id, a style's file, `none`; null where it names none. */
    named: z.string().nullable(),
  }),
});

const CHOOSE_SAID = 'path and style: the document, and the style it takes (null: the workspace’s default; none: no style)';
/** The style a document takes, written in its header; a starting style or a component's copied into the workspace first, its id there the reply's. */
export const CHOOSE = defineRoute({
  method: 'POST',
  path: 'choose',
  body: z.object({ path: z.string(CHOOSE_SAID).min(1, CHOOSE_SAID), style: z.string(CHOOSE_SAID).regex(STYLE_KEY, CHOOSE_SAID).nullable() }),
  reply: z.object({ style: z.string().nullable() }),
});

const DEFAULT_SAID = 'style: the workspace’s default style (null: none)';
/** The workspace's default style, in .kuraa/styles.yml; a starting style or a component's copied into the workspace first. */
export const DEFAULT = defineRoute({
  method: 'POST',
  path: 'default',
  body: z.object({ style: z.string(DEFAULT_SAID).regex(STYLE_KEY, DEFAULT_SAID).nullable() }),
  reply: z.object({ default: z.string().nullable() }),
});

const SAVE_SAID = 'id, name, description and fields: the style (null: a new one) and its settings';
/** A style's name and settings saved: one of the workspace's, a starting style (copied in first), or a new one (id null). */
export const SAVE = defineRoute({
  method: 'POST',
  path: 'save',
  body: z.object({
    id: z.string(SAVE_SAID).regex(STYLE_ID, SAVE_SAID).nullable(),
    name: z.string(SAVE_SAID).trim().min(1, 'a style needs a name').max(80, 'a name of at most 80 characters'),
    description: z.string(SAVE_SAID).max(300, 'a description of at most 300 characters').nullable(),
    fields: FIELDS,
  }),
  reply: z.object({ id: z.string() }),
});

/** A style of the workspace as one file to save (`.kuraa-style`): its style.yml alone, or a zip of its folder. */
export const STYLE_AS_FILE = defineRoute({
  method: 'GET',
  path: 'style-file',
  query: z.object({ id: z.string('id: the style').regex(STYLE_ID, 'id: the style') }),
  reply: BYTES,
});

/** A style file (`.kuraa-style`, or a style's YAML) added to the workspace's styles, under an id of its own. */
export const STYLE_FROM_FILE = defineRoute({
  method: 'POST',
  path: 'add-style',
  query: z.object({ name: z.string('name: the file’s name').min(1, 'name: the file’s name').max(255, 'name: the file’s name') }),
  body: BYTES,
  reply: z.object({ id: z.string(), name: z.string() }),
});

/** A style imported from another workspace brought up to date (0471, step 4): its files replaced by that workspace's, as it last committed them. */
export const UPDATE_STYLE = defineRoute({
  method: 'POST',
  path: 'update-style',
  body: z.object({ id: z.string('id: the style').regex(STYLE_ID, 'id: the style') }),
  reply: z.object({ id: z.string(), changed: z.boolean() }),
});

/** A style of the workspace kept as one of yours (0471, step 5): its key among yours. */
export const SAVE_TO_YOURS = defineRoute({
  method: 'POST',
  path: 'save-to-yours',
  body: z.object({ id: z.string('id: the style').regex(STYLE_ID, 'id: the style') }),
  reply: z.object({ key: z.string() }),
});

/** The style of yours a workspace's came from taken away from yours (0471, step 5). */
export const REMOVE_YOURS = defineRoute({
  method: 'POST',
  path: 'remove-yours',
  body: z.object({ id: z.string('id: the style').regex(STYLE_ID, 'id: the style') }),
  reply: z.object({}),
});
