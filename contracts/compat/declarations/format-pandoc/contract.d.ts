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
 * Opening `.qmd` too, Quarto's documents, which are Pandoc's Markdown (1158), is no version of its own: it adds no node,
 * mark or attribute, and another number would only keep devices from editing any document together.
 */
declare const PANDOC_VERSION = 10;
declare function createPandocType(ext?: PandocExtension): DocumentType;
declare const pandocMarkdown: DocumentType;

/**
 * A contribution point's token, as feature-kit's `contributionPoint` makes one (0468), made here as format-pandoc's
 * contract names no kit but format-kit: what `contribute(CALLOUT_KINDS, …)` takes. @since format-pandoc.callouts 1.0
 */
interface CalloutPoint<T> {
    readonly id: string;
    readonly version: number;
    /** Never set: it carries the contributions' type. */
    readonly contribution?: T;
    /** Never set: what keeps a service point's token from being taken for one (0468). */
    readonly kind?: 'contribution';
}
/**
 * An icon as Lucide's are given (`lucide`'s `IconNode`): the SVG elements inside a 24 × 24 box, each its tag and
 * attributes, drawn with the head's colour as its stroke (`[['circle', { cx: 12, cy: 12, r: 10 }], ['path', { d: … }]]`).
 * Only shapes and their geometry are taken: an icon with anything else is not used, and the kind's default drawn.
 * @since format-pandoc.callouts 1.0
 */
type CalloutIcon = readonly (readonly [tag: string, attrs: {
    readonly [attr: string]: string | number;
}])[];
/**
 * A kind of callout a component adds (`format-pandoc.callouts` 1.0).
 * @since format-pandoc.callouts 1.0
 */
interface CalloutKind {
    /**
     * What it is called in the file: its class is `callout-<name>` (`claude`: `::: {.callout-claude}`), and `::: <name>`
     * and Enter makes one. Lowercase letters, digits and hyphens, beginning and ending with a letter or digit, at most 40;
     * not one of Quarto's five (note, tip, warning, caution, important), nor a word `:::` makes already (theorem, proof…).
     */
    name: string;
    /** What it is called where people see it: the box's head where it has no title, and the editor's choices. */
    label: string;
    /**
     * The same in other languages (`{ fr: 'À retenir', 'pt-BR': 'Dica' }`), by the language's tag: a document in one of
     * them names the box so. @since format-pandoc.callouts 1.1
     */
    labels?: {
        readonly [language: string]: string;
    };
    /**
     * Its colour: one of the theme's (gray, brown, orange, yellow, green, blue, purple, pink, red), which follows a light
     * or dark theme, its tint behind the box; or a CSS hex colour (`#c15f3c`), its tint mixed from it.
     */
    colour: string;
    /** Its icon, in the head; without one, a speech bubble. */
    icon?: CalloutIcon;
}
/** What a component contributes (`format-pandoc.callouts` 1.x): `contribute(CALLOUT_KINDS, { kinds: [{ name, label, colour }] })`. @since format-pandoc.callouts 1.0 */
interface CalloutKinds {
    kinds: readonly CalloutKind[];
}
/** `format-pandoc.callouts` 1.x, a contribution point: the callout kinds a component adds, on its page part and its host part. @since format-pandoc.callouts 1.0 */
declare const CALLOUT_KINDS: CalloutPoint<CalloutKinds>;
/** Quarto's callouts: what each is called and the theme's colour it takes. @since format-pandoc.callouts 1.0 */
declare const CALLOUTS: Readonly<{
    readonly note: {
        readonly label: "Note";
        readonly colour: "blue";
    };
    readonly tip: {
        readonly label: "Tip";
        readonly colour: "green";
    };
    readonly warning: {
        readonly label: "Warning";
        readonly colour: "orange";
    };
    readonly caution: {
        readonly label: "Caution";
        readonly colour: "red";
    };
    readonly important: {
        readonly label: "Important";
        readonly colour: "purple";
    };
}>;
/** The theme's colours a callout may take by name, each `--text-<name>` and `--bg-<name>` (theme-kit's). @since format-pandoc.callouts 1.0 */
declare const CALLOUT_THEME_COLOURS: readonly ["gray", "brown", "orange", "yellow", "green", "blue", "purple", "pink", "red"];
/** A callout kind as it is drawn: Quarto's (`from: null`), a component's (its id), or one no component here adds (`unknown`). @since format-pandoc.callouts 1.0 */
interface ShownCallout {
    name: string;
    label: string;
    colour: string;
    icon?: CalloutIcon;
    /** The component that adds it; null for Quarto's own. */
    from: string | null;
    /** A kind no component here adds: drawn as a box of its own, named by its class, in grey. */
    unknown?: true;
}
/** Why a kind a component gave is not used: the component, the kind's name where it has one, and what, in words. @since format-pandoc.callouts 1.0 */
interface CalloutProblem {
    from: string;
    name: string | null;
    says: string;
}
/** The callout kinds there are: Quarto's and the components', each by its name; any other drawn as a box of its own. @since format-pandoc.callouts 1.0 */
interface Callouts {
    /** Quarto's five, then those the components add, in the order the components are listed. */
    readonly kinds: readonly ShownCallout[];
    /** A kind by its name: Quarto's, a component's, else one none here adds (`unknown`). */
    of(name: string): ShownCallout;
    /** The kinds given that are not used, and why. */
    readonly problems: readonly CalloutProblem[];
}
/** Whether a colour is one a callout may take: a theme's colour's name, or a CSS hex colour. @since format-pandoc.callouts 1.0 */
declare const isCalloutColour: (colour: unknown) => colour is string;
/**
 * The callout kinds there are, from the components' contributions to `format-pandoc.callouts` (as `contributions`
 * gives them: each with the component it is from): each checked, and one that will not do left out, saying why. A name
 * two components give is the first's. `language`: the document's, its kinds called so where they have a name in it (1.1).
 * @since format-pandoc.callouts 1.0
 */
declare function readCallouts(contributed: readonly {
    from: string;
    value: unknown;
}[], language?: string | null): Callouts;
/** Quarto's callouts alone: where no component adds any, or none could be asked (a page before 0906). @since format-pandoc.callouts 1.0 */
declare const BUILT_IN_CALLOUTS: Callouts;
/**
 * A div's callout kind, from its classes: Quarto's first (`callout-note`), else any other (`callout-claude`), by its name;
 * null where it has none.
 * @since format-pandoc.callouts 1.0
 */
declare function calloutClass(classes: readonly string[]): string | null;

export { BUILT_IN_CALLOUTS, CALLOUTS, CALLOUT_KINDS, CALLOUT_THEME_COLOURS, CITATION_KEY, PANDOC_VERSION, calloutClass, citeKey, createPandocType, isCalloutColour, pandocMarkdown, pandocMarks, readCallouts, readCitation };
export type { CalloutIcon, CalloutKind, CalloutKinds, CalloutPoint, CalloutProblem, Callouts, Citation, CitationItem, MdNode, PandocExtension, ParseContext, ParseHooks, SerializeContext, SerializeHooks, ShownCallout };
