// The window's primitives (0417 §3, 0418 §4): a menu, a popover, a dialog, a choice, and the questions the page asks,
// which a page half opens through `ctx.window` and the shell keeps. The shell gives focus to what opens and back when
// it closes, closes it on Escape, keeps one at a time, and draws it in its narrow form on a small screen; a menu and a
// choice are the System's pop-up menus where the device offers them (0369), the page's own menu otherwise. What is
// inside a popover or a dialog is the feature's, drawn into the element it is given, as any `mount` is.
//
// The point `kuraa.page.window` (0434 §5), apart from `kuraa.page`: each type here marked `@since kuraa.page.window 1.n`,
// so that `check` sees its use; the page gives `ctx.window` only to a part whose manifest names it.
import type { ImageToAdd } from '@kuraa-writer/format-kit';
import type { EditorView } from '@kuraa-writer/prosemirror-kit';
import type { Json } from '@kuraa-writer/feature-kit';

/**
 * Where something the window opens is put: under an element (a button's menu), at a point of the page (a right-click's,
 * in CSS pixels from its top left), or by a line of text (`left` at its start, below its `bottom`, else above its
 * `top`: a passage's).
 * @since kuraa.page.window 1.0
 */
export type WindowAnchor = HTMLElement | { x: number; y: number } | { left: number; top: number; bottom: number };

/**
 * An item of a menu the window opens (`ctx.window.menu`).
 * @since kuraa.page.window 1.0
 */
export interface WindowMenuItem {
  label: string;
  /** What it does, chosen: after the menu has closed and focus has gone back where it was. */
  run(): void;
  /** Checked or not (the colour in use): ✓ beside it; an item of every menu with one has the check's column. */
  checked?: boolean;
  /** Its keys, as key bindings write them ('Mod-Alt-m'): shown beside it, not bound. */
  keys?: string;
  /** Shown, but not to be chosen now. */
  disabled?: boolean;
  /** It deletes or undoes something: drawn as a warning. */
  danger?: boolean;
  /** A line before it: it starts a group of its own. */
  divided?: boolean;
  /**
   * A colour (CSS) shown as a dot before its words (a pen's colour), by the page's own menu; the System's shows its
   * words alone, so they say the colour too.
   */
  swatch?: string;
  /** What it says when pointed at (the page's own menu). */
  title?: string;
  testid?: string;
  /**
   * One of the system's own edits (0791: a text's right-click menu: Cut, Copy, Paste): where the System's menu draws
   * the menu, its own item, done by the system on what has the focus (`run` then not called); the page's own menu
   * draws it as any other and runs `run`.
   * @since kuraa.page.window 1.1
   */
  edit?: 'cut' | 'copy' | 'paste';
}

/**
 * One of the things `ctx.window.choose` offers: its words, and what choosing it gives.
 * @since kuraa.page.window 1.0
 */
export interface WindowChoice<T> {
  label: string;
  value: T;
  checked?: boolean;
  disabled?: boolean;
  danger?: boolean;
  divided?: boolean;
  swatch?: string;
  title?: string;
  testid?: string;
}

/**
 * How a popover or a dialog closed: by Escape (`escape`, focus given back where it was), by a press outside it
 * (`away`, focus left where that press put it), by another opened in its place (`replaced`), or by its own `close`
 * (`done`, focus given back).
 * @since kuraa.page.window 1.0
 */
export type WindowClosing = 'escape' | 'away' | 'replaced' | 'done';

/**
 * A popover or a dialog the window shows: closed by the shell (Escape, a press outside, another opened) or by `close`.
 * @since kuraa.page.window 1.0
 */
export interface WindowTransient {
  /** Its element: what `mount` drew into. */
  readonly element: HTMLElement;
  /** Closed now, as `how` (`done` where not said); nothing where it is already. */
  close(how?: WindowClosing): void;
  /** Placed again by its anchor (what it is beside moved): a popover's; nothing for a dialog. */
  move(): void;
  /** Whether it is open still. */
  open(): boolean;
  /** Told once it has closed, however, and how (after its `mount`'s stop, which is told at once). */
  readonly closed: Promise<WindowClosing>;
}

/**
 * What a popover or a dialog draws, into the element it is given, and how to stop: told how it closed, at once as it
 * closes (once it is off the page and focus is back where the shell gives it), before `closed` is told. The element
 * is the popover or the dialog's box itself: its contents are the feature's.
 * @since kuraa.page.window 1.0
 */
export type WindowMount = (element: HTMLElement, transient: WindowTransient) => ((how: WindowClosing) => void) | void;

/**
 * How a popover is shown (`ctx.window.popover`).
 * @since kuraa.page.window 1.0
 */
export interface PopoverOptions {
  /** What it is, said to a screen reader (its label). */
  label: string;
  testid?: string;
  /** Classes for its look (its feature styles them); the shell places it, and draws it as a sheet on a small screen. */
  className?: string;
  /** Its role: 'dialog' where not said; 'listbox' for a list it is (a list of choices that follows what is typed). */
  role?: string;
  /**
   * Whether it takes focus as it opens: true (where not said) gives it to what in it says `autofocus` (or
   * `data-autofocus`), else its first field or button, else the popover itself; false leaves focus where it is (a list
   * that follows typing in the document), except to what says `autofocus`.
   */
  focus?: boolean;
  /** Whether a press outside it leaves it open now (something typed in it not yet saved): asked at each press. */
  holding?(): boolean;
  /** An element whose presses are not outside it (the button or mark that opened it, which opens and closes it itself). */
  owner?(): Element | null;
  /** Its form on a small screen (0294's widths): a sheet at the window's foot (where not said), or a popover still. */
  narrow?: 'sheet' | 'popover';
}

/**
 * How a dialog is shown (`ctx.window.dialog`).
 * @since kuraa.page.window 1.0
 */
export interface DialogOptions {
  /** What it is, said to a screen reader (its label). */
  label: string;
  testid?: string;
  /** Classes for its box's look (its feature styles them). */
  className?: string;
  /** It asks before something happens: an alert dialog. */
  alert?: boolean;
  /** A press on the page around it closes it ('away'); false (where not said) leaves it to its own buttons and Escape. */
  away?: boolean;
}

/**
 * The window's primitives (0417 §3, 0418 §4), the shell's: what a page half opens over the page. One transient at a
 * time: a menu, a popover or a dialog opened closes the one before (`replaced`), but for a menu opened from inside
 * one, and the questions (`ask`, `confirm`, `chooseImages`), which come over whatever is open.
 * @since kuraa.page.window 1.0
 */
export interface FeatureWindow {
  /**
   * A menu at `at`: the System's pop-up menu where the device offers it (0369), else the page's own, drawn as the
   * core's menus are (kept on the screen, its items reached by the arrow keys or by typing). Its button pressed again
   * while it is open closes it. Resolves once it has closed, after the item chosen (if one was) has run.
   */
  menu(at: WindowAnchor, items: WindowMenuItem[]): Promise<void>;
  /** One of `items` chosen, from a menu as `menu` draws it (at `at`, else under what has focus): its value, or null. */
  choose<T>(items: WindowChoice<T>[], o?: { at?: WindowAnchor }): Promise<T | null>;
  /**
   * A popover by `at` (a function: placed by it again as the page scrolls or is resized, and on `move`; null, where it
   * cannot be said, leaves it where it is), drawn by `mount`. Closed by Escape, a press outside it (unless `holding`),
   * another opened, or its own `close`.
   */
  popover(at: WindowAnchor | (() => WindowAnchor | null), mount: WindowMount, o: PopoverOptions): WindowTransient;
  /** A modal dialog over the page, drawn by `mount`: the page behind it inert, Tab kept inside it, Escape closing it. */
  dialog(mount: WindowMount, o: DialogOptions): WindowTransient;
  /** Ask for a line of text, in the client's dialog: null if cancelled. */
  ask(message: string, value?: string, ok?: string): Promise<string | null>;
  /** Ask a yes/no question, in the client's dialog. */
  confirm(message: string, ok?: string, danger?: boolean): Promise<boolean>;
  /**
   * Ask how to add images (0108): each shown with how large it is as kept, the details it carries that are removed, a
   * smaller size to choose, and its description. The images to add as chosen, or null if cancelled.
   */
  chooseImages(images: ImageToAdd[]): Promise<ImageToAdd[] | null>;
  /**
   * A surface opened (0417 §2: a contribution to `shell.surfaces`, any feature's), by its id, with what to open it
   * with (its frame's `arg()`): in its place, closing the one before in its layer; told again (`onShown`) where it is
   * open already. One over an editor is opened over `o.editor`, else over the editor with focus, else the open
   * document's. Nothing where no surface in use has that id, or its narrow form is `hidden` and the window narrow.
   */
  open(surfaceId: string, arg?: Json, o?: {
    /** The editor it goes over (ProseMirror's view, so `kuraa.prosemirror`'s, 0434 §6). @since kuraa.prosemirror 1.2 */
    editor?: EditorView;
  }): void;
  /** A surface closed, by its id, where it is open (over every editor, in the over-editor layer). */
  close(surfaceId: string): void;
}
