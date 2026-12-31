// Devices' provider contract and its service (0427 §4), in its contract (`@kuraa-writer/devices/contract`), shared by
// the host and the page: what a person reads, writes or records on away from Kuraa (decision 0181).
//
// - `devices.kinds` 1.0: a kind of device (a reMarkable), contributed by a provider's person part
//   (`contribute(DEVICE_KINDS, …)`), opened with the provider's own pairing (its credential, which Devices never holds);
// - `devices.connections` 1.0: Devices' service, from its person part: each kind's device opened once for the person
//   and every workspace, what it says of a change fanned out, and the person's switch for changing it from Kuraa.
//
// Moved whole from run-kit's `run.devices` 1.1 (0326), its members unchanged, but for `DeviceContext` (a provider's
// folder and log are its own; a PDF's text is `ctx.shownType(name).layout`) and the core's service (the PDF a document
// is sent as is the core's `kuraa.rendered`; what is kept beside the pairing is Devices' own). Members added within 1.x
// say `@since devices.kinds 1.n` or `@since devices.connections 1.n`. The marks made on a page (`DeviceHighlight`,
// `DeviceInk`, `InkPlace`) are References' contract's, which writes a library's PDF with them too (0251; feature-kit's until 1000).
import { contributionPoint, servicePoint, type SentComment } from '@kuraa-writer/feature-kit';
// eslint-disable-next-line no-restricted-imports -- types alone: nothing of the host's contract reaches a page built with this one
import type { DeviceHighlight, DeviceInk, InkPlace } from '@kuraa-writer/references/contract';

export type { DeviceHighlight, DeviceInk, InkPlace };

/** Whose device a pairing reaches, as people know them; and what their plan keeps, in words, where that matters. */
export interface DeviceAccount {
  name: string;
  limits?: string;
}

/** A file sent to a device, as it holds it. */
export interface SentItem {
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
export interface DeviceSendOptions {
  /** Written into the file, so that any computer reading it from the device can tell where it came from (`SentItem.origin`). */
  origin?: PdfOrigin;
  /**
   * A document's comments, drawn into the file as the device shows them (a reMarkable: highlights on their passages,
   * the comments beside them in the margin, those with no room or no place on a page at the end).
   */
  comments?: SentComment[];
}

/** A document sent: the item it is on the device; where comments were given, how many beside their passages and how many at the end. */
export interface SentDocument extends SentItem {
  inMargin?: number;
  atEnd?: number;
}

/** Being sent a document. */
export interface DeviceSend {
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
export interface MarkedPage {
  /** The page's id on the device. */
  id: string;
  /** Its page in the file sent, from 0; null for a page added on the device. */
  page: number | null;
  marks: (DeviceHighlight | DeviceInk)[];
}

/** Giving back the marks made on what was sent (step 2: highlights; step 3: ink). */
export interface DeviceMarks {
  /** The marks on an item sent, page by page (only pages with marks). Throws, in words for people. */
  marks(item: SentItem): Promise<MarkedPage[]>;
}

/** Something made on a device, to bring into the workspace (step 5: a notebook). */
export interface Capture {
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
export interface CaptureContent {
  markdown: string;
  files: { name: string; bytes: Uint8Array; type: string }[];
}

/**
 * Giving what was made on the device (step 5): what is in the component's own place there, listed; and, where it
 * can (0233), one anywhere on the device, found by its id as the library names it: browsed there, then copied or
 * linked.
 */
export interface DeviceCaptures {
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
export interface LibraryEntry {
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
export type NotebookBlock =
  | { kind: 'text'; style: 'plain' | 'heading' | 'bold' | 'bullet' | 'bullet2' | 'check' | 'checked' | 'numbered'; text: string; number?: number }
  /** An SVG of the component's own making (strokes' numbers alone), and its share of the page's width (percent). */
  | { kind: 'drawing'; svg: string; share: number };

/** A document of a device's library opened to read: a file as it is there, or a notebook's pages. */
export type OpenedDocument =
  | { name: string; format: 'pdf' | 'epub'; bytes: Uint8Array }
  | { name: string; format: 'notebook'; pages: NotebookBlock[][] };

/**
 * The device's whole library, to browse (0181, the Devices view): listed, and a document read when it is opened,
 * never otherwise. Nothing of it is written anywhere but the component's own place on this computer, unless the person
 * makes a folder there or moves something to its trash (0390), or changes a folder linked whole (0465, step 2).
 */
export interface DeviceLibrary {
  /**
   * Every folder and document (none in the trash); `own`, the folder Kuraa keeps to, where there is one; `trashed`, what
   * was put in the device's trash (a folder there for all that is in it), where `restore` can take it out (1134; since
   * devices.kinds 1.3).
   */
  list(): Promise<{ entries: LibraryEntry[]; own: string | null; trashed?: LibraryEntry[] }>;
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
  trash?(ids: string[]): Promise<{ trashed: number }>;
  /**
   * What is in the device's trash, by `list`'s `trashed`, taken out of it to the top of the library, a folder with all
   * that is in it; those no longer there let be. How many were taken out. Absent where the device cannot; given as
   * `makeFolder` is (1134).
   * @since devices.kinds 1.3
   */
  restore?(ids: string[]): Promise<{ restored: number }>;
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
  move?(ids: string[], parent: string): Promise<{ moved: number }>;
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
export interface PageStroke {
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
export interface PageHighlight {
  id: string;
  text: string;
  colour: string;
  rects: { x: number; y: number; w: number; h: number }[];
}

/**
 * Strokes kept relative to a character of the page's typed text (a reMarkable's handwriting on a page you have typed
 * on, moving with the text as it is laid out): `paragraph` and `offset` say which character (`offset` past the
 * paragraph's end: its line's end), or `end`, the text's end; its strokes' `x` from `originX`, their `y` from the top
 * of that character's line.
 */
export interface PageGroup {
  id: string;
  anchor: { paragraph: number; offset: number } | 'end';
  originX: number;
  strokes: PageStroke[];
}

/** A paragraph of a page's typed text, in its style (as `NotebookBlock`'s). */
export interface PageParagraph {
  style: 'plain' | 'heading' | 'bold' | 'bullet' | 'bullet2' | 'check' | 'checked' | 'numbered';
  text: string;
  number?: number;
}

/** A page of a device's document, as the device draws it (0252). */
export interface DrawnPage {
  /** Its id on the device. */
  id: string;
  /** Its page in the document's PDF, from 0; null for a notebook's page or one added on the device. */
  pdfPage: number | null;
  /** Its size in the page's units, where it is its own (a notebook's page; a PDF's page is as big as the PDF's). */
  size: { width: number; height: number } | null;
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
  text: { x: number; y: number; width: number; paragraphs: PageParagraph[]; chars?: string; ids?: string[] } | null;
}

/** A document of a device's library, its pages as they are drawn (0252). */
export interface DrawnDocument {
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
export type PageEdit =
  | { kind: 'stroke'; page: string; pen: string; colour: string; width: number; points: number[] }
  | { kind: 'highlight'; page: string; colour: string; text: string; rects: { x: number; y: number; w: number; h: number }[] }
  | { kind: 'delete'; page: string; id: string }
  | PageTextEdit;

/**
 * Typed text edited (0252, step 5), by the ids its characters had when read (`DrawnPage.text.ids`), so that it is
 * written beside whatever the device's person typed meanwhile: words inserted after a character (`after`, or the
 * text's start: null), characters deleted (one gone meanwhile let be), and paragraphs' styles set (a paragraph named by
 * the newline before it: `0:0` for the first; a newline this edit inserts, as `new:<insert>:<character>`, counted from
 * 0). Inserts are written in the order given, and one after another at one place stay in that order.
 */
export interface PageTextEdit {
  kind: 'text';
  page: string;
  inserts: { after: string | null; text: string }[];
  deletes: string[];
  styles: { paragraph: string; style: PageParagraph['style'] }[];
}

/**
 * A document's pages read as they are drawn (0252, step 2): each mark where it is, to show; and written (step 3).
 *
 */
export interface DeviceDocumentPages {
  /** One document of the library, by its id. Throws, in words, where it is gone or cannot be read. */
  read(id: string): Promise<DrawnDocument>;
  /**
   * Edits made to a document's pages, written to the device as edits of their own (never a page replaced): to the
   * document as the device has it now, whatever changed there meanwhile, so a mark gone meanwhile is not deleted again.
   * Its new version, and the id each stroke or highlight added has there (in the order given). Throws, in words, where it cannot.
   * Absent where the device cannot be written; Devices gives it only while the person allows it (0252).
   */
  edit?(id: string, edits: PageEdit[]): Promise<{ version: string; added: string[] }>;
}

/** A device opened with its pairing (`DeviceKind.open`): the abilities it has. */
export interface DeviceConnection {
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
export interface PdfOrigin {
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

/** A comment, as the annotations feature gives one: drawn into a PDF sent (0181, step 4). The kernel's, the same as the feature contract's. */
export type { SentComment };

/** A PDF's text where it lies (the kernel's ShownPage, as the PDF format's shown type reads it: `layout`): each page's lines, each line's characters where they are, in points from its top left. */
export interface PdfPage {
  width: number;
  height: number;
  lines: { y0: number; y1: number; chars: { ch: string; x0: number; x1: number }[] }[];
}


/**
 * A kind of device (0427 §4: `devices.kinds` 1.0), as its provider's person part contributes it: who it is, whose
 * account its pairing reaches, and the device opened with that pairing. Its pairing is the provider's own credential
 * (`HostFeature.credentials`, `serverDevice: true` where a server device may keep it), entered on its page in Settings ›
 * Components, read by the provider's own part; Devices never holds it.
 */
export interface DeviceKind {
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
export const DEVICE_KINDS = contributionPoint<DeviceKind>('devices.kinds', 1);

/** A device as Devices lists it: its kind's id and name, and the feature that gives it (whose row holds its pairing). */
export interface DeviceListed {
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
export interface DeviceConnections {
  /** The kinds of device the providers in use give, in their order. */
  devices(): DeviceListed[];
  /** Whose account a device's pairing reaches, and what it says of it (`limits`); null where it is not paired. */
  paired(device: string): Promise<{ account: string; limits?: string } | null>;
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
export const DEVICE_CONNECTIONS = servicePoint<DeviceConnections>('devices.connections', 1);
