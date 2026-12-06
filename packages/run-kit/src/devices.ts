// Devices (run.devices, 0326): what a person reads, writes or records on away from Kuraa (decision 0181).
// Its version is POINTS' `kuraa.run.devices`: what is added here is marked `@since run.devices 1.n`. The devices' bridge:
// it goes, to Devices' contract (`devices.kinds`), in 0427's Devices merge.
import type { SentComment } from '@kuraa-writer/kernel';
import type { CredentialDeclaration } from '@kuraa-writer/feature-kit';

// ---------------------------------------------------------------------------
// Devices (decision 0181): what a person reads, writes or records on away from
// Kuraa, reached with their own pairing (kept with their settings on this
// computer, never in a workspace). One connection, with abilities a component
// offers or not, each optional: step 1 is being sent a document, and saying when
// the device changed; the marks made on what was sent, and captures (new material
// made on the device), are later steps, added as optional members: marks are
// steps 2 and 3's (highlights, then ink), captures step 5's (notebooks).

/** What the host gives a device's component: a folder of its own for what it remembers, a log, and a reader of PDFs. */
export interface DeviceContext {
  /** A folder of its own on this computer (made before it is given), removed with the pairing. Never in a workspace. */
  cacheDir: string;
  log(message: string): void;
  /**
   * A PDF's text where it lies, page by page (0242): read by the format the host shows PDFs with (its shown type's
   * `layout`), given the bytes alone, bounded in time. For drawing comments beside their passages and placing ink by
   * the words under it. Rejects where no format here reads PDFs, or the file is not one it reads.
   */
  pdfText(pdf: Uint8Array): Promise<PdfPage[]>;
}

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
   * item sent's are. @since 2.1
   */
  find?(id: string): Promise<SentItem | null>;
}

/** A highlight made on a device, on a page of what was sent: its text, as the device read it from the page. */
export interface DeviceHighlight {
  kind: 'highlight';
  /** Its id on the device, which never changes (a reMarkable's: the page's and the CRDT id of its first fragment). */
  id: string;
  /** The text highlighted, its fragments (one per line on the device) joined. */
  text: string;
  /** Its colour, as people name it ('yellow'). */
  colour: string;
  /** Where in the page's text the device says it starts, if it says. */
  start?: number;
  /** Its colour as it is shown (hex). @since 2.1 */
  hex?: string;
  /**
   * Where the device drew it: a box for each of its fragments (a line, on a reMarkable), in the file's points, `x`
   * from the page's middle and `y` from its top, as `DeviceInk.box`. Where to find its text on the page, not its
   * shape: a PDF reader's highlight follows the glyphs (0251). @since 2.1
   */
  rects?: { x: number; y: number; w: number; h: number }[];
}

/**
 * Ink made on a device (step 3): strokes lying close together (a word written in the margin, a circle, an
 * underline, an arrow), drawn as an SVG of their own.
 */
export interface DeviceInk {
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
  box: { x: number; y: number; w: number; h: number } | null;
  /**
   * Its strokes where they lie, as `box` is (absent where it is null): each one's points ([x, y] in the file's points,
   * `x` from the page's middle, `y` from its top), its pen's width in points, and its colour (hex), in the order drawn
   * (0251: written into a PDF reader's ink). @since 2.1
   */
  strokes?: { points: [number, number][]; width: number; colour: string }[];
  /**
   * What text it is about (0242: placed by the component, by the text of the page it was made on, `DeviceContext.pdfText`):
   * the words it lies over, the line beside it, or what it was near. Absent where it is about the page alone: on a
   * page added on the device, anchored to typed text, or a page whose text could not be read.
   */
  about?: InkPlace;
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
   * where the device can say what it is without. @since 1.6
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
 * makes a folder there or moves something to its trash (0390).
 */
export interface DeviceLibrary {
  /** Every folder and document (none in the trash); `own`, the folder Kuraa keeps to, where there is one. */
  list(): Promise<{ entries: LibraryEntry[]; own: string | null }>;
  /** A document, read now. Throws, in words, where it is gone or cannot be read. */
  open(id: string): Promise<OpenedDocument>;
  /**
   * A folder made, named `name`, in the folder `parent` ('' at the top) anywhere in the library: it, as listed. Throws,
   * in words, where `parent` is gone. Absent where the device cannot; the core gives it only while the person allows
   * changing the device from Kuraa (0390, the switch of 0252). @since run.devices 1.1
   */
  makeFolder?(name: string, parent: string): Promise<LibraryEntry>;
  /**
   * Folders and documents anywhere in the library moved to the device's trash, a folder with all that is in it, where
   * the person can take them out again on the device: never deleted for good. Those gone already are let be. How many
   * were moved. Absent where the device cannot; given as `makeFolder` is (0390). @since run.devices 1.1
   */
  trash?(ids: string[]): Promise<{ trashed: number }>;
}

/**
 * A stroke on a device's page, as it is drawn (0252): in the page's units (`DrawnDocument.dpi` to the inch), `x` from
 * the page's middle (left of it negative), `y` from its top; or, in a group anchored to typed text, from the group's
 * anchor (`PageGroup`). @since 2.1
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

/** A highlight on a page's text: its words, and a rectangle for each line of them, in the page's units. @since 2.1 */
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
 * of that character's line. @since 2.1
 */
export interface PageGroup {
  id: string;
  anchor: { paragraph: number; offset: number } | 'end';
  originX: number;
  strokes: PageStroke[];
}

/** A paragraph of a page's typed text, in its style (as `NotebookBlock`'s). @since 2.1 */
export interface PageParagraph {
  style: 'plain' | 'heading' | 'bold' | 'bullet' | 'bullet2' | 'check' | 'checked' | 'numbered';
  text: string;
  number?: number;
}

/** A page of a device's document, as the device draws it (0252). @since 2.1 */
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

/** A document of a device's library, its pages as they are drawn (0252). @since 2.1 */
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
 * units); or a mark (a stroke, a highlight) deleted by its id. @since 2.1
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
 * 0). Inserts are written in the order given, and one after another at one place stay in that order. @since 2.1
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
 * @since 2.1
 */
export interface DevicePages {
  /** One document of the library, by its id. Throws, in words, where it is gone or cannot be read. */
  read(id: string): Promise<DrawnDocument>;
  /**
   * Edits made to a document's pages, written to the device as edits of their own (never a page replaced): to the
   * document as the device has it now, whatever changed there meanwhile, so a mark gone meanwhile is not deleted again.
   * Its new version, and the id each stroke or highlight added has there (in the order given). Throws, in words, where it cannot.
   * Absent where the device cannot be written; the core gives it only while the person allows it (0252).
   */
  edit?(id: string, edits: PageEdit[]): Promise<{ version: string; added: string[] }>;
}

/** A device opened with a credential: the abilities it has. */
export interface DeviceConnection {
  send?: DeviceSend;
  marks?: DeviceMarks;
  captures?: DeviceCaptures;
  library?: DeviceLibrary;
  /** @since 2.1 */
  pages?: DevicePages;
  /** Be told when the device may have changed something (a tablet finished syncing). Returns how to stop. */
  changes?(onChange: () => void): () => void;
  close(): void;
}

export interface Device {
  /** Its id, which the API names it by and its pairing's file: 'remarkable'. */
  id: string;
  /** What people call it: 'reMarkable'. */
  label: string;
  /** A sentence on what it is. */
  description?: string;
  /**
   * Its pairing (0298): what is entered to pair ('One-time code'), exchanged for what is kept, and what a pairing lets
   * Kuraa do there (`reach`), said before pairing.
   */
  credential: CredentialDeclaration<DeviceAccount>;
  /** Open it with a kept credential. */
  open(credential: string, ctx: DeviceContext): DeviceConnection;
}

/**
 * The core's `devices` service (0196 §5, step 10): the person's devices, reached with their own pairing, given to a
 * feature that `uses` it (`ctx.service<DevicesService>(DEVICES_SERVICE)`), only on a host that is its person's own
 * (null elsewhere: nobody uses another's pairing). Their pairings stay the core's (Settings), and so does rendering
 * the PDF a document is sent as; what is done with the devices (sending, the marks made on what was sent, their
 * libraries, notebooks brought in and linked) is the feature's, and what is drawn into a PDF sent, or read from one,
 * the device's (2.0, 0242). @since 1.4
 */
export const DEVICES_SERVICE = 'devices';

/** Where a PDF Kuraa made says it came from, in its document information (`KuraaOrigin`, 0181). @since 1.4 */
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

/** A comment, as the annotations feature gives one: drawn into a PDF sent (0181, step 4), or put into a render (0216: `RenderRequest.comments`, @since 1.7). The kernel's, the same as the feature contract's. @since 1.4 */
export type { SentComment };

/** A PDF's text where it lies (DeviceContext.pdfText; the kernel's ShownPage, as the PDF format reads it): each page's lines, each line's characters where they are, in points from its top left. @since 1.4 */
export interface PdfPage {
  width: number;
  height: number;
  lines: { y0: number; y1: number; chars: { ch: string; x0: number; x1: number }[] }[];
}

/** What text ink is about (DeviceInk.about): the words it lies over, the line beside it, or what it was near. @since 1.4 */
export type InkPlace = { how: 'over' | 'beside'; text: string } | { how: 'near'; text: string | null };

/** The core's `devices` service (DEVICES_SERVICE). @since 1.4 */
export interface DevicesService {
  /** The devices this host has, by id and name. */
  devices(): { id: string; label: string }[];
  /** The account a device's pairing reaches, and what it says of it (`limits`), where it is paired here; null where it is not. */
  paired(device: string): Promise<{ account: string; limits?: string } | null>;
  /**
   * Whether a device's pages may be written from Kuraa (0252): the person's switch, kept with the pairing (0298: the
   * Devices feature's settings), off until switched on; null where its pages cannot be written (not paired, or a
   * device that cannot). @since 3.0
   */
  writes(device: string): Promise<boolean | null>;
  /** That switch set; throws, in words, where it cannot be (not paired). @since 3.0 */
  setWrites(device: string, on: boolean): Promise<void>;
  /** A device opened with the person's pairing, once for every workspace; null where it is not paired. */
  connection(device: string): Promise<DeviceConnection | null>;
  /** Be told when a paired device says it changed (a tablet synced). Returns how to stop. */
  onChange(device: string, fn: () => void): () => void;
  /**
   * The PDF a document is sent as (0242): its latest render as a PDF (a folder compiled: its path ending in `/`), as
   * it was rendered; where it came from, for the device to write into it (`DeviceSendOptions.origin`, `sent` now);
   * its title, and the workspace's name, for its name and folder on the device. Throws, in words, where there is none
   * (not rendered as a PDF yet).
   */
  rendered(path: string): Promise<{ pdf: Uint8Array; title: string; workspace: string; origin: PdfOrigin }>;
  /** This workspace as a PDF's origin names it (its first commit); null before anything is committed. */
  workspace(): Promise<string | null>;
  /**
   * A file of the person's own, kept beside their pairings on this computer, never in a workspace (what keeps a linked
   * notebook in step): by a name of lowercase words, digits and dashes, for this workspace alone where `workspace` is
   * said.
   */
  kept(name: string, o?: { workspace?: boolean }): KeptFile;
}

/** A file kept beside the person's pairing (DevicesService.kept). @since 1.4 */
export interface KeptFile {
  /** Its text, or null where there is none. */
  read(): Promise<string | null>;
  /** Written whole, readable by this computer's person alone. */
  write(text: string): Promise<void>;
  remove(): Promise<void>;
}
