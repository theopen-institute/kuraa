// The Library's routes (0417 §8), defined once: its workspace part serves them (./index.ts, ./references.ts,
// ./links.ts) and its page asks them (./reference-service.ts, ./citing.ts, ./quote.ts). What they answer is what the page's service gives (./contract.ts).
import { BYTES, defineRoute } from '@kuraa-writer/feature-kit';
import { z } from 'zod';

// ── What the replies are made of

/** An item as a list or a match shows it. */
const Summary = z.object({ id: z.string(), key: z.string().nullable(), authors: z.array(z.string()), year: z.string(), title: z.string() });
/** An item as a library's page lists it, with the key the workspace cites it by, if it does. */
const ListItem = Summary.extend({ cited: z.string().nullable(), notes: z.number(), attachments: z.number(), pdf: z.object({ key: z.string(), title: z.string(), type: z.string(), name: z.string().nullable() }).optional() });
const Collection = z.object({ id: z.string(), name: z.string(), parent: z.string().nullable(), size: z.number() });
const Note = z.object({ id: z.string(), parent: z.string().nullable(), title: z.string(), version: z.number() });
const Named = z.object({ id: z.string(), label: z.string() });
const Place = z.object({ id: z.string(), name: z.string() });
/** A document linked to a note, and how it stands. */
const LinkStatus = z.object({
  path: z.string(),
  note: z.string(),
  place: z.string().optional(),
  state: z.enum(['in-step', 'not-sent', 'conflict', 'elsewhere', 'gone', 'problem', 'waiting']),
  why: z.array(z.string()).optional(),
  at: z.string().optional(),
});
const Links = z.object({ links: z.array(LinkStatus) });
/** A PDF's reference (0215): an entry of the workspace's bibliography by its key, or an item of a library by its address. */
const SourceLink = z.object({ key: z.string().optional(), id: z.string().optional() });

/** A string a request must give, saying so in words where it does not. */
const said = (words: string) => z.string(words).min(1, words);

// ── The person's libraries (References', 0427: refused, saying why, on a host that is not theirs)

/** Each source, whose account its key reaches (never the key), its libraries as switched, each switched on's copy. */
export const YOUR_SOURCES = defineRoute({
  method: 'GET',
  path: 'sources',
  reply: z.object({
    sources: z.array(Named.extend({
      account: z.object({
        name: z.string(),
        libraries: z.array(Place.extend({
          read: z.boolean(),
          notes: z.boolean(),
          write: z.boolean(),
          on: z.boolean(),
          edits: z.boolean().optional(),
          marks: z.boolean().optional(),
          copy: z.object({ updated: z.string().nullable(), size: z.number(), problem: z.string().nullable() }).nullable(),
        })),
      }).nullable(),
    })),
  }),
});

/** What its person part tells its pages as the libraries switched on change (a library switched, a key added). */
export const LIBRARIES_CHANGED = { libraries: 'changed' } as const;

// ── A PDF's reference (0215: Quote), the workspace's

/** A PDF's reference: as linked, else by its name where the workspace's bibliography has that key; null where neither. */
export const PDF_SOURCE = defineRoute({
  method: 'POST',
  path: 'source',
  body: z.object({ path: said('Say which file') }),
  reply: z.object({ link: SourceLink.nullable(), by: z.enum(['linked', 'named']).nullable() }),
});

/** A PDF linked to its reference, or the link taken away (neither key nor id). */
export const LINK_PDF = defineRoute({
  method: 'POST',
  path: 'link',
  body: z.object({ path: said('Say which file'), key: z.string().optional(), id: z.string().optional() }),
  reply: z.object({ link: SourceLink.nullable() }),
});

/** The workspace's bibliography's entries, to choose a PDF's reference from. */
export const ENTRIES = defineRoute({
  method: 'GET',
  path: 'entries',
  reply: z.array(z.object({ key: z.string(), title: z.string(), authors: z.array(z.string()), year: z.string() })),
});

// ── Searching and citing

/**
 * Items of the libraries switched on, less those `file` cites; with none, why. With `source` and `library` (0600), of
 * that one library alone: none, and why, where it is not one of the person's switched on.
 */
export const SEARCH = defineRoute({
  method: 'GET',
  path: 'search',
  query: z.object({ q: z.string().optional(), file: z.string().optional(), limit: z.coerce.number().optional(), source: z.string().optional(), library: z.string().optional() }),
  reply: z.object({ label: z.string().optional(), reason: z.string().optional(), items: z.array(Summary.extend({ library: z.string().optional() })) }),
});

/** An item put in the bibliography `file` (else the workspace's own): its key there. */
export const CITE = defineRoute({
  method: 'POST',
  path: 'cite',
  body: z.object({ item: said('Say which item to cite'), file: z.string().optional() }),
  reply: z.object({ key: z.string(), file: z.string(), entry: Summary }),
});

// ── Browsing

/** A library's collections, and how its copy stands. */
export const COLLECTIONS = defineRoute({
  method: 'GET',
  path: 'collections',
  query: z.object({ source: z.string().optional(), library: z.string().optional() }),
  reply: z.object({ collections: z.array(Collection), updated: z.string().nullable(), size: z.number(), problem: z.string().nullable() }),
});

/** A page of a library's items, each with the key the workspace cites it by, if it does. */
export const ITEMS = defineRoute({
  method: 'GET',
  path: 'items',
  query: z.object({
    source: z.string().optional(),
    library: z.string().optional(),
    collection: z.string().optional(),
    q: z.string().optional(),
    sort: z.enum(['author', 'year', 'title', 'added']).optional(),
    start: z.coerce.number().optional(),
    limit: z.coerce.number().optional(),
  }),
  reply: z.object({ total: z.number(), items: z.array(ListItem) }),
});

/** One item, whole, and where the workspace cites it. */
export const ITEM = defineRoute({
  method: 'GET',
  path: 'item',
  query: z.object({ id: z.string() }),
  reply: Summary.extend({
    source: Named,
    library: Place,
    csl: z.record(z.string(), z.unknown()),
    kind: z.string().nullable(),
    added: z.string().nullable(),
    notes: z.number(),
    attachments: z.number(),
    openIn: z.string().nullable(),
    collections: z.array(z.string()),
    cited: z.array(z.object({ file: z.string(), key: z.string(), changed: z.boolean() })),
    files: z.array(z.object({ key: z.string(), title: z.string(), type: z.string(), name: z.string().nullable(), kind: z.enum(['stored', 'linked', 'link']), url: z.string().optional(), md5: z.string().optional() })),
  }),
});

/** One of an item's files kept at its library, as it comes. */
export const FILE = defineRoute({
  method: 'GET',
  path: 'file',
  query: z.object({ item: z.string(), key: z.string() }),
  reply: BYTES,
});

/** The annotations on one of an item's files at its library, to be drawn over it (1118; references' PdfAnnotation): none where the library keeps none. */
export const ANNOTATIONS = defineRoute({
  method: 'GET',
  path: 'annotations',
  query: z.object({ item: z.string(), key: z.string() }),
  reply: z.object({
    annotations: z.array(z.object({
      id: z.string(),
      kind: z.enum(['highlight', 'underline', 'ink', 'note', 'text', 'image', 'other']),
      page: z.number(),
      colour: z.string(),
      comment: z.string(),
      rects: z.array(z.tuple([z.number(), z.number(), z.number(), z.number()])).optional(),
      paths: z.array(z.array(z.number())).optional(),
      width: z.number().optional(),
    })),
  }),
});

/** The entries the workspace's CSL JSON files cite from a library, and whether each says other than the item does now. */
export const CITED = defineRoute({
  method: 'GET',
  path: 'cited',
  reply: z.object({ cited: z.array(z.object({ file: z.string(), key: z.string(), source: z.string(), id: z.string(), title: z.string(), changed: z.boolean().nullable() })) }),
});

/** Those entries (else every one that says other than its item) made as the item is now, their keys kept. */
export const UPDATE_CITED = defineRoute({
  method: 'POST',
  path: 'cited/update',
  body: z.object({ entries: z.array(z.object({ file: z.string(), key: z.string() })).optional() }),
  reply: z.object({ updated: z.number() }),
});

// ── Notes read

/** An item's notes (`item`), or a library's own (`source`, `library`), and whether the key may read notes there. */
export const NOTES = defineRoute({
  method: 'GET',
  path: 'notes',
  query: z.object({ item: z.string().optional(), source: z.string().optional(), library: z.string().optional() }),
  reply: z.object({ notes: z.array(Note), read: z.boolean() }),
});

/** One note read: as Markdown, as safe HTML, what it cites, what a document cannot hold the same. */
export const NOTE = defineRoute({
  method: 'GET',
  path: 'note',
  query: z.object({ id: z.string() }),
  reply: z.object({
    note: Note,
    markdown: z.string(),
    shown: z.string(),
    cites: z.array(z.string()),
    lost: z.array(z.string()),
    why: z.array(z.string()).optional(),
    images: z.array(z.string()).optional(),
    source: Named,
    library: Place,
  }),
});

// ── Documents linked to notes (links.ts)

/** The workspace's linked documents, and how each stands. */
export const LINKS = defineRoute({ method: 'GET', path: 'links', reply: Links });

/** The links kept in step now: how each stands after. */
export const SYNC_LINKS = defineRoute({ method: 'POST', path: 'links/sync', reply: Links });

/** A link kept in step from another computer, kept in step here instead. */
export const TAKE_OVER = defineRoute({ method: 'POST', path: 'links/take-over', body: z.object({ path: z.string() }), reply: Links });

/** A document unlinked: the field taken out of its header (both stay). */
export const UNLINK = defineRoute({ method: 'POST', path: 'links/unlink', body: z.object({ path: z.string() }) });

/** A document made from a note, linked to it; the one already linked to it, if there is one. */
export const LINK_NOTE = defineRoute({
  method: 'POST',
  path: 'note/link',
  body: z.object({ id: said('Say which note'), folder: z.string().optional() }),
  reply: z.object({ path: z.string(), already: z.boolean().optional() }),
});

/** A Markdown document of the workspace linked to a note there is already. */
export const LINK_DOCUMENT = defineRoute({
  method: 'POST',
  path: 'note/link-document',
  body: z.object({ id: z.string(), path: z.string() }),
  reply: z.object({ path: z.string() }),
});

// ── Notes edited in place

/** The note to edit, why it may not be (if not), what was typed and not yet taken. */
export const EDIT_NOTE = defineRoute({
  method: 'GET',
  path: 'note/edit',
  query: z.object({ id: z.string() }),
  reply: z.object({
    note: Note,
    markdown: z.string(),
    why: z.array(z.string()),
    rewritten: z.array(z.string()).optional(),
    label: z.string(),
    library: z.string(),
    item: z.string().nullable(),
    draft: z.object({ text: z.string(), base: z.string(), version: z.number() }).nullable(),
  }),
});

const SAVE_SAYS = 'Say the note, what was typed, the text it began from, and its version';

/** What was typed, sent from the version it was read at (merged where it changed meanwhile). */
export const SAVE_NOTE = defineRoute({
  method: 'POST',
  path: 'note/save',
  body: z.object({ id: said(SAVE_SAYS), text: z.string(SAVE_SAYS), base: z.string(SAVE_SAYS), version: z.number(SAVE_SAYS).int(SAVE_SAYS) }),
  reply: z.object({ state: z.enum(['saved', 'conflict', 'not-sent', 'waiting']), text: z.string(), base: z.string(), version: z.number(), why: z.array(z.string()).optional() }),
});

/** A key for an item cited in a note edited in place, nothing written. */
export const NOTE_KEY = defineRoute({ method: 'GET', path: 'note/key', query: z.object({ item: z.string() }), reply: z.object({ key: z.string() }) });

// ── Notes made from documents, and copied into the workspace

/** A new note on an item, made from a document, the document linked to it. */
export const NEW_NOTE = defineRoute({
  method: 'POST',
  path: 'note/new',
  body: z.object({ item: z.string(), file: z.string() }),
  reply: z.object({ note: Note, linked: z.string().nullable() }),
});

/** A new note on an item, empty, to be written in place. */
export const START_NOTE = defineRoute({ method: 'POST', path: 'note/start', body: z.object({ item: z.string() }), reply: z.object({ note: Note }) });

/** A note made a document of its own (a copy, not linked), what it cites put in the bibliography first. */
export const COPY_NOTE = defineRoute({
  method: 'POST',
  path: 'note/copy',
  body: z.object({ id: z.string(), folder: z.string().optional() }),
  reply: z.object({ path: z.string(), lost: z.array(z.string()) }),
});
