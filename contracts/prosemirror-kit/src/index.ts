// ProseMirror's editor module (0428 §1, §7): what a document type does in the one editor of text documents, the page's,
// on `prosemirror-state` and `prosemirror-view` (typing cues, key bindings, commands, behaviour like keeping footnotes
// in order, its own node views, the look of the editor's views of its nodes). The type's meaning (its schema, what its
// nodes mean, its header) is @kuraa-writer/format-kit's, read by every engine; the title, the rows over and under it,
// the header kept out of the page and the open document's header are the editor's, made from the type's `header` (0428
// §2).
//
// A kit of its own since 0434 §6 (format-kit's `/prosemirror` until then), its point `kuraa.prosemirror` 1.0, so that a
// ProseMirror major is a major of this kit alone, not of every format's.
//
// A format's page half gives its module (`defineFormat({ type, editor })`, made here); the shell passes the modules to
// the editor by type id, and the editor calls them when it opens a document of that type.
import type { Attrs, Node as PMNode, NodeType, Schema } from 'prosemirror-model';
import type { Command, EditorState, Plugin, Transaction } from 'prosemirror-state';
import type { EditorView as PMEditorView, NodeViewConstructor } from 'prosemirror-view';
import type { EditorUi, Format, ServiceToken, WorkspaceFiles } from '@kuraa-writer/format-kit';
/** The points this kit describes, each at its version (0434): `kuraa.prosemirror`. */
export { POINTS, SERVED } from './points.js';
export { TRANSLATIONS } from './translate/index.js';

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
  /**
   * The room's presence (0882): what this editor tells the document's other editors in passing, and what they tell
   * it. Absent for a past version, and on a page before it.
   * @since kuraa.prosemirror 1.7
   */
  presence?: RoomPresence;
  /**
   * The document's language as the editor has it (0274, step 3: its header's, or its words'), a BCP 47 tag; null where
   * it is not known. Asked each time it is wanted: it may change as the document is written.
   */
  language?(): string | null;
  /**
   * How the person typing wants their typing taken (Settings › You), asked each time: `smartPunctuation`, quotation
   * marks, apostrophes, dashes and the ellipsis made as they are typed (0274, step 4), where the format makes them.
   * Absent: as it would be by default, on.
   */
  typing?(): { smartPunctuation: boolean };
  /**
   * What a block of code can be here, by the name of its language, in lower case (1134: offered as a fence is typed):
   * those drawn as pictures (`mermaid`), those highlighted, and whether code in one runs here. Asked each time: what is
   * in use may change.
   * @since kuraa.prosemirror 1.11
   */
  codeKinds?(): { drawn: readonly string[]; highlighted: readonly string[]; runs(language: string): boolean };
  /**
   * A service by name (0428 §1), as a feature's part asks one: one the format's manifest names in `uses`, where
   * something in use offers it; null where none does, or the manifest names none. Citing (the Library's contract's
   * `CITING_SERVICE`, its `EditorReferences`: what @ searches and puts in the bibliography) is the editor's to hand on,
   * from the provider the workspace has chosen (0417 §7), and absent where nothing cites (a component's own editor of
   * a note gives its own). Asked each time: what is in use may change. By its point's token (0468),
   * `ctx.service(CITING_SERVICE)`, which gives the service's type; by name until prosemirror-kit's next planned major.
   */
  service<T extends object>(point: ServiceToken<T>): T | null;
  /** @deprecated Since 0468: by its point's token. */
  service<T = unknown>(name: string): T | null;
  /**
   * The contributions of the components in use to one of the format's own contribution points (0906), as its manifest
   * provides it (format-pandoc's `format-pandoc.callouts`, the callout kinds components add): a format runs no part of
   * its own to gather them, so the page gathers them and the editor hands them on. Each with the component it is from;
   * what it is is as given, for the format to check. Asked each time they are wanted: what is in use may change. Absent
   * where the editor hands none on (before 1.8): none.
   * @since kuraa.prosemirror 1.8
   */
  contributions?<T>(point: ContributionToken<T>): readonly FormatContribution<T>[];
}

/**
 * A contribution point's token (0468), by its shape: feature-kit's `ContributionPoint`, which a format's contract makes
 * for itself (format-pandoc's `CALLOUT_KINDS`), as prosemirror-kit names no feature kit.
 * @since kuraa.prosemirror 1.8
 */
export interface ContributionToken<T = unknown> {
  readonly id: string;
  readonly version: number;
  /** Never set: it carries the contributions' type. */
  readonly contribution?: T;
}

/** A contribution to a point, as `EditorContext.contributions` gives it: the component it is from, and what. @since kuraa.prosemirror 1.8 */
export interface FormatContribution<T> {
  readonly from: string;
  readonly value: T;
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
   */
  insertFile?(path: string, at?: number): Command | null;
  /**
   * Change the address of the link the cursor is in, or take the link away; with words selected, link them (asking for
   * the address): as the format's own key for it does (⌘K). The bubble beside a link (0250) offers it as Edit (0316).
   */
  editLink?: Command;
}

/**
 * One of a format's commands as the app's menus list it (`FormatEditor.menu`, 1000 M3).
 * @since kuraa.prosemirror 1.9
 */
export interface FormatMenuCommand {
  /** Its name among what the module's `commands` gives ('insertTable'). */
  id: string;
  /** What it is called in menus: 'Insert a table'. */
  label: string;
  /** Its keys, as the module's key bindings bind them ('Mod-Alt-t'): shown beside it, as the person changed them. */
  keys?: string;
  /**
   * When it is offered: where the document may be changed (`editing`, the default); always, as going somewhere in it
   * is (`always`); while the document keeps conflicts a merge left (`conflicts`), which the bar saying how many over
   * the document does too.
   */
  when?: 'editing' | 'always' | 'conflicts';
}

/**
 * An icon as Lucide gives it (the `lucide` package's `IconNode`): its elements, each a tag and its attributes, on a 24
 * by 24 grid, stroked. @since kuraa.prosemirror 1.1
 */
export type IconNode = readonly (readonly [tag: string, attrs: Readonly<Record<string, string | number | undefined>>])[];

/**
 * A button of the formatting bar a touch screen shows above its keyboard (0315), where there are no keys to press and
 * typing markdown is slow: what the format's keys do, a finger's tap away. On a keyboard the bar is not shown (0008).
 */
export interface FormatBarItem {
  /** Its id among the format's (`bold`), for tests (`format-bar:bold`). */
  id: string;
  /** What it does, in words: its button's name to a screen reader, and its tooltip. */
  label: string;
  /**
   * What the button shows: a few characters (`B`); an icon on a 16 by 16 grid (thin strokes, as a file's); or one of
   * Lucide's, on its 24 by 24 grid, as the `lucide` package gives it (`{ icon: ListOrdered }`, @since kuraa.prosemirror
   * 1.1).
   */
  glyph: string | { paths: string[] } | { icon: IconNode };
  /** The glyph's style, for a mark shown as itself: bold `B`, italic `I`. */
  style?: 'bold' | 'italic' | 'strike' | 'mono';
  /** What a tap does; asked without dispatch, whether it can be done here (the button dimmed where not). */
  run: Command;
  /** Whether what it makes is where the cursor is (bold text, a heading): the button shown pressed. */
  active?(state: EditorState): boolean;
  /** A line before it, between kinds of items. */
  divided?: boolean;
  /** Its keys, as key bindings write them (`Mod-b`): shown in its tooltip, so the bar teaches them. */
  keys?: string;
  /**
   * Where the bar has room for a list to choose from (the bar over the text on a computer, 0396), what it may be made
   * instead of a tap's `run`: a text's style (Normal text, Heading 1, 2, …), each with what it does and whether it is
   * what is where the cursor is. A bar with no room for one (a touch screen's) taps `run`.
   */
  choices?: FormatBarChoice[];
}

/** One of a bar item's `choices` (0396): a text's style, say. */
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

/**
 * How the editor's own node views draw one of a format's nodes (0428 §1, §3: the look of 0002's hints; what they meant,
 * a block's language and its run, is the type's `semantics.code`), as data: a block of code, edited as text in the
 * page's CodeMirror, highlighted, run where the type's `semantics.code` says it runs; or a chip, a node shown as one of
 * its attributes' value.
 */
export type NodeLook =
  | {
      kind: 'code';
      /** The language it is highlighted in where no attribute says (`latex` for display maths). */
      language?: string;
      /** The attribute its info string is in (`info`): its language read from it for highlighting, and edited above it. */
      languageAttr?: string;
      /**
       * A line above it: the attribute it edits (`header`, or none: `''`), and what is shown around it (`{` … `}`); what
       * its field says while empty (`placeholder`, @since kuraa.prosemirror 1.4).
       */
      header?: { attr: string; prefix?: string; suffix?: string; placeholder?: string };
      /** Wrap long lines (the default), or keep each line on one line and scroll sideways. */
      wrap?: boolean;
      /**
       * Typeset as what its text is written in (`tex`: TeX math, as Pandoc and Quarto read `$$ … $$`), its text shown to
       * be changed while the block is clicked or moved into, and where it cannot be typeset (0495).
       * @since kuraa.prosemirror 1.3
       */
      typeset?: 'tex';
    }
  | {
      kind: 'atom'; attr: string; className?: string; display?: 'inline' | 'block';
      /** Shown around the value, e.g. `$` … `$` for inline math. */
      prefix?: string;
      suffix?: string;
      /**
       * Typeset its value as what it is written in (`tex`: TeX math), shown as the chip where it cannot be (0495); as
       * display math where `displayAttr` is true. @since kuraa.prosemirror 1.3
       */
      typeset?: 'tex';
      /** The attribute that says the math is display math (`display`), where `typeset`. @since kuraa.prosemirror 1.3 */
      displayAttr?: string;
    };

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
  /** Node views the format draws itself. They take precedence over the editor's own, drawn as `views` says. */
  nodeViews?(ctx: EditorContext): Record<string, NodeViewConstructor>;
  /** How the editor's own node views draw its nodes, by node name: its code blocks and chips (`NodeLook`). */
  views?: Record<string, NodeLook>;
  /**
   * TeX a document defines outside its math, for the math the editor typesets (0495): Pandoc's `header-includes`
   * (`\newcommand{\R}{\mathbb{R}}`). Definitions in the math itself are read by the editor. @since kuraa.prosemirror 1.3
   */
  texDefinitions?(doc: PMNode): string;
  /**
   * The block that runs code in a language, where the format has one (0510): R Markdown's chunk for `r` (```{r}). A
   * plain block shown in that language, where the language runs, is offered to be made one. Null where none runs it.
   * @since kuraa.prosemirror 1.5
   */
  chunkFor?(language: string, schema: Schema): { type: NodeType; attrs: Attrs } | null;
  /** Commands the client may offer by name (FormatCommands); and those `menu` names, by their ids. */
  commands?(ctx: EditorContext): FormatCommands;
  /**
   * Its commands as the app's menus list them (1000 M3): in the menu bar's Document, in Go to file (after `>`) and on the
   * shortcuts sheet, while a document of the format is open in its rich view with this module on. Each done by name, as
   * `commands` gives it; the core names none of them.
   * @since kuraa.prosemirror 1.9
   */
  menu?: FormatMenuCommand[];
  /**
   * The formatting bar's buttons, in order (0315): shown on a touch screen above its keyboard while the text is edited,
   * and on a computer over the text, while the person has it shown (0396). Without it, the bar has the client's own
   * alone (undo, redo, the keyboard put away).
   */
  bar?(ctx: EditorContext): FormatBarItem[];
  /**
   * What people can type and press in documents of this type, for the client's
   * Markdown and shortcuts sheet. Listed from the same data that makes the key
   * bindings, where that is practical, so the sheet says what the keys do.
   */
  help?: HelpItem[];
}

/**
 * One line of the Markdown and shortcuts sheet: one thing, with what to type for
 * it and the keys for it side by side (either, or both). The shell's `shell.menus`
 * has its own of the same shape (page-kit's `HelpItem`), so that it names nothing
 * of this kit's.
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
 * in the page (the Source view, Document settings, the title typed) carry this
 * meta, set to true, so the editor's guard (keeping the header out of reach of
 * typing) lets them through.
 */
export const DELIBERATE_EDIT = 'kuraa:deliberate-edit';

/**
 * Transactions that are an undo step of their own carry this meta, set to true: never merged with the edits just
 * before or after them, as edits close together are (typing). For an edit that lands when something it waited for
 * answers (an image once it is uploaded, a cover once one is found) and so may land beside another, which one ⌘Z
 * would otherwise take back with it; and for a header's field set by a feature (Add cover, Add icon).
 * @since kuraa.prosemirror 1.6
 */
export const UNDO_STEP = 'kuraa:undo-step';

/**
 * Transactions for an edit made with something outside the text (a document joined to this one: its text added here, its
 * file deleted) carry this meta, an `UndoneWith`: an undo step of their own, as those with `UNDO_STEP` are, and what was
 * done beside them is undone and done again with them.
 * @since kuraa.prosemirror 1.10
 */
export const UNDO_WITH = 'kuraa:undo-with';

/**
 * What is undone with an edit (`UNDO_WITH`), and done again with it: each called once the text's own is, and saying
 * itself what fails.
 * @since kuraa.prosemirror 1.10
 */
export interface UndoneWith {
  undo(): void;
  redo(): void;
}

/** A format's page half, its editor module ProseMirror's. */
export interface EditorFormat extends Format {
  editor?: FormatEditor;
}

/** A format's page half, its type and editor module checked: it stamps nothing (0403), the manifest says its version. */
export function defineFormat<F extends EditorFormat>(format: F): F {
  return format;
}

// ── The ProseMirror shapes the page gives (0434 §6, with `kuraa.page`'s split): page-kit names ProseMirror's types only
// through these, so that ProseMirror is in no kit but this one (and format-kit's `prosemirror-model`, a document type's
// schema), and a ProseMirror major majors `kuraa.prosemirror` alone. The page's members that carry them (the window's
// `overEditor` and `open`'s `editor`, a room's `prosemirror`, the formats' `editor`) are marked `@since
// kuraa.prosemirror 1.2` where they are declared, in page-kit.

/**
 * ProseMirror's view of a document, as the page gives an editor's (the window's layer over an editor, the open
 * document's, a surface's): `prosemirror-view`'s `EditorView`, by this kit's name.
 * @since kuraa.prosemirror 1.2
 */
export type EditorView = PMEditorView;

/**
 * ProseMirror's binding to a document's room (page-kit's `kuraa.rooms`: `room.prosemirror({ schema })`), the core's one
 * copy of y-prosemirror.
 * @since kuraa.prosemirror 1.2
 */
export interface ProseMirrorRoom {
  /** The binding, the others' cursors, undo: first among a view's plugins. Made anew each time asked. */
  plugins(): Plugin[];
  /** Undo and redo of this person's own edits in the room. */
  undo: Command;
  redo: Command;
  /**
   * Whether a transaction came from the room (another client, the host) or from undo and redo, rather than this
   * person's own editing: a plugin tidying after an edit acts only on this person's, so two clients never make the same
   * change at once.
   */
  isRemote(tr: Transaction): boolean;
  /** The room's content now, as a document of this schema. */
  snapshot(): PMNode;
  /**
   * What this page tells the room's other editors in passing, and what they tell it (0882: an image's size, so that
   * a device the file has not reached yet shows a frame of its shape). Absent on a page before it.
   * @since kuraa.prosemirror 1.7
   */
  presence?: RoomPresence;
}

/**
 * The presence field by which a page tells the files it put in the document (1149): their paths in the workspace, a
 * list. The text, and a link to one, reach the others before the file does; told, a link followed says it is on its way.
 * @since kuraa.prosemirror 1.12
 */
export const FILES_TOLD = 'files';

/**
 * The attribute by which a node's element says which workspace file it is of (1150: a picture's), by its path in the
 * workspace: dragged out of the page into another app, where the app around it can, it goes there as that file. Within
 * the page its drag is the editor's own, as without it.
 * @since kuraa.prosemirror 1.13
 */
export const DRAGGED_FILE = 'data-dragged-file';

/**
 * The room's presence (y-protocols' awareness, as cursors and typing are told: 0436): ephemeral, each page's word gone
 * with the page. A field's value should be small and plain (JSON).
 * @since kuraa.prosemirror 1.7
 */
export interface RoomPresence {
  /** Say this page's value of a field, in place of what it said before. */
  tell(field: string, value: unknown): void;
  /** What every editor of the room, this page's included, says of a field now: those that say something. */
  told(field: string): unknown[];
  /** Told as any editor's word changes. What it returns stops the telling. */
  onTold(listener: () => void): () => void;
}
