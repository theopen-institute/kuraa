import { g as DocumentSemantics, h as DocumentHeaderBlock, i as DocumentLines } from './shared-index.d.js';
import { DocumentType } from './index.js';
export { C as COPIED_LINK, j as MergeChunk, k as MergeHunk, l as MergeKey, m as countMarkers, n as diff3, p as filesFolderOf, q as hunksBy, r as isFormerLibraryChoice, s as isOwnFileName, t as mergeLines, u as relativeTarget, v as rewriteReferences, w as workspacePath } from './shared-index.d.js';
import { Node } from 'prosemirror-model';

/** What `liveWords` reads of a document's type: what its code is, and its header's block (0428). */
type WordsType = {
    semantics?: Pick<DocumentSemantics, 'code'>;
    header?: {
        block?: Pick<DocumentHeaderBlock, 'is'>;
    };
    lines?: Pick<DocumentLines, 'line'>;
};
/** The words in a document's text, as its type counts them (its `prose`); null for a type without prose. @since feature-kit 5.0 */
declare function proseWords(type: {
    prose?(text: string): string;
} | undefined, text: string): number | null;
/**
 * How a document's words changed from one text to another (0094), each as a
 * reader reads it (its type's `prose`, 0123):
 * `net`, how many more there are (fewer, below nought); `added`, the words
 * written, each word counted as many more times as it appears now than before
 * (in any case), so a sentence rewritten counts though the length stays,
 * and a paragraph moved counts nothing. A document that is new (before: null)
 * or gone (after: null) is counted from or to nothing.
 * @since feature-kit 5.0
 */
declare function wordChange(before: string | null, after: string | null): {
    net: number;
    added: number;
};
/**
 * The words of a document as it is open, counted as a file's are: each
 * paragraph's text, but code (blocks, inline), the header, maths and other
 * atoms, which are not prose. (Words' and Composition's: 0094, 0120.) Its
 * blocks of code, its header and its lines (a file of lines has no prose) as
 * its `type` says (0428: `semantics.code`, `header.block`, `lines`), where
 * given; else the blocks its schema marks as code.
 * @since feature-kit 5.0
 */
declare function liveWords(doc: Node, type?: WordsType): number;
/** A target as a header or a field has it (`target-words`): a whole number above nought, or null. @since feature-kit 5.0 */
declare function targetOf(v: unknown): number | null;

/** The filename stem for a title: 'Tidal energy: a study' → 'tidal-energy-a-study', 'Café' → 'café', 'Война и мир' → 'война-и-мир'. @since feature-kit 5.0 */
declare function slugify(title: string): string;
/**
 * A path for a document with this title, in `folder` ('' or 'notes/'): its
 * slug and extension, with a number added if the folder has one by that name
 * (`except`: the document's own path, when renaming it).
 * @since feature-kit 5.0
 */
declare function pathForTitle(title: string, extension: string, folder: string, taken: string[], except?: string): string;
/**
 * A folder's name from a title, as people read it (a folder's name is its
 * heading in a book: 0093), made safe everywhere: none of < > : " \ | ? * / or
 * control characters, not ending in a dot or space, not starting with a dot,
 * never a name Windows reserves; at most 80 characters, cut at a word;
 * "Untitled" if nothing is left. Unique among `taken` (names in the same
 * folder, case aside), with a number added.
 * @since feature-kit 5.0
 */
declare function folderName(title: string, taken?: Iterable<string>): string;
/** What a document without a title is called until it has one (0270): when it was made, where its name says so. @since feature-kit 5.0 */
declare const untitledName: (path: string, now?: Date) => string | null;

/** The workspace's own folder, at its top. @since feature-kit 6.1 */
declare const APP_FOLDER = ".kuraa";
/** What a new folder holds, as git keeps no empty one: no view shows it. @since feature-kit 6.1 */
declare const KEEP_FILE = ".gitkeep";
/** Whether a name is one of the app's files about its folder (0093: `.kuraa-order`, `.kuraa-compile.yml`). @since feature-kit 6.1 */
declare const isAppName: (name: string) => boolean;
/** Whether a path is the workspace's own folder or in it. @since feature-kit 6.1 */
declare const inAppFolder: (path: string) => boolean;
/**
 * Whether a path is the app's own: the workspace's folder or in it, or a file about its folder by its name. Not shown,
 * searched, ordered, compiled, offered to link to, imported or moved as the workspace's.
 * @since feature-kit 6.1
 */
declare const isAppPath: (path: string) => boolean;

/**
 * A file as the order reads it: its path, and a document's title (null: it has none yet; absent for other files); and
 * when it last changed, where the workspace lists its newest first (1108), else absent.
 * @since feature-kit 5.0 (`modified`: 7.1, `called`: 7.2)
 */
interface OrderedFile {
    path: string;
    title?: string | null;
    /** A file that is no document: the title given it in its fields (0766), where one was. */
    called?: string;
    modified?: number;
}
/**
 * What the sidebar shows for a file: a document's title; for one without a title yet, when it was made, where its
 * name says so (0270: one New file made), else its filename; and a file that is not a document, the title given it
 * (1112), else its filename.
 * @since feature-kit 5.0
 */
declare const shownName: (f: OrderedFile) => string;
/**
 * Files in the order people read them: documents without a title first (0270), the newest made first; then, where the
 * workspace lists its newest first (1108: each file says when it changed), the last changed; then by title (or
 * filename), numbers in order, ignoring case; then by path.
 * @since feature-kit 5.0
 */
declare const byShownName: (a: OrderedFile, b: OrderedFile) => number;
/**
 * What is in a folder in the order shown (0093, 0306): where it has an order
 * (the names its `.kuraa-order` lists), what that does not name first, as it
 * comes (by name: folders first, then files by title): new there, made
 * elsewhere or not yet named; then what it names, as it names it.
 * @since feature-kit 5.0
 */
declare function inOrder<T extends {
    name: string;
}>(byName: readonly T[], order: readonly string[] | null | undefined): T[];
/**
 * A folder's children in the order shown (0093, 0270, 0273, 0306): drafts first (`drafts`: New file's, not yet
 * titled), the newest made first, above the folders too, so a new draft is at the top; then folders by name and the
 * other files (`files` sorted by `byShownName`). In an arranged folder, what its order does not name comes first so,
 * then what it names, as it names it; a draft its order names stays put.
 * @since feature-kit 5.0
 */
declare function arranged<T extends {
    name: string;
}>(folders: readonly T[], files: readonly T[], drafts: ReadonlySet<string>, order: readonly string[] | null | undefined): T[];
/**
 * The names of drafts among `files` (0273): documents without a title whose name says when New file made them. Not
 * any untitled document: one a book runs on, untitled, between its chapters keeps its place.
 * @since feature-kit 5.0
 */
declare const draftNames: (files: readonly OrderedFile[]) => Set<string>;
/** A row's content: a folder, or a file. @since feature-kit 5.0 */
type Child<F extends OrderedFile = OrderedFile> = {
    name: string;
    folder: Folder<F>;
    file?: undefined;
} | {
    name: string;
    file: F;
    folder?: undefined;
};
/**
 * A folder of the workspace, with what is in it, of the files given to `buildTree` (theirs, as they were given).
 * @since feature-kit 5.0
 */
interface Folder<F extends OrderedFile = OrderedFile> {
    name: string;
    path: string;
    folders: Map<string, Folder<F>>;
    files: F[];
    /** Its own text (0147: a document with documents in it), kept apart from what is in it; absent for none. */
    text?: F;
    /** What is in it, in the order shown (0093): as arranged, where it has an order; then by name, folders first. */
    children: Child<F>[];
}
/**
 * A folder's order, as people arranged it: the names of what is in it ('' the top level); null where it has none.
 * @since feature-kit 5.0
 */
type Orders = (folder: string) => readonly string[] | null;
/**
 * The name of a folder's own text among the names in it (0147), as the core says (`folderText`); null for none.
 * @since feature-kit 5.0
 */
type FolderTexts = (folder: string, names: readonly string[]) => string | null;
/**
 * The workspace's files as folders, each one's children in the order shown; a
 * folder's own text (0147), where `texts` names one, kept as its `text`, not
 * among its children. The top level has none. Not the workspace's own folder, nor
 * git's placeholder in a folder (app-files.ts).
 * @since feature-kit 5.0
 */
declare function buildTree<F extends OrderedFile>(files: readonly F[], orders?: Orders, texts?: FolderTexts): Folder<F>;
/**
 * The files and folders chosen together (0150), by key (a folder's path ending in `/`), in the order shown, wherever
 * they are: each file chosen (a folder's own text too, where it is chosen itself), and each folder chosen, whole: what is
 * in it is not given again on its own.
 * @since feature-kit 7.2
 */
declare function chosenIn<D extends Folder>(root: D, chosen: readonly string[]): D['children'];
/** How a row is chosen (`chooseRows`): a click, one more or one less, or a range. @since feature-kit 7.2 */
type ChooseMode = 'plain' | 'toggle' | 'range';
/**
 * How rows, or cards, are chosen (0150, 0192): a plain click chooses none (it opens the
 * row, and starts a range there; ⌘ and ⌥ open it in a tab or beside); ⇧⌘-click
 * (Shift+Ctrl-click elsewhere) adds a row or takes it away, starting from the row open (`seed`)
 * where none is chosen yet; Shift-click chooses every row from where the range
 * began to this one. Rows by key (a folder's ending in `/`), `order` every row
 * there is, first to last. What is chosen, in that order, and where a range
 * now begins.
 * @since feature-kit 7.2
 */
declare function chooseRows(order: readonly string[], chosen: readonly string[], anchor: string | null, key: string, mode: ChooseMode, seed?: string | null): {
    chosen: string[];
    anchor: string;
};
/**
 * A folder's names after one of them, or several together (1117), in the order they had, are put before another
 * (`before`; null: at the end), taken from where they were, if they were there.
 * @since feature-kit 5.0
 */
declare function placeName(names: readonly string[], name: string | readonly string[], before: string | null): string[];
/**
 * A folder's names with one, or several together (1117), moved up (-1) or down (1) a place, those already at that end
 * staying; null where none can go further.
 * @since feature-kit 5.0
 */
declare function nudgeName(names: readonly string[], name: string | readonly string[], by: -1 | 1): string[] | null;

/** What the names of the header fields Kuraa keeps for itself begin with. @since feature-kit 5.0 */
declare const KURAA_FIELD_PREFIX = "kuraa-";
/** A field Kuraa keeps for itself, by its name before 0207 (`document-id`): its name now (`kuraa-document-id`). @since feature-kit 5.0 */
declare const kuraaField: (name: string) => string;
/** The name a field Kuraa keeps for itself had before 0207 (`kuraa-document-id` → `document-id`); null for any other field. @since feature-kit 5.0 */
declare function formerFieldName(field: string): string | null;
/** Each name a field has had: its name now, then its name before 0207, where it had another. @since feature-kit 5.0 */
declare function fieldNames(field: string): string[];
/** A field's value in a header's fields: by its name now, else by its name before 0207; undefined where it has neither. @since feature-kit 5.0 */
declare function fieldIn(fields: Record<string, unknown> | null | undefined, field: string): unknown;
/**
 * Fields to write into a header (null takes one away), each by its name now: a field Kuraa keeps for itself has its
 * name before 0207 taken away with it, so a header holds it once, by the name now.
 * @since feature-kit 5.0
 */
declare function writingFields<V>(fields: Record<string, V>): Record<string, V | null>;

/** What a link to a document by its id begins with. @since feature-kit 5.0 */
declare const DOC_SCHEME = "doc:";
/** A document's id, as a link may name it. @since feature-kit 5.0 */
declare const DOCUMENT_ID: RegExp;
/** The document a link's address names, and the heading in it, if one (`doc:k7f3q2#the-harbour`); null for any other address. @since feature-kit 5.0 */
declare function documentLinkOf(href: unknown): {
    id: string;
    anchor: string | null;
} | null;
/** The id a link's address names (`doc:k7f3q2` → `k7f3q2`), or null for any other address. @since feature-kit 5.0 */
declare function documentIdOf(href: unknown): string | null;
/** The address of a link to the document with this id (`k7f3q2` → `doc:k7f3q2`). @since feature-kit 5.0 */
declare const documentHref: (id: string) => string;
/** The header field a document's id is kept in (0207: one of Kuraa's own; `document-id` before, still read). @since feature-kit 5.0 */
declare const DOCUMENT_ID_FIELD = "kuraa-document-id";
/**
 * The id a header's fields give a document, by the field's name now or before 0207 (YAML reads an id of digits as a
 * number); null where it has none, or none a link could name. @since feature-kit 5.0
 */
declare function documentIdIn(fields: Record<string, unknown> | null | undefined): string | null;
/** The header fields giving a document this id: by the field's name now, its name before 0207 taken away. @since feature-kit 5.0 */
declare const documentIdFields: (id: string) => Record<string, string | null>;
/** A new document id: eight lowercase letters and digits, at random (36⁸, about 2.8 × 10¹²). @since feature-kit 5.0 */
declare function newDocumentId(): string;

/** The forms a type gives its documents' text in (0428 §4), by name: its `interchange`, or, from before it, `toPandoc`. */
declare function interchangeOf(type: Pick<DocumentType, 'interchange' | 'toPandoc'> | undefined): {
    readonly [form: string]: (text: string) => string;
};

/** A document not put in: the file named, the document that names it, and whether it is that one, or one it is within. @since feature-kit 7.4 */
interface NotIncluded {
    file: string;
    by: string;
    loop?: true;
}
/**
 * A document's text with those it includes put in, and those they include in turn: each without its header, as its
 * lines are indented or quoted where it goes, and what it refers to (an image, a link) written from the document it is
 * put in. One that cannot be read, or that would include itself, is left out, and named in `missing`. Changes nothing
 * in the workspace.
 * @since feature-kit 7.4
 */
declare function withIncludes(path: string, text: string, o: {
    typeOf(path: string): Pick<DocumentType, 'references' | 'header'> | undefined;
    read(path: string): Promise<string | null>;
}): Promise<{
    text: string;
    missing: NotIncluded[];
}>;
/** What is said of documents not put in, each named as the one that includes it writes it. @since feature-kit 7.4 */
declare const notIncludedText: (missing: readonly NotIncluded[]) => string;

/** The images that can be added: those every browser shows, and SVG (only ever shown as an image). @since feature-kit 5.0 */
type ImageType = 'png' | 'jpg' | 'gif' | 'webp' | 'svg';
/** Each image type's MIME type. @since feature-kit 5.0 */
declare const IMAGE_MIME: Record<ImageType, string>;
/** What a file written as an image is (`![A walk](walk.mp4)`), by its name: one played, a PDF, or null, an image. @since kuraa.format 4.24, feature-kit 7.5 */
declare function mediaKind(src: string): 'video' | 'audio' | 'pdf' | null;
/** The largest image that may be kept in a workspace (after its details are removed and it is made smaller, if it is). @since feature-kit 5.0 */
declare const MAX_IMAGE_BYTES: number;
/** The kind of image the bytes are, or null. An SVG must at least look like one. @since feature-kit 5.0 */
declare function sniffImage(bytes: Uint8Array): ImageType | null;

/** Who linked a document, as its header says. @since feature-kit 5.0 */
interface Linker {
    name: string;
    id: string | null;
}
/** Who a header says linked its document, if it says. @since feature-kit 5.0 */
declare function linkerOf(fields: Record<string, unknown> | null): Linker | null;
/** The header fields saying this person links a document now: their name, and this host's person's identity (`me`), where it has one. @since feature-kit 5.0 */
declare function linkerFields(me: string | null, by: {
    name: string;
} | null | undefined): Record<string, string>;
/** The fields taken away with a link (by their names now and before 0207). @since feature-kit 5.0 */
declare const UNLINKED: Record<string, null>;
/**
 * Whose a link is, to this host: `you` where its header names this host's person (`me`), `other` where it names
 * someone else (only their Kuraa keeps it in step), `unknown` where it names no identity (a link from before 0191, or
 * made with none): kept in step, as then, by the computer that keeps it.
 * @since feature-kit 5.0
 */
declare function whose(me: string | null, by: Linker | null): 'you' | 'other' | 'unknown';
/** The banner's words for who links it: the person this host serves where it names them, or names no one and is kept here. @since feature-kit 5.0 */
declare const byView: (me: string | null, by: Linker | null, keptHere: boolean) => {
    name: string;
    you: boolean;
} | null;

/** The header fields an import carries, beside the document's own: the workspace it is from first. @since feature-kit 5.0 */
declare const IMPORTED_FROM = "kuraa-imported-from";
/** What an import's header says of it. @since feature-kit 5.0 */
interface Imported {
    /** The other workspace's key (its own ID, or `root-` and its first commit's start). */
    from: string;
    /** Its name when it was imported. */
    workspace: string | null;
    /** Where the document was in it. */
    path: string | null;
    /** The commit it was taken at, and that commit's time. */
    commit: string;
    at: string | null;
    /** Who imported it: their name, and their identity's ID where they had one. */
    by: {
        name: string;
        id: string | null;
    } | null;
}
/** Whether a path is in the imports folder. @since feature-kit 5.0 */
declare const isImportPath: (path: string) => boolean;
/** What a header says of an import; null where it names none (no workspace, or no commit). @since feature-kit 5.0 */
declare function importOf(fields: Record<string, unknown> | null | undefined): Imported | null;

/**
 * Text as a reader sees it, with where each of its characters is in what it was read from: whitespace one space,
 * typography plain. For a Markdown source, its markup is left out: the header, emphasis and code marks, heading,
 * quote and list marks at the start of a line, footnote marks, a link's address, escapes.
 * @since feature-kit 5.0
 */
declare function readable(source: string, markdown?: boolean): {
    text: string;
    at: number[];
};
/**
 * A document's text as a reader sees it, read by its type (0298; Markdown's syntax, whatever the type, until then):
 * its blocks' text in order, its header left out (`header.block`, 0428 §2), typography plain, each character with where it is
 * in the source (`sourceMapOf`). A space between blocks, and for an inline node that is not text (a line break, an
 * image, a citation drawn as one: what it shows is not the document's text). Never throws: a type's parse never does.
 * @since feature-kit 5.0
 */
declare function readableOf(type: DocumentType, source: string): {
    text: string;
    at: number[];
};
/** A highlight's text as a reader sees it: as `readable`, with a word broken over a line by a hyphen joined again. @since feature-kit 5.0 */
declare function readableQuote(text: string): string;
/** A passage found in a text: where it starts and ends, and how many of its characters were wrong (none: exactly). @since feature-kit 5.0 */
interface FoundQuote {
    start: number;
    end: number;
    errors: number;
}
/**
 * Where a quoted passage is in a text, both read as a reader sees them (`readable`, `readableQuote`): exactly, the
 * occurrence its prefix and suffix agree with best (the first, where neither is given); else, for a quote of 12
 * characters or more, approximately (approx-string-match, as Hypothesis finds passages: at most one character in
 * eight wrong), the fewest errors, then the nearest the start. Null where it is not there. The one way a passage is
 * found, for a device's highlight in a source, a comment's words in a render, a source's words in a PDF.
 * @since feature-kit 5.0
 */
declare function findQuote(text: string, quote: string, context?: {
    prefix?: string;
    suffix?: string;
}): FoundQuote | null;

export { APP_FOLDER, DOCUMENT_ID, DOCUMENT_ID_FIELD, DOC_SCHEME, IMAGE_MIME, IMPORTED_FROM, KEEP_FILE, KURAA_FIELD_PREFIX, MAX_IMAGE_BYTES, UNLINKED, arranged, buildTree, byShownName, byView, chooseRows, chosenIn, documentHref, documentIdFields, documentIdIn, documentIdOf, documentLinkOf, draftNames, fieldIn, fieldNames, findQuote, folderName, formerFieldName, importOf, inAppFolder, inOrder, interchangeOf, isAppName, isAppPath, isImportPath, kuraaField, linkerFields, linkerOf, liveWords, mediaKind, newDocumentId, notIncludedText, nudgeName, pathForTitle, placeName, proseWords, readable, readableOf, readableQuote, shownName, slugify, sniffImage, targetOf, untitledName, whose, withIncludes, wordChange, writingFields };
export type { Child, ChooseMode, Folder, FolderTexts, FoundQuote, ImageType, Imported, Linker, NotIncluded, OrderedFile, Orders };
