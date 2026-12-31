import * as _kuraa_writer_feature_kit from '../feature-kit/index.js';

/** `library.references` 1.x, a service point: the person's reference libraries, as a feature asks for them (`ctx.service(REFERENCE_SERVICE)`). */
declare const REFERENCE_SERVICE: _kuraa_writer_feature_kit.ServicePoint<ReferenceService>;
/**
 * `library.citing` 1.x, a service point: citing, as an editor module that cites asks its editor for it (`ctx.service(CITING_SERVICE)`,
 * format-kit's `EditorContext.service`, 0428 §1): what @ searches and puts in the bibliography, the provider of the
 * shell's `citing` slot the workspace has chosen (the Library's, 0177), handed on by the editor. Absent where nothing
 * cites. @since library.citing 1.0
 */
declare const CITING_SERVICE: _kuraa_writer_feature_kit.ServicePoint<EditorReferences>;
/**
 * What an item of a reference library dragged from a panel carries (0177, step 2): its address, under this type.
 * An editor that cites takes the drop where it lands, as `EditorReferences.onInsert` does at the cursor.
 */
declare const REFERENCE_DRAG_TYPE = "application/x-kuraa-reference";
/** An item of a reference library, as a picker shows it. */
interface ReferenceMatch {
    /** Its address in the library, which never changes. */
    id: string;
    /** The citation key it says it has, if any (the key it gets may differ: see `cite`). */
    key: string | null;
    /** Family names, in order. */
    authors: string[];
    year: string;
    title: string;
    /** The library it is in, given where matches come from more than one. */
    library?: string;
}
/**
 * The reference libraries of the person typing (0177: Zotero), through the host, with their own key: every
 * library it reaches that they have not switched off. `file` is a CSL JSON bibliography, from the workspace's
 * top; null for the workspace's own (0195: `.kuraa/references.json`, read with every document, named in no header),
 * where the core's editor cites into.
 */
interface EditorReferences {
    /** Items matching what was typed, less those `file` already holds; the source's name; why none, if none can be. */
    search(text: string, file: string | null): Promise<{
        label: string;
        items: ReferenceMatch[];
        reason?: string;
    }>;
    /** Put an item in the bibliography: the key it has there (kept if it was there already), and that file. Rejects with words to show. */
    cite(id: string, file: string | null): Promise<{
        key: string;
        file: string;
    }>;
    /**
     * Be asked to cite an item where the cursor is (from a panel browsing a library, 0177 step 2): `insert` does it,
     * saying whether it did (rejecting with words to show if citing failed); `lastFocused` is when the editor last
     * had focus (ms; 0 never), so the one last written in is asked; `where`, its document and its cursor's place, kept
     * as it closes, so a citation asked for once it is open again (0179: from an item's page) goes where the cursor was
     * (`at`; `insert` says false where the document is not yet there to put it). `quote`, where the editor writes
     * quotations (0215), puts one there as `insert` puts a citation. Returns how to stop. Absent where
     * nothing will ask (a component's own editor for a note).
     */
    onInsert?(insert: (id: string, at?: number) => Promise<boolean>, lastFocused: () => number, where?: {
        path: string | undefined;
        position(): number;
    }, quote?: (q: Quotation, at?: number) => Promise<boolean>): () => void;
}
/**
 * Words quoted from a source, with what to cite them by (0215: a passage of a PDF, Quote): put where the cursor is,
 * as an editor that cites writes a quotation (Pandoc's Markdown: a short one in quotation marks, a long one a block
 * quote, each with its citation and locator). Cited by an item of a library (`id`, its entry put in the bibliography
 * as citing it from the Library does) or by an entry the workspace's bibliography has (`key`).
 */
interface Quotation {
    /** The words, as read from the source: lines ended where the source's lines ended, paragraphs by a blank line. */
    text: string;
    /** Where in the source, as a citation's locator says it: 'p. 12'. */
    locator?: string;
    /** An item of a library, cited as `cite` cites it. */
    id?: string;
    /** An entry's key in the workspace's bibliography. */
    key?: string;
}
/** A reference source (Zotero) as the person has it: whose key is added, and the libraries switched on. */
interface ReferenceSourceView {
    id: string;
    label: string;
    /** Whose key is added here; null where none is (or keys are not added here). */
    account: string | null;
    /** The libraries the key reaches that are switched on (searched and browsed), each with its copy on this computer. */
    libraries: {
        id: string;
        name: string;
        size: number;
        updated: string | null;
    }[];
}
interface ReferenceCollectionView {
    id: string;
    name: string;
    parent: string | null;
    size: number;
}
/** An item as a list shows it, with the key the workspace cites it by, if it does. */
interface ReferenceListItem {
    id: string;
    key: string | null;
    authors: string[];
    year: string;
    title: string;
    cited: string | null;
    notes: number;
    attachments: number;
    /** The first PDF of it kept at its library, where it has one: what `file` is asked by, and what it is called. @since library.references 1.1 */
    pdf?: {
        key: string;
        title: string;
        type: string;
        name: string | null;
    };
}
/** One item, whole. */
interface ReferenceItemView extends Omit<ReferenceListItem, 'cited' | 'pdf'> {
    source: {
        id: string;
        label: string;
    };
    library: {
        id: string;
        name: string;
    };
    /** The item as CSL JSON, whole: the person's own library, to them. */
    csl: {
        [field: string]: unknown;
    };
    /** Its type at the source ('journalArticle'), when it was added (ISO), where the source's own app shows it. */
    kind: string | null;
    added: string | null;
    openIn: string | null;
    /** The names of the collections it is in. */
    collections: string[];
    /** Where the workspace cites it, and whether the entry there says other than the item now. */
    cited: {
        file: string;
        key: string;
        changed: boolean;
    }[];
    /** Its files (0179): each kept at the library (stored, fetched with `file`), on the disk of whoever added it (linked), or a web page (link, at `url`). */
    files: {
        key: string;
        title: string;
        type: string;
        name: string | null;
        kind: 'stored' | 'linked' | 'link';
        url?: string;
    }[];
}
/** A note of a library (0177, step 3). */
interface ReferenceNoteView {
    id: string;
    parent: string | null;
    title: string;
    version: number;
}
/** A note read. */
interface ReferenceNoteReadView {
    note: ReferenceNoteView;
    source: {
        id: string;
        label: string;
    };
    library: {
        id: string;
        name: string;
    };
    markdown: string;
    /** Safe to show: HTML drawn from the Markdown's own schema. */
    shown: string;
    cites: string[];
    lost: string[];
    /** Why it cannot be kept in step with a document both ways (linked), in words; none where it can. */
    why?: string[];
}
/** A note to edit in place (0177, step 3). */
interface ReferenceNoteEditing {
    note: ReferenceNoteView;
    markdown: string;
    /** Why it may not be edited here (a key that may not write, what the editor cannot keep the same); none where it may. */
    why: string[];
    /**
     * What of its form goes once it is saved, where it may be edited: written back as the library writes notes now, as
     * the library itself would on an edit (0234: a note from an older editor of Zotero's). @since 2.17
     */
    rewritten?: string[];
    label: string;
    library: string;
    /** The title of the item it belongs to, if it belongs to one. */
    item: string | null;
    /** What was typed here and not yet taken by the library: the text, the text it began from, that text's version. */
    draft: {
        text: string;
        base: string;
        version: number;
    } | null;
}
/** A note edited in place, saved: in the library (saved), merged with a conflict to resolve (conflict), not sent and why (not-sent), or changed meanwhile, sent next time (waiting). */
interface ReferenceNoteSaved {
    state: 'saved' | 'conflict' | 'not-sent' | 'waiting';
    /** The text now (the merge, where there was one), the text it begins from, that text's version. */
    text: string;
    base: string;
    version: number;
    why?: string[];
}
/** A document linked to a note, and how it stands (0177, step 3). */
interface ReferenceLinkView {
    path: string;
    note: string;
    state: 'in-step' | 'not-sent' | 'conflict' | 'elsewhere' | 'gone' | 'problem' | 'waiting';
    why?: string[];
    at?: string;
}
/** An entry of the workspace's bibliography cited from a library. */
interface CitedEntryView {
    file: string;
    key: string;
    source: string;
    id: string;
    title: string;
    /** Whether the item says other than the entry now; null where none of the person's libraries switched on has it. */
    changed: boolean | null;
}
/**
 * The person's reference libraries (0177): their own, reached with their own key, never the workspace's. What is
 * cited is copied into the workspace's bibliography, so a document never depends on them.
 */
interface ReferenceService {
    /** The sources the host has, whose key is added, and the libraries switched on. */
    sources(): Promise<ReferenceSourceView[]>;
    /** A library's collections, and how its copy on this computer stands. */
    collections(source: string, library: string): Promise<{
        collections: ReferenceCollectionView[];
        updated: string | null;
        size: number;
        problem: string | null;
    }>;
    /** A page of a library's items: of a collection, matching words, in an order. */
    items(source: string, library: string, q: {
        collection?: string | null;
        text?: string;
        sort?: 'author' | 'year' | 'title' | 'added';
        start: number;
        limit: number;
    }): Promise<{
        total: number;
        items: ReferenceListItem[];
    }>;
    /** One item, whole (from whichever library switched on has it). */
    item(id: string): Promise<ReferenceItemView>;
    /** The entries the workspace's CSL JSON files cite from a library. */
    cited(): Promise<CitedEntryView[]>;
    /** Those entries (else every one whose item says other than it now) made as the item is now, keys kept: how many were. */
    updateCited(entries?: {
        file: string;
        key: string;
    }[]): Promise<number>;
    /**
     * Cite an item in the open document (the one last in focus) at its cursor, as typing @ does: its entry put in the
     * bibliography, the citation in the text. Whether there was a document to cite it in; rejects, saying why, if
     * citing failed.
     */
    citeInDocument(id: string): Promise<boolean>;
    /**
     * Quote words in the open document (the one last in focus) at its cursor, with their citation (0215: a passage of a
     * PDF): by an item of a library (`id`, its entry put in the bibliography) or a key the workspace's bibliography has.
     * Whether there was a document to quote it in; rejects, saying why, if citing failed. @since 2.7
     */
    quoteInDocument(q: Quotation): Promise<boolean>;
    /** An item's notes (0177, step 3), and whether the key may read notes there. */
    notes(item: string): Promise<{
        notes: ReferenceNoteView[];
        read: boolean;
    }>;
    /** A library's notes on their own (no item's). */
    libraryNotes(source: string, library: string): Promise<ReferenceNoteView[]>;
    /**
     * One of an item's files kept at its library (0179: a PDF shown), fetched once and kept on this computer. `progress`
     * is told as it comes (bytes so far, and of how many where known; 0185), `signal` stops it.
     */
    file(item: string, key: string, o?: {
        progress?(got: number, total: number | null): void;
        signal?: AbortSignal;
    }): Promise<Blob>;
    /** A note read: as Markdown, as safe HTML to show (drawn from the Markdown's schema, nothing of Zotero's), what a document cannot hold the same. */
    note(id: string): Promise<ReferenceNoteReadView>;
    /** A note made a document of its own in `folder` (a copy, not linked; what it cites put in the bibliography first): its path, and what it held that the document does not. */
    copyNote(id: string, folder?: string): Promise<{
        path: string;
        lost: string[];
    }>;
    /** A new note on an item, made from a document (it only adds): rejects, saying why, where the key may not write or the document holds what a note cannot. */
    newNote(item: string, path: string): Promise<{
        note: ReferenceNoteView;
        linked: string | null;
    }>;
    /**
     * A new note on an item, empty, to be written in place (0239): rejects, saying why, where the key may not write or
     * editing the library's notes from Kuraa is off. @since 2.18
     */
    startNote(item: string): Promise<ReferenceNoteView>;
    /** A document made from a note and linked to it, kept in step both ways (0177, step 3); the one already linked to it, if there is one. Rejects, saying why, where the note cannot be kept in step. */
    linkNote(id: string, folder?: string): Promise<{
        path: string;
        already?: boolean;
    }>;
    /** The workspace's documents linked to notes, and how each stands; with `now`, kept in step first. */
    links(now?: boolean): Promise<ReferenceLinkView[]>;
    /** A document unlinked from its note: the field taken out of its header; both stay. */
    unlink(path: string): Promise<void>;
    /** A link kept in step from another computer kept in step here instead (only where the document and the note are the same now): how each stands. */
    takeOver(path: string): Promise<ReferenceLinkView[]>;
    /** A note to edit in place (0177): its text and version, why it may not be edited here (if not), and what was typed here and not yet taken. */
    editNote(id: string): Promise<ReferenceNoteEditing>;
    /** What was typed in a note sent from the version it was read at (merged where it changed meanwhile, kept on this computer until taken). */
    saveNote(id: string, text: string, base: string, version: number): Promise<ReferenceNoteSaved>;
    /**
     * Items matching what was typed, from every library switched on: for citing in a note edited in place. With
     * `library` (0600: a Khaani project's group), from that one alone, a source's library by its id (`groups/456`), as
     * `sources` lists them: none where it is not one of those switched on, and why (`reason`, in words). `reason` too
     * where there is no library to search. `library` @since 0600
     */
    search(text: string, o?: {
        library?: {
            source: string;
            id: string;
        };
    }): Promise<{
        label: string;
        items: {
            id: string;
            key: string | null;
            authors: string[];
            year: string;
            title: string;
            library?: string;
        }[];
        reason?: string;
    }>;
    /** A key for an item cited in a note edited in place, nothing written into the workspace. */
    noteKey(item: string): Promise<string>;
    /** A Markdown document of the workspace linked to a note there is already: the note's text the document's (the note never overwritten; the document's own in its history). */
    linkDocument(id: string, path: string): Promise<{
        path: string;
    }>;
    /** Be told when the person's keys or libraries change (in Settings). Returns how to stop. */
    onChange(fn: () => void): () => void;
}

export { CITING_SERVICE, REFERENCE_DRAG_TYPE, REFERENCE_SERVICE };
export type { CitedEntryView, EditorReferences, Quotation, ReferenceCollectionView, ReferenceItemView, ReferenceLinkView, ReferenceListItem, ReferenceMatch, ReferenceNoteEditing, ReferenceNoteReadView, ReferenceNoteSaved, ReferenceNoteView, ReferenceService, ReferenceSourceView };
