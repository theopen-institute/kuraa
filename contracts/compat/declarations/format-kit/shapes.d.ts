import { Node } from 'prosemirror-model';
import { DocumentSemantics } from './index.js';
export { N as NodeAttributes } from './shared-index.d.js';

/** A field's type: a set's column types (0142), a link to documents of some shapes (0182), and a code of the codebook. */
type ShapeFieldType = {
    kind: 'text';
    lines: 'one' | 'many';
    length: {
        min?: number;
        max?: number;
    };
} | {
    kind: 'number';
    min?: number;
    max?: number;
    step?: number;
}
/** A day; with `time` (written `time: optional`), a time of day may follow it: `2026-12-09 14:30`. */
 | {
    kind: 'date';
    time?: boolean;
} | {
    kind: 'checkbox';
} | {
    kind: 'select';
    values: string[];
} | {
    kind: 'tags';
} | {
    kind: 'code';
} | {
    kind: 'doclink';
    shapes: string[];
    many: boolean;
};
/** A field: in the header (by its name) or in the body (a part that is a field, by its id). */
interface ShapeField {
    id: string;
    type: ShapeFieldType;
    required: boolean;
    /** How many values at least and at most (a `doclinks` or `tags` field). */
    count: {
        min?: number;
        max?: number;
    };
    /** Shown on the line under the title (0375, step 2). */
    under: boolean;
    /** What it is called, for people; its id where it says none. */
    label: string;
}
/** A heading as a part names it: its level (null: any), its id (first), else its words in any of the ways given. */
interface ShapeHeading {
    level: number | null;
    id: string | null;
    words: string[];
}
/**
 * A named part of a shape. A section or an item may say what it is called, for people (`label: Claim`; `called`,
 * @since 4.5): what a control adding one says (*＋ Claim*), else its heading's words, else its name.
 */
type ShapePart = {
    name: string;
    kind: 'section';
    heading: ShapeHeading;
    content: ShapeExpr | null;
    called?: string | null;
} | {
    name: string;
    kind: 'item';
    starts: {
        doclink: string[];
    } | null;
    content: ShapeExpr | null;
    called?: string | null;
} | {
    name: string;
    kind: 'div';
    id: string | null;
    class: string | null;
    content: ShapeExpr | null;
} | {
    name: string;
    kind: 'fixed';
    text: string;
} | {
    name: string;
    kind: 'field';
    field: ShapeField;
    label: string | null;
};
/** What an expression's single steps match. */
type ShapeElement = {
    t: 'part';
    name: string;
} | {
    t: 'any';
} | {
    t: 'paragraph';
} | {
    t: 'quote';
} | {
    t: 'table';
} | {
    t: 'section';
} | {
    t: 'item';
} | {
    t: 'div';
} | {
    t: 'code';
    language: string | null;
} | {
    t: 'list';
    task: boolean;
    items: ShapeExpr | null;
};
/** A content expression, read. */
type ShapeExpr = {
    t: 'el';
    el: ShapeElement;
} | {
    t: 'seq';
    items: ShapeExpr[];
} | {
    t: 'alt';
    items: ShapeExpr[];
} | {
    t: 'rep';
    e: ShapeExpr;
    min: number;
    max: number;
};
/** Which documents a shape applies to: a header field's value, a folder (and those in it), or a type's id. */
type ShapeApplies = {
    field: string;
    is: string;
} | {
    folder: string;
} | {
    type: string;
};
declare const SHAPE_GUARDS: readonly ["none", "headings", "parts", "content"];
type ShapeGuard = (typeof SHAPE_GUARDS)[number];
interface Shape {
    id: string;
    version: number;
    name: string;
    applies: ShapeApplies[];
    guard: ShapeGuard;
    /** The shape it starts from (0586 §3), as written; read in step 4. */
    extends: string | null;
    fields: ShapeField[];
    body: ShapeExpr;
    parts: Record<string, ShapePart>;
    /**
     * Whether a new document of it records the version it was written to, in its header (`shape-version`, 0586 §9):
     * `record-version: true`. Off unless said: a document never needs the field, and one without it is checked against
     * the shape as it is now.
     */
    recordVersion?: boolean;
}
/**
 * The header field a document records the version of its shape in, where it does (0586 §9): a number, the version of
 * the shape it was written to; or, for a document of several shapes, a list of them by id (`{ khaani.concept-map: 2 }`).
 */
declare const SHAPE_VERSION_FIELD = "shape-version";
/** The version of a shape a document's header says it was written to: null where it says none, NaN where it says something else. */
declare function versionWritten(fields: Record<string, unknown>, shapeId: string): number | null;
/** The header fields a new document of a shape begins with: its version, where it records one. */
declare function starterFields(shape: Shape): Record<string, unknown>;
/** A shape's id: lower case letters, digits, dots and dashes, starting with a letter or digit. */
declare const SHAPE_ID: RegExp;
/** A content expression read; throws, in words for people, where it cannot be. */
declare function readExpr(src: string): ShapeExpr;
/**
 * A shape from what its author wrote (a YAML file's value), and what in it will not do. A shape with problems is still
 * given where its id, body and parts could be read, what would not do passed over; null where they could not.
 */
declare function readShape(value: unknown): {
    shape: Shape | null;
    problems: string[];
};
/** Whether a shape applies to a document: its path, its header's fields, and its type's id. */
declare function appliesTo(shape: Shape, doc: {
    path: string;
    fields: Record<string, unknown>;
    type?: string;
}): boolean;
/** What a part of a document matched. */
interface ShapeMatch {
    /** The part's name, or what semantics calls it (`list`, `paragraph`, `any`…). */
    part: string;
    from: number;
    to: number;
    /** Its words: a heading's, an item's first paragraph's, a field's value as written. */
    words: string;
    /** An item's box (true ticked, false not, null none). */
    checked?: boolean | null;
    /** The documents it links to, as written (`doc:k7f3q2`): an item that starts with a link. */
    links?: string[];
    /** What matched inside it. */
    children: ShapeMatch[];
}
type ShapeFindingCode = 'field-missing' | 'field-value' | 'link-missing' | 'link-shape' | 'part-missing' | 'part-unexpected' | 'part-out-of-order' | 'part-changed' | 'item-start' | 'shape-version';
/** A repair the editor can offer for a finding (0586 §5, step 3). */
type ShapeRepair = {
    t: 'add-section';
    part: string;
    heading: string;
    level: number;
    at: number;
} | {
    t: 'set-field';
    field: string;
} | {
    t: 'restore-text';
    part: string;
    text: string;
    from: number;
    to: number;
}
/** The document's header to say the shape's version as it is now (`shape-version`), once what changed is seen to. */
 | {
    t: 'set-version';
    version: number;
};
interface ShapeFinding {
    code: ShapeFindingCode;
    /** The part it is about (null: the document's body), or the header field. */
    part: string | null;
    field?: string;
    /** Where in the document (a position), and up to where; a header field's: 0. */
    from: number;
    to: number;
    /** What it is, in words for people. */
    says: string;
    repair?: ShapeRepair;
}
interface ShapeResult {
    shape: string;
    version: number;
    /** The version the document's header says it was written to (`shape-version`): null where it says none. */
    written: number | null;
    matches: ShapeMatch[];
    /** Each field's value as read: the header's by name, the body's by id. */
    values: Record<string, unknown>;
    findings: ShapeFinding[];
}
interface ShapeCheckInput {
    /** The document's tree, as its type parses it. */
    doc: Node;
    semantics: DocumentSemantics;
    /** Whether a top-level block is the header (the type's `header.block.is`), passed over. */
    isHeader?(node: Node): boolean;
    /** Its header's fields. */
    fields: Record<string, unknown>;
    /** The shapes of the document a link names (`doc:k7f3q2`, or a path written by hand): null where none is found. Without it, links are not followed. */
    lookup?(target: string): {
        shapes: string[];
    } | null;
    /** What a shape is called, by its id (a link's wrong kind said so): the shapes known. */
    shapeName?(id: string): string | undefined;
}
/**
 * A document checked against a shape: what each part matched, each field's value, and what does not fit. Pure: the
 * same document and shape give the same result, in the host and in the page.
 */
declare function checkShape(shape: Shape, input: ShapeCheckInput): ShapeResult;
/**
 * What a new document of a shape begins with (0586 §8): the blocks its body requires, in order, made in the type's
 * schema by its semantics' makers: each required section's heading with its id (so renaming or translating its words
 * does not lose it), at the level it says (else one below the section it is in, from 2), and what its own content
 * requires; each fixed part's words; each field in the body, empty, with the words before it (a short answer a span in
 * a paragraph, `How old are you? []{#age .field}`; a long one a div, `::: {#story .field}`). What is optional, and what
 * the type has no maker for, is left out. Of a choice, its first way.
 */
declare function starterBlocks(shape: Shape, make: NonNullable<DocumentSemantics['make']>): Node[];
/** A part's name for people: a section's heading, a field's label, a fixed part's words (cut short), else its name. */
declare function shapePartName(shape: Shape, name: string): string;
/**
 * Whether an edit breaks what held (0586 §7): the first finding of the document after it that its shape's guard keeps
 * and that the document before it did not have as many of (a required heading deleted, fixed words changed, a required
 * answer emptied; under `content`, a block a part does not take); null where it breaks nothing. What did not fit before
 * stays editable: only what held is kept.
 */
declare function guardRefuses(shape: Shape, before: ShapeResult, after: ShapeResult): ShapeFinding | null;
/**
 * What a section takes, read from its content expression (0607): the items of its lists (the part they are, and
 * whether the first list it names is a task list), and the sections it takes as named groups of them (a section part
 * whose heading names neither words nor an id: any heading, its words the group's name). What a control adding one
 * offers, for any shape; nothing where its part says no content.
 */
interface ShapeTakes {
    items: {
        part: string;
        task: boolean;
    } | null;
    groups: string[];
}
declare function partTakes(shape: Shape, name: string): ShapeTakes;
/** Every match of a part, however deep. */
declare function matchesOf(matches: readonly ShapeMatch[], part: string): ShapeMatch[];
/**
 * A value that says a date, as a date field writes one (0602): `2026-12-09`, or `2026-12-09 14:30` where `time` and it
 * says a time of day. Read: ISO's (`2025-12-13`, `2025-12-13T10:20:00.000Z`, a moment with a zone said in this
 * computer's time), a range's first (`2024-01-05 → 2024-01-08`), `2025/12/13`, and a month by name (`December 13,
 * 2025 3:45 PM`, `13 Dec 2025`), with Notion's `@` before it. The whole value must be the date: words around one are
 * not read for it. Null where it says none; a list, its first that does.
 */
declare function dateIn(value: unknown, time?: boolean): string | null;

export { SHAPE_GUARDS, SHAPE_ID, SHAPE_VERSION_FIELD, appliesTo, checkShape, dateIn, guardRefuses, matchesOf, partTakes, readExpr, readShape, shapePartName, starterBlocks, starterFields, versionWritten };
export type { Shape, ShapeApplies, ShapeCheckInput, ShapeElement, ShapeExpr, ShapeField, ShapeFieldType, ShapeFinding, ShapeFindingCode, ShapeGuard, ShapeHeading, ShapeMatch, ShapePart, ShapeRepair, ShapeResult, ShapeTakes };
