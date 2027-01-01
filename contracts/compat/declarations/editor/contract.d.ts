import * as _kuraa_writer_feature_kit from '../feature-kit/index.js';
import { OpenDocument, OpenDocumentFields, FeatureState, FeatureMenuEntry, FeatureMenuItem } from '../page-kit/index.js';
import { Node, Mark, Schema } from 'prosemirror-model';
import { WorkspaceFiles, FilePlaces, FileSelection, PageLayer } from '../format-kit/index.js';
import { FormatCommands } from '../prosemirror-kit/index.js';
import { Transaction, Plugin } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';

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

/**
 * The editor component's own points and service (0423 step 4), at their versions: provided by its manifest
 * (`@kuraa-writer/text-editor`'s `provides`), as a component's own points are, no longer the core's. `editor.footer`,
 * `shown.places` and `shown.view` are the core's still (feature-kit's `POINTS`), declared here until they are the shell's.
 */
declare const POINTS: Readonly<{
    readonly 'editor.plugins': "1.6";
    readonly 'editor.overTitle': "1.1";
    readonly 'editor.underTitle': "1.0";
    readonly 'editor.embed': "1.4";
}>;
/** What a feature shows beside the cursor (`EditorParts.atCursor`): a few words, then what can be done. @since editor.plugins 1.0 */
interface FeatureAtCursor {
    /** The place in the document it is beside. */
    pos: number;
    /** What it is, for those who cannot see it (its toolbar's label): 'Link'. */
    label: string;
    /** What it says, cut short where it is long: where the link goes. */
    text: string;
    /** Its words in full, when pointed at. */
    title?: string;
    /** What can be done there. */
    items: FeatureMenuItem[];
    testid?: string;
    /** Its words' test id. */
    textTestid?: string;
}
/** A mark in the margin, beside the line its place is on. The client keeps marks clear of each other. @since editor.plugins 1.0 */
interface MarginItem {
    /** Stable while it stays, so it is drawn once. */
    key: string;
    /** Its place in the document. */
    pos: number;
    /** What it says: a few characters, or for a tag a short name. */
    label: string;
    /**
     * A mark drawn as line art in place of its label (0129): strokes in a 16×16
     * box, as a file's icon is, in its `color` (the text's where it has none). */
    icon?: FileIcon;
    /** What it says when pointed at. */
    title?: string;
    color?: string;
    /**
     * How it is drawn: a mark (a few characters: the default), or a tag (a short
     * name, as a code's, as wide as it needs up to the room beside the text, cut
     * short there, its title saying it in full). */
    kind?: 'mark' | 'tag';
    /** Drawn as pointed at: what it is about is pointed at in the text, say. */
    active?: boolean;
    /** Pointed at, and then no longer: to show what it is about. */
    hover?(on: boolean): void;
    /** Clicked: given the mark as drawn, to open something beside it. */
    run?(element: HTMLElement): void;
    /**
     * Its test id, in place of the editor's own (`feature-mark`, `feature-tag`): a mark unlike the others (0791: the
     * margin's ＋ to comment on the selection). @since editor.plugins 1.2
     */
    testid?: string;
}
/**
 * An open document, as a contribution to `editor.plugins` is given it: the live one, or a past version (read only).
 * @since editor.plugins 1.0
 */
interface EditorDocument {
    path: string;
    type: DocumentType;
    schema: Schema;
    /**
     * A past version, or a document this person may not change: the document is shown, not changed. What is theirs to
     * say about it (their own annotations) they may, where `state` is given.
     */
    readOnly: boolean;
    /**
     * The live document's state for the contributing component (its room's), shared with everyone in it; null for a past
     * version, or where nothing you do here would be kept (you have no identity yet, or the room keeps none of yours).
     */
    state: FeatureState | null;
    /**
     * Everyone's own files beside the document by a suffix, with their text: as they are (for people with no device in
     * the room) or, for a past version, as they were then.
     */
    companions(suffix: string): Promise<{
        person: string;
        text: string;
    }[]>;
    /** Places in a document and in its text, for the document as it is in `doc` (with its text, from the type). */
    sourceMap(doc: Node): SourceMap;
    /** Ask the editor to draw again what it draws for the contribution (the margin, the selection's actions). */
    redraw(): void;
    /**
     * Follow a link from this document, by its address as written, as ⌘-click on it does: a component's, else the core's
     * (a web address, a file). Absent where nothing is followed from (a past version).
     */
    openLink?(href: string): void;
    /** What the document's format offers by name (⌘K's `editLink`, …), to be done in its editor: none for a past version. */
    format: FormatCommands;
    /**
     * Whether a transaction came from the room (someone else, the host, a merge, the disk) or from undo and redo, not
     * from this person's own edit here: what a plugin that keeps something (0586 §7: a shape's guard) lets through. Absent
     * for a past version, where nothing is edited. @since editor.plugins 1.1
     */
    isRemote?(tr: Transaction): boolean;
    /**
     * The documents shown as one text with this one, itself among them (0148: the Text view's), the same object for each
     * of them: what a component does over them all (find's bar, 1115). Absent for a document shown on its own.
     * @since editor.plugins 1.4
     */
    together?: DocumentsTogether;
}
/**
 * Documents shown one after another as one text by a component's view (0148), each in an editor of its own, made as it
 * is read: given with each editor (`EmbedOptions.together`), and by it to what works in it (`EditorDocument.together`).
 * Since editor.embed 1.1 and editor.plugins 1.4.
 */
interface DocumentsTogether {
    /** Their paths, in the order shown, those with no editor yet among them. */
    paths(): string[];
    /**
     * A document's editor made, where it has none yet: whether it is open (`EmbeddedEditor.opened`). False where it is
     * not among them, or could not be opened.
     */
    open(path: string): Promise<boolean>;
    /**
     * The view's element for what goes over an editor's top right, in place of each editor's own: at the top of what the
     * view shows, however far it is scrolled, so that what is over one document stays as another is gone to.
     */
    over(): HTMLElement | null;
}
/**
 * The room beside the text, as the margin is drawn (`EditorParts.margin`).
 * @since editor.plugins 1.3
 */
interface MarginRoom {
    /**
     * A narrow pane (480px or less: a phone's): the right margin is a mark's width, with no room for a tag's name; a
     * component draws marks there, saying what they are about when opened, in place of tags.
     */
    narrow: boolean;
}
/** What a contribution does in one open document. @since editor.plugins 1.0 */
interface EditorParts {
    /** ProseMirror plugins: decorations, keys. After the format's, before the editor's generic ones. */
    plugins?(): Plugin[];
    /** Marks for the margin beside the text, each at a place in the document; given the room there (1.3). */
    margin?(view: EditorView, room?: MarginRoom): MarginItem[];
    /**
     * What can be done with the selected text, while there is a selection: in the text's right-click menu on a computer
     * (0791), in the bar at the editor's foot on a touch screen (0343).
     */
    selectionActions?(view: EditorView): FeatureMenuEntry[];
    /**
     * What can be done at a place in the text, with text selected or not (1134: the document split there): in the text's
     * right-click menu on a computer, after what is done with the selection, the cursor put there first.
     * @since editor.plugins 1.6
     */
    placeActions?(view: EditorView): FeatureMenuEntry[];
    /**
     * How this document does its component's `editor` commands (0091), by id: true if it did. Their keys are bound in the
     * editor, while it has the focus.
     */
    commands?: {
        [id: string]: (view: EditorView) => boolean;
    };
    /**
     * What it shows beside the cursor (0250: the link the cursor is in), drawn by the editor under the line, or over it
     * where the selection's actions are under it; one at a time, the first contribution's to offer one. Asked as the
     * selection moves, only while the editor has the focus and the document may be changed.
     */
    atCursor?(view: EditorView): FeatureAtCursor | null;
    /** The document closed, or the component gone out of use. */
    destroy?(): void;
}
/** A contribution to `editor.plugins`: what it does in each open document, given the document. @since editor.plugins 1.0 */
interface EditorPlugins {
    open(document: EditorDocument): EditorParts;
    /**
     * That it puts marks in the margin (`EditorParts.margin`): in a narrow pane, where there is no margin otherwise, every
     * document's text then leaves them their room, marked or not, so that no line is wrapped again as the first mark
     * comes or as the document opens. Absent, the room is made only while there is a mark. @since editor.plugins 1.5
     */
    marksMargin?: boolean;
}
/** `editor.plugins` 1.x, a contribution point: the editor's plugins: `contribute(EDITOR_PLUGINS, { open(document) { … } })`. @since editor.plugins 1.0 */
declare const EDITOR_PLUGINS: _kuraa_writer_feature_kit.ContributionPoint<EditorPlugins>;
/**
 * The document a part of the line under its title is drawn for (0375), and its header. @since editor.underTitle 1.0
 */
interface TitleDocument {
    /** The document it is drawn for. */
    path(): string;
    /** Its live view, while it is ready. */
    view(): EditorView | null;
    /** Its header (0094), while it is ready; changing it is an edit everyone sees, undone as any. */
    header(): OpenDocumentFields | null;
    /** Whether the person may not change it here (what they set is not kept): show, do not offer to change. */
    readOnly(): boolean;
    /** Be told when it is edited, or whether it may be changed changes. Returns how to stop. */
    onDocument(fn: () => void): () => void;
}
/**
 * A part of the line under the open document's title (0375: a set's fields), where its format draws a title. The line
 * is the editor's: its parts side by side in the order components are listed, hidden while every part is empty. Not
 * part of the document. @since editor.underTitle 1.0
 */
interface UnderTitlePart {
    /** Its id among its component's parts. */
    id: string;
    /** Whether it is drawn for this document; absent, for every one. Asked as the document is opened. */
    shows?(path: string): boolean;
    /** Draw it into `element`; returns how to take it down. Drawing nothing takes no room. */
    mount(element: HTMLElement, document: TitleDocument): () => void;
}
/** `editor.underTitle` 1.x, a contribution point: the line under the title: `contribute(EDITOR_UNDER_TITLE, { id, mount })`. @since editor.underTitle 1.0 */
declare const EDITOR_UNDER_TITLE: _kuraa_writer_feature_kit.ContributionPoint<UnderTitlePart>;
/**
 * A button a part of the band over the title offers in the row above the title (Add cover; Comment, 0530). @since
 * editor.overTitle 1.0 (`id`, `title` and `changes` since 1.1)
 */
interface OverTitleOffer {
    /** What it says: 'Add cover'. */
    label: string;
    /** Done when it is clicked; given the button. */
    run(from: HTMLElement): void;
    /** Which of the part's offers it is, where it offers several (`offers`). @since editor.overTitle 1.1 */
    id?: string;
    /** What it does, said in full: its tooltip, and its name to a screen reader ('Comment on the document'). @since editor.overTitle 1.1 */
    title?: string;
    /**
     * Whether what it does changes the document (Add cover: its header); absent, it does. False for what is the
     * person's own about it, kept apart from it (a comment on it): offered where the document may not be changed too,
     * and after those that change it. @since editor.overTitle 1.1
     */
    changes?: boolean;
}
/**
 * What a part of the band over the title (0414) is given: what a part of the line under it is, the document's files,
 * and the row above the title to offer something in. @since editor.overTitle 1.0
 */
interface OverTitleDocument extends TitleDocument {
    /** The workspace's files as the document reaches them (an image's address); null where there is no host to ask. */
    documentFiles(): WorkspaceFiles | null;
    /**
     * What the part offers in the row above the title, as a button beside Add icon (Add cover, while there is none), or
     * null for nothing; each call in place of the one before. Shown while the pointer is over the title's area or the row
     * has the focus; where the document may not be changed, only what does not change it (`changes: false`). `run` is
     * given the button.
     */
    offer(button: OverTitleOffer | null): void;
    /**
     * What the part offers there, several buttons in their order (0530: Comment and Code); none, nothing. In place of
     * what it offered before, by either. @since editor.overTitle 1.1
     */
    offers(buttons: readonly OverTitleOffer[]): void;
}
/**
 * A part of the band over the open document's title (0414: its header art), where its format draws a title: the whole
 * width of the editor, its parts one above another in the order components are listed, hidden while none draws
 * anything. Not part of the document. @since editor.overTitle 1.0
 */
interface OverTitlePart {
    /** Its id among its component's parts. */
    id: string;
    /** Whether it is drawn for this document; absent, for every one. Asked as the document is opened. */
    shows?(path: string): boolean;
    /** Draw it into `element`; returns how to take it down. Drawing nothing takes no room. */
    mount(element: HTMLElement, document: OverTitleDocument): () => void;
}
/** `editor.overTitle` 1.x, a contribution point: the band over the title: `contribute(EDITOR_OVER_TITLE, { id, mount })`. @since editor.overTitle 1.0 */
declare const EDITOR_OVER_TITLE: _kuraa_writer_feature_kit.ContributionPoint<OverTitlePart>;
/** The open document, as the foot of its ⋯ menu is made for it (0094). @since editor.footer 1.0 */
interface FooterDocument {
    path: string;
    type: DocumentType;
    /** The Source view is shown, not the rich one. */
    source: boolean;
    /** Its live view, while it is ready (its words, counted as the menu opens). */
    view(): EditorView | null;
    /** Its header, while it is ready. */
    header(): OpenDocumentFields | null;
}
/**
 * A line at the foot of the open document's ⋯ menu, below when it was saved (0094: its word count). With `run`, it is
 * chosen as an item is (clicked, or Enter): the menu closes, then it runs. @since editor.footer 1.0
 */
interface FooterLine {
    text: string;
    testid?: string;
    title?: string;
    run?(): void;
}
/** A contribution to `editor.footer`: its line, made as the menu opens; null for none. @since editor.footer 1.0 */
interface EditorFooter {
    line(document: FooterDocument): FooterLine | null;
}
/** `editor.footer` 1.x, a contribution point: the document's foot: `contribute(EDITOR_FOOTER, { line(document) { … } })`. @since editor.footer 1.0 */
declare const EDITOR_FOOTER: _kuraa_writer_feature_kit.ContributionPoint<EditorFooter>;
/** A file shown as it is (0198: a PDF), open in a pane, with the places its view names in it (0202). @since shown.places 1.0 */
interface ShownFile {
    path: string;
    /** Its shown type's id ('pdf'). */
    type: string;
    /** The places in it: its text, the passage selected, marks drawn over it. */
    places: FilePlaces;
    /** Everyone's own files beside it by a suffix, with their text, as they are (0082). */
    companions(suffix: string): Promise<{
        person: string;
        text: string;
    }[]>;
    /**
     * An element over the file, as large as what shows it, to draw in (a bar beside the selection, a box beside a mark):
     * positioned, its own pointer events off, so what is in it takes them only where something is drawn. Emptied when the
     * file is closed.
     */
    layer: HTMLElement;
}
/**
 * What a contribution does in a shown file, open (0215): what it offers for the passage selected, drawn by the view in
 * one bar above the selection with every contribution's, and how to stop. @since shown.places 1.0
 */
interface ShownParts {
    selectionActions?(selection: FileSelection): FeatureMenuItem[];
    /**
     * Its entries for the file's ⋯ menu, in its group, made as the menu opens: what `shell.menus`'s `documentMenu` gives a
     * document's. @since shown.places 1.1
     */
    menu?(): FeatureMenuEntry[];
    /** The file closed, or the component gone out of use. */
    stop?(): void;
}
/** A contribution to `shown.places`: what it does in each shown file whose view names places. @since shown.places 1.0 */
interface ShownPlaces {
    open(file: ShownFile): ShownParts;
}
/** `shown.places` 1.x, a contribution point: the places in shown files: `contribute(SHOWN_PLACES, { open(file) { … } })`. @since shown.places 1.0 */
declare const SHOWN_PLACES: _kuraa_writer_feature_kit.ContributionPoint<ShownPlaces>;
/**
 * The editor inside a contribution (0148, 0177; 0417 §3, in place of feature 4's `mountEditor` and `mountTextEditor`):
 * `ctx.service(EDITOR_EMBED)`, its manifest naming it (`"uses": { "editor.embed": "1.0" }`). Where the
 * page has no editor to give (a test's), its members throw. @since editor.embed 1.0
 */
interface EditorEmbed {
    /**
     * A document's live editor, drawn in `element` (0148: several documents edited as one): the core's own, as the open
     * document has it (its room, its format's editor, the components' parts, who may change it), as tall as its text,
     * scrolled with whatever holds it. The document is one the workspace has, of a type that opens; it throws otherwise.
     * `compact` (0210: a document's notes, in the inspector): smaller, with no page margins and no title line.
     */
    document(element: HTMLElement, path: string, options?: EmbedOptions): EmbeddedEditor;
    /**
     * An editor of text that is not a workspace file (0177: a note in a reference library, edited in place): the type's
     * own editor module (`type`: a document type's id, 'pandoc-markdown'), with an undo of its own and no room, so one
     * person's, never co-edited live; the text is the component's to load and keep.
     */
    text(element: HTMLElement, options: TextEditorOptions): TextEditorHandle;
}
/** How a document's live editor is drawn in a component's element (`editor.embed`'s `document`). @since editor.embed 1.0 */
interface EmbedOptions {
    /** It was renamed (to this path) or deleted (null): its room is closed. */
    onGone?(to: string | null): void;
    /** Smaller, with no page margins and no title line (0210: a document's notes, in a narrow column). */
    compact?: boolean;
    /** The documents the view shows as one text, this one among them (1115): one object for them all. @since editor.embed 1.1 */
    together?: DocumentsTogether;
}
/** What an editor of text that is not a file is given (`editor.embed`'s `text`, 0177). @since editor.embed 1.0 */
interface TextEditorOptions {
    /** The document type whose editor it is ('pandoc-markdown'). */
    type: string;
    text: string;
    readOnly?: boolean;
    /**
     * Citing from reference libraries, as a document's editor does (`@`), where the text cites: the Library's contract's
     * `EditorReferences` (0428 §1: citing's types are its provider's), handed to the type's editor module as its
     * `CITING_SERVICE`. */
    references?: object;
    /** The text, as the type writes it, after each change. */
    onChange(text: string): void;
}
/** An editor of text that is not a file. @since editor.embed 1.0 */
interface TextEditorHandle {
    /** The text as it is now, as the type writes it. */
    text(): string;
    /** Its text replaced (a merge come back): its undo begins again. */
    setText(text: string): void;
    setReadOnly(on: boolean): void;
    focus(): void;
    destroy(): void;
}
/** A document's editor drawn by a component (`editor.embed`'s `document`, 0148). @since editor.embed 1.0 */
interface EmbeddedEditor {
    /** Its view, once the document is open; null until then (and after it is taken down). */
    view(): EditorView | null;
    /** The cursor put in it: at its start (its title, where it shows one) or its end. Once it is open, if it is not yet. */
    focus(at?: 'start' | 'end'): void;
    /**
     * Resolves once it is open and who may change it is known (its view's `editable`): true; false where it could not be
     * opened, or was taken down before (1115).
     * @since editor.embed 1.1
     */
    readonly opened: Promise<boolean>;
    /** An editor's command (a feature's, by its ids) done in it, as its keys do: whether it could be. @since editor.embed 1.2 */
    run(feature: string, id: string): boolean;
    /**
     * The document as a tab's surface gives it, once it is open: what a folder's view says is worked in
     * (`FolderTabFrame.worksIn`). Null until then, and after it is taken down. @since editor.embed 1.3
     */
    document?(): OpenDocument | null;
    /**
     * Its formatting bar over the text, on a computer, drawn in the view's element, or in none (null, as at first): of
     * several editors, the one worked in has it. Nothing is drawn where the person has the bar hidden, or may not change
     * the document. @since editor.embed 1.4
     */
    bar?(place: HTMLElement | null): void;
    /** Taken down: its room left, its element emptied. */
    destroy(): void;
}
/** `editor.embed` 1.x, a service point: the editor inside a contribution, asked for by its token: `ctx.service(EDITOR_EMBED)`. @since editor.embed 1.0 */
declare const EDITOR_EMBED: _kuraa_writer_feature_kit.ServicePoint<EditorEmbed>;
/**
 * A file to show (0417 §3): one of the workspace's, by its path; or bytes from elsewhere (a reference library's PDF),
 * with the name it is shown by, its kind known by its media type (`application/pdf`) where given, else by that name.
 * @since shown.view 1.0
 */
type ShownSource = {
    path: string;
} | {
    bytes: Blob;
    name: string;
    mediaType?: string;
};
/**
 * A file shown as it is by its format's view (0198, 0417 §3: the PDF viewer without importing format-pdf's code):
 * `ctx.service(SHOWN_VIEW)`, its manifest naming it (`"uses": { "shown.view": "1.0" }`). Null where the page
 * shows no files (a test's). @since shown.view 1.0
 */
interface ShownView {
    /** Whether a file of this path or name (or of this media type) is shown here: a view of its kind is on. */
    shows(name: string, mediaType?: string): boolean;
    /**
     * The file drawn into `element` by its kind's view, its view alone (no component's marks over it, nothing kept of
     * where it was left); returns how to take it down. Throws where no view on here shows its kind (`shows`). `places`:
     * told the places in it, once its view names them (a PDF's, once its text is read: 0202).
     */
    mount(element: HTMLElement, file: ShownSource, options?: ShownViewOptions): () => void;
}
/** What a file is shown with (`ShownView.mount`). @since shown.view 1.0 */
interface ShownViewOptions {
    /** Told the places in it, once its view names them (a PDF's, once its text is read: 0202). */
    places?(places: FilePlaces): void;
    /**
     * A layer of the component's over each of its pages, where its view lays it out in pages (a PDF's): given each page as
     * it is drawn, and again as it is drawn anew (zoomed), with an element over it as large as it is drawn, its size in its
     * own units and its scale now, and its share of what is selected (0426 H9: a device's ink drawn over a PDF's pages,
     * drawn on there); what it returns is called as the page is drawn again, let go, or the file taken down. The element
     * takes no pointer itself: what is drawn in it takes it where it says so (`pointer-events`). @since shown.view 1.1
     */
    layer?(page: ShownPageLayer): (() => void) | void;
    /**
     * What can be done with a passage selected in it, where its view names places (1117: a library's PDF quoted): offered
     * where a workspace's file offers its features' (0794), in its right-click menu after Copy, and on a touch screen in a
     * bar at the foot of the element, which is to be a containing block (`position: relative`). @since shown.view 1.4
     */
    selectionActions?(selection: FileSelection, places: FilePlaces): FeatureMenuItem[];
}
/** A page of a file shown, as its layer is given it (`ShownViewOptions.layer`): format-kit's `PageLayer`. @since shown.view 1.1 */
type ShownPageLayer = PageLayer;
/** `shown.view` 1.x, a service point: a file shown by its format, asked for by its token: `ctx.service(SHOWN_VIEW)`. @since shown.view 1.0 */
declare const SHOWN_VIEW: _kuraa_writer_feature_kit.ServicePoint<ShownView>;

export { EDITOR_EMBED, EDITOR_FOOTER, EDITOR_OVER_TITLE, EDITOR_PLUGINS, EDITOR_UNDER_TITLE, POINTS, SHOWN_PLACES, SHOWN_VIEW };
export type { DocumentsTogether, EditorDocument, EditorEmbed, EditorFooter, EditorParts, EditorPlugins, EmbedOptions, EmbeddedEditor, FeatureAtCursor, FooterDocument, FooterLine, MarginItem, MarginRoom, OverTitleDocument, OverTitleOffer, OverTitlePart, ShownFile, ShownPageLayer, ShownParts, ShownPlaces, ShownSource, ShownView, ShownViewOptions, TextEditorHandle, TextEditorOptions, TitleDocument, UnderTitlePart };
