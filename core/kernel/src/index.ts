// The kernel knows nothing about any file format. Its entry holds what two devices must agree on (0630): the contract
// for document types and their registry, three-way merging, a workspace's own files, their order, fields and links
// between documents, and what is signed; it runs without a DOM or Node. What built-in elements share is under parts of
// its own (`@kuraa-writer/kernel/imported`, `/linked`, `/icons`, `/readable`, `/acknowledgments`, `/images`), as
// `/signed`, `/merge` and `/references` are the sync core's.
import type { Mark, Node, Schema } from 'prosemirror-model';
import type { MergeResult, MergeSide } from './merge.js';

export { countMarkers, diff3, hunksBy, matches, matchesBy, mergeLines, mergeWords, ORIGINAL, wordTokens, type MergeChunk, type MergeHunk, type MergeKey, type MergeResult, type MergeSide, type WordMergeOptions } from './merge.js';
export { sourceMapOf, type SourceMap } from './sourcemap.js';
export { countWords, liveWords, proseWords, targetOf, wordChange } from './words.js';
export { COPIED_LINK, documentOfFiles, fieldsFileOf, filesFolderOf, FILES_SUFFIX, isFormerLibraryChoice, isOwnFileName, movedBy, OWN_NAME, ownerOf, relativeTarget, rewriteReferences, workspacePath, WORKSPACE_BIBLIOGRAPHY, type Reference } from './references.js';
export { charWidth, displayWidth } from './width.js';
export { createdAt, createdStamp, folderName, noteFileName, noteTitle, pathForTitle, slugify, spokenDate, untitledName } from './filenames.js';
export { APP_FOLDER, inAppFolder, isAppName, isAppPath, KEEP_FILE } from './app-files.js';
export { arranged, buildTree, byShownName, chooseRows, chosenIn, draftNames, inOrder, nudgeName, placeName, shownName, type Child, type ChooseMode, type Folder, type FolderTexts, type OrderedFile, type Orders } from './order.js';
export { bibliographyPaths, fieldIn, fieldNames, formerFieldName, KURAA_FIELD_PREFIX, kuraaField, writingFields } from './fields.js';
export { DOC_SCHEME, DOCUMENT_ID, DOCUMENT_ID_FIELD, documentHref, documentIdFields, documentIdIn, documentIdOf, documentLinkOf, HEADING_ANCHOR, newDocumentId } from './doc-links.js';
export { commentMarks, drawingText, type PackageInfo, type PackageResult, type RenderFormat, type ResolvedLinks, type SentComment } from './shared.js';
export type { ChunkOutput, ChunkRef, DocumentRuns, MadeFrom, RunBasis, RunInfo, RunRecord, RunRequest, RunSessionInfo, RunSessionState, RunState, RunStep } from './shared.js';
export { formRead, interchangeOf, runsCode } from './semantics.js';
import type { SourceMap } from './sourcemap.js';
import type { Reference } from './references.js';
export { notIncludedText, withIncludes, type NotIncluded } from './included.js';
import type { CleanedImage } from './images.js';

export interface ParsedDocument {
  text: string;
  doc: Node;
  /** Source range of each top-level block, including its trailing blank lines. */
  blocks: { from: number; to: number }[];
}

/**
 * What a type's documents are as lines (0428 §1: `DocumentType.lines`), where they are: a sequence of `line` nodes, one
 * per line of the file, whose `eolAttr` attribute holds the line's terminator, in `language`, or whatever `languageOf`
 * says for the file's path and first line (language names as the page's highlighter knows them). How lines look
 * (monospaced, numbered) is the editor's.
 */
export interface DocumentLines {
  line: string;
  eolAttr: string;
  language?: string;
  languageOf?(path: string, head: string): string | undefined;
}

/** A block's or words' attributes, as a format reads them (`{#id .class key=value}`). @since kuraa.format 4.4 */
export interface NodeAttributes {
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
export interface DocumentSemantics {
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
  docLink?(node: Node): { id: string; heading?: string } | null;
  /**
   * A link written over words (`[words](address)`): the address as written, where `mark` is the type's link. Its extent
   * is the words that carry it, the text nodes the mark is on (0426 step 6, format 4.0).
   */
  link?(mark: Mark): string | null;
  /** An image: its address as written, and its description. */
  image?(node: Node): { src: string; alt: string } | null;
  /** A footnote: its mark in the text (`part: 'mark'`), or its text (`part: 'text'`), by its label. */
  note?(node: Node): { label: string; part: 'mark' | 'text' } | null;
  /**
   * A block of code (not prose): its language, as the format reads it (lowercase; null where it names none); and where
   * the block can be run (a knitr chunk), its engine, its label and its options as the format reads its header, and
   * the header as written (`raw`, what its runs name it by).
   */
  code?(node: Node): { language: string | null; run?: { engine: string; label: string | null; options: string; raw: string } } | null;
  /** A line break within a paragraph. */
  lineBreak?(node: Node): boolean;
  /** A paragraph (0586: what shapes read). @since kuraa.format 4.4 */
  paragraph?(node: Node): boolean;
  /** A list: numbered or not. Its items are its children that `item` says are items. @since kuraa.format 4.4 */
  list?(node: Node): { ordered: boolean } | null;
  /** An item of a list, and its box where it is a task (true ticked, false not; null for none). @since kuraa.format 4.4 */
  item?(node: Node): { checked: boolean | null } | null;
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
    span?(text: string, attributes: { id?: string | null; classes?: string[]; attributes?: Record<string, string> }): Node | null;
    /** A block holding blocks, with attributes (`::: {#story .field}`): an empty paragraph in it where given none. @since kuraa.format 4.4 */
    div?(attributes: { id?: string | null; classes?: string[]; attributes?: Record<string, string> }, content?: Node[]): Node | null;
    /**
     * An item of a list holding these blocks (an empty paragraph where given none); with `checked` a task's box (true
     * ticked, false not), with null or none no box. @since kuraa.format 4.5
     */
    item?(content?: Node[], checked?: boolean | null): Node | null;
    /** A list of these items (as `item` makes them), numbered where `ordered`. @since kuraa.format 4.5 */
    list?(items: Node[], ordered?: boolean): Node | null;
  };
}

export interface DocumentType {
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
  interchange?: { readonly [form: string]: (text: string) => string };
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
export interface FileIcon {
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
export interface ShownType {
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
  text?(bytes: Uint8Array, o?: { signal?: AbortSignal }): Promise<ShownText>;
  /**
   * Where the text is on each page of one of its files, where it has pages of text (0242: a PDF's): line by line,
   * each character where it lies, in points from the page's top left. What places marks made on a printout (ink on
   * a tablet) by the words under them, and comments drawn beside their passages. Given the file's bytes; reads
   * nothing else and evaluates nothing in them. Rejects where the file cannot be read, or once `signal` is aborted.
   * The host runs it; the client never does.
   */
  layout?(bytes: Uint8Array, o?: { signal?: AbortSignal }): Promise<ShownPage[]>;
  /**
   * Every glyph each page of one of its files draws, where it is exactly, with its font's measures there (0251: a
   * tablet's highlight drawn on the PDF as a reader draws one made in it). `layout` places characters closely enough
   * to say what a mark is near; this places them as they are drawn, read from the page's own drawing. Given the file's
   * bytes; reads nothing else and evaluates nothing in them. Rejects where the file cannot be read, or once `signal`
   * is aborted. The host runs it; the client never does.
   */
  glyphs?(bytes: Uint8Array, o?: { signal?: AbortSignal }): Promise<ShownGlyphPage[]>;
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
export interface ShownProperties {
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
export interface ShownGlyphPage {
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
export interface ShownGlyph {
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
export interface ShownPage {
  width: number;
  height: number;
  /** Top to bottom: each line's top and bottom from the page's top, and its characters left to right. */
  lines: { y0: number; y1: number; chars: { ch: string; x0: number; x1: number }[] }[];
}

/** A shown file's text (ShownType.text). */
export interface ShownText {
  text: string;
  /** Where each of its pages starts in `text`, the first at 0, where it has pages (a PDF's). */
  pages?: number[];
}

/** A format: a document type (edited as text) or a shown type (shown as it is). */
export type FormatType = DocumentType | ShownType;

/** Whether a format is a shown type. */
export const isShownType = (t: FormatType): t is ShownType => (t as ShownType).shown === true;

/** The best shown type for a file among these, or undefined if none claims it. */
export function shownTypeFor(types: readonly ShownType[], path: string): ShownType | undefined {
  let best: ShownType | undefined;
  for (const t of types) {
    if (!t.match(path)) continue;
    if (!best || (t.priority ?? 0) > (best.priority ?? 0)) best = t;
  }
  return best;
}

export interface DocumentTitle {
  /** The title in a file's text, or null if it has none. Never throws. */
  read(text: string): string | null;
  /** The text with this title, the rest kept as it was. Throws if the title cannot be put in (a header that does not parse). */
  write(text: string, title: string): string;
}

export interface DocumentHeaderFields {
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
export interface DocumentHeader extends DocumentHeaderFields {
  /**
   * The title: one of its fields (`field`), read from a file's text without reading the rest (the host lists every
   * file's), written alone.
   */
  title?: DocumentTitle & { field: string };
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
export interface HeaderWords {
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
export interface DocumentHeaderBlock {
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
export interface HeaderField {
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

export { TypeRegistry } from './registry.js';

/**
 * A stable short hash (FNV-1a, 32 bit) usable in any runtime: to name a chunk's
 * code. Two texts may share one, so it never decides whether a file changed (the
 * host compares git blob ids for that).
 */
export function hashText(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0') + ':' + text.length.toString(36);
}
// What an identity's log and its vouches sign, as text: the host's and the browser's (0339).
export { BACKUP_KEY_INFO, BACKUP_XWING_INFO, backupXwingText, bindingText, eventBody, eventHashText, identityIdText, keyNameText, nextDigestText, signedList, signedText, statementText, vouchText, type Inception, type KeyEvent, type Move, type Rotation, type UnsignedEvent } from './signed.js';
// A recovery key as the line a person keeps, of fixed length (0761): the host's and the browser's.
export { readRecoveryKeyLine, RECOVERY_PREFIX, recoveryKeyLine, type RecoveryKeyLine } from './recoveryKey.js';
