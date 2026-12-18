import { HeaderFormContext, OpenDocumentHeader, HeaderField, HeaderForm } from '../../format-kit/index.js';

/** The fields as the form reads and writes them: a header's, or a file's elsewhere, whose writing may wait on the host. */
type FormHeader = Pick<OpenDocumentHeader, 'text'> & {
    /** The fields written whole as this YAML (null: none); a promise where it is written elsewhere, rejected in words. */
    write(text: string | null): void | Promise<void>;
};
/** What the form is given: a header form's context, its fields read and written as `FormHeader`. */
type FieldsFormContext = Omit<HeaderFormContext, 'header'> & {
    header(): FormHeader | null;
};

/** What the form knows of the header: the type's header's fields and those every document has (0428 §2). */
interface FieldsSpec {
    fields: HeaderField[];
    required?: string[];
}
/** How a field is edited here: a structured value (`structured`, 0428 §2) as its YAML. */
type Kind = Exclude<HeaderField['kind'], 'structured'> | 'yaml';
type Value = string | string[] | boolean | number | null;
interface Entry {
    key: string;
    /** What the format knows about the field; none for one of the document's own. */
    field?: HeaderField;
    kind: Kind;
    /**
     * The value as edited: text for text, paragraph, date and yaml (its YAML),
     * lines for a list, true or false, a number or null.
     */
    value: Value;
    /** The value as it was read, as JSON; undefined if the field was added here. */
    initial?: string;
    /** A list read from a single line of text: one item is written back as text. */
    single?: boolean;
    /** Why the value cannot be written (YAML that does not parse). */
    error?: string;
}
/** A field as it is edited, from its value in the header (undefined: a new field). */
declare function entryFor(key: string, value: unknown, field?: HeaderField): Entry;
/** The header's fields, in the document's order, or why it cannot be shown as fields. */
declare function readEntries(text: string | null, spec: FieldsSpec): {
    entries: Entry[];
} | {
    error: string;
};
/** The required fields (a title) missing from these entries, added first, empty. */
declare function withRequired(entries: Entry[], spec: FieldsSpec): Entry[];
/** The required fields left empty, by label. */
declare function emptyRequired(entries: Entry[], spec: FieldsSpec): string[];
/**
 * The header with these edits made: fields removed, then fields changed or added
 * (empty ones left out). Null if no field is left. The text itself if nothing changed.
 */
declare function mergeHeader(text: string | null, entries: Entry[], removed: string[]): string | null;

/** What the form says of the fields it edits: what they are called, and where they are kept. */
interface HeaderFormWords {
    /** Its heading: 'Header', 'Fields'. */
    title: string;
    /** Under the heading, of the file by its name: what the fields are, or where they are kept. */
    about(name: string): string;
    /** Where there are none yet, and what they would hold. */
    empty: string;
    emptyAbout: string;
    /** Of a field named by the person, not one the form knows. */
    customAbout: string;
    /** The YAML box, to a screen reader. */
    yamlLabel: string;
    /** Asked where what was changed cannot be written. */
    discardAsk: string;
    /** Said where someone else changed them while the form was open. */
    changedMeanwhile: string;
    /** Asked before writing them whole over someone else's change. */
    overwriteAsk: string;
}
/** The words for fields of any file, kept in it or beside it. */
declare const FIELDS_WORDS: HeaderFormWords;

/** The form for fields of this spec, drawn into `element`, saying what they are as `words` says (any file's, by default). */
declare function mountHeaderForm(spec: FieldsSpec, element: HTMLElement, ctx: FieldsFormContext, words?: HeaderFormWords): HeaderForm;

export { FIELDS_WORDS, emptyRequired, entryFor, mergeHeader, mountHeaderForm, readEntries, withRequired };
export type { Entry, FieldsFormContext, FieldsSpec, FormHeader, HeaderFormWords };
