import { Schema, Node, Mark, MarkSpec, NodeSpec } from 'prosemirror-model';
import { FileIcon, DocumentSemantics, HeaderField, DocumentType } from '../format-kit/index.js';

/** A loose view of an mdast node with absolute source offsets. */
interface MdNode {
    type: string;
    children?: MdNode[];
    value?: string;
    position?: {
        start: {
            offset?: number;
        };
        end: {
            offset?: number;
        };
    };
    [key: string]: unknown;
}
interface ParseContext {
    schema: Schema;
    /** The whole source text. */
    source: string;
    /** Source text of an mdast node. */
    slice(node: MdNode): string;
    start(node: MdNode): number;
    end(node: MdNode): number;
    blocks(children: MdNode[]): Node[];
    inlines(parent: MdNode, marks?: readonly Mark[]): Node[];
    raw(node: MdNode): Node;
}
interface ParseHooks {
    /** Return a node to replace the default conversion, or undefined to fall through. */
    block?(node: MdNode, ctx: ParseContext): Node | undefined;
    inline?(node: MdNode, ctx: ParseContext, marks: readonly Mark[]): Node[] | undefined;
}

interface SerializeContext {
    /** Canonical markdown for a block, without a trailing newline. */
    block(node: Node): string;
    /** Canonical markdown for a list of blocks, separated by blank lines. */
    blocks(nodes: Node[]): string;
    inlines(node: Node, opts?: {
        table?: boolean;
    }): string;
}
interface SerializeHooks {
    block?(node: Node, ctx: SerializeContext): string | undefined;
    /** Inline code with its mark, e.g. R Markdown's `r expr`. */
    code?(text: string, mark: Mark): string | undefined;
}

declare const pandocMarks: Record<string, MarkSpec>;

/**
 * A citation key as Pandoc reads it: a letter, digit or underscore, then
 * letters, digits, underscores and punctuation inside the key (`:.#$%&-+?<>~/`),
 * never at its end. `@{…}` holds any other key.
 */
declare const CITATION_KEY: string;
interface CitationItem {
    key: string;
    /** `-@key`: the author's name left out, as after "Smith says…". */
    suppressAuthor: boolean;
    /** Text before the key, inside the brackets: "see". */
    prefix: string;
    /** Text after it: ", p. 3". */
    suffix: string;
}
interface Citation {
    /** In brackets, `[@a; @b]` (in parentheses when printed), or in the text, `@a`. */
    bracketed: boolean;
    items: CitationItem[];
}
/** Read a citation's markdown; null if it is not one. */
declare function readCitation(text: string): Citation | null;
/** The markdown of an in-text citation of a key: `@smith2020`, or `@{odd key}` for a key Pandoc would not read bare. */
declare function citeKey(key: string): string;

/**
 * The extension point other markdown-family types build on (`format-pandoc.extension`, its contract's: 0428 §7). Every
 * field is general: nothing here knows about any particular dialect built on top. How its nodes look in the editor is
 * its editor's (`PandocEditorExtension.views`).
 */
interface PandocExtension {
    id: string;
    version: number;
    label: string;
    priority?: number;
    match(path: string, head: string): boolean;
    /** Extensions for new files, the usual one first. */
    extensions?: string[];
    /** Added after the Pandoc nodes. A spec with an existing name replaces it. */
    nodes?: Record<string, NodeSpec>;
    marks?: Record<string, MarkSpec>;
    parse?: ParseHooks;
    serialize?: SerializeHooks;
    /** Its files' icon; a document page if not given. */
    icon?: FileIcon;
    /** What its own nodes mean (0428 §3): each reader asked first, Pandoc's where it answers null (format 3.4). */
    semantics?: DocumentSemantics;
    /** Header fields of its own, after Pandoc's (one with the same key replaces Pandoc's): its header's `fields` (0428 §2). */
    headerFields?: HeaderField[];
}
/**
 * Part of a room's name (and its seed): a client or device of another version
 * never joins its rooms. 3: marks on what is not text (an image, maths, a
 * citation) go through rooms, so a room made before, without them, is not resumed.
 * 4: a grid table the editor can hold is a table (its cells' lines, its
 * columns' widths), not raw text, so merges of one differ (0102).
 * 5: display math that is not a block of its own (`$$\begin{aligned}`, `$$ x $$`)
 * is math within its paragraph, and no longer takes in the rest of the file (0136).
 * 6: a table's cells have prosemirror-tables' spans (always 1), and a pipe table's
 * short rows are read as wide as the rest (0159).
 * 7: a link to a document by its id, `<doc:k7f3q2>`, is an element of its own (0182).
 * 8: and `[doc:k7f3q2](doc:k7f3q2)`, which every Markdown reads as a link, its form kept (0182).
 * 9: and to a heading in it, `doc:k7f3q2#the-harbour` (0182).
 * 10: display math with its label, `$$` … `$$ {#eq-x}`, is a block of math with its attributes (0501).
 */
declare const PANDOC_VERSION = 10;
declare function createPandocType(ext?: PandocExtension): DocumentType;
declare const pandocMarkdown: DocumentType;

export { CITATION_KEY, PANDOC_VERSION, citeKey, createPandocType, pandocMarkdown, pandocMarks, readCitation };
export type { Citation, CitationItem, MdNode, PandocExtension, ParseContext, ParseHooks, SerializeContext, SerializeHooks };
