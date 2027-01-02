// The format contract (0196, 0428): what a Kuraa format is written against. Its main entry holds what every engine and
// both halves read, and imports no ProseMirror editor package (`prosemirror-model` alone), so a host half on Bare and a
// feature reading a type's `semantics` load nothing of an editor:
//
//   @kuraa-writer/format-kit              the type and what it is made of (the kernel's, given here by name), a format
//                                         as a component gives it (`defineFormat`), the page half's neutral members
//                                         (its languages, its source's look, `styles`, a shown type's
//                                         view), the block renderer (`kuraa.block`), the points, and the kernel's
//                                         functions a format needs
//   @kuraa-writer/prosemirror-kit         ProseMirror's editor module (`FormatEditor`, `EditorContext`, its views'
//                                         look, `DELIBERATE_EDIT`): the page's, for the one editor of text documents;
//                                         this kit's `/prosemirror` entry until it became a kit of its own (0434 §6)
//   @kuraa-writer/format-kit/host         a shown type's service in the host (`FormatService`: office's LibreOffice)
//
// A format is what a kind of file is (0418 §7): its meaning (the document type, the same on every device, in the host
// and the page) and, apart, its look and behaviour in one engine (the editor module). The editor draws the title, the
// rows over and under it and the header kept out of the page, from the type's `header` (0428 §2); a format says nothing
// of them.
import type { FormatType } from '@kuraa-writer/kernel';
import { POINT_ID } from '@kuraa-writer/kernel/points';
import { POINTS, versionParts } from './points.js';

/** Dialogs, drawn by the client in its own style. */
export interface EditorUi {
  /** Ask for a line of text. Null if cancelled. */
  askText(message: string, value?: string, ok?: string): Promise<string | null>;
  /** Ask a yes/no question. */
  askConfirm(message: string, ok?: string, danger?: boolean): Promise<boolean>;
  /** Say something in passing (an image that could not be added), as the client shows its notices. */
  notify?(text: string, kind?: 'info' | 'warn'): void;
  /**
   * Ask how to add images pasted or dropped into a document (0108): each shown
   * with how large it is as kept, the details it carries that are removed, a
   * smaller size to choose, and its description. Resolves to the images to add
   * as chosen (perhaps fewer, perhaps made smaller), or null if cancelled.
   * Absent: each is added as it is.
   */
  chooseImages?(images: ImageToAdd[]): Promise<ImageToAdd[] | null>;
  /**
   * Open a file of the workspace, by its path, where the app opens a file clicked in its list (0209: an image the
   * document shows, opened to be seen whole and zoomed). Absent where there is nowhere to open it.
   */
  openFile?(path: string): void;
  /**
   * The spell checker, where the page can ask it (the desktop app's): for a
   * menu of the format's own, which takes the place of the one with spelling
   * suggestions (a table's). Absent in a browser, which does not say.
   */
  spelling?: Spelling;
  /**
   * The text's right-click menu (0791), the editor's, opened at a point of the page (a right-click's, in CSS pixels)
   * for the selection as it now is, with the format's own items after the editor's (the spelling of the word there,
   * Cut, Copy and Paste, what components do with the selection): a table's rows and columns. Absent where the editor
   * has none: the format draws its own menu.
   * @since kuraa.format 4.10
   */
  textMenu?(at: { x: number; y: number }, items: FormatMenuItem[]): void;
}

/**
 * An item of the format's in the text's right-click menu (0791: `EditorUi.textMenu`): its words, what it does (none:
 * shown, not to be chosen now), drawn as a warning, a line before it.
 * @since kuraa.format 4.10
 */
export interface FormatMenuItem {
  label: string;
  run?: () => void;
  danger?: boolean;
  divided?: boolean;
  testid?: string;
}

/** An image to add to the workspace: its file, the name to keep it under, and its description (alt text). */
export interface ImageToAdd {
  file: Blob;
  name: string;
  alt: string;
}

/** A spell checker the page can ask. */
export interface Spelling {
  /** A misspelled word's suggestions (perhaps none); null if it is spelled right. At once, or once the spell checker answers (the Tauri app's). */
  suggest(word: string): string[] | null | Promise<string[] | null>;
  /** Take a word as spelled right from now on (the computer's dictionary). */
  learn(word: string): void;
}

/**
 * The workspace's files, for what a document refers to: its bibliography, its
 * images. Paths are relative to the workspace, with `/` between folders.
 */
export interface WorkspaceFiles {
  /** A file's text; null if there is none (or it cannot be read). */
  text(path: string): Promise<string | null>;
  /** An address an `<img>` can show a workspace image at (made for this page, not shared); null if there is none. */
  imageUrl(path: string): Promise<string | null>;
  /**
   * An address a `<video>` or an `<audio>` can play a file of the workspace at, the file fetched whole; null if there is
   * none. Absent on a page before it. @since kuraa.format 4.24
   */
  mediaUrl?(path: string): Promise<string | null>;
  /**
   * A workspace image's file as it is, its bytes (0543: an image copied, given to other apps as its picture and known
   * again by them when pasted); null if there is none, or it is not an image. Absent on a page of 4.2 or older.
   * @since kuraa.format 4.3
   */
  imageFile?(path: string): Promise<Blob | null>;
  /**
   * Keep an image in the workspace, in the `images/` folder next to the
   * document, under a safe name not yet taken. Resolves to its path relative to
   * the document (`images/plot.png`); rejects with a message to show.
   */
  uploadImage(file: Blob, name: string): Promise<string>;
  /**
   * Keep a file of any kind with the document, as one of its own files (1111), a large one asked about first. Resolves
   * to its path relative to the document, as a link writes it; null where the person said no; rejects with a message to
   * show. Absent on a page before it. @since kuraa.format 4.16
   */
  uploadFile?(file: Blob, name: string): Promise<string | null>;
  /**
   * Told as the workspace's files change, as the host's feed says (0204): what shows a file that was not there looks
   * again (0882: an image on its way from another device). What it returns stops the telling. Absent on a page before it.
   * @since kuraa.format 4.12
   */
  changed?(listener: () => void): () => void;
  /**
   * Whether other devices' work is still coming in (1156): a file of the workspace's that is not here may be in it, and is
   * then said to be on its way, not missing. Absent on a page before it.
   * @since kuraa.format 4.21
   */
  arriving?(): Promise<boolean>;
  /** Who made a commit and when (an ISO date), for labels; null if it is not known. */
  commit(hash: string): Promise<{ author: string; date: string } | null>;
}

/**
 * A language to highlight, as `@codemirror/language`'s StreamParser is written (its `token` reads from `stream` and
 * names what it read: 'keyword', 'string', 'comment', 'def', 'property', 'number', 'atom', 'operator', 'bracket', …,
 * or null). The client makes it a language with its own CodeMirror.
 */
export interface HighlightLanguage<State = unknown> {
  /** Other names it is known by in a code block's info string (`bib`). */
  aliases?: string[];
  startState?(indentUnit: number): State;
  token(stream: HighlightStream, state: State): string | null;
  copyState?(state: State): State;
  blankLine?(state: State, indentUnit: number): void;
}

/** What `HighlightLanguage.token` reads from: a line, from where the last token ended (CodeMirror's StringStream). */
export interface HighlightStream {
  pos: number;
  start: number;
  string: string;
  eol(): boolean;
  sol(): boolean;
  peek(): string | undefined;
  next(): string | void;
  eat(match: string | RegExp | ((ch: string) => boolean)): string | void;
  eatWhile(match: string | RegExp | ((ch: string) => boolean)): boolean;
  eatSpace(): boolean;
  skipToEnd(): void;
  skipTo(ch: string): boolean | void;
  backUp(n: number): void;
  match(pattern: string | RegExp, consume?: boolean, caseInsensitive?: boolean): boolean | RegExpMatchArray | null;
  current(): string;
}

/**
 * The open document's header (0428 §2), as whatever shows the document makes it from the type's `header.block`: in
 * ProseMirror's editor, each change one deliberate edit of the block's changed characters, so that someone else's edit
 * elsewhere in the header merges with it. Features' document menus are given its fields (page-kit's
 * `OpenDocumentFields`); a header form, its fields and its text.
 */
export interface OpenDocumentHeader {
  /** A field, as the header reads it; undefined where it has none, or its fields cannot be read. */
  get(key: string): unknown;
  /** Fields set (undefined, null, '' or [] takes one away), the rest as it was; nothing where its fields cannot be read. */
  set(fields: Record<string, unknown>): void;
  /** The header's block as text (its fields as the format writes them: YAML, Pandoc's), whole; null for none. */
  text(): string | null;
  /** The block's text written whole (null takes the header away). */
  write(text: string | null): void;
}

/**
 * What the page gives a format's page half's members as they are used (`source`'s context), as it gives
 * an editor module its `EditorContext`. @since 4.0 (0426 step 6, no release carrying 4.0)
 */
export interface FormatPageContext {
  /**
   * A service by name, as a feature's part asks one: another format's page half's (`FormatPage.services`, under that
   * format's component's id: format-pandoc's `format-pandoc.page`), one the format's manifest names in `uses`; null
   * where no format here offers it. Asked each time it is wanted.
   *
   * Asked by its point's token (0468): `ctx.service(PANDOC_PAGE)`, which gives the service's type. By name, as before
   * 0468, until format-kit's next planned major (0434 §2).
   * @since kuraa.format 4.1
   */
  service<T extends object>(point: ServiceToken<T>): T | null;
  /** @deprecated Since 0468: by its point's token. */
  service<T = unknown>(name: string): T | null;
}

/**
 * A service point's token (0468), by its shape: feature-kit's `ServicePoint`, made with `servicePoint<T>(id, major)`.
 * format-kit names no other kit, so it takes the token as it is shaped.
 * @since kuraa.format 4.1
 */
export interface ServiceToken<T extends object = object> {
  readonly id: string;
  readonly version: number;
  readonly kind: 'service';
  /** Never set: it carries the service's type. */
  readonly service?: T;
}

/**
 * A service point's token for a format's contract (0468), as feature-kit's `servicePoint` makes one, for a format
 * package, which names no kit but format-kit: `serviceToken<PandocPage>('format-pandoc.page', 1)`.
 * @since kuraa.format 4.1
 */
export function serviceToken<T extends object>(id: string, version: number): ServiceToken<T> {
  if (!POINT_ID.test(id)) throw new Error(`"${id}" is not a point's id: its component's id, a dot, and a name.`);
  if (!Number.isInteger(version) || version < 1) throw new Error(`The point ${id} needs a version, a whole number from 1.`);
  return Object.freeze({ id, version, kind: 'service' as const });
}

/** A service offered at a service point (0468), by its shape: feature-kit's `Offer`, made with `offer(POINT, service)`. @since kuraa.format 4.1 */
export interface ServiceOffer<T extends object = object> {
  readonly point: ServiceToken<T>;
  readonly service: T;
}

/** What the header form is given (feature-ui's `mountHeaderForm`): the page's context, and the open document's header. */
export interface HeaderFormContext extends FormatPageContext {
  /** The document's path in the workspace. */
  path: string;
  /**
   * The open document's header, asked each time: none for a moment while the editor opens it again (a feature turned
   * on, its format's editing changed); the form stays as it is meanwhile, and what was changed in it is not lost.
   */
  header(): OpenDocumentHeader | null;
  /** Be told whenever the document changes, or it is opened again. Returns how to stop. */
  onChange(fn: () => void): () => void;
  /** Fields components keep for themselves (0182: `kuraa-document-id`): not listed, and left as they are. */
  hidden: string[];
  ui: EditorUi;
}

/** The header form, as drawn (feature-ui's `mountHeaderForm`). */
export interface HeaderForm {
  /** Write what was changed, as the window closes: true to let it close, false to keep it open on what needs fixing. */
  commit(): Promise<boolean>;
  /** Escape: out of what it leaves (adding a field), if it was in it (true). */
  escape(): boolean;
  destroy(): void;
}

/**
 * What a shown type does in the client (0198): draws a file shown as it is (a
 * PDF), never edited. The format's view module (`@kuraa-writer/format-pdf/view`)
 * implements it, given in its page half (`Format.view`). Framework-free: the client
 * gives an element, the view draws into it, and what `mount` returns takes it down.
 */
export interface FormatView {
  mount(element: HTMLElement, ctx: FormatViewContext): () => void;
}

export interface FormatViewContext {
  /** The file's path in the workspace (`sources/smith-2020.pdf`). */
  path: string;
  /** What to call it: its file name. */
  name: string;
  /** The file's bytes, from the host. Rejects, with words to show, where they cannot be had. Stopped by `signal`. */
  file(o?: { signal?: AbortSignal }): Promise<Blob>;
  /**
   * For a shown type whose format has a service in the host (`Format.service`, 0219: office documents, edited by
   * LibreOffice there): a request to the service's routes, /api/formats/<type>/<path>, as the person looking (what it
   * commits is credited to them). Resolves with the host's answer whatever its status, for the view to say what went
   * wrong; rejects only where the host cannot be reached, or `signal` stopped it.
   */
  request(method: 'GET' | 'POST', path: string, o?: { query?: Record<string, string | number>; body?: unknown; signal?: AbortSignal }): Promise<Response>;
  /**
   * The view offers the places in the file (0202), once it can name them (a PDF: once its text is read), for
   * features to mark (annotations: highlights, comments). Called at most once.
   */
  offer(places: FilePlaces): void;
  /**
   * Where the view was when it was last left (0214: a PDF's page and zoom), as it said with `keep`: to put it back
   * there, in this tab, as a document's tab is put back where it was (0192). Absent the first time, or where its tab
   * keeps none. JSON, the view's own shape: one it does not know is passed over.
   */
  place?: unknown;
  /** Say where it is now, as JSON (as it is scrolled, zoomed), to be given back as `place`. Kept with its tab, in this browser. */
  keep?(place: unknown): void;
  /**
   * A layer of whoever showed the file over each of its pages (0426 H9, `shown.view` 1.1: a device's ink over a PDF's
   * pages), where the view lays the file out in pages: called as each page is drawn, and again each time it is drawn
   * anew (zoomed), what it returned called as the page is drawn again, let go, or the file closed. A view that has no
   * pages calls it never.
   */
  layer?(page: PageLayer): (() => void) | void;
  /**
   * Open in… (0527): the file handed to another app on this device, as it is (a list of this computer's apps, a
   * phone's Open In… sheet). Present only where the device can and the file is the workspace's, shown in its own tab:
   * the view offers it then, with the words *Open in…*, where it has a bar of its own.
   * Since 1.3 the core no longer gives it: a file in its own tab has the ⋯ menu, as a document has, and Open in… is
   * there (0764). Kept for a view written against 1.2, which then offers none of its own.
   * @since shown.view 1.2
   */
  openIn?(): void;
  /**
   * The pane's top band (0764), where a document's formatting bar is (0396): the view puts its own bar there (its zoom,
   * its find, an office document's bold and italic), on the line of the pane's Back, Forward and ⋯, clear of them,
   * instead of a bar of its own over its top. The band says how far in from each side its bar begins and ends
   * (`--format-bar-start`, `--format-bar-end`) and how tall a row is (`--row-h`); it fades while the page is alone. Present
   * only for the workspace's file in its own tab; elsewhere (a file shown in a component's page) the view draws its bar
   * itself, as before.
   * @since shown.view 1.3
   */
  top?(): HTMLElement | null;
  /**
   * The past version of the file shown in its place (1167): its commit, and its path then. `file` gives that version's
   * bytes. A view that shows the file by its service asks that for the version (`FormatServiceContext.readAt`), and
   * offers nothing that changes it. Absent for the file as it is.
   * @since kuraa.format 4.24
   */
  version?: FileVersion;
}

/** A file as it was in a commit of its history (1167): the commit, and the file's path in it. @since kuraa.format 4.24 */
export interface FileVersion {
  commit: string;
  path: string;
}

/**
 * A page of a file shown, as a layer over it is given it (`FormatViewContext.layer`, 0426 H9): an element of its own
 * over the page, as large as the page is drawn, above its text and taking no pointer itself (what is drawn in it takes
 * the pointer where it says so: `pointer-events`), and how the view lays the page out.
 */
export interface PageLayer {
  /** The page, from 1. */
  page: number;
  /** The element over it, empty, its own to fill: as large as the page is drawn, whatever the zoom. */
  element: HTMLElement;
  /** The page's size in its own units (a PDF's points), unzoomed. */
  size: { width: number; height: number };
  /** How many of the screen's pixels a unit of `size` is drawn at now. */
  scale(): number;
  /**
   * This page's share of what is selected in the view now: its words, and a rectangle for each piece of them, in the
   * page's units from its top left; null where nothing on this page is selected.
   */
  selection(): { text: string; rects: { x: number; y: number; w: number; h: number }[] } | null;
  /**
   * A point of the page's own space (a PDF's: points, y upwards from wherever its box begins, before the page is turned),
   * as an annotation made elsewhere names its place, in `size`'s units from the page's top left. @since shown.view 1.5
   */
  place?(x: number, y: number): [number, number];
}

/**
 * Places in a file shown as it is (0202), as its view names them: offsets in its text (a PDF's: its pages' text,
 * one after another), so that what marks a passage of it names that passage as W3C selectors do (a quote with what
 * is around it, and a position), as it would in a document's text. What it draws, and when, is the view's.
 */
export interface FilePlaces {
  /** The file's text as the view reads it: what places are offsets in. */
  text: string;
  /**
   * A W3C FragmentSelector's say of where a place is in the file, where its kind of file has one: a PDF's page,
   * `{ conformsTo: 'http://tools.ietf.org/rfc/rfc3778', value: 'page=3' }`. Null where it has none.
   */
  fragment(offset: number): { conformsTo: string; value: string } | null;
  /** The passage selected now, and where it is on the screen; null for none. */
  selection(): FileSelection | null;
  /** Be told when the passage selected changes (null: none now). Returns how to stop. */
  onSelection(fn: (selection: FileSelection | null) => void): () => void;
  /** No passage selected. */
  clearSelection(): void;
  /**
   * Mark passages over the file: all of one layer's at once (a feature's id), in place of what it marked before.
   * Each layer's marks are drawn together, the layers in the order they were first marked.
   */
  mark(layer: string, marks: PassageMark[]): void;
  /** Be told when a mark is clicked: its layer and id, and where it is on the screen. Returns how to stop. */
  onMarkClick(fn: (layer: string, id: string, rect: DOMRect) => void): () => void;
  /** Bring a place into view: done once it is drawn there, where the view says so (a promise). */
  reveal(offset: number): void | Promise<void>;
  /**
   * Bring a place a link names into view (1167), as `fragment` says places: `page=12`, a PDF's page. Nothing for one it
   * does not know.
   * @since kuraa.format 4.24
   */
  revealFragment?(value: string): void | Promise<void>;
  /** Where a mark is on the screen, while it is drawn (0214: a comment opened from a list, its card put beside it); else null. */
  markRect?(layer: string, id: string): DOMRect | null;
  /**
   * How the page a place is on is numbered in the file, where it says (a PDF's page labels: 'xii', '12'), for a
   * citation's locator (0215); null where it says nothing, and the page's place in the file is all there is.
   */
  pageLabel?(offset: number): string | null;
  /**
   * What of the file is read aloud (0254), where its view can say: its prose as text to say (a PDF's less its
   * running heads, footnotes, captions, equations and references; each block ending in a line break), and where
   * each stretch of it is in the file's text: speech [s, s + n) from [from, to), copied text where `to - from === n`.
   */
  speech?(): Promise<{ text: string; runs: { s: number; n: number; from: number; to: number }[] }>;
  /** Be told of a click on the file's text that selected nothing, with where in the text it was (0254). Returns how to stop. */
  onPoint?(fn: (offset: number) => void): () => void;
  /**
   * The file is edited as it is shown (0693: an Office document, by LibreOffice), so its text is as it is now: `text`
   * read again each time, made anew by `speech()`, places in it good only for a while. What keeps a passage of it
   * (an annotation) does not open on it; what reads it as it is (read aloud) does.
   * @since kuraa.format 4.8
   */
  live?: boolean;
  /**
   * Be told of a right-click on the file (0794), at a point of the page (CSS pixels), the passage selected now as the
   * right-click left it (`selection()`): the shell opens the file's menu there, `menuItems()` first, then what features
   * do with the passage. While one listens, the view takes the right-click (the browser's own menu not shown); with ⇧
   * held, not. Returns how to stop.
   * @since kuraa.format 4.11
   */
  onMenu?(fn: (at: { x: number; y: number }) => void): () => void;
  /**
   * What the view itself does in that menu (0794): Copy the passage selected; Cut and Paste where the file is edited
   * (an office document).
   * @since kuraa.format 4.11
   */
  menuItems?(): FileMenuItem[];
  /**
   * The areas of a picture (1152), where the file is one: its places are these, and its `text` is empty. A mark of one is
   * clicked, and found on the screen, as a passage's is (`onMarkClick`, `markRect`).
   * @since kuraa.format 4.20
   */
  areas?: FileAreas;
}

/**
 * An area of a picture (1152), in parts of its width and height (0 to 1) from its top left; a spot, where it has no width
 * and no height. @since kuraa.format 4.20
 */
export interface FileArea {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** An area marked over a picture: its id (its layer's to give), and how it looks. @since kuraa.format 4.20 */
export interface AreaMark {
  id: string;
  area: FileArea;
  /** #rrggbb. */
  color: string;
  /** Said when the pointer rests on it. */
  title?: string;
}

/** What a picture's view does with areas of it (`FilePlaces.areas`, 1152). @since kuraa.format 4.20 */
export interface FileAreas {
  /**
   * Be told of the area the person chooses, and where it is on the screen (again as it moves there); null: none now. One
   * can be chosen only while something listens. Returns how to stop.
   */
  onChoose(fn: (area: FileArea | null, rect: DOMRect | null) => void): () => void;
  /** Choose an area; null: none. */
  choose(area: FileArea | null): void;
  /** Mark areas: all of one layer's at once (a feature's id), in place of what it marked before. */
  mark(layer: string, marks: AreaMark[]): void;
  /** Bring one into view. */
  reveal(area: FileArea): void;
}

/**
 * An item of a shown file's own in its right-click menu (0794: `FilePlaces.menuItems`): its words and what it does,
 * its keys shown beside it, whether it can be now, and, for Cut, Copy or Paste that the system can do on the page as it
 * is (a PDF's text selected), which: the system's menu draws its own item then, and does it (`run` not called).
 * @since kuraa.format 4.11
 */
export interface FileMenuItem {
  label: string;
  run(): void;
  keys?: string;
  disabled?: boolean;
  edit?: 'cut' | 'copy' | 'paste';
  testid?: string;
}

/** A passage selected in a file shown as it is, by its offsets in its text, and where it is on the screen. */
export interface FileSelection {
  from: number;
  to: number;
  rect: DOMRect;
  /**
   * The page it ends on, on the screen (a PDF's page, a book's column): what goes beside the passage is put by it (0794:
   * a comment's ＋ in its margin). Absent where the view does not say.
   * @since kuraa.format 4.11
   */
  page?: DOMRect;
}

/** A passage marked over a file shown as it is: its id (its layer's to give), offsets, and how it looks. */
export interface PassageMark {
  id: string;
  from: number;
  to: number;
  /** #rrggbb. */
  color: string;
  /**
   * A highlight, a comment's passage (underlined too, something to open), or a coded passage (0511: lighter, underlined
   * in its code's colour, something to open; `coding` new in 4.2, drawn as a highlight by a view of 4.1). The member
   * is 4.0's, untagged: a component writing `highlight` or `comment` needs no 4.2.
   */
  kind?: 'highlight' | 'comment' | 'coding';
  /** Said when the pointer rests on it. */
  title?: string;
}

// ── A format as one component (0196, step 7; 0428 §1) ────────────────────────────────────────────────────────────────
//
// A format from a package is its type and, in its host half, the host's service for a shown type (`/host`); in its page
// half, what any surface showing its files may use (languages, its source's look, `styles`) and, for
// a document type, ProseMirror's editor module (@kuraa-writer/prosemirror-kit, 0434), for a shown type its view. Each is made with
// defineFormat: the same type on both sides, as a type's version is part of the room's key. Its id is its publisher's
// (`acme.asciidoc`), as any component's (0196, step 2).

/**
 * The format contract's version (0196): major and minor, as the feature contract's. A format written for 4.n (its
 * manifest's `requires` `kuraa.format`, 0403) is refused where the minor is older, and one written for another major
 * always. 2 since 0245: the type of lines (`createTextType`) is no longer given here, but by @kuraa-writer/text-type. 3
 * since 0331: the drawing checker is the core's. 4 since 0428: a format's meaning apart from the editor's look (the
 * type's `semantics`, one `header`, `lines`, `toPandoc`; `markdown`, `outline`, `links`, the type's `title` and `editor`,
 * the hints and `HeaderSpec` gone; the editor module in `/prosemirror`, a shown type's service in `/host`; the kit
 * renamed from editor-kit). What is added now says `@since 4.n`.
 */
export const FORMAT_API_VERSION = versionParts(POINTS['kuraa.format']).major;
/**
 * The format contract's minor version (FORMAT_API_VERSION is its major). 4.0 (0428 step 3): every member, no `@since`
 * tag of an older major left.
 */
export const FORMAT_API_MINOR = versionParts(POINTS['kuraa.format']).minor;

/**
 * What a format's page half gives every surface showing its files, whatever its engine (0428 §1): neither its meaning
 * (the type) nor ProseMirror's editor module.
 */
export interface FormatPage {
  /**
   * @deprecated Since kuraa.format 4.14 (1008): not drawn. Document settings' form is the core's for every format, of
   * the fields the type's header offers (`header.fields`) in its words (`header.words`). Taken, and left unused, until
   * the next major.
   */
  headerForm?(element: HTMLElement, ctx: HeaderFormContext): HeaderForm;
  /**
   * Languages the client highlights code in, by name (`bibtex`), beside its own: for files of this format, for code
   * blocks of every format naming them, and for anything else shown highlighted. Each is written as CodeMirror's stream
   * parsers are (`HighlightLanguage`), so it needs no CodeMirror of its own; a name the client already has is not
   * taken. Given whether or not the format's editing is on.
   */
  languages?: Record<string, HighlightLanguage>;
  /**
   * How its text looks as text, in the Source view or any code view of it (and a past version's source): its language
   * and look, as CodeMirror 6 extensions (an `Extension`), made with the page's CodeMirror, which the page shares with
   * components as it shares ProseMirror (`@codemirror/state`, `view`, `language`; `@lezer/common`, `lr`, `highlight`).
   * Tokens are coloured by the client's highlighter, as everywhere. Without it, the source is plain text. Given the
   * page's context (`ctx.service`). Or a promise of them (0997): the page loads CodeMirror only as a code view is first
   * shown, so a page half that imports it at the start has it read before the files show; one that imports it here, as
   * it is asked, does not.
   */
  source?(ctx: FormatPageContext): unknown;
  /**
   * Services it offers other formats' page halves (0426 step 6: format-pandoc's `format-pandoc.page`, which gives R
   * Markdown its Source view's look), each by a name under its component's id that its manifest
   * provides, its type published from its contract. Another format has one with its context's `service(name)`, naming
   * it in its manifest's `uses`. Given as offers since 4.1 (0468), `[offer(PANDOC_PAGE, page)]`; a map of names is taken
   * until format-kit's next planned major (0434 §2). @since 4.0 (no release carrying 4.0)
   */
  services?: readonly ServiceOffer[] | { readonly [name: string]: object };
  /**
   * Its look (0428 §5, 0426 H5): one stylesheet for everything it draws, its editor module's node views, its plugins'
   * decorations, its schema's `toDOM` and its shown view alike, put on the page while the format is in use and taken
   * away when it is not. Its classes are its own, prefixed by its id (`format-pandoc-citation`), each selector under one
   * of them (0426 §3).
   */
  styles?: string;
}

/**
 * A format, as a component gives it. The version of the contract it was written for is its manifest's (`requires`
 * `kuraa.format`, 0403). The host half gives the type (and a shown type's `service`, `/host`'s `defineFormat`); the page
 * half the type, what every surface may use (`FormatPage`) and its `editor` (prosemirror-kit's `defineFormat`) or `view`.
 */
export interface Format extends FormatPage {
  /** Its type: a document type (parsed, edited, merged) or a shown type (shown as it is). */
  type: FormatType;
  /** ProseMirror's editor module, for a document type, given in the page's half: prosemirror-kit's `FormatEditor`. */
  editor?: object;
  /** How it is shown, for a shown type: given in the page's half. */
  view?: FormatView;
  /** The host's service for a shown type (0428 §6), given in the host's half: `/host`'s `FormatService`. */
  service?: object;
}

/** A format, its type checked: it stamps nothing (0403), the manifest says its version. */
export function defineFormat<F extends Format>(format: F): F {
  return format;
}

/** Whether something a component gives is a format (defineFormat): a type with an id, and no id of its own (a feature's). */
export function isFormat(v: unknown): v is Format {
  const f = v as Partial<Format> | null;
  return !!f && typeof f === 'object' && !Array.isArray(f) && !('id' in f) && !!f.type && typeof f.type === 'object' && typeof (f.type as { id?: unknown }).id === 'string';
}

/**
 * What a format is made of, as the contract names it: the kernel's, given here so that a format needs only this
 * kit. A document type of lines whose round trip is exact (`createTextType`) is @kuraa-writer/text-type's (0245).
 */
export type {
  DocumentHeader, DocumentHeaderBlock, DocumentHeaderFields, DocumentLines, DocumentSemantics, DocumentTitle, DocumentType, FileIcon, FormatType,
  HeaderField, HeaderWords, MergeResult, MergeSide, NodeAttributes, ParsedDocument, Reference, ShownGlyph, ShownGlyphPage, ShownPage, ShownProperties, ShownText, ShownType, SourceMap,
} from '@kuraa-writer/kernel';
export type { Acknowledgment, AcknowledgmentGroup } from '@kuraa-writer/kernel/acknowledgments';

/**
 * The kernel's functions a format needs, by name (0423 Q9, 0428 §7): merging by words and lines, a document's
 * conflicts' markers, widths, word counts, the bibliography's paths, documents' ids and links, images' kinds, and a
 * path in the workspace from a document's link and back (`workspacePath`, `relativeTarget`: @since 4.0, 0426 step 6).
 */
export {
  bibliographyPaths, charWidth, countWords, diff3, displayWidth, DOC_SCHEME, documentIdOf, documentLinkOf, formerFieldName, hunksBy, interchangeOf, matches, matchesBy,
  COPIED_LINK, mergeWords, ORIGINAL, relativeTarget, WORKSPACE_BIBLIOGRAPHY, workspacePath,
} from '@kuraa-writer/kernel';
export { IMAGE_MIME, MAX_IMAGE_BYTES, MEDIA_MIME, mediaKind } from '@kuraa-writer/kernel/images';
/**
 * What a shown type's `clean` is given and answers (0108, 0630: an image's details removed by its format, not the
 * kernel): an image's kind by its bytes, the kinds of details, in the order they are listed. @since kuraa.format 4.6
 */
export { IMAGE_DETAILS, sniffImage, type CleanedImage, type CleanedType, type ImageDetail, type ImageType } from '@kuraa-writer/kernel/images';

/**
 * And what every editor of a document reads of it (0423 §7, Q9: the kernel through format-kit): places in a document and
 * in its text (`sourceMapOf`), its icon as its header says it (`documentIcon`, `iconValue`, `ICON_FIELD`, 0413), a
 * version's words to compare (`wordTokens`, with `matches`), and the name of a document with no title (`untitledName`).
 */
export { sourceMapOf, untitledName, wordTokens } from '@kuraa-writer/kernel';
export { documentIcon, iconValue, ICON_FIELD, type DocumentIcon } from '@kuraa-writer/kernel/icons';

// Block renderers (0196, step 12): a fenced block drawn by the component claiming its language.
/** The points this kit describes, each at its version (0403): `kuraa.format`, `kuraa.block`. */
export { POINTS, SERVED, versionParts, type PointVersion } from './points.js';
export { TRANSLATIONS } from './translate/index.js';
export { BLOCK_API_MINOR, BLOCK_API_VERSION, BLOCK_LANGUAGE, blockLanguage, defineBlockRenderer, drawingText, isBlockRenderer, type BlockDrawing, type BlockEditing, type BlockEditOptions, type BlockRenderer, type BlockRenderOptions } from './blocks.js';
