import { HistoryCommit, FileChange, EditedDocument } from '../host-kit/index.js';

declare const SET_FILE = ".kuraa-set.yml";
declare const PROPERTY_TYPES: readonly ["checkbox", "text", "number", "date", "select", "tags"];
type PropertyType = (typeof PROPERTY_TYPES)[number];
/** A property's value, as the set works with it: a checkbox's boolean, a number, a text, a select's choice or a date (YYYY-MM-DD), tags; null for none. */
type Value = boolean | number | string | string[] | null;
interface Property {
    /** The header field: letters, digits, `_` and `-`. */
    key: string;
    /** What its column is called. */
    name: string;
    type: PropertyType;
    /** What a document without the field is taken to have (null: nothing). */
    default: Value;
    /** A select's choices, as the set names them. */
    options: string[];
    /** A checkbox's (0165): checked, its document is finished, drawn faint and hidden where the list says. */
    finishes: boolean;
    /** Shown on the line under each document's title, and edited there (0375); absent, not. A header field's alone. */
    page?: boolean;
    /** Not shown as a column of the list, its settings kept (0437): still filtered and sorted by, and under the title where `page`. */
    hidden?: boolean;
}
/** How a condition compares (by the kind of value: OPS). */
declare const OPS: readonly ["checked", "unchecked", "is", "is-not", "contains", "not-contains", "lt", "le", "gt", "ge", "empty", "not-empty"];
type Op = (typeof OPS)[number];
/** A condition the documents shown hold to: a property's key, or `title` or `body` (the document's own). */
interface Filter {
    key: string;
    op: Op;
    value: Value;
}
interface Sort {
    /** A property's key, or `title`. */
    key: string;
    descending: boolean;
    /** Those alike by it, by this (1122). */
    then?: {
        key: string;
        descending: boolean;
    };
}
/**
 * Where a set's documents open when clicked: as a page, or in a peek over the page at its right or middle (0490); or in
 * a new tab or a new pane beside (0541), as ⌘- and ⌥-click open one; or in a new window (1016).
 */
declare const OPEN_AS: readonly ["page", "side-peek", "center-peek", "tab", "beside", "window"];
type OpenAs = (typeof OPEN_AS)[number];
/** The list (0142): each document a row, its title and properties, its text below where `body` says. */
interface ListView {
    body: boolean;
    /** How many columns come before the title (0: it comes first; more than there are: last). */
    titleAt: number;
    /** Finished documents (a checkbox that `finishes` checked, 0165) not shown; else shown, faint. */
    hideFinished: boolean;
    /** Where a document clicked opens (0490, 0541): as a page, in place of the set; in a peek over it; a tab; a pane beside. */
    open: OpenAs;
    /** A document added by Return opened at once, where `open` says (1002); else the field kept for the next (0388). */
    openAdded?: boolean;
    filters: Filter[];
    sort: Sort | null;
}
interface DocumentSet {
    /** The folder ('' the top level), without a trailing `/`. */
    folder: string;
    properties: Property[];
    list: ListView;
    /** Shown as a board (1116), by the key of the choice its columns are the values of; absent, as its list. */
    board?: string;
    /** Shown as a calendar (1117), by the key of the date its documents are placed by; absent, not. Never with `board`. */
    calendar?: string;
}
/** A header field's key as a set may name it. */
declare const KEY: RegExp;
/** A key for a property's name: `Due date` → `due-date` (empty if nothing of it will do). */
declare function keyFor(name: string): string;
/** A name for a field's key, as a column is called: `due-date` → `Due date`. */
declare function nameFor(key: string): string;
/** The folder a set's file makes a set ('' the top), or null if the path is not one. */
declare function setFolder(path: string): string | null;
/** A property as the file says it; null where it cannot be one. */
declare function readProperty(v: unknown): Property | null;
/** A folder's set as its file says; what it does not say well is passed over. */
declare function readSet(folder: string, text: string): DocumentSet;

/** A moment in a document's history (0166): when (ISO 8601, UTC) and who was credited with it, by name. */
interface Stamp {
    date: string;
    by: string[];
}
/** A document's history as the list shows it: its first change (made) and its last; null where it has none (never committed). */
interface FileHistory {
    created: Stamp | null;
    modified: Stamp | null;
    /** Everyone credited with any change of it, newest first: where it was asked for (Search's `by:`, 0203). */
    people?: string[];
}
/** A document of a set, as the list shows it: its own title and text, and its header's fields as YAML has them. */
interface SetItem {
    path: string;
    /** Its header's `title`, if it has one. */
    title: string | null;
    /** Its header's fields, every one (a property's, or not). */
    fields: {
        [key: string]: unknown;
    };
    /** What a reader reads of it, the start of it. */
    body: string;
    /** How many images there are in that start, where there are any: said in words, not shown. */
    images?: number;
    /** Its history (0166), where the set shows a column from it. */
    history?: FileHistory;
    /** Not a document but a file shown as it is (1108: a picture, a PDF): its title the one it was given, else its name; the fields it was given (0766, 1115), and none of the set's defaults. */
    file?: true;
}
/** A field's value (as YAML has it) as a property of this type takes it; null where it is not one. */
declare function coerce(raw: unknown, type: PropertyType): Value;
/** A property's value for a document: its field's, else the property's default (`imputed`: taken, not written). */
declare function valueOf(item: Pick<SetItem, 'fields' | 'history' | 'file'>, p: Property): {
    value: Value;
    imputed: boolean;
};
/** A value as it is written in a field that has `raw` now: a date's day as `onDay` gives it, any other as it is. */
declare const asWritten: (raw: unknown, type: PropertyType, value: Value) => Value;
/** A value as a field shows it. */
declare function shown(v: Value): string;
/**
 * A date's day: a moment's (a time with it, as an innate column's, 0166) as it is here, else the date as written (one
 * YAML made a Date, as it was written: in UTC); null where it is not one. A set's filters and Search's conditions (0203)
 * read days alike.
 */
declare function dayOf(v: unknown): string | null;
/** The sort a column's heading pressed asks for: by it, then the other way (what comes after it kept), then none (the folder's order again). */
declare const nextSort: (sort: Sort | null, key: string) => Sort | null;
/**
 * In a sort's order (those without a value last, whichever way; a box not checked is unchecked), those alike by it in its
 * `then`'s (1122), else as they came (the folder's order).
 */
declare function sorted(items: readonly SetItem[], sort: Sort | null, properties: readonly Property[], titleOf: (item: SetItem) => string): SetItem[];

/**
 * Each document's first and last change, from the commits newest first and what each changed. A document is
 * followed back through its renames to the commit that added it; one whose adding is not in the history has, as made,
 * the oldest change found. A move is no change (1153): of itself, or of another whose links in it follow. With `people`, also everyone credited with any change of it
 * (Search's `by:`, 0203), newest first.
 */
declare function historiesFrom(paths: readonly string[], log: readonly HistoryCommit[], changes: (id: string) => readonly FileChange[], o?: {
    people?: boolean;
}): Map<string, FileHistory>;
/** What is open and not committed yet, over what the history says: changed now, by those changing it; made now where it was not there. */
declare function withEdited(histories: Map<string, FileHistory>, edited: readonly EditedDocument[], now?: Date): Map<string, FileHistory>;

export { KEY, PROPERTY_TYPES, SET_FILE, asWritten, coerce, dayOf, historiesFrom, keyFor, nameFor, nextSort, readProperty, readSet, setFolder, shown, sorted, valueOf, withEdited };
export type { DocumentSet, FileHistory, Property, PropertyType, SetItem, Sort, Stamp, Value };
