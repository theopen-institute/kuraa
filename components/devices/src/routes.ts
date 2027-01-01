// The Devices feature's routes (0417 §8), defined once: its workspace part (./index.ts) and its part for the person
// (./person-part.ts, ./pdf-link-part.ts) serve them, and its page (./device-service.ts, ./pdf-link-service.ts and its
// settings panel) asks them, each typed from the same object. What each does is said where it is served.
import { defineRoute, BYTES } from '@kuraa-writer/feature-kit';
import { z } from 'zod';
import type { CaptureView, DeviceLibraryEntry, DeviceMark, DeviceOverview, DevicePage, FolderLinkView, PdfLinkMatch, PdfLinkView } from './contract.js';

/** A flag in a query: `1`, or absent. */
const flag = z.literal('1').optional();

// ——— Its workspace part's ———

/** What is said where the comments to draw in are not as the annotations feature gives them. */
const NOT_COMMENTS = 'The comments to draw in are not as the annotations feature gives them.';
const said = (most: number) => z.string(NOT_COMMENTS).max(most, NOT_COMMENTS);
/** A comment to draw into what is sent (step 4), as the annotations feature gives it, bounded as any request is. */
const SentComment = z.object({
  by: said(200),
  text: said(20_000),
  quote: z.object({ exact: said(20_000).min(1, NOT_COMMENTS), prefix: said(200).optional(), suffix: said(200).optional() }).nullable(),
  highlightOnly: z.boolean(NOT_COMMENTS).optional(),
  replies: z.array(z.object({ by: said(200), text: said(20_000) }), NOT_COMMENTS).max(500, NOT_COMMENTS),
});

/** The document's latest PDF (a folder compiled: its path ending in `/`) sent to the device, with the comments given drawn in: where it went. */
export const SEND = defineRoute({
  method: 'POST',
  path: 'send',
  body: z.object({ device: z.string(), path: z.string(), comments: z.array(SentComment, NOT_COMMENTS).max(2000, NOT_COMMENTS).nullish() }),
  reply: z.object({ name: z.string(), folder: z.array(z.string()), device: z.string(), inMargin: z.number().optional(), atEnd: z.number().optional() }),
});

/** A mark made on what was sent, placed in the document's text as it is now (DeviceMark). */
const Mark = z.object({
  id: z.string(),
  device: z.object({ id: z.string(), label: z.string() }),
  sent: z.string(),
  page: z.number().nullable(),
  kind: z.enum(['highlight', 'ink']),
  text: z.string().nullable(),
  colour: z.string(),
  svg: z.string().optional(),
  placed: z.enum(['over', 'beside', 'near', 'anchored']).optional(),
  passage: z.object({ exact: z.string(), prefix: z.string(), suffix: z.string(), start: z.number(), end: z.number() }).nullable(),
}) satisfies z.ZodType<DeviceMark>;

/** The marks made on what was sent of a document, each placed in its text as it is now; `fresh`, listed again now. */
export const MARKS = defineRoute({
  method: 'GET',
  path: 'marks',
  query: z.object({ path: z.string().optional(), fresh: flag }),
  reply: z.object({ marks: z.array(Mark), problems: z.array(z.string()) }),
});

/** Something to bring in, by device (CaptureView), with its version there. */
const Capture = z.object({ device: z.object({ id: z.string(), label: z.string() }), id: z.string(), version: z.string(), name: z.string(), folder: z.array(z.string()) }) satisfies z.ZodType<CaptureView>;

/** What can be brought in (notebooks in the Kuraa folder), by device. */
export const CAPTURES = defineRoute({ method: 'GET', path: 'captures', reply: z.object({ captures: z.array(Capture) }) });

/** A notebook of a device, and the folder of the workspace it is brought into ('' the top level). */
const Bringing = z.object({ device: z.string(), id: z.string(), folder: z.string() });

/** One brought in as a new document there: its path, and how many files it brought. */
export const TAKE = defineRoute({ method: 'POST', path: 'take', body: Bringing, reply: z.object({ path: z.string(), files: z.number() }) });

/** One brought in as a document linked to it (0191): its path (the one linked already, if any). */
export const LINK = defineRoute({ method: 'POST', path: 'link', body: Bringing, reply: z.object({ path: z.string(), already: z.boolean().optional() }) });

/** Each device, as the Devices view shows it (DeviceOverview). */
const Overview = z.object({
  id: z.string(),
  label: z.string(),
  account: z.string().nullable(),
  browse: z.boolean(),
  sent: z.array(z.object({ id: z.string(), name: z.string(), folder: z.array(z.string()), path: z.string(), sent: z.string().nullable(), highlights: z.number(), drawings: z.number(), notKept: z.number() })),
  notebooks: z.array(z.object({ id: z.string(), name: z.string(), folder: z.array(z.string()), linked: z.string().nullable().optional() })).nullable(),
  problems: z.array(z.string()),
}) satisfies z.ZodType<DeviceOverview>;

/** Each device, whose account it reaches, what was sent to it from this workspace with its marks, its notebooks; `fresh`, listed again now. */
export const OVERVIEW = defineRoute({ method: 'GET', path: 'overview', query: z.object({ fresh: flag }), reply: z.object({ devices: z.array(Overview) }) });

/** A folder or a document of a device's library. */
const Entry = z.object({ id: z.string(), name: z.string(), parent: z.string(), folder: z.boolean(), modified: z.string().nullable() }) satisfies z.ZodType<DeviceLibraryEntry>;

/** Every folder and document on a device, to browse; whether folders may be made and things moved to its trash from here, and its notebooks linked here. */
export const LIBRARY = defineRoute({
  method: 'GET',
  path: 'library',
  query: z.object({ device: z.string() }),
  reply: z.object({ entries: z.array(Entry), own: z.string().nullable(), changes: z.boolean(), linked: z.array(z.string()), folders: z.array(z.object({ id: z.string(), path: z.string() })).optional(), adds: z.boolean().optional(), moves: z.boolean().optional(), trashed: z.array(Entry).optional() }),
});

/** A folder link as it stands (0465: FolderLinkView). */
const FolderLink = z.object({
  path: z.string(),
  device: z.object({ id: z.string(), label: z.string() }),
  folder: z.string(),
  name: z.string(),
  by: z.object({ name: z.string(), you: z.boolean() }).nullable(),
  state: z.enum(['in-step', 'filling', 'gone', 'problem', 'elsewhere', 'waiting']),
  why: z.array(z.string()),
  at: z.string().nullable(),
  documents: z.number(),
  waiting: z.number(),
}) satisfies z.ZodType<FolderLinkView>;

/** The folders linked whole in this workspace (0465). */
export const FOLDER_LINKS = defineRoute({ method: 'GET', path: 'folder-links', reply: z.object({ links: z.array(FolderLink) }) });

const NOT_A_LINK = 'That is not a folder to link.';
/** A device's folder (`''` its whole library) linked whole to a folder of the workspace (0465): where. */
export const FOLDER_LINK = defineRoute({
  method: 'POST',
  path: 'folder-link',
  body: z.object({ device: z.string(NOT_A_LINK), folder: z.string(NOT_A_LINK).max(200, NOT_A_LINK), path: z.string(NOT_A_LINK).min(1, NOT_A_LINK).max(1000, NOT_A_LINK) }),
  reply: z.object({ path: z.string() }),
});

/** A folder link undone (0465): its documents copies from then. */
export const FOLDER_UNLINK = defineRoute({ method: 'POST', path: 'folder-unlink', body: z.object({ path: z.string(NOT_A_LINK).min(1, NOT_A_LINK).max(1000, NOT_A_LINK) }), reply: z.object({ ok: z.literal(true) }) });

const NOT_A_FOLDER = 'That is not a folder to make.';
/** A folder made there (0390): it, as listed. */
export const LIBRARY_FOLDER = defineRoute({
  method: 'POST',
  path: 'library/folder',
  body: z.object({ device: z.string(), parent: z.string(NOT_A_FOLDER).max(200, NOT_A_FOLDER), name: z.string(NOT_A_FOLDER) }),
  reply: Entry,
});

/** The largest file added to a device from here (0720, 1157): held whole by the host while it goes. */
export const MOST_FILE_BYTES = 256 * 1024 * 1024;
/** One larger than this is sent to the host in parts of it (1157): a route takes 64 MB at once. */
export const FILE_PART_BYTES = 32 * 1024 * 1024;
const NOT_A_FILE = 'That is not a file to add.';
const TOO_LARGE = `That is more than ${MOST_FILE_BYTES / 1024 / 1024} MB, the most a file may be.`;
/**
 * A file of the computer added in a folder of the device (0720): its bytes as they are; it, as listed. A large one in
 * parts (1157), one after another: each says which file's it is (`upload`), where it starts and how large the file is;
 * added with its last, each before it answered null.
 */
export const LIBRARY_FILE = defineRoute({
  method: 'POST',
  path: 'library/file',
  query: z.object({ device: z.string(NOT_A_FILE), parent: z.string(NOT_A_FILE).max(200, NOT_A_FILE), name: z.string(NOT_A_FILE).min(1, NOT_A_FILE).max(1000, NOT_A_FILE), upload: z.string().regex(/^[A-Za-z0-9-]{8,64}$/, NOT_A_FILE).optional(), start: z.coerce.number().int().min(0).default(0), size: z.coerce.number().int().min(1).max(MOST_FILE_BYTES, TOO_LARGE).optional() }),
  body: BYTES,
  reply: Entry.nullable(),
});

/** The most things moved or edits written at once: more than a person does between two. */
export const MOST_EDITS = 500;
const NOT_THINGS = 'Those are not things on the device.';
const Things = z.array(z.string(NOT_THINGS).min(1, NOT_THINGS).max(200, NOT_THINGS), NOT_THINGS).min(1, NOT_THINGS).max(MOST_EDITS, NOT_THINGS);
/** Folders and documents moved to its trash, never deleted for good (0390): how many. */
export const LIBRARY_TRASH = defineRoute({
  method: 'POST',
  path: 'library/trash',
  body: z.object({ device: z.string(), ids: Things }),
  reply: z.object({ trashed: z.number() }),
});

/** Taken out of its trash again, to the top of its library (1134): how many. */
export const LIBRARY_RESTORE = defineRoute({
  method: 'POST',
  path: 'library/restore',
  body: z.object({ device: z.string(), ids: Things }),
  reply: z.object({ restored: z.number() }),
});

/** Folders and documents moved into another folder there, `''` its top (1134): how many. */
export const LIBRARY_MOVE = defineRoute({
  method: 'POST',
  path: 'library/move',
  body: z.object({ device: z.string(), ids: Things, parent: z.string(NOT_THINGS).max(200, NOT_THINGS) }),
  reply: z.object({ moved: z.number() }),
});

/** A folder or a document renamed there (1134): it, as listed. */
export const LIBRARY_RENAME = defineRoute({
  method: 'POST',
  path: 'library/rename',
  body: z.object({ device: z.string(), id: z.string(NOT_THINGS).min(1, NOT_THINGS).max(200, NOT_THINGS), name: z.string(NOT_THINGS) }),
  reply: Entry,
});

/**
 * One document of its library, read now to show: a PDF or an EPUB as it is there (an EPUB only saved); a notebook's
 * pages as JSON (`application/json`: { name, format: 'notebook', pages, linked }), which only the device can say it is.
 */
export const DOCUMENT = defineRoute({ method: 'GET', path: 'document', query: z.object({ device: z.string(), id: z.string() }), reply: BYTES });

/** A document of a device's library, its pages as the device draws them (DevicePages). */
const Pages = z.looseObject({
  name: z.string(),
  format: z.enum(['pdf', 'epub', 'notebook']),
  version: z.string(),
  dpi: z.number(),
  // Each page as the device's provider draws it (the contract's DrawnPage): its shape is the component's, large.
  pages: z.array(z.custom<DevicePage>((p) => !!p && typeof p === 'object')),
  linked: z.string().nullable(),
  editable: z.boolean(),
});

/** One document of its library, its pages as the device draws them (0252, step 2); null where the device cannot say. */
export const PAGES = defineRoute({ method: 'GET', path: 'pages', query: z.object({ device: z.string(), id: z.string() }), reply: Pages.nullable() });

/** The most points in a stroke. */
const MOST_POINTS = 20_000;
const NOT_EDITS = 'Those are not edits of a page.';
const text = (most: number) => z.string(NOT_EDITS).min(1, NOT_EDITS).max(most, NOT_EDITS);
const coordinate = z.number(NOT_EDITS).refine((n) => Number.isFinite(n) && Math.abs(n) < 100_000, NOT_EDITS);
const colour = z.string(NOT_EDITS).regex(/^#[0-9a-f]{6}$/i, NOT_EDITS);
const charId = z.string(NOT_EDITS).regex(/^(\d+:\d+|new:\d+:\d+)$/, NOT_EDITS);
/** An edit made here of a device's page (the contract's PageEdit), bounded as any request is. */
const Edit = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('delete'), page: text(100), id: text(60) }),
  z.object({
    kind: z.literal('text'),
    page: text(100),
    inserts: z.array(z.object({ after: charId.nullable(), text: z.string(NOT_EDITS).max(100_000, NOT_EDITS) }), NOT_EDITS),
    deletes: z.array(charId, NOT_EDITS),
    styles: z.array(z.object({ paragraph: charId, style: z.string(NOT_EDITS) }), NOT_EDITS),
  }).refine((e) => e.inserts.length + e.deletes.length + e.styles.length <= 100_000, NOT_EDITS),
  z.object({
    kind: z.literal('highlight'),
    page: text(100),
    text: text(5000),
    colour,
    rects: z.array(z.object({ x: coordinate, y: coordinate, w: coordinate, h: coordinate }), NOT_EDITS).min(1, NOT_EDITS).max(200, NOT_EDITS),
  }),
  z.object({
    kind: z.literal('stroke'),
    page: text(100),
    pen: text(40),
    colour,
    width: coordinate.refine((n) => n > 0, NOT_EDITS),
    points: z.array(coordinate, NOT_EDITS).min(2, NOT_EDITS).max(MOST_POINTS * 2, NOT_EDITS).refine((p) => p.length % 2 === 0, NOT_EDITS),
  }),
], { error: NOT_EDITS });

/** Edits made here written to a document's pages (0252, steps 3 and 4): its new version, and the ids of what was added. */
export const EDIT = defineRoute({
  method: 'POST',
  path: 'edit',
  body: z.object({ device: z.string(), id: z.string(), edits: z.array(Edit, NOT_EDITS).min(1, NOT_EDITS).max(MOST_EDITS, NOT_EDITS) }),
  reply: z.object({ version: z.string(), added: z.array(z.string()) }),
});

// ——— Its part for the person's ———

/** A device as its person part lists it. */
const Paired = z.object({
  id: z.string(),
  label: z.string(),
  /** Its provider's feature: that feature's page in Settings › Components has its pairing. */
  feature: z.string(),
  account: z.object({ name: z.string(), limits: z.string().optional() }).nullable(),
  send: z.object({ formats: z.array(z.string()) }).nullable(),
  writes: z.boolean().nullable(),
});

/** Each device, whose account its pairing reaches (never the pairing), what it may be sent, whether its pages may be written (null where they cannot be). */
export const PAIRED = defineRoute({ method: 'GET', path: 'paired', reply: z.object({ devices: z.array(Paired) }) });

const NOT_WRITES = 'Missing device, or “on” (true or false)';
/** Its pages written from Kuraa, or not (0252). */
export const PAIRED_WRITES = defineRoute({
  method: 'POST',
  path: 'paired/writes',
  body: z.object({ device: z.string(NOT_WRITES), on: z.boolean(NOT_WRITES) }),
  reply: z.object({ writes: z.boolean() }),
});

/** A link as it stands (PdfLinkView). */
const PdfLink = z.object({
  id: z.string(),
  device: z.object({ id: z.string(), label: z.string() }),
  document: z.string(),
  name: z.string(),
  source: z.object({ id: z.string(), label: z.string() }),
  library: z.string(),
  item: z.string(),
  file: z.string(),
  state: z.enum(['in-step', 'stopped']),
  why: z.array(z.string()),
  at: z.string().nullable(),
  notWritten: z.array(z.string()),
  marks: z.object({ written: z.number(), deletedThere: z.number(), goneHere: z.number() }),
}) satisfies z.ZodType<PdfLinkView>;

/** What is named, each said where it is missing. */
const named = (what: string) => z.string(`Missing ${what}`).min(1, `Missing ${what}`);
/** A library's PDF and a device: which library, item and file, and which device. */
const Target = z.object({ device: named('device'), source: named('source'), library: named('library'), item: named('item'), file: named('file') });
/** …and the document on the device. */
const OnDevice = Target.extend({ document: named('document') });

/** Every link, and how it stands. */
export const PDF_LINKS = defineRoute({ method: 'GET', path: 'pdf-links', reply: z.object({ links: z.array(PdfLink) }) });
/** The library's PDF sent to the device, linked. */
export const PDF_LINK_SEND = defineRoute({ method: 'POST', path: 'pdf-links/send', body: Target, reply: z.object({ link: PdfLink }) });
/** A PDF on the device linked (the same file). */
export const PDF_LINK_LINK = defineRoute({ method: 'POST', path: 'pdf-links/link', body: OnDevice, reply: z.object({ link: PdfLink }) });
/** What is marked on it written to the library once, nothing linked. */
export const PDF_LINK_COPY = defineRoute({ method: 'POST', path: 'pdf-links/copy', body: OnDevice, reply: z.object({ written: z.number(), notWritten: z.array(z.string()) }) });

const NOT_MATCH = 'Missing device or document';
/** The library's file that a PDF on the device is (by its MD5), or null. */
export const PDF_LINK_MATCH = defineRoute({
  method: 'GET',
  path: 'pdf-links/match',
  query: z.object({ device: z.string(NOT_MATCH).min(1, NOT_MATCH), document: z.string(NOT_MATCH).min(1, NOT_MATCH) }),
  reply: z.object({
    match: z.object({ source: z.string(), sourceLabel: z.string(), library: z.string(), libraryName: z.string(), item: z.string(), file: z.string(), title: z.string(), mayWrite: z.string().nullable() }).nullable() satisfies z.ZodType<PdfLinkMatch | null>,
  }),
});

/** A link, by its id. */
const LinkId = z.object({ id: named('id') });
/** Kept in step now (a stopped one tried again). */
export const PDF_LINK_KEEP = defineRoute({ method: 'POST', path: 'pdf-links/keep', body: LinkId, reply: z.object({ link: PdfLink }) });
/** The link ended; what was written stays in the library. */
export const PDF_LINK_UNLINK = defineRoute({ method: 'POST', path: 'pdf-links/unlink', body: LinkId, reply: z.object({ ok: z.literal(true) }) });
