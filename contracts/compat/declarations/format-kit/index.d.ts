import { Node, Mark, Schema } from 'prosemirror-model';

/** A stretch of the merged sequence: settled, or the two versions of a conflict (and their base). @since feature-kit 5.0 */
type MergeChunk<T> = {
    ok: T[];
} | {
    conflict: {
        base: T[];
        a: T[];
        b: T[];
    };
};
/** For each item of `base`, the index of the item it is matched with in `other` (a longest common subsequence), or -1. */
declare function matches<T>(base: readonly T[], other: readonly T[], eq: (x: T, y: T) => boolean): number[];
/** How a merge tells items apart: by a key (a string or number), equal keys the same item. @since feature-kit 5.0 */
type MergeKey<T> = (x: T) => unknown;
/** For each item of `base`, the index of the item it is matched with in `other`, or -1, by key: as a merge matches them. */
declare function matchesBy<T>(base: readonly T[], other: readonly T[], key?: MergeKey<T>): Int32Array;
/** A stretch of `base` that `other` replaced: where in each it starts, and how long it is in each. @since feature-kit 5.0 */
interface MergeHunk {
    base: [start: number, length: number];
    other: [start: number, length: number];
}
/** The stretches `other` changed of `base`, in order, by the merge's matching (`matchesBy`). @since feature-kit 5.0 */
declare function hunksBy<T>(base: readonly T[], other: readonly T[], key?: MergeKey<T>): MergeHunk[];
/**
 * Merge two versions of `base`, chunk by chunk (diff3), items told apart by
 * `key`. Changes that touch, with nothing unchanged between them, are one
 * conflict, as git has them; a conflict where both sides came to the same is
 * no conflict.
 * @since feature-kit 5.0
 */
declare function diff3<T>(base: readonly T[], a: readonly T[], b: readonly T[], key?: MergeKey<T>): MergeChunk<T>[];
/** Who made a version, to label it in a conflict. */
interface MergeSide {
    /** A name: a person, or a device. */
    by: string;
    /** The commit it came from, if any. */
    commit?: string;
    /**
     * When it last changed the file, in seconds, since what both started from: told to a type that asks
     * (`DocumentType.mergeByTime`), where it is known. @since kuraa.format 4.17
     */
    changed?: number;
}
interface MergeResult {
    text: string;
    /** How many conflicts the text keeps (each with both versions). */
    conflicts: number;
}
/** How a conflict names what both versions started from. */
declare const ORIGINAL = "original";
/**
 * Words and single other characters, each with the space after it: what prose
 * is merged by. Keeping the space with the word puts two insertions at the same
 * place in the same gap, so they meet as a conflict instead of interleaving. In
 * scripts written without spaces, each character (with its marks) is one.
 */
declare const wordTokens: (text: string) => string[];
interface WordMergeOptions {
    /**
     * Prose, where the space between words is only a space: a line break or two
     * spaces count as one, so text rewrapped on one side (its line breaks moved,
     * hard-wrapped Markdown) merges with words changed on the other, not as a
     * conflict. Each space is that of the side that changed it (the first side's
     * where both did), each changed word comes with its own.
     */
    looseSpaces?: boolean;
}
/** Merge text word by word; null if both sides changed the same words differently. */
declare function mergeWords(base: string, a: string, b: string, options?: WordMergeOptions): string | null;

/**
 * Places in a document and in its text, both ways. Text offsets are JavaScript's
 * (UTF-16 units). A place is the start of a range (bias 1, the default: at the
 * next character of text) or its end (bias -1: just after the character of text
 * before it), so a range maps to the same characters both ways, whatever
 * markup is between them and what is beside them.
 */
interface SourceMap {
    /** The offset in the text of a document position. */
    toText(pos: number, bias?: 1 | -1): number;
    /** The document position of an offset in the text. */
    toDoc(offset: number, bias?: 1 | -1): number;
}
/** The source map of a document as parsed: the type's own, else one found by aligning each block's text with its source. */
declare function sourceMapOf(type: DocumentType, doc: Node, parsed: ParsedDocument): SourceMap;

/** The words in plain text. */
declare function countWords(text: string): number;

/** A reference in a document's text: where its target is written (`from`–`to`, the characters to replace), and what it says. */
interface Reference {
    /** `header`: a file the document's header names, as its bibliography (1149). @since kuraa.format 4.19 */
    kind: 'image' | 'link' | 'definition' | 'header';
    /** The target's text in the source, from its first character to after its last (angle brackets included, if written). */
    from: number;
    to: number;
    /** The target as written, without angle brackets. */
    target: string;
    /**
     * Where the target is in a column of set width (a cell of a table drawn in text, each line of
     * which must stay as wide as the others): where the column ends on each line of the table, in
     * order (the place at which it is made wider), and what fills the column there (a space on a
     * line of cells, a dash on a border). A target written again longer or shorter is made up for
     * at these places (0136). `room`, where a line ends before the place (a row of a simple or a
     * multiline table whose later cells are empty): how many columns are free there, and the line,
     * which has nothing after to keep in place, is left as it is.
     */
    column?: {
        at: number;
        fill: string;
        room?: number;
    }[];
    /**
     * The target written again for a new path (relative to the document, `/` between folders), as the format writes it:
     * what goes in `from`–`to`, its place in the file (`#…`) kept (0428, F2: Markdown's angle brackets and percent
     * escapes are its format's, not the kernel's). Absent: written as Markdown writes it. @since 3.4 (the format contract)
     */
    write?(path: string): string;
    /**
     * The target's own text goes here as the document is rendered (Quarto's `{{< include … >}}`): in place of these
     * characters, a block of its own (`withIncludes`). @since kuraa.format 4.23
     */
    included?: {
        from: number;
        to: number;
    };
}
/**
 * The workspace's own bibliography (0195): where entries cited from a reference library go, read with every
 * document besides the files its header names (given to Pandoc first, so a header's own file wins a key both
 * hold). Named in no header; kept with the workspace's records, out of the documents' way.
 */
declare const WORKSPACE_BIBLIOGRAPHY = ".kuraa/references.json";
/**
 * A path written in the document at `docPath`, as a workspace path; null if it
 * is an address (https:, data:), absolute, only a place in the document
 * (`#intro`), or leads outside the workspace.
 * @since feature-kit 5.0
 */
declare function workspacePath(docPath: string, written: string): string | null;
/**
 * On a link copied from a file of the workspace (1160: a PDF's page), as HTML: the file's path in the workspace and the
 * place in it (`sources/smith.pdf#page=12`), which a document it is pasted in writes from where it is.
 * @since feature-kit 7.5
 */
declare const COPIED_LINK = "data-kuraa-link";
/** How the document at `docPath` writes the workspace path `path`: relative to the document's folder, with `/`. @since feature-kit 5.0 */
declare function relativeTarget(docPath: string, path: string): string;

/** How many columns a character takes. */
declare function charWidth(ch: string): number;
/** How many columns text takes, as Pandoc counts them. */
declare function displayWidth(text: string): number;

/** What a document without a title is called until it has one (0270): when it was made, where its name says so. @since feature-kit 5.0 */
declare const untitledName: (path: string, now?: Date) => string | null;

/** The name a field Kuraa keeps for itself had before 0207 (`kuraa-document-id` → `document-id`); null for any other field. @since feature-kit 5.0 */
declare function formerFieldName(field: string): string | null;
/**
 * The bibliography files a header's fields name (`bibliography:` one file, or a list), as written: one of the fields
 * that mean the same everywhere (0207), read alike whatever the format keeps them in.
 */
declare function bibliographyPaths(fields: unknown): string[];

/** What a link to a document by its id begins with. @since feature-kit 5.0 */
declare const DOC_SCHEME = "doc:";
/** The document a link's address names, and the heading in it, if one (`doc:k7f3q2#the-harbour`); null for any other address. @since feature-kit 5.0 */
declare function documentLinkOf(href: unknown): {
    id: string;
    anchor: string | null;
} | null;
/** The id a link's address names (`doc:k7f3q2` → `k7f3q2`), or null for any other address. @since feature-kit 5.0 */
declare function documentIdOf(href: unknown): string | null;

/**
 * A block's text as drawings are kept and matched by it: its lines' ends as `\n`, without the blank lines and spaces
 * it ends with. The editor, the host and a render's pandoc each have a block's text slightly otherwise; this is what
 * they agree on.
 */
declare function drawingText(text: string): string;

/** The forms a type gives its documents' text in (0428 §4), by name: its `interchange`, or, from before it, `toPandoc`. */
declare function interchangeOf(type: Pick<DocumentType, 'interchange' | 'toPandoc'> | undefined): {
    readonly [form: string]: (text: string) => string;
};

/** The images that can be added: those every browser shows, and SVG (only ever shown as an image). @since feature-kit 5.0 */
type ImageType = 'png' | 'jpg' | 'gif' | 'webp' | 'svg';
/** Each image type's MIME type. @since feature-kit 5.0 */
declare const IMAGE_MIME: Record<ImageType, string>;
/** Video and sound a browser plays, by extension: shown in a document's text as an image is written. @since kuraa.format 4.24 */
declare const MEDIA_MIME: Record<string, string>;
/** What a file written as an image is (`![A walk](walk.mp4)`), by its name: one played, a PDF, or null, an image. @since kuraa.format 4.24, feature-kit 7.5 */
declare function mediaKind(src: string): 'video' | 'audio' | 'pdf' | null;
/** The largest image that may be kept in a workspace (after its details are removed and it is made smaller, if it is). @since feature-kit 5.0 */
declare const MAX_IMAGE_BYTES: number;
/** A kind of detail an image file can carry beyond its picture. @since kuraa.format 4.6 */
type ImageDetail = 'location' | 'camera' | 'date' | 'author' | 'description' | 'software' | 'thumbnail' | 'appended' | 'other';
/** The order details are listed in: those people most often do not know are there first. @since kuraa.format 4.6 */
declare const IMAGE_DETAILS: readonly ImageDetail[];
/**
 * The kinds an image is cleaned as (ShownType.clean): those that may be added to a document (ImageType), and the
 * photos of phones and cameras, HEIC and AVIF (0976), cleaned to be kept as files of their own, as are
 * TIFF pictures (4.18, 1147). @since kuraa.format 4.12
 */
type CleanedType = ImageType | 'heic' | 'avif' | 'tiff';
/** An image cleaned (ShownType.clean, 0108): its kind, its bytes as kept, and what was removed. @since kuraa.format 4.6 */
interface CleanedImage {
    type: CleanedType;
    /** The file with only its picture: what is kept. */
    bytes: Uint8Array<ArrayBuffer>;
    /** What was in the file and is not kept, in IMAGE_DETAILS's order. */
    removed: ImageDetail[];
}
/** The kind of image the bytes are, or null. An SVG must at least look like one. @since feature-kit 5.0 */
declare function sniffImage(bytes: Uint8Array): ImageType | null;

interface ParsedDocument {
    text: string;
    doc: Node;
    /** Source range of each top-level block, including its trailing blank lines. */
    blocks: {
        from: number;
        to: number;
    }[];
}
/**
 * What a type's documents are as lines (0428 §1: `DocumentType.lines`), where they are: a sequence of `line` nodes, one
 * per line of the file, whose `eolAttr` attribute holds the line's terminator, in `language`, or whatever `languageOf`
 * says for the file's path and first line (language names as the page's highlighter knows them). How lines look
 * (monospaced, numbered) is the editor's.
 */
interface DocumentLines {
    line: string;
    eolAttr: string;
    language?: string;
    languageOf?(path: string, head: string): string | undefined;
}
/** A block's or words' attributes, as a format reads them (`{#id .class key=value}`). @since kuraa.format 4.4 */
interface NodeAttributes {
    /** Its identifier; null for none. */
    id: string | null;
    classes: string[];
    /** Its other attributes, by name. */
    attributes: Record<string, string>;
}
/**
 * What a type's nodes mean (0428 §3), for everything that reads documents of any type without knowing its nodes: the
 * workspace's index, commit messages, the outline, links, subdocuments, annotations, read aloud, words, sets, code's
 * chunks, renders, the host's offers. Readers are functions over `prosemirror-model` nodes, pure and headless, null
 * (or false) where a node is not one; makers build nodes in the type's schema, null where it has no such node. A reader
 * a type lacks is read as "not one". Grown by minors.
 */
interface DocumentSemantics {
    /** A heading's level, 1 the highest. */
    heading?(node: Node): number | null;
    /**
     * A heading's own identifier, as written (`# Harbour {#harbour}`: `harbour`), where it gives one; a link names the
     * heading by it, else by its words (0426 step 6, format 4.0).
     */
    headingId?(node: Node): string | null;
    /** What a node links to, as written (`doc:k7f3q2`, a path, an address): by itself or by its marks. */
    links?(node: Node): string[];
    /** A link to a document by its id (0182), and the heading in it, where it names one. */
    docLink?(node: Node): {
        id: string;
        heading?: string;
    } | null;
    /**
     * A link written over words (`[words](address)`): the address as written, where `mark` is the type's link. Its extent
     * is the words that carry it, the text nodes the mark is on (0426 step 6, format 4.0).
     */
    link?(mark: Mark): string | null;
    /** An image: its address as written, and its description. */
    image?(node: Node): {
        src: string;
        alt: string;
    } | null;
    /** A footnote: its mark in the text (`part: 'mark'`), or its text (`part: 'text'`), by its label. */
    note?(node: Node): {
        label: string;
        part: 'mark' | 'text';
    } | null;
    /**
     * A block of code (not prose): its language, as the format reads it (lowercase; null where it names none); and where
     * the block can be run (a knitr chunk), its engine, its label and its options as the format reads its header, and
     * the header as written (`raw`, what its runs name it by).
     */
    code?(node: Node): {
        language: string | null;
        run?: {
            engine: string;
            label: string | null;
            options: string;
            raw: string;
        };
    } | null;
    /** A line break within a paragraph. */
    lineBreak?(node: Node): boolean;
    /** A paragraph (0586: what shapes read). @since kuraa.format 4.4 */
    paragraph?(node: Node): boolean;
    /** A list: numbered or not. Its items are its children that `item` says are items. @since kuraa.format 4.4 */
    list?(node: Node): {
        ordered: boolean;
    } | null;
    /** An item of a list, and its box where it is a task (true ticked, false not; null for none). @since kuraa.format 4.4 */
    item?(node: Node): {
        checked: boolean | null;
    } | null;
    /** A quotation set apart (a block quote). @since kuraa.format 4.4 */
    quote?(node: Node): boolean;
    /** A table. @since kuraa.format 4.4 */
    table?(node: Node): boolean;
    /** A block holding blocks, with attributes (Pandoc's fenced div, `::: {#id .class}`). @since kuraa.format 4.4 */
    div?(node: Node): NodeAttributes | null;
    /** Words with attributes, by the mark on them (Pandoc's bracketed span, `[words]{#id .class}`). @since kuraa.format 4.4 */
    span?(mark: Mark): NodeAttributes | null;
    /**
     * A span with no words, where the type keeps one as a node of its own (Pandoc's `[]{#age .field}`, as a mark cannot be
     * on nothing): its attributes. An answer not yet given (0586 step 3). @since kuraa.format 4.4
     */
    emptySpan?(node: Node): NodeAttributes | null;
    /** Nodes made in the type's schema. */
    make?: {
        /** A heading; with `id`, its own identifier (`## Observations {#observations}`; @since kuraa.format 4.4). */
        heading?(level: number, text: string, id?: string): Node | null;
        paragraph?(text: string): Node | null;
        docLink?(id: string, heading?: string): Node | null;
        /** Words linked by a path or an address (`[text](href)`): the text with the type's link on it (0426 step 6, format 4.0). */
        link?(href: string, text: string): Node | null;
        /** The type's link to an address, to put over words already there (0426 step 6, format 4.0). */
        linkMark?(href: string): Mark | null;
        /**
         * Words with attributes (`[42]{#age .field}`); with no words, the type's span with none (`emptySpan`). An inline
         * node. @since kuraa.format 4.4
         */
        span?(text: string, attributes: {
            id?: string | null;
            classes?: string[];
            attributes?: Record<string, string>;
        }): Node | null;
        /** A block holding blocks, with attributes (`::: {#story .field}`): an empty paragraph in it where given none. @since kuraa.format 4.4 */
        div?(attributes: {
            id?: string | null;
            classes?: string[];
            attributes?: Record<string, string>;
        }, content?: Node[]): Node | null;
        /**
         * An item of a list holding these blocks (an empty paragraph where given none); with `checked` a task's box (true
         * ticked, false not), with null or none no box. @since kuraa.format 4.5
         */
        item?(content?: Node[], checked?: boolean | null): Node | null;
        /** A list of these items (as `item` makes them), numbered where `ordered`. @since kuraa.format 4.5 */
        list?(items: Node[], ordered?: boolean): Node | null;
    };
}
interface DocumentType {
    /** 'pandoc-markdown', 'rmarkdown' */
    id: string;
    /** Bump on any schema change; part of the room key. */
    version: number;
    /**
     * The version its merge is at, where that is not `version` (0428 §8): devices tell each other a type's merge as
     * `id@mergeVersion` (the host's merging.ts), so a type whose merge changes and its schema not bumps this alone.
     * Absent: `version`.
     */
    mergeVersion?: number;
    label: string;
    /** What files it opens, in a phrase for people turning it on or off (the Components panel). */
    description?: string;
    /** Higher wins when several types match the same file; of the same, the first by id. */
    priority?: number;
    /**
     * Which files it opens. Which type a file has decides how it is merged (by the type's `merge`, or by lines), so a
     * change to what it matches must bump `version`, as a change to `merge` does: devices tell each other their types'
     * versions to know whether they merge alike (the host's merging.ts, mergeSignature).
     */
    match(path: string, head: string): boolean;
    /** Extensions for new files of this type, the usual one first: ['.md'], ['.R']. */
    extensions?: string[];
    /**
     * New file makes a document of this type, and it leads the types offered for a new file (0298: Pandoc's Markdown
     * named in the client until then). Of several, the one of highest `priority`, then the first by id; of none, the
     * first titled type. Needs `extensions`.
     */
    defaultNew?: boolean;
    /**
     * What its nodes mean (0428 §3), for what reads documents of any type without knowing its nodes. Without it, its
     * documents have no headings, links, notes, images or code to anything that reads them so.
     */
    semantics?: DocumentSemantics;
    /**
     * Its documents are lines (0428 §1, in place of `editor.layout`): its line node, its end-of-line attribute and its
     * language. Without it, its documents are prose.
     */
    lines?: DocumentLines;
    /**
     * A document's text in forms other programs read (0428 §4), each by its name, which a renderer says it reads
     * (`Renderer.reads`): `pandoc`, Pandoc's Markdown with its YAML header, as Pandoc reads it (`-f markdown`), which a
     * book is joined in, rendered from and published by (for Pandoc's Markdown, the text itself). Each must not throw.
     * Without any, a file of this type is rendered and published only by a renderer of its own extension; without
     * `pandoc`, not joined into a book.
     * @since kuraa.format 4.13
     */
    interchange?: {
        readonly [form: string]: (text: string) => string;
    };
    /**
     * @deprecated Since kuraa.format 4.13: `interchange`'s `pandoc`, as which it is read (`interchangeOf`) until the next
     * major.
     */
    toPandoc?(text: string): string;
    schema: Schema;
    /** Must not throw on any UTF-8 input. Unrecognised syntax becomes raw nodes. */
    parse(text: string): ParsedDocument;
    /**
     * With `previous`, top-level blocks equal to a previous block are written
     * back from the previous source text, byte for byte.
     */
    serialize(doc: Node, previous?: ParsedDocument): string;
    /**
     * A document of prose: the words a reader reads in a text (not its header,
     * code, markup, addresses or keys), for counting words the same way
     * everywhere (`proseWords`, `wordChange`: 0094). Without it, a file of this
     * type has no words (word counts, targets and the corkboard pass it over: 0123).
     * Must not throw.
     */
    prose?(text: string): string;
    /**
     * Its header (0096, 0123; 0428 §2: one object for every reader of a header): its fields in the text, read and
     * written by name (a document's details, its target, what the corkboard edits), its title (shown for its documents
     * in place of their file's name, and asked for when one is made; a type without one, text and source files, is known
     * by its files' names), the block that holds it in the document, and what its fields mean. Without it, a file of this
     * type has no fields to show or set.
     */
    header?: DocumentHeader;
    /** The small icon a file of this type is shown with (in the sidebar); none: a plain mark. */
    icon?(path: string): FileIcon | undefined;
    /**
     * Merge two versions of a file made from the same base, as this type
     * understands it (a document by its blocks, then words). Never fails: a
     * conflict keeps both versions in the text, in a form the type can open, and
     * is counted. The result depends only on the arguments, so every device
     * merging the same versions in the same order gets the same text. Without
     * it, files are merged line by line (`mergeLines`).
     *
     * Devices tell each other which types merge on their own, and at which
     * version: a change to what `merge` returns for the same arguments must bump
     * `version`, so devices that would merge differently know it (and only one of
     * them makes the merges they share; see the host's merging.ts).
     */
    merge?(base: string, a: string, b: string, sides: [MergeSide, MergeSide]): MergeResult;
    /**
     * Its `merge` is told when each side last changed the file (`MergeSide.changed`), for a file of settings, where the
     * later choice is kept: read from history for each file merged, so not asked for by documents. @since kuraa.format 4.17
     */
    mergeByTime?: boolean;
    /** How many conflicts a merge left in this text (with `merge`); without it, git's markers are counted. */
    conflicts?(text: string): number;
    /**
     * Where each place in a document is in its text, and back (sourcemap.ts):
     * for what names places in a file by its text, kept apart from it (a
     * feature's annotations). Optional: without it, `sourceMapOf` finds each
     * block's text in its source.
     */
    sourceMap?(doc: Node, parsed: ParsedDocument): SourceMap;
    /**
     * The workspace files a document's text names (0109): its images, links and
     * link definitions, each with where its target is written, so the host can
     * write them again when files move. Must not throw. Without it, a file of
     * this type names nothing, and nothing in it is rewritten.
     */
    references?(text: string): Reference[];
}
/**
 * A file's icon: strokes in a 16×16 box, as SVG path data, one string per
 * stroke. The client draws every icon alike (thin lines in the text's colour,
 * no fill), so icons stay quiet and consistent whatever format defines them.
 */
interface FileIcon {
    paths: string[];
}
/**
 * A kind of file shown as it is, never edited (0198): a PDF. A format, as a
 * document type is: listed among them, turned on and off with them, its files
 * given its id in the file list and opened in a tab. But nothing in it is text
 * to the app: no schema, no room, no merging (git keeps its bytes as they
 * are), no words, no title. The client shows it with the format's view module
 * (format-kit's `FormatView`), given the file's bytes.
 *
 * A document type that claims a file wins over a shown type.
 */
interface ShownType {
    /** What tells it from a document type. */
    shown: true;
    /** 'pdf' */
    id: string;
    /** Bump when what its view needs of the host changes. */
    version: number;
    label: string;
    /** What files it shows, in a phrase for people turning it on or off (the Components panel). */
    description?: string;
    /** Higher wins when several shown types match the same file. */
    priority?: number;
    /** By the file's name alone: its bytes are not read to decide. */
    match(path: string): boolean;
    /** The media type its files are: 'application/pdf'; or a family of them, where its files are of several kinds: 'image/*'. */
    mediaType: string;
    /** The small icon a file of this type is shown with (in the sidebar). */
    icon?(path: string): FileIcon | undefined;
    /**
     * The text in one of its files, where it has text to read (0213: a PDF's, which search finds words in), as places
     * in it are counted (0202): what its view counts offsets in, so that a place found in this text is one its view can
     * bring into view. Given the file's bytes; reads nothing else and evaluates nothing in them. Stops, rejecting, once
     * `signal` is aborted (the host gives it a time). Rejects where the file cannot be read. The host runs it (on this
     * device, bounded, its answer kept); the client never does, so what it needs is loaded only once it is called.
     */
    text?(bytes: Uint8Array, o?: {
        signal?: AbortSignal;
    }): Promise<ShownText>;
    /**
     * Where the text is on each page of one of its files, where it has pages of text (0242: a PDF's): line by line,
     * each character where it lies, in points from the page's top left. What places marks made on a printout (ink on
     * a tablet) by the words under them, and comments drawn beside their passages. Given the file's bytes; reads
     * nothing else and evaluates nothing in them. Rejects where the file cannot be read, or once `signal` is aborted.
     * The host runs it; the client never does.
     */
    layout?(bytes: Uint8Array, o?: {
        signal?: AbortSignal;
    }): Promise<ShownPage[]>;
    /**
     * Every glyph each page of one of its files draws, where it is exactly, with its font's measures there (0251: a
     * tablet's highlight drawn on the PDF as a reader draws one made in it). `layout` places characters closely enough
     * to say what a mark is near; this places them as they are drawn, read from the page's own drawing. Given the file's
     * bytes; reads nothing else and evaluates nothing in them. Rejects where the file cannot be read, or once `signal`
     * is aborted. The host runs it; the client never does.
     */
    glyphs?(bytes: Uint8Array, o?: {
        signal?: AbortSignal;
    }): Promise<ShownGlyphPage[]>;
    /**
     * One of its files' bytes as they are kept (0108): the details it carries beyond its picture removed (where a photo
     * was taken, the camera, when, who), and what was removed said by kind. Null where the bytes are not a file it cleans,
     * or their structure cannot be read (a damaged file), so what they carry could not be found. Clean is clean: its
     * answer cleaned again is the same bytes, nothing removed. Pure and synchronous, of neither the DOM nor Node: the host
     * runs it on every image it keeps, refusing an image no type of it can clean (0630), and the page to show what will be
     * kept. @since kuraa.format 4.6
     */
    clean?(bytes: Uint8Array): CleanedImage | null;
    /**
     * One of its files' bytes as the workspace keeps it when it is added (0683): what would look different from one
     * computer to another made fixed (an Office file's colours that stand for the system's, its text's "window text",
     * made the colours they stand for: black text on a white page, not white text where the system is dark). Null where
     * nothing changes, or the bytes are not a file it reads; its answer kept again is null. The host runs it on each file
     * of its type added to a folder, keeping the bytes as given where it fails. @since kuraa.format 4.7
     */
    kept?(bytes: Uint8Array): Promise<Uint8Array | null>;
    /**
     * Where its files keep fields of their own (0207, 0766: a Word or OpenDocument file's custom properties), read and
     * written in the file. Without it, a file of this type keeps its fields beside it (`fieldsFileOf`). The host runs it;
     * the client never does. @since kuraa.format 4.9
     */
    properties?: ShownProperties;
}
/**
 * A shown type's fields kept in its files (`ShownType.properties`, 0766): each field one value (text, a number, true or
 * false), by name.
 */
interface ShownProperties {
    /** Where they are kept, in a phrase for people: 'in the file, as its properties'. */
    where: string;
    /** The fields in one of its files' bytes ({} for none); null where the bytes are not a file it reads. Never throws. */
    read(bytes: Uint8Array): Promise<Record<string, unknown> | null>;
    /**
     * The bytes with its fields these, every one it had before replaced; the rest of the file as it was. Throws, in
     * words for people, where a value is not one it can keep (a list, fields within a field) or the bytes are not a file
     * it reads.
     */
    write(bytes: Uint8Array, fields: Record<string, unknown>): Promise<Uint8Array>;
}
/**
 * A page of a shown file as its glyphs are drawn (ShownType.glyphs), in points from the page's top left, as
 * ShownPage's are. Horizontal text is placed as it is; a glyph drawn otherwise is given by the box it falls in.
 */
interface ShownGlyphPage {
    width: number;
    height: number;
    /**
     * The page's box in the file's own space ([left, bottom, right, top], y upwards; a PDF's view, its crop box): a
     * point `x`, `y` here is `box[0] + x`, `box[3] - y` there, as a mark written into the file names its place.
     */
    box: [number, number, number, number];
    /** Its label, where the file gives pages labels of their own ('xii', 'A-3'); null where it does not. */
    label: string | null;
    /** Every glyph, in the order the page draws them. */
    glyphs: ShownGlyph[];
}
/** A glyph drawn (ShownGlyphPage), in points. */
interface ShownGlyph {
    /** What it reads as: one character, or several for a ligature ('fi'); a space where the page draws one. */
    text: string;
    /** Its advance across, left and right. */
    x0: number;
    x1: number;
    /** Its baseline, from the page's top. */
    base: number;
    /** Its font's size here, in points (its size as set, scaled as the page draws it). */
    size: number;
    /**
     * Its font's ascent above the baseline and descent below it (0 where the font does not say), and its cap height
     * (null where it does not say), each in points, positive, as the font gives them: how a reader draws a highlight on
     * it is the reader's (0251: Zotero's, in references-zotero's pdf-marks.ts since 0298 step 5).
     */
    ascent: number;
    descent: number;
    cap: number | null;
}
/** A page of a shown file, as its text lies on it (ShownType.layout), in points. */
interface ShownPage {
    width: number;
    height: number;
    /** Top to bottom: each line's top and bottom from the page's top, and its characters left to right. */
    lines: {
        y0: number;
        y1: number;
        chars: {
            ch: string;
            x0: number;
            x1: number;
        }[];
    }[];
}
/** A shown file's text (ShownType.text). */
interface ShownText {
    text: string;
    /** Where each of its pages starts in `text`, the first at 0, where it has pages (a PDF's). */
    pages?: number[];
}
/** A format: a document type (edited as text) or a shown type (shown as it is). */
type FormatType = DocumentType | ShownType;
interface DocumentTitle {
    /** The title in a file's text, or null if it has none. Never throws. */
    read(text: string): string | null;
    /** The text with this title, the rest kept as it was. Throws if the title cannot be put in (a header that does not parse). */
    write(text: string, title: string): string;
}
interface DocumentHeaderFields {
    /** The fields in a text's header, by name ({} where it has none); null where its header cannot be read as fields. Never throws. */
    read(text: string): Record<string, unknown> | null;
    /**
     * The text with these fields set (undefined, null, '' or [] takes one
     * away), the rest of the header and the text after it kept as they were. A
     * header is made where there is none and a field is set; one left with no
     * fields goes. Throws, in words for people, where the header there cannot be
     * read as fields, rather than write over it.
     */
    write(text: string, fields: Record<string, unknown>): string;
    /**
     * The text after its header: the header, and the blank lines after it, taken away; the whole text where it has
     * none. Never throws. For what keeps a document's body in step with something outside it (a note in a reference
     * library, a notebook on a device) and leaves its header alone.
     */
    body(text: string): string;
    /**
     * The text with this body after its header, the header kept as it was, a blank line between; the body alone where
     * there is no header. Never throws.
     */
    withBody(text: string, body: string): string;
    /**
     * What a header was read as before (`read`'s answer for `text`, a header and the blank lines after it), given back as
     * the host starts, so that `read` and the title answer for that text without reading it again (1157). A format that
     * reads its headers quickly has none.
     * @since kuraa.format 4.22
     */
    recall?(text: string, fields: Record<string, unknown>): void;
}
/**
 * A type's header (0428 §2), the one object every reader of a header uses, whether the file is open or not, in the host
 * or the page, in any surface: its fields in the text (`DocumentHeaderFields`), and what it is at each level besides.
 */
interface DocumentHeader extends DocumentHeaderFields {
    /**
     * The title: one of its fields (`field`), read from a file's text without reading the rest (the host lists every
     * file's), written alone.
     */
    title?: DocumentTitle & {
        field: string;
    };
    /**
     * In the document model: the top-level block that holds it, and its fields there. Absent: the header is not a block.
     *
     */
    block?: DocumentHeaderBlock;
    /** What its fields mean: offered when one is added, shown by any form or panel. */
    fields?: HeaderField[];
    /**
     * Fields every document has: always shown, first if missing, and never left empty or removed ('title').
     */
    required?: string[];
    /**
     * What Document settings says of the header, in the format's own words. The form is the core's for every format: a
     * format gives its fields and these, never a form of its own (1008). Without one, what is said of any file's fields.
     * @since kuraa.format 4.14
     */
    words?: HeaderWords;
    /**
     * What a person who renders the document themselves, outside Kuraa, gives the format's own program for it to read the
     * workspace's bibliography, which no header names (0195): options in a line, run in the document's folder, from the
     * header's fields and the bibliography's path from there. Document settings shows it, under `words.byHand`, where the
     * workspace has one.
     * @since kuraa.format 4.22
     */
    byHand?(fields: Record<string, unknown>, bibliography: string): string;
}
/** What Document settings' form says of a format's header (`DocumentHeader.words`), each one left out as for any file's fields. @since kuraa.format 4.14 */
interface HeaderWords {
    /** The form's heading: 'Header'. */
    title?: string;
    /** After the file's name, under the heading: what the fields are ('what Pandoc reads from the top of the file'). */
    about?: string;
    /** Where there are none yet, and what they would hold. */
    empty?: string;
    emptyAbout?: string;
    /** Of a field named by the person, not one of `fields`. */
    customAbout?: string;
    /** The YAML box, to a screen reader. */
    yamlLabel?: string;
    /** Asked where what was changed cannot be written. */
    discardAsk?: string;
    /** Said where someone else changed them while the form was open. */
    changedMeanwhile?: string;
    /** Asked before writing them whole over someone else's change. */
    overwriteAsk?: string;
    /** Over what `byHand` gives, and behind its (?). @since kuraa.format 4.22 */
    byHand?: string;
    byHandAbout?: string;
}
/**
 * The block that holds a header in a document (`DocumentHeader.block`): what tells it, and its fields read and written
 * as the block's text, so that whoever shows the document writes only the characters that changed, and someone else's
 * edit elsewhere in the header merges with it.
 */
interface DocumentHeaderBlock {
    /** Whether a top-level block is the header. */
    is(node: Node): boolean;
    /** Its fields ({} for none); null where they cannot be read as fields. Never throws. */
    read(node: Node): Record<string, unknown> | null;
    /**
     * The block's new text with these fields set (undefined, null, '' or [] takes one away), the rest of it as it was;
     * `node` null for a document with no header yet. Null where no field is left (the block goes). Throws, in words for
     * people, where the block's fields cannot be read, rather than write over them.
     */
    write(node: Node | null, fields: Record<string, unknown>): string | null;
    /**
     * The block's new text with this title, as typed in the page (its spaces made one, the ends trimmed; empty, a title
     * of nothing), the rest as it was; `node` null for none yet. Throws where its fields cannot be read. Where the header
     * has a `title`.
     */
    title?(node: Node | null, title: string): string;
    /**
     * What a character typed in the title becomes, as the format makes it typed in its text (smart punctuation: a
     * quotation mark by the document's language, an apostrophe), given the title's text before it and the document's
     * language (null, unknown); null to keep it as typed. Asked only where the person has smart punctuation on (0902).
     */
    typed?(before: string, typed: string, language: string | null): string | null;
    /** A header block holding this text, for a document with none yet. */
    make(text: string): Node;
}
/** A header field the format knows (`DocumentHeader.fields`): how it is called, what it does, and how it is edited. */
interface HeaderField {
    /** Its name in the header: 'title', 'link-citations'. */
    key: string;
    /** What people see: 'Title', 'Link citations'. */
    label: string;
    /** What it does, in a sentence. */
    description?: string;
    /** Where it is listed among the fields to add: 'Title and authors', 'Citations', … */
    group: string;
    /**
     * How its value is edited. text: a line; paragraph: several lines; date: a line, with today's date a click away;
     * list: several lines of text; boolean: on or off; number; structured: a value with structure (a list of authors
     * with affiliations), edited as the format writes it (YAML, Pandoc's). A value that does not fit is edited as a
     * structured one.
     */
    kind: 'text' | 'paragraph' | 'date' | 'list' | 'boolean' | 'number' | 'structured';
    /** Usual values, suggested as people type (others are allowed). */
    choices?: string[];
    /** Its value when added. Without one: empty, or true for a boolean. */
    initial?: unknown;
}

/** The groups Settings › Acknowledgments shows, by what the projects in each do in Kuraa: in its order, most important first. */
declare const ACKNOWLEDGMENT_GROUPS: readonly ["editing", "together", "documents", "fonts", "platform", "programs"];
type AcknowledgmentGroup = (typeof ACKNOWLEDGMENT_GROUPS)[number];
interface Acknowledgment {
    /** The project's name: `Pandoc`. */
    name: string;
    /** Its licence, as its project states it (SPDX where it has one). */
    licence: string;
    /** Its page: a web address (http, https). */
    url: string;
    /** What it does in Kuraa, in a sentence. */
    about: string;
    /** Where Settings shows it: `programs` for one used where it is installed, not part of the app. */
    group: AcknowledgmentGroup;
}

/** The header field a document's icon is kept in. */
declare const ICON_FIELD = "icon";
/** A document's icon: an emoji (or any character) shown as text, or an icon by name. */
type DocumentIcon = {
    text: string;
} | {
    name: string;
};
/** A header's `icon` as an icon: a name, else its first character; null where it has none (or it is not text). */
declare function documentIcon(value: unknown): DocumentIcon | null;
/** The value written to the header for an icon. */
declare const iconValue: (icon: DocumentIcon) => string;

/** A point's version, as people and manifests write it: '4.15'. */
type PointVersion = `${number}.${number}`;
/** A point's version as numbers: '4.15' → { major: 4, minor: 15 }. */
declare function versionParts(version: PointVersion): {
    major: number;
    minor: number;
};

/** format-kit's points, by id. */
declare const POINTS: Readonly<{
    readonly 'kuraa.format': "4.24";
    readonly 'kuraa.block': "1.2";
}>;
/**
 * The older majors of format-kit's points still served (0434 §2), each at its last minor (`{ 'shell.tabs': ['1.3'] }`), each
 * through its translations (src/translate/): none yet. A point's new major keeps its old declarations beside the new
 * (`SHELL_TABS` and `SHELL_TABS_2`), names the old major's last minor here, and ships its translation in the same merge.
 */
declare const SERVED: Readonly<{}>;

/** Every step of format-kit's translations. */
declare const TRANSLATIONS: readonly {
    readonly point: string;
    readonly from: number;
    readonly given?: (newer: never) => unknown;
    readonly contributed?: (older: never) => unknown;
}[];

/**
 * The block contract's version: major and minor, as every contract's (0196). A renderer written for 1.n
 * (its manifest's `requires` `kuraa.block`, 0403) is refused where the minor is older.
 */
declare const BLOCK_API_VERSION: number;
/** The block contract's minor version (BLOCK_API_VERSION is its major). 1.1: `acknowledges`. */
declare const BLOCK_API_MINOR: number;
/** What a renderer is told as it draws a block. */
interface BlockRenderOptions {
    /** The scheme it is drawn for: the person's in the editor, `light` for what the host keeps for renders. */
    scheme: 'light' | 'dark';
    /**
     * The theme's colours and fonts, by their names in a theme (`@kuraa-writer/theme-kit`'s THEME_COLOURS and
     * THEME_FONTS: `accent`: `#3b6ea8`, `font`: `system-ui, sans-serif`): for the editor, the person's theme in their
     * scheme; for what is kept, Kuraa's own light theme, the same for everyone.
     */
    tokens: {
        [name: string]: string;
    };
    /** The width it is shown in, in CSS pixels. */
    width: number;
    /**
     * An id for the drawing's root element, unique to this block's text and scheme: a renderer whose output names ids
     * (markers, gradients, its own styles' scope) starts each with it, so that two drawings in one page or export
     * never take each other's.
     */
    id: string;
    /**
     * Where each download it `needs` is served to the page (0475), by its id: a URL ending in `/`, its files below it
     * (`${downloads.dagitty}dagitty.js`), loaded from the page's own origin, as its policy allows (`<script src>`). Given
     * only once each is on this computer; a renderer that needs none is given none.
     * @since kuraa.block 1.2
     */
    downloads?: {
        [id: string]: string;
    };
}
/**
 * What a renderer is told as the person changes a block from its drawing (`BlockRenderer.edit`, 0475): what drawing
 * it is told, and how it changes the block.
 * @since kuraa.block 1.2
 */
interface BlockEditOptions extends BlockRenderOptions {
    /**
     * The block's text, changed: its whole text, as the renderer writes it, put in place of the block's, one step for
     * Undo. The renderer is not told of its own change again (`BlockEditing.update`).
     */
    change(text: string): void;
}
/**
 * A block being changed from its drawing (`BlockRenderer.edit`): told when the block's text changes otherwise (typed,
 * undone, someone else's), and closed when the person is done.
 * @since kuraa.block 1.2
 */
interface BlockEditing {
    /** The block's text, changed otherwise than by the renderer's `change`: shown as it now is. */
    update(text: string): void;
    /** The person is done, or the block is gone: what it put in the element, and listened to, taken away. */
    destroy(): void;
}
/**
 * What a renderer answers: SVG (one `<svg>` element, its styles scoped to its root's id: `#id .node { … }`), or what
 * is wrong with the block, shown where the drawing would be, as a chunk's error is.
 */
type BlockDrawing = {
    svg: string;
} | {
    error: string;
};
/**
 * A block renderer, as a component gives it from its client module (each `defineBlockRenderer(...)`, or a list). The
 * version of the contract it was written for is its manifest's (`requires` `kuraa.block`, 0403).
 */
interface BlockRenderer {
    /** Marks it as a block renderer among what a client module gives. */
    kind: 'block-renderer';
    /** Its id: Kuraa's own a word (`mermaid`), one from elsewhere its publisher's (`acme.abc`), as any component's. */
    id: string;
    /** Its name for people: Settings › Components lists it so. */
    label: string;
    /**
     * Its version: what it draws is kept by it, and a drawing kept by an older version is still used until a page
     * with the newer one draws the block again.
     */
    version: string;
    /**
     * The languages it claims, by a fenced block's first class (```mermaid, ```{.mermaid}), lowercase. A block with a
     * chunk's header (```{r}) is an engine's, never a renderer's, unless no engine here runs its language: Quarto
     * writes some diagrams so (```{mermaid}), and those are drawn.
     */
    languages: string[];
    /** Draws a block's text. A drawing that fails says why (`{ error }`); one that throws is said as its message. */
    render(text: string, o: BlockRenderOptions): Promise<BlockDrawing>;
    /** The open-source projects it rests on, for Settings › Acknowledgments (0267). @since kuraa.block 1.1 */
    acknowledges?: Acknowledgment[];
    /**
     * What it needs on this computer before it draws (0475): downloads by their ids (`kuraa.host.downloads`, a host
     * half's, usually its own component's). Until each is there, a block is shown as its text, with what would be
     * downloaded and a button to download it; once there, `render` and `edit` are given where each is served
     * (`BlockRenderOptions.downloads`). Nothing is fetched without the person asking.
     * @since kuraa.block 1.2
     */
    needs?: string[];
    /**
     * The block changed from its drawing (0475): given an element in the page to draw into, which the person works in (a
     * diagram's nodes dragged, joined, named), the renderer writes the block's text anew with each change
     * (`o.change`). Called when the person clicks the drawing of a block they may change; the drawing shown otherwise is
     * `render`'s, checked. What it puts in the element is not checked as a drawing is: it is the renderer's own page
     * code, as a component's page part is. Without `edit`, a click on the drawing shows the block's text.
     * @since kuraa.block 1.2
     */
    edit?(el: HTMLElement, text: string, o: BlockEditOptions): BlockEditing;
}
/** A block renderer, marked as one: it stamps no version (0403), the manifest says it. */
declare function defineBlockRenderer(renderer: Omit<BlockRenderer, 'kind'>): BlockRenderer;
/** Whether something a component gives is a block renderer (made with defineBlockRenderer). */
declare function isBlockRenderer(v: unknown): v is BlockRenderer;
/** A language as a renderer claims it: lowercase letters, digits, and `-`, `_`, `+`, `.` within. */
declare const BLOCK_LANGUAGE: RegExp;
/**
 * A fenced block's language, from its info string as written after the fence: its first word (`mermaid`, `mermaid
 * title="x"`), or the first class of its attributes (`{.mermaid}`, `{#d1 .mermaid}`); and whether it is written as a
 * chunk (`{mermaid}`, `{mermaid echo=false}`: Quarto's and R Markdown's). Lowercase; null where it names none.
 */
declare function blockLanguage(info: string): {
    language: string;
    chunk: boolean;
} | null;

/** Dialogs, drawn by the client in its own style. */
interface EditorUi {
    /** Ask for a line of text. Null if cancelled. */
    askText(message: string, value?: string, ok?: string): Promise<string | null>;
    /** Ask a yes/no question. */
    askConfirm(message: string, ok?: string, danger?: boolean): Promise<boolean>;
    /** Say something in passing (an image that could not be added), as the client shows its notices. */
    notify?(text: string, kind?: 'info' | 'warn'): void;
    /**
     * Ask how to add images pasted or dropped into a document (0108): each shown
     * with how large it is as kept, the details it carries that are removed, a
     * smaller size to choose, and its description. Resolves to the images to add
     * as chosen (perhaps fewer, perhaps made smaller), or null if cancelled.
     * Absent: each is added as it is.
     */
    chooseImages?(images: ImageToAdd[]): Promise<ImageToAdd[] | null>;
    /**
     * Open a file of the workspace, by its path, where the app opens a file clicked in its list (0209: an image the
     * document shows, opened to be seen whole and zoomed). Absent where there is nowhere to open it.
     */
    openFile?(path: string): void;
    /**
     * The spell checker, where the page can ask it (the desktop app's): for a
     * menu of the format's own, which takes the place of the one with spelling
     * suggestions (a table's). Absent in a browser, which does not say.
     */
    spelling?: Spelling;
    /**
     * The text's right-click menu (0791), the editor's, opened at a point of the page (a right-click's, in CSS pixels)
     * for the selection as it now is, with the format's own items after the editor's (the spelling of the word there,
     * Cut, Copy and Paste, what components do with the selection): a table's rows and columns. Absent where the editor
     * has none: the format draws its own menu.
     * @since kuraa.format 4.10
     */
    textMenu?(at: {
        x: number;
        y: number;
    }, items: FormatMenuItem[]): void;
}
/**
 * An item of the format's in the text's right-click menu (0791: `EditorUi.textMenu`): its words, what it does (none:
 * shown, not to be chosen now), drawn as a warning, a line before it.
 * @since kuraa.format 4.10
 */
interface FormatMenuItem {
    label: string;
    run?: () => void;
    danger?: boolean;
    divided?: boolean;
    testid?: string;
}
/** An image to add to the workspace: its file, the name to keep it under, and its description (alt text). */
interface ImageToAdd {
    file: Blob;
    name: string;
    alt: string;
}
/** A spell checker the page can ask. */
interface Spelling {
    /** A misspelled word's suggestions (perhaps none); null if it is spelled right. At once, or once the spell checker answers (the Tauri app's). */
    suggest(word: string): string[] | null | Promise<string[] | null>;
    /** Take a word as spelled right from now on (the computer's dictionary). */
    learn(word: string): void;
}
/**
 * The workspace's files, for what a document refers to: its bibliography, its
 * images. Paths are relative to the workspace, with `/` between folders.
 */
interface WorkspaceFiles {
    /** A file's text; null if there is none (or it cannot be read). */
    text(path: string): Promise<string | null>;
    /** An address an `<img>` can show a workspace image at (made for this page, not shared); null if there is none. */
    imageUrl(path: string): Promise<string | null>;
    /**
     * An address a `<video>` or an `<audio>` can play a file of the workspace at, the file fetched whole; null if there is
     * none. Absent on a page before it. @since kuraa.format 4.24
     */
    mediaUrl?(path: string): Promise<string | null>;
    /**
     * A workspace image's file as it is, its bytes (0543: an image copied, given to other apps as its picture and known
     * again by them when pasted); null if there is none, or it is not an image. Absent on a page of 4.2 or older.
     * @since kuraa.format 4.3
     */
    imageFile?(path: string): Promise<Blob | null>;
    /**
     * Keep an image in the workspace, in the `images/` folder next to the
     * document, under a safe name not yet taken. Resolves to its path relative to
     * the document (`images/plot.png`); rejects with a message to show.
     */
    uploadImage(file: Blob, name: string): Promise<string>;
    /**
     * Keep a file of any kind with the document, as one of its own files (1111), a large one asked about first. Resolves
     * to its path relative to the document, as a link writes it; null where the person said no; rejects with a message to
     * show. Absent on a page before it. @since kuraa.format 4.16
     */
    uploadFile?(file: Blob, name: string): Promise<string | null>;
    /**
     * Told as the workspace's files change, as the host's feed says (0204): what shows a file that was not there looks
     * again (0882: an image on its way from another device). What it returns stops the telling. Absent on a page before it.
     * @since kuraa.format 4.12
     */
    changed?(listener: () => void): () => void;
    /**
     * Whether other devices' work is still coming in (1156): a file of the workspace's that is not here may be in it, and is
     * then said to be on its way, not missing. Absent on a page before it.
     * @since kuraa.format 4.21
     */
    arriving?(): Promise<boolean>;
    /** Who made a commit and when (an ISO date), for labels; null if it is not known. */
    commit(hash: string): Promise<{
        author: string;
        date: string;
    } | null>;
}
/**
 * A language to highlight, as `@codemirror/language`'s StreamParser is written (its `token` reads from `stream` and
 * names what it read: 'keyword', 'string', 'comment', 'def', 'property', 'number', 'atom', 'operator', 'bracket', …,
 * or null). The client makes it a language with its own CodeMirror.
 */
interface HighlightLanguage<State = unknown> {
    /** Other names it is known by in a code block's info string (`bib`). */
    aliases?: string[];
    startState?(indentUnit: number): State;
    token(stream: HighlightStream, state: State): string | null;
    copyState?(state: State): State;
    blankLine?(state: State, indentUnit: number): void;
}
/** What `HighlightLanguage.token` reads from: a line, from where the last token ended (CodeMirror's StringStream). */
interface HighlightStream {
    pos: number;
    start: number;
    string: string;
    eol(): boolean;
    sol(): boolean;
    peek(): string | undefined;
    next(): string | void;
    eat(match: string | RegExp | ((ch: string) => boolean)): string | void;
    eatWhile(match: string | RegExp | ((ch: string) => boolean)): boolean;
    eatSpace(): boolean;
    skipToEnd(): void;
    skipTo(ch: string): boolean | void;
    backUp(n: number): void;
    match(pattern: string | RegExp, consume?: boolean, caseInsensitive?: boolean): boolean | RegExpMatchArray | null;
    current(): string;
}
/**
 * The open document's header (0428 §2), as whatever shows the document makes it from the type's `header.block`: in
 * ProseMirror's editor, each change one deliberate edit of the block's changed characters, so that someone else's edit
 * elsewhere in the header merges with it. Features' document menus are given its fields (page-kit's
 * `OpenDocumentFields`); a header form, its fields and its text.
 */
interface OpenDocumentHeader {
    /** A field, as the header reads it; undefined where it has none, or its fields cannot be read. */
    get(key: string): unknown;
    /** Fields set (undefined, null, '' or [] takes one away), the rest as it was; nothing where its fields cannot be read. */
    set(fields: Record<string, unknown>): void;
    /** The header's block as text (its fields as the format writes them: YAML, Pandoc's), whole; null for none. */
    text(): string | null;
    /** The block's text written whole (null takes the header away). */
    write(text: string | null): void;
}
/**
 * What the page gives a format's page half's members as they are used (`source`'s context), as it gives
 * an editor module its `EditorContext`. @since 4.0 (0426 step 6, no release carrying 4.0)
 */
interface FormatPageContext {
    /**
     * A service by name, as a feature's part asks one: another format's page half's (`FormatPage.services`, under that
     * format's component's id: format-pandoc's `format-pandoc.page`), one the format's manifest names in `uses`; null
     * where no format here offers it. Asked each time it is wanted.
     *
     * Asked by its point's token (0468): `ctx.service(PANDOC_PAGE)`, which gives the service's type. By name, as before
     * 0468, until format-kit's next planned major (0434 §2).
     * @since kuraa.format 4.1
     */
    service<T extends object>(point: ServiceToken<T>): T | null;
    /** @deprecated Since 0468: by its point's token. */
    service<T = unknown>(name: string): T | null;
}
/**
 * A service point's token (0468), by its shape: feature-kit's `ServicePoint`, made with `servicePoint<T>(id, major)`.
 * format-kit names no other kit, so it takes the token as it is shaped.
 * @since kuraa.format 4.1
 */
interface ServiceToken<T extends object = object> {
    readonly id: string;
    readonly version: number;
    readonly kind: 'service';
    /** Never set: it carries the service's type. */
    readonly service?: T;
}
/**
 * A service point's token for a format's contract (0468), as feature-kit's `servicePoint` makes one, for a format
 * package, which names no kit but format-kit: `serviceToken<PandocPage>('format-pandoc.page', 1)`.
 * @since kuraa.format 4.1
 */
declare function serviceToken<T extends object>(id: string, version: number): ServiceToken<T>;
/** A service offered at a service point (0468), by its shape: feature-kit's `Offer`, made with `offer(POINT, service)`. @since kuraa.format 4.1 */
interface ServiceOffer<T extends object = object> {
    readonly point: ServiceToken<T>;
    readonly service: T;
}
/** What the header form is given (feature-ui's `mountHeaderForm`): the page's context, and the open document's header. */
interface HeaderFormContext extends FormatPageContext {
    /** The document's path in the workspace. */
    path: string;
    /**
     * The open document's header, asked each time: none for a moment while the editor opens it again (a feature turned
     * on, its format's editing changed); the form stays as it is meanwhile, and what was changed in it is not lost.
     */
    header(): OpenDocumentHeader | null;
    /** Be told whenever the document changes, or it is opened again. Returns how to stop. */
    onChange(fn: () => void): () => void;
    /** Fields components keep for themselves (0182: `kuraa-document-id`): not listed, and left as they are. */
    hidden: string[];
    ui: EditorUi;
}
/** The header form, as drawn (feature-ui's `mountHeaderForm`). */
interface HeaderForm {
    /** Write what was changed, as the window closes: true to let it close, false to keep it open on what needs fixing. */
    commit(): Promise<boolean>;
    /** Escape: out of what it leaves (adding a field), if it was in it (true). */
    escape(): boolean;
    destroy(): void;
}
/**
 * What a shown type does in the client (0198): draws a file shown as it is (a
 * PDF), never edited. The format's view module (`@kuraa-writer/format-pdf/view`)
 * implements it, given in its page half (`Format.view`). Framework-free: the client
 * gives an element, the view draws into it, and what `mount` returns takes it down.
 */
interface FormatView {
    mount(element: HTMLElement, ctx: FormatViewContext): () => void;
}
interface FormatViewContext {
    /** The file's path in the workspace (`sources/smith-2020.pdf`). */
    path: string;
    /** What to call it: its file name. */
    name: string;
    /** The file's bytes, from the host. Rejects, with words to show, where they cannot be had. Stopped by `signal`. */
    file(o?: {
        signal?: AbortSignal;
    }): Promise<Blob>;
    /**
     * For a shown type whose format has a service in the host (`Format.service`, 0219: office documents, edited by
     * LibreOffice there): a request to the service's routes, /api/formats/<type>/<path>, as the person looking (what it
     * commits is credited to them). Resolves with the host's answer whatever its status, for the view to say what went
     * wrong; rejects only where the host cannot be reached, or `signal` stopped it.
     */
    request(method: 'GET' | 'POST', path: string, o?: {
        query?: Record<string, string | number>;
        body?: unknown;
        signal?: AbortSignal;
    }): Promise<Response>;
    /**
     * The view offers the places in the file (0202), once it can name them (a PDF: once its text is read), for
     * features to mark (annotations: highlights, comments). Called at most once.
     */
    offer(places: FilePlaces): void;
    /**
     * Where the view was when it was last left (0214: a PDF's page and zoom), as it said with `keep`: to put it back
     * there, in this tab, as a document's tab is put back where it was (0192). Absent the first time, or where its tab
     * keeps none. JSON, the view's own shape: one it does not know is passed over.
     */
    place?: unknown;
    /** Say where it is now, as JSON (as it is scrolled, zoomed), to be given back as `place`. Kept with its tab, in this browser. */
    keep?(place: unknown): void;
    /**
     * A layer of whoever showed the file over each of its pages (0426 H9, `shown.view` 1.1: a device's ink over a PDF's
     * pages), where the view lays the file out in pages: called as each page is drawn, and again each time it is drawn
     * anew (zoomed), what it returned called as the page is drawn again, let go, or the file closed. A view that has no
     * pages calls it never.
     */
    layer?(page: PageLayer): (() => void) | void;
    /**
     * Open in… (0527): the file handed to another app on this device, as it is (a list of this computer's apps, a
     * phone's Open In… sheet). Present only where the device can and the file is the workspace's, shown in its own tab:
     * the view offers it then, with the words *Open in…*, where it has a bar of its own.
     * Since 1.3 the core no longer gives it: a file in its own tab has the ⋯ menu, as a document has, and Open in… is
     * there (0764). Kept for a view written against 1.2, which then offers none of its own.
     * @since shown.view 1.2
     */
    openIn?(): void;
    /**
     * The pane's top band (0764), where a document's formatting bar is (0396): the view puts its own bar there (its zoom,
     * its find, an office document's bold and italic), on the line of the pane's Back, Forward and ⋯, clear of them,
     * instead of a bar of its own over its top. The band says how far in from each side its bar begins and ends
     * (`--format-bar-start`, `--format-bar-end`) and how tall a row is (`--row-h`); it fades while the page is alone. Present
     * only for the workspace's file in its own tab; elsewhere (a file shown in a component's page) the view draws its bar
     * itself, as before.
     * @since shown.view 1.3
     */
    top?(): HTMLElement | null;
    /**
     * The past version of the file shown in its place (1160): its commit, and its path then. `file` gives that version's
     * bytes. A view that shows the file by its service asks that for the version (`FormatServiceContext.readAt`), and
     * offers nothing that changes it. Absent for the file as it is.
     * @since kuraa.format 4.24
     */
    version?: FileVersion;
}
/** A file as it was in a commit of its history (1160): the commit, and the file's path in it. @since kuraa.format 4.24 */
interface FileVersion {
    commit: string;
    path: string;
}
/**
 * A page of a file shown, as a layer over it is given it (`FormatViewContext.layer`, 0426 H9): an element of its own
 * over the page, as large as the page is drawn, above its text and taking no pointer itself (what is drawn in it takes
 * the pointer where it says so: `pointer-events`), and how the view lays the page out.
 */
interface PageLayer {
    /** The page, from 1. */
    page: number;
    /** The element over it, empty, its own to fill: as large as the page is drawn, whatever the zoom. */
    element: HTMLElement;
    /** The page's size in its own units (a PDF's points), unzoomed. */
    size: {
        width: number;
        height: number;
    };
    /** How many of the screen's pixels a unit of `size` is drawn at now. */
    scale(): number;
    /**
     * This page's share of what is selected in the view now: its words, and a rectangle for each piece of them, in the
     * page's units from its top left; null where nothing on this page is selected.
     */
    selection(): {
        text: string;
        rects: {
            x: number;
            y: number;
            w: number;
            h: number;
        }[];
    } | null;
    /**
     * A point of the page's own space (a PDF's: points, y upwards from wherever its box begins, before the page is turned),
     * as an annotation made elsewhere names its place, in `size`'s units from the page's top left. @since shown.view 1.5
     */
    place?(x: number, y: number): [number, number];
}
/**
 * Places in a file shown as it is (0202), as its view names them: offsets in its text (a PDF's: its pages' text,
 * one after another), so that what marks a passage of it names that passage as W3C selectors do (a quote with what
 * is around it, and a position), as it would in a document's text. What it draws, and when, is the view's.
 */
interface FilePlaces {
    /** The file's text as the view reads it: what places are offsets in. */
    text: string;
    /**
     * A W3C FragmentSelector's say of where a place is in the file, where its kind of file has one: a PDF's page,
     * `{ conformsTo: 'http://tools.ietf.org/rfc/rfc3778', value: 'page=3' }`. Null where it has none.
     */
    fragment(offset: number): {
        conformsTo: string;
        value: string;
    } | null;
    /** The passage selected now, and where it is on the screen; null for none. */
    selection(): FileSelection | null;
    /** Be told when the passage selected changes (null: none now). Returns how to stop. */
    onSelection(fn: (selection: FileSelection | null) => void): () => void;
    /** No passage selected. */
    clearSelection(): void;
    /**
     * Mark passages over the file: all of one layer's at once (a feature's id), in place of what it marked before.
     * Each layer's marks are drawn together, the layers in the order they were first marked.
     */
    mark(layer: string, marks: PassageMark[]): void;
    /** Be told when a mark is clicked: its layer and id, and where it is on the screen. Returns how to stop. */
    onMarkClick(fn: (layer: string, id: string, rect: DOMRect) => void): () => void;
    /** Bring a place into view: done once it is drawn there, where the view says so (a promise). */
    reveal(offset: number): void | Promise<void>;
    /**
     * Bring a place a link names into view (1160), as `fragment` says places: `page=12`, a PDF's page. Nothing for one it
     * does not know.
     * @since kuraa.format 4.24
     */
    revealFragment?(value: string): void | Promise<void>;
    /** Where a mark is on the screen, while it is drawn (0214: a comment opened from a list, its card put beside it); else null. */
    markRect?(layer: string, id: string): DOMRect | null;
    /**
     * How the page a place is on is numbered in the file, where it says (a PDF's page labels: 'xii', '12'), for a
     * citation's locator (0215); null where it says nothing, and the page's place in the file is all there is.
     */
    pageLabel?(offset: number): string | null;
    /**
     * What of the file is read aloud (0254), where its view can say: its prose as text to say (a PDF's less its
     * running heads, footnotes, captions, equations and references; each block ending in a line break), and where
     * each stretch of it is in the file's text: speech [s, s + n) from [from, to), copied text where `to - from === n`.
     */
    speech?(): Promise<{
        text: string;
        runs: {
            s: number;
            n: number;
            from: number;
            to: number;
        }[];
    }>;
    /** Be told of a click on the file's text that selected nothing, with where in the text it was (0254). Returns how to stop. */
    onPoint?(fn: (offset: number) => void): () => void;
    /**
     * The file is edited as it is shown (0693: an Office document, by LibreOffice), so its text is as it is now: `text`
     * read again each time, made anew by `speech()`, places in it good only for a while. What keeps a passage of it
     * (an annotation) does not open on it; what reads it as it is (read aloud) does.
     * @since kuraa.format 4.8
     */
    live?: boolean;
    /**
     * Be told of a right-click on the file (0794), at a point of the page (CSS pixels), the passage selected now as the
     * right-click left it (`selection()`): the shell opens the file's menu there, `menuItems()` first, then what features
     * do with the passage. While one listens, the view takes the right-click (the browser's own menu not shown); with ⇧
     * held, not. Returns how to stop.
     * @since kuraa.format 4.11
     */
    onMenu?(fn: (at: {
        x: number;
        y: number;
    }) => void): () => void;
    /**
     * What the view itself does in that menu (0794): Copy the passage selected; Cut and Paste where the file is edited
     * (an office document).
     * @since kuraa.format 4.11
     */
    menuItems?(): FileMenuItem[];
    /**
     * The areas of a picture (1152), where the file is one: its places are these, and its `text` is empty. A mark of one is
     * clicked, and found on the screen, as a passage's is (`onMarkClick`, `markRect`).
     * @since kuraa.format 4.20
     */
    areas?: FileAreas;
}
/**
 * An area of a picture (1152), in parts of its width and height (0 to 1) from its top left; a spot, where it has no width
 * and no height. @since kuraa.format 4.20
 */
interface FileArea {
    x: number;
    y: number;
    w: number;
    h: number;
}
/** An area marked over a picture: its id (its layer's to give), and how it looks. @since kuraa.format 4.20 */
interface AreaMark {
    id: string;
    area: FileArea;
    /** #rrggbb. */
    color: string;
    /** Said when the pointer rests on it. */
    title?: string;
}
/** What a picture's view does with areas of it (`FilePlaces.areas`, 1152). @since kuraa.format 4.20 */
interface FileAreas {
    /**
     * Be told of the area the person chooses, and where it is on the screen (again as it moves there); null: none now. One
     * can be chosen only while something listens. Returns how to stop.
     */
    onChoose(fn: (area: FileArea | null, rect: DOMRect | null) => void): () => void;
    /** Choose an area; null: none. */
    choose(area: FileArea | null): void;
    /** Mark areas: all of one layer's at once (a feature's id), in place of what it marked before. */
    mark(layer: string, marks: AreaMark[]): void;
    /** Bring one into view. */
    reveal(area: FileArea): void;
}
/**
 * An item of a shown file's own in its right-click menu (0794: `FilePlaces.menuItems`): its words and what it does,
 * its keys shown beside it, whether it can be now, and, for Cut, Copy or Paste that the system can do on the page as it
 * is (a PDF's text selected), which: the system's menu draws its own item then, and does it (`run` not called).
 * @since kuraa.format 4.11
 */
interface FileMenuItem {
    label: string;
    run(): void;
    keys?: string;
    disabled?: boolean;
    edit?: 'cut' | 'copy' | 'paste';
    testid?: string;
}
/** A passage selected in a file shown as it is, by its offsets in its text, and where it is on the screen. */
interface FileSelection {
    from: number;
    to: number;
    rect: DOMRect;
    /**
     * The page it ends on, on the screen (a PDF's page, a book's column): what goes beside the passage is put by it (0794:
     * a comment's ＋ in its margin). Absent where the view does not say.
     * @since kuraa.format 4.11
     */
    page?: DOMRect;
}
/** A passage marked over a file shown as it is: its id (its layer's to give), offsets, and how it looks. */
interface PassageMark {
    id: string;
    from: number;
    to: number;
    /** #rrggbb. */
    color: string;
    /**
     * A highlight, a comment's passage (underlined too, something to open), or a coded passage (0511: lighter, underlined
     * in its code's colour, something to open; `coding` new in 4.2, drawn as a highlight by a view of 4.1). The member
     * is 4.0's, untagged: a component writing `highlight` or `comment` needs no 4.2.
     */
    kind?: 'highlight' | 'comment' | 'coding';
    /** Said when the pointer rests on it. */
    title?: string;
}
/**
 * The format contract's version (0196): major and minor, as the feature contract's. A format written for 4.n (its
 * manifest's `requires` `kuraa.format`, 0403) is refused where the minor is older, and one written for another major
 * always. 2 since 0245: the type of lines (`createTextType`) is no longer given here, but by @kuraa-writer/text-type. 3
 * since 0331: the drawing checker is the core's. 4 since 0428: a format's meaning apart from the editor's look (the
 * type's `semantics`, one `header`, `lines`, `toPandoc`; `markdown`, `outline`, `links`, the type's `title` and `editor`,
 * the hints and `HeaderSpec` gone; the editor module in `/prosemirror`, a shown type's service in `/host`; the kit
 * renamed from editor-kit). What is added now says `@since 4.n`.
 */
declare const FORMAT_API_VERSION: number;
/**
 * The format contract's minor version (FORMAT_API_VERSION is its major). 4.0 (0428 step 3): every member, no `@since`
 * tag of an older major left.
 */
declare const FORMAT_API_MINOR: number;
/**
 * What a format's page half gives every surface showing its files, whatever its engine (0428 §1): neither its meaning
 * (the type) nor ProseMirror's editor module.
 */
interface FormatPage {
    /**
     * @deprecated Since kuraa.format 4.14 (1008): not drawn. Document settings' form is the core's for every format, of
     * the fields the type's header offers (`header.fields`) in its words (`header.words`). Taken, and left unused, until
     * the next major.
     */
    headerForm?(element: HTMLElement, ctx: HeaderFormContext): HeaderForm;
    /**
     * Languages the client highlights code in, by name (`bibtex`), beside its own: for files of this format, for code
     * blocks of every format naming them, and for anything else shown highlighted. Each is written as CodeMirror's stream
     * parsers are (`HighlightLanguage`), so it needs no CodeMirror of its own; a name the client already has is not
     * taken. Given whether or not the format's editing is on.
     */
    languages?: Record<string, HighlightLanguage>;
    /**
     * How its text looks as text, in the Source view or any code view of it (and a past version's source): its language
     * and look, as CodeMirror 6 extensions (an `Extension`), made with the page's CodeMirror, which the page shares with
     * components as it shares ProseMirror (`@codemirror/state`, `view`, `language`; `@lezer/common`, `lr`, `highlight`).
     * Tokens are coloured by the client's highlighter, as everywhere. Without it, the source is plain text. Given the
     * page's context (`ctx.service`). Or a promise of them (0997): the page loads CodeMirror only as a code view is first
     * shown, so a page half that imports it at the start has it read before the files show; one that imports it here, as
     * it is asked, does not.
     */
    source?(ctx: FormatPageContext): unknown;
    /**
     * Services it offers other formats' page halves (0426 step 6: format-pandoc's `format-pandoc.page`, which gives R
     * Markdown its Source view's look), each by a name under its component's id that its manifest
     * provides, its type published from its contract. Another format has one with its context's `service(name)`, naming
     * it in its manifest's `uses`. Given as offers since 4.1 (0468), `[offer(PANDOC_PAGE, page)]`; a map of names is taken
     * until format-kit's next planned major (0434 §2). @since 4.0 (no release carrying 4.0)
     */
    services?: readonly ServiceOffer[] | {
        readonly [name: string]: object;
    };
    /**
     * Its look (0428 §5, 0426 H5): one stylesheet for everything it draws, its editor module's node views, its plugins'
     * decorations, its schema's `toDOM` and its shown view alike, put on the page while the format is in use and taken
     * away when it is not. Its classes are its own, prefixed by its id (`format-pandoc-citation`), each selector under one
     * of them (0426 §3).
     */
    styles?: string;
}
/**
 * A format, as a component gives it. The version of the contract it was written for is its manifest's (`requires`
 * `kuraa.format`, 0403). The host half gives the type (and a shown type's `service`, `/host`'s `defineFormat`); the page
 * half the type, what every surface may use (`FormatPage`) and its `editor` (prosemirror-kit's `defineFormat`) or `view`.
 */
interface Format extends FormatPage {
    /** Its type: a document type (parsed, edited, merged) or a shown type (shown as it is). */
    type: FormatType;
    /** ProseMirror's editor module, for a document type, given in the page's half: prosemirror-kit's `FormatEditor`. */
    editor?: object;
    /** How it is shown, for a shown type: given in the page's half. */
    view?: FormatView;
    /** The host's service for a shown type (0428 §6), given in the host's half: `/host`'s `FormatService`. */
    service?: object;
}
/** A format, its type checked: it stamps nothing (0403), the manifest says its version. */
declare function defineFormat<F extends Format>(format: F): F;
/** Whether something a component gives is a format (defineFormat): a type with an id, and no id of its own (a feature's). */
declare function isFormat(v: unknown): v is Format;

export { BLOCK_API_MINOR, BLOCK_API_VERSION, BLOCK_LANGUAGE, COPIED_LINK, DOC_SCHEME, FORMAT_API_MINOR, FORMAT_API_VERSION, ICON_FIELD, IMAGE_DETAILS, IMAGE_MIME, MAX_IMAGE_BYTES, MEDIA_MIME, ORIGINAL, POINTS, SERVED, TRANSLATIONS, WORKSPACE_BIBLIOGRAPHY, bibliographyPaths, blockLanguage, charWidth, countWords, defineBlockRenderer, defineFormat, diff3, displayWidth, documentIcon, documentIdOf, documentLinkOf, drawingText, formerFieldName, hunksBy, iconValue, interchangeOf, isBlockRenderer, isFormat, matches, matchesBy, mediaKind, mergeWords, relativeTarget, serviceToken, sniffImage, sourceMapOf, untitledName, versionParts, wordTokens, workspacePath };
export type { Acknowledgment, AcknowledgmentGroup, AreaMark, BlockDrawing, BlockEditOptions, BlockEditing, BlockRenderOptions, BlockRenderer, CleanedImage, CleanedType, DocumentHeader, DocumentHeaderBlock, DocumentHeaderFields, DocumentIcon, DocumentLines, DocumentSemantics, DocumentTitle, DocumentType, EditorUi, FileArea, FileAreas, FileIcon, FileMenuItem, FilePlaces, FileSelection, FileVersion, Format, FormatMenuItem, FormatPage, FormatPageContext, FormatType, FormatView, FormatViewContext, HeaderField, HeaderForm, HeaderFormContext, HeaderWords, HighlightLanguage, HighlightStream, ImageDetail, ImageToAdd, ImageType, MergeResult, MergeSide, NodeAttributes, OpenDocumentHeader, PageLayer, ParsedDocument, PassageMark, PointVersion, Reference, ServiceOffer, ServiceToken, ShownGlyph, ShownGlyphPage, ShownPage, ShownProperties, ShownText, ShownType, SourceMap, Spelling, WorkspaceFiles };
