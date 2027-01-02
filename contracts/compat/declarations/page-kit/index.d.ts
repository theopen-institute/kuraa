import { Node, Mark, Schema } from 'prosemirror-model';
import * as _kuraa_writer_feature_kit from '../feature-kit/index.js';
import { Json, ServicePoint, AnyTranslation, Anchor, ContributionPoint, Contributed, Person, FeatureStatus, FeatureSettings, RouteDef, InputOptional, RouteInput, RouteReply, Budget, Contribution, Offer, NotificationListed } from '../feature-kit/index.js';
export * from '../feature-kit/index.js';
export * from '../feature-kit/storage.js';
import { OpenDocumentHeader, ImageToAdd, FormatPage, DocumentType as DocumentType$1, HighlightLanguage, WorkspaceFiles } from '../format-kit/index.js';
export { FilePlaces, FileSelection, ImageToAdd, PageLayer, PassageMark } from '../format-kit/index.js';
import { EditorView, FormatEditor, ProseMirrorRoom } from '../prosemirror-kit/index.js';
import { PlatformServiceName, PlatformServices, PopupMenu } from '../platform-kit/index.js';
export { DeviceFacts, DeviceService, FileBytes, FolderPurpose, HapticNotice, HapticWeight, HapticsService, MenuBarItem, MenuBarMenu, MenuBarService, OpenService, PickService, PickedFile, Platform, PlatformFile, PlatformServiceName, PlatformServiceRef, PlatformServices, PopupMenu, PopupMenuItem, PopupMenuService, SaveService, ShareService, Shared, SpeechPlayer, SpeechReading, SpeechReadingEvent, SpeechService, SpellingService, SpokenPassage, SpeechService as SystemSpeech, SystemVoice } from '../platform-kit/index.js';
import { Theme } from '../theme-kit/index.js';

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
/** What installing or removing packages came to (0014). */
interface PackageResult {
    ok: boolean;
    /** What to tell the person. */
    message: string;
    /** The installer's output, for when something went wrong. */
    log: string;
    /** A fresh session is needed to use what changed (e.g. system libraries were added). */
    restart: boolean;
}
/** A package as a workspace has it (0014), as the run contract's package managers list it and the page shows it. */
interface PackageInfo {
    name: string;
    version: string;
    /** In the workspace's own library, or part of the environment (its image). */
    source: 'workspace' | 'environment';
}
/**
 * A format a document is rendered to, by its id: one of Kuraa's own ('html', 'docx', 'pdf', 'epub'), or one a renderer
 * describes (0196, step 9), its id its publisher's (`acme.slides`).
 */
type RenderFormat = string;
/** One piece of a chunk's output, in the order it was produced (the session keeps them, its model says so). */
type ChunkOutput = {
    type: 'text';
    text: string;
} | {
    type: 'message';
    text: string;
} | {
    type: 'warning';
    text: string;
} | {
    type: 'error';
    text: string;
} | {
    type: 'note';
    text: string;
} | {
    type: 'image';
    mime: string;
    data: string;
    width: number;
    height: number;
} | {
    type: 'table';
    columns: string[];
    types: string[];
    data: string[][];
    rownames: string[] | null;
    nrow: number;
    ncol: number;
};
/**
 * Which chunk a run belongs to. Chunks have no ids in the file, so a client
 * matches outputs to chunks by label, then by code, then by position.
 */
interface ChunkRef {
    /** The chunk's label, if it has one. */
    label: string | null;
    /** Position among the document's runnable chunks. */
    index: number;
    /** hashText of the chunk's code when it ran. */
    codeHash: string;
    /** Only part of the chunk ran (a line or a selection). */
    partial?: boolean;
    /**
     * The state a session reaches by running the document from the top down to this chunk, in order, from a fresh start
     * (0842): a hash of `from` and the chunk's code and the options that change what runs. Absent from older pages.
     * @since kuraa.run.engines 1.1
     */
    key?: string;
    /** The key of the chunk above it that the same engine runs; FRESH_STATE for the first (0842). @since kuraa.run.engines 1.1 */
    from?: string;
}
type RunState = 'queued' | 'running' | 'done' | 'failed' | 'interrupted' | 'cancelled';
/**
 * A chunk's run as a session remembers it. A session's steps, in the order they
 * ran, say what it holds: which version of which chunk it has run.
 */
interface RunStep {
    label: string | null;
    index: number;
    codeHash: string;
    /** The whole chunk ran, without an error. */
    complete: boolean;
}
/** What a run's outputs were computed from: what its session had run before it. */
interface RunBasis {
    /** The session it ran in. */
    session: string;
    steps: RunStep[];
    /**
     * The state its session held as it began (0842): FRESH_STATE, a chunk's key, or null where it held what no reading
     * of the document makes. Absent from older hosts. @since kuraa.run.engines 1.1
     */
    at?: string | null;
}
/**
 * What an output was made from (0081): the commit of each history its code could read, and the files it
 * could read that differed from them. Enough to put those files together again, as they were.
 */
interface MadeFrom {
    /** The workspace's own branch, at the commit it was on (null: none yet). */
    commit: string | null;
    /** Each space its code could read (0066), with the commit it was read at. */
    spaces: {
        id: string;
        commit: string;
    }[];
    /** Files its code could read that differed from those commits (edited, new or taken away): the first 50. */
    uncommitted: string[];
    /** How many more there were. */
    more?: number;
}
interface RunRecord {
    id: string;
    path: string;
    chunk: ChunkRef;
    /** The engine that ran it, by id (absent on runs from older hosts). */
    engine?: string;
    /** What its session had run before it (absent on runs that never started, or from older hosts). */
    basis?: RunBasis;
    /** What its code could read, as it ran (0081; absent on runs that never started, or from older hosts). */
    madeFrom?: MadeFrom;
    state: RunState;
    outputs: ChunkOutput[];
    by: {
        name: string;
        color: string;
    };
    /** The device (its key) that asked for it, where the one it ran on ran it for another (1159): whose person it is shown as by. */
    askedFrom?: string;
    /** The device of the workspace it ran on, when that is another device than the one showing it (0058). */
    device?: string;
    /** Waiting on the device that asked for it until `device`, which would run it, is online (0368). */
    waiting?: boolean;
    queuedAt: string;
    finishedAt: string | null;
    ms: number | null;
}
type RunSessionState = 'none' | 'starting' | 'ready' | 'busy' | 'stopped' | 'failed';
/** A document's session with an engine (R, say), in an environment (a container, say): the host's run-messages.ts's. */
interface RunSessionInfo {
    path: string;
    engine: string | null;
    environment: string | null;
    state: RunSessionState;
    /** Progress while starting, why it failed or stopped, or a description once ready (the R version). */
    message: string | null;
    /** The live session, if there is one. */
    id: string | null;
    /** What the live session has run, in order: none without one. */
    steps: RunStep[];
    /**
     * The state it holds (0842): `fresh`, a chunk's key, or null where it holds what no reading of the document makes (or
     * there is none). Absent from older hosts.
     */
    at?: string | null;
    /** The states its engine keeps, by key (0842), and whether it keeps any at all (`keeps`). Absent from older hosts. */
    kept?: string[];
    keeps?: boolean;
}
/** A chunk to run: its document, its engine and code, its header's language, where it is, and who asks. */
interface RunRequest {
    path: string;
    engine: string;
    code: string;
    header: string;
    chunk: ChunkRef;
    by: {
        name: string;
        email: string;
        color: string;
    };
}
/** A document's runs as the page loads them. */
interface DocumentRuns {
    runs: RunRecord[];
    /** Runs waiting their turn. */
    pending: RunRecord[];
    session: RunSessionInfo;
    /** The runs this host asked other devices for (0368): the page's to stop, though it was loaded since. */
    asked?: string[];
}
/** What this host runs, for the page. */
interface RunInfo {
    enabled: boolean;
    engines: {
        id: string;
        label: string;
        handles: string[];
        packages: boolean;
    }[];
    /** Whether people may install packages here. */
    allowInstalls: boolean;
    /** Where this workspace's code runs, and whether that is available. */
    environment: {
        id: string;
        label: string;
        sandboxed: boolean;
        available: boolean;
        message: string;
    } | null;
    /** Where code cannot run here: which other device of the workspace could (0368), in words. */
    elsewhere?: string;
    /**
     * The devices that would run code for this one (0368), the first to be asked first: what they run, and whether they
     * are online. A chunk none here runs is sent to them.
     */
    runsFor?: {
        device: string;
        online: boolean;
        engines: {
            id: string;
            label: string;
            handles: string[];
        }[];
    }[];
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
    header?: DocumentHeader$1;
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
interface DocumentHeader$1 extends DocumentHeaderFields {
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

/**
 * A stable short hash (FNV-1a, 32 bit) usable in any runtime: to name a chunk's
 * code. Two texts may share one, so it never decides whether a file changed (the
 * host compares git blob ids for that).
 */
declare function hashText(text: string): string;

/** `kuraa.backups` 1.x, a service point of the core's, always given: your personal backups of the open workspace (0422). @since kuraa.backups 1.0 */
declare const KURAA_BACKUPS: CoreServicePoint<BackupService>;
/**
 * Your personal backups of the open workspace (0422, `kuraa.backups` 1.0): kept in your settings, so on each of your
 * computers, and copied to by the core, which fetches, merges and pushes. A panel lists them, adds and removes them;
 * the kinds offered are those contributed to the core's point (host-kit's `GIT_SITES`, `kuraa.git-sites`: the git sites) by the features on for you. Adding and
 * removing are refused, saying why, where this host keeps no settings of yours (`canManage`).
 */
interface BackupService {
    /** As last read; null before it is, or while the host does not answer. */
    now(): Backups | null;
    /** Told each time they change, and read again every few seconds while anyone listens. Returns how to stop. */
    onChange(fn: (backups: Backups | null) => void): () => void;
    /** One added, of a kind (`BackupKindView.key`), at an address: kept for this workspace in your settings. */
    add(kind: string, address: string): Promise<Backups>;
    /**
     * One removed, by its name: from your settings, so from each of your computers; what is there stays. With
     * `repository` (@since kuraa.backups 1.1, 0544), where it is one Kuraa made (`BackupView.made`), that repository is
     * deleted on its site first: refused, saying why, and nothing removed, where it could not be.
     */
    remove(name: string, options?: {
        repository?: boolean;
    }): Promise<Backups>;
    /**
     * The core's row for the credential a backup signs in with (its kind's, for its address's site: a token), drawn in
     * the element; nothing where it signs in with none. What is typed there goes to the core alone. Returns how to stop.
     */
    mountCredential(element: HTMLElement, name: string): () => void;
}
/** Your backups of the open workspace, and the kinds offered (`BackupService`). */
interface Backups {
    /** This host keeps your settings, and so your backups: they may be added and removed here. */
    canManage: boolean;
    kinds: BackupKindView[];
    backups: BackupView[];
}
/** A kind of backup offered (a git site, contributed to `GIT_SITES`), as a panel shows it. */
interface BackupKindView {
    /** `<feature>.<id>`: `sync-git.git`. */
    key: string;
    label: string;
    description: string;
    placeholder: string;
    help: string;
    /** It signs in with a credential (`GitSite.credential`). */
    credential?: boolean;
}
/** One backup of the open workspace, and how it stands. */
interface BackupView {
    /** Its name among the workspace's backups. */
    name: string;
    /** Its kind's key, and what people call it. */
    kind: string;
    label: string;
    /** Where, with no password in it. */
    url: string;
    /** When this device and it last had the same work (ISO), if they have. */
    lastSync: string | null;
    /** Why the last sync with it did not go through, if it did not. */
    error: string | null;
    /**
     * What kind of error that is, as the host tells it (0325: `remote-auth`, `remote-unreachable`, `remote-missing` …),
     * where it is one the page has words for: given with the error to `ctx.explain`, said in those words.
     */
    errorKind?: string;
    /** Syncing with it now. */
    busy: boolean;
    /** Saves here it does not have yet, as far as this device knows; null if unknown. */
    pending?: number | null;
    /**
     * Its repository was made by Kuraa, as the workspace was (0466), and may be deleted with it (0544): the site it is on
     * (`github.com`). Absent for one whose address was given, one made before Kuraa kept which it made, and one whose kind
     * cannot delete.
     * @since kuraa.backups 1.1
     */
    made?: {
        site: string;
    };
    /**
     * Where what is sent to it goes instead, with no password in it: the repository's git settings, or this computer's,
     * rewrite its address (`url.<x>.insteadOf`). Absent where it goes where it says.
     * @since kuraa.backups 1.2
     */
    goesTo?: string;
}

/** `kuraa.code` 2.x, a service point of the core's, always given: the open document's code session: `ctx.service(KURAA_CODE_2)`. */
declare const KURAA_CODE_2: CoreServicePoint<CodeService2>;
/**
 * The open document's code session (0011, 0092), where its type runs code: the session on the host that runs its chunks,
 * as this client follows it. A document's session by its path, and its runner, are Running code's (`code.runner`).
 */
interface CodeService2 {
    /** The open document's session, or null (none open, or its type runs no code). */
    session(): CodeSession | null;
    /** Be told when the open document's session is another (a document opened, closed). Returns how to stop. */
    onSession(fn: () => void): () => void;
}
/**
 * The keys that run a code chunk where a component draws it (`code.runner`), as key bindings write them:
 * the chunk, and the line or selection in it (as RStudio's). The core handles them, in the chunk's code.
 */
declare const CODE_RUN_KEYS: {
    readonly chunk: "Mod-Shift-Enter";
    readonly line: "Mod-Enter";
};
interface CodeSession {
    /** How it stands now (read anew when onChange says). */
    status(): CodeSessionStatus;
    /** Be told when how it stands changes. Returns how to stop. */
    onChange(fn: () => void): () => void;
    /** Run every chunk, top to bottom. */
    runAll(): Promise<void>;
    /**
     * Run the chunks whose output is not up to date (0842), from the first such to the last, each from the nearest state
     * the session holds or keeps.
     */
    runOutOfDate?(): Promise<void>;
    /** Interrupt, and drop queued runs. */
    interrupt(): Promise<unknown>;
    /** A fresh session: everything defined so far is gone. */
    restart(): Promise<unknown>;
    /** The workspace's packages for an engine (0014). */
    listPackages(engine: string): Promise<PackageInfo[]>;
    installPackages(engine: string, refs: string[]): Promise<PackageResult>;
    removePackages(engine: string, names: string[]): Promise<PackageResult>;
}
interface CodeSessionStatus {
    /** The language, as people call it: 'R'. */
    engine: string;
    /** The session's state: 'none', 'starting', 'ready', 'busy', 'stopped', 'failed'. */
    state: string;
    /** What it says as it starts, if anything. */
    message: string | null;
    /** Where code runs (0019), if the host says. */
    environment: {
        label: string;
        sandboxed: boolean;
        available: boolean;
        message?: string;
    } | null;
    /** Why code cannot run now (Podman missing, say), or null. */
    unavailable: string | null;
    /** Something is running or queued. */
    busy: boolean;
    /** How many chunks this host runs have an output that is not up to date, or none (0842). */
    outOfDate?: number;
    /** The document has chunks this host can run. */
    runnable: boolean;
    /** The engine whose packages the workspace keeps (null: none). */
    packageEngine: string | null;
    /** The engines, by id and label. */
    engines: {
        id: string;
        label: string;
    }[];
    /** Whether people may install packages here (the host's choice). */
    allowInstalls: boolean;
    /** The latest the host said of packages being changed: for an engine, what it says, and when. */
    packageNews: {
        engine: string;
        message: string;
        at: number;
    } | null;
}

/** `kuraa.documents` 1.x, a service point of the core's, always given: documents, whether open or not (0096). @since kuraa.documents 1.0 */
declare const KURAA_DOCUMENTS: CoreServicePoint<DocumentService>;
/** Documents, whether open or not (0096). */
interface DocumentService {
    /**
     * Set fields of a document's header (its front matter), as one change;
     * undefined, null or '' takes one away; the rest of it, comments and all, as
     * it is. Where it is open, everyone in it sees the change at once.
     */
    setHeader(path: string, fields: {
        [key: string]: unknown;
    }): Promise<void>;
    /**
     * A document's versions, newest first, renames followed (0210: when it was made
     * and last changed, and by whom), as its history has them.
     */
    history(path: string): Promise<DocumentVersion[]>;
    /**
     * Keep the document as it is now as a version of its own, by name (its commit's message), as you: what is not yet
     * written is written first.
     */
    saveVersion(path: string, name: string): Promise<void>;
    /**
     * Be told when the workspace's history may have a version more (a save, a version saved by name, a merge, a restore),
     * to ask `history` again. Returns how to stop.
     */
    onHistory(fn: () => void): () => void;
}
/** A version of a document, in its history (DocumentService.history). */
interface DocumentVersion {
    /** Its commit. */
    id: string;
    /** When it was made, ISO 8601. */
    date: string;
    /** Who made it, and those it names as co-authors. */
    author: {
        name: string;
        email: string;
    };
    coAuthors: {
        name: string;
        email: string;
    }[];
    /** The document's path then, where a rename since has moved it. */
    path: string;
    /** A save the host made on its own, a merge, any other commit (a named version), or changes not kept. */
    kind: 'autosave' | 'merge' | 'commit' | 'not-kept';
    /**
     * Its message's first line: a named version's name; a save's says what parts it changed and whose they were ("Edit
     * Notes: Methods, Results (Ada)").
     */
    subject: string;
    /**
     * The parts of the document a save the host made on its own changed (`kind` `autosave`), by their headings, in order:
     * as its message says them, read by the core, which wrote it (1000 K10); none said beyond the first few. Absent for
     * any other kind.
     * @since kuraa.documents 1.1
     */
    parts?: string[];
}

/** `kuraa.publications` 1.x, a service point of the core's, always given: a document's pages published (0268, 0328). @since kuraa.publications 1.0 */
declare const KURAA_PUBLICATIONS: CoreServicePoint<PublicationService>;
/**
 * A document's pages published (0268), for anyone with a link, served by the workspace's servers with a web address
 * (0328: the Publish dialog a feature's, @kuraa-writer/publish). Who may publish, and the signed change to the workspace's
 * policy that publishing is, stay the core's: each call is refused, saying why, where this person may not.
 */
interface PublicationService {
    /** Whether pages can be published from this workspace: it is shared through a server (else the Publish dialog is not offered). */
    offered(): boolean;
    /** A document's pages published, and whether this person may publish it, or why not. */
    list(path: string): Promise<Publications>;
    /**
     * Publish it: a page made from the commit that holds it as it is now (what is being typed committed first); with
     * `update`, a page of it already published shown as it is now instead, at the same link.
     */
    publish(path: string, update?: string): Promise<Publications>;
    /** Take a page away, for good: its link shows nothing from now on. */
    unpublish(path: string, id: string): Promise<Publications>;
}
/** A document's pages published (PublicationService.list), as its Publish dialog shows them. */
interface Publications {
    path: string;
    /** Whether this person may publish it (and update or unpublish its pages); else why not. */
    may: boolean;
    why: string | null;
    /** It is in a space (0066): read by some people in the workspace, not all, while anyone with the link reads its page. */
    inSpace: boolean;
    /** The web sides of the workspace's servers, where its pages are (`https://<domain>`): none, nothing is served. */
    servers: string[];
    pages: PublishedPage[];
}
/** One page of a document published (0268). */
interface PublishedPage {
    id: string;
    /** The commit it shows, and when that was made (ms since 1970). */
    version: string;
    at: number | null;
    /** Who last published it (their name here, or 'you'), and whether that was this person. */
    by: string;
    mine: boolean;
    /** Its link on each of the workspace's servers. */
    links: string[];
    /** Versions of the file saved since (counted to 100), and whether its text is other now. */
    changes: number;
    changed: boolean;
}

/** `kuraa.renders` 1.x, a service point of the core's, always given: a document's renders (0089); 1.1 your name in them (0484). @since kuraa.renders 1.0 */
declare const KURAA_RENDERS: CoreServicePoint<RenderService>;

/** A format as people see it and as its output is named (0196, step 9). */
interface RenderFormatInfo {
    id: RenderFormat;
    /** What people call it: 'Word', 'Slides'. */
    label: string;
    /** Its output's file extension, with the dot: '.docx'. */
    extension: string;
    /** Its output's media type. */
    mediaType: string;
}
/** A document's latest render in one format. */
interface RenderState {
    path: string;
    format: RenderFormat;
    state: 'rendering' | 'done' | 'failed';
    message: string;
    progress: string | null;
    log: string;
    by: string | null;
    startedAt: string;
    finishedAt: string | null;
    /** The latest output, and what it was made from (0081): the files that differed from the commit, and how many more. */
    output: {
        at: string;
        size: number;
        madeFrom?: {
            uncommitted: readonly unknown[];
            more?: number;
        };
    } | null;
    /** A tool the document needs that this computer lacks, and people may download. */
    needs?: {
        tool: string;
        label: string;
        downloadBytes: number;
    } | null;
}
interface RenderInfo {
    /** Formats the document can be rendered to here, Kuraa's own first; none if it cannot be. */
    formats: RenderFormat[];
    /** Each of them as people see it and as its output is named (0196, step 9). */
    described: RenderFormatInfo[];
    /** Why it cannot be rendered now, if it cannot. */
    unavailable: string | null;
    renders: RenderState[];
}
/** Rendering documents (0041), and what their outputs were made from (0081). */
interface RenderService {
    /** A document's renders, or a folder's (its path ending in `/`, the top level `/`: 0093): what it can be rendered to, and how its latest ones stand. */
    info(path: string): Promise<RenderInfo>;
    /**
     * Render a document (as you, for the record); a render that cannot start says
     * why, as a failed one. A folder (its path ending in `/`, the top level `/`)
     * is joined into one document by the feature that compiles folders (0093,
     * 0126: its COMPILE_FOLDER), as `compile` asks: what that holds
     * is that feature's to say. A document's Word render may put in comments, as
     * Word's own, each on the words it quotes (0216: `o.comments`): those given, or those the workspace holds on it,
     * everyone's or only yours (1118; from `kuraa.renders` 1.2).
     */
    render(path: string, format: RenderFormat, compile?: Json, o?: {
        comments?: SentComment[] | 'everyone' | 'mine';
    }): Promise<RenderState>;
    /** A document's latest output in a format. */
    output(path: string, format: RenderFormat): Promise<Blob>;
    /** The files a document's latest output was made from, as they were, in a zip (0081). */
    madeFrom(path: string, format: RenderFormat): Promise<Blob>;
    /**
     * Your name as the author of the files you export (0458), which a panel that exports shows and changes (0484): the
     * core puts it in each render it asks for while it is on.
     * @since kuraa.renders 1.1
     */
    nameInFiles: NameInFiles;
}
/**
 * Whether your name is put in the files you export as their author, where the document names none (0458): one of your
 * settings, kept in step among your computers, on unless you turned it off. @since kuraa.renders 1.1
 */
interface NameInFiles {
    /** Whether it is put in now. */
    on(): boolean;
    /** Put it in, or not, from now on (on your other computers too). */
    set(on: boolean): void;
    /** Be told when it changes, here or from another of your computers. Returns how to stop. */
    onChange(fn: () => void): () => void;
}

/** `kuraa.running` 1.x, a service point of the core's, always given: running a document's code. @since kuraa.running 1.0 */
declare const KURAA_RUNNING: CoreServicePoint<RunningService>;
/**
 * The word a document's room carries what the host's run broker says of its runs on (`Room.onWord`): the runs service's
 * name (run-kit's RUNS_SERVICE), each word a RunsWord.
 * @since kuraa.running 1.0
 */
declare const RUNS_WORD = "kuraa.runs";
/** What the host's run broker says in a document's room (`RUNS_WORD`). @since kuraa.running 1.0 */
type RunsWord = 
/** A run of the room's document, new or changed (`cancelled`: gone). */
{
    type: 'run';
    run: RunRecord;
}
/** These runs are gone: cleared here, or on another device of the workspace. */
 | {
    type: 'runs-removed';
    path: string;
    ids: string[];
}
/** The document's session changed. */
 | {
    type: 'run-session';
    session: DocumentRuns['session'];
}
/** A workspace's packages changed (installed, removed, restored): for an engine, what it says. */
 | {
    type: 'packages';
    engine: string;
    message: string;
};
/**
 * Running a document's code (1000 M2): what the open workspace's host runs, and its routes. Each call is the open
 * workspace's, and rejects as the page's own calls do (the host refusing a run says why). Who asks is you: the core
 * names you in what it asks.
 * @since kuraa.running 1.0
 */
interface RunningService {
    /**
     * What the open workspace's host runs and where (0368): its engines, where it runs them and whether that is available,
     * the devices that would run code for this one. Nothing runs (`enabled` false, no `runsFor`) until the host has said.
     */
    info(): RunInfo;
    /** Be told when what the host runs, or where, changed. Returns how to stop. */
    onInfo(fn: () => void): () => void;
    /** A document's runs as the host keeps them, those waiting, its session, and the runs this device asked others for. */
    runs(path: string): Promise<DocumentRuns>;
    /** The files a run's output was made from, as they were, in a zip (0081); refused where it does not say. @since kuraa.running 1.1 */
    madeFrom(path: string, run: string): Promise<Blob>;
    /** Run a chunk (or part of it): here, or on a device that runs code for this one (0368). The run as it is queued. */
    run(request: Omit<RunRequest, 'by'>): Promise<RunRecord>;
    /** Stop what runs for a document, here and on the devices asked to run it; drop what waits. */
    interrupt(path: string): Promise<unknown>;
    /** Start the document's session again, fresh. */
    restart(path: string): Promise<unknown>;
    /** Clear a document's outputs, for everyone: a chunk's, or (none said) every chunk's. */
    clear(path: string, chunk?: ChunkRef): Promise<unknown>;
    /** The workspace's packages for an engine (0014). */
    packages(engine: string): Promise<PackageInfo[]>;
    /** Install packages for an engine. */
    install(engine: string, refs: string[]): Promise<PackageResult>;
    /** Remove packages for an engine. */
    remove(engine: string, names: string[]): Promise<PackageResult>;
}

/** `kuraa.tools` 1.x, a service point of the core's, always given: the tools a render needs (0045). @since kuraa.tools 1.0 */
declare const KURAA_TOOLS: CoreServicePoint<ToolService>;
/** A tool (TeX, say) as far as a component follows it (0045). */
interface ToolState {
    id: string;
    label: string;
    state: 'absent' | 'downloading' | 'ready' | 'adding' | 'removing';
    progress: string | null;
    error: string | null;
}
/** The tools this computer has or may download (0045). */
interface ToolService {
    list(): Promise<{
        tools: ToolState[];
    }>;
    /** Download a tool; follow it with list(). */
    download(id: string): Promise<void>;
    /** Be told when the host says a tool changed (downloaded, removed). Returns how to stop. */
    onChanged(fn: () => void): () => void;
}

/** A service point of the core's that the page always gives. @since kuraa.page 6.0 */
type CoreServicePoint<T extends object> = ServicePoint<T> & {
    readonly always: true;
};
/**
 * The host's own services offered to components (0089, 0091), each a group of
 * the core's calls: what a component may ask of the host besides its own
 * routes. A feature's manifest names which it uses (`kuraa.renders`, 0403);
 * one it does not name is not given it (using it throws, saying so). Each call
 * rejects as the client's own calls do.
 */
interface CoreHost {
    renders: RenderService;
    tools: ToolService;
    code: CodeService2;
    /** What the open workspace's host runs, and its routes for running code (1000 M2). @since kuraa.running 1.0 */
    running: RunningService;
    documents: DocumentService;
    /** A document's pages published (0268, 0328). */
    publications: PublicationService;
    /** Your personal backups of the open workspace (0422). */
    backups: BackupService;
}
/** A service of the host's (CoreHost), by name. */
type CoreService = keyof CoreHost;

/** `kuraa.sync-state` 1.x, a service point of the core's, always given: the sync state's service, the core's. @since kuraa.sync-state 1.0 */
declare const KURAA_SYNC_STATE: CoreServicePoint<SyncStateService>;
/** How one stands, in a word. @since kuraa.sync-state 1.0 */
type SyncLevel = 'up-to-date' | 'behind' | 'failing';
/**
 * Why one is behind or failing. @since kuraa.sync-state 1.0
 *
 * - `sending`: an online copy lacks saves on their way (`pending`), or is syncing now;
 * - `error`: an online copy's last sync failed (`detail`, its error's first line): `behind` while a failure that may
 *   pass is tried again, since `since` (0782), `failing` once it lasts or where someone must act;
 * - `away`: a device not connected now;
 * - `lacks-yours`: a server, connected, that has not taken in this device's latest work (since `since`);
 * - `newer-kuraa`, `older-kuraa`: a device on a Kuraa that does not sync with this one until one is updated;
 * - `full`: a server whose disk is nearly full, taking in no work.
 */
type SyncReason = 'sending' | 'error' | 'away' | 'lacks-yours' | 'newer-kuraa' | 'older-kuraa' | 'full';
/** How one other device or online copy stands. @since kuraa.sync-state 1.0 */
interface SyncStanding {
    /** A device of the workspace's, or an online copy (a backup). */
    kind: 'device' | 'online';
    /** Its own: a device's key; an online copy's sync and name (`sync:name`). */
    id: string;
    /** Its name: a device's, an online copy's. */
    name: string;
    /** Whose device it is, by name; null for a server's or none known. */
    person?: string | null;
    level: SyncLevel;
    /** Why, where it is not up to date. */
    why?: {
        reason: SyncReason;
        detail?: string;
    };
    /** Since when it has been so (ms since 1970), where known: behind since, last connected. */
    since?: number;
    /** A device: whether it is a server's (always on), and whether it is connected now. */
    server?: boolean;
    connected?: boolean;
    /** An online copy: the saves here it lacks, as far as this device knows. */
    pending?: number;
}
/** How the open workspace syncs, as facts. @since kuraa.sync-state 1.0 */
interface SyncState {
    /** This device was removed from the workspace, and syncs no more. */
    removed: boolean;
    /** This computer is offline: nothing reaches the others until it is back. */
    offline: boolean;
    /** Since when no other device has been connected here (ms since 1970); null while one is, or there are none. */
    noContactSince: number | null;
    /**
     * Since when some work shared with this device's person has waited here for its key (ms since 1970): sealed while this
     * device was away, its key passed on only by another reader's device. Null or absent where none waits.
     * @since kuraa.sync-state 1.1
     */
    keyAwaitedSince?: number | null;
    /**
     * Work from other devices held back here for part of the workspace's policy this device lacks: whose (the device's
     * name), on what (a branch's name, or `space`), and since when it has waited while some device was connected to ask
     * (ms since 1970; null, none asked yet). Absent or empty where none waits.
     * @since kuraa.sync-state 1.2
     */
    policyWaits?: {
        what: string;
        from: string;
        since: number | null;
    }[];
    /**
     * This device waits for its person's own key, which opens what is sealed for them: another device of theirs, on once,
     * or their recovery key gives it. Absent where it does not wait.
     * @since kuraa.sync-state 1.3
     */
    ownKeyAwaited?: boolean;
    /**
     * This device's person's own key is still to be named by their identity (after an update, or after a device of theirs
     * was removed): `here`, where this device keeps the identity and names it once they confirm it is them; `elsewhere`,
     * where another device or a server does. Absent where it is named.
     * @since kuraa.sync-state 1.4
     */
    ownKeyOwed?: 'here' | 'elsewhere' | 'server';
    /** Each other device and online copy. */
    standings: SyncStanding[];
}
/** The service (`kuraa.sync-state` 1.0): how the open workspace syncs now, and being told as it changes. @since kuraa.sync-state 1.0 */
interface SyncStateService {
    /** As last read; null before it is, or while the host does not answer. */
    now(): SyncState | null;
    /** Told each time it changes (another workspace opened: null, then its own). Returns how to stop. */
    onChange(fn: (state: SyncState | null) => void): () => void;
}

/** page-kit's points, by id. */
declare const POINTS: Readonly<{
    readonly 'kuraa.page': "6.2";
    readonly 'kuraa.page.files': "1.13";
    readonly 'kuraa.page.window': "1.5";
    readonly 'kuraa.drag': "1.2";
    readonly 'shell.surfaces': "2.10";
    readonly 'editor.footer': "1.0";
    readonly 'shown.places': "1.1";
    readonly 'shown.view': "1.5";
    readonly 'kuraa.file-marks': "1.1";
    readonly 'shell.menus': "2.5";
    readonly 'shell.settings': "1.3";
    readonly 'shell.tabs': "2.7";
    readonly 'shell.document-surface': "1.1";
    readonly 'shell.views': "1.6";
    readonly 'shell.popup-menus': "1.0";
    readonly 'shell.citing': "1.0";
    readonly 'shell.search': "1.2";
    readonly 'shell.open-link': "1.0";
    readonly 'shell.folder-text': "1.0";
    readonly 'shell.new-document': "1.0";
    readonly 'shell.theme-editor': "1.3";
    readonly 'shell.notifications': "1.0";
    readonly 'kuraa.documents': "1.1";
    readonly 'kuraa.renders': "1.2";
    readonly 'kuraa.tools': "1.0";
    readonly 'kuraa.code': "2.0";
    readonly 'kuraa.running': "1.1";
    readonly 'kuraa.publications': "1.0";
    readonly 'kuraa.sync-state': "1.4";
    readonly 'kuraa.rooms': "2.2";
    readonly 'kuraa.formats': "2.1";
    readonly 'kuraa.blocks': "1.2";
    readonly 'kuraa.backups': "1.2";
    readonly 'kuraa.page.notifications': "1.2";
}>;
/**
 * The older majors of page-kit's points still served (0434 §2), each at its last minor (`{ 'shell.tabs': ['1.3'] }`), each
 * through its translations (src/translate/). A point's new major keeps its old declarations beside the new
 * (`SHELL_TABS` and `SHELL_TABS_2`), names the old major's last minor here, and ships its translation in the same merge.
 *
 * `kuraa.page` 5.0: the context before `ctx.drag`, `ctx.files` and `ctx.window` left it (0434 §5), the shape v0.24.0
 * shipped; `kuraa.rooms` 1.0 and `kuraa.formats` 1.1, before their ProseMirror members left them (0434 §6); `kuraa.code`
 * 1.2, before a document's runner left it for Running code's `code.runner` (1000 M2).
 *
 * `shell.tabs` 1.0: a folder's view, a page and a document's surface through the one point, before the surface was
 * split out into `shell.document-surface` (0434 §5); a document tab contributed to it is read as a surface
 * (src/translate/shell-tabs-1.ts).
 *
 * `shell.surfaces` 1.2 and `shell.menus` 1.0: before the editor's views (a surface's frame's, the open document's beside
 * it, the ⋯ menu's) left them for `kuraa.prosemirror` (0434 §5); a contribution to either read as before, its manifest
 * taken to name `kuraa.prosemirror` 1.2 (src/translate/shell-surfaces-1.ts, shell-menus-1.ts).
 *
 * `shell.providers` 1.0 is retired (0434 §5): offered no more (not in POINTS), its six slots each a point of its own,
 * served for a component built against it, whose contribution is read as one to each point it gives to (its
 * retirement, src/translate/shell-providers-1.ts).
 */
declare const SERVED: Readonly<{
    readonly 'kuraa.page': readonly ["5.0"];
    readonly 'kuraa.rooms': readonly ["1.0"];
    readonly 'kuraa.formats': readonly ["1.1"];
    readonly 'kuraa.code': readonly ["1.2"];
    readonly 'shell.providers': readonly ["1.0"];
    readonly 'shell.tabs': readonly ["1.0"];
    readonly 'shell.surfaces': readonly ["1.2"];
    readonly 'shell.menus': readonly ["1.0"];
}>;

/**
 * Every step of page-kit's translations: `kuraa.page` 5 → 6 (0434 §5: `kuraa.drag`, `kuraa.page.files` and
 * `kuraa.page.window` split out), `kuraa.rooms` 1 → 2 and `kuraa.formats` 1 → 2 (0434 §6: their ProseMirror members
 * now `kuraa.prosemirror`'s), `kuraa.code` 1 → 2 (1000 M2: a document's runner now Running code's `code.runner`), `shell.providers` 1 retired (0434 §5, a point per provider), `shell.tabs` 1 → 2
 * (0434 §5: a document's surface split out, `shell.document-surface`), and `shell.surfaces` 1 → 2 and `shell.menus`
 * 1 → 2 (0434 §5: their editor views now `kuraa.prosemirror`'s).
 */
declare const TRANSLATIONS: readonly AnyTranslation[];

/**
 * A moment a person may want to feel (0369, step 4: haptics): a menu opened (`menu`), something set down in its place
 * by a drag (`dropped`), something asked for done (`done`), something refused or failed (`refused`).
 */
type Moment = 'menu' | 'dropped' | 'done' | 'refused';
/** How the open document (or, with none open, the host) is connected, in words, and who else is here. */
interface ConnectionInfo {
    state: 'connected' | 'connecting' | 'disconnected' | 'unauthorized';
    /** In a word or two: "Connected". */
    label: string;
    /** All of it, in lines, for a tooltip: the connection and who else is here, then how the workspace syncs. */
    title: string;
    /** How the workspace syncs beyond this computer, a line each: then what keeps it from syncing as it should (`trouble`). */
    syncing: string[];
    /**
     * What keeps the workspace from syncing as it should (0377), a line each: none where nothing does. Where there is
     * some, navigation warns of it, and pressed, the warning is the navigation region's `syncTrouble()`.
     */
    trouble: string[];
    /**
     * How the workspace's syncing stands (0662), as navigation's light shows it: good (green), delayed or uneven (yellow,
     * with `trouble` to say why), failing (red, the same), or this computer offline (grey). None while the host does not
     * answer, or where the workspace has nothing to sync with: no light then.
     * @since shell.surfaces 2.4
     */
    sync?: 'good' | 'delayed' | 'failing' | 'offline';
    /**
     * The open workspace not all here yet: a copy still waiting for its history (0846), nothing in it to write in until
     * that has come. A heading and a line saying what it waits for (a device to be online, room on the disk); navigation
     * shows it plainly, where the workspace's name is, until it has come.
     * @since shell.surfaces 2.7
     */
    waiting?: {
        heading: string;
        line: string;
        /**
         * How far it has come (0927), where that is known: the part of it here, 0 to 1, and in words ("120 of 480 MB"),
         * drawn as a bar with its words under the heading. The line then says what it waits for, or that nothing has come
         * for a while.
         * @since shell.surfaces 2.8
         */
        bar?: {
            part: number;
            words: string;
        };
    };
    /** Who has the open document open, by name, you marked as you. */
    peers: string[];
}
/**
 * An item of navigation's own in the menu of workspaces the core draws for it (0190: the sidebar's views other than
 * the files). Checked where it is what is shown.
 */
interface WorkspaceMenuItem {
    label: string;
    run(): void;
    checked?: boolean;
    testid?: string;
}
/**
 * Where something opened goes (0192): in place of what the pane worked in shows (`here`, the way back kept, as a
 * browser's tab keeps it), in a tab of its own (`tab`), or in the pane beside (`beside`). Absent: `here`. Or over the
 * page, without leaving it (0490): in a peek at its right (`side-peek`) or in its middle (`center-peek`), closed by its
 * ×, Esc or a click outside it; or in a peek shown as the person last had one (`peek`, 0596: turned in its bar, kept in
 * the browser; at first at the side). A core from before 0490 opens those in place; one from before 0596, `peek`.
 * Or in a window of its own (`window`, 1016), where the shell can open one; else a tab. Which of these differ in the
 * window as it is now: `ctx.window.waysToOpen()`.
 */
type OpenIn = 'here' | 'tab' | 'beside' | 'side-peek' | 'center-peek' | 'peek' | 'window';
/**
 * A way a document can be opened in the window as it is now (1016), as the core lists them: a component offers these, so
 * that one the core adds later is offered too.
 * @since kuraa.page.window 1.3
 */
interface WayToOpen {
    in: OpenIn;
    /** What it is called as a place (*New tab*), and as something to do (*Open in a new tab*). */
    name: string;
    menu: string;
    /** The ways that open as this one does here (on a phone, a peek at the side or in the middle), not listed themselves. */
    also: readonly OpenIn[];
}
/** How something is opened by a click (0192): with ⌘ (Ctrl elsewhere), a tab of its own; with ⌥ (Alt), beside; else here. */
declare function openIn(e: {
    metaKey: boolean;
    ctrlKey: boolean;
    altKey: boolean;
}): 'here' | 'tab' | 'beside';
/**
 * Something that can be done now, by name (0192: the commands Go to file lists after `>`): the core's own (Back, a pane
 * beside, Source, Save version…) and every component's command and panel that may be used where the person is.
 * @since kuraa.page.window 1.0
 */
interface PaletteCommand {
    id: string;
    label: string;
    /** Its keys, as key bindings write them, where it has some. */
    keys?: string;
    /** Whose it is, or what it is about: the shortcuts sheet's heading for it. */
    group?: string;
    /**
     * Listed but not to be done now (0909: the open workspace, in Go): the menu bar shows it greyed, without its keys;
     * Go to file leaves it out. `run` does nothing then.
     * @since kuraa.page.window 1.2
     */
    disabled?: boolean;
    run(): void;
}
/** A file as navigation sees it (the core's list: companions folded under their documents, app folders left out by views). */
interface NavigationFile {
    path: string;
    /** Its type's id; null for a file the app does not open. */
    type: string | null;
    /** A document's title (null: it has none yet); absent for other files. */
    title?: string | null;
    /**
     * A file that is no document (a PDF, a picture): the title given it in Document settings, which it is shown by, as a
     * document is by its own. Absent where none was.
     * @since kuraa.page.files 1.10
     */
    called?: string;
    /** A document's icon (0413), its header's `icon` as written (an emoji, or an icon's name): absent where it has none. */
    icon?: string;
    /** Conflicts a merge kept in it, to choose between: absent if none. */
    conflicts?: number;
    /** Why the app does not open it, if it does not. */
    cannotOpen?: string;
    /** Who reads it, in words, if not everyone (0066); who may change it, if not anyone (0069). */
    readers?: string;
    writers?: string;
    /** Why a file changed on this computer is not committed, so not synced (0373), in words; absent where it is. */
    notSynced?: string;
    /**
     * A file kept beside a document (a companion's, 0082; one of its own files, 0109) whose document is not there: that
     * document's path (0800). Absent for every other file.
     * @since kuraa.page.files 1.3
     */
    besideGone?: string;
    /**
     * When it last changed on the host's disk, in ms, where the workspace lists its newest first (1108: a notes
     * workspace), as the order reads it (feature-kit's `byShownName`). Absent elsewhere.
     * @since kuraa.page.files 1.8
     */
    modified?: number;
}
/**
 * The kinds of component Settings › Components has a part for (0183): `blocks`, block renderers (0196, step 12). What
 * runs code is in its feature's row (0427 §6).
 */
type ComponentKind = 'formats' | 'blocks' | 'features';
/**
 * A place in Settings to open it at (0183): one of its sections; in Components, a kind's tab, and one component of
 * it, whose own settings open (a sync's, a reference library's, a device's; a feature's for the workspace, else
 * yours), where it has any. A kind or a component the host does not have: Settings opens at the section.
 * @since kuraa.page.window 1.0
 */
type SettingsPlace = {
    section: 'you' | 'device' | 'document' | 'workspace' | 'host';
} | {
    section: 'components';
    kind?: ComponentKind;
    id?: string;
};
/**
 * The open document's header fields (0094), as panels and menus are given them: format-kit's `OpenDocumentHeader`, its
 * fields alone (its text is a header form's). Each field set as one edit, the rest of the header, its comments among
 * it, as it is. Not the kernel's `DocumentHeader` (format-kit gives it), which is a type's header, the one object every
 * reader of a header uses.
 */
type OpenDocumentFields = Pick<OpenDocumentHeader, 'get' | 'set'>;
/**
 * The open document's header fields, under the name a type's header has (the kernel's `DocumentHeader`, format-kit's).
 * @deprecated Since 0792 R7: `OpenDocumentFields`. Kept until page-kit's next planned major (0434 §2).
 */
type DocumentHeader = OpenDocumentFields;
/** A match to open a file at (0089). */
interface MatchTarget {
    /** 1-based line of the file (or of the open document's text) the match was on. */
    line: number;
    /** Where the match starts in that line. */
    at: number;
    query: string;
    caseSensitive: boolean;
}
/** A service a feature's page part offers (0298, `PagePart.services`), by name: under its feature's id ('devices.pdf-links'). */
type FeatureServiceName = `${string}.${string}`;
/**
 * A live document's state for the feature (its room's), shared with everyone in
 * it: your own entries, which you change and your devices write to your file;
 * everyone else's in the room, which you see. Theirs are theirs (0082).
 */
interface FeatureState {
    /** You: your identity ID. */
    readonly me: string;
    /** Your entries. */
    entries(): {
        [key: string]: Json;
    };
    /** Everyone else's in the room, by person (people with no device in the room: their files, `companions`). */
    others(): {
        [person: string]: {
            [key: string]: Json;
        };
    };
    /** Set or remove your entries, as one change. */
    update(changes: {
        set?: {
            [key: string]: Json;
        };
        remove?: string[];
    }): void;
    /** Be told when anything in it changes (yours or anyone's, here or elsewhere in the room). Returns how to stop. */
    observe(fn: () => void): () => void;
    /** An anchor at a position of the live document (assoc: the side it keeps to when text is typed there; -1 the left, else the right). */
    anchorAt(pos: number, assoc?: -1 | 1): Anchor;
    /** Where an anchor is now, or null if what it was at is gone. */
    positionOf(anchor: Anchor): number | null;
}
interface FeatureMenuItem {
    label: string;
    run(): void;
    /** Its keys, as key bindings write them ('Mod-Alt-m'): shown beside it, not bound by the client (a command's are). */
    keys?: string;
    testid?: string;
    /** Shown, but not to be chosen now (0092). */
    disabled?: boolean;
    /** What it says when pointed at. */
    title?: string;
    /**
     * It makes something new (0571: a folder of a kind, a document from a template): in a folder's menu and the top
     * level's (＋'s), listed with the others that do, under a divider, before what brings files in or sends them out
     * (Import…, Export…). Elsewhere, and in shells before it, nothing.
     * @since shell.menus 2.1
     */
    makes?: boolean;
    /**
     * It adds files from the device to the folder, as they are among what it does (0571: Import…): the core's own Add
     * files… is left out of that folder's menu then, so that there is one way to choose them. Elsewhere, nothing.
     * @since shell.menus 2.1
     */
    addsFiles?: boolean;
    /**
     * It makes the folder one of a kind (0608: a document set, a templates folder, a Khaani project: `'make'`) or an
     * ordinary folder again (`'unmake'`). In a folder's menu these are a group of their own, under a divider after
     * Delete…, before the components' other items (Import…, Export…); a folder that is of a kind already is offered only
     * its way back, never another kind's `'make'`. Elsewhere, and in shells before it, nothing.
     * @since shell.menus 2.2
     */
    folderKind?: 'make' | 'unmake';
}
/**
 * A line of words in a menu, not to be chosen (0092): how something stands
 * ("R ready · in a Podman container"). In the document's ⋯ menu; other menus
 * leave it out.
 */
interface FeatureMenuNote {
    note: string;
    title?: string;
    testid?: string;
    /** Classes for its look (its feature styles them). */
    className?: string;
}
/** A menu item that is one of the feature's commands (0091): its label (unless given), its keys and what it does are the command's. */
interface FeatureCommandItem {
    /** The command's id: one of the feature's `shell.menus` commands, or one of its surfaces' (`opens.command`). */
    command: string;
    label?: string;
    testid?: string;
}
/** What a feature puts in a menu: an item of its own, or one of its commands. */
type FeatureMenuEntry = FeatureMenuItem | FeatureCommandItem | FeatureMenuNote;
/** Navigation's search field, as the search sees it. */
interface SearchField {
    /** What is typed in it now. */
    query(): string;
    /** Be told as that changes. Returns how to stop. */
    onQuery(fn: () => void): () => void;
    /** Put the cursor back in it (↑ from the first result). */
    focus(): void;
    /** Be told when ↓ is pressed in it: the results take the focus. Returns how to stop. */
    onDown(fn: () => void): () => void;
    /**
     * Put this in it in place of what is typed (a suggestion taken, 0217), the cursor at `caret` (its end, unsaid),
     * and the cursor back in it. The field is navigation's: one may not give it.
     */
    set?(query: string, caret?: number): void;
    /** Where the cursor is in what is typed (its end, where the field has no cursor). As `set`. */
    caret?(): number;
    /**
     * Told by the search as it answers: whether anything was found for this query, typed as it is. Where nothing is, Return
     * in a field built in above the files makes a document called that (1108); a query that is not a title (a condition,
     * a pattern that could not be read) is said found. The field is navigation's: one may not give it.
     * @since shell.search 1.1
     */
    found?(query: string, any: boolean): void;
    /**
     * The open workspace's id, as navigation has it (`TabNavigation.workspaceId`): what the search keeps for this workspace
     * among its settings for you is kept by it (1117). The field is navigation's: one may not give it.
     * @since shell.search 1.2
     */
    workspaceId?(): string | undefined;
}

/**
 * Other workspaces this device holds, as a link may import a document of theirs (0415).
 * @since kuraa.page.files 1.0
 */
interface Elsewhere {
    /** Each other workspace open here, by the hub's id, with its name. */
    workspaces: {
        id: string;
        name: string;
    }[];
    /** A workspace's files, as its file tree has them: documents with their titles. */
    documents(workspace: string): Promise<NavigationFile[]>;
    /**
     * A document of a workspace imported into the open one (0415): a copy as it was at its last commit there, read only
     * here, which a link names by its id (`doc:<id>`). One imported before is used again (`already`).
     */
    import(workspace: string, path: string): Promise<{
        path: string;
        id: string;
        already: boolean;
    }>;
}
/**
 * What a drag of a workspace file within the page carries (0161, 0178): `{ kind: FILE_DRAG, path }`, as Pragmatic
 * drag and drop's data, kept in the page. A navigation view's rows carry it; the main area's panes take it (a file
 * dropped on a pane opens there, or in a new pane beside it). A component that drags no rows of its own makes and takes
 * one with `ctx.files.dragFile` and `ctx.files.dropTarget` (0424), as the sidebar's header does (to the top level); a
 * row of its own carries one too with `ctx.drag.item`'s `file` (0426 H4).
 * @since kuraa.page.files 1.0
 */
declare const FILE_DRAG = "kuraa-path";
/**
 * A dropped file, and its path in the folder dropped ('' for one dropped on its own).
 * @since kuraa.page.files 1.0
 */
interface DroppedFile {
    file: File;
    path: string;
}
/**
 * An item dropped, as it was while the drop went on: its file, and its entry (a folder's, to walk).
 * @since kuraa.page.files 1.0
 */
interface DroppedItem {
    file: File | null;
    entry: FileSystemEntry | null;
}
/**
 * The items dropped, taken while the drop is going on (in the drop's own handler, before any await).
 * @since kuraa.page.files 1.0
 */
declare function droppedItems(items: Iterable<DataTransferItem>): DroppedItem[];
/**
 * The files dropped: those on their own as they came, and each folder's, walked (at most 10,000 of them).
 * @since kuraa.page.files 1.0
 */
declare function droppedFiles(items: readonly DroppedItem[]): Promise<DroppedFile[]>;
/**
 * What was dropped, folders and all: the files, as `droppedFiles` gives them, and the dropped folders with nothing in
 * them (nothing but hidden files), each by its path from the folder dropped (`Notes`, `Notes/2026`), so that a folder
 * dropped empty, or an empty folder in one, is kept as a folder. A folder whose only contents are empty folders is
 * not among them: its empty folders say it.
 * @since kuraa.page.files 1.1
 */
declare function droppedTree(items: readonly DroppedItem[]): Promise<{
    files: DroppedFile[];
    emptyFolders: string[];
}>;

/**
 * How a file stands with something outside the workspace, in a word (0417 §6): a document waiting on the tablet, out
 * of step with Zotero. `ok`, as it should be; `behind`, waiting for something to catch up; `trouble`, something went
 * wrong (the word says what). @since kuraa.file-marks 1.0
 */
interface FileState {
    /** What it is, in a word or two: 'On the tablet', 'Waiting for Zotero'. */
    word: string;
    level: 'ok' | 'behind' | 'trouble';
}
/** A component's mark on a file or folder (0093): a fact about it, drawn by whatever shows the file. */
interface FileMark {
    /** What it means, in words: shown on pointing, and said to screen readers. */
    label: string;
    /** Drawn beside the name. */
    icon?: FileIcon;
    /** The file shown faded (left out of something). */
    muted?: boolean;
    /** A colour (CSS), drawn as a dot by the name where there is no icon (0094: a document's label). */
    color?: string;
    /**
     * On a folder: the folder is one thing, not a container to open (0149: a document set, seen in its
     * own view). Navigation draws this mark's icon in place of the folder's, and does not open the
     * folder to list what is in it; clicked, the folder is shown.
     */
    whole?: boolean;
    /**
     * On a folder: the folder is a section of what is beside it (0685), not a container to go into: a heading over what is
     * in it, which is listed under it as though it were beside it. Still a folder (dropped into, renamed, folded). A
     * surface draws it as headings are drawn there; one that draws no headings, as a folder. @since kuraa.file-marks 1.1
     */
    section?: boolean;
    /** How the file stands with something outside the workspace (0417 §6). @since kuraa.file-marks 1.0 */
    state?: FileState;
    /** For tests. */
    testid?: string;
}
/**
 * A contribution to `kuraa.file-marks`: its mark on a file, or a folder (its path ending in `/`), or null. Asked
 * wherever files are shown, and again when its component says its marks changed. @since kuraa.file-marks 1.0
 */
interface FileMarks {
    mark(path: string): FileMark | null;
}
/** `kuraa.file-marks` 1.x, a contribution point and provider contract, passed on by the tab's frame (`TabNavigation.marks()`): file marks: `contribute(KURAA_FILE_MARKS, { mark(path) { … } })`. @since kuraa.file-marks 1.0 */
declare const KURAA_FILE_MARKS: _kuraa_writer_feature_kit.ContributionPoint<FileMarks>;

/**
 * Where something the window opens is put: under an element (a button's menu), at a point of the page (a right-click's,
 * in CSS pixels from its top left), or by a line of text (`left` at its start, below its `bottom`, else above its
 * `top`: a passage's).
 * @since kuraa.page.window 1.0
 */
type WindowAnchor = HTMLElement | {
    x: number;
    y: number;
} | {
    left: number;
    top: number;
    bottom: number;
};
/**
 * An item of a menu the window opens (`ctx.window.menu`).
 * @since kuraa.page.window 1.0
 */
interface WindowMenuItem {
    label: string;
    /** What it does, chosen: after the menu has closed and focus has gone back where it was. */
    run(): void;
    /** Checked or not (the colour in use): ✓ beside it; an item of every menu with one has the check's column. */
    checked?: boolean;
    /** Its keys, as key bindings write them ('Mod-Alt-m'): shown beside it, not bound. */
    keys?: string;
    /** Shown, but not to be chosen now. */
    disabled?: boolean;
    /** It deletes or undoes something: drawn as a warning. */
    danger?: boolean;
    /** A line before it: it starts a group of its own. */
    divided?: boolean;
    /**
     * A colour (CSS) shown as a dot before its words (a pen's colour), by the page's own menu; the System's shows its
     * words alone, so they say the colour too.
     */
    swatch?: string;
    /** What it says when pointed at (the page's own menu). */
    title?: string;
    testid?: string;
    /**
     * One of the system's own edits (0791: a text's right-click menu: Cut, Copy, Paste): where the System's menu draws
     * the menu, its own item, done by the system on what has the focus (`run` then not called); the page's own menu
     * draws it as any other and runs `run`.
     * @since kuraa.page.window 1.1
     */
    edit?: 'cut' | 'copy' | 'paste';
}
/**
 * One of the things `ctx.window.choose` offers: its words, and what choosing it gives.
 * @since kuraa.page.window 1.0
 */
interface WindowChoice<T> {
    label: string;
    value: T;
    checked?: boolean;
    disabled?: boolean;
    danger?: boolean;
    divided?: boolean;
    swatch?: string;
    title?: string;
    testid?: string;
}
/**
 * How a popover or a dialog closed: by Escape (`escape`, focus given back where it was), by a press outside it
 * (`away`, focus left where that press put it), by another opened in its place (`replaced`), or by its own `close`
 * (`done`, focus given back).
 * @since kuraa.page.window 1.0
 */
type WindowClosing = 'escape' | 'away' | 'replaced' | 'done';
/**
 * A popover or a dialog the window shows: closed by the shell (Escape, a press outside, another opened) or by `close`.
 * @since kuraa.page.window 1.0
 */
interface WindowTransient {
    /** Its element: what `mount` drew into. */
    readonly element: HTMLElement;
    /** Closed now, as `how` (`done` where not said); nothing where it is already. */
    close(how?: WindowClosing): void;
    /** Placed again by its anchor (what it is beside moved): a popover's; nothing for a dialog. */
    move(): void;
    /** Whether it is open still. */
    open(): boolean;
    /** Told once it has closed, however, and how (after its `mount`'s stop, which is told at once). */
    readonly closed: Promise<WindowClosing>;
}
/**
 * What a popover or a dialog draws, into the element it is given, and how to stop: told how it closed, at once as it
 * closes (once it is off the page and focus is back where the shell gives it), before `closed` is told. The element
 * is the popover or the dialog's box itself: its contents are the feature's.
 * @since kuraa.page.window 1.0
 */
type WindowMount = (element: HTMLElement, transient: WindowTransient) => ((how: WindowClosing) => void) | void;
/**
 * How a popover is shown (`ctx.window.popover`).
 * @since kuraa.page.window 1.0
 */
interface PopoverOptions {
    /** What it is, said to a screen reader (its label). */
    label: string;
    testid?: string;
    /** Classes for its look (its feature styles them); the shell places it, and draws it as a sheet on a small screen. */
    className?: string;
    /** Its role: 'dialog' where not said; 'listbox' for a list it is (a list of choices that follows what is typed). */
    role?: string;
    /**
     * Whether it takes focus as it opens: true (where not said) gives it to what in it says `autofocus` (or
     * `data-autofocus`), else its first field or button, else the popover itself; false leaves focus where it is (a list
     * that follows typing in the document), except to what says `autofocus`.
     */
    focus?: boolean;
    /** Whether a press outside it leaves it open now (something typed in it not yet saved): asked at each press. */
    holding?(): boolean;
    /** An element whose presses are not outside it (the button or mark that opened it, which opens and closes it itself). */
    owner?(): Element | null;
    /** Its form on a small screen (0294's widths): a sheet at the window's foot (where not said), or a popover still. */
    narrow?: 'sheet' | 'popover';
}
/**
 * How a dialog is shown (`ctx.window.dialog`).
 * @since kuraa.page.window 1.0
 */
interface DialogOptions {
    /** What it is, said to a screen reader (its label). */
    label: string;
    testid?: string;
    /** Classes for its box's look (its feature styles them). */
    className?: string;
    /** It asks before something happens: an alert dialog. */
    alert?: boolean;
    /** A press on the page around it closes it ('away'); false (where not said) leaves it to its own buttons and Escape. */
    away?: boolean;
}
/**
 * The window's primitives (0417 §3, 0418 §4), the shell's: what a page half opens over the page. One transient at a
 * time: a menu, a popover or a dialog opened closes the one before (`replaced`), but for a menu opened from inside
 * one, and the questions (`ask`, `confirm`, `chooseImages`), which come over whatever is open.
 * @since kuraa.page.window 1.0
 */
interface FeatureWindow {
    /**
     * A menu at `at`: the System's pop-up menu where the device offers it (0369), else the page's own, drawn as the
     * core's menus are (kept on the screen, its items reached by the arrow keys or by typing). Its button pressed again
     * while it is open closes it. Resolves once it has closed, after the item chosen (if one was) has run.
     */
    menu(at: WindowAnchor, items: WindowMenuItem[]): Promise<void>;
    /** One of `items` chosen, from a menu as `menu` draws it (at `at`, else under what has focus): its value, or null. */
    choose<T>(items: WindowChoice<T>[], o?: {
        at?: WindowAnchor;
    }): Promise<T | null>;
    /**
     * A popover by `at` (a function: placed by it again as the page scrolls or is resized, and on `move`; null, where it
     * cannot be said, leaves it where it is), drawn by `mount`. Closed by Escape, a press outside it (unless `holding`),
     * another opened, or its own `close`.
     */
    popover(at: WindowAnchor | (() => WindowAnchor | null), mount: WindowMount, o: PopoverOptions): WindowTransient;
    /** A modal dialog over the page, drawn by `mount`: the page behind it inert, Tab kept inside it, Escape closing it. */
    dialog(mount: WindowMount, o: DialogOptions): WindowTransient;
    /** Ask for a line of text, in the client's dialog: null if cancelled. */
    ask(message: string, value?: string, ok?: string): Promise<string | null>;
    /** Ask a yes/no question, in the client's dialog. */
    confirm(message: string, ok?: string, danger?: boolean): Promise<boolean>;
    /**
     * Ask how to add images (0108): each shown with how large it is as kept, the details it carries that are removed, a
     * smaller size to choose, and its description. The images to add as chosen, or null if cancelled.
     */
    chooseImages(images: ImageToAdd[]): Promise<ImageToAdd[] | null>;
    /**
     * A surface opened (0417 §2: a contribution to `shell.surfaces`, any feature's), by its id, with what to open it
     * with (its frame's `arg()`): in its place, closing the one before in its layer; told again (`onShown`) where it is
     * open already. One over an editor is opened over `o.editor`, else over the editor with focus, else the open
     * document's. Nothing where no surface in use has that id, or its narrow form is `hidden` and the window narrow.
     */
    open(surfaceId: string, arg?: Json, o?: {
        /** The editor it goes over (ProseMirror's view, so `kuraa.prosemirror`'s, 0434 §6). @since kuraa.prosemirror 1.2 */
        editor?: EditorView;
    }): void;
    /** A surface closed, by its id, where it is open (over every editor, in the over-editor layer). */
    close(surfaceId: string): void;
}

/** `kuraa.formats` 2.x, a service point of the core's, always given: the formats' service, the core's. @since kuraa.formats 2.0 */
declare const KURAA_FORMATS: CoreServicePoint<FormatsService>;
/** What a document's format does in an editor (`kuraa.formats` 2.0). @since kuraa.formats 2.0 */
interface FormatsService {
    /**
     * A document type's editor module (prosemirror-kit's `FormatEditor`: its cues, keys, behaviour, the looks of its
     * nodes), by the type's id; null where it has none. A file's type is `ctx.files.typeOf(path)`. ProseMirror's shape, so `kuraa.prosemirror`'s (0434 §6): `kuraa.formats` 1 had it.
     * @since kuraa.prosemirror 1.2
     */
    editor(type: string): FormatEditor | null;
    /**
     * What a document type's or a shown type's page half gives every surface showing its files (0428 §1: format-kit's
     * `FormatPage`: its languages, its source's look, its `styles`), by the type's id; null where the page has no format of that id.
     * @since kuraa.formats 2.0
     */
    format(type: string): FormatPage | null;
    /**
     * How a type's text looks as text (its page half's `source`, given the page's context, so that a format may draw it
     * by another's service: R Markdown's by format-pandoc's `format-pandoc.page`, 0426 step 6); null where it gives none,
     * or the page has no format of that id.
     * @since kuraa.formats 2.0
     */
    source(type: string): unknown;
    /**
     * A document type the page has, by its id (`pandoc-markdown`): its schema, parse and serialize, for text that is no
     * workspace file (0177: `editor.embed`'s `text`); null where the page has none of that id. A file's is
     * `ctx.files.typeOf(path)`.
     * @since kuraa.formats 2.0
     */
    type(id: string): DocumentType$1 | null;
    /**
     * The languages the formats give to highlight in (0298: BibTeX, a format's own), by name, whether or not their editing
     * is on: the first format's where two give one name.
     */
    languages(): {
        readonly [name: string]: HighlightLanguage;
    };
    /**
     * Be told when an editor module was turned on or off, or a format's page half came (a component's, loaded after the
     * page started): `editor` may say otherwise now. Returns how to stop.
     */
    onChange(fn: () => void): () => void;
    /**
     * The contributions of the page parts in use to one of a format's own contribution points (0906), its component's
     * manifest providing it in the token's major (format-pandoc's `format-pandoc.callouts`, the callout kinds components
     * add): a format runs no part of its own to gather them, so the page does, and what edits its documents hands them on
     * (prosemirror-kit's `EditorContext.contributions`). From the parts whose manifests name the point, each guarded; none
     * for a point no format here provides. Asked each time: what is in use may change.
     * @since kuraa.formats 2.1
     */
    contributions?<T>(point: ContributionPoint<T>): Contributed<T>[];
}
/**
 * The formats' service in `kuraa.formats` 1 (0434 §2, §6): the same shape as 2's, a type's `editor` given whatever its
 * manifest names, where 2 has it `kuraa.prosemirror`'s. What a part whose manifest names `kuraa.formats` 1 is given,
 * through its translation (translate/kuraa-formats-1.ts).
 * @since kuraa.formats 1.1
 */
type FormatsService1 = FormatsService;
/** `kuraa.blocks` 1.x, a service point of the core's, always given: the block renderers' service, the core's. @since kuraa.blocks 1.0 */
declare const KURAA_BLOCKS: CoreServicePoint<BlocksService>;
/** A block a renderer draws (`BlocksService.claims`): the renderer, and the language it draws the block as. @since kuraa.blocks 1.0 */
interface BlockClaim {
    /** The renderer's id (`mermaid`), and what people call it. */
    readonly renderer: string;
    readonly label: string;
    /** The block's language, as its info string says it (`mermaid` for ```mermaid and ```{mermaid}). */
    readonly language: string;
    /** Whether the block can be changed from its drawing (0475: its renderer's `edit`). @since kuraa.blocks 1.1 */
    readonly edits?: boolean;
}
/** A block drawn (`BlocksService.draw`): SVG, checked, or what is wrong (the block's, or the renderer's). @since kuraa.blocks 1.0 */
type BlockDrawn = {
    readonly svg: string;
} | {
    readonly error: string;
};
/** The blocks drawn by block renderers (`kuraa.blocks` 1.0, 0196 §8, 0242). @since kuraa.blocks 1.0 */
interface BlocksService {
    /**
     * The renderer that draws a fenced block with this info string, if one does: its first class's language, or, written as
     * a chunk (```{mermaid}), only where no engine here runs that language (`engineRuns`).
     */
    claims(info: string, engineRuns?: (language: string) => boolean): BlockClaim | null;
    /**
     * The languages the renderers here draw (`mermaid`, `dagitty`), in lower case: for a block's cue, where its language
     * is a letter or two from one of them (0510).
     * @since kuraa.blocks 1.2
     */
    languages?(): string[];
    /**
     * The block drawn as the person sees it now (their scheme and theme), at a width, what is drawn checked before it is
     * given: the same drawing once for each text and theme while the page is open.
     */
    draw(claim: BlockClaim, text: string, width: number): Promise<BlockDrawn>;
    /**
     * The block drawn for renders (Kuraa's light theme, a page of text's width) and kept at the host, which checks it again,
     * so that an export or the preview shows it as it is drawn here: once for each text while the page is open. Not for a
     * document with no file yet; what fails to draw is not kept (the block is rendered as its text).
     */
    keep(claim: BlockClaim, text: string): void;
    /**
     * Be told when a renderer came, the theme shown changed (the system's scheme, the person's theme), or a download a
     * renderer needs came or went (1.1): drawn again. Returns how to stop.
     */
    onChange(fn: () => void): () => void;
    /**
     * What the block's renderer needs that is not on this computer yet (0475: its `needs`, downloads), each as people
     * know it and roughly how much it downloads, and why it cannot be fetched here where it cannot; empty where nothing
     * is missing. Until it is, `draw` says what is missing as its error.
     * @since kuraa.blocks 1.1
     */
    needs(claim: BlockClaim): Promise<BlockNeed[]>;
    /**
     * Fetch what the block's renderer needs (`needs`), at the person's asking: resolves once all is there, rejects,
     * saying why, where it could not be. `onChange` tells the blocks drawn by it to draw again.
     * @since kuraa.blocks 1.1
     */
    fetch(claim: BlockClaim): Promise<void>;
    /**
     * The block changed from its drawing (0475), where its renderer can (`BlockClaim.edits`) and has all it needs: it
     * draws into `el`, and `change` is given the block's whole text with each change the person makes there. Null where
     * it cannot (no editing, something missing, the renderer gone).
     * @since kuraa.blocks 1.1
     */
    edit(claim: BlockClaim, el: HTMLElement, text: string, width: number, change: (text: string) => void): Promise<BlockEditor | null>;
}
/** Something a block's renderer needs on this computer first (`BlocksService.needs`, 0475). @since kuraa.blocks 1.1 */
interface BlockNeed {
    /** The download's id, and what people call it. */
    readonly id: string;
    readonly label: string;
    /** Roughly how much it downloads, in bytes. */
    readonly bytes: number;
    /** Why it cannot be fetched on this device, where it cannot (a phone's); null where it can. */
    readonly unavailable: string | null;
}
/** A block being changed from its drawing (`BlocksService.edit`, 0475). @since kuraa.blocks 1.1 */
interface BlockEditor {
    /** The block's text changed otherwise (typed, undone, someone else's): shown as it now is. */
    update(text: string): void;
    /** Done: what it drew taken away. */
    destroy(): void;
}

/** A feature's settings for the workspace (its manifest's own), committed for everyone in it. */
interface PageSettings {
    /** As the host says they stand now. */
    get(): FeatureSettings;
    /**
     * Changed for the workspace (committed, for everyone in it). Rejects, saying why, where this person may not, or where
     * they are not as its host part's schema says (`HostFeature.settings`, 0417 §4).
     */
    save(settings: FeatureSettings): Promise<void>;
    /** Be told when they change, here or by anyone in the workspace. Returns how to stop. */
    onChanged(fn: (settings: FeatureSettings) => void): () => void;
}
/** A feature's settings for you (0205, part 4), apart from the workspace's: yours wherever you are. */
interface PageYou {
    get(): FeatureSettings;
    /** Replaced whole (null: none). */
    set(settings: FeatureSettings | null): void;
    /** Be told when they change, here or on another computer of yours. Returns how to stop. */
    onChanged(fn: (settings: FeatureSettings) => void): () => void;
}
/**
 * The workspace's files (0417 §3), as the file tree has them: read, opened, and changed as navigation changes them.
 * What writes is gated by the manifest's `may`, and rejects, saying the entry it needs, where it is not there. The point
 * `kuraa.page.files` (0434 §5): a manifest names it (`"requires": { "kuraa.page.files": "1.0" }`) for its part to be
 * given `ctx.files`.
 * @since kuraa.page.files 1.0
 */
interface PageFiles {
    /** The workspace's files, as the file tree has them (0157): documents with their titles. */
    list(): NavigationFile[];
    /**
     * Be told when the files may have changed (0157). Returns how to stop. Where one file alone changed as its document
     * is edited (its title, its icon or its conflicts as they are typed), it is given, as it is now (`list()` has it so
     * too), nothing else having changed with it; any other change is told without one (0835). Since kuraa.page.files
     * 1.4: a core before it tells every change without one.
     */
    onChange(fn: (file?: NavigationFile) => void): () => void;
    /**
     * A workspace file's type, as the page opens it (among the formats the host has on), or undefined: whether it has
     * words (`prose`), header fields (`header`), or is Markdown a book is made of (`markdown`) (0123).
     */
    typeOf(path: string): DocumentType | undefined;
    /** A folder's order, as people arranged it (0093): the names in it; null where it has none. */
    order(folder: string): string[] | null;
    /**
     * A folder's own icon (1131), as a document's header has one (`NavigationFile.icon`): an emoji, or one of the app's
     * icons by name; null where it has none. One with text of its own (`folderText`) is drawn by its text's.
     * @since kuraa.page.files 1.13
     */
    folderIcon(folder: string): string | null;
    /**
     * A folder's own icon set, for everyone; null: none. Rejects, saying why, where it may not be.
     * @since kuraa.page.files 1.13
     * @may workspace.edit
     */
    setFolderIcon(folder: string, icon: string | null): Promise<void>;
    /** The name of the file that is a folder's own text (0147), among `names` (what is directly in it); null for none. */
    folderText(folder: string, names: readonly string[]): string | null;
    /**
     * The other workspaces this device holds, open (0415): their documents, and one of them imported into the open
     * workspace for a link to it. Null where there are none. Asked anew each time: workspaces come and go.
     */
    elsewhere(): Elsewhere | null;
    /**
     * The files opened lately in this workspace on this device (0955), most recent first, the one shown now left out (it
     * is where you are): what Go to file lists first, as editors do. At most twenty, by their paths as they are now.
     * @since kuraa.page.files 1.5
     */
    recent(): string[];
    /**
     * Whether a file a link names is not this person's to read (0960): in the workspace but shared with fewer people,
     * which a link shows muted, saying so, and following it says so too. The list's word where it has the file (held but
     * not theirs, 0687); else asked of the host, false until it says, `onChange` told once it says yes. A private file of
     * someone else's leaves nothing of it here, not even its name: false, as for a file not there.
     * @since kuraa.page.files 1.6
     */
    notYours(path: string): boolean;
    /**
     * Whether the person may make a file in a folder ('' the top), and so change what is in it but for a file with a
     * permission of its own (1116): not someone who only reads the workspace (0508), nor in a folder whose permission
     * names others. As the host says; true where the workspace has no rules, or it does not answer. What it gives is for
     * what is offered: the host refuses what may not be changed.
     * @since kuraa.page.files 1.11
     */
    mayMakeIn(folder: string): Promise<boolean>;
    /** A file opened, at a range of its text (offsets in its text) if given; where `in` says (0192), else here. */
    open(path: string, at?: {
        from: number;
        to: number;
    }, o?: {
        in?: OpenIn;
    }): void;
    /**
     * A document still being made, opened at once (1016): its title shown where it will be, and the document in its place
     * once `made` gives its path, the cursor in its text. Where `made` fails it closes again, or goes back to what was
     * there; saying why is the component's. Closed meanwhile, it stays closed.
     * @since kuraa.page.files 1.7
     */
    openWhenMade(title: string, made: Promise<string>, o?: {
        in?: OpenIn;
    }): void;
    /** A file opened at a match (0089): a line, where on it, and the words, found again as it has been typed since. */
    openMatch(path: string, target: MatchTarget): void;
    /**
     * A file or folder moved or renamed, as the file tree's rename does: what is kept beside it goes with it, it is
     * committed, and anyone with it open follows it. Rejects, saying why, where it cannot be.
     * @may workspace.move
     */
    move(from: string, to: string): Promise<void>;
    /**
     * A file (or a folder, all in it) deleted, as navigation's Delete… does once the person says so, without asking: the
     * feature has asked. Committed; anyone with it open is told. Rejects, saying why, where it cannot be. What puts it
     * back (since kuraa.page.files 1.9, 1109), as an undo does, rejecting where that cannot be; null where nothing of it
     * was held. The feature undoes with it what it did with the delete (prosemirror-kit's `UNDO_WITH`).
     * @may workspace.delete
     */
    delete(path: string): Promise<(() => Promise<void>) | null>;
    /**
     * A new document in a folder ('' the top), opened with the cursor in its text, as navigation's ＋ makes one: its path
     * once made, or null.
     * @may workspace.create
     */
    create(folder?: string): Promise<string | null>;
    /**
     * Files from outside the app added to a folder ('' the top) as files of their own, as a drop on the file list adds
     * them (0209, 0297, 0301; Import's, 0571, for what it does not make documents of): images asked about as images
     * pasted into a document are, any other file added as it is, large ones or many asked about first, the first opened.
     * `paths`, a dropped folder's files' paths in it (its name first), one for each file; `emptyFolders`, its folders
     * with nothing in them (`droppedTree`'s). Their paths once added (none: cancelled, or none could be).
     * @may workspace.create
     * @since kuraa.page.files 1.2
     */
    add(folder: string, files: File[], paths?: string[], emptyFolders?: string[]): Promise<string[]>;
    /**
     * A file or folder put in a folder ('' the top) at a place, as navigation does (0093): moved there if it is elsewhere,
     * the folder's order made `names`. Whether it was done.
     * @may workspace.edit
     */
    place(path: string, folder: string, names: string[]): Promise<boolean>;
    /** Files its host part made or changed (0142): the file list, and navigation, asked for again. */
    changed(): void;
    /** Its marks on files changed (0093): every surface showing files asks for them again. */
    marksChanged(): void;
    /**
     * The facts about a file or folder (its path ending in `/`) that every component in use gives it (0417 §6:
     * `kuraa.file-marks`), in the order components are listed: what the file tree shows of it, for a surface of its own.
     */
    marks(path: string): FileMark[];
    /**
     * An element made a handle for dragging a workspace file or folder within the page (0424): its path (a folder's
     * ending in `/`), or a function asked as a drag starts (null: nothing to drag now). What it drags is a file's drag
     * as the file tree's rows make one: the main area's panes take it (opened there, or in a pane beside, 0178), as every
     * `dropTarget` does. The core's, with the page's one copy of what drags: `drag.item` with a `file` alone. Returns how
     * to stop.
     */
    dragFile(element: HTMLElement, path: string | (() => string | null)): () => void;
    /**
     * An element made a target for a workspace file or folder dragged within the page (0424): the file tree's rows, a
     * set's, an element `dragFile` made a handle. Of targets one inside another, the innermost that accepts the drag
     * takes it. A drag from another window of the app is none (its path is its own workspace's, 0136), nor are files
     * dragged in from the computer (`drag.target`'s `outside`). A `drag.target` taking file drags alone. Returns how to
     * stop.
     */
    dropTarget(element: HTMLElement, target: FileDropTarget): () => void;
    /**
     * The workspace's files as a document reaches them (0423 §4: format-kit's `WorkspaceFiles`, which an editor gives its
     * format and the parts over its title): its bibliography's text, its images shown, images pasted or dropped into it
     * kept beside it (as this person), who made a commit. Through the host, the token never in an address; images shown
     * from addresses made for this page, let go of as it is closed (`close`), or as the part stops.
     */
    of(path: string): DocumentFiles;
}
/**
 * The workspace's files as a document reaches them (`PageFiles.of`), until closed.
 * @since kuraa.page.files 1.0
 */
interface DocumentFiles extends WorkspaceFiles {
    /** Let go of the images' addresses made for it. */
    close(): void;
}
/**
 * A workspace file or folder dragged within the page, as a drop target is told of it (`PageFiles.dropTarget`).
 * @since kuraa.page.files 1.0
 */
interface FileDrag {
    /** Its path; a folder's ends in `/`. */
    readonly path: string;
    /** Those going with it, where several are dragged at once (`Dragged.together`). @since kuraa.page.files 1.12 */
    readonly together?: readonly string[];
    /** Whether ⌥ (Alt) is held now (0182: a link made where it is dropped). */
    readonly altKey: boolean;
    /** Where the pointer is now, in the window (as an event's `clientX` and `clientY`). */
    readonly x: number;
    readonly y: number;
}
/**
 * What an element that takes files dragged within the page does with them (`PageFiles.dropTarget`).
 * @since kuraa.page.files 1.0
 */
interface FileDropTarget {
    /** Whether it takes this drag now (asked again as it moves, or ⌥ is pressed): every one, where not said. */
    accepts?(drag: FileDrag): boolean;
    /** What the pointer says a drop does: `move` where not said. */
    effect?: 'move' | 'copy' | 'link';
    /** A drag it takes come over it (true), or gone from it or dropped (false): for it to show it is a target. */
    over?(on: boolean): void;
    /** Dropped on it. */
    drop(drag: FileDrag): void;
}
/**
 * A side of an element a drop lands by: a `vertical` hitbox's top or bottom, a `horizontal` one's left or right.
 * @since kuraa.drag 1.0
 */
type DragEdge = 'top' | 'bottom' | 'left' | 'right';
/**
 * How a tree's row lies (Pragmatic's tree-item hitbox): an open folder's (`expanded`), the last in its folder's, or any other.
 * @since kuraa.drag 1.0
 */
type TreeItemMode = 'standard' | 'expanded' | 'last-in-group';
/**
 * Where on a tree's row a drop lands (Pragmatic's tree-item hitbox, as its instructions are): above it, below it, into
 * it, out of its folder to `desiredLevel` (the last row in a folder, dragged left of its indent), or what was wanted
 * where it is blocked.
 * @since kuraa.drag 1.0
 */
type TreeInstruction = {
    type: 'reorder-above';
    currentLevel: number;
    indentPerLevel: number;
} | {
    type: 'reorder-below';
    currentLevel: number;
    indentPerLevel: number;
} | {
    type: 'make-child';
    currentLevel: number;
    indentPerLevel: number;
} | {
    type: 'reparent';
    currentLevel: number;
    indentPerLevel: number;
    desiredLevel: number;
} | {
    type: 'instruction-blocked';
    desired: Exclude<TreeInstruction, {
        type: 'instruction-blocked';
    }>;
};
/**
 * How a drop target says where on it a drop lands: by its nearer edge, top or bottom (`vertical`, a list's rows) or
 * left or right (`horizontal`, cards in a row), or by a tree's instruction, from the row's level, the indent per level
 * and how the row lies.
 * @since kuraa.drag 1.0
 */
type DragHitbox = 'vertical' | 'horizontal' | {
    tree: {
        indent: number;
        level: number;
        mode: TreeItemMode;
    };
};
/**
 * Where on a drop target a drop lands, as its hitbox says: an edge, or a tree's instruction; neither, for one with no hitbox.
 * @since kuraa.drag 1.0
 */
interface DropPlace {
    readonly edge: DragEdge | null;
    readonly instruction: TreeInstruction | null;
}
/**
 * Something dragged, as a drop target and `onDrag` are told of it.
 * @since kuraa.drag 1.0
 */
interface Dragged {
    /**
     * What an item of this component's own carries (`item`'s `data`); undefined for any other's, whose data is kept
     * apart by its component's id. A component keeps its own lists apart within it by what it puts here.
     */
    readonly data?: unknown;
    /** The workspace file or folder (a folder's ending in `/`) it carries too, as the file tree's rows do (`item`'s `file`); else null. */
    readonly file: string | null;
    /**
     * All the files and folders it carries, where several chosen together are dragged by one of them (1118): in the file
     * tree's order, a folder's ending in `/`, none that is in a folder among them (so `file` itself may be there only as
     * the folder it is in). Absent where `file` goes alone.
     * @since kuraa.drag 1.1
     */
    readonly together?: readonly string[];
    /** Files and folders dragged in from the computer (to a target that takes them: `outside`). */
    readonly outside: boolean;
    /**
     * The computer's files and folders dropped, taken while the drop goes on (as `droppedItems` takes them: walk them
     * with `droppedFiles`); none until the drop, and none for a drag of the page.
     */
    readonly items: readonly DroppedItem[];
    /** Whether ⌥ (Alt) is held now. */
    readonly altKey: boolean;
    /** Where the pointer is now, in the window (as an event's `clientX` and `clientY`). */
    readonly x: number;
    readonly y: number;
}
/**
 * What an element made an item to drag carries (`PageDrag.item`).
 * @since kuraa.drag 1.0
 */
interface DragItem {
    /**
     * Its component's own data, which only its own targets read (a function is asked as the drag starts). Kept in the
     * page, never in the drag's own data, so a drag from another window is none of it.
     */
    data?: unknown;
    /**
     * A workspace file or folder it carries too (a function asked as the drag starts; null: none now): a file's drag, as
     * the file tree's rows make one, which the main area's panes, the editor (⌥) and every file target take.
     */
    file?: string | (() => string | null);
    /**
     * What goes with that file, itself among them, where it is one of several chosen together (asked as the drag starts;
     * undefined: it goes alone), as `Dragged.together` has them. The drag's image says how many.
     * @since kuraa.drag 1.1
     */
    together?: () => readonly string[] | undefined;
    /**
     * What it does dropped on workspace files, wherever the page or another component shows them (`DragTarget.files`: a
     * row of the file tree, a card): a keyword given to them. `takes`: whether to this file; where to none of an
     * element's, the element is no place for it. Neither part knows the other.
     * @since kuraa.drag 1.2
     */
    onFiles?: {
        takes(path: string): boolean;
        drop(paths: readonly string[]): void;
    };
}
/**
 * What an element that takes drags does with them (`PageDrag.target`).
 * @since kuraa.drag 1.0
 */
interface DragTarget {
    /**
     * Whether it takes this drag here now, asked again as it moves (and ⌥ is pressed): where not said, its own items, a
     * file's drag, and (`outside`) the computer's files.
     */
    accepts?(dragged: Dragged, where: DropPlace): boolean;
    /** Where on it a drop lands (a function asked as the pointer moves: a tree's row changes as it opens); none where unsaid. */
    hitbox?: DragHitbox | (() => DragHitbox);
    /** It takes files and folders from the computer too (0297, 0301): `items` at the drop. */
    outside?: boolean;
    /**
     * It stays where the drag lands while the pointer is between it and the next, as long as it is over a target holding
     * both (Pragmatic's stickiness): a list's rows, the list a target too.
     */
    sticky?: boolean;
    /**
     * The workspace files it shows, asked as a drag comes over it (those chosen with one among them): an item that does
     * something with files (`DragItem.onFiles`) is dropped on it whatever it takes itself, the page marking it meanwhile;
     * neither `over` nor `drop` is told of that.
     * @since kuraa.drag 1.2
     */
    files?(): readonly string[];
    /** What the pointer says a drop does: `move` where not said. */
    effect?: 'move' | 'copy' | 'link';
    /**
     * Told where a drop would land on it, as that changes, while it is the innermost target taking the drag; null once it
     * is not (gone from it, another inside it taking it, dropped, or the drag given up): to show it.
     */
    over?(where: DropPlace | null, dragged: Dragged | null): void;
    /** Dropped on it, as the innermost target taking it (one inside another taking it too leaves it be). */
    drop(dragged: Dragged, where: DropPlace): void;
}
/**
 * A drag of the page, as `onDrag` is told of it: begun, moved, ended (dropped on a target that took it, or not).
 * @since kuraa.drag 1.0
 */
interface DragProgress {
    readonly phase: 'start' | 'move' | 'end';
    readonly dragged: Dragged;
    /** At its end, whether a target took it. */
    readonly dropped: boolean;
}
/**
 * Drags (0426 H4), with the page's one copy of what drags: a component's rows dragged and dropped, by edges or a tree's
 * instructions, lists scrolled near their edges, and the computer's files. Each returns how to stop, and is undone as
 * the part stops.
 * @since kuraa.drag 1.0
 */
interface PageDrag {
    /** An element made an item to drag: its own data, a workspace file's drag, or both. Not dragged while it carries neither. */
    item(element: HTMLElement, item: DragItem): () => void;
    /**
     * An element made a target for drags: its own items, a file's drag (from any component), the computer's files
     * (`outside`). Of targets one inside another, the innermost that takes the drag is told of it.
     */
    target(element: HTMLElement, target: DragTarget): () => void;
    /** An element scrolled while something is dragged near its edges (a drag of the page, or the computer's files). */
    scroll(element: HTMLElement): () => void;
    /** Be told as a drag of the page (an item's, not the computer's files) begins, moves and ends: what is being dragged, to show it. */
    onDrag(fn: (drag: DragProgress) => void): () => void;
}
/**
 * The window (0417 §3): its primitives (a menu, a popover, a dialog, a choice, the questions; surfaces opened and closed
 * by their id), and what the main area, Settings and the page alone show. The point `kuraa.page.window` (0434 §5): a
 * manifest names it (`"requires": { "kuraa.page.window": "1.0" }`) for its part to be given `ctx.window`.
 * @since kuraa.page.window 1.0
 */
interface PageWindow extends FeatureWindow {
    /** A folder ('' the top level) shown in the main area, in a folder view (0142): whether it was. */
    showFolder(folder: string, view?: string, o?: {
        in?: OpenIn;
    }): boolean;
    /**
     * Several files shown together in the main area (0150), as those chosen in the file list are: in a folder view that
     * offers selections (`view` as `feature:view`, else the one last shown for a selection, else the first). Whether they
     * were: false where no component gives one.
     * @since kuraa.page.window 1.5
     */
    showFiles(paths: string[], view?: string, o?: {
        in?: OpenIn;
    }): boolean;
    /** One of its pages shown in the main area, in a document's place, with what it is to show (0179): whether it was. */
    showPage(page: string, arg: Json, o?: {
        in?: OpenIn;
    }): boolean;
    /** The page of its own shown in the main area, and what it shows, if one is (0179). */
    shownPage(): {
        page: string;
        arg: Json;
    } | null;
    /**
     * The ways a document can be opened in the window as it is now (1016), `here` first: asked as a menu of them opens,
     * as the window's width changes them.
     * @since kuraa.page.window 1.3
     */
    waysToOpen(): WayToOpen[];
    /** Settings opened at a place (0183): where something it says is to be set. */
    openSettings(place: SettingsPlace): void;
    /**
     * Whether a workspace may be made here, by `newWorkspace` (1086): asked as what offers it is drawn.
     * @since kuraa.page.window 1.4
     */
    mayMakeWorkspace(): boolean;
    /**
     * A new workspace made for something of the part's own (a site linked whole to it, 1086): the person asked in the
     * app's own dialog, `name` suggested. Once made, and before it is opened, the part's own routes there; null where
     * they cancelled. Not opened by itself: `open` does, once what it is for is in place.
     * @since kuraa.page.window 1.4
     */
    newWorkspace(name: string): Promise<MadeWorkspace | null>;
    /**
     * The page alone (0120): the open document, or a folder's view with documents to write in (1131), and nothing else on
     * the screen, full screen where the platform allows; left by asking again, by Escape, by leaving full screen, and when
     * neither is shown.
     */
    setPageAlone(on: boolean): void;
    /** Whether the page is alone now. */
    pageAlone(): boolean;
    /** Be told when the page is alone, and when it is not any more. Returns how to stop. */
    onPageAlone(fn: (on: boolean) => void): () => void;
    /** What can be done now, by name (0192): the core's own commands and every component's that may be used here. */
    commandList(): PaletteCommand[];
    /** Be told when what `commandList()` gives may have changed. Returns how to stop. */
    onCommandListChange(fn: () => void): () => void;
    /**
     * The layer over an editor (0417 §2: find's bar, opened by its id over that editor), drawn in `element`, which the
     * editor gives for it over its view, for as long as that view is shown: the shell keeps the frames in it (one open at a
     * time, Escape, focus given and taken back), and a surface opened by `open` goes over the editor named, the one with
     * the focus, else the open document's. An editor inside another (a composition's) has its own. Returns how to stop.
     * ProseMirror's view, so `kuraa.prosemirror`'s (0434 §6).
     * @since kuraa.prosemirror 1.2
     */
    overEditor(element: HTMLElement, view: EditorView): () => void;
    /**
     * A link followed, as ⌘-click does in a document: by the `openLink` slot's provider (a component's own kind: a
     * document by its id), else the core's: a web address where the system opens it, a file of the workspace, written
     * relative to `from` (the document it is in), opened here.
     */
    openLink(href: string, from: string | null): void;
    /**
     * Every component's `editor` commands (0091), by feature and id, with their keys where they have some: what an editor
     * binds while it has the focus, each done by that feature's `editor.plugins` contribution in its document.
     */
    editorCommands(): EditorCommand[];
    /** Be told when what `editorCommands()` gives may have changed. Returns how to stop. */
    onEditorCommandsChange(fn: () => void): () => void;
    /**
     * Whether a modal dialog is open over the page, or the document's menu (0160: the page's one stack of them, the last
     * on top): keys meant for the page behind it wait. An editor asks before it takes the focus back or holds keys typed
     * for itself (0423 §3).
     */
    modalOpen(): boolean;
}
/**
 * A workspace made by `PageWindow.newWorkspace` (1086).
 * @since kuraa.page.window 1.4
 */
interface MadeWorkspace {
    /** What it is called. */
    readonly name: string;
    /** The part's own routes, asked of that workspace and not of the open one. */
    readonly route: PageContext['route'];
    /** It opened, Settings closed. */
    open(): void;
}
/**
 * A component's `editor` command (`PageWindow.editorCommands`).
 * @since kuraa.page.window 1.0
 */
interface EditorCommand {
    /** The feature whose it is, and its id within the feature. */
    readonly feature: string;
    readonly id: string;
    readonly label: string;
    /** Its keys, as key bindings write them, where it has some. */
    readonly keys?: string;
}
/**
 * What a page part is given (0417 §3): the base (who, how the feature stands, its settings, its routes, the device, the
 * services it names), the workspace's files, and the window; the files, the window and the drags each only where its
 * manifest names their point (0434 §5). Every subscription made through it is undone as the part stops, after its own
 * `close`.
 */
interface PageContext {
    /** You, as the app knows you. */
    person(): Person;
    /**
     * The workspace's people, by identity ID, each by the name the workspace knows them by (0136); none for one not
     * synced with devices. Asked of the host each time: keep what it says a while.
     */
    people(): Promise<{
        [id: string]: string;
    }>;
    /** The feature as the host says it stands for the open workspace. */
    status(): FeatureStatus;
    /** Its settings for you, apart from the workspace's (0205, part 4). */
    you: PageYou;
    /** Its settings for the workspace. */
    settings: PageSettings;
    /**
     * One of its own routes on the host, typed from its definition (0417 §8: `defineRoute`): its params, query and body
     * as the definition says, and a signal to stop it. Rejects with a RouteError (`code`, `message`, `status`). A route
     * whose reply streams (`streamOf`, 0907, kuraa.page 6.1) answers with its chunks as they come, an AsyncIterable:
     * `for await (const c of await ctx.route(ASK, { body, signal }))`; one that fails on the way throws its RouteError
     * from the loop, and the signal aborted or the loop left stops it, the handler's signal aborted.
     */
    route<D extends RouteDef>(def: D, ...input: InputOptional<D> extends true ? [RouteInput<D>?] : [RouteInput<D>]): Promise<RouteReply<D>>;
    /**
     * Say something in passing, as the page shows its notices. `document`: it is about the open document, and goes when
     * another is opened (0136).
     * @may notify
     */
    notify(text: string, kind?: 'info' | 'warn', options?: {
        document?: boolean;
    }): void;
    /**
     * A service of the device's (0369), as the app it runs in (or the browser) offers it; null where this device has none.
     * Ask each time it is wanted. Throws for one its manifest does not name (`uses`, 0403).
     */
    platform<K extends PlatformServiceName>(name: K): PlatformServices[K] | null;
    /**
     * A service by name, only one its manifest names (0403), else it throws: the core's (`kuraa.documents`, `kuraa.renders`,
     * `kuraa.tools`, `kuraa.code`, `kuraa.publications`, `kuraa.backups`); the editor's (`editor.embed`: an editor inside a contribution)
     * and the views of shown files' (`shown.view`: a file shown by its format), typed in `@kuraa-writer/editor/contract`;
     * another feature's page part's (`PagePart.services`), or its own (null where that feature is not in use here); the
     * device's (`platform.speech`); how the workspace syncs (`kuraa.sync-state`, 0417 §6); documents' rooms
     * (`kuraa.rooms`, 0423 §4: a document's live state, `workspace.live` in its `may`); what a document's format does in an
     * editor and the blocks drawn in it (`kuraa.formats`, `kuraa.blocks`, 0423 §4). Ask each time it is wanted.
     *
     * Asked by its point's token (0468): `ctx.service(KURAA_RENDERS)`, `ctx.service(REFERENCE_LIBRARIES)`, which gives
     * the service's type; refused (it throws) for a token of another major than its manifest names. The core's
     * (`always`) are always given; another feature's are null where it is not in use. Asked by name, as before 0468,
     * until page-kit's next planned major (0434 §2).
     */
    service<T extends object>(point: ServicePoint<T> & {
        readonly always: true;
    }): T;
    service<T extends object>(point: ServicePoint<T>): T | null;
    /** @deprecated Since 0468: by its point's token (`ctx.service(KURAA_SYNC_STATE)`). */
    service(name: 'kuraa.sync-state'): SyncStateService;
    /** @deprecated Since 0468: by its point's token. */
    service(name: 'kuraa.rooms'): RoomsService;
    /** @deprecated Since 0468: by its point's token. */
    service(name: 'kuraa.formats'): FormatsService;
    /** @deprecated Since 0468: by its point's token. */
    service(name: 'kuraa.blocks'): BlocksService;
    /** @deprecated Since 0468: by its point's token. */
    service<K extends CoreService>(name: `kuraa.${K}`): CoreHost[K];
    /** @deprecated Since 0468: by its point's token. */
    service<T extends object = object>(name: FeatureServiceName): T | null;
    /**
     * A slot's provider (0417 §7), as the part that uses one reads it: the one chosen in Settings, where it is in use,
     * else the first in use that fills it; null where none does. Citing (`citing`: 0177) for an editor, say. Ask each time
     * it is wanted: which one fills it changes as components come and go and the choice is changed. Only where the
     * part's manifest names the slot's point (`shell.citing` for `citing`, as `requires`), else it throws, saying so. What
     * it gives is guarded as a contribution is: a function of it that throws or rejects gives nothing (undefined).
     */
    provider<K extends Exclude<ProviderSlot, 'themeEditor'>>(slot: K): NonNullable<ShellProviders[K]> | null;
    /** What the device may spend now (0389): whether to save its battery, its data, whether it is online. */
    budget(): Budget;
    /** Be told when the budget changes. Returns how to stop. */
    onBudget(fn: (budget: Budget) => void): () => void;
    /** Say a moment a person may want to feel (0369): something put in place by a drag, done, refused. */
    moment(moment: Moment): void;
    /**
     * Be told of each moment said, the core's or a component's (0369: haptics, which has the device feel it). Returns how
     * to stop.
     */
    onMoment(fn: (moment: Moment) => void): () => void;
    /** An error in plain words, and what was actually said, as the page says errors everywhere. */
    explain(error: unknown): {
        text: string;
        details: string | null;
    };
    /** Keys as key bindings write them ('Mod-Shift-f'), as this system shows them (⇧⌘F, Ctrl+Shift+F). */
    keyLabel(keys: string): string;
    /** Be told what its host part tells (`tell`): with the path it was about, if any. Returns how to stop. */
    onMessage(fn: (message: Json, path: string | null) => void): () => void;
    /** Be told when the person's credentials change (0298), or what is kept with them. Returns how to stop. */
    onCredentialsChange(fn: () => void): () => void;
    /**
     * What the components in use contribute to one of its own points (0146), in the order components are listed: each
     * function guarded. Throws if its manifest does not provide the point (`provides`, 0403).
     */
    contributions<T>(point: ContributionPoint<T>): Contributed<T>[];
    /** Be told when what is contributed to its points may have changed. Returns how to stop. */
    onContributions(fn: () => void): () => void;
    /**
     * The workspace's files. Only where its manifest names `kuraa.page.files` (0434 §5): each refuses, saying so, where it
     * does not.
     * @since kuraa.page.files 1.0
     */
    files: PageFiles;
    /**
     * The window. Only where its manifest names `kuraa.page.window` (0434 §5): each refuses, saying so, where it does not.
     * @since kuraa.page.window 1.0
     */
    window: PageWindow;
    /**
     * Drags (0426 H4): items, targets, lists scrolled, the computer's files, with the page's one copy of what drags. Only
     * where its manifest names `kuraa.drag` (0434 §5): each refuses, saying so, where it does not.
     * @since kuraa.drag 1.0
     */
    drag: PageDrag;
}
/**
 * A page part's context in `kuraa.page` 5 (0434 §2, §5): the same shape as 6's, but `drag`, `files` and `window` given
 * whatever its manifest names, where 6 gives each only to a part naming its point (`kuraa.drag`, `kuraa.page.files`,
 * `kuraa.page.window`). What a part whose manifest names `kuraa.page` 5 is given, through its translation
 * (translate/kuraa-page-5.ts).
 * @since kuraa.page 5.0
 */
type PageContext5 = PageContext;
/** What a page part gives, as it starts: its contributions, its services, its styles, and how to stop. */
interface PagePart {
    /**
     * Its contributions to points (`contribute(point, …)`): the shell's, a surface's, the core's, another component's.
     * Used only while both are in use; what it requires its manifest says (`requires`, 0403).
     */
    contributes?: readonly Contribution[];
    /**
     * Services it offers other features' page parts (0298), each by a name under its own id (`devices.pdf-links`) that
     * its manifest provides (0403), its type published from its `/contract`: made here, its context in their closure.
     * Another feature has one with `ctx.service(POINT)`, only where its manifest names it, while both are in use; gone as
     * this part stops. Given as offers (0468), `[offer(PDF_LINKS, links)]`, each checked against its point's type; a map
     * of names, as before 0468, is taken until page-kit's next planned major (0434 §2).
     */
    services?: readonly Offer[] | {
        readonly [name: FeatureServiceName]: object;
    };
    /** CSS put on the page while the feature is on, and taken away as it goes out of use. */
    styles?: string;
    /** Called as it goes out of use, or another workspace is opened, before what it subscribed to is undone. */
    close?(): void;
}
/** A page part's function: given the context, it starts, and says what it contributes. */
type PageFunction = (ctx: PageContext) => PagePart | void;
/** How a page part is started, beside its function. */
interface PageOptions {
    /**
     * It draws navigation, or what navigation shows (a surface in the navigation region, the sidebar's views): started as
     * the page opens, as if on, before the host has said how features stand (and with no workspace open), so that the
     * page does not start without navigation and then change; stopped once the host says it is not in use. Kept running
     * from one workspace to the next while it is in use in both.
     */
    navigation?: boolean;
}
/** A feature's page part (0417 §3), as `definePage` makes it: the feature's id, and its function. */
interface Page {
    /** Its feature's id, as its manifest's `brings` names it. */
    readonly id: string;
    /** Called as the feature comes into use in the open workspace. */
    readonly page: PageFunction;
    /** It draws navigation, or what navigation shows: started before the host has said how features stand. */
    readonly navigation?: boolean;
}
/**
 * A feature's page part (0417 §3): its feature's id, as its manifest's `brings` names it, and a function of the base
 * context, called as the feature comes into use, which returns its contributions, its services, its styles and how to
 * stop; with `{ navigation: true }` where it draws navigation or what navigation shows. A page module's default export
 * (or a list of them).
 * @since kuraa.page 6.0
 */
declare function definePage(id: string, page: PageFunction, options?: PageOptions): Page;
/** Whether a page module's export is a page part (`definePage`). */
declare const isPage: (x: unknown) => x is Page;
/**
 * A part as its page function returned it (`page(ctx)`), held to what `PagePart` says (1000 K2): the part to run, with
 * what was left out of it, each in words (an entry of `contributes` that is no contribution, or one its point's readers
 * could not take); or why it could not start at all (`problem`): a promise (an `async` page function: a part is given
 * at once, what takes time started from it), something that is no part, a `contributes` that is no list, `styles` not
 * text, `close` no function. The page runs each part through it as it starts, `kuraa-component check` and the fakes
 * too, so that an author meets what the page would refuse.
 */
declare function checkedPagePart(given: unknown): {
    part: PagePart;
    leftOut: string[];
} | {
    problem: string;
};

/**
 * One line of the Markdown and shortcuts sheet: one thing, with what to type for it and the keys for it side by side
 * (either, or both). The shell's own (plain data), not ProseMirror's: a format's editor module gives the same shape for
 * its typing (prosemirror-kit's `HelpItem`), which the sheet lists beside these.
 * @since shell.menus 2.0
 */
interface HelpItem {
    /** The heading it is listed under: 'Text', 'Paragraphs', 'Editing'. Lines with the same heading are listed together. */
    group: string;
    /** What it is, in a word or two: 'Bold', 'Block quote'. */
    does: string;
    /** What to type for it, shown as written: '# ', '**bold**'. */
    type?: string;
    /** Whether the typed cue takes effect with Enter (``` then Enter), shown after it. */
    enter?: boolean;
    /** The keys for it, as key bindings write them ('Mod-b', 'Mod-Alt-1'); the client shows them for the system. */
    keys?: string[];
    /** A word more, shown quietly after what it is: 'or paste or drop one'. */
    note?: string;
}
/**
 * Something a feature does, by name (0091): its label and keys said once, for its menus (an item `{ command: id }`),
 * the keys the shell binds (checked against the one keyboard map: keys something else has are refused, and Settings ›
 * Components says so), the shortcuts sheet, and the menu bar, under its contribution's `group`.
 * @since shell.menus 2.0
 */
interface ShellCommand {
    /** Its id within the feature ('comment'): not `view:…`, which is the shell's. */
    id: string;
    /** What it is called in menus: 'Comment'. */
    label: string;
    /** Its keys, as key bindings write them ('Mod-Alt-m'). */
    keys?: string;
    /**
     * Where it is done: anywhere on the page (`workspace`, the default); while a live document is open (`document`); in
     * the open document's editor (`editor`), by the feature's editor plugins' commands.
     */
    about?: 'workspace' | 'document' | 'editor';
    /** Done: given, for a `document` one, the open document. */
    run?(document?: {
        path: string;
    }): void;
    /** What the shortcuts sheet says it does, where it has keys: its label, if not said; false: not listed. */
    help?: string | false;
    /** A word more on the sheet, shown quietly after it. */
    note?: string;
}
/** What the open document's ⋯ menu gives a feature's entries as it opens (0094): the document. @since shell.menus 2.0 */
interface DocumentMenuContext {
    readonly path: string;
    readonly type: DocumentType;
    /** The Source view is shown, not the rich one. */
    readonly source: boolean;
    /**
     * The open document's live view, while it is ready (0094: its words, counted as the menu opens). ProseMirror's view,
     * so `kuraa.prosemirror`'s (0434 §5): an entry reading it names that point. As `opened()?.view()` gives it, where the
     * open document's surface is ProseMirror's.
     * @since kuraa.prosemirror 1.2
     */
    view(): EditorView | null;
    /** The open document's header, as panels have it. */
    header(): OpenDocumentFields | null;
    /** The open document as its surface gives it (`OpenDocument`, 0423 §3): its common reads, any editor's; null while it opens. */
    opened(): OpenDocument | null;
}
/**
 * What a feature puts in the shell's menus (0417 §1): its commands, its lines on the shortcuts sheet, and its entries
 * in the document's ⋯ menu and a file's. A feature may contribute several: their commands and lines are its, together;
 * its group is the first one said. @since shell.menus 2.0
 */
interface ShellMenus {
    /**
     * The heading its commands (and its panels' keys) are listed under on the shortcuts sheet and in the menu bar, and
     * whose entries in the document's menu are one group: its label, if no contribution of its says.
     */
    group?: string;
    commands?: ShellCommand[];
    /**
     * Lines for the Markdown and shortcuts sheet that are not commands: what it adds to typing, and keys its own parts
     * handle (a tree's arrows). Its commands' keys are listed from them, not here.
     */
    help?: HelpItem[];
    /** Entries for the open document's ⋯ menu, in its group, made as the menu opens. */
    documentMenu?(document: DocumentMenuContext): FeatureMenuEntry[];
    /**
     * Entries for the ⋯ menu of a file shown as it is (a PDF, a picture, an office document), by its path: a surface's
     * command there is one that says `shown`.
     * @since shell.menus 2.5
     */
    shownMenu?(path: string): FeatureMenuEntry[];
    /**
     * Entries for a file's right-click menu, or a folder's (its path ending in `/`). `together`: on a row chosen with
     * others (0150), all of them, in the tree's order; an entry about one file alone is then not for them. An app before
     * shell.menus 2.3 does not say it.
     */
    fileMenu?(path: string, together?: readonly string[]): FeatureMenuEntry[];
    /**
     * Whether a folder (its path without a `/` at the end) is of this component's kind by the folder it is in (1149: one
     * inside a templates folder, whose documents are templates too). Its menu then offers to make it no other kind.
     * @since shell.menus 2.4
     */
    ofKind?(folder: string): boolean;
}
/** `shell.menus` 2.x, a contribution point and provider contract, passed on by `kuraa.page.window` (`commandList()`, `editorCommands()`): the shell's menus (0417 §1): `contribute(SHELL_MENUS_2, { commands, … })`. @since shell.menus 2.0 */
declare const SHELL_MENUS_2: _kuraa_writer_feature_kit.ContributionPoint<ShellMenus>;
/**
 * What a feature puts in the shell's menus in shell.menus 1: the same shape as 2's, the ⋯ menu's editor view
 * (`DocumentMenuContext.view()`) given whatever its manifest names, where 2 has it `kuraa.prosemirror`'s (0434 §5).
 * Served: a component naming `shell.menus` 1 is taken to name `kuraa.prosemirror` 1.2 too.
 * @since shell.menus 1.0
 */
type ShellMenus1 = ShellMenus;
/**
 * `shell.menus` 1.x, a contribution point and provider contract, passed on by `kuraa.page.window` (`commandList()`, `editorCommands()`): the shell's menus (0417 §1): `contribute(SHELL_MENUS, { commands, … })`. Served, through its translation
 * (0434 §4); new code contributes to `SHELL_MENUS_2`.
 * @since shell.menus 1.0
 */
declare const SHELL_MENUS: _kuraa_writer_feature_kit.ContributionPoint<ShellMenus>;
/**
 * Where a settings panel is drawn (0417 §1): Settings › Components, the workspace's tier (its settings, while it is on
 * there), or yours; or this device's (`device`, 0417 §10), for a setting this device keeps: all on its feature's page there (1007). @since shell.settings 1.0
 * Or, from 1.3 (said here in words, as a tag would ask 1.3 of every panel that names its place), `open-workspace` (1086): what is yours of the open workspace alone (its links to your sites, your backups of it), a
 * card of its own in Settings › Workspace, and on its feature's page; drawn only with a workspace open.
 */
type SettingsPanelPlace = 'workspace' | 'you' | 'device' | 'open-workspace';
/** What a settings panel is given as it is drawn: which credential it is drawn below, where it is. @since shell.settings 1.0 */
interface SettingsPanelFrame {
    /** The component whose credential it is drawn below (`beside`); null where drawn as its feature's own panel. */
    readonly beside: {
        kind: ComponentKind;
        component: string;
    } | null;
    /**
     * A `you` panel that says `varies` (0669): its settings for you as the place it is drawn for has them (your default,
     * this device, a workspace), read and changed through this in place of `ctx.you`, what it changes kept there. Absent
     * where it is drawn for no place chosen (and from a Kuraa before 1.1): `ctx.you` then.
     * @since shell.settings 1.1
     */
    readonly you?: PageYou;
    /**
     * Whether that feature's key is in the same card as this panel (1009), as a provider's is in the card of what it
     * serves: the panel then need not lead to it, nor say it is missing. Absent from a Kuraa before 1.2.
     * @since shell.settings 1.2
     */
    readonly keyHere?: (feature: string) => boolean;
    /**
     * An `open-workspace` panel's card shown or left out (1086), as it has something for this workspace or not: shown
     * until told otherwise. Absent on its feature's page, where it is always drawn.
     * @since shell.settings 1.3
     */
    readonly show?: (on: boolean) => void;
}
/** A part of Settings a feature draws (0417 §1): one for each place. @since shell.settings 1.0 */
interface SettingsPanel {
    place: SettingsPanelPlace;
    /** Its heading. */
    label: string;
    /** Drawn in the list of features, under the feature's own checkbox, while it is on, not in a subpanel of its own. */
    inline?: boolean;
    /**
     * Drawn too below the credential of a component of these kinds (0298: a reference library's key), in its subpanel,
     * told which (`beside`). A `you` panel only.
     */
    beside?: ComponentKind[];
    /**
     * A `you` panel's settings may be set otherwise than your default (0669): in a workspace, on this device, or both.
     * Its page then offers where (*For*), drawing it for the place chosen with `frame.you`. None: your default alone.
     * @since shell.settings 1.1
     */
    varies?: ('workspace' | 'device')[];
    /**
     * Draws it in `element`. While it waits for an answer before it can say what it holds, it says so with `data-waiting` on
     * what it has drawn so far (or on `element`), and what comes after it in Settings is not shown until it has its place.
     */
    mount(element: HTMLElement, panel: SettingsPanelFrame): () => void;
}
/** `shell.settings` 1.x, a contribution point: the shell's settings (0417 §1): `contribute(SHELL_SETTINGS, { place, label, mount })`. @since shell.settings 1.0 */
declare const SHELL_SETTINGS: _kuraa_writer_feature_kit.ContributionPoint<SettingsPanel>;
/**
 * Navigation's own, as a tab is given it: the workspace's files as navigation has them, opening, making, renaming,
 * moving and showing them. A navigation view is given it too (`shell.views`), so it is no one point's to tag.
 */
interface TabNavigation {
    /** The open workspace's name. */
    workspaceName(): string;
    /**
     * The open workspace's id ('' on a host of one folder alone; none while none is open): steady while its name settles
     * or is changed, and the same on every device of its people, so what a view keeps for a workspace in its settings for
     * you is kept by this (0379).
     */
    workspaceId(): string | undefined;
    files(): NavigationFile[];
    /**
     * The open workspace's files asked for and not come yet (0911): as it opens, for a while on a slow line. `files()` has
     * none meanwhile, and a view says they are coming rather than drawing nothing; `onChange` tells when they have come.
     * Since shell.views 1.3 and shell.tabs 2.2: a core before them gives none.
     */
    filesComing?(): boolean;
    /** Folders with permissions of their own (0069), by path ending in `/`: who reads, who may change, in words. */
    folders(): {
        path: string;
        readers?: string;
        writers?: string;
    }[];
    /** The open file. */
    selected(): string | null;
    /**
     * Be told when the files, the folders or the open file change. Returns how to stop. Where one file alone changed as
     * its document is edited (its title, its icon or its conflicts as they are typed, in a pane of this window), it is
     * given, as it is now (`files()` has it so too): a view may draw that one again, and ask nothing of the host for it,
     * as nothing else changed with it; any other change is told without one (0835). Since shell.views 1.2 and shell.tabs
     * 2.1: a core before them tells every change without one.
     */
    onChange(fn: (file?: NavigationFile) => void): () => void;
    /**
     * Be told of a place to show: a file or folder just made or moved there
     * (its folder should be open), or a folder renamed (`from` its old path).
     * Returns how to stop.
     */
    onReveal(fn: (path: string, from?: string) => void): () => void;
    /** Open a file: in place of what the pane worked in shows, unless `in` says otherwise (0192). */
    open(path: string, o?: {
        in?: OpenIn;
    }): void;
    /** Open a file at its first conflict. */
    openConflicts(path: string): void;
    /** The pointer rests on a file (null: it left): it is got ready ahead, to open sooner. */
    prefetch(path: string | null, now?: boolean): void;
    /** Nothing open: a blank page, a new document with no file until something is written in it (0097: the space below the files clicked). */
    blank(): void;
    /** A new document, in a folder (none: the top level), opened with the cursor in its text: its path once made, or null if it was not. */
    newFile(folder?: string): Promise<string | null>;
    /** A new folder, its name asked for, in a folder (none: the top level). */
    newFolder(parent?: string): void;
    /**
     * Files from outside the app (dropped from the computer's) to add to a folder ('' the top level), as files of
     * their own (0209, 0297): the images among them asked about as images pasted into a document are (their size, what is
     * removed from them, what they add to the workspace) and added, any other file added as it is, large ones or many
     * asked about first (0301); the first opened. `paths`, a dropped folder's files' paths in it, the folder's name
     * first (`Notes/2026/a.md`), one for each file, '' (or none) for a file dropped on its own. `emptyFolders`, a
     * dropped folder's folders with nothing in them (`Notes`, `Notes/drafts`: `droppedTree`'s), made as folders. Their
     * paths once added (none: cancelled, or none could be).
     */
    addFiles(folder: string, files: File[], paths?: string[], emptyFolders?: string[]): Promise<string[]>;
    /**
     * Copy files and folders of the workspace (1111; a folder's path ending in `/`) into a folder ('' the top level): each
     * a file of its own, a name taken there numbered. Their paths there (none: they could not be, the core having said
     * why). Since shell.views 1.4 and shell.tabs 2.3: absent from a core before them.
     */
    copyInto?(paths: string[], folder: string): Promise<string[]>;
    /** Rename a file (its title and name, for a document) or a folder (`path` ending in `/`). */
    rename(path: string): void;
    /**
     * Name a file as typed in its row (0310: a double-click): a document's title, its filename following it where it
     * followed it before; any other file's name, its folder kept. Its path then (the same if only its title changed, or
     * nothing did); null where it cannot be (no title, a name taken), the core having said why.
     */
    renameInPlace(path: string, name: string): Promise<string | null>;
    /** Delete a file, once the person says so. */
    remove(path: string): void;
    /**
     * Move a file or folder into a folder ('' for the top). `together`: several at once, `path` one of them, as one change
     * to undo; those there already stay. Since shell.views 1.6 and shell.tabs 2.6 (1118): a core before them moves `path` alone.
     */
    move(path: string, folder: string, together?: readonly string[]): void;
    /**
     * A folder's order (0093), as people arranged it: the names of its files and
     * folders ('' for the top level); null where it has none (shown by name).
     * What it does not name follows what it does.
     */
    order(folder: string): string[] | null;
    /**
     * Put a file or folder in a folder ('' for the top) at a place: moved there
     * if it is elsewhere, and the folder's order made `names` (the names of all
     * in it, as they are to be shown, its own among them). Whether it was done
     * (what went wrong is said). `together`: several at once, as `move`'s, all their names in `names`.
     */
    place(path: string, folder: string, names: string[], together?: readonly string[]): Promise<boolean>;
    /** A folder's order forgotten: shown by name again. */
    sortByName(folder: string): void;
    /** Features' marks on a file or a folder (`path` ending in `/`), as they are now (0093). */
    marks(path: string): FileMark[];
    /**
     * The core's menu for a file, a folder (`path` ending in `/`) or the top level (''), at a point. What it does to
     * several, it does to those `together` names, `path` among them (a view whose own cards or rows are chosen, 1117), or
     * to `path` alone where it names fewer than two; where it is not given, to those chosen in navigation with `path`
     * (`shownFiles`). `together` since shell.views 1.5 and shell.tabs 2.5: a core before them passes it over.
     */
    fileMenu(path: string, at: {
        x: number;
        y: number;
    }, together?: readonly string[]): void;
    /**
     * Show a folder ('' the top level) in the main area, in a folder view
     * (0096: `feature:view`, as `'corkboard:outline'`; none: the one last
     * shown, else the first there is). Whether it was: false where no
     * component gives a folder view.
     */
    showFolder(folder: string, view?: string, o?: {
        in?: OpenIn;
    }): boolean;
    /**
     * Show several files and folders chosen (0150: a folder's ending in `/`) in
     * the main area, together, in a folder view that offers selections
     * (`FolderTab.selection`; `view` as `feature:view`, else the one last shown
     * for a selection, else the first). Whether it was: false where none does,
     * or where the view asked for is not there (no other shown in its place).
     */
    showFiles(paths: string[], view?: string, o?: {
        in?: OpenIn;
    }): boolean;
    /** The files and folders shown together in the main area, if they are (0150), for navigation to mark them. */
    shownFiles(): string[] | null;
    /** The folder shown in the main area, if one is (0096), for navigation to mark it. */
    shownFolder(): string | null;
    /** A file's icon, as its type defines it (0023). */
    icon(file: NavigationFile): FileIcon | undefined;
}
/** What a folder's tab is given (0096): the folder it shows, or the files chosen, and the other views. @since shell.tabs 2.0 */
interface FolderTabFrame {
    /** The folder shown ('' the top level); '' too where it shows a selection. */
    folder(): string;
    /** The files and folders it shows, where it shows those chosen in navigation (0150), in the file tree's order; else null. */
    selection(): string[] | null;
    /** The folder views there are, to switch between (`feature:view`, and what each is called). */
    folderViews(): {
        key: string;
        label: string;
    }[];
    /** This view's own key (`feature:view`). */
    viewKey(): string;
    /**
     * Said by a view that has editors in it (documents as one text): an editor's command (find's ⌘F) done in the one
     * worked in last, or its first, for when the focus is in none; whether it could be. @since shell.tabs 2.4
     */
    editorCommands(run: (feature: string, id: string) => boolean): void;
    /**
     * Said by a view that has editors in it: the document worked in, as its editor gives it (`editor.embed`'s
     * `EmbeddedEditor.document`); null for none. What is about the open document (its ⋯ menu, the word count, the panels)
     * is about that one while the view is shown. Absent in a core from before it. @since shell.tabs 2.7
     */
    worksIn?(document: OpenDocument | null): void;
    readonly navigation: TabNavigation;
}
/** What a page's tab is given (0179): what it shows, as `showPage` was given it. @since shell.tabs 2.0 */
interface PageTabFrame {
    arg(): Json;
    readonly navigation: TabNavigation;
}
/**
 * A view of a folder in the main area (0096: a corkboard, an outline), offered on a folder's menu, shown in place of
 * the open document until a document is opened. @since shell.tabs 2.0
 */
interface FolderTab {
    shows: 'folder';
    id: string;
    /** What it is called on a folder's menu ('Corkboard'). */
    label: string;
    mount(element: HTMLElement, tab: FolderTabFrame): () => void;
    /** Whether it is offered for a folder ('' the top level): absent, for every folder. */
    offers?(folder: string): boolean;
    /** Whether it is offered for several files and folders chosen in navigation too (0150). */
    selection?: boolean;
    /** Whether a folder clicked in navigation is shown in it before the view last shown (0142). */
    first?(folder: string): boolean;
    /** Whether it is the only view offered for a folder (0164): the others are not, where one says so. */
    only?(folder: string): boolean;
}
/**
 * A page of a feature's own in the main area, in a document's place (0179: an item of a reference library, whole),
 * asked for by `showPage(id, arg)`, drawn anew for another `arg`, named by `arg.title` where it has one, else by its
 * label. @since shell.tabs 2.0
 */
interface PageTab {
    shows: 'page';
    id: string;
    /** What it is, for people: 'An item of your library'. */
    label: string;
    mount(element: HTMLElement, tab: PageTabFrame): () => void;
}
/** What opens in a tab beside documents (0417 §1, §2; 0423 §2): a folder's view, or a page. @since shell.tabs 2.0 */
type Tab2 = FolderTab | PageTab;
/** `shell.tabs` 2.x, a contribution point and provider contract, passed on by the folder tab's frame and `kuraa.page.window`: the shell's tabs (0417 §1): `contribute(SHELL_TABS_2, { shows: 'folder', … })`. @since shell.tabs 2.0 */
declare const SHELL_TABS_2: _kuraa_writer_feature_kit.ContributionPoint<Tab2>;
/**
 * shell.tabs 1's document tab: a document's surface, contributed to `shell.tabs` with `shows: 'document'`; since 2, a
 * contribution to `shell.document-surface` (`DocumentSurface`). Served: a component naming `shell.tabs` 1 has its
 * document tabs read as surfaces (0434 §5).
 * @since shell.tabs 1.0
 */
interface DocumentTab extends DocumentSurface {
    shows: 'document';
}
/** What opens in a tab in shell.tabs 1: a folder's view, a page, or a document's surface. @since shell.tabs 1.0 */
type Tab = FolderTab | PageTab | DocumentTab;
/**
 * `shell.tabs` 1.x, a contribution point and provider contract, passed on by the folder tab's frame and `kuraa.page.window`: the shell's tabs (0417 §1): `contribute(SHELL_TABS, { shows: 'folder', … })`. Served, through its
 * translation (0434 §4); new code contributes to `SHELL_TABS_2` and `SHELL_DOCUMENT_SURFACE`.
 * @since shell.tabs 1.0
 */
declare const SHELL_TABS: _kuraa_writer_feature_kit.ContributionPoint<Tab>;
/**
 * What the shell asks an open document to show (0423 §3): a search match (0089), a range of its text (offsets in its
 * source text, as a component's `openFile` gives them, 0082), its first conflict (0192: its count clicked), or the
 * start of its text, below its title (0303: a new document, the cursor put there). Asked before the document is open,
 * it is held by the shell and given once its surface says it is (`DocumentTabFrame.opened`).
 * @since shell.document-surface 1.0
 */
type Reveal = {
    kind: 'match';
    match: MatchTarget;
} | {
    kind: 'range';
    from: number;
    to: number;
} | {
    kind: 'conflict';
} | {
    kind: 'start';
};
/**
 * A document open in a tab, as its surface gives it back to the shell (0423 §3): the one object behind what other
 * surfaces read of it (`SurfaceDocument`, the ⋯ menu's `DocumentMenuContext`), Document settings, versions restored and
 * the core's commands on it. Its common reads are any editor's, whatever its engine (the owner's caveat on 0423's third
 * question): its path, type, header, text, selection in its source text, what to reveal. ProseMirror's view is one
 * member beside them, `view()`, null in a surface that is not ProseMirror's: a reader that needs it says so by asking
 * for it, and does without where there is none.
 * @since shell.document-surface 1.0
 */
interface OpenDocument {
    readonly path: string;
    readonly type: DocumentType;
    /** The selection, in its source text's positions (as its source map gives them); null while it is not ready. */
    selection(): {
        from: number;
        to: number;
    } | null;
    /**
     * ProseMirror's view, while it is ready; null while it opens (again), and in another engine's surface. ProseMirror's
     * shape (0434 §6), so `kuraa.prosemirror`'s: a surface giving it, or a reader asking it, names that point.
     * @since kuraa.prosemirror 1.2
     */
    view(): EditorView | null;
    /** The Source view is shown, not the rich one. */
    source(): boolean;
    /**
     * Its header (front matter), where its format has one and it is ready: changing it is an edit as any other. Its
     * block's text too (format-kit's `OpenDocumentHeader`), as a format's header form reads and writes it (Document
     * settings, 0423 step 4).
     */
    header(): OpenDocumentHeader | null;
    /** A component's state in its room (0082), as the room keeps it for the person; null where it keeps none. */
    state(feature: string): FeatureState | null;
    /** Be told when it changes: edited, the selection moved, a component's state changed, opened again. Returns how to stop. */
    onChange(fn: () => void): () => void;
    /** Show a match, a range of its text, its first conflict or the start of its text: once it is ready, if it is not yet. */
    reveal(at: Reveal): void;
    /** Do a command its format offers by name ('nextConflict', 'insertTable'): false where it has none, or it did not apply. */
    command(name: string): boolean;
    /** Do a component's `editor` command in it (0091), pressed outside it: false where none did. */
    run(feature: string, id: string): boolean;
    /** Its text now, as its file would be written; null while it is not ready. */
    text(): string | null;
    /** Make it read as `text`, as the person's edit, undoable (a version restored): false where it is not ready. */
    replaceText(text: string): boolean;
    /**
     * Put `text` in place of its source text from `from` to `to` (the positions `selection()` and `text()` count in,
     * UTF-16), as the person's edit, undoable; false where it is not ready. Read and replaced in one step (0907), so an edit
     * someone else made meanwhile is kept, where `text()`, an await and `replaceText()` would undo it. Throws a RangeError
     * for positions not within its text. Optional, as surfaces made before it give none: `replaceInDocument` asks it, or
     * does the same with `text()` and `replaceText()` where a surface has no `replaceRange`.
     * @since shell.document-surface 1.1
     */
    replaceRange?(from: number, to: number, text: string): boolean;
    /** The focus given to it, where the person was in it. */
    focus(): void;
    /** Where the person is in it, JSON its surface's own, for its tab to keep (`DocumentTabFrame.keep`); null while not ready. */
    place(): Json | null;
}
/**
 * What a document's tab gives the surface showing the document in it (0423 §3), in place of an editor's props and
 * events: what it shows, where the person was, the pane's state about it (worked in, its Source view, the formatting
 * bar), and what the surface tells the shell back (the document open, its title and conflicts ahead of the host). Who
 * may change the document is its room's (`Room.mayChange`). The shell keeps the rest around it: the crumbs, the ⋯
 * button and menu, the access, link and conflicts bars, the layer over it, the pane's foot.
 * @since shell.document-surface 1.0
 */
interface DocumentTabFrame {
    readonly path: string;
    readonly type: DocumentType;
    /** The tab it is shown in (0178), by its id; null where it is in none. */
    readonly tab: string | null;
    /** A new document with no file yet (0097): its room opens empty, its file made when there is first something in it. */
    draft(): boolean;
    /** Where the person was in it when it was last shown in this tab (0178, 0192), as the surface kept it; null for none. */
    place(): Json | null;
    /** Keep where the person is in it (JSON, the surface's own), as it is scrolled and as it goes: `place` gives it back. */
    keep(place: Json): void;
    /** Its pane is the one worked in (0178), where there are several. */
    active(): boolean;
    /** The Source view is shown in its pane (the ⋯ and View menus'), not the rich one. */
    source(): boolean;
    /** The formatting bar over the text is shown, as the person has it (0396). */
    formatBar(): boolean;
    /** Be told when `active`, `source` or `formatBar` change. Returns how to stop. */
    onChange(fn: () => void): () => void;
    /**
     * Resolves once the host has said which components are in use: a surface opens the document once with theirs (0341),
     * waiting for this a few seconds at most, not without them and again as they come.
     */
    readonly known: Promise<void>;
    /** The open document, once it is ready (requests held for it given then); null as it goes. */
    opened(document: OpenDocument | null): void;
    /** What the file list and the tab show of it ahead of the host: its title (null: none), its icon (0413), its conflicts. */
    said(what: {
        title?: string | null;
        icon?: string | null;
        conflicts?: number;
    }): void;
    /** The band over the text, where the formatting bar goes on a computer (0396); null where there is none now. */
    top(): HTMLElement | null;
    /** The pane's foot, above a phone's keyboard (0314, 0342); null where there is none now. */
    foot(): HTMLElement | null;
}
/**
 * A surface opening documents in a tab (0423 §2): the editor, or another kind of document surface. The shell draws a
 * document's tab by the first that opens its type (Kuraa's own editor first), keeps the frame around it, and is given
 * the open document back (`DocumentTabFrame.opened`): `contribute(SHELL_DOCUMENT_SURFACE, { id, label, mount })`.
 * @since shell.document-surface 1.0
 */
interface DocumentSurface {
    id: string;
    /** What it is called, for people: 'Editor'. */
    label: string;
    /** Whether it opens documents of this type: absent, every type. */
    opens?(type: DocumentType): boolean;
    mount(element: HTMLElement, tab: DocumentTabFrame): () => void;
    /**
     * A past version of a document, or the copy of an outside edit the host kept beside it (0037), drawn in the tab in its
     * place (0423 §5: read-only views are the editor's), given what the shell fetched: read, compared with now, restored
     * by the shell. Absent: the shell says no surface in use shows past versions.
     */
    version?(element: HTMLElement, version: DocumentVersionFrame): () => void;
}
/** A version from a document's history, as the shell gives a surface to draw it (`DocumentSurface.version`). @since shell.document-surface 1.0 */
interface DocumentVersionCommit {
    hash: string;
    author: string;
    date: string;
    subject: string;
    coAuthors: {
        name: string;
    }[];
    /** The file's path in it; another than the document's before a rename. */
    path: string;
    /** Changes not kept (0072: made by someone who may not change the file), and the rest. */
    kind: 'autosave' | 'merge' | 'commit' | 'not-kept';
}
/**
 * What the shell gives a document's surface to draw a past version with (`DocumentSurface.version`): the version, fetched,
 * and what is done with it, the shell's (going back, restoring it as an edit to the live document).
 * @since shell.document-surface 1.0
 */
interface DocumentVersionFrame {
    /** The document's path now. */
    path: string;
    type: DocumentType;
    /** The version from its history; null for an outside edit's copy. */
    commit: DocumentVersionCommit | null;
    /** The path of the outside edit's copy shown, where that is what this is. */
    outside: string | null;
    /** Shown compared with now at once (Compare on an outside edit's note). */
    compare: boolean;
    /** The document's text in that version. */
    text: string;
    /** Whether it is the active pane's (what features show on it is drawn only there). */
    active(): boolean;
    /** The document's text as it is now, in its pane; null where it is not open. */
    now(): string | null;
    /** Whether this person may make the document read as this version (0066). */
    mayRestore(): boolean;
    /** A file kept beside the document then, by its suffix, for what features show on it (`companions`). */
    companions(suffix: string): Promise<{
        person: string;
        text: string;
    }[]>;
    /** Back to the document as it is now. */
    back(): void;
    /** The document made to read as this version (asked first), as an edit to the live document. */
    restore(): void;
}
/**
 * `shell.document-surface` 1.x, a contribution point and provider contract, passed on by the surface's frame and the document's menu (`opened()`): a document's surface (0434 §5: split out of `shell.tabs`): `contribute(SHELL_DOCUMENT_SURFACE, { id, label,
 * mount })`. The page reads it only where its component's manifest names the point.
 * @since shell.document-surface 1.0
 */
declare const SHELL_DOCUMENT_SURFACE: _kuraa_writer_feature_kit.ContributionPoint<DocumentSurface>;
/**
 * `text` with what is from `from` to `to` replaced by `put` (0907): a RangeError where they are not whole positions
 * within it, `from` before or at `to`. The one check of `OpenDocument.replaceRange`'s positions.
 * @since shell.document-surface 1.1
 */
declare function splicedText(text: string, from: number, to: number, put: string): string;
/**
 * Put `text` in place of an open document's source text from `from` to `to` (0907): its surface's `replaceRange`, or,
 * where a surface gives none, its text read, changed and given back to it in the same step, which keeps an edit made
 * meanwhile as `replaceRange` does. False where it is not ready; a RangeError for positions not within its text.
 * @since shell.document-surface 1.1
 */
declare function replaceInDocument(doc: OpenDocument, from: number, to: number, text: string): boolean;
/**
 * What navigation gives a view, beside its own component's context: the workspace's files as navigation shows them,
 * the open file, what is done to files there, and the folder views to show them in, as a tab has them (`shell.tabs`).
 * It says five things the page's context says too its own way: `files` (with a new document's row before it has a
 * file), `place` and `newFile` (shown at once, the new document opened with the cursor in it), `order` and
 * `showFolder`.
 * @since shell.views 1.0
 */
type ViewNavigation = TabNavigation;
/**
 * A way of seeing the workspace's files (0087, 0424): the file tree, the Library, Devices. It shows them; what is done to
 * them is the core's. The shell gathers the views, keeps their keys, and gives them, ready to draw, to whichever surface
 * is in the navigation region (`SurfaceFrame.navigation.views()`): the sidebar, or another. @since shell.views 1.0
 */
interface NavigationView {
    /** Its id among its component's views. */
    id: string;
    label: string;
    /** Its icon, drawn as a file's is (thin strokes on a 16 by 16 grid), where navigation offers views as icons. */
    icon?: FileIcon;
    /**
     * Keys that show it, as key bindings write them ('Mod-Shift-e'): a command of its own (`view:<id>`), bound while its
     * component is in use, refused where something else has them, and listed on the shortcuts sheet.
     */
    keys?: string;
    /** What the shortcuts sheet says its keys do: "Show <label>", if not said. */
    help?: string;
    /** Drawn into `element` where navigation gives it room; returns how to take it down. */
    mount(element: HTMLElement, navigation: ViewNavigation): () => void;
    /** What it adds to the ＋ menu, after the core's New file and New folder (a manuscript's New chapter). */
    newItems?(navigation: ViewNavigation): FeatureMenuEntry[];
    /**
     * Whose it is (0429): `'workspace'`, a way of seeing the open workspace's files (the file tree, a manuscript's
     * chapters); `'person'`, a place of the person's that is the same whichever workspace is open (the Library, Devices),
     * offered by navigation beside the workspaces, what is done there going into the open one. Absent: `'workspace'`.
     * @since shell.views 1.1
     */
    scope?: 'workspace' | 'person';
}
/** `shell.views` 1.x, a contribution point and provider contract, passed on by the navigation frame (`NavigationRegion.views()`): the shell's views (0424): `contribute(SHELL_VIEWS, { id, label, mount })`. @since shell.views 1.0 */
declare const SHELL_VIEWS: _kuraa_writer_feature_kit.ContributionPoint<NavigationView>;
/**
 * The page's menus drawn another way (0369: the System's), the chosen item said; null from `draw`: not this one (the
 * page draws it).
 * @since shell.popup-menus 1.0
 */
interface PopupMenusProvider {
    draw(menu: PopupMenu): Promise<string | null> | null;
}
/** `shell.popup-menus` 1.x, a contribution point: the page's pop-up menus (0369): `contribute(SHELL_POPUP_MENUS, { draw })`. @since shell.popup-menus 1.0 */
declare const SHELL_POPUP_MENUS: _kuraa_writer_feature_kit.ContributionPoint<PopupMenusProvider>;
/**
 * What an editor's @ searches and puts in the bibliography (0177): `citing()` gives the Library's contract's
 * `EditorReferences` (0428 §1: citing's types are its provider's), which the editor hands to a format's editor module
 * that cites as the service it names (the Library's `CITING_SERVICE`).
 * @since shell.citing 1.0
 */
interface CitingProvider {
    citing(): object;
}
/** `shell.citing` 1.x, a contribution point and provider contract, passed on by `kuraa.page` (`provider('citing')`): the editors' citing (0177): `contribute(SHELL_CITING, { citing })`. @since shell.citing 1.0 */
declare const SHELL_CITING: _kuraa_writer_feature_kit.ContributionPoint<CitingProvider>;
/**
 * The workspace's search (0156): navigation's field, and what it finds, drawn where navigation puts it.
 * @since shell.search 1.0
 */
interface ShellSearch {
    /** What the field says while empty ("Search"). */
    placeholder: string;
    /** How it finds things, for the field's tooltip. */
    hint?: string;
    /** Keys that put the cursor in the field; bound as a command's are. */
    keys?: string;
    /** What the shortcuts sheet says its keys do: the placeholder, if not said. */
    help?: string;
    /** Drawn while nothing is typed too (0217), not only once something is. */
    empty?: boolean;
    /** Draw what is found for the field's query into `element`, as it changes; returns how to take it down. */
    mount(element: HTMLElement, field: SearchField): () => void;
}
/** `shell.search` 1.x, a contribution point and provider contract, passed on by the navigation frame (`NavigationRegion.search()`): the workspace's search (0156): `contribute(SHELL_SEARCH, { placeholder, mount })`. @since shell.search 1.0 */
declare const SHELL_SEARCH: _kuraa_writer_feature_kit.ContributionPoint<ShellSearch>;
/**
 * A link followed in a document, asked before the core opens it: true from `openLink`, taken.
 * @since shell.open-link 1.0
 */
interface LinkOpener {
    openLink(href: string, from: string | null): boolean;
}
/** `shell.open-link` 1.x, a contribution point and provider contract, passed on by `kuraa.page.window` (`openLink()`): links followed in documents: `contribute(SHELL_OPEN_LINK, { openLink })`. @since shell.open-link 1.0 */
declare const SHELL_OPEN_LINK: _kuraa_writer_feature_kit.ContributionPoint<LinkOpener>;
/**
 * Which file in a folder is its text (0147), by its name among `names`; null: none. The same choice as the host's
 * `kuraa.folder-text`, one slot for both halves.
 * @since shell.folder-text 1.0
 */
interface FolderTextProvider {
    folderText(folder: string, names: readonly string[]): string | null;
}
/** `shell.folder-text` 1.x, a contribution point and provider contract, passed on by `kuraa.page.files` (`folderText()`): a folder's text on the page (0147): `contribute(SHELL_FOLDER_TEXT, { folderText })`. @since shell.folder-text 1.0 */
declare const SHELL_FOLDER_TEXT: _kuraa_writer_feature_kit.ContributionPoint<FolderTextProvider>;
/**
 * The kind of file New document (＋) makes in a folder ('' the top level), by its extension (`.Rmd`); null: the usual one,
 * as is one no format here offers. Asked as the document is made, so it answers at once. The same choice as the host's
 * `kuraa.draft-text`, which begins its text: one slot for both halves.
 * @since shell.new-document 1.0
 */
interface NewDocumentProvider {
    extension(folder: string): string | null;
}
/** `shell.new-document` 1.x, a contribution point: the kind of a folder's new documents (1143; the slot, `draftText`): `contribute(SHELL_NEW_DOCUMENT, { extension })`. @since shell.new-document 1.0 */
declare const SHELL_NEW_DOCUMENT: _kuraa_writer_feature_kit.ContributionPoint<NewDocumentProvider>;
/**
 * `shell.theme-editor` 1.x, a contribution point: a theme made or changed (0212), in a window opened from Settings › You › Theme: not a slot, as a person's, with no workspace open as with
 * one; each in use is offered there, by its name. Version 1: `contribute(SHELL_THEME_EDITOR, { label, mount })`.
 * @since shell.theme-editor 1.0
 */
declare const SHELL_THEME_EDITOR: _kuraa_writer_feature_kit.ContributionPoint<ThemeEditorPanel>;
/**
 * What a feature provided the page (0417 §7) before each slot became a point of its own (0434 §5): `popupMenus`
 * (`shell.popup-menus`), `citing` (`shell.citing`), `search` (`shell.search`), `openLink` (`shell.open-link`),
 * `folderText` (`shell.folder-text`), `themeEditor` (`shell.theme-editor`).
 *
 * @since shell.providers 1.0
 */
interface ShellProviders {
    popupMenus?: PopupMenusProvider;
    citing?(): object;
    search?: ShellSearch;
    openLink?(href: string, from: string | null): boolean;
    folderText?(folder: string, names: readonly string[]): string | null;
    themeEditor?: ThemeEditorPanel;
}
/** The page's slots, by name. @since shell.providers 1.0 */
type ProviderSlot = keyof ShellProviders;
/**
 * `shell.providers` 1.x, a contribution point: the shell's providers (0417 §1, §7), retired (0434 §5): name each provider's point instead
 * (`contribute(SHELL_SEARCH, { … })`). @since shell.providers 1.0
 */
declare const SHELL_PROVIDERS: _kuraa_writer_feature_kit.ContributionPoint<ShellProviders>;

/** `kuraa.rooms` 2.x, a service point of the core's, always given: the documents' rooms: `ctx.service(KURAA_ROOMS)`. @since kuraa.rooms 2.0 */
declare const KURAA_ROOMS: CoreServicePoint<RoomsService>;
/** The documents' rooms (`kuraa.rooms` 2.0). @since kuraa.rooms 2.0 */
interface RoomsService {
    /**
     * Open a document's room: its host's content, with what was typed here and never reached the host carried in (0136:
     * from a room that was replaced, from the file's room under the name it had before a rename, from a page closed
     * offline). `draft`: a new document with no file yet (0097), its room empty, its file made when there is first
     * something in it. `tab`: the document tab it is drawn in (0423 step 4), whose pane holds it (its standing, its
     * access, its edits on their way, as the pane shows them); absent, held by none. Close it (`close`) as it goes: one
     * the part leaves open is closed as the part stops (1000 K5).
     * @may workspace.live
     * @since kuraa.rooms 2.0
     */
    open(path: string, options?: {
        draft?: boolean;
        tab?: DocumentTabFrame;
    }): Room;
    /**
     * Whether a document's room opens here now: the workspace lists its file, as a type the page opens. A file just made
     * may not be listed yet (its room would not open): an editor embedded for it waits until it is.
     * @since kuraa.rooms 2.0
     */
    opens(path: string): boolean;
}
/** Someone in the room: a person on a device, or this page itself (`self`, its other editors of it too). @since kuraa.rooms 2.0 */
interface RoomPeer {
    name: string;
    color: string;
    /** This person here, in this page (another pane's editor of the same document is this person, not someone else). */
    self: boolean;
}
/** How a room stands, as the core keeps it (what the shell shows). @since kuraa.rooms 2.0 */
interface RoomStanding {
    connection: 'connecting' | 'connected' | 'disconnected' | 'unauthorized';
    /** Who is here (awareness). */
    peers: RoomPeer[];
    /** Edits made here that the host has not acknowledged. */
    unsent: number;
    /** When the host last wrote the room to its file (ISO); null where unknown. */
    written: string | null;
    /** The last commit that holds it, and when (ISO); null where unknown. */
    committed: {
        commit: string;
        at: string | null;
    } | null;
    /** Saving paused (git busy outside the app) or failing, in the host's words; null while it works (0037). */
    saving: {
        state: 'paused' | 'failing';
        message: string;
    } | null;
}
/**
 * A document's room, open (`kuraa.rooms` 2.0): its base, engine-neutral, and ProseMirror's adapter over it
 * (`kuraa.prosemirror`'s, 0434 §6). The same
 * object until it is closed; replaced (`onReplaced`), it is closed and opened again.
 * @since kuraa.rooms 2.0
 */
interface Room {
    readonly path: string;
    /**
     * Resolves once the host's content has arrived (or this page's cache of it), with what was typed and never reached
     * the host carried in (0136). Rejects where it cannot be opened.
     */
    readonly ready: Promise<void>;
    /** How it stands now. */
    standing(): RoomStanding;
    /** Be told as it changes. Returns how to stop. */
    onStanding(fn: (standing: RoomStanding) => void): () => void;
    /**
     * A component's state in the room (0082), as yours: null where it keeps none for you (not seeded from your file:
     * nothing you do there would be kept). Once `ready`.
     */
    state(feature: string): FeatureState | null;
    /** Be told when the room is seeded for a component after it opened (one turned on meanwhile). Returns how to stop. */
    onSeeded(fn: () => void): () => void;
    /**
     * Be told what a service of the host says of the document in its room, on the service's word: the run broker's of its
     * runs on `kuraa.runs` (`RUNS_WORD`, `kuraa.running`), say. Whoever has the room hears it, as it has every component's
     * state in it (`state`): a room is handed from part to part (the editor's to the runner that matches its chunks), and
     * the word is the host's to everyone in the room. Returns how to stop.
     * @since kuraa.rooms 2.1
     */
    onWord(word: string, fn: (message: Json) => void): () => void;
    /**
     * Whether the person may change the document (0066), as the core has it from the host: until the host has said, not,
     * unless nothing could say otherwise (a document just made here, a workspace not shared, which has no rules). Followed
     * as the rules change, on this device or another, and as the document becomes a link's alone (0191). An editor shows
     * it, not editable, while it may not: the host keeps only what the person may change, whatever is sent.
     */
    mayChange(): boolean;
    /** Be told as that changes. Returns how to stop. */
    onMayChange(fn: (may: boolean) => void): () => void;
    /**
     * Resolves once the host has said whether the person may change it, or could not be asked: `mayChange` is what holds
     * from then on, no longer what is shown until it is known. For what changes a document just opened (1115).
     * @since kuraa.rooms 2.2
     */
    readonly mayChangeSaid: Promise<void>;
    /** The file as it is on disk (the preview while the room connects, the Source view's base); '' for a draft. */
    fileText(): Promise<string>;
    /** Each person's companion file of this document with this suffix (0082), as their own files hold them. */
    companions(suffix: string): Promise<{
        person: string;
        text: string;
    }[]>;
    /**
     * Be told when the room was replaced (another device's room taken in its place, a branch switched, the person's
     * access code changed): close it and open the document again, where the person was. What was typed in it and never
     * reached the host is carried into the next (0136). Returns how to stop.
     */
    onReplaced(fn: () => void): () => void;
    /**
     * Be told when its file was renamed or moved (to `to`) or deleted (null), here or on another device: the room is
     * closed for good. The core follows it in the panes; what was typed and never reached the host goes to the room of the
     * file where it went as this one is closed. Returns how to stop.
     */
    onGone(fn: (to: string | null) => void): () => void;
    /**
     * ProseMirror's binding to the room, for a document of this schema: the core's one copy of y-prosemirror. Once
     * `ready`. ProseMirror's shape, so `kuraa.prosemirror`'s (0434 §6): `kuraa.rooms` 1 had it.
     * @since kuraa.prosemirror 1.2
     */
    prosemirror(options: {
        schema: DocumentType['schema'];
    }): ProseMirrorRoom;
    /** Close it: the connection let go of; a room gone hands what was typed to the file where it went. */
    close(): void;
}
/**
 * The rooms' service in `kuraa.rooms` 1 (0434 §2, §6): the same shape as 2's, a room's `prosemirror` given whatever
 * its manifest names, where 2 has it `kuraa.prosemirror`'s. What a part whose manifest names `kuraa.rooms` 1 is given,
 * through its translation (translate/kuraa-rooms-1.ts).
 * @since kuraa.rooms 1.0
 */
type RoomsService1 = RoomsService;

/** `kuraa.code` 1.x, a service point of the core's, always given: a document's code (0092). @since kuraa.code 1.0 */
declare const KURAA_CODE: CoreServicePoint<CodeService>;
/**
 * The open document's code session (0011, 0092), where its type runs code: the
 * session on the host that runs its chunks, as this client follows it. The
 * chunks, their code and their run keys are the core's (its node views); a
 * component offers the rest: each chunk's run controls and output (0322),
 * running everything, stopping, starting again, the packages.
 */
interface CodeService {
    /** The open document's session, or null (none open, or its type runs no code). */
    session(): CodeSession | null;
    /** Be told when the open document's session is another (a document opened, closed). Returns how to stop. */
    onSession(fn: () => void): () => void;
    /**
     * Draw each runnable code chunk's run controls and output (0322): asked as each is shown, it fills `chunk.actions`
     * and `chunk.output` until the stop it returns is called (the chunk gone, or drawing stopped). The first component's
     * to draw takes every chunk; where none does, a chunk has neither, and its run keys (CODE_RUN_KEYS) do nothing.
     * Returns how to stop drawing.
     */
    drawChunks(draw: (chunk: CodeChunkView) => () => void): () => void;
    /**
     * A document's runner, for the editor that finds and draws its chunks (0423 §4): its room's (`kuraa.rooms`), told what
     * the host runs and where (0368) and the runs it reports. Running code's since 1000 M2 (`code.runner`, which an editor
     * asks now), asked by the core for this: until Running code is in use, one that runs and draws nothing, becoming its
     * runner as it comes. Null where its document's type runs no code.
     * @since kuraa.code 1.1
     */
    runner(room: Room): DocumentRunner | null;
}
/**
 * A runnable code chunk as an editor finds it in its document (by its type's hints), for its runner
 * (`DocumentRunner.setChunks`). Its code's hash is the runner's to make.
 * @since kuraa.code 1.1
 */
interface CodeChunkFound {
    /** Where it is in the document (its node's position). */
    pos: number;
    /** Its place among the document's runnable chunks. */
    index: number;
    /** The engine its header names (`r`), its label where it has one, and its header as written. */
    engine: string;
    label: string | null;
    header: string;
    code: string;
}
/** What draws code chunks' run controls and output (`CodeService.drawChunks`' function). @since kuraa.code 1.1 */
type CodeChunkDrawer = (chunk: CodeChunkView) => () => void;
/**
 * A document's runner (`CodeService.runner`, 0423 §4): which run is which chunk's, how each stands, running them. The
 * editor tells it the chunks it finds, a moment after each edit, and draws each through the component that draws chunks
 * (`drawer`); what the host runs, where, and the outputs kept with the document are the core's.
 * @since kuraa.code 1.1
 */
interface DocumentRunner {
    /** The document's chunks, as the editor finds them now: the runs the host reported matched to them again. */
    setChunks(chunks: readonly CodeChunkFound[]): void;
    /** The place among the runnable chunks of the chunk at a position, as last set; undefined where none was there. */
    indexAt(pos: number): number | undefined;
    /** Whether chunks of an engine (`r`) run at all, here or on another device for this one (0368), available now or not. */
    canRun(engine: string): boolean;
    /** Why code cannot run now, though an engine would run it, in words; null where it can. */
    unavailable(): string | null;
    /**
     * How the chunk at a position stands, but for what its drawing was refused (`CodeChunkRun.error`, its drawer's): null
     * where it cannot run here. `found`: the chunk there as the editor reads it now, asked only where it is not among those
     * last set (one just made).
     */
    stands(pos: number, found?: () => CodeChunkFound | null): Omit<CodeChunkRun, 'error'> | null;
    /** Run a chunk, or part of it (a line, a selection). Rejects, saying why, where the host refuses. */
    run(chunk: CodeChunkFound, part?: string): Promise<void>;
    /** Run the chunks above the one at a position with these places (`CodeChunkKey.index`), in order. */
    runFirst(pos: number, chunks: number[]): Promise<void>;
    /** Interrupt the document's session on this device, and drop the runs queued there. */
    interrupt(): Promise<unknown>;
    /** Clear the output of the chunk at a position, for everyone. */
    clear(pos: number): Promise<void>;
    /** Be told when how its chunks stand may have changed. Returns how to stop. */
    onChange(fn: () => void): () => void;
    /** What draws chunks' run controls and output now (the first component's to say it does), or none. */
    drawer(): CodeChunkDrawer | null;
    /** Be told when what draws chunks may be another. Returns how to stop. */
    onDrawer(fn: () => void): () => void;
}
/** Which chunk it is, as runs name chunks (CodeChunkState). */
interface CodeChunkKey {
    label: string | null;
    /** Its place among the document's runnable chunks. */
    index: number;
    /** The hash of its code as it now reads. */
    codeHash: string;
    /**
     * The state a session reaches by running the document from the top down to it, in order, from a fresh start (0842):
     * a hash of the key above it and its code and options, as it now reads. Absent from steps a session ran.
     * @since kuraa.code 1.2
     */
    key?: string;
}
/** The state of a session where nothing has run (0842): the key above a document's first chunk. @since kuraa.code 1.2 */
declare const CODE_FRESH_STATE = "fresh";
/** A step a session ran: which version of which chunk, and whether in full. */
interface CodeStep extends CodeChunkKey {
    complete: boolean;
}
/** A code chunk's place among the others, and what ran before its output and in its session (CodeChunkRun.chunk). */
interface CodeChunkState {
    chunk: CodeChunkKey & {
        engine: string;
    };
    /** The chunks above it that its engine runs, in document order, as they now read. */
    above: CodeChunkKey[];
    /** What its session had run before its output shown was made, or null (no output, or one from before this was kept). */
    outputAfter: CodeStep[] | null;
    /** What its engine's session here will have run once the runs queued are done; null where that is not known here. */
    session: CodeStep[] | null;
    /** The key of the state above it (0842): the last of `above`'s, or CODE_FRESH_STATE. @since kuraa.code 1.2 */
    from?: string;
    /**
     * How its output shown was made (0842): its chunk's key and the key above it as it ran, and the state its session held
     * as it began (null: what no reading of the document makes). Null where there is no output, or one without keys.
     * @since kuraa.code 1.2
     */
    output?: {
        key: string;
        from: string;
        at: string | null;
    } | null;
    /**
     * The state its engine's session here will hold once the runs queued are done (`at`, as `output`'s), the states its
     * engine keeps (`kept`, by key) and whether it keeps any (`keeps`): a run whose `from` is kept starts from it. Null
     * where not known here. @since kuraa.code 1.2
     */
    state?: {
        at: string | null;
        kept: string[];
        keeps: boolean;
    } | null;
}
/**
 * A runnable code chunk, for a component to draw its run controls and output (CodeService.drawChunks). What its run
 * calls cannot start (the host refuses, say) is said in `state().error` until the next.
 */
interface CodeChunkView {
    /** In its header, before Copy: its run controls. */
    readonly actions: HTMLElement;
    /** Below its code (hidden as it is given): its output. */
    readonly output: HTMLElement;
    /** How it stands; null while it cannot run here (no engine runs its language). */
    state(): CodeChunkRun | null;
    /** Be told when how it stands may have changed. Returns how to stop. */
    onChange(fn: () => void): () => void;
    /** Run it, as it now reads. */
    run(): void;
    /** Run the chunks above it with these places (CodeChunkKey.index), in order: those to run first. */
    runFirst(chunks: number[]): void;
    /** Interrupt its session on this device, and drop the runs queued there. */
    interrupt(): void;
    /** Clear its output, for everyone. */
    clear(): void;
}
/** How a code chunk stands (CodeChunkView.state). */
interface CodeChunkRun {
    /** Which it is, the chunks above it, and what its output and its session ran after (0320). */
    chunk: CodeChunkState;
    /** Its latest finished run, whose outputs are shown. */
    last: CodeRun | null;
    /**
     * A run waiting or under way: here, or on another device of the workspace (its `device` says which: 0062), not this
     * one's to stop unless this one asked it there (`askedHere`, 0368).
     */
    pending: CodeRun | null;
    /** `pending` is a run this device asked another to run (0368): stopped from here as its own runs are. */
    askedHere?: boolean;
    /** Its code has changed since `last` ran. */
    stale: boolean;
    /** Why code cannot run now, though an engine would run it (where it runs is not available), or null. */
    unavailable: string | null;
    /**
     * The device it is run on when run from here, where not this one (0368: one that runs it for this one), and whether
     * it is online now (else the run waits for it); null: run here.
     */
    runsOn?: {
        device: string;
        online: boolean;
    } | null;
    /** Why its latest run, clear or interrupt asked for here could not be done, or null. */
    error: string | null;
}
/** A run of a code chunk (CodeChunkRun), as the host reports it. */
interface CodeRun {
    id: string;
    /**
     * Which chunk it ran, as it read then, and whether only part of it (a line or a selection); its key and the key
     * above it then (0842, @since kuraa.code 1.2).
     */
    chunk: {
        label: string | null;
        index: number;
        codeHash: string;
        partial?: boolean;
        key?: string;
        from?: string;
    };
    state: 'queued' | 'running' | 'done' | 'failed' | 'interrupted' | 'cancelled';
    /** What it produced, in order. */
    outputs: CodeOutput[];
    /** Who ran it. */
    by: {
        name: string;
        color: string;
    };
    /** The device of the workspace it ran on, where another than this one (0058). */
    device?: string;
    /** Waiting on this device until `device`, which would run it, is online (0368). */
    waiting?: boolean;
    queuedAt: string;
    finishedAt: string | null;
    ms: number | null;
}
/** A piece of a chunk's output (CodeRun.outputs). */
type CodeOutput = {
    type: 'text' | 'message' | 'warning' | 'error' | 'note';
    text: string;
} | {
    type: 'image';
    mime: string;
    data: string;
    width: number;
    height: number;
} | {
    type: 'table';
    columns: string[];
    types: string[];
    data: string[][];
    rownames: string[] | null;
    nrow: number;
    ncol: number;
};

/** A theme editor (0212): drawn in a window of the core's for it, opened from Settings › You's theme chooser (1008). */
interface ThemeEditorPanel {
    /** What it is called where it is offered ("Theme editor"). */
    label: string;
    mount(element: HTMLElement, ctx: ThemeEditorContext): () => void;
}
/** A theme a theme editor's theme may be based on (0566): its key, its name, and the group it is listed in. */
interface ThemeEditorBase {
    key: string;
    label: string;
    group?: string;
}
/**
 * What a theme editor is given (0212): the theme to start from and the core's ways of showing and keeping one. The
 * core keeps the themes, checks each before it is shown or kept (themeProblem), and chooses the one kept.
 */
interface ThemeEditorContext {
    /**
     * What to start from: a copy of a theme (Kuraa's own is `{ label: … }` with nothing else), and its id if it is one
     * of the person's own, which `save` then replaces; null for a theme of theirs made anew.
     */
    start: {
        theme: Theme;
        own: string | null;
        /** The fonts it brings as files (0212, step 3), their bytes in its `fontFiles`' order, from wherever it is kept. */
        fonts(): Promise<ArrayBuffer[]>;
        /**
         * The scheme the page is in as the editor opens (light or dark, as chosen in Settings, else the system's): the one
         * to edit first, so the page stays as it was until the person picks the other (0563).
         * @since shell.theme-editor 1.2
         */
        scheme?: 'light' | 'dark';
        /**
         * The theme it is based on (0566), by its key in `bases` and its name: what the editor shows the theme's changes
         * from, and puts a value back to. Where its key is not in `bases` (gone, or not on this computer), Kuraa's own is
         * shown in its place, saying so. Unsaid: Kuraa's own.
         * @since shell.theme-editor 1.3
         */
        base?: ThemeEditorBase;
    };
    /**
     * The themes it may be based on (0566): Kuraa's own first (key ''), then Kuraa's others, a host's and the person's
     * own (but the one being edited), each with the group the theme chooser lists it in. Unsaid: Kuraa's own alone.
     * @since shell.theme-editor 1.3
     */
    bases?: ThemeEditorBase[];
    /**
     * One of `bases`, by its key: its theme and the fonts it brings (as `start.fonts`), for the editor to take what the
     * person has not changed from it; null where it is gone.
     * @since shell.theme-editor 1.3
     */
    base?(key: string): Promise<{
        theme: Theme;
        fonts(): Promise<ArrayBuffer[]>;
    } | null>;
    /**
     * The page shown in a theme while it is edited, in a scheme (light or dark, whatever the system is in), the fonts it
     * brings from the bytes given (in its `fontFiles`' order); null: as chosen.
     */
    preview(theme: Theme | null, scheme?: 'light' | 'dark', fonts?: ArrayBuffer[]): void;
    /**
     * Keep it as one of the person's own, with the fonts it brings (replacing `start.own`, if given), and choose it; else
     * what is wrong with it, in words. Called as often as it changes (Kuraa's editor saves as it goes, 0405), the
     * fonts written again only when they are other bytes; and as the editor is left, from its dispose, still kept.
     * Where only its colours cannot be read (0559), it is kept all the same: those of each such scheme held back as its
     * draft, which `start.theme` gives again, the version kept last's (or the app's own) in use meanwhile; `held` says
     * why, as the theme check does (since shell.theme-editor 1.1). `base`: the key in `bases` of the theme it is based
     * on now (0566), kept beside it, never in it (since shell.theme-editor 1.3; unsaid, as it was).
     */
    save(theme: Theme, fonts?: ArrayBuffer[], base?: string): Promise<{
        id: string;
        held?: string;
    } | {
        problem: string;
    }>;
    /**
     * The theme of the person's own that `save` made while this editor was open (`start.own` null: a new theme, or a
     * copy) forgotten, with its fonts, and the theme chosen as the editor opened chosen again: for an editor back where
     * it started (Kuraa's, by Revert or Undo, 0409), as if nothing had been changed. Nothing where `save` made none; a
     * `save` after it makes one anew.
     */
    forget(): Promise<void>;
    /**
     * Whether it has changes it could not keep, and why, in words (`save` refused them: the theme's store not reached,
     * say; colours that cannot be read are kept as a draft, 0559); null once it has none. Told as that changes.
     * Its window's Done does not leave while there are such changes: it says why, beside a way to leave without them
     * (0557). Optional: an older core has none.
     * @since shell.theme-editor 1.1
     */
    unsaved?(why: string | null): void;
    /** Leave the editor: its window closed, the page shown in the theme chosen. */
    done(): void;
}

/**
 * The service (`kuraa.page.notifications` 1.0): the device's list, and what is made of it. Every workspace's and every
 * component's, so only for a part whose manifest says it may (`"may": ["notifications.read"]`).
 * @since kuraa.page.notifications 1.0
 */
interface PageNotificationsService {
    /**
     * The list as last read: what waits first (conditions, the most pressing first), then what happened (events, the
     * newest first). Empty before it is read.
     * @may notifications.read
     */
    now(): readonly NotificationListed[];
    /**
     * Told each time the list changes. Returns how to stop.
     * @may notifications.read
     */
    onChange(fn: (list: readonly NotificationListed[]) => void): () => void;
    /** These seen (by their keys in the list): no longer new, here and on the person's other devices. */
    seen(keys: readonly string[]): Promise<void>;
    /** One dismissed: an event gone, a condition out of the mark and the bar while it stays in the list. */
    dismiss(key: string): Promise<void>;
    /** A button of one pressed, answered by who raised it; what it refuses the page says, in its words. */
    act(key: string, action: string): Promise<void>;
    /**
     * One opened: seen, and what it is about shown (its document, in its workspace; what the window knows of, as the
     * window shows it). False where it is about nothing that opens.
     */
    open(key: string): boolean;
    /** The name of the workspace one is of, where that is not the one open in this window; null otherwise. */
    workspaceOf(key: string): string | null;
    /**
     * Whether this device interrupts its person (1114 §7: *Notifications on this device*: the system's notifications);
     * the list stays either way. Null where it is not this page's to say (the device keeps no settings of its own, or
     * the page is not its owner's). @since kuraa.page.notifications 1.1
     */
    here(): Promise<boolean | null>;
    /** That turned on or off, for the device: kept at once. Rejects where it is not this page's to say. @since kuraa.page.notifications 1.1 */
    setHere(on: boolean): Promise<void>;
}
/** `kuraa.page.notifications` 1.x, a service point of the core's, always given: the device's notifications. @since kuraa.page.notifications 1.0 */
declare const KURAA_PAGE_NOTIFICATIONS: CoreServicePoint<PageNotificationsService>;
/** The frame the list is drawn in (a popover from the mark; a sheet at a phone's width). @since shell.notifications 1.0 */
interface NotificationsFrame {
    /** Close it (something in it was opened). */
    close(): void;
}
/**
 * The list of the device's notifications, drawn by one part (1114 §2).
 * @since shell.notifications 1.0
 */
interface NotificationsList {
    /**
     * Draw the list in the element, which the shell places and takes away (Escape, a press elsewhere, its mark pressed
     * again). Returns how to stop.
     */
    mount(element: HTMLElement, frame: NotificationsFrame): () => void;
}
/**
 * `shell.notifications` 1.x, a contribution point: the list of the device's notifications, opened from the mark, from
 * the menu and from the bar's "and more": `contribute(SHELL_NOTIFICATIONS, { mount })`. The first in use draws it;
 * with none, the mark opens what it names.
 * @since shell.notifications 1.0
 */
declare const SHELL_NOTIFICATIONS: _kuraa_writer_feature_kit.ContributionPoint<NotificationsList>;

/**
 * A region of the window (0417 §2): `navigation`, the column at the left (the sidebar), one surface at a time;
 * `side`, the right-hand column (the inspector's); `beside`, next to the open document (today's side panels); `foot`,
 * a low strip at the page's foot, for a count or a status (0120), each beside the others, shown while the page is alone
 * too. A surface in a region stays until it is closed. @since shell.surfaces 2.0
 */
type SurfaceRegion = 'navigation' | 'side' | 'beside' | 'foot';
/**
 * A place in the window's layer, for what comes and goes (0417 §2): `dialog`, over the whole page, modal (quick open);
 * `over`, over the open document's top left (the Outline's); `over-editor`, over an editor's top right, each editor
 * its own (find's bar). One surface at a time in each: one opened closes the one before. @since shell.surfaces 2.0
 */
type SurfaceLayer = 'dialog' | 'over' | 'over-editor';
/** Where the shell places a surface: in a region, or in the layer. @since shell.surfaces 2.0 */
type SurfacePlace = {
    region: SurfaceRegion;
    layer?: never;
} | {
    layer: SurfaceLayer;
    region?: never;
};
/**
 * A surface's form on a small screen (0294's widths), which the shell uses where the window is that narrow:
 *
 * - `drawer`: drawn out from the window's left edge over the page, at a phone's width (700px and less);
 * - `sheet`: a sheet over the page's lower part, as wide as the page, below 900px;
 * - `full`: the whole window, at a phone's width;
 * - `hidden`: not shown at a phone's width (navigation's own menu stands in for one in `navigation`).
 *
 * Where not said: a drawer in `navigation`, a sheet in `side` and `beside`, and in the layer as on a computer.
 * @since shell.surfaces 2.0
 */
type SurfaceNarrow = 'drawer' | 'sheet' | 'full' | 'hidden';
/** How a surface is opened by its keys: a command the shell makes for it. @since shell.surfaces 2.0 */
interface SurfaceOpens {
    /**
     * The command's id among its feature's commands (a menu names it as `{ command }`): the surface's id after its
     * feature's where not said (`open`, for `quickopen.open`; the feature's id, for a surface named by it alone). Not one
     * of the feature's own `commands`.
     */
    command?: string;
    /**
     * Its keys, as key bindings write them ('Mod-p'): checked against the one keyboard map as the feature comes into
     * use, and refused where something else has them already (the app, a format's editor, another feature), which
     * Settings › Components says.
     */
    keys?: string;
    /** What the shortcuts sheet says its keys do: its label where not said; false: not listed. */
    help?: string | false;
    /** Whether its keys close it while it is open (true where not said). False: opened again (`onShown`). */
    toggle?: boolean;
}
/**
 * The frame the shell keeps around a surface, as the surface is given it. What a frame in a region or a layer has of
 * its own: the navigation region's, the core's navigation (`navigation`); the over-editor layer's, its editor
 * (`editor`). @since shell.surfaces 2.0
 */
interface SurfaceFrame {
    /** The surface's id. */
    readonly id: string;
    /** What it was last opened with (`ctx.window.open(id, arg)`); undefined, opened by its keys, or in a region. */
    arg(): Json | undefined;
    /**
     * Be told when it is opened again while it is open (its keys where it does not toggle, `ctx.window.open`), with what
     * it was opened with; in the navigation region, when navigation is shown again after being put away. Returns how to
     * stop.
     */
    onShown(fn: (arg: Json | undefined) => void): () => void;
    /** Closed now, by the surface itself (its ×, a choice made): focus given back. In `navigation`: put away. */
    close(): void;
    /** Whether its narrow form is in use now (the window is as narrow as its form is for). */
    narrow(): boolean;
    /**
     * The editor it is over, in the over-editor layer; null elsewhere. ProseMirror's view, so `kuraa.prosemirror`'s (0434
     * §5): a surface reading it names that point.
     * @since kuraa.prosemirror 1.2
     */
    readonly editor: EditorView | null;
    /**
     * The open document, beside which it is drawn (in `beside`, `side`, `foot`, and the `over` and `dialog` layers);
     * null in `navigation` and over an editor. Its members say "none" while no document is open.
     */
    readonly document: SurfaceDocument | null;
    /**
     * In the dialog layer: while held, Escape and a click outside do not close it (something it started is under way, as
     * an import). Elsewhere it does nothing.
     */
    hold(on: boolean): void;
    /**
     * The core's navigation, in the navigation region (the workspace, its connection, the core's menus, the views,
     * putting navigation away); null elsewhere.
     */
    readonly navigation: NavigationRegion | null;
}
/** The open document, as a surface beside it is given it (`SurfaceFrame.document`). @since shell.surfaces 2.0 */
interface SurfaceDocument {
    /** Its path, if one is open (it changes: `onChange` says when); the document's while a version is shown in its place. */
    path(): string | null;
    /**
     * Its live view, while it is open and ready; null while a version is shown in its place. ProseMirror's view, so
     * `kuraa.prosemirror`'s (0434 §5): a surface reading it names that point. As `opened()?.view()` gives it, where the
     * open document's surface is ProseMirror's.
     * @since kuraa.prosemirror 1.2
     */
    view(): EditorView | null;
    /** Its state for the surface's feature, while it is open. */
    state(): FeatureState | null;
    /** Its header (front matter), where its format has one and it is open and ready; changing it is an edit as any other. */
    header(): OpenDocumentFields | null;
    /** When it was last written to its file, and how many edits made here have not reached the host yet. */
    sync(): {
        path: string;
        writtenAt: string | null;
        unsynced: number;
    } | null;
    /** Be told when it changes: another is opened, it is edited, its state changes, a version is shown. Returns how to stop. */
    onChange(fn: () => void): () => void;
    /** Show a version of it in its place (0317), read only; null, the document again. */
    showVersion(version: DocumentVersion | null): void;
    /** The version shown in its place (its id), if one is. */
    shownVersion(): string | null;
    /**
     * The open document as its surface gives it (`OpenDocument`, 0423 §3): its common reads, any editor's, and the view
     * beside them; null while none is open or ready, and while a version is shown in its place.
     */
    opened(): OpenDocument | null;
}
/**
 * What the core gives a surface in the navigation region (`SurfaceFrame.navigation`): the workspace, its connection, the
 * core's menus, the search, the views, and putting navigation away. Everything here is the core's: navigation only
 * places it. @since shell.surfaces 2.0
 */
interface NavigationRegion {
    /**
     * The open workspace's name (with none open: what to call the list of
     * workspaces), and whether there is a menu of workspaces (workspaceMenu) to
     * offer: none on a host of one folder alone. `id`: the open workspace's ('' on
     * a host of one folder alone; none while none is open): steady while its name
     * settles as it opens, or is changed, so what navigation keeps for it (the view
     * shown, 0176) is kept by this. `search`: where the workspace has its search (0878, a parameter of the workspace's):
     * a view opened over the files (`view`, 0276), or built in above them (`built-in`, 0877: a notes workspace's);
     * absent from a core before it, a view.
     * @since shell.surfaces 2.6 (`search`)
     */
    workspace(): {
        name: string;
        open: boolean;
        menu: boolean;
        id?: string;
        search?: 'view' | 'built-in';
    };
    connection(): ConnectionInfo;
    /** Be told when the workspace, its connection, the views, the surfaces' buttons, navigationHidden(), navigationButton() or windowButtons() change. Returns how to stop. */
    onChange(fn: () => void): () => void;
    /**
     * The core's menu of workspaces (switch, add, sync, Settings), under an element; `more`, navigation's own items,
     * drawn below the workspaces and apart from them (0429: the person's views). One of `more` checked is the place
     * navigation shows, and the open workspace is then not checked, so the menu has one ✓. With no menu of workspaces
     * (`workspace().menu` false), `more` alone.
     */
    workspaceMenu(at: HTMLElement, more?: WorkspaceMenuItem[], 
    /**
     * `chosen`: told of a workspace chosen from this menu, the open one too, before it is opened (0429: navigation
     * then shows it, leaving a person's view).
     * @since shell.surfaces 2.0
     */
    o?: {
        chosen?(id: string): void;
        /**
         * The workspaces alone, to choose among: none to add, no Settings, not `more` (0429: *Into ▾* above a view of yours).
         * @since shell.surfaces 2.0
         */
        workspacesOnly?: boolean;
        /**
         * `false`: no Settings at the menu's foot, navigation drawing its own button for it beside the menu's (0770).
         * @since shell.surfaces 2.5 (a core before it keeps its Settings there)
         */
        settings?: boolean;
    }): void;
    /** Settings, opened at the open workspace (with none open, at yours): for navigation's own button for it (0186). */
    settings(): void;
    /**
     * The sync's trouble (`connection().trouble`, 0377), pressed: the workspace synced again at once, and Settings opened
     * where the trouble is seen to (its devices, or its online copy).
     */
    syncTrouble(): void;
    /**
     * The core's ＋ menu (New file, New folder…, and what the views add), under an element; pressed again, it closes.
     * `first`, items before the core's, apart from them (0568: navigation's views, at the shown one's name, its menu and
     * ＋'s one). @since shell.surfaces 2.3 (`first`; a core before it shows its own items alone)
     */
    newMenu(at: HTMLElement, first?: WindowMenuItem[]): void;
    /** Whether ＋'s menu is open (for its button's aria-expanded). */
    newMenuOpen(): boolean;
    /** A new document, at once (0097: ＋): opened with the cursor in its text, no file until something is written in it. */
    newDocument(): void;
    /** The keys for a new document (0156), as key bindings write them: 'Mod-n' in the desktop app (its File menu's), 'Mod-Alt-n' in a browser, which keeps ⌘N for a window. */
    newDocumentKeys(): string;
    /**
     * Where `newDocument` makes it (0378): where the person is, the folder shown or the open file's folder, as a path
     * with no `/` at the end; '' for the top level. For ＋'s tooltip, to say so.
     */
    newDocumentIn(): string;
    /**
     * Whether the person may make a file where `newDocument` makes it (0508): not someone who only reads the workspace,
     * nor in a folder whose permission names others. Where not, navigation offers no ＋. Absent from a core before it:
     * offered. @since shell.surfaces 2.1
     */
    mayMakeHere?(): boolean;
    /**
     * A new document by its title, where `newDocument` makes it, made and opened, the cursor in its text (1108: Return in
     * the search built in, with nothing found); one there already by that name opened instead. Whether it was: false where
     * it could not be made, once that is said. Absent from a core before it. @since shell.surfaces 2.9
     */
    newNamed?(title: string): Promise<boolean>;
    /** The workspace's surfaces beside the document with an icon (`Surface.icon`), to offer as buttons. */
    panelButtons(): {
        feature: string;
        id: string;
        label: string;
        keys?: string;
        icon: FileIcon;
    }[];
    /** One of `panelButtons` pressed: its surface opened, or asked again where it is open. */
    askPanel(feature: string, id: string): void;
    /**
     * The workspace's search (0156), where a feature in use has one: what its
     * field says while empty, what it finds (a tooltip), and the keys that put
     * the cursor in it; whether it is drawn while nothing is typed too (`empty`,
     * 0217). Null: no search to offer.
     */
    search(): {
        placeholder: string;
        hint?: string;
        keys?: string;
        empty?: boolean;
    } | null;
    /** What the search finds for what is in the field, drawn into an element (by the search's feature); returns how to take it down. */
    mountSearch(element: HTMLElement, field: SearchField): () => void;
    /** Be told when the search's keys are pressed (⇧⌘F): put the cursor in the field. Returns how to stop. */
    onSearchAsked(fn: () => void): () => void;
    /**
     * The navigation views that are on, from every feature (their contributions to `shell.views`, 0424), each to draw
     * where navigation chooses; `keys`: those that show it, where it has any it was given (0176); `scope`, whose it is
     * (0429, `NavigationView.scope`; shell.surfaces 1.1), `'workspace'` where the view does not say.
     */
    views(): {
        key: string;
        label: string;
        icon?: FileIcon;
        keys?: string;
        scope?: 'workspace' | 'person';
        mount(element: HTMLElement): () => void;
    }[];
    /**
     * Be told when a view is asked for by its keys (0176), by its key (`feature:view`): navigation shows it, with the
     * focus in it. The core shows navigation first, if it was put away. Returns how to stop.
     */
    onViewAsked(fn: (key: string) => void): () => void;
    /**
     * Move a file or folder into a folder ('' for the top), as a drop on navigation; with those dragged `together` with it,
     * where several are, since shell.surfaces 2.10 (1118).
     */
    move(path: string, folder: string, together?: readonly string[]): void;
    /** Hide navigation (0168): put away, until it is shown again by its keys, or by the core's quiet button where it was. */
    hideNavigation(): void;
    /** Show navigation again, put away. */
    showNavigation(): void;
    /** Whether navigation is put away (0168). */
    navigationHidden(): boolean;
    /** The keys that hide navigation and show it again ('Mod-\\'), as key bindings write them. */
    navigationKeys(): string;
    /**
     * Whether the core draws the button that puts navigation away and shows it again, in the window's row above it
     * (0514): navigation then draws none of its own. It changes with the window's width (`onChange` says so). Absent, a
     * core that does not: navigation draws its own. A core since 0565 answers false: navigation draws its own.
     * @since shell.surfaces 2.1
     */
    navigationButton?(): boolean;
    /**
     * Room, in px, that navigation leaves at its top line's left for the window's own buttons, where the window's title
     * bar is drawn over the page (a Mac's, 0514) and navigation's column runs to the window's top (0565); 0 where there
     * are none. Navigation lets the window be dragged by what in that line is not a control. `onChange` says when it
     * changes (full screen, the window's width). Absent, a core that draws a row over navigation for them.
     * @since shell.surfaces 2.2
     */
    windowButtons?(): number;
}
/**
 * What a surface draws, into the element of its frame, and how to stop: told how it closed (`escape`, `away`: the
 * shell closed it, its editor gone, another opened in the layer as `replaced`; `done`: its own `close`), once it is off
 * the page and focus is back where the shell gives it. A transient surface is drawn each time it opens; one in a
 * region, while it is in place. @since shell.surfaces 2.0
 */
type SurfaceMount = (element: HTMLElement, surface: SurfaceFrame) => ((how: WindowClosing) => void) | void;
/** A surface (0417 §2): a contribution to `shell.surfaces`. @since shell.surfaces 2.0 */
interface Surface {
    /**
     * Its id, as `ctx.window.open` names it: its feature's id (`quickopen`, `sidebar`), or that, a dot, and a name of its
     * own (`find.bar`). One id is one surface: a second by the same id is refused.
     */
    id: string;
    /** What it is called: the frame's label for a screen reader, its command's name, the shortcuts sheet's line. */
    label: string;
    place: SurfacePlace;
    /** Its keys, and the command that opens it. Without: opened by `ctx.window.open` alone (or in place, in a region). */
    opens?: SurfaceOpens;
    /** Its form on a small screen. */
    narrow?: SurfaceNarrow;
    /**
     * About the open document (beside it, closed while none is open, and its command offered only then), or the
     * workspace (the default). `shown`: open beside a file shown as it is too (a PDF); `versions`: open while a version of
     * the document is shown in its place.
     */
    about?: 'document' | 'workspace';
    shown?: boolean;
    versions?: boolean;
    /** Its icon, drawn as a file's is: a workspace's surface in `beside` with one is offered as a button where navigation is. */
    icon?: FileIcon;
    /**
     * In the navigation region: whether it is the workspace's navigation, offering the workspaces and Settings (the
     * default). False: a bar of its own there, and the core's menu stays at the upper left.
     */
    navigation?: boolean;
    /**
     * The frame's role where its place's is not what it is ('search', for find's bar). Its place's: `navigation` in the
     * navigation region, `complementary` in `side` and `beside`, `dialog` in the dialog layer, `region` over the document
     * or an editor.
     */
    role?: string;
    /**
     * The points it offers (0418 §5), declared in its feature's `/contract`, which other components contribute to: each
     * provided by its feature's manifest.
     */
    offers?: readonly ContributionPoint[];
    /** Drawn into its frame's element, given the frame: its feature's context is in `definePage`'s closure. */
    mount: SurfaceMount;
}
/** `shell.surfaces` 2.x, a contribution point and provider contract, passed on by the navigation frame and `kuraa.page.window`: the shell's surfaces (0417 §2): a feature contributes one with `contribute(SHELL_SURFACES_2, …)`. @since shell.surfaces 2.0 */
declare const SHELL_SURFACES_2: ContributionPoint<Surface>;
/**
 * A surface in shell.surfaces 1: the same shape as 2's, its frame's editor view (`SurfaceFrame.editor`) and the open
 * document's (`SurfaceDocument.view()`) given whatever its manifest names, where 2 has them `kuraa.prosemirror`'s
 * (0434 §5). Served: a component naming `shell.surfaces` 1 is taken to name `kuraa.prosemirror` 1.2 too.
 * @since shell.surfaces 1.0
 */
type Surface1 = Surface;
/**
 * `shell.surfaces` 1.x, a contribution point and provider contract, passed on by the navigation frame and `kuraa.page.window`: the shell's surfaces (0417 §2): `contribute(SHELL_SURFACES, …)`. Served, through its translation (0434
 * §4); new code contributes to `SHELL_SURFACES_2`.
 * @since shell.surfaces 1.0
 */
declare const SHELL_SURFACES: ContributionPoint<Surface>;
/** Whether an id is one a feature may give a surface: its own, or its own, a dot, and a name. */
declare const surfaceIdOf: (feature: string, id: string) => boolean;

/**
 * Text with case set aside, each character where it was: a character whose lower case is longer (İ, a Turkish
 * capital, becomes i and a combining dot) is kept as it is, so a place found in the folded text is the same place in
 * the text itself. With toLowerCase alone, every match after such a character was a character late (0136).
 */
declare function foldCase(text: string): string;
/** Where `query` occurs in `text`, each occurrence's start, case set aside unless `caseSensitive` (foldCase). */
declare function occurrences(text: string, query: string, caseSensitive: boolean): number[];
/**
 * Where a search match is in a text (found in it, by line): on its line, or the nearest line that has the phrase,
 * the occurrence nearest where it was. Null where no line has it.
 */
declare function matchInText(text: string, target: MatchTarget): {
    line: number;
    column: number;
    inLine: number[];
    offset: number;
} | null;

export { CODE_FRESH_STATE, CODE_RUN_KEYS, FILE_DRAG, KURAA_BACKUPS, KURAA_BLOCKS, KURAA_CODE, KURAA_CODE_2, KURAA_DOCUMENTS, KURAA_FILE_MARKS, KURAA_FORMATS, KURAA_PAGE_NOTIFICATIONS, KURAA_PUBLICATIONS, KURAA_RENDERS, KURAA_ROOMS, KURAA_RUNNING, KURAA_SYNC_STATE, KURAA_TOOLS, POINTS, RUNS_WORD, SERVED, SHELL_CITING, SHELL_DOCUMENT_SURFACE, SHELL_FOLDER_TEXT, SHELL_MENUS, SHELL_MENUS_2, SHELL_NEW_DOCUMENT, SHELL_NOTIFICATIONS, SHELL_OPEN_LINK, SHELL_POPUP_MENUS, SHELL_PROVIDERS, SHELL_SEARCH, SHELL_SETTINGS, SHELL_SURFACES, SHELL_SURFACES_2, SHELL_TABS, SHELL_TABS_2, SHELL_THEME_EDITOR, SHELL_VIEWS, TRANSLATIONS, WORKSPACE_BIBLIOGRAPHY, checkedPagePart, definePage, droppedFiles, droppedItems, droppedTree, foldCase, hashText, isPage, matchInText, occurrences, openIn, replaceInDocument, splicedText, surfaceIdOf };
export type { BackupKindView, BackupService, BackupView, Backups, BlockClaim, BlockDrawn, BlockEditor, BlockNeed, BlocksService, ChunkOutput, ChunkRef, CitingProvider, CodeChunkDrawer, CodeChunkFound, CodeChunkKey, CodeChunkRun, CodeChunkState, CodeChunkView, CodeOutput, CodeRun, CodeService, CodeService2, CodeSession, CodeSessionStatus, CodeStep, ComponentKind, ConnectionInfo, CoreHost, CoreService, CoreServicePoint, DialogOptions, DocumentFiles, DocumentHeader, DocumentMenuContext, DocumentRunner, DocumentRuns, DocumentService, DocumentSurface, DocumentTab, DocumentTabFrame, DocumentVersion, DocumentVersionCommit, DocumentVersionFrame, DragEdge, DragHitbox, DragItem, DragProgress, DragTarget, Dragged, DropPlace, DroppedFile, DroppedItem, EditorCommand, Elsewhere, FeatureCommandItem, FeatureMenuEntry, FeatureMenuItem, FeatureMenuNote, FeatureServiceName, FeatureState, FeatureWindow, FileDrag, FileDropTarget, FileMark, FileMarks, FileState, FolderTab, FolderTabFrame, FolderTextProvider, FormatsService, FormatsService1, HelpItem, LinkOpener, MadeFrom, MadeWorkspace, MatchTarget, Moment, NameInFiles, NavigationFile, NavigationRegion, NavigationView, NewDocumentProvider, NotificationsFrame, NotificationsList, OpenDocument, OpenDocumentFields, OpenIn, PackageInfo, PackageResult, Page, PageContext, PageContext5, PageDrag, PageFiles, PageFunction, PageNotificationsService, PageOptions, PagePart, PageSettings, PageTab, PageTabFrame, PageWindow, PageYou, PaletteCommand, PopoverOptions, PopupMenusProvider, ProviderSlot, PublicationService, Publications, PublishedPage, RenderFormat, RenderFormatInfo, RenderInfo, RenderService, RenderState, Reveal, Room, RoomPeer, RoomStanding, RoomsService, RoomsService1, RunBasis, RunInfo, RunRecord, RunRequest, RunSessionInfo, RunSessionState, RunState, RunStep, RunningService, RunsWord, SearchField, SentComment, SettingsPanel, SettingsPanelFrame, SettingsPanelPlace, SettingsPlace, ShellCommand, ShellMenus, ShellMenus1, ShellProviders, ShellSearch, Surface, Surface1, SurfaceDocument, SurfaceFrame, SurfaceLayer, SurfaceMount, SurfaceNarrow, SurfaceOpens, SurfacePlace, SurfaceRegion, SyncLevel, SyncReason, SyncStanding, SyncState, SyncStateService, Tab, Tab2, TabNavigation, ThemeEditorBase, ThemeEditorContext, ThemeEditorPanel, ToolService, ToolState, TreeInstruction, TreeItemMode, ViewNavigation, WayToOpen, WindowAnchor, WindowChoice, WindowClosing, WindowMenuItem, WindowMount, WindowTransient, WorkspaceMenuItem };
