// Reference sources (run.references, 0326): the libraries people cite from, by their own credential (decision 0177).
// Its version is `RUN_KINDS.references`: what is added here is marked `@since run.references 1.n`.
import type { ShownGlyphPage } from '@kuraa-writer/kernel';
import type { CredentialDeclaration } from './base.js';
import type { DeviceHighlight, DeviceInk } from './devices.js';

// ---------------------------------------------------------------------------
// Reference libraries (decision 0177)
//
// A place outside the workspace where a person keeps what they cite (Zotero),
// reached with that person's own credential (an API key), which the host keeps
// on this computer and never gives a page or a workspace. The component is given
// a folder of its own for the copy of each library it keeps, and asks nothing of
// the workspace: writing what is cited into the workspace's bibliography is the
// host's, the same whichever source an entry came from. Items are given as CSL
// JSON, so nothing outside the component depends on the source's own schema.

/** An item as CSL JSON: `type`, `title`, `author`, `issued`, … (only what a source has). */
export type CslItem = Record<string, unknown>;

/** What the host gives a reference source, beyond the credential. */
export interface ReferenceContext {
  /** A folder of its own on this computer, for the copies of libraries it keeps. Made before it is given. */
  cacheDir: string;
  log(message: string): void;
}

/** One library a credential reaches, and what it may do there. */
export interface ReferenceLibraryInfo {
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
export interface ReferenceAccount {
  /** Its name at the source, as people know the account there (Zotero: the username). */
  name: string;
  libraries: ReferenceLibraryInfo[];
}

/** One item of a library. */
export interface ReferenceItem {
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
export interface ReferenceFile {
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
  /** Its file's MD5 (hex), where the source says (a file kept there): the same bytes elsewhere are the same file (0251). @since 2.1 */
  md5?: string;
}

/**
 * An annotation on a PDF kept at a reference library's source (0251), as the source has it: its kind, page, colour
 * and comment. Only what Kuraa needs to keep its own in step: not where it lies. @since 2.1
 */
export interface PdfAnnotation {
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
}

/** A page as the PDF draws it, and a glyph on it (the kernel's): what a source draws a device's mark on (PdfMarkWrite). */
export type { ShownGlyph, ShownGlyphPage } from '@kuraa-writer/kernel';

/**
 * A mark made on a device (a tablet's), to write on a PDF kept at the source (0251) as an annotation there. The source
 * draws it as its own PDF reader draws one made in it (0298, step 5): how a highlight's lines follow the glyphs, and
 * where an annotation sorts on its page, are the reader's, so the mark is given as the device has it, with the page's
 * glyphs. A mark that says nowhere it lies (a highlight with no boxes, ink with no place) is not given.
 */
export interface PdfMarkWrite {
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

/** What became of an annotation written (ReferenceLibrary.writeAnnotations). @since 2.1 */
export type PdfAnnotationWritten =
  /** Written: its id and new version, and its colour as the source keeps it, where one was written. */
  | { id: string; version: number; colour?: string }
  /** Not written: one made from the same mark is there already (made before, from here or another computer), at this version. */
  | { exists: { id: string; version: number } }
  /** Not written: it changed at the source since the version it was sent at. */
  | { changed: true }
  /** Not written: it was deleted at the source. */
  | { gone: true }
  /** Not written: refused, in words. */
  | { failed: string };

/** A collection of a library (0177, step 2): a folder of items, in a tree. */
export interface ReferenceCollection {
  id: string;
  name: string;
  /** The collection it is in; null at the top. */
  parent: string | null;
  /** How many items are in it (not counting those in collections inside it). */
  size: number;
}

/** A note of a library (0177, step 3): an item's, or one on its own. */
export interface ReferenceNote {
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
export interface ReferenceNoteRead {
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
export interface ReferenceNoteWriting {
  /** An item's address by the key the document cites it by; null where it is not from the source. */
  uriOf(key: string): string | null;
  /** An item's CSL JSON by its address, where known: for the note's citations to show. */
  itemData?(uri: string): CslItem | undefined;
}

/** How a page of a library's items is chosen (0177, step 2). */
export interface ReferenceQuery {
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
export interface ReferenceLibrary {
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
  items?(q: ReferenceQuery): Promise<{ total: number; items: ReferenceItem[] }>;
  /** An item's notes, from the copy (0177, step 3), where the credential may read notes. Absent in a source written before it. */
  notes?(item: string | null): Promise<ReferenceNote[]>;
  /**
   * A note read, from the copy (0177, step 3), its citations written with the keys `keyOf` gives for the items'
   * addresses (null: none, the citation kept as the text the source shows); null if it has no such note.
   */
  note?(id: string, keyOf: (uri: string) => string | null, o?: { imageSrc?(key: string): string }): Promise<ReferenceNoteRead | null>;
  /** The file of one of a note's images (its key as `images` names it), from the source: its bytes and type; null if it has none such. */
  image?(note: string, key: string): Promise<{ bytes: Uint8Array; type: string } | null>;
  /** An item's file kept at the source (one of `files`, kind stored): its bytes, type and name; null if it has none such. Kept on this computer once fetched. */
  file?(item: string, key: string): Promise<{ bytes: Uint8Array; type: string; name: string | null } | null>;
  /**
   * The same file as it comes (0185: its progress shown): its type, name and size (null where the source does not
   * say), and its bytes as they arrive, from the source or from this computer where kept. Stopping early (the reader
   * gone) leaves nothing half kept. Null if it has none such. Where a source has only `file`, the host uses that.
   */
  fileStream?(item: string, key: string): Promise<{ type: string; name: string | null; size: number | null; body: AsyncIterable<Uint8Array> } | null>;
  /**
   * A new note added at the source (0177, step 3: it only adds), on an item (its address) or on its own, made from a
   * document's body (Pandoc Markdown), its citations named by `w`; empty, an empty note (0239: one started from an
   * item, to be written in place). Where the document holds what a note cannot,
   * nothing is sent and that is said (`cannot`, in words). Throws, in words, where the source refuses it (a
   * credential that may not write). Absent in a source written before it.
   */
  addNote?(parent: string | null, markdown: string, w: ReferenceNoteWriting): Promise<{ note: ReferenceNote } | { cannot: string[] }>;
  /**
   * A note changed at the source to `markdown` (0177, step 3: a linked document kept in step), only if it is still
   * at `version`: its new version; `changed` where it changed meanwhile (nothing written: merge, and send again);
   * `cannot` where the text holds what a note cannot (nothing written). Nothing is sent that would change nothing.
   * Throws, in words, where the source refuses it. Absent in a source written before it.
   */
  updateNote?(id: string, markdown: string, version: number, w: ReferenceNoteWriting): Promise<{ version: number } | { changed: true } | { cannot: string[] }>;
  /**
   * The file kept at the source whose bytes have this MD5 (hex), from the copy: the item it belongs to (its address)
   * and its key; null where none has (0251: a PDF put on a tablet by hand, found to be one of the library's). @since 2.1
   */
  fileByHash?(md5: string): Promise<{ item: string; key: string } | null>;
  /** The annotations on one of the source's files (its key), from the source (0251). Throws, in words. @since 2.1 */
  annotations?(file: string): Promise<PdfAnnotation[]>;
  /**
   * Annotations written on one of the source's files (its key), in order, each made from a mark (0251), drawn by the
   * source (`PdfMarkWrite`: its marks given as the device has them, run.references 1.0, 0298 step 5). With no
   * `version`, made, where none made from the same mark is there (else `exists`); with one, changed only if still at
   * it (else `changed`, or `gone` where deleted there). A change writes where it lies, its kind and text, and its
   * colour where given; never its comment or tags, which are the source's. Throws, in words, where the source cannot
   * be reached or refuses them all (a credential that may not write). @since 2.1
   */
  writeAnnotations?(file: string, writes: { mark: PdfMarkWrite; version?: number }[]): Promise<PdfAnnotationWritten[]>;
  /** An annotation deleted at the source (its id), only if still at `version`: else `changed`, or `gone` where deleted already. @since 2.1 */
  deleteAnnotation?(id: string, version: number): Promise<'deleted' | 'changed' | 'gone'>;
  /**
   * What was deleted at the source since one of its versions (the library's, as `deleted` gave it last; 0 for all it
   * keeps): the ids, and its version now, to ask from next time (0251: a mark deleted there not written again). @since 2.1
   */
  deleted?(since: number): Promise<{ ids: string[]; version: number }>;
  close(): void;
}

export interface ReferenceSource {
  /** Its id, which the API names it by: 'zotero'. */
  id: string;
  /** What people call it: 'Zotero'. */
  label: string;
  /** A sentence on what it is. */
  description?: string;
  /** Its credential (0298): the person's key, checked to say who it is and what libraries it reaches. */
  credential: CredentialDeclaration<ReferenceAccount>;
  /** Open one library the credential reaches, kept as a copy in `ctx.cacheDir`. */
  open(credential: string, library: string, ctx: ReferenceContext): ReferenceLibrary;
  /**
   * Be told, as it happens, of each library the credential reaches that has a new version (0177: linked documents
   * kept in step at once): its id. Returns how to stop. Absent in a source that cannot tell (they are asked every
   * minute instead).
   */
  watch?(credential: string, onChange: (library: string) => void, ctx: ReferenceContext): () => void;
}

/**
 * The core's `references` service (0196 §5, step 10): the person's reference libraries, reached with their own key,
 * given to a feature that `uses` it (`ctx.service<ReferencesService>(REFERENCES_SERVICE)`), only on a host that is
 * its person's own (null elsewhere: nobody uses another's key). Their keys, and which of their libraries are on, stay
 * the core's (Settings); what is done with the libraries (citing, browsing, notes) is the feature's. @since 1.4
 */
export const REFERENCES_SERVICE = 'references';

/** One of the person's libraries switched on, opened: its source, what it is, and its copy. @since 1.4 */
export interface OpenedLibrary {
  source: { id: string; label: string };
  info: ReferenceLibraryInfo;
  library: ReferenceLibrary;
}

/** The core's `references` service (REFERENCES_SERVICE). @since 1.4 */
export interface ReferencesService {
  /** The reference sources this host has, by id and name, whether the person has a key for one or not. */
  sources(): { id: string; label: string }[];
  /** The person's libraries switched on, each opened, in the order their sources are listed: none without a key. */
  opened(): Promise<OpenedLibrary[]>;
  /**
   * A library's copy brought up to date: now, waited for (`now`), or else in the background, begun only where it was
   * never made or is stale.
   */
  refresh(l: OpenedLibrary, o?: { now?: boolean }): Promise<void>;
  /** What went wrong the last time a library's copy was brought up to date, in words; null if nothing did. */
  problem(l: OpenedLibrary): string | null;
  /** Why no library can be searched, in words, where none can: no key, every library switched off, no source here. */
  whyNone(): Promise<string>;
  /** Whether the person lets Kuraa change a library's notes as they edit them (Settings: theirs to switch on). */
  editsOn(l: OpenedLibrary): Promise<boolean>;
  /**
   * One library the person's key reaches, switched on or not, opened, its copy made first where it never was (and
   * brought up to date in the background where it is old); null where the key does not reach it, or there is none.
   * `info.write` says whether the key may change it. @since 2.3
   */
  library(source: string, library: string): Promise<OpenedLibrary | null>;
  /** Whether the person lets their devices' marks be written to a library (0251; Settings: theirs to switch on). @since 2.3 */
  marksOn(l: OpenedLibrary): Promise<boolean>;
  /**
   * Whose account the person's key for a source reaches, and each library it reaches as they have it: searched
   * (`on`), its notes edited from Kuraa (`edits`, 0191), their devices' marks written to it (`marks`, 0251). Null
   * where they have no key for it. For the feature whose settings these are (0298: the Library's). @since 3.0
   */
  account(source: string): Promise<{ name: string; libraries: (ReferenceLibraryInfo & { on: boolean; edits: boolean; marks: boolean })[] } | null>;
  /** A library switched on or off, its notes' editing or its marks allowed or not: the person's choice, kept with their key. Throws, in words, where it cannot be. @since 3.0 */
  setLibrary(source: string, library: string, change: { on?: boolean; edits?: boolean; marks?: boolean }): Promise<void>;
  /**
   * Be told, as it happens, that one of the person's libraries changed, where a source can tell (ReferenceSource.watch,
   * with their key, watched again as their keys change); else nothing is said. Returns how to stop.
   */
  watch(onChange: () => void): () => void;
  /**
   * A file of the person's own, kept beside their key on this computer, never in a workspace (0191: what keeps a link
   * in step, a note's text not yet sent): by a name of lowercase words, digits and dashes (`drafts/1f3a…`), for this
   * workspace alone where `workspace` is said.
   */
  kept(name: string, o?: { workspace?: boolean }): KeptFile;
}

/** A file kept beside the person's key (ReferencesService.kept). @since 1.4 */
export interface KeptFile {
  /** Its text, or null where there is none. */
  read(): Promise<string | null>;
  /** Written whole, readable by this computer's person alone. */
  write(text: string): Promise<void>;
  remove(): Promise<void>;
}
