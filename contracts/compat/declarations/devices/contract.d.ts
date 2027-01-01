import * as _kuraa_writer_feature_kit from '../feature-kit/index.js';
import { SentComment } from '../feature-kit/index.js';
export { SentComment } from '../feature-kit/index.js';
import { DeviceHighlight, DeviceInk } from '../references/contract.js';
export { DeviceHighlight, DeviceInk, InkPlace } from '../references/contract.js';

/** Whose device a pairing reaches, as people know them; and what their plan keeps, in words, where that matters. */
interface DeviceAccount {
    name: string;
    limits?: string;
}
/** A file sent to a device, as it holds it. */
interface SentItem {
    /** Its id on the device, which never changes. */
    id: string;
    /** Its version there: another once something on the device changed it (a mark made). */
    version: string;
    /** Its name there, as people see it. */
    name: string;
    /** The folders below the component's own place it is in. */
    folder: string[];
    /**
     * Where it came from, as the file says (written when it was sent: `DeviceSendOptions.origin`); null where it says
     * nothing Kuraa wrote. Given by `sent()`, which reads it once for each item and remembers it (what was sent never
     * changes); absent from what `send` and captures give.
     */
    origin?: PdfOrigin | null;
}
/** What a document is sent with (0242): where it came from, and its comments. */
interface DeviceSendOptions {
    /** Written into the file, so that any computer reading it from the device can tell where it came from (`SentItem.origin`). */
    origin?: PdfOrigin;
    /**
     * A document's comments, drawn into the file as the device shows them (a reMarkable: highlights on their passages,
     * the comments beside them in the margin, those with no room or no place on a page at the end).
     */
    comments?: SentComment[];
}
/** A document sent: the item it is on the device; where comments were given, how many beside their passages and how many at the end. */
interface SentDocument extends SentItem {
    inMargin?: number;
    atEnd?: number;
}
/** Being sent a document. */
interface DeviceSend {
    /** The formats it takes. */
    formats: ('pdf' | 'epub')[];
    /**
     * Add a file in the component's own place on the device, `folder` below it (made if not there), named `name`.
     * Never replaces, moves or changes anything already there. Throws, in words for people.
     */
    send(file: Uint8Array, format: 'pdf' | 'epub', name: string, folder: string[], o?: DeviceSendOptions): Promise<SentDocument>;
    /** What is in its own place, each item with its current version and where it came from. */
    sent(): Promise<SentItem[]>;
    /** An item's file, as it is there. */
    file(item: SentItem): Promise<Uint8Array>;
    /**
     * A document of the formats it takes anywhere on the device, by its id (0251: a PDF linked to a reference library's,
     * wherever the person keeps it, sent by Kuraa or put there by hand): its version, name and folders from the
     * library's top; null where it is gone or not such a document. Once found, its `file` and `marks` may be read as an
     * item sent's are.
     */
    find?(id: string): Promise<SentItem | null>;
}
/** A page of what was sent, with the marks made on it. */
interface MarkedPage {
    /** The page's id on the device. */
    id: string;
    /** Its page in the file sent, from 0; null for a page added on the device. */
    page: number | null;
    marks: (DeviceHighlight | DeviceInk)[];
}
/** Giving back the marks made on what was sent (step 2: highlights; step 3: ink). */
interface DeviceMarks {
    /** The marks on an item sent, page by page (only pages with marks). Throws, in words for people. */
    marks(item: SentItem): Promise<MarkedPage[]>;
}
/** Something made on a device, to bring into the workspace (step 5: a notebook). */
interface Capture {
    /** Its id on the device, which never changes. */
    id: string;
    /** Its version there. */
    version: string;
    /** Its name there, as people see it: the document's title. */
    name: string;
    /** The folders below the component's own place it is in. */
    folder: string[];
}
/** A capture as a document: its body as Markdown, and the files it names (drawings), each named in its own folder. */
interface CaptureContent {
    markdown: string;
    files: {
        name: string;
        bytes: Uint8Array;
        type: string;
    }[];
}
/**
 * Giving what was made on the device (step 5): what is in the component's own place there, listed; and, where it
 * can (0233), one anywhere on the device, found by its id as the library names it: browsed there, then copied or
 * linked.
 */
interface DeviceCaptures {
    /** What there is to bring in from the component's own place. */
    list(): Promise<Capture[]>;
    /**
     * One anywhere on the device, by its id (a library entry's): null where there is none, it is gone, or it is not
     * something to bring in. Its `folder`: the folders it is in from the library's top. Reads no document's content
     * where the device can say what it is without.
     */
    find?(id: string): Promise<Capture | null>;
    /** One `list` or `find` gave, as a document: its Markdown naming its files as `filesDir/<name>`. Throws, in words for people. */
    take(capture: Capture, filesDir: string): Promise<CaptureContent>;
}
/** An item of a device's whole library (0181, the Devices view): a folder or a document, never its content. */
interface LibraryEntry {
    id: string;
    name: string;
    /** Its folder's id: '' at the top. */
    parent: string;
    folder: boolean;
    /** When it last changed (ISO), where the device says. */
    modified: string | null;
    /**
     * Its version there, where the device says: another once anything of it changed (its name, its folder, a document's
     * pages), so that a folder linked whole (0465) reads again only what changed.
     * @since devices.kinds 1.1
     */
    version?: string;
}
/**
 * A paragraph of a notebook's typed text, in its style, or a drawing (its handwriting): as the Devices view shows a
 * notebook, and bringing one in writes it. A numbered item has its number, counted from one in each list.
 */
type NotebookBlock = {
    kind: 'text';
    style: 'plain' | 'heading' | 'bold' | 'bullet' | 'bullet2' | 'check' | 'checked' | 'numbered';
    text: string;
    number?: number;
}
/** An SVG of the component's own making (strokes' numbers alone), and its share of the page's width (percent). */
 | {
    kind: 'drawing';
    svg: string;
    share: number;
};
/** A document of a device's library opened to read: a file as it is there, or a notebook's pages. */
type OpenedDocument = {
    name: string;
    format: 'pdf' | 'epub';
    bytes: Uint8Array;
} | {
    name: string;
    format: 'notebook';
    pages: NotebookBlock[][];
};
/**
 * The device's whole library, to browse (0181, the Devices view): listed, and a document read when it is opened,
 * never otherwise. Nothing of it is written anywhere but the component's own place on this computer, unless the person
 * makes a folder there or moves something to its trash (0390), or changes a folder linked whole (0465, step 2).
 */
interface DeviceLibrary {
    /**
     * Every folder and document (none in the trash); `own`, the folder Kuraa keeps to, where there is one; `trashed`, what
     * was put in the device's trash (a folder there for all that is in it), where `restore` can take it out (1134; since
     * devices.kinds 1.3).
     */
    list(): Promise<{
        entries: LibraryEntry[];
        own: string | null;
        trashed?: LibraryEntry[];
    }>;
    /** A document, read now. Throws, in words, where it is gone or cannot be read. */
    open(id: string): Promise<OpenedDocument>;
    /**
     * A folder made, named `name`, in the folder `parent` ('' at the top) anywhere in the library: it, as listed. Throws,
     * in words, where `parent` is gone. Absent where the device cannot; Devices gives it only while the person allows
     * changing the device from Kuraa (0390, the switch of 0252).
     */
    makeFolder?(name: string, parent: string): Promise<LibraryEntry>;
    /**
     * Folders and documents anywhere in the library moved to the device's trash, a folder with all that is in it, where
     * the person can take them out again on the device: never deleted for good. Those gone already are let be. How many
     * were moved. Absent where the device cannot; given as `makeFolder` is (0390).
     */
    trash?(ids: string[]): Promise<{
        trashed: number;
    }>;
    /**
     * What is in the device's trash, by `list`'s `trashed`, taken out of it to the top of the library, a folder with all
     * that is in it; those no longer there let be. How many were taken out. Absent where the device cannot; given as
     * `makeFolder` is (1134).
     * @since devices.kinds 1.3
     */
    restore?(ids: string[]): Promise<{
        restored: number;
    }>;
    /**
     * What each of the library's documents named is (0465: a folder linked whole brings a notebook in as a document, a
     * PDF or an EPUB as one naming it): by id, those gone or folders left out. Reads no more than it must: a document's
     * small file saying what it is, kept by its version where the device can.
     * @since devices.kinds 1.1
     */
    formats?(ids: string[]): Promise<Record<string, 'pdf' | 'epub' | 'notebook'>>;
    /**
     * Folders and documents anywhere in the library moved into the folder `parent` ('' at the top), as the person moves
     * them in a folder linked whole (0465, step 2) or in the Devices view (1134): those gone already, or in the trash, let be; a folder never into one
     * in it. How many were moved. Absent where the device cannot; given as `makeFolder` is.
     * @since devices.kinds 1.1
     */
    move?(ids: string[], parent: string): Promise<{
        moved: number;
    }>;
    /**
     * A folder or document renamed, as the person renames it in a folder linked whole (0465, step 2) or in the Devices
     * view (1134): it, as listed.
     * Throws, in words, where it is gone. Absent where the device cannot; given as `makeFolder` is.
     * @since devices.kinds 1.1
     */
    rename?(id: string, name: string): Promise<LibraryEntry>;
    /**
     * A notebook made, named `name`, in the folder `parent` ('' at the top), with `pages` blank pages (at least one), for
     * a document made in a folder linked whole (0465, step 2) to be typed into (`DevicePages.edit`): it, as listed, with
     * its version. Absent where the device cannot; given as `makeFolder` is.
     * @since devices.kinds 1.1
     */
    makeNotebook?(name: string, parent: string, pages: number): Promise<LibraryEntry>;
    /**
     * A file added, named `name`, in the folder `parent` ('' at the top) anywhere in the library, as the person drops it
     * on a folder in the Devices view (0720): a PDF or an EPUB, as the device takes them (`DeviceSend.formats`). Never
     * replaces: a name already there is another document. It, as listed, with its version. Throws, in words, where
     * `parent` is gone. Absent where the device cannot; given as `makeFolder` is.
     * @since devices.kinds 1.2
     */
    add?(name: string, file: Uint8Array, format: 'pdf' | 'epub', parent: string): Promise<LibraryEntry>;
}
/**
 * A stroke on a device's page, as it is drawn (0252): in the page's units (`DrawnDocument.dpi` to the inch), `x` from
 * the page's middle (left of it negative), `y` from its top; or, in a group anchored to typed text, from the group's
 * anchor (`PageGroup`).
 */
interface PageStroke {
    /** Its id on the device, which never changes. */
    id: string;
    /** Its pen, as the device names it ('ballpoint', 'fineliner', 'highlighter', …). */
    pen: string;
    /** Its colour, as CSS has it ('#000000'). */
    colour: string;
    /** How opaque it is drawn, where it is not wholly (a highlighter's). */
    opacity?: number;
    /** How wide it is drawn, in the page's units. */
    width: number;
    /** Its points, `x` and `y` after one another. */
    points: number[];
}
/** A highlight on a page's text: its words, and a rectangle for each line of them, in the page's units. */
interface PageHighlight {
    id: string;
    text: string;
    colour: string;
    rects: {
        x: number;
        y: number;
        w: number;
        h: number;
    }[];
}
/**
 * Strokes kept relative to a character of the page's typed text (a reMarkable's handwriting on a page you have typed
 * on, moving with the text as it is laid out): `paragraph` and `offset` say which character (`offset` past the
 * paragraph's end: its line's end), or `end`, the text's end; its strokes' `x` from `originX`, their `y` from the top
 * of that character's line.
 */
interface PageGroup {
    id: string;
    anchor: {
        paragraph: number;
        offset: number;
    } | 'end';
    originX: number;
    strokes: PageStroke[];
}
/** A paragraph of a page's typed text, in its style (as `NotebookBlock`'s). */
interface PageParagraph {
    style: 'plain' | 'heading' | 'bold' | 'bullet' | 'bullet2' | 'check' | 'checked' | 'numbered';
    text: string;
    number?: number;
}
/** A page of a device's document, as the device draws it (0252). */
interface DrawnPage {
    /** Its id on the device. */
    id: string;
    /** Its page in the document's PDF, from 0; null for a notebook's page or one added on the device. */
    pdfPage: number | null;
    /** Its size in the page's units, where it is its own (a notebook's page; a PDF's page is as big as the PDF's). */
    size: {
        width: number;
        height: number;
    } | null;
    /** What it is drawn on, as the device names it ('P Dots S'), where it says; null for none or a PDF's page. */
    template: string | null;
    /** Strokes placed on the page itself. */
    strokes: PageStroke[];
    /** Strokes kept relative to its typed text. */
    groups: PageGroup[];
    highlights: PageHighlight[];
    /**
     * Its typed text, where it has some: where its block is, how wide, and its paragraphs; and (to edit it: 0252, step 5)
     * its characters as the device keeps them, the paragraphs' text with the newlines between and after them, each with
     * its id there (`ids[i]` is `chars[i]`'s).
     */
    text: {
        x: number;
        y: number;
        width: number;
        paragraphs: PageParagraph[];
        chars?: string;
        ids?: string[];
    } | null;
}
/** A document of a device's library, its pages as they are drawn (0252). */
interface DrawnDocument {
    name: string;
    format: 'pdf' | 'epub' | 'notebook';
    /** Its version there: another once anything on it changed. */
    version: string;
    /** The page's units to the inch (a Paper Pro's: 229); a PDF's point is `dpi / 72` of them. */
    dpi: number;
    pages: DrawnPage[];
}
/**
 * An edit of a device's page, made in Kuraa (0252, steps 3 and 4): a stroke drawn (in the page's units, on the page
 * itself: `x` from its middle, `y` from its top; a pen and colour the device has, as `DrawnPage` names them, and how
 * wide); a highlight made on a PDF's page (its words, its colour, a rectangle for each line of them, in the same
 * units); or a mark (a stroke, a highlight) deleted by its id.
 */
type PageEdit = {
    kind: 'stroke';
    page: string;
    pen: string;
    colour: string;
    width: number;
    points: number[];
} | {
    kind: 'highlight';
    page: string;
    colour: string;
    text: string;
    rects: {
        x: number;
        y: number;
        w: number;
        h: number;
    }[];
} | {
    kind: 'delete';
    page: string;
    id: string;
} | PageTextEdit;
/**
 * Typed text edited (0252, step 5), by the ids its characters had when read (`DrawnPage.text.ids`), so that it is
 * written beside whatever the device's person typed meanwhile: words inserted after a character (`after`, or the
 * text's start: null), characters deleted (one gone meanwhile let be), and paragraphs' styles set (a paragraph named by
 * the newline before it: `0:0` for the first; a newline this edit inserts, as `new:<insert>:<character>`, counted from
 * 0). Inserts are written in the order given, and one after another at one place stay in that order.
 */
interface PageTextEdit {
    kind: 'text';
    page: string;
    inserts: {
        after: string | null;
        text: string;
    }[];
    deletes: string[];
    styles: {
        paragraph: string;
        style: PageParagraph['style'];
    }[];
}
/**
 * A document's pages read as they are drawn (0252, step 2): each mark where it is, to show; and written (step 3).
 *
 */
interface DeviceDocumentPages {
    /** One document of the library, by its id. Throws, in words, where it is gone or cannot be read. */
    read(id: string): Promise<DrawnDocument>;
    /**
     * Edits made to a document's pages, written to the device as edits of their own (never a page replaced): to the
     * document as the device has it now, whatever changed there meanwhile, so a mark gone meanwhile is not deleted again.
     * Its new version, and the id each stroke or highlight added has there (in the order given). Throws, in words, where it cannot.
     * Absent where the device cannot be written; Devices gives it only while the person allows it (0252).
     */
    edit?(id: string, edits: PageEdit[]): Promise<{
        version: string;
        added: string[];
    }>;
}
/** A device opened with its pairing (`DeviceKind.open`): the abilities it has. */
interface DeviceConnection {
    send?: DeviceSend;
    marks?: DeviceMarks;
    captures?: DeviceCaptures;
    library?: DeviceLibrary;
    /** */
    pages?: DeviceDocumentPages;
    /** Be told when the device may have changed something (a tablet finished syncing). Returns how to stop. */
    changes?(onChange: () => void): () => void;
    close(): void;
}
/** Where a PDF Kuraa made says it came from, in its document information (`KuraaOrigin`, 0181). */
interface PdfOrigin {
    /** The workspace, by its first commit: the same in every copy of it, shared or not. */
    workspace: string;
    /** What it is called, for people reading the PDF's properties. */
    name: string;
    /** The document, or the folder compiled (ending in `/`, the top level `/`: 0093). */
    path: string;
    /** The commit it was rendered at (null: none yet). */
    commit: string | null;
    /** When it was sent (ISO). */
    sent: string;
}

/** A PDF's text where it lies (the kernel's ShownPage, as the PDF format's shown type reads it: `layout`): each page's lines, each line's characters where they are, in points from its top left. */
interface PdfPage {
    width: number;
    height: number;
    lines: {
        y0: number;
        y1: number;
        chars: {
            ch: string;
            x0: number;
            x1: number;
        }[];
    }[];
}
/**
 * A kind of device (0427 §4: `devices.kinds` 1.0), as its provider's person part contributes it: who it is, whose
 * account its pairing reaches, and the device opened with that pairing. Its pairing is the provider's own credential
 * (`HostFeature.credentials`, `serverDevice: true` where a server device may keep it), entered on its page in Settings ›
 * Components, read by the provider's own part; Devices never holds it.
 */
interface DeviceKind {
    /** Its id, which the routes name it by: 'remarkable'. */
    id: string;
    /** What people call it: 'reMarkable'. */
    label: string;
    /** A sentence on what it is. */
    description?: string;
    /** Whose account its pairing reaches, as people know it, and what their plan keeps where that matters; null where it is not paired. */
    account(): Promise<DeviceAccount | null>;
    /**
     * The device opened with its pairing: a new connection each time, which Devices opens once for the person and closes
     * as the pairing changes (`onAccount`) or Devices stops; null where it is not paired.
     */
    open(): Promise<DeviceConnection | null>;
    /** Be told as its pairing is entered, changed or removed. Returns how to stop. */
    onAccount(fn: () => void): () => void;
}
/** `devices.kinds` 1.x, a contribution point and provider contract, passed on by the service point `devices.connections` (and so `devices.devices`): the kinds of device, as a provider contributes one: `contribute(DEVICE_KINDS, { id, label, account, open, onAccount })`. */
declare const DEVICE_KINDS: _kuraa_writer_feature_kit.ContributionPoint<DeviceKind>;
/** A device as Devices lists it: its kind's id and name, and the feature that gives it (whose row holds its pairing). */
interface DeviceListed {
    id: string;
    label: string;
    /** The provider's feature, by its id: its page in Settings › Components has its pairing. */
    feature: string;
}
/**
 * Devices' service for the person (0427 §4: `devices.connections` 1.0), offered by its person part, for any part of a
 * feature that names it (its own workspace part): the devices its providers give, each opened once for the person and
 * every workspace, its changes fanned out, and whether the person lets Kuraa change it.
 */
interface DeviceConnections {
    /** The kinds of device the providers in use give, in their order. */
    devices(): DeviceListed[];
    /** Whose account a device's pairing reaches, and what it says of it (`limits`); null where it is not paired. */
    paired(device: string): Promise<{
        account: string;
        limits?: string;
    } | null>;
    /**
     * Whether the device may be changed from Kuraa (0252, 0390): the person's switch, Devices' setting for them, off until
     * switched on; null where nothing of it can be changed (not paired, or a device that cannot).
     */
    writes(device: string): Promise<boolean | null>;
    /** That switch set; throws, in words, where it cannot be (not paired). */
    setWrites(device: string, on: boolean): Promise<void>;
    /**
     * The device opened, once for every workspace; without what changes it (its pages' `edit`, its library's `makeFolder`,
     * `trash`, `move`, `rename`, `makeNotebook` and `add`) while the person's switch is off; null where it is not paired or no provider gives it.
     */
    connection(device: string): Promise<DeviceConnection | null>;
    /** Be told when a paired device says it changed (a tablet synced), or its pairing changed. Returns how to stop. */
    onChange(device: string, fn: () => void): () => void;
}
/** `devices.connections` 1.x, a service point: Devices' service: `ctx.service(DEVICE_CONNECTIONS)`, its manifest naming it. */
declare const DEVICE_CONNECTIONS: _kuraa_writer_feature_kit.ServicePoint<DeviceConnections>;

/** `devices.pdf-links` 1.x, a service point: the PDF links, as a feature asks for them (`ctx.service(PDF_LINKS_SERVICE)`). */
declare const PDF_LINKS_SERVICE: _kuraa_writer_feature_kit.ServicePoint<PdfLinkService>;
/**
 * `devices.devices` 1.x, a service point: the person's devices (0181), as a feature asks for them (`ctx.service(DEVICE_SERVICE)`): to
 * send a document to, the marks made on what was sent, their libraries and notebooks. `CoreHost.devices` until 0298.
 */
declare const DEVICE_SERVICE: _kuraa_writer_feature_kit.ServicePoint<DeviceService>;
/**
 * A library's own page for its items (1152): what Devices opens from a PDF on a device that is one of them. The Library's.
 * @since devices.item-pages 1.0
 */
interface ItemPages {
    /** An item shown by its address, its title where known, in the pane there or another, as the click said (`how`). */
    show(item: {
        id: string;
        title?: string;
    }, how: 'here' | 'tab' | 'beside'): void;
}
/** `devices.item-pages` 1.x, a contribution point: `contribute(ITEM_PAGES, { show(item, how) { … } })`. @since devices.item-pages 1.0 */
declare const ITEM_PAGES: _kuraa_writer_feature_kit.ContributionPoint<ItemPages>;
/** A PDF on a device linked to a library's file, as it stands (0251). */
interface PdfLinkView {
    id: string;
    device: {
        id: string;
        label: string;
    };
    /** The document on the device, and its name there. */
    document: string;
    name: string;
    source: {
        id: string;
        label: string;
    };
    library: string;
    /** The library's item (its address) and its file's key. */
    item: string;
    file: string;
    /** in step (`at`, when last; `notWritten`, what was not and why), or stopped (`why`). */
    state: 'in-step' | 'stopped';
    why: string[];
    at: string | null;
    notWritten: string[];
    /** Its marks: written to the library, deleted there (not written again), erased here but kept there (worked on there). */
    marks: {
        written: number;
        deletedThere: number;
        goneHere: number;
    };
}
/** A library's file a PDF on a device is (the same bytes), and whether marks may be written to it (0251). */
interface PdfLinkMatch {
    source: string;
    /** What people call the source: 'Zotero'. */
    sourceLabel: string;
    library: string;
    libraryName: string;
    item: string;
    file: string;
    title: string;
    /** Why marks may not be written to the library now, in words; null where they may. */
    mayWrite: string | null;
}
/** A PDF of a library's and its place on a device: which library, item and file, and which device (and document there). */
interface PdfLinkTarget {
    device: string;
    source: string;
    library: string;
    item: string;
    file: string;
}
/**
 * The person's PDF links (0251): a library's PDF sent clean to a device, or one there already linked, and what is
 * marked on it there written to the library as its own annotations, one way, while Kuraa runs. Each rejects, saying
 * why, where it cannot be (not paired, no key, writing marks to that library off, not the same file).
 */
interface PdfLinkService {
    /** Every link, as it stands. */
    list(): Promise<PdfLinkView[]>;
    /** The library's PDF sent to the device as it is, into the device's folder for the library, and linked. */
    send(target: PdfLinkTarget): Promise<PdfLinkView>;
    /** A PDF on the device (`document`) linked to the library's file: only where they are the same file. */
    link(target: PdfLinkTarget & {
        document: string;
    }): Promise<PdfLinkView>;
    /** What is marked on a PDF on the device written to the library once, nothing linked (0191's copy). */
    copy(target: PdfLinkTarget & {
        document: string;
    }): Promise<{
        written: number;
        notWritten: string[];
    }>;
    /** The library's file a PDF on the device is (by its bytes); null where none of the person's libraries has it. */
    match(device: string, document: string): Promise<PdfLinkMatch | null>;
    /** A link kept in step now (one stopped tried again). */
    keep(id: string): Promise<PdfLinkView>;
    /** A link ended; what was written stays in the library. */
    unlink(id: string): Promise<void>;
    /** Be told when links were made or ended here, or kept in step. Returns how to stop. */
    onChange(fn: () => void): () => void;
}
/** A device paired here that documents can be sent to (0181). */
interface DeviceView {
    id: string;
    /** What people call it: 'reMarkable'. */
    label: string;
    /** The formats it takes: 'pdf'. */
    formats: string[];
}
/** A device, as the Devices view shows it (0181). */
interface DeviceOverview {
    id: string;
    label: string;
    /** Whose account the pairing reaches; null where it is not paired here. */
    account: string | null;
    /** Whether its whole library can be browsed. */
    browse: boolean;
    /** Documents sent to it from this workspace, the latest first. */
    sent: {
        id: string;
        name: string;
        folder: string[];
        /** What it was made from: a document, or a folder compiled (ending in `/`, the top level `/`). */
        path: string;
        sent: string | null;
        highlights: number;
        drawings: number;
        /** The marks on it not kept yet. */
        notKept: number;
    }[];
    /** Notebooks in the Kuraa folder, to bring in; null where it brings in nothing. */
    /** Each with the document linked to it in this workspace (0191), if one is. */
    notebooks: {
        id: string;
        name: string;
        folder: string[];
        linked?: string | null;
    }[] | null;
    /** What could not be read of it, in words. */
    problems: string[];
}
/**
 * A device's folder (or its whole library) linked whole to a folder of the workspace (0465), as it stands: in step;
 * filling (`waiting` still to come in); gone (the device's folder is no longer there); problem (`why`); elsewhere (kept
 * by the linker's Kuraa, not this); waiting (not tried yet).
 */
interface FolderLinkView {
    /** The workspace's folder. */
    path: string;
    device: {
        id: string;
        label: string;
    };
    /** The device's folder by its id; `''` its whole library. */
    folder: string;
    /** The device's folder's name; `''` for the whole library. */
    name: string;
    by: {
        name: string;
        you: boolean;
    } | null;
    state: 'in-step' | 'filling' | 'gone' | 'problem' | 'elsewhere' | 'waiting';
    why: string[];
    at: string | null;
    /** Its documents here, and those still to come in. */
    documents: number;
    waiting: number;
}
/** A folder or a document of a device's library (0181, the Devices view). */
interface DeviceLibraryEntry {
    id: string;
    name: string;
    parent: string;
    folder: boolean;
    modified: string | null;
}
/** A paragraph of a notebook in its style, or a drawing (an SVG of the component's making) and its share of the page's width. */
type DeviceNotebookBlock = {
    kind: 'text';
    style: 'plain' | 'heading' | 'bold' | 'bullet' | 'bullet2' | 'check' | 'checked' | 'numbered';
    text: string;
    number?: number;
} | {
    kind: 'drawing';
    svg: string;
    share: number;
};
/** A document of a device's library, read to show. */
type DeviceDocument = {
    name: string;
    format: 'pdf' | 'epub';
    blob: Blob;
} | {
    name: string;
    format: 'notebook';
    pages: DeviceNotebookBlock[][]; /** The document linked to it in this workspace (0191), if one is. */
    linked?: string | null;
};
/**
 * A stroke on a device's page, as the device draws it (0252): in the page's units (`DevicePages.dpi` to the inch),
 * `x` from the page's middle, `y` from its top; in a group, from its anchor. Its points, `x` and `y` after one another.
 */
interface DevicePageStroke {
    id: string;
    pen: string;
    colour: string;
    opacity?: number;
    width: number;
    points: number[];
}
/** A highlight on a page's text: its words, a rectangle for each line, in the page's units. */
interface DevicePageHighlight {
    id: string;
    text: string;
    colour: string;
    rects: {
        x: number;
        y: number;
        w: number;
        h: number;
    }[];
}
/**
 * Strokes kept relative to a character of the page's typed text (its paragraph and offset, or the text's end): `x`
 * from `originX`, `y` from the top of that character's line.
 */
interface DevicePageGroup {
    id: string;
    anchor: {
        paragraph: number;
        offset: number;
    } | 'end';
    originX: number;
    strokes: DevicePageStroke[];
}
/** A page of a device's document as the device draws it (0252). */
interface DevicePage {
    id: string;
    /** Its page in the document's PDF, from 0; null for a notebook's page or one added on the device. */
    pdfPage: number | null;
    /** Its size in the page's units, where it is its own (a PDF's page is as big as the PDF's). */
    size: {
        width: number;
        height: number;
    } | null;
    /** What it is drawn on, as the device names it ('P Dots S'). */
    template: string | null;
    strokes: DevicePageStroke[];
    groups: DevicePageGroup[];
    highlights: DevicePageHighlight[];
    text: {
        x: number;
        y: number;
        width: number;
        paragraphs: {
            style: Extract<DeviceNotebookBlock, {
                kind: 'text';
            }>['style'];
            text: string;
            number?: number;
        }[];
        chars?: string;
        ids?: string[];
    } | null;
}
/** A document of a device's library, its pages as the device draws them (0252, step 2). */
interface DevicePages {
    name: string;
    format: 'pdf' | 'epub' | 'notebook';
    version: string;
    /** The page's units to the inch; a PDF's point is `dpi / 72` of them. */
    dpi: number;
    pages: DevicePage[];
    /** The document linked to it in this workspace (0191), if one is (a notebook). */
    linked: string | null;
    /** Whether its pages may be written from here now (0252): the device can, and the person allows it. */
    editable: boolean;
}
/**
 * An edit of a device's page made here (0252, steps 3 and 4): a stroke drawn, in the page's units on the page itself; a
 * highlight made on a PDF's page (its words, a rectangle a line); or a mark deleted.
 */
type DevicePageEdit = {
    kind: 'stroke';
    page: string;
    pen: string;
    colour: string;
    width: number;
    points: number[];
} | {
    kind: 'highlight';
    page: string;
    colour: string;
    text: string;
    rects: {
        x: number;
        y: number;
        w: number;
        h: number;
    }[];
} | {
    kind: 'delete';
    page: string;
    id: string;
} | {
    kind: 'text';
    page: string;
    inserts: {
        after: string | null;
        text: string;
    }[];
    deletes: string[];
    styles: {
        paragraph: string;
        style: string;
    }[];
};
/** Something made on a device, to bring in (0181, step 5: a notebook in the Kuraa folder). */
interface CaptureView {
    device: {
        id: string;
        label: string;
    };
    id: string;
    name: string;
    /** The folders below Kuraa's own on the device it is in. */
    folder: string[];
}
/** A mark made on a device on what was sent of a document (0181, step 2). */
interface DeviceMark {
    /** Its id, the same on every computer: what an annotation made of it is called. */
    id: string;
    device: {
        id: string;
        label: string;
    };
    /** What it was made on, as named on the device; the page of the PDF (from 1), or null for a page added there. */
    sent: string;
    page: number | null;
    kind: 'highlight' | 'ink';
    /** A highlight's text, as the device read it from the page; ink's: the words it is over, the line beside it, or the words it was near (else null). */
    text: string | null;
    /** A highlight's colour ('' for ink). */
    colour: string;
    /** Ink (step 3): its drawing, an SVG made by the device's component of paths alone, and how it is placed. */
    svg?: string;
    placed?: 'over' | 'beside' | 'near' | 'anchored';
    /** Where it is in the document's source now, as an annotation names a passage; null where it is not found. */
    passage: {
        exact: string;
        prefix: string;
        suffix: string;
        start: number;
        end: number;
    } | null;
}
/**
 * The person's paired devices (0181): what a document can be sent to, with
 * their own pairing, kept with their settings on this computer. Nothing of a
 * device comes into the workspace by sending.
 */
interface DeviceService {
    /** The devices paired here that can be sent a document (none where nothing is paired, or pairing is not here). */
    list(): Promise<DeviceView[]>;
    /**
     * Send a document's latest PDF (render it first), or a folder's compiled (its path ending in `/`, the top level
     * `/`), to a device: what it is called there, in which folder. Rejects, saying why, where it cannot be.
     */
    send(device: string, path: string, comments?: SentComment[]): Promise<{
        name: string;
        folder: string[];
        device: string;
        inMargin?: number;
        atEnd?: number;
    }>;
    /**
     * The marks made on what was sent of a document (0181, step 2: highlights), from every device paired that gives
     * them, each placed in the document's text as it is now: the person's alone, read from the devices, written
     * nowhere. `fresh`: what each device has is listed again now (else at most a minute old). `problems`: a device
     * that could not be read, in words.
     */
    marks(path: string, fresh?: boolean): Promise<{
        marks: DeviceMark[];
        problems: string[];
    }>;
    /** What can be brought in from the devices paired here (0181, step 5: notebooks in the Kuraa folder). */
    captures(): Promise<CaptureView[]>;
    /** One brought in as a new document in `folder` ('' for the top level): its path. Any notebook of the library where the device can find it (0233). */
    take(device: string, id: string, folder: string): Promise<{
        path: string;
        files: number;
    }>;
    /**
     * One brought in as a document linked to it (0191), kept in step from the device and read only in Kuraa: its path
     * (the one linked to it already, if there is one).
     */
    link(device: string, id: string, folder: string): Promise<{
        path: string;
        already?: boolean;
    }>;
    /**
     * Each device the host has, for the Devices view (0181): whose account it reaches here, the documents sent to it
     * from this workspace with the marks on them, and the notebooks to bring in. `fresh`: listed again now.
     */
    overview(fresh?: boolean): Promise<DeviceOverview[]>;
    /**
     * Every folder and document on a device, to browse (0181, the Devices view); `changes`, whether folders may be made
     * there and things moved to its trash from here now (0390: the device can, and the person allows it); `linked`, its
     * notebooks linked to documents of this workspace (0191). (Its PDFs linked to a library's are `PdfLinkService.list`'s.)
     */
    library(device: string): Promise<{
        entries: DeviceLibraryEntry[];
        own: string | null;
        changes: boolean;
        linked: string[]; /** Its folders linked whole here (0465), and where. @since devices.devices 1.1 */
        folders?: {
            id: string;
            path: string;
        }[]; /** Whether files may be added to it from here now (0720: dropped on a folder). @since devices.devices 1.2 */
        adds?: boolean; /** Whether what is there may be moved and renamed from here now (1134). @since devices.devices 1.3 */
        moves?: boolean; /** What is in its trash, where it may be taken out from here now (1134). @since devices.devices 1.3 */
        trashed?: DeviceLibraryEntry[];
    }>;
    /** The folders linked whole in this workspace (0465), as they stand. @since devices.devices 1.1 */
    folderLinks(): Promise<FolderLinkView[]>;
    /**
     * A device's folder (`''`: its whole library) linked whole to a folder of the workspace (`path`), kept in step from the
     * tablet from then (0465): where it is. Rejects, saying why (not paired, linked already, in or around a link). @since devices.devices 1.1
     */
    linkFolder(device: string, folder: string, path: string): Promise<{
        path: string;
    }>;
    /** A folder link undone (0465): its documents copies from now, nothing removed. @since devices.devices 1.1 */
    unlinkFolder(path: string): Promise<void>;
    /** A folder made on a device, named `name`, in the folder `parent` ('' at the top) (0390): it, as listed. Rejects, saying why. */
    makeFolder(device: string, parent: string, name: string): Promise<DeviceLibraryEntry>;
    /**
     * Folders and documents on a device moved to its trash, a folder with all in it (0390): never deleted for good, taken
     * out again on the device, or here (`restore`). How many were moved. Rejects, saying why (changing it from Kuraa is off).
     */
    trash(device: string, ids: string[]): Promise<{
        trashed: number;
    }>;
    /** What is in a device's trash taken out of it, to the top of its library (1134): how many. Rejects, saying why. @since devices.devices 1.3 */
    restore(device: string, ids: string[]): Promise<{
        restored: number;
    }>;
    /** Folders and documents on a device moved into its folder `parent` ('' at the top) (1134): how many. Rejects, saying why. @since devices.devices 1.3 */
    move(device: string, ids: string[], parent: string): Promise<{
        moved: number;
    }>;
    /** A folder or a document on a device renamed (1134): it, as listed. Rejects, saying why. @since devices.devices 1.3 */
    rename(device: string, id: string, name: string): Promise<DeviceLibraryEntry>;
    /**
     * A file of the computer added to a device, in its folder `parent` ('' at the top), as the person drops it there in
     * the Devices view (0720): a PDF or an EPUB, named by its file's name without its extension. Never replaces anything
     * there. It, as listed. Rejects, saying why (changing it from Kuraa is off, not a PDF or an EPUB, too large).
     * @since devices.devices 1.2
     */
    addFile(device: string, parent: string, name: string, file: Blob | Uint8Array): Promise<DeviceLibraryEntry>;
    /**
     * One document of a device's library, read now to show (never into the workspace): a PDF or an EPUB as it is
     * there, or a notebook's pages. Stopped by `signal`.
     */
    open(device: string, id: string, o?: {
        signal?: AbortSignal;
    }): Promise<DeviceDocument>;
    /**
     * One document of a device's library, its pages as the device draws them (0252, step 2): each stroke, highlight and
     * line of typed text where it is. Null where the device cannot say. Stopped by `signal`. @since 3.1
     */
    pages(device: string, id: string, o?: {
        signal?: AbortSignal;
    }): Promise<DevicePages | null>;
    /**
     * Edits made here written to a document's pages (0252, steps 3 and 4): its new version, and the id each stroke or
     * highlight added has there. Rejects, saying why (writing to the device is off, the document is gone). @since 3.2
     */
    edit(device: string, id: string, edits: DevicePageEdit[]): Promise<{
        version: string;
        added: string[];
    }>;
    /** Be told when a device paired here says its marks may be others (0181: a tablet synced). Returns how to stop. */
    onMarks(fn: () => void): () => void;
    /** Be told when a device is paired or its pairing removed. Returns how to stop. */
    onChange(fn: () => void): () => void;
}

export { DEVICE_CONNECTIONS, DEVICE_KINDS, DEVICE_SERVICE, ITEM_PAGES, PDF_LINKS_SERVICE };
export type { Capture, CaptureContent, CaptureView, DeviceAccount, DeviceCaptures, DeviceConnection, DeviceConnections, DeviceDocument, DeviceDocumentPages, DeviceKind, DeviceLibrary, DeviceLibraryEntry, DeviceListed, DeviceMark, DeviceMarks, DeviceNotebookBlock, DeviceOverview, DevicePage, DevicePageEdit, DevicePageGroup, DevicePageHighlight, DevicePageStroke, DevicePages, DeviceSend, DeviceSendOptions, DeviceService, DeviceView, DrawnDocument, DrawnPage, FolderLinkView, ItemPages, LibraryEntry, MarkedPage, NotebookBlock, OpenedDocument, PageEdit, PageGroup, PageHighlight, PageParagraph, PageStroke, PageTextEdit, PdfLinkMatch, PdfLinkService, PdfLinkTarget, PdfLinkView, PdfOrigin, PdfPage, SentDocument, SentItem };
