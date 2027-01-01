// Kuraa Khaani's routes (0570; 0417 §8), defined once: its host part serves them (./index.ts) and its page asks them
// (./client.ts, ./store.ts, ./Dashboard.vue), each typed from the same object.
import { defineRoute } from '@kuraa-writer/feature-kit';
import { z } from 'zod';
import { KINDS, SECTIONS } from './method.js';

const FOLDER_SAID = 'folder: a folder of the workspace';
const Kind = z.enum(KINDS);

const ConceptMap = z.object({
  observations: z.array(z.object({ category: z.string().nullable(), count: z.number() })),
  arguments: z.array(z.string()),
  nextSteps: z.array(z.object({ text: z.string(), done: z.boolean() })),
  missing: z.array(z.enum(SECTIONS)),
  asked: z.array(z.enum(SECTIONS)).optional(),
});

/** The reference library a project's reading responses read from (method.ts, ProjectLibrary; 0600). */
const ProjectLibrary = z.object({ source: z.string().min(1), id: z.string().min(1), name: z.string() });

/** Where kinds are copied from (method.ts, KindsFrom). */
const KindsFrom = z.object({ field: z.string(), values: z.record(z.string(), Kind) });

const KhaaniDocument = z.object({
  path: z.string(),
  title: z.string(),
  kind: Kind,
  id: z.string().nullable(),
  from: z.array(z.string()),
  fromMissing: z.number(),
  written: z.array(z.string()),
  argument: z.string().nullable(),
  source: z.string().nullable(),
  code: z.string().nullable(),
  map: ConceptMap.nullable(),
  /** What does not fit its kind's shape (0586). */
  findings: z.array(z.object({ code: z.string(), says: z.string(), part: z.string().nullable(), field: z.string().optional() })).optional(),
  changed: z.string().nullable().optional(),
  dated: z.string().nullable().optional(),
  /** An observation not dated: the dates its other fields say, by field (0602). */
  datesSaid: z.record(z.string(), z.string()).nullable().optional(),
  /** Its words, as its type counts them. */
  words: z.number().optional(),
  /** An observation's place (`khaani-location`, 0598), for the dashboard's calendar (0604). */
  location: z.string().nullable().optional(),
  /** One of the project's favorites (1033). */
  favorite: z.boolean().optional(),
});

const Step = z.object({
  id: z.string(),
  text: z.string(),
  about: z.string(),
  label: z.string(),
  action: z.union([
    z.object({ make: Kind, from: z.string().optional(), argument: z.string().optional(), code: z.string().optional(), title: z.string() }),
    z.object({ open: z.string() }),
    z.object({ code: z.string() }),
    z.object({ copy: z.string() }),
    z.object({ dates: z.string() }),
  ]),
});

/**
 * The folders that are projects, and each one's code (step 2: its codes are those under it) and library (0600: Settings ›
 * Components › Kuraa Khaani), where it has one.
 */
export const PROJECTS = defineRoute({
  method: 'GET',
  path: 'projects',
  reply: z.object({ projects: z.array(z.string()), codes: z.record(z.string(), z.string()), libraries: z.record(z.string(), ProjectLibrary) }),
});

/**
 * The concept maps of every project (0589), from their headers alone: each one's project, path, id, title and the code
 * it says it explains, as written (an id, or a name). For links to them in the projects' documents, made codes.
 */
export const MAPS = defineRoute({
  method: 'GET',
  path: 'maps',
  reply: z.object({ maps: z.array(z.object({ folder: z.string(), path: z.string(), id: z.string(), title: z.string(), code: z.string().nullable() })) }),
});

/** A project: where its kinds go, its documents and their links, the next steps they leave, and its documents of no kind yet. Null for a folder that is not one. */
export const PROJECT = defineRoute({
  method: 'GET',
  path: 'project',
  query: z.object({ folder: z.string(FOLDER_SAID) }),
  reply: z.object({
    project: z.object({ folder: z.string(), code: z.string().nullable(), kindsFrom: KindsFrom.nullable(), library: ProjectLibrary.nullable(), folders: z.record(Kind, z.string()) }).nullable(),
    documents: z.array(KhaaniDocument),
    steps: z.array(Step),
    /** Its documents of no kind yet: each with its header's fields as text, to copy a kind from. */
    unkinded: z.array(z.object({ path: z.string(), title: z.string(), words: z.number().optional(), fields: z.record(z.string(), z.array(z.string())) })),
  }),
});

/** The words in a project's documents of prose now, and those written in them each day, oldest first (./wordlog.ts). */
export const PROJECT_WORDS = defineRoute({
  method: 'GET',
  path: 'words',
  query: z.object({ folder: z.string(FOLDER_SAID) }),
  reply: z.object({ total: z.number(), days: z.array(z.object({ date: z.string(), net: z.number(), added: z.number() })) }),
});

/** A folder made a project (its file written), or (`DELETE`) no longer one: its documents as they are. */
export const MAKE_PROJECT = defineRoute({
  method: 'POST',
  path: 'project',
  // `new` (0571): a new project asked for by name, never a folder that is there already.
  body: z.object({ folder: z.string(FOLDER_SAID), new: z.boolean().optional() }),
  reply: z.object({ folder: z.string() }),
});
export const UNMAKE_PROJECT = defineRoute({
  method: 'DELETE',
  path: 'project',
  query: z.object({ folder: z.string(FOLDER_SAID) }),
  reply: z.object({ folder: z.string() }),
});

/** A new document of a kind in a project, by its title; written from another (`from`, a path), an argument of it taken up (`argument`), what it reads (`source`), dated (`date`). */
export const NEW_DOCUMENT = defineRoute({
  method: 'POST',
  path: 'new',
  body: z.object({
    folder: z.string(FOLDER_SAID),
    kind: Kind,
    title: z.string('title: what the new document is called'),
    from: z.string().optional(),
    argument: z.string().optional(),
    /** A concept map's code (its id in the codebook). */
    code: z.string().optional(),
    /** What a reading response reads (`source`): an item of a reference library, by its address. */
    source: z.string().optional(),
    /** The day it is dated (`khaani-date`), as the writer's computer says it is: an observation's. */
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date: a day, as 2026-12-10').optional(),
    /**
     * Its text copied from what it is written from (`from`): a field memo begun as a second draft of its observation
     * (0604), the observation's body, in its type, under the new document's own header.
     */
    copy: z.boolean().optional(),
  }),
  reply: z.object({ path: z.string() }),
});

/**
 * What has been written from a document (0604: an observation's field memos, under its title), by the links naming it
 * in `from`; the project it is in, null for none; whether it is one of its favorites (1033, for its star there: 1111);
 * and whether it is one of the project's with no kind yet, to be given one there (1147: not a template).
 */
export const WRITTEN_FROM = defineRoute({
  method: 'GET',
  path: 'written',
  query: z.object({ path: z.string('path: a document of the workspace') }),
  /** `library`: the one the project's reading responses read from (0600), where it names one. */
  reply: z.object({ folder: z.string().nullable(), favorite: z.boolean().optional(), unkinded: z.boolean().optional(), library: z.object({ source: z.string(), id: z.string(), name: z.string() }).nullable().optional(), written: z.array(z.object({ path: z.string(), title: z.string(), kind: Kind })) }),
});

/** A project's code set (step 2: its codes are those under it in the workspace's codebook), or taken away (null). */
export const PROJECT_CODE = defineRoute({
  method: 'POST',
  path: 'project-code',
  body: z.object({ folder: z.string(FOLDER_SAID), code: z.string().nullable() }),
  reply: z.object({ folder: z.string() }),
});

/** A project's reference library set (0600: its reading responses' items found and linked from it alone), or taken away (null). */
export const PROJECT_LIBRARY = defineRoute({
  method: 'POST',
  path: 'project-library',
  body: z.object({ folder: z.string(FOLDER_SAID), library: ProjectLibrary.nullable() }),
  reply: z.object({ folder: z.string() }),
});

/** A document of a project made one of its favorites (1033), for everyone in the workspace, or no longer one. The document is not changed. */
export const FAVORITE = defineRoute({
  method: 'POST',
  path: 'favorite',
  body: z.object({ folder: z.string(FOLDER_SAID), path: z.string('path: a document of the project'), favorite: z.boolean('favorite: whether it is one') }),
  reply: z.object({ path: z.string(), favorite: z.boolean() }),
});

/** The code a concept map explains set (its id in the codebook). */
export const MAP_CODE = defineRoute({
  method: 'POST',
  path: 'map-code',
  body: z.object({ path: z.string('path: a concept map of the workspace'), code: z.string('code: a code’s id') }),
  reply: z.object({ path: z.string() }),
});

/**
 * A concept map named as its code (0609: the two renamed in tandem), its filename following where it followed its
 * title, and made to name the code by its id where one is given. Where it is now.
 */
export const MAP_NAME = defineRoute({
  method: 'POST',
  path: 'map-name',
  body: z.object({ path: z.string('path: a concept map of the workspace'), title: z.string('title: what it is called now').min(1), code: z.string().optional() }),
  reply: z.object({ path: z.string() }),
});

/**
 * One concept map folded into another (0609: their codes merged as synonyms): each of its sections' content added to the
 * other's, links to it by its id pointed at the other, and it deleted (undoable). How many documents' links were
 * pointed, and those that link to it otherwise (by its path), left.
 */
export const FOLD_MAP = defineRoute({
  method: 'POST',
  path: 'fold-map',
  body: z.object({ from: z.string('from: the concept map folded in'), into: z.string('into: the concept map kept') }),
  reply: z.object({ pointed: z.number(), left: z.array(z.string()) }),
});

/** A document of a project given a kind (null: none). */
export const SET_KIND = defineRoute({
  method: 'POST',
  path: 'kind',
  body: z.object({ path: z.string('path: a document of the workspace'), kind: Kind.nullable() }),
  reply: z.object({ path: z.string() }),
});

/**
 * Kinds copied from another field (an import's): what it says kept in the project's file, and each of its documents of no
 * kind yet whose field has a value named given that kind, all in one commit. How many were.
 */
export const COPY_KINDS = defineRoute({
  method: 'POST',
  path: 'copy-kinds',
  body: z.object({ folder: z.string(FOLDER_SAID), from: KindsFrom }),
  reply: z.object({ copied: z.number() }),
});

/**
 * The project's observations not dated (no `khaani-date`) given the date another of their fields says (0602: an
 * import's `created-time`), as `khaani-date` takes one. How many were dated.
 */
export const TAKE_DATES = defineRoute({
  method: 'POST',
  path: 'take-dates',
  body: z.object({ folder: z.string(FOLDER_SAID), field: z.string().min(1) }),
  reply: z.object({ dated: z.number() }),
});
