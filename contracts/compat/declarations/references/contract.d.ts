import * as _kuraa_writer_feature_kit from '../feature-kit/index.js';
import { ShownGlyphPage, Json } from '../feature-kit/index.js';
export { ShownGlyph, ShownGlyphPage } from '../feature-kit/index.js';

/** A highlight made on a device, on a page of what was sent: its text, as the device read it from the page. */
interface DeviceHighlight {
    kind: 'highlight';
    /** Its id on the device, which never changes (a reMarkable's: the page's and the CRDT id of its first fragment). */
    id: string;
    /** The text highlighted, its fragments (one per line on the device) joined. */
    text: string;
    /** Its colour, as people name it ('yellow'). */
    colour: string;
    /** Where in the page's text the device says it starts, if it says. */
    start?: number;
    /** Its colour as it is shown (hex). */
    hex?: string;
    /**
     * Where the device drew it: a box for each of its fragments (a line, on a reMarkable), in the file's points, `x`
     * from the page's middle and `y` from its top, as `DeviceInk.box`. Where to find its text on the page, not its
     * shape: a PDF reader's highlight follows the glyphs (0251).
     */
    rects?: {
        x: number;
        y: number;
        w: number;
        h: number;
    }[];
}
/**
 * Ink made on a device (step 3): strokes lying close together (a word written in the margin, a circle, an
 * underline, an arrow), drawn as an SVG of their own.
 */
interface DeviceInk {
    kind: 'ink';
    /** Its id on the device, which never changes (a reMarkable's: the page's and the CRDT id of its first stroke). */
    id: string;
    /** The strokes, drawn: an SVG document of the component's own making, with nothing in it but paths. */
    svg: string;
    /**
     * Where it is on the page, in the file's points: `x` from the page's middle (left of it negative), `y` from its
     * top; null where the device keeps it relative to something else on the page (a reMarkable's ink on a page with
     * typed text, anchored to the text).
     */
    box: {
        x: number;
        y: number;
        w: number;
        h: number;
    } | null;
    /**
     * Its strokes where they lie, as `box` is (absent where it is null): each one's points ([x, y] in the file's points,
     * `x` from the page's middle, `y` from its top), its pen's width in points, and its colour (hex), in the order drawn
     * (0251: written into a PDF reader's ink).
     */
    strokes?: {
        points: [number, number][];
        width: number;
        colour: string;
    }[];
    /**
     * What text it is about (0242: placed by the component, by the text of the page it was made on, the PDF format's reading of its text (`PersonContext.shownType(name).layout`)):
     * the words it lies over, the line beside it, or what it was near. Absent where it is about the page alone: on a
     * page added on the device, anchored to typed text, or a page whose text could not be read.
     */
    about?: InkPlace;
}
/** What text ink is about (DeviceInk.about): the words it lies over, the line beside it, or what it was near. */
type InkPlace = {
    how: 'over' | 'beside';
    text: string;
} | {
    how: 'near';
    text: string | null;
};

/** An item as CSL JSON: `type`, `title`, `author`, `issued`, … (only what a source has). */
type CslItem = Record<string, unknown>;
/** One library a credential reaches, and what it may do there. */
interface ReferenceLibraryInfo {
    /** Its id, as the source names it: `users/123`, `groups/456` for Zotero. */
    id: string;
    /** What people call it: 'My Library', a group's name. */
    name: string;
    /** Whether its items may be read, its notes read (0177, step 3), and it changed. */
    read: boolean;
    notes: boolean;
    write: boolean;
}
/** Who a credential is, and the libraries it reaches. */
interface ReferenceAccount {
    /** Its name at the source, as people know the account there (Zotero: the username). */
    name: string;
    libraries: ReferenceLibraryInfo[];
}
/** One item of a library. */
interface ReferenceItem {
    /** Its address, which never changes: `http://zotero.org/users/123/items/ABCD2345`. */
    id: string;
    /** The citation key the item says it has at its source, if any (Zotero: its own field, or Better BibTeX's in Extra). */
    citationKey: string | null;
    /** The item as CSL JSON, whole: the host leaves out what it does not write into a workspace. */
    csl: CslItem;
    /** For browsing (0177, step 2), where the source keeps them: the collections it is in (their ids). */
    collections?: string[];
    /** Its type at the source ('journalArticle'), where that says more than CSL's. */
    kind?: string;
    /** When it was added to the library (ISO). */
    added?: string;
    /** How many notes and attachments it has. */
    notes?: number;
    attachments?: number;
    /** An address that shows it in the source's own app (`zotero://select/…`). */
    openIn?: string;
    /** Its files (0179): its attachments, each a file kept at the source, one on someone's own disk, or a web link. */
    files?: ReferenceFile[];
}
/** A file of an item (0179): one of its attachments. */
interface ReferenceFile {
    /** Its key at the source, which `ReferenceLibrary.file` is asked by. */
    key: string;
    title: string;
    /** Its type ('application/pdf'), where the source says. */
    type: string;
    /** Its file's name, where it has one. */
    name: string | null;
    /**
     * stored: kept at the source, to fetch (`file`); linked: on the disk of whoever added it, not to be fetched from
     * here; link: a web page, at `url`.
     */
    kind: 'stored' | 'linked' | 'link';
    url?: string;
    /** Its file's MD5 (hex), where the source says (a file kept there): the same bytes elsewhere are the same file (0251). */
    md5?: string;
}
/**
 * An annotation on a PDF kept at a reference library's source (0251), as the source has it: its kind, page, colour
 * and comment, and where it lies, to be drawn over its page (1118).
 */
interface PdfAnnotation {
    /** Its id at the source (Zotero's: its key). */
    id: string;
    /** Its version there: a change or deletion is sent at it. */
    version: number;
    kind: 'highlight' | 'underline' | 'ink' | 'note' | 'text' | 'image' | 'other';
    /** Its page, from 0. */
    page: number;
    /** Its colour (hex), its comment, and, for one on text, the text. */
    colour: string;
    comment: string;
    text?: string;
    /**
     * Where it lies, in the file's own space (points, y upwards): its boxes ([left, bottom, right, top]: a highlight's
     * lines, a note's place, an image's), or ink's strokes ([x, y, x, y, …]) and their width. @since references.sources 1.1
     */
    rects?: [number, number, number, number][];
    paths?: number[][];
    width?: number;
}

/**
 * A mark made on a device (a tablet's), to write on a PDF kept at the source (0251) as an annotation there. The source
 * draws it as its own PDF reader draws one made in it (0298, step 5): how a highlight's lines follow the glyphs, and
 * where an annotation sorts on its page, are the reader's, so the mark is given as the device has it, with the page's
 * glyphs. A mark that says nowhere it lies (a highlight with no boxes, ink with no place) is not given.
 */
interface PdfMarkWrite {
    /**
     * The mark, by an id that never changes (`urn:kuraa:remarkable:<document>:<mark>`): the source makes its own id from
     * it, the same each time, so writing it twice from anywhere makes it once.
     */
    from: string;
    /** Its page, from 0. */
    page: number;
    /** That page as the PDF draws it (the kernel's `ShownGlyphPage`: its box in the file's space, its label, its glyphs). */
    glyphs: ShownGlyphPage;
    /** The mark, in the device's terms (points from the page's top middle). */
    mark: DeviceHighlight | DeviceInk;
    /** On a change: its colour left as the source has it (changed there, it is theirs). */
    keepColour?: boolean;
}
/** What became of an annotation written (ReferenceLibrary.writeAnnotations). */
type PdfAnnotationWritten = 
/** Written: its id and new version, and its colour as the source keeps it, where one was written. */
{
    id: string;
    version: number;
    colour?: string;
}
/** Not written: one made from the same mark is there already (made before, from here or another computer), at this version. */
 | {
    exists: {
        id: string;
        version: number;
    };
}
/** Not written: it changed at the source since the version it was sent at. */
 | {
    changed: true;
}
/** Not written: it was deleted at the source. */
 | {
    gone: true;
}
/** Not written: refused, in words. */
 | {
    failed: string;
};
/** A collection of a library (0177, step 2): a folder of items, in a tree. */
interface ReferenceCollection {
    id: string;
    name: string;
    /** The collection it is in; null at the top. */
    parent: string | null;
    /** How many items are in it (not counting those in collections inside it). */
    size: number;
}
/** A note of a library (0177, step 3): an item's, or one on its own. */
interface ReferenceNote {
    /** Its address, which never changes. */
    id: string;
    /** The item it belongs to (its address); null for a note on its own. */
    parent: string | null;
    /** Its first line, as the source names notes. */
    title: string;
    /** Its version at the source: what a change to it is sent against. */
    version: number;
}
/** A note read: as Pandoc Markdown, as safe HTML to show, what it cites, and what a document cannot hold the same. */
interface ReferenceNoteRead {
    note: ReferenceNote;
    /** Its body as Pandoc Markdown (no header), citations by the keys `keyOf` gave. */
    markdown: string;
    /** It drawn as HTML from the Markdown's own schema (nothing of the source's HTML, so nothing that runs), to show. */
    shown: string;
    /** The items it cites, by address. */
    cites: string[];
    /** What it holds that a document cannot hold the same, in words; none where it comes through whole. */
    lost: string[];
    /**
     * Why it cannot be kept in step with a document both ways (0177, step 3: linking), in words: what is lost, what
     * would not go back, or a conversion that does not come back the same; none where it can be.
     */
    why?: string[];
    /** Its images, by the keys the source names them by (Zotero's attachments'), each shown from where `imageSrc` said. */
    images?: string[];
}
/** How a document's citations are named at a source, for a note written from it (0177, step 3). */
interface ReferenceNoteWriting {
    /** An item's address by the key the document cites it by; null where it is not from the source. */
    uriOf(key: string): string | null;
    /** An item's CSL JSON by its address, where known: for the note's citations to show. */
    itemData?(uri: string): CslItem | undefined;
}
/** How a page of a library's items is chosen (0177, step 2). */
interface ReferenceQuery {
    /** Only those in this collection; null or absent: the whole library. */
    collection?: string | null;
    /** Only those matching these words, as `search` matches them. */
    text?: string;
    /** In this order: by first author (the default), year (newest first), title, or when added (newest first). */
    sort?: 'author' | 'year' | 'title' | 'added';
    start: number;
    limit: number;
}
/** A library opened, kept as a copy on this computer. */
interface ReferenceLibrary {
    /** Bring the copy up to date with the source (only what changed since it last was). Throws, in words for people. */
    update(): Promise<void>;
    /** When the copy was last brought up to date (ISO), or null if it never was. */
    updated(): string | null;
    /** Items matching what was typed (a key, an author, a year, words of a title), best first, from the copy. */
    search(text: string, limit: number): Promise<ReferenceItem[]>;
    /** One item by its address, from the copy; null if it has none such. */
    item(id: string): Promise<ReferenceItem | null>;
    /** How many items the copy holds. */
    size(): number;
    /** Its collections, from the copy (0177, step 2: browsing). Absent in a source written before it. */
    collections?(): Promise<ReferenceCollection[]>;
    /** A page of its items, from the copy, and how many there are in all (0177, step 2). Absent in a source written before it. */
    items?(q: ReferenceQuery): Promise<{
        total: number;
        items: ReferenceItem[];
    }>;
    /** An item's notes, from the copy (0177, step 3), where the credential may read notes. Absent in a source written before it. */
    notes?(item: string | null): Promise<ReferenceNote[]>;
    /**
     * A note read, from the copy (0177, step 3), its citations written with the keys `keyOf` gives for the items'
     * addresses (null: none, the citation kept as the text the source shows); null if it has no such note.
     */
    note?(id: string, keyOf: (uri: string) => string | null, o?: {
        imageSrc?(key: string): string;
    }): Promise<ReferenceNoteRead | null>;
    /** The file of one of a note's images (its key as `images` names it), from the source: its bytes and type; null if it has none such. */
    image?(note: string, key: string): Promise<{
        bytes: Uint8Array;
        type: string;
    } | null>;
    /** An item's file kept at the source (one of `files`, kind stored): its bytes, type and name; null if it has none such. Kept on this computer once fetched. */
    file?(item: string, key: string): Promise<{
        bytes: Uint8Array;
        type: string;
        name: string | null;
    } | null>;
    /**
     * The same file as it comes (0185: its progress shown): its type, name and size (null where the source does not
     * say), and its bytes as they arrive, from the source or from this computer where kept. Stopping early (the reader
     * gone) leaves nothing half kept. Null if it has none such. Where a source has only `file`, the host uses that.
     */
    fileStream?(item: string, key: string): Promise<{
        type: string;
        name: string | null;
        size: number | null;
        body: AsyncIterable<Uint8Array>;
    } | null>;
    /**
     * A new note added at the source (0177, step 3: it only adds), on an item (its address) or on its own, made from a
     * document's body (Pandoc Markdown), its citations named by `w`; empty, an empty note (0239: one started from an
     * item, to be written in place). Where the document holds what a note cannot,
     * nothing is sent and that is said (`cannot`, in words). Throws, in words, where the source refuses it (a
     * credential that may not write). Absent in a source written before it.
     */
    addNote?(parent: string | null, markdown: string, w: ReferenceNoteWriting): Promise<{
        note: ReferenceNote;
    } | {
        cannot: string[];
    }>;
    /**
     * A note changed at the source to `markdown` (0177, step 3: a linked document kept in step), only if it is still
     * at `version`: its new version; `changed` where it changed meanwhile (nothing written: merge, and send again);
     * `cannot` where the text holds what a note cannot (nothing written). Nothing is sent that would change nothing.
     * Throws, in words, where the source refuses it. Absent in a source written before it.
     */
    updateNote?(id: string, markdown: string, version: number, w: ReferenceNoteWriting): Promise<{
        version: number;
    } | {
        changed: true;
    } | {
        cannot: string[];
    }>;
    /**
     * The file kept at the source whose bytes have this MD5 (hex), from the copy: the item it belongs to (its address)
     * and its key; null where none has (0251: a PDF put on a tablet by hand, found to be one of the library's).
     */
    fileByHash?(md5: string): Promise<{
        item: string;
        key: string;
    } | null>;
    /** The annotations on one of the source's files (its key), from the source (0251). Throws, in words. */
    annotations?(file: string): Promise<PdfAnnotation[]>;
    /**
     * Annotations written on one of the source's files (its key), in order, each made from a mark (0251), drawn by the
     * source (`PdfMarkWrite`: its marks given as the device has them, 0298 step 5). With no
     * `version`, made, where none made from the same mark is there (else `exists`); with one, changed only if still at
     * it (else `changed`, or `gone` where deleted there). A change writes where it lies, its kind and text, and its
     * colour where given; never its comment or tags, which are the source's. Throws, in words, where the source cannot
     * be reached or refuses them all (a credential that may not write).
     */
    writeAnnotations?(file: string, writes: {
        mark: PdfMarkWrite;
        version?: number;
    }[]): Promise<PdfAnnotationWritten[]>;
    /** An annotation deleted at the source (its id), only if still at `version`: else `changed`, or `gone` where deleted already. */
    deleteAnnotation?(id: string, version: number): Promise<'deleted' | 'changed' | 'gone'>;
    /**
     * What was deleted at the source since one of its versions (the library's, as `deleted` gave it last; 0 for all it
     * keeps): the ids, and its version now, to ask from next time (0251: a mark deleted there not written again).
     */
    deleted?(since: number): Promise<{
        ids: string[];
        version: number;
    }>;
    close(): void;
}
/**
 * A reference source, as a provider contributes it from its person part (`references.sources` 1.0): what it is, whose
 * account its own credential reaches, and each library opened with it. Its credential is its own, declared on its
 * `defineHost` and read by its part (`ctx.credential(name)`); its copies of libraries are in its own cache folder.
 */
interface ReferenceSource {
    /** Its id, which libraries and citations are known by: 'zotero'. Lowercase words, digits and dashes. */
    id: string;
    /** What people call it: 'Zotero'. */
    label: string;
    /** A sentence on what it is. */
    description?: string;
    /** Whose account its credential reaches, and the libraries it reaches; null without one (none entered, or none kept here). */
    account(): Promise<ReferenceAccount | null>;
    /**
     * One library its credential reaches, opened: a copy kept in its own cache folder, reached with its own credential;
     * null without one.
     */
    open(library: string): Promise<ReferenceLibrary | null>;
    /**
     * Be told, as it happens, of each library its credential reaches that has a new version (0177: linked documents kept
     * in step at once): its id. Returns how to stop. Absent in a source that cannot tell (they are asked every minute).
     */
    watch?(onChange: (library: string) => void): () => void;
    /** Be told as its credential is entered, changed or removed: what it reaches may differ. Returns how to stop. */
    onAccount(fn: () => void): () => void;
}
/** `references.sources` 1.x, a contribution point and provider contract, passed on by the service point `references.libraries`: References' sources of reference libraries; a provider's manifest requires it, so it is off while References is. */
declare const REFERENCE_SOURCES: _kuraa_writer_feature_kit.ContributionPoint<ReferenceSource>;
/** `references.libraries` 1.x, a service point: the person's reference libraries, every source's: `ctx.service(REFERENCE_LIBRARIES)`. */
declare const REFERENCE_LIBRARIES: _kuraa_writer_feature_kit.ServicePoint<ReferenceLibraries>;
/** One of the person's libraries switched on, opened: its source, what it is, and its copy. */
interface OpenedLibrary {
    source: {
        id: string;
        label: string;
    };
    info: ReferenceLibraryInfo;
    library: ReferenceLibrary;
}
/** A library as the person has it: switched on (`on`), its notes edited from Kuraa (`edits`, 0191), their devices' marks written to it (`marks`, 0251). */
type ChosenLibrary = ReferenceLibraryInfo & {
    on: boolean;
    edits: boolean;
    marks: boolean;
};
/**
 * The person's libraries (`references.libraries` 1.0), from References' person part: on a host that runs it for them
 * (one that manages its person, or a server device, where its sources reach nothing), whichever workspaces are open; null
 * elsewhere, or while References is off for them. Ask again as it is used rather than keep it.
 */
interface ReferenceLibraries {
    /** The reference sources in use for the person, by id and name, whether they have a credential for one or not. */
    sources(): {
        id: string;
        label: string;
    }[];
    /** The person's libraries switched on, each opened, in the order their sources are listed: none without a credential. */
    opened(): Promise<OpenedLibrary[]>;
    /**
     * A library's copy brought up to date: now, waited for (`now`), or else in the background, begun only where it was
     * never made or is stale.
     */
    refresh(l: OpenedLibrary, o?: {
        now?: boolean;
    }): Promise<void>;
    /** What went wrong the last time a library's copy was brought up to date, in words; null if nothing did. */
    problem(l: OpenedLibrary): string | null;
    /** Why no library can be searched, in words, where none can: no credential, every library switched off, no source. */
    whyNone(): Promise<string>;
    /** Whether the person lets Kuraa change a library's notes as they edit them (References' settings: theirs to switch on). */
    editsOn(l: OpenedLibrary): Promise<boolean>;
    /**
     * One library the person's credential reaches, switched on or not, opened, its copy made first where it never was
     * (and brought up to date in the background where it is old); null where it does not reach it, or there is none.
     * `info.write` says whether the credential may change it.
     */
    library(source: string, library: string): Promise<OpenedLibrary | null>;
    /** Whether the person lets their devices' marks be written to a library (0251; References' settings). */
    marksOn(l: OpenedLibrary): Promise<boolean>;
    /** Whose account the person's credential for a source reaches, and each library it reaches as they chose it; null without one. */
    account(source: string): Promise<{
        name: string;
        libraries: ChosenLibrary[];
    } | null>;
    /**
     * Be told, as it happens, that one of the person's libraries changed (where a source can tell), or what they chose of
     * them did (a library switched on or off, here or on another computer of theirs). Returns how to stop.
     */
    watch(onChange: () => void): () => void;
    /**
     * Be told only that what the person chose changed (here or on another computer of theirs), or which sources or
     * credentials there are: what the libraries switched on are. Watches no source. Returns how to stop.
     */
    onChoices(fn: () => void): () => void;
}
/** What the person chose of one library, where it differs from where each starts (searched; notes not edited, marks not written). */
interface LibraryChoice {
    on?: boolean;
    edits?: boolean;
    marks?: boolean;
}
/** What the person chose of their libraries, by source, then library: References' settings for them (`libraries`). */
type LibraryChoices = {
    [source: string]: {
        [library: string]: LibraryChoice;
    };
};
/** The choices read from settings as they are kept (JSON from anywhere, a hand's edit): what is not one, left out. */
declare function choicesIn(v: Json | undefined | null): LibraryChoices;

export { REFERENCE_LIBRARIES, REFERENCE_SOURCES, choicesIn };
export type { ChosenLibrary, CslItem, DeviceHighlight, DeviceInk, InkPlace, LibraryChoice, LibraryChoices, OpenedLibrary, PdfAnnotation, PdfAnnotationWritten, PdfMarkWrite, ReferenceAccount, ReferenceCollection, ReferenceFile, ReferenceItem, ReferenceLibraries, ReferenceLibrary, ReferenceLibraryInfo, ReferenceNote, ReferenceNoteRead, ReferenceNoteWriting, ReferenceQuery, ReferenceSource };
