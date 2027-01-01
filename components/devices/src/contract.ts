// The Devices feature's contract (0146): what other components may rely on. Its page part offers the person's PDF
// links (0251, the core's until 0298) as a service in the page (`PagePart.services`): a feature that says it uses
// it (`uses: [PDF_LINKS_SERVICE]`) has it, while the Devices feature is in use, from `ctx.service(PDF_LINKS_SERVICE)`.
//
// On the host, since 0427 §4, it is Devices' provider contract too (`devices.kinds` 1.0: a kind of device, a provider's)
// and the service of its person part (`devices.connections` 1.0), in ./kinds.ts: shared by the host and the page.
import { contributionPoint, servicePoint, type SentComment } from '@kuraa-writer/feature-kit';

export * from './kinds.js';

/** `devices.pdf-links` 1.x, a service point: the PDF links, as a feature asks for them (`ctx.service(PDF_LINKS_SERVICE)`). */
export const PDF_LINKS_SERVICE = servicePoint<PdfLinkService>('devices.pdf-links', 1);

/**
 * `devices.devices` 1.x, a service point: the person's devices (0181), as a feature asks for them (`ctx.service(DEVICE_SERVICE)`): to
 * send a document to, the marks made on what was sent, their libraries and notebooks. `CoreHost.devices` until 0298.
 */
export const DEVICE_SERVICE = servicePoint<DeviceService>('devices.devices', 1);

/**
 * A library's own page for its items (1152): what Devices opens from a PDF on a device that is one of them. The Library's.
 * @since devices.item-pages 1.0
 */
export interface ItemPages {
  /** An item shown by its address, its title where known, in the pane there or another, as the click said (`how`). */
  show(item: { id: string; title?: string }, how: 'here' | 'tab' | 'beside'): void;
}

/** `devices.item-pages` 1.x, a contribution point: `contribute(ITEM_PAGES, { show(item, how) { … } })`. @since devices.item-pages 1.0 */
export const ITEM_PAGES = contributionPoint<ItemPages>('devices.item-pages', 1);

/** A PDF on a device linked to a library's file, as it stands (0251). */
export interface PdfLinkView {
  id: string;
  device: { id: string; label: string };
  /** The document on the device, and its name there. */
  document: string;
  name: string;
  source: { id: string; label: string };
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
  marks: { written: number; deletedThere: number; goneHere: number };
}

/** A library's file a PDF on a device is (the same bytes), and whether marks may be written to it (0251). */
export interface PdfLinkMatch {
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
export interface PdfLinkTarget {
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
export interface PdfLinkService {
  /** Every link, as it stands. */
  list(): Promise<PdfLinkView[]>;
  /** The library's PDF sent to the device as it is, into the device's folder for the library, and linked. */
  send(target: PdfLinkTarget): Promise<PdfLinkView>;
  /** A PDF on the device (`document`) linked to the library's file: only where they are the same file. */
  link(target: PdfLinkTarget & { document: string }): Promise<PdfLinkView>;
  /** What is marked on a PDF on the device written to the library once, nothing linked (0191's copy). */
  copy(target: PdfLinkTarget & { document: string }): Promise<{ written: number; notWritten: string[] }>;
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
export interface DeviceView {
  id: string;
  /** What people call it: 'reMarkable'. */
  label: string;
  /** The formats it takes: 'pdf'. */
  formats: string[];
}

/** A device, as the Devices view shows it (0181). */
export interface DeviceOverview {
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
  notebooks: { id: string; name: string; folder: string[]; linked?: string | null }[] | null;
  /** What could not be read of it, in words. */
  problems: string[];
}

/**
 * A device's folder (or its whole library) linked whole to a folder of the workspace (0465), as it stands: in step;
 * filling (`waiting` still to come in); gone (the device's folder is no longer there); problem (`why`); elsewhere (kept
 * by the linker's Kuraa, not this); waiting (not tried yet).
 */
export interface FolderLinkView {
  /** The workspace's folder. */
  path: string;
  device: { id: string; label: string };
  /** The device's folder by its id; `''` its whole library. */
  folder: string;
  /** The device's folder's name; `''` for the whole library. */
  name: string;
  by: { name: string; you: boolean } | null;
  state: 'in-step' | 'filling' | 'gone' | 'problem' | 'elsewhere' | 'waiting';
  why: string[];
  at: string | null;
  /** Its documents here, and those still to come in. */
  documents: number;
  waiting: number;
}

/** A folder or a document of a device's library (0181, the Devices view). */
export interface DeviceLibraryEntry { id: string; name: string; parent: string; folder: boolean; modified: string | null }

/** A paragraph of a notebook in its style, or a drawing (an SVG of the component's making) and its share of the page's width. */
export type DeviceNotebookBlock =
  | { kind: 'text'; style: 'plain' | 'heading' | 'bold' | 'bullet' | 'bullet2' | 'check' | 'checked' | 'numbered'; text: string; number?: number }
  | { kind: 'drawing'; svg: string; share: number };

/** A document of a device's library, read to show. */
export type DeviceDocument =
  | { name: string; format: 'pdf' | 'epub'; blob: Blob }
  | { name: string; format: 'notebook'; pages: DeviceNotebookBlock[][]; /** The document linked to it in this workspace (0191), if one is. */ linked?: string | null };

/**
 * A stroke on a device's page, as the device draws it (0252): in the page's units (`DevicePages.dpi` to the inch),
 * `x` from the page's middle, `y` from its top; in a group, from its anchor. Its points, `x` and `y` after one another.
 */
export interface DevicePageStroke { id: string; pen: string; colour: string; opacity?: number; width: number; points: number[] }
/** A highlight on a page's text: its words, a rectangle for each line, in the page's units. */
export interface DevicePageHighlight { id: string; text: string; colour: string; rects: { x: number; y: number; w: number; h: number }[] }
/**
 * Strokes kept relative to a character of the page's typed text (its paragraph and offset, or the text's end): `x`
 * from `originX`, `y` from the top of that character's line.
 */
export interface DevicePageGroup { id: string; anchor: { paragraph: number; offset: number } | 'end'; originX: number; strokes: DevicePageStroke[] }
/** A page of a device's document as the device draws it (0252). */
export interface DevicePage {
  id: string;
  /** Its page in the document's PDF, from 0; null for a notebook's page or one added on the device. */
  pdfPage: number | null;
  /** Its size in the page's units, where it is its own (a PDF's page is as big as the PDF's). */
  size: { width: number; height: number } | null;
  /** What it is drawn on, as the device names it ('P Dots S'). */
  template: string | null;
  strokes: DevicePageStroke[];
  groups: DevicePageGroup[];
  highlights: DevicePageHighlight[];
  text: { x: number; y: number; width: number; paragraphs: { style: Extract<DeviceNotebookBlock, { kind: 'text' }>['style']; text: string; number?: number }[]; chars?: string; ids?: string[] } | null;
}
/** A document of a device's library, its pages as the device draws them (0252, step 2). */
export interface DevicePages {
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
export type DevicePageEdit =
  | { kind: 'stroke'; page: string; pen: string; colour: string; width: number; points: number[] }
  | { kind: 'highlight'; page: string; colour: string; text: string; rects: { x: number; y: number; w: number; h: number }[] }
  | { kind: 'delete'; page: string; id: string }
  | { kind: 'text'; page: string; inserts: { after: string | null; text: string }[]; deletes: string[]; styles: { paragraph: string; style: string }[] };

/** Something made on a device, to bring in (0181, step 5: a notebook in the Kuraa folder). */
export interface CaptureView {
  device: { id: string; label: string };
  id: string;
  name: string;
  /** The folders below Kuraa's own on the device it is in. */
  folder: string[];
}

/** A mark made on a device on what was sent of a document (0181, step 2). */
export interface DeviceMark {
  /** Its id, the same on every computer: what an annotation made of it is called. */
  id: string;
  device: { id: string; label: string };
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
  passage: { exact: string; prefix: string; suffix: string; start: number; end: number } | null;
}

/**
 * The person's paired devices (0181): what a document can be sent to, with
 * their own pairing, kept with their settings on this computer. Nothing of a
 * device comes into the workspace by sending.
 */
export interface DeviceService {
  /** The devices paired here that can be sent a document (none where nothing is paired, or pairing is not here). */
  list(): Promise<DeviceView[]>;
  /**
   * Send a document's latest PDF (render it first), or a folder's compiled (its path ending in `/`, the top level
   * `/`), to a device: what it is called there, in which folder. Rejects, saying why, where it cannot be.
   */
  send(device: string, path: string, comments?: SentComment[]): Promise<{ name: string; folder: string[]; device: string; inMargin?: number; atEnd?: number }>;
  /**
   * The marks made on what was sent of a document (0181, step 2: highlights), from every device paired that gives
   * them, each placed in the document's text as it is now: the person's alone, read from the devices, written
   * nowhere. `fresh`: what each device has is listed again now (else at most a minute old). `problems`: a device
   * that could not be read, in words.
   */
  marks(path: string, fresh?: boolean): Promise<{ marks: DeviceMark[]; problems: string[] }>;
  /** What can be brought in from the devices paired here (0181, step 5: notebooks in the Kuraa folder). */
  captures(): Promise<CaptureView[]>;
  /** One brought in as a new document in `folder` ('' for the top level): its path. Any notebook of the library where the device can find it (0233). */
  take(device: string, id: string, folder: string): Promise<{ path: string; files: number }>;
  /**
   * One brought in as a document linked to it (0191), kept in step from the device and read only in Kuraa: its path
   * (the one linked to it already, if there is one).
   */
  link(device: string, id: string, folder: string): Promise<{ path: string; already?: boolean }>;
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
  library(device: string): Promise<{ entries: DeviceLibraryEntry[]; own: string | null; changes: boolean; linked: string[]; /** Its folders linked whole here (0465), and where. @since devices.devices 1.1 */ folders?: { id: string; path: string }[]; /** Whether files may be added to it from here now (0720: dropped on a folder). @since devices.devices 1.2 */ adds?: boolean; /** Whether what is there may be moved and renamed from here now (1134). @since devices.devices 1.3 */ moves?: boolean; /** What is in its trash, where it may be taken out from here now (1134). @since devices.devices 1.3 */ trashed?: DeviceLibraryEntry[] }>;
  /** The folders linked whole in this workspace (0465), as they stand. @since devices.devices 1.1 */
  folderLinks(): Promise<FolderLinkView[]>;
  /**
   * A device's folder (`''`: its whole library) linked whole to a folder of the workspace (`path`), kept in step from the
   * tablet from then (0465): where it is. Rejects, saying why (not paired, linked already, in or around a link). @since devices.devices 1.1
   */
  linkFolder(device: string, folder: string, path: string): Promise<{ path: string }>;
  /** A folder link undone (0465): its documents copies from now, nothing removed. @since devices.devices 1.1 */
  unlinkFolder(path: string): Promise<void>;
  /** A folder made on a device, named `name`, in the folder `parent` ('' at the top) (0390): it, as listed. Rejects, saying why. */
  makeFolder(device: string, parent: string, name: string): Promise<DeviceLibraryEntry>;
  /**
   * Folders and documents on a device moved to its trash, a folder with all in it (0390): never deleted for good, taken
   * out again on the device, or here (`restore`). How many were moved. Rejects, saying why (changing it from Kuraa is off).
   */
  trash(device: string, ids: string[]): Promise<{ trashed: number }>;
  /** What is in a device's trash taken out of it, to the top of its library (1134): how many. Rejects, saying why. @since devices.devices 1.3 */
  restore(device: string, ids: string[]): Promise<{ restored: number }>;
  /** Folders and documents on a device moved into its folder `parent` ('' at the top) (1134): how many. Rejects, saying why. @since devices.devices 1.3 */
  move(device: string, ids: string[], parent: string): Promise<{ moved: number }>;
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
  open(device: string, id: string, o?: { signal?: AbortSignal }): Promise<DeviceDocument>;
  /**
   * One document of a device's library, its pages as the device draws them (0252, step 2): each stroke, highlight and
   * line of typed text where it is. Null where the device cannot say. Stopped by `signal`. @since 3.1
   */
  pages(device: string, id: string, o?: { signal?: AbortSignal }): Promise<DevicePages | null>;
  /**
   * Edits made here written to a document's pages (0252, steps 3 and 4): its new version, and the id each stroke or
   * highlight added has there. Rejects, saying why (writing to the device is off, the document is gone). @since 3.2
   */
  edit(device: string, id: string, edits: DevicePageEdit[]): Promise<{ version: string; added: string[] }>;
  /** Be told when a device paired here says its marks may be others (0181: a tablet synced). Returns how to stop. */
  onMarks(fn: () => void): () => void;
  /** Be told when a device is paired or its pairing removed. Returns how to stop. */
  onChange(fn: () => void): () => void;
}
