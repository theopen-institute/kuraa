import * as _kuraa_writer_feature_kit from '../feature-kit/index.js';
import { NotificationGiven, Notice, NoticeKindDeclared, FeatureSettings, Json, ContributionPoint, Contributed, Offer, Contribution, RouteDef, RouteArgs, StandardSchemaV1, RouteAnswer, Budget, ServicePoint, Anchor, Person, RouteInput, RouteReply, BytesReply, AnyTranslation } from '../feature-kit/index.js';
export * from '../feature-kit/index.js';
import { Node, Mark, Schema } from 'prosemirror-model';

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
 * A comment sent out of Kuraa with the passage it is on (as an annotation names it; null: on the whole document), by
 * whom, its text and its replies: drawn into a PDF sent to a device (0181, step 4) or put into a render (0216).
 */
interface SentComment {
    quote: {
        exact: string;
        prefix?: string;
        suffix?: string;
    } | null;
    by: string;
    text: string;
    /** A highlight kept, with nothing written: only its passage highlighted, no box. */
    highlightOnly?: boolean;
    /** Its replies, in order; `date`, when each was made (`@since kuraa.run.renderers 1.4`). */
    replies: {
        by: string;
        text: string;
        date?: string;
    }[];
    /**
     * When it was made, ISO 8601.
     * @since kuraa.run.renderers 1.4
     */
    date?: string;
    /**
     * Its thread is resolved: sent to what can mark it so (Word), and not to what cannot.
     * @since kuraa.run.renderers 1.4
     */
    resolved?: boolean;
    /**
     * In a book joined from several documents (0093), the identifier where the comment's own document begins in it (its
     * anchor, 0182): its words are found only in that document's part, which runs to where the next document begins
     * (RenderRequest.parts). One
     * on the whole document is at the start of that part; one whose words are not found there is left out (0999).
     * @since kuraa.run.renderers 1.2
     */
    within?: string;
}
/**
 * How a converted file's Markdown marks where a comment is (0199): `start` before the words it is on, `end` after
 * them, both together where it is on no words.
 */
declare const commentMarks: (id: string) => {
    start: string;
    end: string;
};
/**
 * Links the host resolved for a render (0182: a document by its id, `doc:k7f3q2`), by their address as written: where
 * each goes (`#…`, a section of a book joined from several), or null for its words alone; and, for one whose text is its
 * address (an autolink), the text it reads as (null: as written). What a component resolving them gives (host-kit's
 * `RenderLinks.resolve`), and what a renderer is given (run-kit's `RenderRequest.links`).
 */
type ResolvedLinks = {
    [href: string]: {
        to: string | null;
        text: string | null;
    };
};

/** The images that can be added: those every browser shows, and SVG (only ever shown as an image). @since feature-kit 5.0 */
type ImageType = 'png' | 'jpg' | 'gif' | 'webp' | 'svg';
/** A kind of detail an image file can carry beyond its picture. @since kuraa.format 4.6 */
type ImageDetail = 'location' | 'camera' | 'date' | 'author' | 'description' | 'software' | 'thumbnail' | 'appended' | 'other';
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

/**
 * Whose account a credential reaches, as people know it; and whatever more the component keeps with it.
 * @since kuraa.host.credentials 1.0
 */
interface CredentialAccount {
    name: string;
    /** What the account's plan keeps from what Kuraa does there, in words, where that matters (a tablet's: 0181), kept with it and shown in its row. */
    limits?: string;
    /**
     * The address entered with it (`user.address`: a site's, `https://example.org`), as the core read and kept it, never
     * as the component's `check` gave it: where the credential is used, and a host the feature's parts may reach (0873).
     * @since kuraa.host.credentials 1.2
     */
    address?: string;
}
/**
 * What the host gives a component checking a credential.
 * @since kuraa.host.credentials 1.0
 */
interface CredentialContext {
    /** A folder of its own on this computer for what it keeps with the credential (made before it is given), removed with it. */
    cacheDir: string;
    log(message: string): void;
    /**
     * The network, to check what was entered where it is used: for a feature, only the hosts it declares (its manifest's
     * `hosts` and its credentials'), as its parts' `fetch` (0417 §9); for a device, the platform's own, until
     * its own record (0418 §9). The host always gives it; a test's context may leave it out.
     * @may network
     */
    fetch?(input: string | URL, init?: RequestInit): Promise<Response>;
}
/**
 * What a component asks the person for (0298).
 * @since kuraa.host.credentials 1.0
 */
interface CredentialDeclaration<A extends CredentialAccount = CredentialAccount> {
    /** What is entered ('API key', 'One-time code', 'Token'), an example of one, and how to get one (with which permissions). */
    label: string;
    placeholder?: string;
    help?: string;
    /** What having it lets Kuraa do there, said before it is entered ('read and change everything in your reMarkable cloud'). */
    reach?: string;
    /**
     * What to do where it was made should it be in someone else's hands, said whole, as a sentence: how to take it away
     * there and give Kuraa a new one ('On zotero.org, Settings › Security, delete the API key Kuraa uses, and enter a new
     * one.'). Shown after a lost device is blocked (0454), beside the component's name and the account. Absent: a
     * sentence of the core's, to change it where it was made.
     * @since kuraa.host.credentials 1.1
     */
    revoke?: string;
    /**
     * A name entered with it, where the service takes one (a git host's user name); absent: none is asked. With
     * `address` (0873, 1.2), it is the address of what the credential reaches (a site of the person's own, `https://…`,
     * `http://` only on this computer): refused where it is none; given to `check` as `user`, its host reachable by the
     * `fetch` that checks it; then kept with the account (`account.address`), and while it is kept, its host reachable
     * by the feature's parts as if its `hosts` named it. For a service that lives wherever its owner puts it (a blog),
     * whose hosts cannot be listed beforehand.
     */
    user?: {
        label: string;
        placeholder?: string;
        /** @since kuraa.host.credentials 1.2 */
        address?: boolean;
    };
    /**
     * Whether it may go to the person's other computers (0206), sealed in their settings' store when they say so:
     * `true`, as a key, the same anywhere, may; `'if-allowed'`, only where they allow it first (a pairing the device's
     * account may count as one device, and refuse on another). Absent: no, it stays on the computer it was given to.
     */
    travels?: boolean | 'if-allowed';
    /**
     * One for each site, not one for the component (an online copy's token, by the site its address is on): kept and
     * shown by site, entered where an address of that site is.
     */
    perSite?: boolean;
    /**
     * The hosts it is used at (`api.unsplash.com`; `*.example.org` for any below it): a feature's parts may reach them
     * with `fetch` (0417 §9), beside its manifest's `hosts`. A device's are said, not yet checked.
     */
    hosts?: string[];
    /**
     * Check what was entered: what to keep (what was entered, or what it was exchanged for, as a one-time code is for a
     * pairing), and whose account it is. Throws, in words for people, if it is not one.
     */
    check(entered: {
        secret: string;
        user?: string;
        site?: string;
    }, ctx: CredentialContext): Promise<{
        credential: string;
        account: A;
    }>;
}
/**
 * A credential's name among a feature's (`credential(name)`): lowercase letters, digits and dashes.
 * @since kuraa.host.credentials 1.0
 */
declare const CREDENTIAL_NAME: RegExp;
/**
 * A host that a component's `hosts` list (or a credential's) names: a host name in lower case (`api.unsplash.com`), with
 * its port where it is not the scheme's (`localhost:8080`), or `*.` and a name for any host below it (`*.unsplash.com`,
 * not `unsplash.com` itself).
 */
declare const HOST_PATTERN: RegExp;
/** Whether an address's host (`URL.host`: its name, and its port where it names one) is one a list of HOST_PATTERNs names. */
declare function hostListed(host: string, patterns: readonly string[]): boolean;
/**
 * A credential a feature declares (`HostFeature.credentials`): a device's declaration, with its name.
 * @since kuraa.host.credentials 1.0
 */
interface FeatureCredential<A extends CredentialAccount = CredentialAccount> extends CredentialDeclaration<A> {
    /** Its name among the feature's (CREDENTIAL_NAME), as `credential(name)` asks for it. */
    name: string;
    /**
     * Kept in a server device too (0385, 0427 §5: a tablet's pairing): where a server lets its server devices keep their people's
     * credentials (unless its owner sets the component always off for the people using it, 0950), a person using Kuraa in a browser there enters it in
     * their server device, which keeps it in the server device's own folder on the server and gives it to the feature's parts there; its
     * row says that whoever runs the server can read it. Absent: never kept in a server device, only on the person's own computers.
     */
    serverDevice?: boolean;
}
/**
 * A credential as a part is given it (`credential(name)`): what was kept (the key, the token), and whose account it is.
 * @since kuraa.host.credentials 1.0
 */
interface GivenCredential {
    secret: string;
    account: CredentialAccount;
}

/**
 * Something a component fetches when it is first needed (0135), kept once per computer.
 * @since kuraa.host.downloads 1.0
 */
interface Download {
    /**
     * A short id: 'pandoc'. A render's `needs` names it; the same id is one download, whoever declares it. A component
     * from elsewhere names its own under its publisher, as its feature's id is (`acme.model`), and may take no other's
     * (1000 K10).
     */
    id: string;
    /** Its name, as people know it: 'pandoc'. */
    label: string;
    /** A sentence on what it is for (the Components panel). */
    description: string;
    version: string;
    /** Roughly how much it downloads, in bytes. */
    downloadBytes: number;
    /** Whether it is on this computer: its size there and when it came, or null. */
    present(): Promise<{
        size: number;
        at: string;
    } | null>;
    /** Fetch it (checked), saying how far it has come, in plain words. */
    fetch(o: {
        progress(message: string): void;
        signal?: AbortSignal;
    }): Promise<void>;
    /** Remove what was fetched (a copy something else carries stays). */
    remove(): Promise<void>;
    /**
     * Where one of its files that pages may load is on this computer, while it is (0475: a block renderer's library,
     * loaded as a script from the page's own origin): its whole path, or null (not one it serves, or not here). The host
     * serves such a file at `downloads/<id>/<file>` beside the page, to anyone who asks for it, without the workspace's
     * token: only what is public anyway (a library's code), never anything of the person's. A file's name is plain: letters,
     * digits, `.`, `-`, `_`, ending `.js`, `.mjs`, `.css`, `.wasm` or `.json`. A download that is `data` serves no code
     * (`.js`, `.mjs`, `.wasm`: 1000 K10), whatever this answers.
     * @since kuraa.host.downloads 1.1
     */
    served?(file: string): Promise<string | null>;
    /**
     * Whether it is data alone, nothing in it run as code (0812: Kokoro's model, its voices, misaki's dictionaries): fetched
     * even on a device where code may not be (an iPhone app, which may download no code), where the rest is refused.
     * @since kuraa.host.downloads 1.2
     */
    data?: boolean;
}
/**
 * A file's name as a download serves one to pages (`Download.served`): plain, of a kind a page loads.
 * @since kuraa.host.downloads 1.1
 */
declare const SERVED_FILE: RegExp;
/**
 * A download's id (`Download.id`, as a feature declares one): lowercase words, digits and dashes, after its publisher's
 * name and a dot for a component from elsewhere (`acme.model`, as `FEATURE_ID`; 1000 K10), which kuraa.host.downloads
 * takes since 1.3.
 * @since kuraa.host.downloads 1.0
 */
declare const DOWNLOAD_ID: RegExp;
/**
 * How a download stands on this computer (`GivenDownload.state`).
 * @since kuraa.host.downloads 1.0
 */
interface DownloadState {
    /** `absent`: not on this computer; `downloading` or `removing`: under way; `ready`: on this computer. */
    state: 'absent' | 'downloading' | 'removing' | 'ready';
    /** How far one under way has come, in plain words; null where none is. */
    progress: string | null;
    /** Why the last try to fetch it failed; null where none did. */
    error: string | null;
    /** Why nothing is fetched on this device (a phone's: 0221 step 8), where it is not here; null where it may be. */
    unavailable: string | null;
    /** Roughly how much it fetches, in bytes (its `downloadBytes`): what a part says it would download. */
    bytes: number;
}
/**
 * One of its downloads as a feature's part has it (`ctx.download(id)`): how it stands, and fetching it.
 * @since kuraa.host.downloads 1.0
 */
interface GivenDownload {
    readonly id: string;
    /** How it stands on this computer now. */
    state(): Promise<DownloadState>;
    /**
     * Fetch it, or join its download under way (one at a time for the whole computer, whoever asked): resolves once it
     * is on this computer, rejects, saying why, where it could not be (refused on this device, failed, being removed).
     */
    fetch(): Promise<void>;
}

/**
 * The device's notifications as a feature's part raises them (1113 §2; `BaseContext.notifications`): kept in the
 * device's list for its person, of the workspace a workspace part is for, of none a person part's. Where the device
 * keeps no list (a server), nothing is kept.
 */
interface FeatureNotifications {
    /**
     * Raise one. It stays in the list under its key until it is withdrawn, or (an event) the person dismisses it or it
     * is thirty days old. Raised again with the same key it takes the earlier one's place, and the same again changes
     * nothing: a part may raise what it works out each time it looks. A condition (`nature`) is true until withdrawn,
     * and over as the part closes; a passing one (`importance`) is told once and not kept. Its kind is one its manifest
     * declares (`notices.kinds`): one it does not declare is refused. What is no notification (a key, a kind, a title)
     * is logged and not kept.
     */
    raise(notification: NotificationGiven): void;
    /** Take away the one raised with this key, its fact over: nothing where there is none. */
    withdraw(key: string): void;
    /**
     * Told as the person presses a button of one this part raised (its `actions`): the key it was raised with and the
     * button's id. What it throws is said to the person in place of the button's doing anything. A notification stays
     * until the part withdraws it (or, an event, the person dismisses it): pressing a button takes nothing away. Until
     * the part closes; returns how to stop.
     */
    onAction(fn: (key: string, action: string) => void | Promise<void>): () => void;
}
/** One of the hub's events (`kuraa.notices` 1.x). */
type NoticeEvent = 
/**
 * A notice said: by a feature (`ctx.notice`, of the workspace its part is for, or of none), or by the device's app (an
 * update ready, of none). `declared` (since 1.1): its kind as the core or its feature's manifest declares it (1113 §4),
 * for its label and whether it is off until the person turns it on (`noticeKindOn`'s third); absent where no manifest
 * this hub has declares it.
 */
{
    kind: 'said';
    workspace: string | null;
    notice: Notice;
    declared?: NoticeKindDeclared;
}
/**
 * A render or a run of this device's ended (`ok`: done; else failed), after `ms`; `format`, a render's ('PDF'). Told
 * no more (1113): one that took long is a notice said, of the kind `done`.
 */
 | {
    kind: 'done';
    workspace: string;
    what: 'render' | 'run';
    path: string;
    ok: boolean;
    ms: number;
    format?: string;
}
/**
 * Since 1.2: what a notice told of is over (a condition in the device's list no longer true, 1114 §3: a workspace
 * syncs again), by the tag it was said with, so that what the system shows of it is taken away. Sync trouble itself
 * is a notice like any other now, said once it has lasted (before 1.2, an event of its own, `sync`, each time the
 * hub looked: told no more).
 */
 | {
    kind: 'over';
    workspace: string | null;
    tag: string;
};
/**
 * A notification as the device's app shows it: platform-kit's `SystemNotification`, said again here, as host-kit takes
 * nothing of the platform's (0434).
 */
interface ShownNotification {
    title: string;
    body?: string;
    /** One of a kind at a time: another with the same tag takes its place. */
    tag?: string;
    /** What a click opens: a document of a workspace, else the workspace; `person`, whose (0479). */
    open?: {
        workspace: string;
        path?: string;
        person?: string;
    };
    person?: string;
}
/** What a listener may do with what it is told, and whose it is. */
interface NoticeWays {
    /** Whose the hub is, on a device several people are signed in on (0479): `SystemNotification.person`. */
    person?: string;
    /** Its feature's settings for the person (its page part's `ctx.you`), as their settings keep them now, read as asked; none where none are kept. */
    settings(): Promise<FeatureSettings>;
    /**
     * The device's notifications (platform-kit's `notify`, the host's side: whether one was shown), where its app offers
     * them; null where it has none (a browser's host).
     * @may notify
     */
    notify: {
        show(notification: ShownNotification): Promise<boolean>;
        /** The one shown with this tag taken away, if it is still there (0651); `person`, as it was shown. Absent in an app from before. */
        withdraw?(tag: string, person?: string): Promise<void>;
    } | null;
    /** Tell its feature's page parts open on a workspace (`PageContext.onMessage`): false where none is open. */
    tellPages(workspace: string, message: Json): boolean;
    log(message: string): void;
}
/** A listener to the hub's events, contributed from its feature's definition (`defineHost({ contributes })`). */
interface NoticeListener {
    /** Told of one, in the order they happen; a promise is waited on before the next of that hub's sync rounds. Throwing is logged. */
    heard(event: NoticeEvent, ways: NoticeWays): void | Promise<void>;
}
/**
 * `kuraa.notices` 1.x, a contribution point: the hub's events (0628), read from the definitions of the features in use
 * on the device (a device's as switched there, 0417 §10) whose manifest names the point and says they may tell the
 * person (`"may": ["notify"]`).
 */
declare const NOTICES: _kuraa_writer_feature_kit.ContributionPoint<NoticeListener>;

/**
 * What a feature's person part is given (0298, step 1): the base, what the person's formats read, and its points' contributions.
 * @since kuraa.host.person 1.0
 */
interface PersonContext extends BaseContext {
    /**
     * The shown type a file of that name is (`ShownType`: what a format reads of it, as a PDF's `glyphs`); undefined where none here is.
     * @since kuraa.host.person 1.0
     */
    shownType(name: string): ShownType | undefined;
    /**
     * Its settings for the person (0205, part 4: what its page part has from `ctx.you`), as their settings keep them, on
     * every computer of theirs where the hub keeps their settings; none where it keeps none.
     * @since kuraa.host.person 1.0
     */
    settings(): FeatureSettings;
    /**
     * Told when its settings for the person change, here or on another computer of theirs. Returns how to stop.
     * @since kuraa.host.person 1.0
     */
    onSettings(fn: (settings: FeatureSettings) => void | Promise<void>): () => void;
    /**
     * What the features in use for the person contribute to one of its own points (0427 §2: a broker's providers), in
     * the order components are listed: each feature's own (`HostFeature.contributes`) and its person part's
     * (`PersonPart.contributes`), never a workspace part's; each function guarded, as a workspace part's are. A feature is
     * in use for the person where it is loaded here and so are the features it requires (0403 step 3b: a provider is off
     * while its broker is). Throws if its manifest does not provide the point (`provides`).
     * @since kuraa.host.person 1.0
     */
    contributions<T>(point: ContributionPoint<T>): Contributed<T>[];
    /**
     * Be told when what is contributed to its points may have changed: once every person part has started (one made
     * before another has none of that one's yet). Returns how to stop.
     * @since kuraa.host.person 1.0
     */
    onContributions(fn: () => void): () => void;
}
/**
 * What a feature is given to take back what it gave, once it is off for its person (`HostFeature.offForPerson`): what
 * its part keeps, the log, and of the services the device's `platform.searchIndex` alone, which gives nothing more and
 * only takes out (`remove`, `forget`, `clear`: its person's); any other is null.
 * @since kuraa.host.person 1.1
 */
type PersonOffContext = Pick<PersonContext, 'id' | 'log' | 'kept' | 'service'>;
/**
 * A feature's person part, as made (0298, step 1).
 * @since kuraa.host.person 1.0
 */
interface PersonPart {
    /**
     * Its routes, served at `/api/features/<id>/<route>` on every host that manages its person. A workspace part's route
     * that could be the same path, on the same method, is refused.
     * @since kuraa.host.person 1.0
     */
    routes?: PartRoute[];
    /**
     * Services it provides for the person (0427 §2: a broker's one service), each by a name under its feature's id
     * (`references.libraries`) that its manifest provides (0403): what any part of a feature whose manifest names it has
     * from `ctx.service(name)`, its own feature's workspace part among them, while the part runs. A name not under its id
     * is logged and left out. Given as offers (0468), `[offer(REFERENCE_LIBRARIES, libraries)]`; a map of names, as
     * before 0468, is taken until host-kit's next planned major (0434 §2).
     * @since kuraa.host.person 1.0
     */
    services?: readonly Offer[] | {
        [name: string]: object;
    };
    /**
     * What it brings to points, made for the person (0427 §2: a provider's contribution to its broker's point), sharing
     * what the part holds (its credential, its cache): read by the features providing those points (`ctx.contributions`),
     * from their person parts and their workspace parts alike. Its manifest names each point it contributes to (`uses`
     * or `requires`, 0403), or it is not asked.
     * @since kuraa.host.person 1.0
     */
    contributes?: Contribution[];
    close?(): void | Promise<void>;
}

/**
 * What a feature's server part is given (1001 §1): its folder, its log, the network as its manifest says, its options,
 * clocks, and where the server is. Nothing of a workspace, no person's keys and no one's copy.
 *
 * Its part's own, until the part has closed (its `close()` has returned, or is no longer waited for; or it could not
 * open): then what would change something or reach beyond the part refuses (throws, or rejects, "closed: no more work
 * is taken"), as a workspace part's context does (1000 K5).
 * @since kuraa.server 1.0
 */
interface ServerContext {
    /**
     * Its feature's id.
     * @since kuraa.server 1.0
     */
    readonly id: string;
    /**
     * Said in the server's log, after its feature's id.
     * @since kuraa.server 1.0
     */
    log(message: string): void;
    /**
     * Its own folder under the server's data (`components/<its id>/`), made as the part opens, readable by whoever runs
     * the server alone: what it keeps, as files of its own. Never synced, and kept while the component is taken out.
     * @since kuraa.server 1.0
     */
    readonly kept: string;
    /**
     * Its options as whoever runs the server set them (1001 §4), as its manifest's `options` declares them (a JSON Schema of
     * an object, each a string, number, integer or boolean): set by `kuraa server components <id> <option>=<value>` and
     * kept with the server's settings, or given on its command line, their defaults where nothing set them; what does not
     * fit left out. Read as it works: they may change while it runs. A part one of whose `required` options nothing set is
     * not made. A secret is the path of a file holding it (`"secret": "file"`), never its value: the part reads the file.
     * @since kuraa.server 1.0
     */
    options(): FeatureSettings;
    /**
     * A round on a clock, kept by the server, as a workspace part's `every` is: never two at once, a round that throws
     * logged, stopped as the part closes or by its `stop()`. A server spends what it has: rounds keep their pace.
     * @since kuraa.server 1.0
     */
    every(o: RoundOptions): Round;
    /**
     * The network, as a workspace part's `fetch` is (0417 §9): to a host its manifest's `hosts` names, over https (or http
     * to this computer), only with `network` in its manifest's `may`. Rejects, saying why, otherwise.
     * @may network
     * @since kuraa.server 1.0
     */
    fetch(input: string | URL, init?: RequestInit): Promise<Response>;
    /**
     * Where the server's web side is, as a browser sees it (`https://docs.example.org`); null where it has none.
     * @since kuraa.server 1.0
     */
    readonly address: string | null;
}
/**
 * A feature's server part, as made (1001 §1).
 * @since kuraa.server 1.0
 */
interface ServerPart {
    /**
     * What the server's web side answers with no one signed in (1001 §3: `server.web`), each at `/c/<its id>/<its path>`;
     * one of Kuraa's own may be at the top (`top`). Answered only with `server.web` in its manifest's `requires` (or
     * `uses`) and its `may`; a route of another's path, or the core's, is refused as the part opens, said in the log.
     * @since server.web 1.0
     */
    routes?: ServerRoute[];
    /**
     * What it answers a person's computer over the server's own channel (1001 §3: `server.requests`), each by its kind,
     * asked as `{ t: 'component', feature, kind, body }`; the core refuses whoever may not ask before the part hears of
     * it. Answered only with `server.requests` in its manifest's `requires` (or `uses`) and its `may`.
     * @since server.requests 1.0
     */
    requests?: ServerRequest[];
    /**
     * Called as the server stops, or the part is let go of: waited for no longer than the host waits for any part's.
     * @since kuraa.server 1.0
     */
    close?(): void | Promise<void>;
}
/**
 * How a server's web side counts the tries at a route (1001 §3), each from one address (an IPv6 one by its network), for
 * each component apart: a page's (sixty a minute, as pages published are), a device's (sixty a minute, as a phone's
 * wake relay is), an upload's (twenty an hour, as reports are). Past it, refused (429) before the part hears of it.
 * @since server.web 1.0
 */
type ServerPace = 'page' | 'device' | 'upload';
/** The paces a route may name. */
declare const SERVER_PACES: readonly ServerPace[];
/**
 * What a server route's handler is given: its params, query and body, checked, as a feature's route's are; a signal,
 * aborted when the asker goes; and, for a route that takes its body as it comes (`stream`), the body's bytes as they
 * arrive, refused past the most the route takes. Never who asked: no one is signed in, and no cookie is read.
 * @since server.web 1.0
 */
interface ServerRouteCall<D extends RouteDef = RouteDef> extends RouteArgs<D> {
    /** @since server.web 1.0 */
    signal: AbortSignal;
    /** Its body as it comes, for a route that says `stream`; null for any other. @since server.web 1.0 */
    stream: AsyncIterable<Uint8Array> | null;
}
/**
 * What a server route says beside its definition (1001 §3): why it may be answered with no one signed in, how its tries
 * are counted, whether it is asked before the checks of where a request comes from, where it is, and how much it takes.
 * @since server.web 1.0
 */
interface ServerRouteSaid {
    /** Why it may be answered with no one signed in, in words for whoever runs the server (0792 A5). @since server.web 1.0 */
    why: string;
    /** How its tries are counted. @since server.web 1.0 */
    pace: ServerPace;
    /**
     * Asked before the checks of where a request comes from (another site's page, a phone, a device): it reads no cookie,
     * and a page elsewhere gains nothing by asking it. Else only from the server's own pages, as the sign-in page's calls.
     * @since server.web 1.0
     */
    anyOrigin?: boolean;
    /**
     * At the top of the server's paths (`/<path>`), not under `/c/<its id>/`: Kuraa's own alone (an id with no publisher),
     * where phones and devices already out ask (`/push/`, `/reports`). Refused for a component from elsewhere.
     * @since server.web 1.0
     */
    top?: boolean;
    /** The most its body may be, in bytes: 256 KiB where unsaid. More is refused (413) as it comes. @since server.web 1.0 */
    maxBytes?: number;
    /**
     * How many of its requests are answered at once: from one network (an IPv4 address, an IPv6 /48), and from all.
     * Past either, refused (503, try again in a minute) before anything is read or counted: an upload taken as it comes
     * holds a file and a connection open while it does. Where unsaid, as many as come.
     * @since server.web 1.1
     */
    atOnce?: {
        each: number;
        all: number;
    };
    /**
     * Its body taken as it comes (`ServerRouteCall.stream`, as `application/octet-stream`), never held whole by the core:
     * an upload kept as it arrives. Its definition then names no body.
     * @since server.web 1.0
     */
    stream?: boolean;
}
/**
 * A route of a server's web side (1001 §3: `server.web`): its definition (`defineRoute`: its method, its path under
 * `/c/<its id>/`, its query, body and reply), what it says beside, and its handler. Made by `serverRoute`.
 * @since server.web 1.0
 */
interface ServerRoute<D extends RouteDef = RouteDef> extends ServerRouteSaid {
    /** @since server.web 1.0 */
    readonly def: D;
    /** @since server.web 1.0 */
    handle(call: ServerRouteCall<D>): unknown;
}
/**
 * A server route (1001 §3): what it gives back is checked against its definition's reply and sent; throw
 * `routeError(code, message)` to fail, as a feature's route does.
 * @since server.web 1.0
 * @may server.web
 */
declare function serverRoute<D extends RouteDef>(def: D, said: ServerRouteSaid, handle: (call: ServerRouteCall<D>) => RouteAnswer<D> | Promise<RouteAnswer<D>>): ServerRoute<D>;
/**
 * Who may ask a server component's request (1001 §3), each taking in those above it: the server's owner; an admin (or
 * its owner); anyone with an account here (or an admin, or its owner); anyone at all, as the identity they ask as.
 * @since server.requests 1.0
 */
type ServerWho = 'owner' | 'admin' | 'account' | 'anyone';
/** Who may ask, in the order each takes in those before it. */
declare const SERVER_WHO: readonly ServerWho[];
/** A request's kind (`ServerRequest.kind`): lowercase words, digits and dashes. */
declare const SERVER_REQUEST_KIND: RegExp;
/**
 * Who asks a request (1001 §3), as the core checked them over the connection (their identity's log, as the server keeps
 * it; a device of theirs removed refused): their identity ID, the name they go by, their role here, and whether they have
 * an account here.
 * @since server.requests 1.0
 */
interface ServerAsker {
    /** @since server.requests 1.0 */
    id: string;
    /** @since server.requests 1.0 */
    name: string;
    /** @since server.requests 1.0 */
    role: 'owner' | 'admin' | null;
    /** @since server.requests 1.0 */
    account: boolean;
}
/**
 * What a request's answer is given: its body, checked by its schema where it declares one, and who asks.
 * @since server.requests 1.0
 */
interface ServerRequestCall<B = unknown> {
    /** @since server.requests 1.0 */
    body: B;
    /** @since server.requests 1.0 */
    from: ServerAsker;
}
/**
 * A request a server's component answers a person's computer (1001 §3: `server.requests`): its kind, who may ask, its
 * body's and its answer's schemas (any validator that speaks Standard Schema), and its answer: JSON, sent back as
 * `{ t: 'component', body }`. A throw is a refusal, its message said to the asker. Made by `serverRequest`.
 * @since server.requests 1.0
 */
interface ServerRequest<B = unknown, R = unknown> {
    /** @since server.requests 1.0 */
    kind: string;
    /** @since server.requests 1.0 */
    who: ServerWho;
    /** @since server.requests 1.0 */
    body?: StandardSchemaV1<unknown, B>;
    /** @since server.requests 1.0 */
    reply?: StandardSchemaV1<R>;
    /** @since server.requests 1.0 */
    answer(call: ServerRequestCall<B>): R | Promise<R>;
}
/**
 * A request a server's component answers (1001 §3), its types from its schemas.
 * @since server.requests 1.0
 * @may server.requests
 */
declare function serverRequest<B = unknown, R = unknown>(request: ServerRequest<B, R>): ServerRequest;

/** How short a device's memory is (0401): `critical`, the system may end the app soon. */
type MemoryLevel = 'low' | 'critical';
/**
 * A feature's host part (0417 §4, `kuraa.host` 6.0): what it brings to every host that loads it, read without running
 * anything (its data), and what it does in the background (its parts): `workspace`, made for each workspace where it is
 * on, and `person`, made once for its person. Its name, its description and whether it is on by default are its
 * manifest's (`label`, `description`, `onByDefault`); a feature with no work in the background has no host part. The
 * version of the contract it was written for is its manifest's (`requires` `kuraa.host`, 0403): nothing in it says one.
 *
 * `Settings` is what its workspace parts are given of its settings: what its `settings` schema makes of them, where it
 * declares one (`defineHost` works it out).
 */
interface HostFeature<Settings = FeatureSettings> {
    /** Its id (FEATURE_ID): 'annotations', one its manifest brings. */
    id: string;
    /**
     * What its settings for a workspace are (0417 §4), as a schema any validator that speaks Standard Schema makes (zod,
     * valibot, arktype), as a route's body is: settings saved that do not match it are refused, saying why, and its parts
     * are given what it makes of them (`settings()`, `onSettings`, `files`). Settings in the workspace's file that do not
     * match (edited by hand, an older version's) are said in the log, and its parts given what it makes of none.
     */
    settings?: StandardSchemaV1<unknown, Settings>;
    /** The open-source projects it rests on, for Settings › Acknowledgments (0267). */
    acknowledges?: Acknowledgment[];
    /**
     * What it asks the person for to reach a service of theirs (0417's credentials step: Header art's Unsplash key), each
     * by a name of its own (CREDENTIAL_NAME), declared as a device declares one (0298): entered in Settings ›
     * Components, checked by its `check`, kept by the core on this computer beside the person's keys (in the
     * system's key store where there is one), never in a workspace; on their other computers where they say so and it
     * `travels` (0206). Its parts have it from `credential(name)`, its page never. A credential's `hosts` are hosts its
     * parts may reach (`fetch`), beside its manifest's.
     * @since kuraa.host.credentials 1.0
     */
    credentials?: FeatureCredential[];
    /**
     * What it fetches when it is first needed and keeps once per computer (0427 §5: a voice's model), as a renderer
     * declares one (0135): listed with the tools in Settings › Components while the feature is loaded, on or off; fetched
     * by the core when the person or one of its parts asks (`download(id)`), one download of each id at a time for the
     * whole computer, whoever declares it; and removed there. Each id lowercase words, digits and dashes (DOWNLOAD_ID),
     * a component from elsewhere's under its publisher (`acme.model`, 1000 K10).
     * @since kuraa.host.downloads 1.0
     */
    downloads?: Download[];
    /**
     * Document types for its files (its companions, its codebook), usually
     * with a `merge` of their own. Registered on every host that loads the
     * feature, on or off, so that turning it off does not change how a device
     * merges.
     */
    types?: DocumentType[];
    /**
     * The suffixes of its companion folders (COMPANION_SUFFIX): beside each
     * document, named after it, a folder of each person's own file
     * (`p01.md.annotations/@<id>.jsonld`). The core moves them with their
     * documents (a deletion takes only the deleter's own), keeps them in their
     * document's space, folds them under it in the file list and leaves them out
     * of search.
     */
    companions?: string[];
    /**
     * Files of its own besides companions (a codebook), by the workspace's settings: the only others it may write. A
     * path may hold `*`, any characters but `/`, for the files of a folder (0586: `.kuraa/shapes/*.yml`).
     */
    files?(settings: Settings): string[];
    /**
     * Names of files it may write wherever they are in the workspace (0088: a
     * manuscript's `_quarto.yml`), besides those `files` declares; `*` stands for
     * any characters but `/` (0090: `_quarto-*.yml`). Never while one is open in
     * a room: it is then the room's (a write is refused, 409).
     */
    names?: string[];
    /** What it keeps in each document's room, live, written to a companion with the document. */
    room?: FeatureRoom;
    /**
     * A shelf of the device's data of its own (0319): what each device publishes there, signed by it, goes to every
     * other device of the workspace, and it reads theirs (`WorkspaceContext.deviceData`). `maxBytes`: the most one
     * device's may hold (64 MiB at the most, as the core allows); a device's holding more is not taken.
     */
    deviceData?: {
        maxBytes: number;
    };
    /**
     * The format of what its workspace part keeps on this device (`kept`), a whole number from 1, raised when a new
     * version keeps it otherwise: where what was kept for a workspace was kept at an older one (0, before any), the host
     * calls `migrate` with that one before it makes the part, and notes the new one once it has (0417 §4).
     */
    format?: number;
    /**
     * What it does with what it kept at an older `format` (`from`; 0 where nothing was noted): change it, or let it go
     * (`ctx.kept(name).remove()`), to be made again. Its part is made once this has finished; one that throws is logged,
     * and the part is not made.
     */
    migrate?(from: number, ctx: WorkspaceContext<Settings>): void | Promise<void>;
    /**
     * What it brings to points (0146), whatever the workspace: `contribute(point, …)`, or, where what it gives reads the
     * workspace as it does, `contributeOpened(point, (ctx) => …)`, made from its context for each workspace it is open
     * for (0218). What reads what its workspace part keeps is that part's (`WorkspacePart.contributes`). Used only while
     * both are on; each point named in its manifest (0403).
     */
    contributes?: Contribution[];
    /** Its part for one workspace: made where it is on; closed when it goes off, or the host stops. */
    workspace?(ctx: WorkspaceContext<Settings>): WorkspacePart;
    /**
     * Its part that is the person's, not a workspace's (0298, step 1): made once for the person while a host that
     * manages its person runs (the desktop app, the command line's own host; never a server's, nor a host open to the
     * network), whichever workspaces are open and whether or not one turns the feature off, as their keys and pairings
     * are theirs. What it keeps is kept beside them (`kept`), never in a workspace. Its routes are served on every such
     * host, at the same place as a workspace part's (`/api/features/<id>/<route>`), before it. Closed when the last such
     * host stops, and made again when the host it reaches the person's things through stops while another runs.
     * @since kuraa.host.person 1.0
     */
    person?(ctx: PersonContext): PersonPart;
    /**
     * What its part for the person takes back once it is off for them (1000 R7): what it gave the device to keep, which
     * would else outlast it (the documents given to the system's search). Asked once its part has closed as they switch
     * it off, for themselves or on this device; and each time the host starts with it off, as it may have been switched
     * off while the app was closed, or not have finished: so what is taken back already it leaves, and one that throws is
     * logged and asked again then. Never as the host merely stops, nor as the app is updated. Off, it has only what this
     * takes (`PersonOffContext`).
     * @since kuraa.host.person 1.1
     */
    offForPerson?(ctx: PersonOffContext): void | Promise<void>;
    /**
     * Its part for a server (1001 §1): made once in a server's own process as it starts, where whoever runs it has the
     * feature on, and closed as it stops; never in a person's server device, nor on any other host. Its manifest says
     * `"scope": "server"` and requires `kuraa.server`; such a feature has no other part.
     * @since kuraa.server 1.0
     */
    server?(ctx: ServerContext): ServerPart;
}
/**
 * State kept in each document's room, shared live by everyone in it: a map of
 * JSON values by key for each person, whose anchors move with everyone's typing.
 * Each person's is seeded from their own file by their own device, changed only
 * from their devices, and written to their file by their device, when it saves
 * the room (the device that leads it with the document, in the same commit).
 */
interface FeatureRoom {
    /** The suffix of the companion folder it is kept in: one of `companions`. */
    companion: string;
    /** Its files' extension: `.jsonld`. */
    extension: string;
    /** What a person's map starts with, from their own file as it is (null: there is none). */
    seed(input: RoomSeedInput): {
        [key: string]: Json;
    };
    /**
     * A person's own file's text: the file as it is (`companion`), with the
     * entries they changed here set (`entries`) and those they took away removed
     * (`removed`); every other entry as the file says. Null for none (it is
     * removed). Called at each save of the room, only where they changed something.
     */
    write(input: RoomWriteInput): string | null;
}
interface RoomSeedInput {
    /** The document's path. */
    path: string;
    type: DocumentType;
    /** The document, as the session starts with it, and its text. */
    doc: Node;
    text: string;
    parsed: ParsedDocument;
    /** Whose map it is: this host's person. */
    person: string;
    /** Their own file's text, if there is one. */
    companion: string | null;
    /** Places in the document's text and in the document, both ways. */
    sourceMap: SourceMap;
    /** An anchor at a document position, in the session being started (assoc: which side it keeps to when text is typed there; -1 the left, else the right). */
    anchorAt(pos: number, assoc?: -1 | 1): Anchor;
    settings: FeatureSettings;
}
interface RoomWriteInput {
    path: string;
    type: DocumentType;
    /** The document as written, its text and parse. */
    doc: Node;
    text: string;
    parsed: ParsedDocument;
    /** Whose file it is: this host's person. */
    person: string;
    /**
     * The entries of their map they set here (from their own clients and
     * devices, or seeded from their file), as the room has them now. Only these:
     * what anyone else put in their map is never written into their file.
     */
    entries: {
        [key: string]: Json;
    };
    /** The keys of entries they took away here. */
    removed: string[];
    /** Their own file's text as it is now (null: none): what is not in `entries` or `removed` stays as it says. */
    companion: string | null;
    sourceMap: SourceMap;
    /** Where an anchor is in `doc` now, or null if what it was at is gone. */
    positionOf(anchor: Anchor): number | null;
    settings: FeatureSettings;
}
/** What happened, after it happened: a feature's handlers cannot refuse or hold it up. */
interface FeatureEvents {
    /** A document's room started a session here. */
    open: {
        path: string;
    };
    /** A document's text was written from its room. */
    save: {
        path: string;
        text: string;
    };
    /** A commit was made here, of these paths. */
    commit: {
        commit: string;
        paths: string[];
    };
    /** Work from elsewhere was brought in (another device, the online copy): these files changed. */
    merge: {
        from: string | null;
        to: string;
        paths: string[];
    };
    /** A file or folder was renamed or moved here (companions moved with it). */
    rename: {
        from: string;
        to: string;
        folder: boolean;
    };
    /** A file or folder was deleted here (companions with it). */
    delete: {
        path: string;
        folder: boolean;
    };
    /**
     * Files on this device's disk changed, as watching them sees it (0154): written by another program, by git run
     * outside the app, or by the app itself (they are not told apart). `all`: anything may have changed, not only
     * `paths` (a branch was switched, or a git operation ended). Where the system cannot watch the folder, nothing is said.
     */
    disk: {
        paths: string[];
        all: boolean;
    };
}
type FeatureEvent = keyof FeatureEvents;
/** Someone named on a commit: as git names them. */
interface CommitPerson {
    name: string;
    email: string;
}
/** A commit of the workspace's history (FeatureHistory.log). */
interface HistoryCommit {
    id: string;
    /** When its author made it, where they made it: ISO 8601 with its offset (2026-01-10T10:00:00+02:00). */
    date: string;
    author: CommitPerson;
    /** Those it names as co-authors (`Co-authored-by:`): an automatic save names whoever changed its documents since the last. */
    coAuthors: CommitPerson[];
    /** It brought two lines of work together. */
    merge: boolean;
}
/** A file a commit changed, against its first parent: where it was (null: added) and where it is (null: deleted); a rename has both. */
interface FileChange {
    from: string | null;
    to: string | null;
    /**
     * The file a file added was copied from, where the commit says so (0604: `NewFile.copiedFrom`): what reads the
     * history counts it against that file as it was in this commit, not as all new. @since kuraa.host 6.3
     */
    copiedFrom?: string;
    /** Its text was cut from `copiedFrom`, which went on without it (`NewFile.split`). @since kuraa.host 6.18 */
    split?: true;
    /**
     * Changed by a move alone: the file moved or renamed with its text as it was, or what the app changed in it as it moved
     * this file or another (its title, the links to what moved). @since kuraa.host 6.15
     */
    moved?: true;
}
/** A file at a commit, for FeatureHistory.read: `before`, in the commit's first parent instead. */
interface FileAt {
    /** The commit's id, or `HEAD`: the branch checked out as last committed. */
    commit: string;
    path: string;
    before?: boolean;
}
/** The workspace's history, read only (WorkspaceContext.history, 0125). */
interface FeatureHistory {
    /**
     * The commits on the branch checked out, newest first: from a moment on (ISO 8601), merges left out where `merges` is
     * false; the newest `max` alone (@since kuraa.host 6.7), and never more than the host's bound, 50,000, the oldest
     * dropped (1000 K10). Ask for what is wanted (`since`, `max`): a long history is read whole each time otherwise.
     */
    log(o?: {
        since?: string;
        merges?: boolean;
        max?: number;
    }): Promise<HistoryCommit[]>;
    /** What each commit changed against its first parent, renames followed, by commit id. */
    changes(commits: string[]): Promise<{
        [commit: string]: FileChange[];
    }>;
    /** Files as they were, all asked at once, in the order asked: their text, or null where there was none or it was not text. */
    read(files: FileAt[]): Promise<(string | null)[]>;
}
/** A document changed in its room here since its last commit (WorkspaceContext.edited). */
interface EditedDocument {
    path: string;
    /** Its text at its last commit; null where it was not there. */
    before: string | null;
    /** Its text as its room has it now. */
    after: string;
    /** Who changed it since. */
    people: CommitPerson[];
}
/**
 * A file a part keeps on this device (`BaseContext.kept`), by its name (KEPT_NAME): read and written whole, as text or
 * as JSON, never synced, never committed, never in a workspace.
 */
interface Kept {
    /** Its text; null where there is none. */
    read(): Promise<string | null>;
    write(text: string): Promise<void>;
    /** Its text read as JSON; null where there is none, or it is not JSON. */
    json(): Promise<Json | null>;
    setJson(value: Json): Promise<void>;
    remove(): Promise<void>;
}
/** A name a part keeps a file under (`kept`): lowercase words, digits and dashes, in up to two folders (`drafts/a1b2`). */
declare const KEPT_NAME: RegExp;
/** A file of a device's data on a shelf (DeviceDataShelf.publish): its path, and its bytes, or the blob of one already there. */
interface DeviceDataFile {
    path: string;
    content?: Uint8Array;
    /** A blob already in the repository (one the last publish wrote: `PublishedData.files`), named again, not written again. */
    oid?: string;
}
/** A device's data on a shelf as published there, signed by it. */
interface PublishedData {
    /** The device's key. */
    key: string;
    /** Its commit. */
    oid: string;
    /** When it was published, in seconds: each device's are taken newest first, by this. */
    at: number;
    /** Its files: path, blob and size. */
    files: {
        path: string;
        oid: string;
        size: number;
    }[];
}
/** A message as it happens (DeviceDataShelf.send): its fields as JSON, and bytes beside them. */
interface DataMessage {
    meta: {
        [key: string]: unknown;
    };
    data: Uint8Array[];
}
/**
 * Whose a device is (DeviceDataShelf.whose, 0978): its person as the workspace's records know them by the device's key,
 * never as anything it published says, and which of the paths asked of that person may change.
 * @since kuraa.host 6.6
 */
interface DeviceWhose {
    /** The person's identity ID (a policy's). */
    person: string;
    /** Their name, as the workspace knows it. */
    name: string;
    /** Of the paths asked, those this person may change, by the workspace's permissions as every device judges them. */
    mayChange: string[];
}
/**
 * A component's shelf of each device's data (0319, WorkspaceContext.deviceData). Each device publishes its own, as a
 * signed commit the core passes to the others (fetched beside the branches, never merged, the newest of each device
 * taken, only a member's, signed by it, no larger than the shelf allows); what the files say is the component's.
 * While the workspace is not shared with other devices, nothing is published, and there are none of theirs.
 * Messages as they happen go to the devices connected now: they are lost to the others, who have the data later.
 */
interface DeviceDataShelf {
    /** Its name: the component's id. */
    readonly id: string;
    /** Publish this device's: these files, all of them, in place of what it published last; its commit, or null if nothing changed (or nothing is shared). Rejects what holds more than the shelf allows. */
    publish(files: DeviceDataFile[]): Promise<string | null>;
    /** What this device published last, or null. */
    mine(): Promise<PublishedData | null>;
    /** The other devices' taken so far. */
    others(): Promise<PublishedData[]>;
    /** Blobs by id (those of `files`): id → bytes, the missing ones left out. */
    read(oids: string[]): Promise<Map<string, Uint8Array>>;
    /** The workspace's other devices: key and name. */
    members(): Promise<{
        key: string;
        name: string;
    }[]>;
    /**
     * Whose a device is (a member's key, as `PublishedData.key` or a message's `from` name it): its person, by the
     * workspace's records of the device's key, and of `paths`, those they may change (0978: what a device's data asks of
     * the others counted only where its person may). Null where the device is no one's the workspace knows (a server
     * that is no one's), or nothing is shared.
     * @since kuraa.host 6.6
     */
    whose(device: string, paths?: readonly string[]): Promise<DeviceWhose | null>;
    /** Be told when another device's newer data is taken. Returns how to stop. */
    onTaken(fn: (data: PublishedData) => void): () => void;
    /** Be told when a device is no longer in the workspace: its data is gone. Returns how to stop. */
    onGone(fn: (key: string) => void): () => void;
    /** Be told when the device begins sharing with the others (or again): publish what it has, read `others()`. Returns how to stop. */
    onReady(fn: () => void): () => void;
    /** Send a message to the devices connected now: those with `path` open, or (null) every one. Whether it could go (not too large: 8 MiB). */
    send(message: DataMessage, path: string | null): boolean;
    /** Send a message to one connected device (by its key). Whether it could go. */
    sendTo(device: string, message: DataMessage): boolean;
    /** Be told when a connected device opens a document here (to send it what it should have of it now). Returns how to stop. */
    onOpened(fn: (device: string, path: string) => void): () => void;
    /** Be told of a message a connected device sent (`from`: its key, which the connection proves). Returns how to stop. */
    onMessage(fn: (from: string, message: DataMessage) => void): () => void;
    /** Be told when a connected device goes away. Returns how to stop. */
    onDisconnected(fn: (key: string) => void): () => void;
}
/** How WorkspaceContext.read reads a file. */
interface ReadOptions {
    /** Not read where larger than this many bytes (null is returned). */
    maxBytes?: number;
}
/** A file converted into Markdown (WorkspaceContext.convert), or why not. */
type ConvertedFile = {
    ok: true;
    markdown: string;
    media: {
        name: string;
        bytes: Uint8Array;
    }[];
    /**
     * The comments it held, where they were asked for, each marked in `markdown` (`commentMarks`); a reply naming the
     * comment its thread begins with (`replyTo`), and that one saying whether the thread is resolved (both
     * `@since kuraa.host 6.9`).
     */
    comments?: {
        id: string;
        body: string;
        author: string | null;
        date: string | null;
        replyTo?: string;
        resolved?: boolean;
    }[];
} | {
    ok: false;
    message: string;
};

/** A new file (WorkspaceContext.create): a workspace path, and its text or its bytes. */
/**
 * An export style a component brings (WorkspaceContext.exportStyles): which component, its folder's name in the package
 * (the style's id there), and the folder's files, style.yml among them, each by its place in the folder.
 * @since kuraa.host 6.2
 */
interface BroughtExportStyle {
    /** The component's id, and what people call it (its manifest's label, else its id). */
    component: string;
    label: string;
    /** The folder's name: the style's id in the component. */
    id: string;
    files: {
        name: string;
        bytes: Uint8Array;
    }[];
}
/**
 * An export style of another of the person's workspaces on this computer (WorkspaceContext.otherWorkspaces), as that
 * workspace last committed it: the workspace's key (its own ID, the same on all its devices) and name, the style's id
 * there, its version (its folder's tree: the same while the style is), and its style.yml's text.
 * @since kuraa.host 6.2
 */
interface OtherWorkspaceStyle {
    workspace: string;
    name: string;
    id: string;
    version: string;
    yml: string;
    /** One of your own styles (0471, step 5), kept with your settings: `workspace` is then your settings' store's key. */
    yours?: boolean;
}
/**
 * A style of another workspace, its files as that workspace last committed them, each by its place in its folder.
 * @since kuraa.host 6.2
 */
interface OtherWorkspaceStyleFiles {
    version: string;
    files: {
        name: string;
        bytes: Uint8Array;
    }[];
}
/**
 * What a host part may read of the person's other workspaces on this computer (0471, step 4): their export styles
 * alone, as each last committed them, read only. None where the host is not the person's own (a server's).
 * @since kuraa.host 6.2
 */
interface OtherWorkspaces {
    /**
     * Every style of the other workspaces open here.
     * @may workspaces.styles
     */
    styles(): Promise<OtherWorkspaceStyle[]>;
    /**
     * One style's files, by its workspace's key and its id; null where it is not there (or is larger than a style may be).
     * @may workspaces.styles
     */
    styleFiles(workspace: string, id: string): Promise<OtherWorkspaceStyleFiles | null>;
    /**
     * Whether your own styles are kept here (0471, step 5): where this host keeps your settings.
     * @may workspaces.styles
     */
    keepsYours(): Promise<boolean>;
    /**
     * A style kept as one of your own (0471, step 5), with your settings, offered in every workspace of yours: its files,
     * in place of the one of yours by its id where `replacing`, else under its id or one like it that none of yours has.
     * Its key (your settings' store's), its id there, and its version. Rejects where your settings are not kept here.
     * @may you.styles
     */
    keepYours(style: {
        id: string;
        files: {
            name: string;
            bytes: Uint8Array;
        }[];
        replacing: boolean;
    }): Promise<{
        workspace: string;
        id: string;
        version: string;
    }>;
    /**
     * One of your own styles taken away (0471, step 5); the copies workspaces made of it stay as they are.
     * @may you.styles
     */
    removeYours(id: string): Promise<void>;
    /**
     * The files this part declares (its `files`, as each workspace's own settings for it name them) in the person's other
     * workspaces open here, as they are on the disk, read only (0798: coding finding a code in another workspace's
     * codebook): each workspace's keys and name, and those of its files that are there and are text. None where the host is
     * not the person's own (a server's).
     * @may workspaces.own
     * @since kuraa.host 6.4
     */
    ownFiles(): Promise<OtherWorkspaceFiles[]>;
}
/**
 * Another workspace's files a part declares (`OtherWorkspaces.ownFiles`): its keys, the same on all its devices (its own
 * ID, then `root-` and the start of its first commit), its name here, and each file there by its path, as text.
 * @since kuraa.host 6.4
 */
interface OtherWorkspaceFiles {
    keys: string[];
    name: string;
    files: {
        path: string;
        text: string;
    }[];
}
interface NewFile {
    path: string;
    text?: string;
    bytes?: Uint8Array;
    /**
     * The workspace file it is a copy of, where it is one (0604: a field memo begun as its observation): said in its
     * commit, so that what reads the history (the words written) counts it against that file, not as all new. A file
     * that is not in the workspace is refused. Read by whoever reads that one, unless its folder says who (1112).
     * @since kuraa.host 6.3
     */
    copiedFrom?: string;
    /**
     * Its text was cut from `copiedFrom`, which goes on without it (0147: a document split), not copied: said in its
     * commit, so that what is kept on that text can follow it. @since kuraa.host 6.18
     */
    split?: true;
}
/**
 * What every part of a feature is given (0417 §4), whether for a workspace or for its person: who it is, its log, its
 * cache and what it keeps, what the device may spend, the person's notices, its page halves, the services its
 * manifest names, its credentials and the network.
 *
 * Its part's own, until the part has closed (its `close()` has returned, or is no longer waited for; or it could not
 * open): then what would change something or reach beyond the part refuses (throws, or rejects, "closed: no more work is
 * taken", as `serial` does), so that a round still under way as a feature goes off changes nothing; what only reads
 * answers as before; and what it listens to (every `on…`, a core service's listeners among them) is stopped, a
 * listener asked for then never told (1000 K5).
 */
interface BaseContext {
    /** Its feature's id. */
    readonly id: string;
    log(message: string): void;
    /**
     * Its own folder in this computer's cache (0298), for what can be made or fetched again (a voice's passages): the
     * same for every workspace and its person part, never in a workspace, never synced, cleared by the system or the
     * person as caches are. Not made until it keeps something there.
     */
    cacheDir(): string;
    /**
     * A file it keeps on this device by a name (KEPT_NAME), read and written whole: a workspace part's for its workspace
     * alone (a cache, say, of what it worked out from the history; gone when the workspace's folder goes), a person part's
     * beside the person's keys and pairings (0414: a service's key of theirs), readable by this computer's person alone.
     * Never synced, never committed, never in a workspace, a log or a page; its own, apart from every other feature's.
     * Throws for a name that is not one.
     */
    kept(name: string): Kept;
    /**
     * What the device may spend now (0389), as its page part has it (`PageContext.budget`): from what the
     * system told the app running this host, and its person's choices for the device; spending on a host told nothing (a
     * server). What the part does on its own clock reads it: rounds at their resting pace while saving battery
     * (`roundDue`), none offline.
     */
    budget(): Budget;
    /** Told when the budget changes, until the part closes. Returns how to stop. */
    onBudget(fn: (budget: Budget) => void): () => void;
    /**
     * Told when the device says its memory is short (0401): `low`, or `critical` (the system may end the app soon). Let
     * go of what can be made again (a model, an index kept on the disk, a cache); never what is not yet saved. Until the
     * part closes; returns how to stop. Not told on a device that does not say.
     */
    onMemoryLow(fn: (level: MemoryLevel) => void): () => void;
    /**
     * Tell the person something while Kuraa is not in front (0391): said to the features listening to the hub's notices
     * (`NOTICES`, 0628: the System notifications component shows it as the system's notification, where it is on for the
     * device and the person has not turned the notice's kind off); a click opens its document (`path`, of the workspace
     * a workspace part is for; a person part's opens Kuraa). Said and forgotten: nothing where it is not shown. Its kind
     * is one its component's manifest declares (`"notices": { "kinds": [{ "id", "label" }] }`, 1113 §4; since host 6.11 any
     * id of its feature's own, the person's to turn off): one it does not declare is refused, as an entry "may" leaves out is.
     * @may notify
     */
    notice(notice: Notice): void;
    /**
     * The device's notifications of this feature's (1113 §2): what its person should hear of and may come back to, kept
     * in the device's list until its fact is over or they dismiss it, where `notice` is said once and forgotten.
     * @may notify
     * @since kuraa.host 6.11
     */
    notifications: FeatureNotifications;
    /**
     * Tell its page parts: a workspace part's, every page of its workspace (and with a path, `WorkspaceContext.tell`,
     * those with it open); a person part's, every page of the person's, on every host that manages them here
     * (`PageContext.onMessage`, with no path).
     */
    tell(message: Json): void;
    /**
     * A service its manifest names (0196 §5; 0403), by its name: the core's (run-kit's `ReferencesService` for
     * `references`), or one a feature on provides from its workspace part (`WorkspacePart.services`) or from its person
     * part (`PersonPart.services`, 0427 §5), its own feature's among them; null where there is none here now (the feature
     * providing it off, or its person part not running here: on a server, or before every person part has started; the
     * person's libraries and devices on a host that is not their own). Ask again as it is used rather than keep it:
     * `onContributions` tells as person parts start and stop. A person part has the core's of the person alone, never a
     * workspace's (`kuraa.rendered`: null) nor a workspace part's services, and a member of one that is a workspace's
     * (`DevicesService.rendered`, `workspace`, `kept` for one workspace) throws. Throws for one its manifest does not name.
     *
     * Asked by its point's token (0468): `ctx.service(RENDERED_SERVICE)`, `ctx.service(REFERENCE_LIBRARIES)`, which gives
     * the service's type; refused (it throws) for a token of another major than its manifest names. By name, as before
     * 0468, until host-kit's next planned major (0434 §2).
     */
    service<T extends object>(point: ServicePoint<T>): T | null;
    /** @deprecated Since 0468: by its point's token. */
    service<T extends object = object>(name: string): T | null;
    /**
     * A round on a clock (0417 §4), kept by the host: `due` every `ms`, the first after `first` ms (`ms` where unsaid).
     * Paced by the device's budget (0389, `roundDue`): none offline, and at their resting pace while it saves its
     * battery, unless `paced` is false (a round that only looks, as whether to watch for changes). Never two at once: one
     * asked for while another runs, runs after it. A round that throws or rejects is logged. Stopped as the part closes,
     * or by its `stop()`; refused (it throws) once the part has closed.
     */
    every(o: RoundOptions): Round;
    /**
     * A queue of its own (0417 §4), kept by the host: each function given runs once the one before has finished, failed
     * or not, and the promise is that function's. Work given after the part has closed is refused (rejected); what its
     * `close` gives is still done.
     */
    serial(): Serial;
    /**
     * One of its credentials (`HostFeature.credentials`) by its name, as the person entered it in Settings (or as it came
     * from their other computers): its secret and whose account it is; null where none is kept, or where this host keeps
     * none of its person's (a server, a server device). Throws for a name it does not declare.
     * @since kuraa.host.credentials 1.0
     */
    credential(name: string): Promise<GivenCredential | null>;
    /**
     * Told when one of its credentials is entered, changed or removed, until the part closes. Returns how to stop.
     * @since kuraa.host.credentials 1.0
     */
    onCredentialsChange(fn: () => void): () => void;
    /**
     * One of its downloads (`HostFeature.downloads`) by its id (0427 §5): how it stands on this computer, and fetching it,
     * as the person does from Settings › Components. Throws for an id it does not declare.
     * @since kuraa.host.downloads 1.0
     */
    download(id: string): GivenDownload;
    /**
     * The network (0417 §9): the platform's `fetch`, to a host its manifest's `hosts` or one of its credentials' `hosts`
     * names, or that the address kept with one of its credentials is on (`user.address`, 0873: `kuraa.host.credentials`
     * 1.2), over https (or http to this computer, `localhost`). Rejects, saying why, without `network` in its manifest's
     * `may`, for a host neither names, and for an answer redirected to one. The only way to the network the host can
     * see: a part that uses the platform's own `fetch`, or another module, is not checked (`kuraa-component check` says
     * so of the global `fetch`).
     * @may network
     */
    fetch(input: string | URL, init?: RequestInit): Promise<Response>;
}
/** A round on a clock (BaseContext.every). */
interface RoundOptions {
    /** How often, in ms. */
    ms: number;
    /** The round. */
    due(): void | Promise<void>;
    /** When the first, in ms from now; `ms` where unsaid. */
    first?: number;
    /** Paced by the device's budget (`roundDue`): true where unsaid. */
    paced?: boolean;
    /** How long `nudge()` waits for more news to come with it, in ms: 2000 where unsaid. */
    soonMs?: number;
}
/** A clock's rounds, as `every` started them. */
interface Round {
    /** A round a moment from now (`soonMs`), whatever the budget: news of a change. Two asked for in that moment are one. */
    nudge(): void;
    /** No more rounds: the clock stopped, a round waiting forgotten (one running finishes). */
    stop(): void;
}
/** A queue (BaseContext.serial): `fn` once what was given before has finished. */
type Serial = <T>(fn: () => T | Promise<T>) => Promise<T>;
/**
 * What the host gives a feature's part for one workspace: the base, and the workspace's own. `Settings`: what its
 * settings schema makes of its settings (`HostFeature.settings`), else them as the workspace keeps them.
 */
interface WorkspaceContext<Settings = FeatureSettings> extends BaseContext {
    /** Its settings for the workspace, as they are now: what its schema makes of them, where it declares one. */
    settings(): Settings;
    /** A file it keeps on this device for this workspace alone (BaseContext.kept), gone when the workspace's folder goes. */
    kept(name: string): Kept;
    /**
     * A file it keeps for this workspace beside the person's keys and pairings (0427 §5: the links it keeps in step,
     * what the person consented to for this workspace), apart from what its person part keeps (`kept(name)` there):
     * readable by this computer's person alone, in a server device in the server device's own folder (0385), never synced, never committed.
     * Null where this host keeps nobody's (a server's own, a host open to the network). The workspace is known by its
     * folder, so a copy of it elsewhere has its own. Throws for a name that is not one (KEPT_NAME).
     */
    kept(name: string, o: {
        yours: true;
    }): Kept | null;
    /** Told when its settings for the workspace change (here or in a merge). Returns how to stop. */
    onSettings(fn: (settings: Settings) => void | Promise<void>): () => void;
    /** Tell its page halves: those with `path` open; without one, every page of the workspace, a document open or not (0305). */
    tell(message: Json, path?: string): void;
    /**
     * A workspace file's text, if this device holds it and it is text (UTF-8,
     * not through a link); null otherwise. `maxBytes`: null for a file larger
     * than this, which is then not read. Null for a file shown as it is (0198:
     * a PDF, never text to the app, even where its bytes are UTF-8): its text is
     * `shownText`'s (0213).
     */
    read(path: string, o?: ReadOptions): Promise<string | null>;
    /**
     * A workspace file's bytes, as its file has them (0471, step 4: a style's fonts and Word template, sent as one file),
     * if this device holds it and it is a file (not through a link, not a folder); null otherwise, and for a file larger
     * than `maxBytes`. A document's are its file's, not what was typed a moment ago (`live`).
     * @since kuraa.host 6.2
     */
    readBytes(path: string, o?: ReadOptions): Promise<Uint8Array | null>;
    /**
     * The export styles the components on this host bring (0471, step 4: a manifest's `exportStyles`, under
     * `kuraa.export-style`), each a style's folder as its package has it, for a part to offer and copy into the workspace
     * when one is used (Preview's). Bounded as they are loaded (a style.yml, at most 64 files and 32 MB); what they say is
     * checked by whoever copies one in, and as it renders.
     * @since kuraa.host 6.2
     */
    exportStyles(): Promise<BroughtExportStyle[]>;
    /**
     * The person's other workspaces on this computer, as far as a part may read them: their export styles (0471, step 4:
     * a house style kept in a workspace of its own, imported into others), as each last committed them; and its own files
     * there (0798). Each member refuses, saying so, where its manifest does not say it may.
     * @since kuraa.host 6.2
     */
    otherWorkspaces: OtherWorkspaces;
    /**
     * A document's text as its room here has it now (0124), what was typed a
     * moment ago, before it is written to its file; null where it has no room
     * here (read its file).
     */
    live(path: string): Promise<string | null>;
    /**
     * What a file's text or bytes are known by, without reading them: another once the file has changed, so a part that
     * keeps what it read of many files reads again only those that did. Null where there is no such file (as `read`'s: not
     * a link, not a folder). Its file's: a document open in a room is as `live` has it.
     * @since kuraa.host 6.12
     */
    stamp(path: string): Promise<string | null>;
    /**
     * When a file was made and last changed on this device's disk (ISO moments), for one the history says nothing of yet:
     * a copy made here (a clone's, a sync's) is as old as its copying. Null where there is no such file (as `read`'s).
     * @since kuraa.host 6.16
     */
    fileTimes(path: string): Promise<{
        created: string;
        modified: string;
    } | null>;
    /**
     * A file shown as it is (0198: a PDF) as text, where its format reads one (0213): its text as places in it are
     * counted (0202: what its view brings into view; a PDF's, its pages' text one after another), and where each of its
     * pages starts in it. Null where no shown type claims the file, its format reads no text, or it cannot be read
     * (too large, too long to read, not a file its format reads). Read on this device the first time it is asked for,
     * which may take a while (one file at a time), and kept there: asked again, it is quick.
     */
    shownText(path: string): Promise<ShownText | null>;
    /**
     * A file's fields wherever it keeps them (0766): a document's in its header (as its open room has it), an Office
     * file's in the file, any other's (a PDF's, a picture's) beside it. `{}` where it has none; null where there is no
     * such file here, or they cannot be read.
     * @since kuraa.host 6.10
     */
    fields(path: string): Promise<{
        [field: string]: Json;
    } | null>;
    /**
     * Write one of its own files (this host's person's own file beside a
     * document that exists, or one it declared), whole, or remove it (null):
     * checked against who may change it, committed (credited to `by`), kept in
     * its document's space. Rejects, in words for people, what it may not write.
     * @may workspace.edit; null: workspace.delete
     */
    write(path: string, text: string | null, o?: {
        by?: Person | null;
    }): Promise<void>;
    /**
     * Set fields of a document's header (0182: a copy's id of its own), as the
     * core sets them: the open document's edits written first, the field set,
     * everyone in it told, committed as a change of its own (credited to `by`).
     * Any document this host's person may change, not only its own files; only
     * its header. Undefined, null or '' takes a field away. Rejects, in words for
     * people, what may not be changed or has no header to be read as fields.
     * @may workspace.header
     */
    setHeader(path: string, fields: {
        [field: string]: Json;
    }, o?: {
        message?: string;
        by?: Person | null;
    }): Promise<void>;
    /**
     * Move one of the files it declared to another it declares, as it is, in one
     * commit, so that its history follows it (a file kept somewhere new). Refused
     * where nothing is there to move, something is already where it would go, the
     * two are in different spaces (it would be read by others), or either may not
     * be changed.
     * @may workspace.move
     */
    move(from: string, to: string): Promise<void>;
    /**
     * Any file or folder this host's person may change renamed or moved, as the file tree does it (0465): its own files
     * and companions with it, references to it following, its folder's order following, one commit (`message`, else said
     * as a move or a rename; credited to `by`). `title`: a document's title set in the same commit (`to` the same as
     * `from`: only that). Not the repository's, nor the core's own files. Rejects, in words for people, where it cannot be
     * (nothing there, something at `to`, a name some computer could not hold, may not be changed).
     * @may workspace.move
     * @since kuraa.host 6.1
     */
    rename(from: string, to: string, o?: {
        title?: string;
        message?: string;
        by?: Person | null;
    }): Promise<void>;
    /**
     * Several files or folders renamed or moved, each as `rename` does one, in one commit (1149: a step in the history for
     * what was done as one). Those that cannot be are left where they are: resolves with them, and why, in words for people.
     * @may workspace.move
     * @since kuraa.host 6.14
     */
    renameAll(moves: readonly {
        from: string;
        to: string;
    }[], o?: {
        message?: string;
        by?: Person | null;
    }): Promise<{
        from: string;
        why: string;
    }[]>;
    /**
     * Any file or folder this host's person may change deleted, as the file tree does it (0465, 0397): its own files with
     * it, undoable, its folder's order following, one commit (`message`, else *Delete …*; credited to `by`). Not the
     * repository's, nor the core's own files. Rejects, in words for people, where it cannot be.
     * @may workspace.delete
     * @since kuraa.host 6.1
     */
    remove(path: string, o?: {
        message?: string;
        by?: Person | null;
    }): Promise<void>;
    /**
     * Fields of several documents' headers set, each as `setHeader` sets one, in one commit (0465: a folder's links
     * undone together). Rejects, in words for people, before changing any, where one may not be changed or has no header.
     * @may workspace.header
     * @since kuraa.host 6.1
     */
    setHeaders(changes: {
        path: string;
        fields: {
            [field: string]: Json;
        };
    }[], o?: {
        message?: string;
        by?: Person | null;
    }): Promise<void>;
    /** The workspace's files this device holds. */
    list(): Promise<string[]>;
    /**
     * What the workspace is called.
     * @since kuraa.host 6.8
     */
    workspaceName(): string;
    /**
     * The type of a file, as this host opens it (among the formats it has on),
     * or undefined: what it is, asked of its type rather than guessed from its
     * name (0123): whether it has words (`prose`), header fields (`header`), or
     * is Markdown a book is made of (`markdown`).
     */
    typeOf(path: string): DocumentType | undefined;
    /**
     * A file (by its name, for its kind: report.docx) converted into Markdown by
     * whatever here converts its kind (0116: pandoc for Word, OpenDocument, RTF,
     * EPUB, HTML), given nothing of the workspace: pandoc's Markdown and the
     * media it held, by the names the Markdown gives them; or why not. With
     * `comments`, the comments it holds too (a Word document's, 0199), marked
     * where they are (`commentMarks`).
     * @may workspace.create
     */
    convert(name: string, bytes: Uint8Array, o?: {
        comments?: boolean;
    }): Promise<ConvertedFile>;
    /**
     * New files, all or none, committed together (0116: importing): documents,
     * folders' orders, images and other files, `text` or `bytes`. Each must be
     * new (nothing is overwritten) and somewhere this host's person may write;
     * an image is kept without its details (0108), one whose details could not
     * be found left out, as `skipped` says. Rejects, in words for people, what
     * it may not add.
     * @may workspace.create
     */
    create(files: NewFile[], o: {
        message: string;
        by?: Person | null;
    }): Promise<{
        created: string[];
        skipped: {
            path: string;
            why: string;
        }[];
    }>;
    /**
     * A folder's files made these, in one commit (0471, step 4: a style brought up to date from where it came): each
     * written over the one there or new, those there not among them taken away; all or none. Every file is in the
     * folder. Not the repository's, nor a folder holding the core's own files, nor one fewer people read (0069). Images
     * kept as `create` keeps them. Rejects, in words for people, where it cannot be.
     * @may workspace.delete
     * @since kuraa.host 6.2
     */
    replaceFolder(folder: string, files: NewFile[], o: {
        message: string;
        by?: Person | null;
    }): Promise<{
        created: string[];
        skipped: {
            path: string;
            why: string;
        }[];
    }>;
    /**
     * The workspace's history as this device holds it, read only (0125): its
     * commits on the branch checked out, what each changed, and files as they
     * were. The spaces' histories are not in it.
     */
    history: FeatureHistory;
    /**
     * The documents open in rooms here, on the branch checked out, that people
     * have changed since their last commit (0125): each as it was at that commit
     * (null: not there) and as its room has it now, and who changed it.
     */
    edited(): Promise<EditedDocument[]>;
    /**
     * Its shelf of the device's data (0319), where it declares one (`HostFeature.deviceData`); null otherwise. What it
     * publishes is this device's, the newest, and goes to the workspace's other devices, whatever their spaces: never
     * put there what a space's documents hold (0066).
     */
    deviceData: DeviceDataShelf | null;
    /** You: this host's person's identity ID; null until there is one (then nothing of yours can be written). */
    me(): string | null;
    /** A person's own file beside a document (by default yours, by this feature's first suffix and its room's extension, or `.json`). */
    companionOf(doc: string, o?: {
        person?: string;
        suffix?: string;
        extension?: string;
    }): string;
    /** Everyone's own files beside a document that this device holds, with their text. */
    companions(doc: string, suffix?: string): Promise<{
        person: string;
        path: string;
        text: string;
    }[]>;
    /**
     * Your own file beside a document changed (`change` is given its text as it is now, null where there is none, and
     * gives what it is to be; null: none), whether or not the document is open: where it is, what its room holds of
     * yours is changed, seen by everyone in it at once and written with it; else the file, as `write` does.
     * @since kuraa.host 6.18
     */
    changeOwn(doc: string, change: (text: string | null) => string | null): Promise<void>;
    /** The document a companion file of this feature belongs to, or null. */
    documentOf(path: string): string | null;
    /**
     * The document any file is kept beside (0124), or null: any feature's
     * companion (0082) or a document's own files (0109). Such files are shown,
     * counted and searched with their document, not on their own.
     */
    belongsTo(path: string): string | null;
    /** Be told after something happens. Returns how to stop. */
    on<E extends FeatureEvent>(event: E, fn: (payload: FeatureEvents[E]) => void | Promise<void>): () => void;
    /**
     * What the components on contribute to one of its own points (0146), in the
     * order components are listed: each function guarded, so one that throws or
     * rejects is logged and says nothing (undefined). Throws if its manifest
     * does not provide the point (`provides`, 0403).
     */
    contributions<T>(point: ContributionPoint<T>): Contributed<T>[];
    /** Be told when what is contributed to its points may have changed (a component turned on or off). Returns how to stop. */
    onContributions(fn: () => void): () => void;
    /**
     * Change any file of the workspace this host's person may change (0196, step 10: the bibliography a citation is
     * put in), where `write` changes only its own: `change` gets its text (null where there is none) and returns the
     * new text, or the same (or null) to leave it. Through its room where it is open, as an edit from outside it;
     * committed with `message`, credited to `by`. Whether it changed. Only with `uses: ['workspace.edit']`. The path as
     * the host takes it (`.` and `..` worked out; refused where it leaves the workspace). Not `.git`, nor the core's own
     * files (0613 L2): `.kuraa/features.json`, `companions.json`, `format.json`, `workspace.json`, `run.json`, nor a
     * folder's order (`.kuraa-order`); the workspace's bibliography (`.kuraa/references.json`) it may.
     *
     * `files`: a document's own files (0109: its `.files/` folder, a linked notebook's drawings) made these,
     * and those in its folder not among them taken away, in the same commit as its text.
     * @may workspace.edit
     */
    edit(path: string, change: (text: string | null) => string | null, o: {
        message: string;
        by?: Person | null;
        files?: {
            name: string;
            data: Uint8Array;
        }[];
    }): Promise<boolean>;
    /**
     * The name of the file that is a folder's own text (0147), among `names`
     * (what is directly in it), as the features in use say; null for none.
     */
    folderText(folder: string, names: readonly string[]): string | null;
}
/**
 * A host part's context in `kuraa.host` 5 (0434 §2, §5): the same shape as 6's, but its credentials (`credential`,
 * `onCredentialsChange`) and downloads (`download`) given whatever its manifest names, and its person part made, where 6
 * gives each only to a feature naming `kuraa.host.credentials`, `.downloads` or `.person`. What a feature whose manifest
 * names `kuraa.host` 5 is given, through its translation (translate/kuraa-host-5.ts).
 * @since kuraa.host 5.0
 */
type WorkspaceContext5<Settings = FeatureSettings> = WorkspaceContext<Settings>;
/** A service's name (0196 §5): lowercase words, each joined by a dot or a dash (`references`, `library.cite`). */
declare const SERVICE_NAME: RegExp;
/** What a typed route's handler is given (0417 §8): its params, query and body, checked; who asked; and a signal. */
interface RouteCall<D extends RouteDef = RouteDef> extends RouteArgs<D> {
    /** Who asked, as the page says; null where it says nothing. */
    person: Person | null;
    /** Aborted when the page stops asking: it went away, or aborted its own. */
    signal: AbortSignal;
}
/** A typed route as a part serves it: its definition, shared with the page, and its handler. */
interface HostRoute<D extends RouteDef = RouteDef> {
    readonly def: D;
    handle(call: RouteCall<D>): unknown;
}
/**
 * A part's route (0417 §8): its definition (`defineRoute`, shared with the page), and what it does. What it gives back
 * is checked against the definition's reply and sent; throw `routeError(code, message)` to fail.
 */
declare function route<D extends RouteDef>(def: D, handle: (call: RouteCall<D>) => RouteAnswer<D> | Promise<RouteAnswer<D>>): HostRoute<D>;
/** A part's route, whatever its definition. */
type PartRoute = HostRoute<any>;
/**
 * A part's typed route asked as the host would ask it, without a server (0417 §12: a component's own tests): its
 * query and body checked by its definition, as they would arrive (through JSON, a query's values as text), its reply
 * checked and as the page would have it (bytes as the handler gave them; a stream's chunks each checked as it comes,
 * the first before it answers, as the host waits for it, 0907). Fails as the route would, with a RouteError.
 */
declare function callRoute<D extends RouteDef>(routes: readonly PartRoute[] | undefined, def: D, input?: Partial<RouteInput<D>> & {
    person?: Person | null;
}): Promise<RouteReply<D> extends Response ? BytesReply : RouteReply<D>>;
/** A feature's part for one workspace, as made (0417 §4): its routes, services, contributions, and how it closes. */
interface WorkspacePart {
    routes?: PartRoute[];
    /**
     * Services it provides to other features' parts for this workspace, each by a name under its feature's id
     * (`library.cite`) that its manifest provides (0403): what a feature whose manifest names it has from
     * `ctx.service(POINT)`, while both are on. Given as offers (0468), `[offer(POINT, service)]`; a map of names, as before
     * 0468, is taken until host-kit's next planned major (0434 §2).
     */
    services?: readonly Offer[] | {
        [name: string]: object;
    };
    /**
     * What it brings to points, made for this workspace (0417 §5): the core's own (`contribute(COMPILE_FOLDER, …)`,
     * `NEW_DOCUMENT`, `SEND_BACK`, `DRAFT_TEXT`, `RENDER_LINKS`, `OUTSIDE_LINKS`), sharing what the part keeps. Its
     * manifest names each point it contributes to (`uses`, 0403), or it is not asked.
     */
    contributes?: Contribution[];
    close?(): void | Promise<void>;
}

/**
 * A feature's host part (0417 §4), its type checked: it stamps nothing (0403), the manifest says its version. Where it
 * declares a `settings` schema, its parts' settings are typed from it.
 */
declare function defineHost<Settings = FeatureSettings>(feature: HostFeature<Settings>): HostFeature;

/**
 * A document's text (`from`'s) as another document (`to`) has it, and the files to make beside that one: those of the
 * first one's own that the text names, each under a name not taken there (one with the same bytes already there is used
 * as it is). Nothing is written: the files are given to `ctx.create`.
 * @since kuraa.host 6.13
 */
declare function broughtText(ctx: Pick<WorkspaceContext, 'list' | 'readBytes' | 'typeOf'>, text: string, from: string, to: string): Promise<{
    text: string;
    files: NewFile[];
}>;

/**
 * A folder compiled into one document to render (COMPILE_FOLDER,
 * 0126): its text, pandoc's Markdown; the workspace's folders where what it
 * refers to is found (its documents' images, say); and workspace files to put
 * beside it by a name its text gives them (a Word template, a cover: 0106).
 */
interface CompiledFolder {
    text: string;
    folders: string[];
    files: {
        name: string;
        path: string;
    }[];
    /**
     * Where each document begins in the book, by its path: the identifier of its
     * heading (0182), for links to it to go there. A document without one (no
     * heading of its own) is not linked to.
     */
    anchors?: {
        [path: string]: string;
    };
    /**
     * Its documents' comments asked for (0999: a Word book with comments): the core puts each document's in, as the
     * features in use give them (`DOCUMENT_COMMENTS`), each on its words in that document's part of the book (by its
     * anchor), where what renders it puts comments into the format. True: everyone's; `mine` (1.2): only those of the
     * person whose device this is.
     * @since kuraa.compile-folder 1.1
     */
    comments?: boolean | 'mine';
}
/** What a render is of, for links in it to be resolved (0182). */
interface RenderOf {
    /** The text rendered: a document's, or a book joined from several. */
    text: string;
    /** The document rendered, or null for a book. */
    path: string | null;
    /** Where each document begins in a book (CompiledFolder.anchors); none for a document. */
    anchors: {
        [path: string]: string;
    };
}

/**
 * The core's own points (0417 §5, 0418 §2): what the core asks of the features in use, each a point a feature
 * contributes to as to any other, its manifest naming it (`"uses": { "kuraa.compile-folder": "1.0" }`). A workspace
 * part's contributions are made for its workspace (`WorkspacePart.contributes`); `FOLDER_TEXT` and `COMMIT_LINE`, which
 * read nothing of one, are the feature's own (`HostFeature.contributes`). Where the core takes one answer (compiling a
 * folder, sending back, a draft's text, links in a render, a folder's text), the point is a slot (0417 §7): it asks the
 * feature chosen for it in Settings › Workspace, kept in the workspace (`.kuraa/features.json`'s `$slots`, the same for
 * everyone in it), or, none chosen or the chosen not in use, the first in use in the order components are listed (Kuraa's
 * own first). Where it asks all, each in turn.
 */
/**
 * A folder ('' the top level) joined into one document, to render it in a format (`html`, `docx`, `pdf`, `epub`), as
 * `request` asks (what that holds is the feature's to say: 0126). The core renders a folder (a path ending in `/`) by
 * asking the one that fills the slot (`compileFolder`), and keeps its outputs as for a document. A string says why
 * there is nothing to render.
 *
 * `request` null (1.3): as the folder's own settings have it, nobody asking anything of their own. `at` (1.3): the
 * workspace as it was at a version (a book published: 1159), to read in place of it as it is now.
 */
interface CompileFolder {
    compile(folder: string, request: Json, format: string, at?: FilesAt): Promise<CompiledFolder | string>;
}
/** The workspace's files as they were at a version: their paths, and one's text. @since kuraa.compile-folder 1.3 */
interface FilesAt {
    list(): Promise<string[]>;
    read(path: string): Promise<string | null>;
}
/** `kuraa.compile-folder` 1.x, a contribution point: a folder compiled (0126), by the one that fills the slot (`compileFolder`). */
declare const COMPILE_FOLDER: _kuraa_writer_feature_kit.ContributionPoint<CompileFolder>;
/**
 * Header fields for a document as it is made here, by its path and its text as it is to be written: asked of every
 * feature in use, in turn, for each new document made with a header (New file, an import, a split, a note copied in),
 * and set in it, so they are in its first version, in the commit that adds it, and no one else's change. A file made
 * without a header (a plain README) is not asked about. The first feature to give a field has it. Its id
 * (`kuraa-document-id`, 0182) is the core's to give (1000 M6): a feature's is passed over. Null for none. Asked while the host makes the file: quick, at once (not a promise), and never throwing (one
 * that throws is logged and taken as giving none).
 */
interface NewDocument {
    fields(path: string, text: string): {
        [field: string]: Json;
    } | null;
}
/** `kuraa.new-document` 1.x, a contribution point: fields for a new document's header, the first feature to give one having it. */
declare const NEW_DOCUMENT: _kuraa_writer_feature_kit.ContributionPoint<NewDocument>;
/**
 * A person's own file beside a document imported from another workspace (0415, step 3: their comments on the copy), as
 * it goes back to the document there: the text for their own file beside it there (null: none), or undefined to leave
 * that as it is. Asked of the feature whose companion it is (the slot's, `sendBack`, where more than one has it), in
 * the workspace the document is in; quick, and never throwing.
 */
interface SendBackTo {
    send(o: SendBack): string | null | undefined;
}
/** `kuraa.send-back` 1.x, a contribution point: what goes back to a document from its companion elsewhere (the slot, `sendBack`). */
declare const SEND_BACK: _kuraa_writer_feature_kit.ContributionPoint<SendBackTo>;
/**
 * Files moved into the workspace from another of the person's (0393, 0798): told to each feature in use here once they
 * are committed here, with the paths they arrived at and the workspace they came from (its key, the same on all its
 * devices, and its name), so that what of its own they need can follow them (coding: the codes their codings name).
 * Returns a sentence for the move's note (what it did), or null. One that throws or rejects is logged, and the move
 * stands.
 */
interface MovedIn {
    arrived(o: {
        paths: string[];
        from: {
            workspace: string;
            name: string;
        };
    }): Promise<string | null> | string | null;
}
/** `kuraa.moved-in` 1.x, a contribution point: files moved into the workspace from another of the person's (0798). */
declare const MOVED_IN: _kuraa_writer_feature_kit.ContributionPoint<MovedIn>;
/**
 * What a new document begins with before anything is typed in it (0211: its folder's template): a draft (0097, New
 * document, ＋), by its path, the file not made yet. Asked of the one that fills the slot (`draftText`) as its room
 * opens; null for none. The host begins the draft with that text, the fields features give a new document
 * (`NEW_DOCUMENT`) set in its header; it is still written only once something is typed in it. Never throwing (one that
 * throws or rejects is logged and taken as giving none). `by`: who makes it, where the host was told.
 */
interface DraftText {
    text(path: string, by?: DraftBy | null): Promise<string | DraftBegun | null> | string | DraftBegun | null;
}
/**
 * What a draft begins with where its text names files of its own (1143: its template's pictures): each by its place
 * beside the draft (in `filesFolderOf` its path), and the workspace file it is a copy of. The first is shown as the
 * second until the draft is written; then those its text still names are copied.
 * @since kuraa.draft-text 1.2
 */
interface DraftBegun {
    text: string;
    files: readonly {
        path: string;
        from: string;
    }[];
}
/**
 * Who makes a draft, as their page says: their name, and the day it is where they are (YYYY-MM-DD).
 * @since kuraa.draft-text 1.1
 */
interface DraftBy {
    name: string;
    date: string;
}
/** `kuraa.draft-text` 1.x, a contribution point: the text a new draft begins with. */
declare const DRAFT_TEXT: _kuraa_writer_feature_kit.ContributionPoint<DraftText>;
/**
 * Links of its own in what is about to be rendered (0182: `doc:` links), resolved: each by its address as written, to
 * a section of the book (`#` and its anchor) or to its words alone, and the text an autolink reads as. Asked of the
 * one that fills the slot (`renderLinks`).
 */
interface RenderLinks {
    resolve(of: RenderOf): Promise<ResolvedLinks> | ResolvedLinks;
}
/** `kuraa.render-links` 1.x, a contribution point: links of its own in what is rendered, resolved (0182; the slot, `renderLinks`). */
declare const RENDER_LINKS: _kuraa_writer_feature_kit.ContributionPoint<RenderLinks>;
/**
 * A document's comments as they are sent out with it (0999, after 0216: a book's documents' comments, in its Word
 * render), everyone's this device holds: each comment or highlight with something written, on its passage or the
 * whole document, with its replies, by whose own file it is in, by the name the workspace knows them by (`names`, by
 * identity ID; else the name written in it). By document, for the documents asked for; none for one with none. Asked
 * of every feature in use, in turn: what each gives is put in. `of` (1.1): only this person's, by identity ID.
 */
interface DocumentComments {
    comments(paths: readonly string[], names: {
        readonly [person: string]: string;
    }, of?: string): Promise<{
        [path: string]: SentComment[];
    }>;
}
/** `kuraa.document-comments` 1.x, a contribution point: documents' comments, for a book's render (0999) or a document's (1118). */
declare const DOCUMENT_COMMENTS: _kuraa_writer_feature_kit.ContributionPoint<DocumentComments>;
/**
 * `kuraa.outside-links` 1.x, a contribution point: its documents linked to something outside the workspace (0191: a note in a reference library), for the banner above
 * a linked document (`OutsideLinks`). Asked of every feature in use.
 */
declare const OUTSIDE_LINKS: _kuraa_writer_feature_kit.ContributionPoint<OutsideLinks>;
/**
 * Which file in a folder is the folder's own text (0147: a document with documents in it, as `chapter/index.md`), by
 * its name among `names` (what is directly in the folder); null for none. The core asks the one that fills the slot
 * (`folderText`, the same choice as the page's `shell.folder-text`), and gives it to every view and every host half (`folderText`), so a folder with text is
 * the same thing in the file tree, the corkboard and Compile.
 */
interface FolderText {
    of(folder: string, names: readonly string[]): string | null;
}
/** `kuraa.folder-text` 1.x, a contribution point and provider contract, passed on by `kuraa.host` (`folderText()`): which file in a folder is its text (0147; the slot, `folderText`). */
declare const FOLDER_TEXT: _kuraa_writer_feature_kit.ContributionPoint<FolderText>;
/**
 * A line for an automatic commit that changed one of its files (its companions, or a file by one of its `names`): "2
 * marks added"; null to say nothing (the core says what changed). Asked of the feature whose file it is; quick, and
 * never throwing.
 */
interface CommitLine {
    line(change: {
        path: string;
        before: string | null;
        after: string | null;
    }): string | null;
}
/** `kuraa.commit-line` 1.x, a contribution point: a line for an automatic commit that changed one of its files. */
declare const COMMIT_LINE: _kuraa_writer_feature_kit.ContributionPoint<CommitLine>;
/** A feature's documents linked to something outside the workspace (`OUTSIDE_LINKS`, 0191). */
interface OutsideLinks {
    statuses(): Promise<OutsideLinkView[]>;
    sync(): Promise<void>;
    unlink(path: string, by: Person | null): Promise<boolean>;
    /**
     * A link kept in step by another computer (`elsewhere`), kept in step by this one instead: whether it was one of its
     * own (false: not). Rejects, with words to show, where it cannot be (another person's link; the document and what
     * it is linked to differ, so nothing tells which side changed). Without it, its links are not taken over from the
     * banner.
     */
    takeOver?(path: string, by: Person | null): Promise<boolean>;
}
/** A person's own file beside an import, to go back to the document it was imported from (0415, step 3). */
interface SendBack {
    /** Whose file it is (their identity ID). */
    person: string;
    mine: string | null;
    there: string | null;
    from: string;
    document: string;
}
/** A link, and how it stands, as the banner above its document shows it (0191). */
interface OutsideLinkView {
    path: string;
    /** The header field naming what it is linked to. */
    field: string;
    /** Its source, as people know it: Zotero, reMarkable. */
    source: string;
    /**
     * What it is linked to, in the feature's own words (0329): the banner's few (`Linked to Zotero`, `Linked to your
     * reMarkable`), and in full on hovering (`A note in Zotero (My Library)`). How it is kept in step (both ways, or
     * read only here) the core says after it.
     */
    label: string;
    about: string;
    /** Its name, shown beside the banner's words where it has no page of the feature's (`shownAt`): a notebook's, where known. */
    name: string | null;
    /** Kept in step both ways (a note), or from there only (a notebook: read only here). */
    both: boolean;
    /** Who linked it, and whether it is the person this host serves. */
    by: {
        name: string;
        you: boolean;
    } | null;
    /** Whether this computer keeps it in step. */
    keptHere: boolean;
    /**
     * in-step: the same both sides; not-sent: the document holds what the source cannot (why), or may not write;
     * conflict: both changed the same part, to be resolved in the document; elsewhere: kept in step by another computer
     * (the linker's, or another of theirs); gone: not in the source as it is reached here; problem: the last try failed
     * (why); waiting: not yet tried; pinned: a copy as the source was at a time (`at`), never kept in step on its own,
     * and nothing to unlink (0415: a document imported from another workspace; feature 4.19 on).
     */
    state: 'in-step' | 'not-sent' | 'conflict' | 'elsewhere' | 'gone' | 'problem' | 'waiting' | 'pinned';
    why?: string[];
    at?: string;
    /**
     * Where it is, as a page of the feature's own (the Library's item a note is on), for the banner's link to it: the
     * page's id, what it is shown with, and the link's words; none where it has no such page.
     */
    shownAt?: {
        page: string;
        arg: Json;
        label: string;
    };
}

/**
 * A git site (0422, 0418's worked example; 1000 K9): somewhere a personal backup is kept, a place the core copies a
 * workspace's history to and brings it back from, for one person, at a git address. Every one is a git remote the core
 * syncs: the core does the copying (each save pushed, fetched and merged every few minutes and on Sync, never forced)
 * and judges what comes back as that person's own work (0115); the site says what people call it, how to get an address,
 * what it signs in there with, and may make a repository there. Contributed from the feature's definition
 * (`HostFeature.contributes`): data, and the maker. Its backups are the person's settings, by workspace, each of the
 * kind `<feature>.<id>`; it is offered where its feature is on for them (a person's feature, `"scope": "person"`).
 */
interface GitSite {
    /** Its id among its feature's git sites (`git`): lowercase words joined by dashes. */
    id: string;
    /** What people call it: 'Personal backup'. */
    label: string;
    /** A sentence on what it does. */
    description?: string;
    /** An example address, for the field it is added by. */
    placeholder?: string;
    /** How to get an address, and what anyone who can reach it can do. */
    help?: string;
    /**
     * What it signs in to an address's site with, one for each site (`perSite`): a token for an https address. Kept by
     * the core for the person (`online/<site>`, shared with their other computers where it `travels`) and given to each
     * fetch and push there; over SSH, the person's own key, on a computer of theirs.
     */
    credential?: CredentialDeclaration;
    /**
     * Make a repository for a workspace on a site, with the token kept for that site (0466): where the person ticks it
     * as they make a workspace, the core asks for one and keeps it as that workspace's backup. Absent: an address is
     * always given.
     * @since kuraa.git-sites 1.1
     */
    make?: RepositoryMaker;
}
/**
 * What makes a repository for a backup on a site (0466): a private, empty one, named after the workspace, in the account
 * the site's token reaches.
 * @since kuraa.git-sites 1.1
 */
interface RepositoryMaker {
    /** The sites it makes them on, as tokens are kept by (`github.com`): offered where a token for one is kept. */
    sites: string[];
    /** The hosts it reaches to make one (`api.github.com`): its `fetch` reaches them alone, over https. */
    hosts: string[];
    /** What is made, as the box offering it says (`'Back up to GitHub'`). */
    label: string;
    /**
     * Make one: its https address, to push to, and the id the site gave it (`id`, @since kuraa.git-sites 1.2): one
     * that stays the same while the repository is renamed or moved, kept with the backup so that `delete` may later find
     * that one and no other. A name taken is not an error: another is chosen (`notes-2`). Throws, in words for people,
     * where it could not be made (the token may not make repositories).
     */
    make(request: RepositoryMakeRequest, ctx: RepositoryMakeContext): Promise<{
        url: string;
        id?: string;
    }>;
    /**
     * Delete a repository it made (0544), found by the id `make` gave: only that one, and only where the site still says
     * it is the token's own, private, and shared with no one (no other person given access, no fork), else it throws,
     * saying why, and deletes nothing (one the site no longer shows the token too: gone already, or out of its
     * reach). Asked only where the person ticks it as they remove the backup; the core removes the backup once it is gone. Throws, in words for people, where it could not
     * be deleted (the token may not delete repositories).
     * @since kuraa.git-sites 1.2
     */
    delete?(request: RepositoryDeleteRequest, ctx: RepositoryMakeContext): Promise<void>;
}
/** @since kuraa.git-sites 1.2 */
interface RepositoryDeleteRequest {
    /** The id `make` gave the repository. */
    id: string;
    /** The backup's address, as kept: what people were shown. */
    url: string;
    /** The site it was made on, one of `sites`. */
    site: string;
    /** The token kept for that site, and the user name kept with it. */
    token: string;
    user: string;
}
/** @since kuraa.git-sites 1.1 */
interface RepositoryMakeRequest {
    /** The workspace's name, as people gave it ('My novel'): what the repository is named after. */
    name: string;
    /** The site it is made on, one of `sites`. */
    site: string;
    /** The token kept for that site, and the user name kept with it. */
    token: string;
    user: string;
}
/** @since kuraa.git-sites 1.1 */
interface RepositoryMakeContext {
    /**
     * The network, to the maker's `hosts` alone.
     * @may network
     */
    fetch(input: string | URL, init?: RequestInit): Promise<Response>;
    log(message: string): void;
}
/** `kuraa.git-sites` 1.x, a contribution point and provider contract, passed on by `kuraa.backups` (`now().kinds`): a git site a personal backup is kept on (0422, 1000 K9), contributed from its feature's definition. */
declare const GIT_SITES: _kuraa_writer_feature_kit.ContributionPoint<GitSite>;

/**
 * `kuraa.linked-documents` 1.x, a service point: the core's `linked-documents` service (0191, 0196 step 10): the workspace's Markdown documents whose header names a
 * link of one of `fields` (each by its name now or before 0207, `kuraa-` before it or not): each one's path, the field,
 * what it names, and its header's fields; each header read again only when its file changes.
 */
declare const LINKED_DOCUMENTS_SERVICE: _kuraa_writer_feature_kit.ServicePoint<LinkedDocumentsService>;
/** The core's `linked-documents` service (LINKED_DOCUMENTS_SERVICE). */
interface LinkedDocumentsService {
    find(fields: string[]): Promise<{
        path: string;
        field: string;
        value: string;
        fields: Record<string, unknown>;
    }[]>;
}
/**
 * `kuraa.workspace-index` 1.x, a service point: the core's `workspace-index` service (0196 §7, step 14): the shared index of the workspace, each document's title,
 * id, header fields, headings and links (out, each resolved to a workspace path or a document's id; and in), kept as
 * its text changes (its file's, or its room's where it is open), so that no component parses every document for
 * itself. Every document of a type with a title that this device holds, parsed by its own type.
 */
declare const WORKSPACE_INDEX_SERVICE: _kuraa_writer_feature_kit.ServicePoint<WorkspaceIndexService>;
/** A document as the workspace's index has it (WorkspaceIndexService). */
interface IndexedDocument {
    path: string;
    /** Its title, as its type reads it; null where it has none. */
    title: string | null;
    /** The id it carries (`kuraa-document-id`, 0182), a link to it naming it by that; null where it carries none. */
    id: string | null;
    /** Its header's fields, as its type reads them. */
    fields: {
        [field: string]: Json;
    };
    /** Its headings, in order: each one's level (1 the largest) and words. */
    headings: {
        level: number;
        text: string;
    }[];
    /** What it links to, each once: the address as written, and where it goes, a document by its id or a workspace path (null where neither: the web). */
    links: {
        href: string;
        id: string | null;
        path: string | null;
    }[];
    /** The workspace's files it shows, its pictures and what else is put in it as one is, by path, each once. Absent from an older core. @since kuraa.workspace-index 1.1 */
    shows?: string[];
}
/** The core's `workspace-index` service (WORKSPACE_INDEX_SERVICE). */
interface WorkspaceIndexService {
    /** Every document indexed, as it is now. */
    documents(): Promise<IndexedDocument[]>;
    /** One document as it is now; null where it is not one indexed. */
    document(path: string): Promise<IndexedDocument | null>;
    /** The documents that link to one: by its path, or by the id it carries. */
    linksTo(path: string): Promise<IndexedDocument[]>;
}
/**
 * `kuraa.rendered` 1.x, a service point: the core's `rendered` service (0427 §5): what the core renders, as a feature sends it on (to a
 * tablet: the Devices feature), and the workspace as such a file says where it came from. A workspace part's alone: a
 * person part has none (null).
 */
declare const RENDERED_SERVICE: _kuraa_writer_feature_kit.ServicePoint<RenderedService>;
/** Where a PDF Kuraa made says it came from, in its document information (`KuraaOrigin`, 0181). */
interface PdfOrigin {
    /** The workspace, by its first commit: the same in every copy of it, shared or not. */
    workspace: string;
    /** What it is called, for people reading the PDF's properties. */
    name: string;
    /** The document, or the folder compiled (ending in `/`, the top level `/`: 0093). */
    path: string;
    /** The commit it was rendered at (null: none yet). */
    commit: string | null;
    /** When it was asked for (ISO 8601), as when it is sent. */
    sent: string;
}
/** A document's latest render as a PDF, as `RenderedService.pdf` gives it. */
interface RenderedPdf {
    /** The PDF, as it was rendered. */
    pdf: Uint8Array;
    /** The document's title (its header's, else its file's name; a folder compiled, by its name), to name it elsewhere. */
    title: string;
    /** The workspace's name, for a folder of its own elsewhere. */
    workspace: string;
    /** Where it came from, to be written into it where it goes. */
    origin: PdfOrigin;
}
/** The core's `rendered` service (RENDERED_SERVICE). */
interface RenderedService {
    /**
     * The PDF a document is sent as (0242): its latest render as a PDF (a folder compiled: its path ending in `/`, the
     * top level `/`), as it was rendered, with its title, the workspace's name and its origin (`sent` now). Rejects, in
     * words, where there is none (not rendered as a PDF yet).
     */
    pdf(path: string): Promise<RenderedPdf>;
    /** This workspace as a PDF's origin names it (its first commit); null before anything is committed. */
    workspace(): Promise<string | null>;
}
/**
 * `kuraa.document-types` 1.x, a service point: the core's service of document types on the host (0426 H6; `kuraa.document-types` 1.0 since 0434 §5, apart from the
 * page's `kuraa.formats`): a document type by its id, as this host has it among its formats (the same copy the core
 * reads and writes documents with), for a part that reads or writes text in that type without importing the format
 * (references-zotero's notes, as Pandoc Markdown). Given to every part, a person part's too.
 */
declare const DOCUMENT_TYPES_SERVICE: _kuraa_writer_feature_kit.ServicePoint<DocumentTypesService>;
/** The core's service of document types on the host (DOCUMENT_TYPES_SERVICE). */
interface DocumentTypesService {
    /** The document type by its id (`pandoc-markdown`): its `schema`, `parse` and `serialize`; null where this host has none such. */
    type(id: string): DocumentType | null;
}
/**
 * `kuraa.workspaces` 1.x, a service point: the person's workspaces on this device (0629), the hub's, for a part that
 * works across them (the system's search). A person part's alone: a workspace part has none (null), and neither has a
 * host that is not its person's own (a server's, a server device's). Reading and writing go through the same checks as the
 * workspace's own host: its paths resolved within it, never through a link, what this device's person may change.
 */
declare const WORKSPACES_SERVICE: _kuraa_writer_feature_kit.ServicePoint<WorkspacesService>;
/** A workspace on this device, as `kuraa.workspaces` lists it. */
interface WorkspaceHere {
    /** Its id on this device's list: what the device's services open it by (`kuraa://open?workspace=…`). */
    id: string;
    /** What it is called here. */
    name: string;
    /**
     * Its keys, the same on all its devices (0415): its own ID where it has one, then `root-` and the start of its first
     * commit. None while it is not open here, or has nothing committed yet.
     */
    keys: string[];
    /** Whether it is open here now: only an open one's files are read or written. */
    open: boolean;
}
/** A document as `kuraa.workspaces` lists it: as the workspace's index has it, and what it was read as. */
interface WorkspaceDocument extends IndexedDocument {
    /** What it was last read as (its file's size and time, or its room's text): another once it has changed. */
    stamp: string;
}
/**
 * What happened to the person's workspaces on this device (`WorkspacesService.on`): one opened, closed (the app
 * closing, or it is opened again), renamed, or taken off the list; or the person left the device (`left`: signed out,
 * or another signed in), so that what a part gave the device's own services of theirs is taken out.
 */
type WorkspacesChange = {
    kind: 'opened' | 'closed' | 'removed';
    workspace: string;
} | {
    kind: 'renamed';
    workspace: string;
    name: string;
} | {
    kind: 'left';
};
/** The core's `workspaces` service (WORKSPACES_SERVICE). */
interface WorkspacesService {
    /** Every workspace on this device's list, open or not, in the list's order. */
    list(): Promise<WorkspaceHere[]>;
    /**
     * Told of each change, until the part closes; a `left` is waited for (a while at most) before the person's things on
     * the device are let go of. Returns how to stop.
     */
    on(fn: (change: WorkspacesChange) => void | Promise<void>): () => void;
    /**
     * The documents of an open workspace, as its index has them now (`kuraa.workspace-index`), each with its stamp.
     * Rejects, in words, for one not open here.
     * @may workspaces.read
     */
    documents(workspace: string): Promise<WorkspaceDocument[]>;
    /**
     * A file's text in an open workspace, as its own host's parts read it (`WorkspaceContext.read`): null for what is not
     * a file of text there. `live`: a document's as its room has it now, where it is open. Rejects for a workspace not
     * open here.
     * @may workspaces.read
     */
    read(workspace: string, path: string, o?: ReadOptions & {
        live?: boolean;
    }): Promise<string | null>;
    /**
     * A document's words in an open workspace, as its type reads them (its text without its markup, a paragraph a line),
     * as its room has it now where it is open; '' for one too large to read; null for what is not a document there.
     * Rejects for a workspace not open here.
     * @may workspaces.read
     */
    words(workspace: string, path: string): Promise<string | null>;
    /**
     * A file of an open workspace changed as its own host's parts change one (`WorkspaceContext.edit`): what this
     * device's person may change there, never the repository's nor the core's own files; committed there with `message`,
     * credited to `by`. Whether it changed.
     * @may workspaces.edit
     */
    edit(workspace: string, path: string, change: (text: string | null) => string | null, o: {
        message: string;
        by?: Person | null;
    }): Promise<boolean>;
}

/** host-kit's points, by id. */
declare const POINTS: Readonly<{
    readonly 'kuraa.host': "6.18";
    readonly 'kuraa.host.person': "1.1";
    readonly 'kuraa.server': "1.0";
    readonly 'server.web': "1.1";
    readonly 'server.requests': "1.0";
    readonly 'kuraa.host.credentials': "1.2";
    readonly 'kuraa.host.downloads': "1.3";
    readonly 'kuraa.linked-documents': "1.0";
    readonly 'kuraa.workspace-index': "1.1";
    readonly 'kuraa.runs': "1.0";
    readonly 'kuraa.rendered': "1.0";
    readonly 'kuraa.document-types': "1.0";
    readonly 'kuraa.workspaces': "1.0";
    readonly 'kuraa.compile-folder': "1.3";
    readonly 'kuraa.new-document': "1.0";
    readonly 'kuraa.send-back': "1.0";
    readonly 'kuraa.moved-in': "1.0";
    readonly 'kuraa.draft-text': "1.2";
    readonly 'kuraa.render-links': "1.0";
    readonly 'kuraa.document-comments': "1.1";
    readonly 'kuraa.outside-links': "1.0";
    readonly 'kuraa.folder-text': "1.0";
    readonly 'kuraa.commit-line': "1.0";
    readonly 'kuraa.git-sites': "1.2";
    readonly 'kuraa.notices': "1.2";
}>;
/**
 * The older majors of host-kit's points still served (0434 §2), each at its last minor (`{ 'shell.tabs': ['1.3'] }`), each
 * through its translations (src/translate/). A point's new major keeps its old declarations beside the new
 * (`SHELL_TABS` and `SHELL_TABS_2`), names the old major's last minor here, and ships its translation in the same merge.
 * `kuraa.host` 5.0: the context before its person part, credentials and downloads left it (0434 §5), the shape v0.24.0
 * shipped.
 */
declare const SERVED: Readonly<{
    readonly 'kuraa.host': readonly ["5.0"];
}>;

/** Every step of host-kit's translations: `kuraa.host` 5 → 6 (0434 §5, its person part, credentials and downloads split out). */
declare const TRANSLATIONS: readonly AnyTranslation[];

export { COMMIT_LINE, COMPILE_FOLDER, CREDENTIAL_NAME, DOCUMENT_COMMENTS, DOCUMENT_TYPES_SERVICE, DOWNLOAD_ID, DRAFT_TEXT, FOLDER_TEXT, GIT_SITES, HOST_PATTERN, KEPT_NAME, LINKED_DOCUMENTS_SERVICE, MOVED_IN, NEW_DOCUMENT, NOTICES, OUTSIDE_LINKS, POINTS, RENDERED_SERVICE, RENDER_LINKS, SEND_BACK, SERVED, SERVED_FILE, SERVER_PACES, SERVER_REQUEST_KIND, SERVER_WHO, SERVICE_NAME, TRANSLATIONS, WORKSPACES_SERVICE, WORKSPACE_BIBLIOGRAPHY, WORKSPACE_INDEX_SERVICE, broughtText, callRoute, commentMarks, defineHost, hostListed, route, serverRequest, serverRoute };
export type { BaseContext, BroughtExportStyle, CommitLine, CommitPerson, CompileFolder, CompiledFolder, ConvertedFile, CredentialAccount, CredentialContext, CredentialDeclaration, DataMessage, DeviceDataFile, DeviceDataShelf, DeviceWhose, DocumentComments, DocumentTypesService, Download, DownloadState, DraftBegun, DraftBy, DraftText, EditedDocument, FeatureCredential, FeatureEvent, FeatureEvents, FeatureHistory, FeatureNotifications, FeatureRoom, FileAt, FileChange, FilesAt, FolderText, GitSite, GivenCredential, GivenDownload, HistoryCommit, HostFeature, HostRoute, IndexedDocument, Kept, LinkedDocumentsService, MemoryLevel, MovedIn, NewDocument, NewFile, NoticeEvent, NoticeListener, NoticeWays, OtherWorkspaceFiles, OtherWorkspaceStyle, OtherWorkspaceStyleFiles, OtherWorkspaces, OutsideLinkView, OutsideLinks, PartRoute, PdfOrigin, PersonContext, PersonOffContext, PersonPart, PublishedData, ReadOptions, RenderLinks, RenderOf, RenderedPdf, RenderedService, RepositoryDeleteRequest, RepositoryMakeContext, RepositoryMakeRequest, RepositoryMaker, ResolvedLinks, RoomSeedInput, RoomWriteInput, Round, RoundOptions, RouteCall, SendBack, SendBackTo, Serial, ServerAsker, ServerContext, ServerPace, ServerPart, ServerRequest, ServerRequestCall, ServerRoute, ServerRouteCall, ServerRouteSaid, ServerWho, ShownNotification, WorkspaceContext, WorkspaceContext5, WorkspaceDocument, WorkspaceHere, WorkspaceIndexService, WorkspacePart, WorkspacesChange, WorkspacesService };
