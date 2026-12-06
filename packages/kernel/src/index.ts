// The kernel knows nothing about any file format. It holds the contract for
// document types and their registry, three-way merging, and lifecycle hooks, and
// runs without a DOM or Node.
import type { Node, Schema } from 'prosemirror-model';
import type { MergeResult, MergeSide } from './merge.js';

export { countMarkers, diff3, hunksBy, matches, matchesBy, mergeLines, mergeWords, ORIGINAL, wordTokens, type MergeChunk, type MergeHunk, type MergeKey, type MergeResult, type MergeSide, type WordMergeOptions } from './merge.js';
export { alignedSourceMap, sourceMapOf, type SourceMap } from './sourcemap.js';
export { countWords, liveWords, proseWords, targetOf, wordChange } from './words.js';
export { documentOfFiles, filesFolderOf, FILES_SUFFIX, isFormerLibraryChoice, isOwnFileName, movedBy, relativeTarget, rewriteReferences, workspacePath, WORKSPACE_BIBLIOGRAPHY, type Reference } from './references.js';
export { charWidth, displayWidth } from './width.js';
export { createdAt, createdStamp, folderName, pathForTitle, slugify, spokenDate, untitledName } from './filenames.js';
export { arranged, buildTree, byShownName, draftNames, inOrder, nudgeName, placeName, shownName, type Child, type Folder, type FolderTexts, type OrderedFile, type Orders } from './order.js';
export { bibliographyPaths, fieldIn, fieldNames, formerFieldName, KURAA_FIELD_PREFIX, kuraaField, writingFields } from './fields.js';
export { DOC_SCHEME, DOCUMENT_ID, DOCUMENT_ID_FIELD, documentHref, documentIdFields, documentIdIn, documentIdOf, documentLinkOf, HEADING_ANCHOR, newDocumentId } from './doc-links.js';
export { findQuote, readable, readableOf, readableQuote, type FoundQuote } from './readable.js';
export { byView, LINKED_BY, LINKED_BY_ID, linkerFields, linkerOf, othersLink, UNLINKED, whose, type Linker } from './linked.js';
export { importFields, importOf, isImportPath, IMPORTED_AT, IMPORTED_BY, IMPORTED_BY_ID, IMPORTED_COMMIT, IMPORTED_FROM, IMPORTED_PATH, IMPORTED_WORKSPACE, IMPORTS_FOLDER, type Imported } from './imported.js';
export { commentMarks, drawingText, type PackageResult, type SentComment } from './shared.js';
export { cleanImage, sniffImage, IMAGE_DETAILS, IMAGE_MIME, LARGE_FILE_BYTES, MAX_IMAGE_BYTES, type CleanedImage, type ImageDetail, type ImageType } from './images.js';
export { documentIcon, iconValue, ICON_FIELD, type DocumentIcon } from './icons.js';
export { runsCode } from './semantics.js';
import type { SourceMap } from './sourcemap.js';
import type { Reference } from './references.js';

export interface ParsedDocument {
  text: string;
  doc: Node;
  /** Source range of each top-level block, including its trailing blank lines. */
  blocks: { from: number; to: number }[];
}

/**
 * How the client should present a node. Format packages stay headless, so they
 * describe views as data and the client supplies the implementation.
 * See docs/decisions/0002-declarative-node-views.md.
 */
export type NodeViewHint =
  | {
      kind: 'code'; language?: string; languageAttr?: string; header?: { attr: string; prefix?: string; suffix?: string };
      /** Wrap long lines (the default), or keep each line on one line and scroll sideways. */
      wrap?: boolean;
      /**
       * The block can be run, like a knitr chunk. Its engine is the first word of
       * `header.attr` if there is one, else `engineAttr`; whether that engine can
       * run is up to the host. `parseHeader` reads the header as the format does
       * (knitr's `r label, echo = FALSE`: R Markdown's), for its engine and the
       * label its runs are matched by; without it, the first word is the engine
       * and there is no label. `parseHeader` @since 2.3 (the format contract)
       */
      run?: { engineAttr: string; parseHeader?(header: string): { engine: string; label: string | null } };
    }
  | {
      kind: 'atom'; attr: string; className?: string; display?: 'inline' | 'block';
      /** Shown around the value, e.g. `$` … `$` for inline math. */
      prefix?: string;
      suffix?: string;
    };

/**
 * How the client lays out a whole document. Without one, a document is rich
 * text. `lines` is a source file: the document is a sequence of `line` nodes,
 * one per line of the file, whose `eolAttr` attribute holds the line's
 * terminator; the client shows it monospaced with line numbers and highlights
 * it as `language`, or as whatever `languageOf` says for the file's path and
 * first line. Language names are those the client's registry knows.
 */
export type LayoutHint = {
  kind: 'lines';
  line: string;
  eolAttr: string;
  language?: string;
  languageOf?(path: string, head: string): string | undefined;
};

/**
 * What the client needs to know to show a type, as data. What the type *does*
 * in the editor (cues, keys, behaviour, its own views) lives in its editor
 * module; see @kuraa-writer/format-kit.
 */
export interface EditorContribution {
  nodeViews?: Record<string, NodeViewHint>;
  layout?: LayoutHint;
}

/** What a type's blocks are, by its own nodes (`DocumentType.outline`). @since 2.3 (the format contract) */
export interface DocumentOutline {
  /** A heading's level, 1 for the highest; null for a node that is not a heading. */
  heading(node: Node): number | null;
  /** Whether a top-level node is the document's header (its fields), named so in a commit message. */
  header?(node: Node): boolean;
}

/**
 * What a type's documents are as lines (0428 §1: `DocumentType.lines`), where they are: a sequence of `line` nodes, one
 * per line of the file, whose `eolAttr` attribute holds the line's terminator, in `language`, or whatever `languageOf`
 * says for the file's path and first line (language names as the page's highlighter knows them). How lines look
 * (monospaced, numbered) is the editor's. @since 3.4 (the format contract)
 */
export interface DocumentLines {
  line: string;
  eolAttr: string;
  language?: string;
  languageOf?(path: string, head: string): string | undefined;
}

/**
 * What a type's nodes mean (0428 §3), for everything that reads documents of any type without knowing its nodes: the
 * workspace's index, commit messages, the outline, links, subdocuments, annotations, read aloud, words, sets, code's
 * chunks, renders, the host's offers. Readers are functions over `prosemirror-model` nodes, pure and headless, null
 * (or false) where a node is not one; makers build nodes in the type's schema, null where it has no such node. A reader
 * a type lacks is read as "not one". Grown by minors. @since 3.4 (the format contract)
 */
export interface DocumentSemantics {
  /** A heading's level, 1 the highest. */
  heading?(node: Node): number | null;
  /** What a node links to, as written (`doc:k7f3q2`, a path, an address): by itself or by its marks. */
  links?(node: Node): string[];
  /** A link to a document by its id (0182), and the heading in it, where it names one. */
  docLink?(node: Node): { id: string; heading?: string } | null;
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
  /** Nodes made in the type's schema. */
  make?: {
    heading?(level: number, text: string): Node | null;
    paragraph?(text: string): Node | null;
    docLink?(id: string, heading?: string): Node | null;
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
   * Absent: `version`. @since 3.4 (the format contract)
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
   * first titled type. Needs `extensions`. @since 2.3 (the format contract)
   */
  defaultNew?: boolean;
  /**
   * What its documents' blocks are, for what reads documents of any type without knowing its nodes (the workspace's
   * index, commit messages naming the parts changed): a node that is a heading, and the block that is its header.
   * Without it, its documents have no headings there. @since 2.3 (the format contract)
   */
  outline?: DocumentOutline;
  /**
   * What a node links to, as written (`doc:k7f3q2`, `notes/other.md`, `https://…`): by itself or by its marks. For
   * the workspace's index (links out, and in). Without it, its documents link nowhere there. @since 2.3 (the format
   * contract)
   */
  links?(node: Node): string[];
  /**
   * What its nodes mean (0428 §3), for what reads documents of any type without knowing its nodes. Without it, its
   * documents have no headings, links, notes, images or code to anything that reads them so. @since 3.4 (the format
   * contract)
   */
  semantics?: DocumentSemantics;
  /**
   * Its documents are lines (0428 §1, in place of `editor.layout`): its line node, its end-of-line attribute and its
   * language. Without it, its documents are prose. @since 3.4 (the format contract)
   */
  lines?: DocumentLines;
  /**
   * A document's text as Pandoc's Markdown, with its YAML header, as Pandoc reads it (`-f markdown`): the interchange
   * form (0428 §4, in place of `markdown`), which compiles, renders and publishes it. For Pandoc's Markdown, the text
   * itself. Must not throw. Without it, a file of this type is not joined into a book, rendered by Pandoc or published.
   * @since 3.4 (the format contract)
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
   * Documents have a title, shown for them instead of their filename (in the
   * sidebar, say) and asked for when one is made. Types without (text and
   * source files) are known by their filename.
   */
  title?: DocumentTitle;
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
   * written by name (a document's details, its target, what the corkboard edits), and from 3.4 its title, the block
   * that holds it in the document, and what its fields mean. Without it, a file of this type has no fields to show or
   * set.
   */
  header?: DocumentHeader;
  /**
   * Its text is pandoc's Markdown with a YAML header (0123), so that documents
   * of it can be joined into one (a folder compiled into a book: 0093).
   */
  markdown?: boolean;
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
  /** Client only. */
  editor?: EditorContribution;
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
   * The host runs it; the client never does. @since 1.4 (the format contract)
   */
  layout?(bytes: Uint8Array, o?: { signal?: AbortSignal }): Promise<ShownPage[]>;
  /**
   * Every glyph each page of one of its files draws, where it is exactly, with its font's measures there (0251: a
   * tablet's highlight drawn on the PDF as a reader draws one made in it). `layout` places characters closely enough
   * to say what a mark is near; this places them as they are drawn, read from the page's own drawing. Given the file's
   * bytes; reads nothing else and evaluates nothing in them. Rejects where the file cannot be read, or once `signal`
   * is aborted. The host runs it; the client never does. @since 2.1 (the format contract)
   */
  glyphs?(bytes: Uint8Array, o?: { signal?: AbortSignal }): Promise<ShownGlyphPage[]>;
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

/** The page (1-based) a place in a shown file's text is on, where it has pages; null where it has none. */
export function pageOf(t: ShownText, offset: number): number | null {
  if (!t.pages?.length) return null;
  let n = 1;
  t.pages.forEach((start, i) => {
    if (start <= offset) n = i + 1;
  });
  return n;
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
   * library, a notebook on a device) and leaves its header alone. @since 1.3 (the format contract)
   */
  body?(text: string): string;
  /**
   * The text with this body after its header, the header kept as it was, a blank line between; the body alone where
   * there is no header. Never throws. @since 1.3 (the format contract)
   */
  withBody?(text: string, body: string): string;
}

/**
 * A type's header (0428 §2), the one object every reader of a header uses, whether the file is open or not, in the host
 * or the page, in any surface: its fields in the text (`DocumentHeaderFields`), and what it is at each level besides.
 */
export interface DocumentHeader extends DocumentHeaderFields {
  /**
   * The title: one of its fields (`field`), read from a file's text without reading the rest (the host lists every
   * file's), written alone. @since 3.4 (the format contract)
   */
  title?: DocumentTitle & { field: string };
  /**
   * In the document model: the top-level block that holds it, and its fields there. Absent: the header is not a block.
   * @since 3.4 (the format contract)
   */
  block?: DocumentHeaderBlock;
  /** What its fields mean: offered when one is added, shown by any form or panel. @since 3.4 (the format contract) */
  fields?: HeaderField[];
  /**
   * Fields every document has: always shown, first if missing, and never left empty or removed ('title'). @since 3.4
   * (the format contract)
   */
  required?: string[];
}

/**
 * The block that holds a header in a document (`DocumentHeader.block`): what tells it, and its fields read and written
 * as the block's text, so that whoever shows the document writes only the characters that changed, and someone else's
 * edit elsewhere in the header merges with it. @since 3.4 (the format contract)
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
   * with affiliations), edited as the format writes it (YAML, Pandoc's: @since 3.4, the format contract); yaml: the
   * same, its name before 3.4. A value that does not fit is edited as a structured one.
   */
  kind: 'text' | 'paragraph' | 'date' | 'list' | 'boolean' | 'number' | 'structured' | 'yaml';
  /** Usual values, suggested as people type (others are allowed). */
  choices?: string[];
  /** Its value when added. Without one: empty, or true for a boolean. */
  initial?: unknown;
}

export class TypeRegistry {
  private readonly types = new Map<string, DocumentType>();

  register(type: DocumentType): void {
    if (this.types.has(type.id)) throw new Error(`Document type already registered: ${type.id}`);
    this.types.set(type.id, type);
  }

  get(id: string): DocumentType | undefined {
    return this.types.get(id);
  }

  all(): DocumentType[] {
    return [...this.types.values()];
  }

  /**
   * The best type for a file, or undefined if none claims it: the highest priority, and of types with the same, the
   * first by id (by code unit), never by the order they were registered in, which may differ between devices, and
   * which type a file has decides how it is merged (the host's merging.ts).
   */
  resolve(path: string, head = ''): DocumentType | undefined {
    let best: DocumentType | undefined;
    for (const t of this.types.values()) {
      if (!t.match(path, head)) continue;
      const [p, q] = [t.priority ?? 0, best?.priority ?? 0];
      if (!best || p > q || (p === q && t.id < best.id)) best = t;
    }
    return best;
  }
}

export type HookEvent =
  | 'open' | 'change' | 'save' | 'commit' | 'pull' | 'merge' | 'rename' | 'delete' | 'settings' | 'disk';

export interface HookHandler<P> {
  order?: number;
  /** Before-hooks may return a modified payload, or `false` to veto. */
  before?: (payload: P) => P | false | void | Promise<P | false | void>;
  after?: (payload: P) => void | Promise<void>;
}

export class HookBus {
  private readonly handlers = new Map<HookEvent, HookHandler<unknown>[]>();

  on<P>(event: HookEvent, handler: HookHandler<P>): () => void {
    const list = this.handlers.get(event) ?? [];
    list.push(handler as HookHandler<unknown>);
    list.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    this.handlers.set(event, list);
    return () => {
      const l = this.handlers.get(event);
      if (l) this.handlers.set(event, l.filter((h) => h !== handler));
    };
  }

  /** Runs before-hooks in order. Returns the final payload, or null if vetoed. */
  async before<P>(event: HookEvent, payload: P): Promise<P | null> {
    let current = payload;
    for (const h of this.handlers.get(event) ?? []) {
      if (!h.before) continue;
      const result = await h.before(current);
      if (result === false) return null;
      if (result !== undefined) current = result as P;
    }
    return current;
  }

  async after<P>(event: HookEvent, payload: P): Promise<void> {
    for (const h of this.handlers.get(event) ?? []) await h.after?.(payload);
  }
}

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
export { ACKNOWLEDGMENT_GROUPS, acknowledgmentProblem, acknowledgmentsOf, type Acknowledgment, type AcknowledgmentGroup } from './acknowledgments.js';
// What an identity's log and its vouches sign, as text: the host's and the browser's (0339).
export { eventBody, eventHashText, identityIdText, nextDigestText, signedList, signedText, vouchText, type Inception, type KeyEvent, type Rotation, type UnsignedEvent } from './signed.js';
