// The editor's points (0417 §1, 0418 §3, §7): what a component contributes to the editor of text documents, the
// surface every text format is edited in, and to the views of shown files (a PDF's). The editor's code is a component
// of its own, text-editor (0423), and its points are declared here, apart from it, so that a component contributes to
// them without depending on that component (0418 §3). Types and tokens only: no code of the editor's.
//
//   editor.plugins 1.5     what a component does in each open document: plugins, at-cursor, the margin, what it does
//                          with the selection (the text's right-click menu, 0791), its editor commands (1.1: isRemote;
//                          1.2: a margin mark's testid; 1.3: the margin told whether its pane is narrow; 1.4: the documents
//                          shown as one text with it; 1.5: that it marks the margin, its room kept)
//   editor.overTitle 1.1   a part of the band over a document's title, and what it offers in the row above it (1.1:
//                          several offers, and those that change nothing, 0530)
//   editor.underTitle 1.0  a part of the line under a document's title
//   editor.footer 1.0      a line at the foot of the open document's ⋯ menu
//   shown.places 1.1       what is drawn on places in a file shown as it is (a PDF's passages)
//
// And two services, which a page part asks for by its token (`ctx.service(EDITOR_EMBED)`, 0468, its manifest naming it):
//
//   editor.embed 1.3       an editor of the core's inside a contribution: a document's, live, or text that is no file
//                          (1.1: one of several shown as one text, and when it is open; 1.3: the document as a tab has it)
//   shown.view 1.1         a file shown as it is, by its format's view: a workspace's, or bytes from elsewhere; a
//                          layer of the component's over each of its pages (1.1, 0426 H9)
//
// A component contributes with `contribute(EDITOR_FOOTER, { … })`, and its manifest names the point it contributes to
// (`"uses": { "editor.footer": "1.0" }`); the host offers them as the core's, as it does `shell.` points. Each point's
// context gives only what is that point's own (0417 §3): the document a part is drawn for, the editor's view. What
// every contribution needs (notices, routes, the window) is the page part's own context, which a contribution closes
// over.
//
// `shown.places` is the views of shown files' (0418's table: format-pdf's and format-image's surfaces). Their frame
// (the places a view names, the layer over it) is still the client's, so their point is declared beside
// the editor's, under its own name, until format 4.0's record gives shown views a contract of their own.
import { contributionPoint, servicePoint } from '@kuraa-writer/feature-kit';
import type { OpenDocument, OpenDocumentFields, FeatureMenuEntry, FeatureMenuItem, FeatureState } from '@kuraa-writer/page-kit';
import type { FileIcon } from '@kuraa-writer/kernel';
import type { FilePlaces, FileSelection, PageLayer, WorkspaceFiles } from '@kuraa-writer/format-kit';
import type { FormatCommands } from '@kuraa-writer/prosemirror-kit';
import type { DocumentType, SourceMap } from '@kuraa-writer/kernel';
import type { Node, Schema } from 'prosemirror-model';
import type { Plugin, Transaction } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';

/**
 * The editor component's own points and service (0423 step 4), at their versions: provided by its manifest
 * (`@kuraa-writer/text-editor`'s `provides`), as a component's own points are, no longer the core's. `editor.footer`,
 * `shown.places` and `shown.view` are the core's still (feature-kit's `POINTS`), declared here until they are the shell's.
 */
export const POINTS = Object.freeze({
  // editor.plugins 1.4 (1115): the documents shown as one text with it (`EditorDocument.together`). 1.5 (1121): that a
  // component marks the margin (`EditorPlugins.marksMargin`).
  'editor.plugins': '1.6', // contribution point
  'editor.overTitle': '1.1', // contribution point
  'editor.underTitle': '1.0', // contribution point
  // editor.embed 1.1 (1115): the documents a view shows as one text (`EmbedOptions.together`), and when an editor is open
  // (`EmbeddedEditor.opened`). 1.2 (1116): an editor's command done in it (`EmbeddedEditor.run`). 1.3 (1155):
  // the document as a tab's surface gives it (`EmbeddedEditor.document`). 1.4 (1156): its formatting bar over the text,
  // where the view says (`EmbeddedEditor.bar`).
  'editor.embed': '1.4', // service point
} as const);

// ---------------------------------------------------------------------------------------------------------------
// editor.plugins

/** What a feature shows beside the cursor (`EditorParts.atCursor`): a few words, then what can be done. @since editor.plugins 1.0 */
export interface FeatureAtCursor {
  /** The place in the document it is beside. */
  pos: number;
  /** What it is, for those who cannot see it (its toolbar's label): 'Link'. */
  label: string;
  /** What it says, cut short where it is long: where the link goes. */
  text: string;
  /** Its words in full, when pointed at. */
  title?: string;
  /** What can be done there. */
  items: FeatureMenuItem[];
  testid?: string;
  /** Its words' test id. */
  textTestid?: string;
}

/** A mark in the margin, beside the line its place is on. The client keeps marks clear of each other. @since editor.plugins 1.0 */
export interface MarginItem {
  /** Stable while it stays, so it is drawn once. */
  key: string;
  /** Its place in the document. */
  pos: number;
  /** What it says: a few characters, or for a tag a short name. */
  label: string;
  /**
   * A mark drawn as line art in place of its label (0129): strokes in a 16×16
   * box, as a file's icon is, in its `color` (the text's where it has none). */
  icon?: FileIcon;
  /** What it says when pointed at. */
  title?: string;
  color?: string;
  /**
   * How it is drawn: a mark (a few characters: the default), or a tag (a short
   * name, as a code's, as wide as it needs up to the room beside the text, cut
   * short there, its title saying it in full). */
  kind?: 'mark' | 'tag';
  /** Drawn as pointed at: what it is about is pointed at in the text, say. */
  active?: boolean;
  /** Pointed at, and then no longer: to show what it is about. */
  hover?(on: boolean): void;
  /** Clicked: given the mark as drawn, to open something beside it. */
  run?(element: HTMLElement): void;
  /**
   * Its test id, in place of the editor's own (`feature-mark`, `feature-tag`): a mark unlike the others (0791: the
   * margin's ＋ to comment on the selection). @since editor.plugins 1.2
   */
  testid?: string;
}

/**
 * An open document, as a contribution to `editor.plugins` is given it: the live one, or a past version (read only).
 * @since editor.plugins 1.0
 */
export interface EditorDocument {
  path: string;
  type: DocumentType;
  schema: Schema;
  /**
   * A past version, or a document this person may not change: the document is shown, not changed. What is theirs to
   * say about it (their own annotations) they may, where `state` is given.
   */
  readOnly: boolean;
  /**
   * The live document's state for the contributing component (its room's), shared with everyone in it; null for a past
   * version, or where nothing you do here would be kept (you have no identity yet, or the room keeps none of yours).
   */
  state: FeatureState | null;
  /**
   * Everyone's own files beside the document by a suffix, with their text: as they are (for people with no device in
   * the room) or, for a past version, as they were then.
   */
  companions(suffix: string): Promise<{ person: string; text: string }[]>;
  /** Places in a document and in its text, for the document as it is in `doc` (with its text, from the type). */
  sourceMap(doc: Node): SourceMap;
  /** Ask the editor to draw again what it draws for the contribution (the margin, the selection's actions). */
  redraw(): void;
  /**
   * Follow a link from this document, by its address as written, as ⌘-click on it does: a component's, else the core's
   * (a web address, a file). Absent where nothing is followed from (a past version).
   */
  openLink?(href: string): void;
  /** What the document's format offers by name (⌘K's `editLink`, …), to be done in its editor: none for a past version. */
  format: FormatCommands;
  /**
   * Whether a transaction came from the room (someone else, the host, a merge, the disk) or from undo and redo, not
   * from this person's own edit here: what a plugin that keeps something (0586 §7: a shape's guard) lets through. Absent
   * for a past version, where nothing is edited. @since editor.plugins 1.1
   */
  isRemote?(tr: Transaction): boolean;
  /**
   * The documents shown as one text with this one, itself among them (0148: the Text view's), the same object for each
   * of them: what a component does over them all (find's bar, 1115). Absent for a document shown on its own.
   * @since editor.plugins 1.4
   */
  together?: DocumentsTogether;
}

/**
 * Documents shown one after another as one text by a component's view (0148), each in an editor of its own, made as it
 * is read: given with each editor (`EmbedOptions.together`), and by it to what works in it (`EditorDocument.together`).
 * Since editor.embed 1.1 and editor.plugins 1.4.
 */
export interface DocumentsTogether {
  /** Their paths, in the order shown, those with no editor yet among them. */
  paths(): string[];
  /**
   * A document's editor made, where it has none yet: whether it is open (`EmbeddedEditor.opened`). False where it is
   * not among them, or could not be opened.
   */
  open(path: string): Promise<boolean>;
  /**
   * The view's element for what goes over an editor's top right, in place of each editor's own: at the top of what the
   * view shows, however far it is scrolled, so that what is over one document stays as another is gone to.
   */
  over(): HTMLElement | null;
}

/**
 * The room beside the text, as the margin is drawn (`EditorParts.margin`).
 * @since editor.plugins 1.3
 */
export interface MarginRoom {
  /**
   * A narrow pane (480px or less: a phone's): the right margin is a mark's width, with no room for a tag's name; a
   * component draws marks there, saying what they are about when opened, in place of tags.
   */
  narrow: boolean;
}

/** What a contribution does in one open document. @since editor.plugins 1.0 */
export interface EditorParts {
  /** ProseMirror plugins: decorations, keys. After the format's, before the editor's generic ones. */
  plugins?(): Plugin[];
  /** Marks for the margin beside the text, each at a place in the document; given the room there (1.3). */
  margin?(view: EditorView, room?: MarginRoom): MarginItem[];
  /**
   * What can be done with the selected text, while there is a selection: in the text's right-click menu on a computer
   * (0791), in the bar at the editor's foot on a touch screen (0343).
   */
  selectionActions?(view: EditorView): FeatureMenuEntry[];
  /**
   * What can be done at a place in the text, with text selected or not (1134: the document split there): in the text's
   * right-click menu on a computer, after what is done with the selection, the cursor put there first.
   * @since editor.plugins 1.6
   */
  placeActions?(view: EditorView): FeatureMenuEntry[];
  /**
   * How this document does its component's `editor` commands (0091), by id: true if it did. Their keys are bound in the
   * editor, while it has the focus.
   */
  commands?: { [id: string]: (view: EditorView) => boolean };
  /**
   * What it shows beside the cursor (0250: the link the cursor is in), drawn by the editor under the line, or over it
   * where the selection's actions are under it; one at a time, the first contribution's to offer one. Asked as the
   * selection moves, only while the editor has the focus and the document may be changed.
   */
  atCursor?(view: EditorView): FeatureAtCursor | null;
  /** The document closed, or the component gone out of use. */
  destroy?(): void;
}

/** A contribution to `editor.plugins`: what it does in each open document, given the document. @since editor.plugins 1.0 */
export interface EditorPlugins {
  open(document: EditorDocument): EditorParts;
  /**
   * That it puts marks in the margin (`EditorParts.margin`): in a narrow pane, where there is no margin otherwise, every
   * document's text then leaves them their room, marked or not, so that no line is wrapped again as the first mark
   * comes or as the document opens. Absent, the room is made only while there is a mark. @since editor.plugins 1.5
   */
  marksMargin?: boolean;
}

/** `editor.plugins` 1.x, a contribution point: the editor's plugins: `contribute(EDITOR_PLUGINS, { open(document) { … } })`. @since editor.plugins 1.0 */
export const EDITOR_PLUGINS = contributionPoint<EditorPlugins>('editor.plugins', 1);

// ---------------------------------------------------------------------------------------------------------------
// editor.underTitle and editor.overTitle

/**
 * The document a part of the line under its title is drawn for (0375), and its header. @since editor.underTitle 1.0
 */
export interface TitleDocument {
  /** The document it is drawn for. */
  path(): string;
  /** Its live view, while it is ready. */
  view(): EditorView | null;
  /** Its header (0094), while it is ready; changing it is an edit everyone sees, undone as any. */
  header(): OpenDocumentFields | null;
  /** Whether the person may not change it here (what they set is not kept): show, do not offer to change. */
  readOnly(): boolean;
  /** Be told when it is edited, or whether it may be changed changes. Returns how to stop. */
  onDocument(fn: () => void): () => void;
}

/**
 * A part of the line under the open document's title (0375: a set's fields), where its format draws a title. The line
 * is the editor's: its parts side by side in the order components are listed, hidden while every part is empty. Not
 * part of the document. @since editor.underTitle 1.0
 */
export interface UnderTitlePart {
  /** Its id among its component's parts. */
  id: string;
  /** Whether it is drawn for this document; absent, for every one. Asked as the document is opened. */
  shows?(path: string): boolean;
  /** Draw it into `element`; returns how to take it down. Drawing nothing takes no room. */
  mount(element: HTMLElement, document: TitleDocument): () => void;
}

/** `editor.underTitle` 1.x, a contribution point: the line under the title: `contribute(EDITOR_UNDER_TITLE, { id, mount })`. @since editor.underTitle 1.0 */
export const EDITOR_UNDER_TITLE = contributionPoint<UnderTitlePart>('editor.underTitle', 1);

/**
 * A button a part of the band over the title offers in the row above the title (Add cover; Comment, 0530). @since
 * editor.overTitle 1.0 (`id`, `title` and `changes` since 1.1)
 */
export interface OverTitleOffer {
  /** What it says: 'Add cover'. */
  label: string;
  /** Done when it is clicked; given the button. */
  run(from: HTMLElement): void;
  /** Which of the part's offers it is, where it offers several (`offers`). @since editor.overTitle 1.1 */
  id?: string;
  /** What it does, said in full: its tooltip, and its name to a screen reader ('Comment on the document'). @since editor.overTitle 1.1 */
  title?: string;
  /**
   * Whether what it does changes the document (Add cover: its header); absent, it does. False for what is the
   * person's own about it, kept apart from it (a comment on it): offered where the document may not be changed too,
   * and after those that change it. @since editor.overTitle 1.1
   */
  changes?: boolean;
}

/**
 * What a part of the band over the title (0414) is given: what a part of the line under it is, the document's files,
 * and the row above the title to offer something in. @since editor.overTitle 1.0
 */
export interface OverTitleDocument extends TitleDocument {
  /** The workspace's files as the document reaches them (an image's address); null where there is no host to ask. */
  documentFiles(): WorkspaceFiles | null;
  /**
   * What the part offers in the row above the title, as a button beside Add icon (Add cover, while there is none), or
   * null for nothing; each call in place of the one before. Shown while the pointer is over the title's area or the row
   * has the focus; where the document may not be changed, only what does not change it (`changes: false`). `run` is
   * given the button.
   */
  offer(button: OverTitleOffer | null): void;
  /**
   * What the part offers there, several buttons in their order (0530: Comment and Code); none, nothing. In place of
   * what it offered before, by either. @since editor.overTitle 1.1
   */
  offers(buttons: readonly OverTitleOffer[]): void;
}

/**
 * A part of the band over the open document's title (0414: its header art), where its format draws a title: the whole
 * width of the editor, its parts one above another in the order components are listed, hidden while none draws
 * anything. Not part of the document. @since editor.overTitle 1.0
 */
export interface OverTitlePart {
  /** Its id among its component's parts. */
  id: string;
  /** Whether it is drawn for this document; absent, for every one. Asked as the document is opened. */
  shows?(path: string): boolean;
  /** Draw it into `element`; returns how to take it down. Drawing nothing takes no room. */
  mount(element: HTMLElement, document: OverTitleDocument): () => void;
}

/** `editor.overTitle` 1.x, a contribution point: the band over the title: `contribute(EDITOR_OVER_TITLE, { id, mount })`. @since editor.overTitle 1.0 */
export const EDITOR_OVER_TITLE = contributionPoint<OverTitlePart>('editor.overTitle', 1);

// ---------------------------------------------------------------------------------------------------------------
// editor.footer

/** The open document, as the foot of its ⋯ menu is made for it (0094). @since editor.footer 1.0 */
export interface FooterDocument {
  path: string;
  type: DocumentType;
  /** The Source view is shown, not the rich one. */
  source: boolean;
  /** Its live view, while it is ready (its words, counted as the menu opens). */
  view(): EditorView | null;
  /** Its header, while it is ready. */
  header(): OpenDocumentFields | null;
}

/**
 * A line at the foot of the open document's ⋯ menu, below when it was saved (0094: its word count). With `run`, it is
 * chosen as an item is (clicked, or Enter): the menu closes, then it runs. @since editor.footer 1.0
 */
export interface FooterLine {
  text: string;
  testid?: string;
  title?: string;
  run?(): void;
}

/** A contribution to `editor.footer`: its line, made as the menu opens; null for none. @since editor.footer 1.0 */
export interface EditorFooter {
  line(document: FooterDocument): FooterLine | null;
}

/** `editor.footer` 1.x, a contribution point: the document's foot: `contribute(EDITOR_FOOTER, { line(document) { … } })`. @since editor.footer 1.0 */
export const EDITOR_FOOTER = contributionPoint<EditorFooter>('editor.footer', 1);

// ---------------------------------------------------------------------------------------------------------------
// shown.places

/** A file shown as it is (0198: a PDF), open in a pane, with the places its view names in it (0202). @since shown.places 1.0 */
export interface ShownFile {
  path: string;
  /** Its shown type's id ('pdf'). */
  type: string;
  /** The places in it: its text, the passage selected, marks drawn over it. */
  places: FilePlaces;
  /** Everyone's own files beside it by a suffix, with their text, as they are (0082). */
  companions(suffix: string): Promise<{ person: string; text: string }[]>;
  /**
   * An element over the file, as large as what shows it, to draw in (a bar beside the selection, a box beside a mark):
   * positioned, its own pointer events off, so what is in it takes them only where something is drawn. Emptied when the
   * file is closed.
   */
  layer: HTMLElement;
}

/**
 * What a contribution does in a shown file, open (0215): what it offers for the passage selected, drawn by the view in
 * one bar above the selection with every contribution's, and how to stop. @since shown.places 1.0
 */
export interface ShownParts {
  selectionActions?(selection: FileSelection): FeatureMenuItem[];
  /**
   * Its entries for the file's ⋯ menu, in its group, made as the menu opens: what `shell.menus`'s `documentMenu` gives a
   * document's. @since shown.places 1.1
   */
  menu?(): FeatureMenuEntry[];
  /** The file closed, or the component gone out of use. */
  stop?(): void;
}

/** A contribution to `shown.places`: what it does in each shown file whose view names places. @since shown.places 1.0 */
export interface ShownPlaces {
  open(file: ShownFile): ShownParts;
}

/** `shown.places` 1.x, a contribution point: the places in shown files: `contribute(SHOWN_PLACES, { open(file) { … } })`. @since shown.places 1.0 */
export const SHOWN_PLACES = contributionPoint<ShownPlaces>('shown.places', 1);

// ---------------------------------------------------------------------------------------------------------------
// editor.embed

/**
 * The editor inside a contribution (0148, 0177; 0417 §3, in place of feature 4's `mountEditor` and `mountTextEditor`):
 * `ctx.service(EDITOR_EMBED)`, its manifest naming it (`"uses": { "editor.embed": "1.0" }`). Where the
 * page has no editor to give (a test's), its members throw. @since editor.embed 1.0
 */
export interface EditorEmbed {
  /**
   * A document's live editor, drawn in `element` (0148: several documents edited as one): the core's own, as the open
   * document has it (its room, its format's editor, the components' parts, who may change it), as tall as its text,
   * scrolled with whatever holds it. The document is one the workspace has, of a type that opens; it throws otherwise.
   * `compact` (0210: a document's notes, in the inspector): smaller, with no page margins and no title line.
   */
  document(element: HTMLElement, path: string, options?: EmbedOptions): EmbeddedEditor;
  /**
   * An editor of text that is not a workspace file (0177: a note in a reference library, edited in place): the type's
   * own editor module (`type`: a document type's id, 'pandoc-markdown'), with an undo of its own and no room, so one
   * person's, never co-edited live; the text is the component's to load and keep.
   */
  text(element: HTMLElement, options: TextEditorOptions): TextEditorHandle;
}

/** How a document's live editor is drawn in a component's element (`editor.embed`'s `document`). @since editor.embed 1.0 */
export interface EmbedOptions {
  /** It was renamed (to this path) or deleted (null): its room is closed. */
  onGone?(to: string | null): void;
  /** Smaller, with no page margins and no title line (0210: a document's notes, in a narrow column). */
  compact?: boolean;
  /** The documents the view shows as one text, this one among them (1115): one object for them all. @since editor.embed 1.1 */
  together?: DocumentsTogether;
}

/** What an editor of text that is not a file is given (`editor.embed`'s `text`, 0177). @since editor.embed 1.0 */
export interface TextEditorOptions {
  /** The document type whose editor it is ('pandoc-markdown'). */
  type: string;
  text: string;
  readOnly?: boolean;
  /**
   * Citing from reference libraries, as a document's editor does (`@`), where the text cites: the Library's contract's
   * `EditorReferences` (0428 §1: citing's types are its provider's), handed to the type's editor module as its
   * `CITING_SERVICE`. */
  references?: object;
  /** The text, as the type writes it, after each change. */
  onChange(text: string): void;
}

/** An editor of text that is not a file. @since editor.embed 1.0 */
export interface TextEditorHandle {
  /** The text as it is now, as the type writes it. */
  text(): string;
  /** Its text replaced (a merge come back): its undo begins again. */
  setText(text: string): void;
  setReadOnly(on: boolean): void;
  focus(): void;
  destroy(): void;
}

/** A document's editor drawn by a component (`editor.embed`'s `document`, 0148). @since editor.embed 1.0 */
export interface EmbeddedEditor {
  /** Its view, once the document is open; null until then (and after it is taken down). */
  view(): EditorView | null;
  /** The cursor put in it: at its start (its title, where it shows one) or its end. Once it is open, if it is not yet. */
  focus(at?: 'start' | 'end'): void;
  /**
   * Resolves once it is open and who may change it is known (its view's `editable`): true; false where it could not be
   * opened, or was taken down before (1115).
   * @since editor.embed 1.1
   */
  readonly opened: Promise<boolean>;
  /** An editor's command (a feature's, by its ids) done in it, as its keys do: whether it could be. @since editor.embed 1.2 */
  run(feature: string, id: string): boolean;
  /**
   * The document as a tab's surface gives it, once it is open: what a folder's view says is worked in
   * (`FolderTabFrame.worksIn`). Null until then, and after it is taken down. @since editor.embed 1.3
   */
  document?(): OpenDocument | null;
  /**
   * Its formatting bar over the text, on a computer, drawn in the view's element, or in none (null, as at first): of
   * several editors, the one worked in has it. Nothing is drawn where the person has the bar hidden, or may not change
   * the document. @since editor.embed 1.4
   */
  bar?(place: HTMLElement | null): void;
  /** Taken down: its room left, its element emptied. */
  destroy(): void;
}

/** `editor.embed` 1.x, a service point: the editor inside a contribution, asked for by its token: `ctx.service(EDITOR_EMBED)`. @since editor.embed 1.0 */
export const EDITOR_EMBED = servicePoint<EditorEmbed>('editor.embed', 1);

// ---------------------------------------------------------------------------------------------------------------
// shown.view

/**
 * A file to show (0417 §3): one of the workspace's, by its path; or bytes from elsewhere (a reference library's PDF),
 * with the name it is shown by, its kind known by its media type (`application/pdf`) where given, else by that name.
 * @since shown.view 1.0
 */
export type ShownSource = { path: string } | { bytes: Blob; name: string; mediaType?: string };

/**
 * A file shown as it is by its format's view (0198, 0417 §3: the PDF viewer without importing format-pdf's code):
 * `ctx.service(SHOWN_VIEW)`, its manifest naming it (`"uses": { "shown.view": "1.0" }`). Null where the page
 * shows no files (a test's). @since shown.view 1.0
 */
export interface ShownView {
  /** Whether a file of this path or name (or of this media type) is shown here: a view of its kind is on. */
  shows(name: string, mediaType?: string): boolean;
  /**
   * The file drawn into `element` by its kind's view, its view alone (no component's marks over it, nothing kept of
   * where it was left); returns how to take it down. Throws where no view on here shows its kind (`shows`). `places`:
   * told the places in it, once its view names them (a PDF's, once its text is read: 0202).
   */
  mount(element: HTMLElement, file: ShownSource, options?: ShownViewOptions): () => void;
}

/** What a file is shown with (`ShownView.mount`). @since shown.view 1.0 */
export interface ShownViewOptions {
  /** Told the places in it, once its view names them (a PDF's, once its text is read: 0202). */
  places?(places: FilePlaces): void;
  /**
   * A layer of the component's over each of its pages, where its view lays it out in pages (a PDF's): given each page as
   * it is drawn, and again as it is drawn anew (zoomed), with an element over it as large as it is drawn, its size in its
   * own units and its scale now, and its share of what is selected (0426 H9: a device's ink drawn over a PDF's pages,
   * drawn on there); what it returns is called as the page is drawn again, let go, or the file taken down. The element
   * takes no pointer itself: what is drawn in it takes it where it says so (`pointer-events`). @since shown.view 1.1
   */
  layer?(page: ShownPageLayer): (() => void) | void;
  /**
   * What can be done with a passage selected in it, where its view names places (1117: a library's PDF quoted): offered
   * where a workspace's file offers its features' (0794), in its right-click menu after Copy, and on a touch screen in a
   * bar at the foot of the element, which is to be a containing block (`position: relative`). @since shown.view 1.4
   */
  selectionActions?(selection: FileSelection, places: FilePlaces): FeatureMenuItem[];
}

/** A page of a file shown, as its layer is given it (`ShownViewOptions.layer`): format-kit's `PageLayer`. @since shown.view 1.1 */
export type ShownPageLayer = PageLayer;

/** `shown.view` 1.x, a service point: a file shown by its format, asked for by its token: `ctx.service(SHOWN_VIEW)`. @since shown.view 1.0 */
export const SHOWN_VIEW = servicePoint<ShownView>('shown.view', 1);
