// The client-side extension point for document formats.
//
// A format's core (schema, parser, serializer) is headless and runs on the host
// too. What a format does in the editor (typing cues, key bindings, commands,
// behaviour like keeping footnotes in order, its own node views) lives in a
// separate editor module, e.g. @kuraa-writer/format-pandoc/editor, which implements
// FormatEditor. The shell passes those modules to the client by type id, and
// the client calls them when it opens a document of that type.
//
// The client keeps only what is generic: the editor shell, code blocks and
// running chunks, plain chips, the source-file layout, where clicks go.
import type { FormatType } from '@kuraa-writer/kernel';
import { POINTS, versionParts } from './points.js';
import type { Schema } from 'prosemirror-model';
import type { Command, EditorState, Plugin, Transaction } from 'prosemirror-state';
import type { EditorView, NodeViewConstructor } from 'prosemirror-view';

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
   * document shows, opened to be seen whole and zoomed). Absent where there is nowhere to open it. @since 1.1
   */
  openFile?(path: string): void;
  /**
   * The spell checker, where the page can ask it (the desktop app's): for a
   * menu of the format's own, which takes the place of the one with spelling
   * suggestions (a table's). Absent in a browser, which does not say.
   */
  spelling?: Spelling;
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

export interface EditorContext {
  schema: Schema;
  /** A past version, shown read-only: contribute display only (no keys, no edits). */
  readOnly: boolean;
  /** Undo and redo for the shared document (they are the session's, not ProseMirror's history). */
  history: { undo: Command; redo: Command };
  /**
   * Whether a transaction came from someone else (or undo/redo) rather than this
   * user's own editing. Behaviour that tidies the document after an edit should
   * act only on the user's own edits, so two clients never make the same change.
   */
  isRemote(tr: Transaction): boolean;
  ui: EditorUi;
  /** The document's path in the workspace (`chapters/one.md`), where it has one. */
  path?: string;
  /** The workspace's files, as the document reaches them: absent where there is no host to ask. */
  files?: WorkspaceFiles;
  /** The reference libraries of the person typing (decision 0177): absent where there is no host to ask. */
  references?: EditorReferences;
  /**
   * The document's language as the editor has it (0274, step 3: its header's, or its words'), a BCP 47 tag; null where
   * it is not known. Asked each time it is wanted: it may change as the document is written. @since 2.3 (the format
   * contract)
   */
  language?(): string | null;
  /**
   * How the person typing wants their typing taken (Settings › You), asked each time: `smartPunctuation`, quotation
   * marks, apostrophes, dashes and the ellipsis made as they are typed (0274, step 4), where the format makes them.
   * Absent: as it would be by default, on. @since 2.3 (the format contract)
   */
  typing?(): { smartPunctuation: boolean };
  /**
   * The core's line under the title (0375: features' parts, a set's fields), where the editor draws the document's
   * title: put right below it, in whatever draws the title (moved there again when that is drawn anew), and left as
   * it is, its events not the editor's. Absent where there is none (a past version, a document inside another).
   * @since 3.1 (the format contract)
   */
  underTitle?: HTMLElement;
  /**
   * The core's row above the title (0413: the document's icon, and what components offer there, Add cover): put right
   * above the title, in whatever draws it (moved there again when that is drawn anew), and left as it is, its events
   * not the editor's. Absent where there is none. @since 3.3 (the format contract)
   */
  overTitle?: HTMLElement;
}

/**
 * What an item of a reference library dragged from a panel carries (0177, step 2): its address, under this type.
 * An editor that cites takes the drop where it lands, as `EditorReferences.onInsert` does at the cursor.
 */
export const REFERENCE_DRAG_TYPE = 'application/x-kuraa-reference';

/** An item of a reference library, as a picker shows it. */
export interface ReferenceMatch {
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
export interface EditorReferences {
  /** Items matching what was typed, less those `file` already holds; the source's name; why none, if none can be. */
  search(text: string, file: string | null): Promise<{ label: string; items: ReferenceMatch[]; reason?: string }>;
  /** Put an item in the bibliography: the key it has there (kept if it was there already), and that file. Rejects with words to show. */
  cite(id: string, file: string | null): Promise<{ key: string; file: string }>;
  /**
   * Be asked to cite an item where the cursor is (from a panel browsing a library, 0177 step 2): `insert` does it,
   * saying whether it did (rejecting with words to show if citing failed); `lastFocused` is when the editor last
   * had focus (ms; 0 never), so the one last written in is asked; `where`, its document and its cursor's place, kept
   * as it closes, so a citation asked for once it is open again (0179: from an item's page) goes where the cursor was
   * (`at`; `insert` says false where the document is not yet there to put it). `quote`, where the editor writes
   * quotations (0215), puts one there as `insert` puts a citation (@since 1.2). Returns how to stop. Absent where
   * nothing will ask (a component's own editor for a note).
   */
  onInsert?(insert: (id: string, at?: number) => Promise<boolean>, lastFocused: () => number, where?: { path: string | undefined; position(): number }, quote?: (q: Quotation, at?: number) => Promise<boolean>): () => void;
}

/**
 * Words quoted from a source, with what to cite them by (0215: a passage of a PDF, Quote): put where the cursor is,
 * as an editor that cites writes a quotation (Pandoc's Markdown: a short one in quotation marks, a long one a block
 * quote, each with its citation and locator). Cited by an item of a library (`id`, its entry put in the bibliography
 * as citing it from the Library does) or by an entry the workspace's bibliography has (`key`). @since 1.2
 */
export interface Quotation {
  /** The words, as read from the source: lines ended where the source's lines ended, paragraphs by a blank line. */
  text: string;
  /** Where in the source, as a citation's locator says it: 'p. 12'. */
  locator?: string;
  /** An item of a library, cited as `cite` cites it. */
  id?: string;
  /** An entry's key in the workspace's bibliography. */
  key?: string;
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
   * Keep an image in the workspace, in the `images/` folder next to the
   * document, under a safe name not yet taken. Resolves to its path relative to
   * the document (`images/plot.png`); rejects with a message to show.
   */
  uploadImage(file: Blob, name: string): Promise<string>;
  /** Who made a commit and when (an ISO date), for labels; null if it is not known. */
  commit(hash: string): Promise<{ author: string; date: string } | null>;
}

/**
 * Commands a format offers the client by name, for its menu and for links
 * elsewhere in the app (a file's conflict count opens it at the first conflict).
 * Each is an ordinary ProseMirror command, or makes one; a format offers those it has.
 */
export interface FormatCommands {
  /** Put a small table at the cursor. */
  insertTable?: Command;
  /** Move to the next conflict a merge kept in the document, wrapping round to the first. */
  nextConflict?: Command;
  /**
   * Put a file of the workspace in the document, by its path in the workspace, at `at` (else at the selection): an
   * image dragged from the file list and dropped on the text with ⌥ held is shown there (0209). The command; null for
   * a file the format puts nothing in for. A document dropped so is a link, the links component's (0182), not this.
   * @since 1.2
   */
  insertFile?(path: string, at?: number): Command | null;
  /**
   * Change the address of the link the cursor is in, or take the link away; with words selected, link them (asking for
   * the address): as the format's own key for it does (⌘K). The bubble beside a link (0250) offers it as Edit (0316).
   * @since 2.3 (the format contract)
   */
  editLink?: Command;
}

/**
 * A button of the formatting bar a touch screen shows above its keyboard (0315), where there are no keys to press and
 * typing markdown is slow: what the format's keys do, a finger's tap away. On a keyboard the bar is not shown (0008).
 * @since 2.4 (the format contract)
 */
export interface FormatBarItem {
  /** Its id among the format's (`bold`), for tests (`format-bar:bold`). */
  id: string;
  /** What it does, in words: its button's name to a screen reader, and its tooltip. */
  label: string;
  /** What the button shows: a few characters (`B`), or an icon on a 16 by 16 grid (thin strokes, as a file's). */
  glyph: string | { paths: string[] };
  /** The glyph's style, for a mark shown as itself: bold `B`, italic `I`. */
  style?: 'bold' | 'italic' | 'strike' | 'mono';
  /** What a tap does; asked without dispatch, whether it can be done here (the button dimmed where not). */
  run: Command;
  /** Whether what it makes is where the cursor is (bold text, a heading): the button shown pressed. */
  active?(state: EditorState): boolean;
  /** A line before it, between kinds of items. */
  divided?: boolean;
  /** Its keys, as key bindings write them (`Mod-b`): shown in its tooltip, so the bar teaches them. @since 3.2 */
  keys?: string;
  /**
   * Where the bar has room for a list to choose from (the bar over the text on a computer, 0396), what it may be made
   * instead of a tap's `run`: a text's style (Normal text, Heading 1, 2, …), each with what it does and whether it is
   * what is where the cursor is. A bar with no room for one (a touch screen's) taps `run`. @since 3.2
   */
  choices?: FormatBarChoice[];
}

/** One of a bar item's `choices` (0396): a text's style, say. @since 3.2 (the format contract) */
export interface FormatBarChoice {
  /** Its id among the item's (`h2`), for tests (`format-bar:style` chosen `h2`). */
  id: string;
  /** What it is, in words: `Heading 2`. */
  label: string;
  /** What choosing it does; asked without dispatch, whether it can be chosen here. */
  run: Command;
  /** Whether it is what is where the cursor is: the one shown chosen. */
  active?(state: EditorState): boolean;
  /** Its keys, as key bindings write them (`Mod-Alt-2`). */
  keys?: string;
}

export interface FormatEditor {
  /** What it is called where people turn it on or off (the Components panel): 'Markdown editing'. */
  label?: string;
  /** A sentence on what it does. */
  description?: string;
  /**
   * ProseMirror plugins for documents of this type: input rules, key bindings,
   * behaviour. They come before the client's generic ones (undo/redo and
   * ProseMirror's base keymap), so their key bindings win.
   */
  plugins?(ctx: EditorContext): Plugin[];
  /** Node views the format draws itself. They take precedence over the views its hints describe. */
  nodeViews?(ctx: EditorContext): Record<string, NodeViewConstructor>;
  /**
   * The document's header (YAML metadata at the top), if the format has one. The
   * client edits it in Document settings (`headerForm`); the format keeps it out of the page
   * (only the Source view shows it as text).
   */
  header?: HeaderSpec;
  /**
   * The form Document settings shows for the open document's header (0064; the client's, Pandoc's, until 0298),
   * drawn into `element`: the format reads and writes its own header. What it returns writes what was changed as the
   * window closes (`commit`: false keeps the window open), steps out of what Escape leaves (`escape`: true where it
   * did), and takes the form down. Without it, Document settings says the document has no settings of its own.
   * @since 2.3 (the format contract)
   */
  headerForm?(element: HTMLElement, ctx: HeaderFormContext): HeaderForm;
  /** Commands the client may offer by name (FormatCommands). */
  commands?(ctx: EditorContext): FormatCommands;
  /**
   * The formatting bar's buttons, in order (0315): shown on a touch screen above its keyboard while the text is edited,
   * and on a computer over the text, while the person has it shown (0396). Without it, the bar has the client's own
   * alone (undo, redo, the keyboard put away). @since 2.4 (the format contract)
   */
  bar?(ctx: EditorContext): FormatBarItem[];
  /**
   * What people can type and press in documents of this type, for the client's
   * Markdown and shortcuts sheet. Listed from the same data that makes the key
   * bindings, where that is practical, so the sheet says what the keys do.
   */
  help?: HelpItem[];
  /**
   * Languages the client highlights code in, by name (`bibtex`), beside its own: for files of this format, for code
   * blocks of every format naming them, and for anything else shown highlighted. Each is written as CodeMirror's stream
   * parsers are (`HighlightLanguage`), so it needs no CodeMirror of its own; a name the client already has is not
   * taken. Given whether or not the format's editing is on. @since 2.3 (the format contract)
   */
  languages?: Record<string, HighlightLanguage>;
  /**
   * How the Source view shows a document of this type (0298: Pandoc's Markdown for every format until then): its
   * language and look, as CodeMirror 6 extensions (an `Extension`), made with the page's CodeMirror, which the page
   * shares with components as it shares ProseMirror (`@codemirror/state`, `view`, `language`; `@lezer/common`, `lr`,
   * `highlight`).
   * Tokens are coloured by the client's highlighter, as everywhere. Without it, the source is plain text. Also how a
   * past version's source is shown. @since 2.3 (the format contract)
   */
  source?(): unknown;
}

/**
 * A language to highlight, as `@codemirror/language`'s StreamParser is written (its `token` reads from `stream` and
 * names what it read: 'keyword', 'string', 'comment', 'def', 'property', 'number', 'atom', 'operator', 'bracket', …,
 * or null). The client makes it a language with its own CodeMirror. @since 2.3 (the format contract)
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
 * One line of the Markdown and shortcuts sheet: one thing, with what to type for
 * it and the keys for it side by side (either, or both).
 */
export interface HelpItem {
  /** The heading it is listed under: 'Text', 'Paragraphs', 'Editing'. Lines with the same heading are listed together. */
  group: string;
  /** What it is, in a word or two: 'Bold', 'Block quote'. */
  does: string;
  /** What to type for it, shown as written: '# ', '**bold**'. */
  type?: string;
  /** Whether the typed cue takes effect with Enter (``` then Enter), shown after it. */
  enter?: boolean;
  /** The keys for it, as key bindings write them ('Mod-b', 'Mod-Alt-1'); the client shows them for the system. */
  keys?: string[];
  /** A word more, shown quietly after what it is: 'or paste or drop one'. */
  note?: string;
}

/**
 * Transactions that change the document's text on purpose rather than by typing
 * in the page (the Source view, Document settings) carry this meta, set to true,
 * so a format's guards (keeping its header out of reach of typing) let them through.
 */
export const DELIBERATE_EDIT = 'kuraa:deliberate-edit';

/** What a header form is given (`FormatEditor.headerForm`). @since 2.3 (the format contract) */
export interface HeaderFormContext {
  /** The document's path in the workspace. */
  path: string;
  /**
   * The document's live view, asked each time: none for a moment while the editor opens it again (a feature turned
   * on, its format's editing changed); the form stays as it is meanwhile, and what was changed in it is not lost.
   */
  view(): EditorView | null;
  /** Be told whenever the document changes, or its view is opened again. Returns how to stop. */
  onChange(fn: () => void): () => void;
  /** Fields components keep for themselves (0182: `kuraa-document-id`): not listed, and left as they are. */
  hidden: string[];
  ui: EditorUi;
}

/** A header form, as drawn (`FormatEditor.headerForm`). @since 2.3 (the format contract) */
export interface HeaderForm {
  /** Write what was changed, as the window closes: true to let it close, false to keep it open on what needs fixing. */
  commit(): Promise<boolean>;
  /** Escape: out of what it leaves (adding a field), if it was in it (true). */
  escape(): boolean;
  destroy(): void;
}

export interface HeaderSpec {
  /** The block that holds the header's YAML text. When present, it is the document's first block. */
  node: string;
  /**
   * The open document's header fields, as features read and set them (0094: `ctx.header` of a feature's document
   * menu), through its live view: set as one edit, the rest of the header as it was, by the format's own writer.
   * Without it, features are given none. @since 2.3 (the format contract)
   */
  fieldsOf?(view: EditorView): { get(key: string): unknown; set(fields: Record<string, unknown>): void };
  /** The fields the format knows, offered when adding one. Others can be added by name. */
  fields: HeaderField[];
  /** Fields every document has: always shown, first if missing, and never left empty or removed ('title'). */
  required?: string[];
}

/** A header field the format knows: how it is called, what it does, and how it is edited. */
export interface HeaderField {
  /** The YAML key: 'title', 'link-citations'. */
  key: string;
  /** What people see: 'Title', 'Link citations'. */
  label: string;
  /** What it does, in a sentence. */
  description?: string;
  /** Where it is listed among the fields to add: 'Title and authors', 'Citations', … */
  group: string;
  /**
   * How its value is edited. text: a line; paragraph: several lines; date: a
   * line, with today's date a click away; list: several lines of text; boolean:
   * on or off; number; yaml: the value as YAML (anything structured). A value
   * that does not fit (a list of authors with affiliations, say) is edited as YAML.
   */
  kind: 'text' | 'paragraph' | 'date' | 'list' | 'boolean' | 'number' | 'yaml';
  /** Usual values, suggested as people type (others are allowed). */
  choices?: string[];
  /** Its value when added. Without one: empty, or true for a boolean. */
  initial?: unknown;
}


/**
 * What a shown type does in the client (0198): draws a file shown as it is (a
 * PDF), never edited. The format's view module (`@kuraa-writer/format-pdf/view`)
 * implements it; the shell passes view modules to the client by type id, as it
 * passes editor modules. Framework-free: the client gives an element, the view
 * draws into it, and what `mount` returns takes it down.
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
   * For a shown type the host has a service for (0219: office documents, edited by LibreOffice there): a request to
   * the service's routes, /api/formats/<type>/<path>, as the person looking (what it commits is credited to them).
   * Resolves with the host's answer whatever its status, for the view to say what went wrong; rejects only where the
   * host cannot be reached, or `signal` stopped it.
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
   * keeps none. JSON, the view's own shape: one it does not know is passed over. @since 1.2
   */
  place?: unknown;
  /** Say where it is now, as JSON (as it is scrolled, zoomed), to be given back as `place`. Kept with its tab, in this browser. @since 1.2 */
  keep?(place: unknown): void;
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
  /** Where a mark is on the screen, while it is drawn (0214: a comment opened from a list, its card put beside it); else null. @since 1.2 */
  markRect?(layer: string, id: string): DOMRect | null;
  /**
   * How the page a place is on is numbered in the file, where it says (a PDF's page labels: 'xii', '12'), for a
   * citation's locator (0215); null where it says nothing, and the page's place in the file is all there is. @since 1.2
   */
  pageLabel?(offset: number): string | null;
  /**
   * What of the file is read aloud (0254), where its view can say: its prose as text to say (a PDF's less its
   * running heads, footnotes, captions, equations and references; each block ending in a line break), and where
   * each stretch of it is in the file's text: speech [s, s + n) from [from, to), copied text where `to - from === n`.
   * @since 2.2
   */
  speech?(): Promise<{ text: string; runs: { s: number; n: number; from: number; to: number }[] }>;
  /** Be told of a click on the file's text that selected nothing, with where in the text it was (0254). Returns how to stop. @since 2.2 */
  onPoint?(fn: (offset: number) => void): () => void;
}

/** A passage selected in a file shown as it is, by its offsets in its text, and where it is on the screen. */
export interface FileSelection {
  from: number;
  to: number;
  rect: DOMRect;
}

/** A passage marked over a file shown as it is: its id (its layer's to give), offsets, and how it looks. */
export interface PassageMark {
  id: string;
  from: number;
  to: number;
  /** #rrggbb. */
  color: string;
  /** A highlight, or a comment's passage (underlined too, something to open). */
  kind?: 'highlight' | 'comment';
  /** Said when the pointer rests on it. */
  title?: string;
}

// ── A format as one component (0196, step 7) ─────────────────────────────────────────────────────────────────────
//
// A format from a package is its type and, for the page, what it does there (an editor module for a document type, a
// view module for a shown type), made with defineFormat. Its package's host module gives the host its formats, and
// its client module the page its own (each `defineFormat(...)`, or a list of them): the same type on both sides,
// with the editor or view only where the page loads it. Its id is its publisher's (`acme.asciidoc`), as any
// component's (0196, step 2).

/**
 * The format contract's version (0196): major and minor, as the feature contract's. A format written for 2.n
 * (its manifest's `requires` `kuraa.format`, 0403) is refused where the minor is older, and one written for another major always.
 * 2 since 0245: the type of lines (`createTextType`) is no longer given here, but by @kuraa-writer/text-type. 3 since 0331:
 * the drawing checker (`@kuraa-writer/editor-kit/drawing`) is no longer given here, but kept by the core, so that no format
 * installs what it needs. Members marked `@since 1.n` and `2.n` are all there in 3.0; what is added now says
 * `@since 3.n`.
 */
export const FORMAT_API_VERSION = versionParts(POINTS['kuraa.format']).major;
/**
 * The format contract's minor version (FORMAT_API_VERSION is its major). 3.0 (0331): what 2.4 had, but the drawing
 * checker. Before it, 2.1: a shown type's `glyphs` (0251); 2.2: a view's places' `speech()` and `onPoint` (0254); 2.3:
 * what a format says of itself (0298: `defaultNew`, …), and `FormatCommands.editLink` (0316); 2.4: the formatting
 * bar's buttons (0315: `bar`). 3.1: the core's line under the title, `EditorContext.underTitle` (0375). 3.2: the bar's
 * buttons' keys and a list to choose from (0396: `FormatBarItem.keys`, `choices`), for the bar over the text. 3.3: the core's row above the title,
 * `EditorContext.overTitle` (0413).
 */
export const FORMAT_API_MINOR = versionParts(POINTS['kuraa.format']).minor;

/** A format, as a component gives it. The version of the contract it was written for is its manifest's (`requires` `kuraa.format`, 0403). */
export interface Format {
  /** Its type: a document type (parsed, edited, merged) or a shown type (shown as it is). */
  type: FormatType;
  /** What it does in the editor, for a document type: given in the page's half. */
  editor?: FormatEditor;
  /** How it is shown, for a shown type: given in the page's half. */
  view?: FormatView;
}

/** A format, its type checked: it stamps nothing (0403), the manifest says its version. */
export function defineFormat(format: Format): Format {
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
  Acknowledgment, AcknowledgmentGroup, DocumentHeaderFields, DocumentTitle, DocumentType, EditorContribution, FileIcon, FormatType, LayoutHint, MergeResult,
  MergeSide, NodeViewHint, ParsedDocument, Reference, ShownPage, ShownType, SourceMap,
} from '@kuraa-writer/kernel';

// Block renderers (0196, step 12): a fenced block drawn by the component claiming its language.
/** The points this kit describes, each at its version (0403): `kuraa.format`, `kuraa.block`. */
export { POINTS, versionParts, type PointVersion } from './points.js';
export { BLOCK_API_MINOR, BLOCK_API_VERSION, BLOCK_LANGUAGE, blockLanguage, defineBlockRenderer, drawingText, isBlockRenderer, type BlockDrawing, type BlockRenderer, type BlockRenderOptions } from './blocks.js';
