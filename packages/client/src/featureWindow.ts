// The window's primitives (0417 §3, 0418 §4): what a page half opens over the page through `ctx.window`, kept by the
// shell. A menu is the core's own (ContextMenu.vue, through the menu App.vue draws), which is the System's pop-up menu
// where a feature draws the page's menus that way (0369); a choice is a menu that answers. A popover and a dialog are
// plain DOM, as ask.ts's questions are, so that a feature drawing with the DOM alone, or with Vue in its element, uses
// them alike.
//
// What the shell keeps for all of them: focus given to what opens and back where it was as it closes (unless a press
// elsewhere put it there), Escape closing it, one at a time (another opened closes the one before, but for a menu
// opened from inside a popover or a dialog), and a popover's narrow form, a sheet at the window's foot, on a phone's
// width (0294).
import type { DialogOptions, PopoverOptions, WindowAnchor, WindowChoice, WindowClosing, WindowMenuItem, WindowMount, WindowTransient } from '@kuraa-writer/page-kit';
import type { ImageToAdd } from '@kuraa-writer/format-kit';
import { placeBy, type Placed } from '@kuraa-writer/feature-ui';
import type { ContextItem } from './ContextMenu.vue';
import { focusables, focusBack, focusPlace, openModal } from './focus.js';
import { COMPACT_QUERY } from './navColumn.js';
import { sheetSwipe } from './sheetSwipe.js';
import type { ShellWindow } from './features.js';

/** What the window's primitives are drawn with: the app's own menu and questions. */
export interface FeatureWindowOptions {
  /**
   * The core's menu at a point, with these items (ContextMenu.vue, drawn by the System's where a feature draws menus
   * so); `closed` told once it has closed, however (`outside`, the press elsewhere that closed it), after an item
   * chosen has run.
   */
  menu(at: { x: number; y: number }, items: ContextItem[], closed: (outside?: Event) => void): void;
  /** The core's menu closed, if one is open. */
  closeMenu(): void;
  ask(message: string, value?: string, ok?: string): Promise<string | null>;
  confirm(message: string, ok?: string, danger?: boolean): Promise<boolean>;
  chooseImages(images: ImageToAdd[]): Promise<ImageToAdd[] | null>;
  /** What a sheet's handle is called, to a screen reader: its press closes the sheet. */
  closeLabel?: string;
  /** Whether the window is a phone's width (0294), where a popover is a sheet; as COMPACT_QUERY says, where not given. */
  narrow?(): boolean;
}

/** A point to open a menu at: under an element's left edge, at a point, or below a line of text. */
export function pointOf(at: WindowAnchor): { x: number; y: number } {
  if (isElement(at)) {
    const box = at.getBoundingClientRect();
    return { x: box.left, y: box.bottom + 4 };
  }
  return 'x' in at ? at : { x: at.left, y: at.bottom };
}

const isElement = (at: unknown): at is HTMLElement => typeof HTMLElement !== 'undefined' && at instanceof HTMLElement;

/** A transient the window shows, as the shell keeps it. */
interface Shown {
  element: HTMLElement;
  close(how: WindowClosing): void;
}

/**
 * The window's primitives, for every page half (they are the same for all: one transient at a time among them, and
 * among them and the surfaces of the dialog layer, 0417 §2, which close them as they open).
 */
export function featureWindow(o: FeatureWindowOptions): ShellWindow {
  const narrow = o.narrow ?? (() => typeof matchMedia === 'function' && matchMedia(COMPACT_QUERY).matches);
  /** The popovers and dialogs open, the last on top: one, but for one opened from inside another. */
  const open: Shown[] = [];
  /** The element whose menu a press on it just closed: its click that follows does not open it again. */
  let toggledBy: Element | null = null;

  /** Another transient opens: those open closed, but one it opens from inside (a menu in a dialog), and those under that. */
  function makeRoom(at: WindowAnchor | null): void {
    for (const shown of [...open].reverse()) {
      if (at && isElement(at) && shown.element.contains(at)) break;
      shown.close('replaced');
    }
  }
  /** A transient gone: no longer among those open. */
  function gone(shown: Shown): void {
    const i = open.indexOf(shown);
    if (i >= 0) open.splice(i, 1);
  }

  /** A press on `el` closed its menu: the click it ends with is the same press, and does not open the menu again. */
  function toggled(el: Element): void {
    toggledBy = el;
    const clear = () => {
      window.removeEventListener('click', after, true);
      clearTimeout(timer);
      // After the click's own handlers, which ask for the menu again and are told no.
      setTimeout(() => {
        if (toggledBy === el) toggledBy = null;
      }, 0);
    };
    const after = () => clear();
    const timer = setTimeout(clear, 1000);
    window.addEventListener('click', after, true);
  }

  function menu(at: WindowAnchor, items: WindowMenuItem[]): Promise<void> {
    if (isElement(at) && toggledBy === at) {
      toggledBy = null;
      return Promise.resolve();
    }
    makeRoom(at);
    return new Promise((resolve) => {
      o.menu(pointOf(at), items.map(contextItem), (outside) => {
        if (isElement(at) && outside?.target instanceof Node && at.contains(outside.target)) toggled(at);
        resolve();
      });
    });
  }

  /** A menu that answers: the value of the item chosen, or null. Under what has focus where not said, else near the top. */
  function choose<T>(items: WindowChoice<T>[], c?: { at?: WindowAnchor }): Promise<T | null> {
    const focused = document.activeElement;
    const at = c?.at ?? (isElement(focused) && focused !== document.body ? focused : { x: window.innerWidth / 2, y: window.innerHeight / 3 });
    let chosen: { value: T } | null = null;
    return menu(at, items.map(({ value, ...i }) => ({ ...i, run: () => (chosen = { value }) }))).then(() => (chosen ? chosen.value : null));
  }

  function popover(at: WindowAnchor | (() => WindowAnchor | null), mount: WindowMount, opts: PopoverOptions): WindowTransient {
    makeRoom(typeof at === 'function' ? null : at);
    o.closeMenu();
    const el = document.createElement('div');
    el.className = ['window-popover', opts.className].filter(Boolean).join(' ');
    el.setAttribute('role', opts.role ?? 'dialog');
    el.setAttribute('aria-label', opts.label);
    if (opts.testid) el.dataset.testid = opts.testid;
    el.tabIndex = -1;
    const sheet = opts.narrow !== 'popover' && narrow();
    if (sheet) el.classList.add('window-sheet');
    const previous = focusPlace();
    let stop: ((how: WindowClosing) => void) | void;
    let done: WindowClosing | null = null;
    let told: (how: WindowClosing) => void = () => undefined;
    const closed = new Promise<WindowClosing>((resolve) => (told = resolve));

    // Placed by what it is by, and again as that moves, the page scrolls or is resized, or it grows (0497); a sheet is
    // at the window's foot.
    let placed: Placed | null = null;
    let unswipe: (() => void) | null = null;
    /** Not outside it: inside it, what opened it, a menu opened from it, or a question asked over it. */
    const within = (target: EventTarget | null) => target instanceof Node && (
      el.contains(target)
      || !!opts.owner?.()?.contains(target)
      || (target instanceof Element && !!target.closest('.context-menu, dialog'))
    );
    /** Closed as by a press elsewhere: what is held left first (a field typed in, kept), unless it holds it open. */
    const away = () => {
      if (!opts.holding?.()) close('away');
    };
    const outside = (e: MouseEvent) => {
      if (within(e.target)) return;
      away();
    };
    // Escape elsewhere (the text it lists for, the page clicked into): closed, focus left where it is, the key going
    // on to what has focus (an editor's own Escape). Not one meant for a question asked over it, or a menu.
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || within(e.target) || document.querySelector('dialog:modal')) return;
      close('away');
    };
    const own = (e: KeyboardEvent) => {
      // Its keys are its own: not the editor's, not the app's.
      e.stopPropagation();
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        close('escape');
      }
    };
    function close(how: WindowClosing = 'done') {
      if (done) return;
      done = how;
      gone(shown);
      document.removeEventListener('mousedown', outside, true);
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('keydown', escape, true);
      placed?.stop();
      unswipe?.();
      el.removeEventListener('keydown', own);
      // Focus back where it was, where it is in the popover (or nowhere): not where a press elsewhere put it. Before
      // the feature is told, which may put it somewhere of its own (the text, with what was done selected).
      const had = el.contains(document.activeElement) || document.activeElement === document.body || !document.activeElement;
      el.remove();
      if ((how === 'escape' || how === 'done') && had && previous.el?.isConnected) focusBack(previous);
      try {
        stop?.(how);
      } catch (e) {
        console.error('[kuraa] a popover did not stop cleanly', e);
      }
      told(how);
    }
    const transient: WindowTransient = { element: el, close, move: () => placed?.move(), open: () => !done, closed };
    const shown: Shown = { element: el, close };
    open.push(shown);
    document.body.append(el);
    try {
      stop = mount(el, transient);
    } catch (e) {
      close('done');
      throw e;
    }
    if (done) return transient;
    if (!sheet) placed = placeBy(el, at);
    else {
      // A sheet's handle at its head (0679), as a phone's sheets have: pressed, or drawn down, it closes the sheet.
      const grab = document.createElement('button');
      grab.type = 'button';
      grab.className = 'window-sheet-grab';
      grab.setAttribute('aria-label', o.closeLabel ?? 'Close');
      grab.dataset.testid = 'window-sheet-grab';
      grab.tabIndex = -1;
      grab.addEventListener('click', away);
      el.prepend(grab);
      unswipe = sheetSwipe(el, grab, { enabled: () => !done, close: away });
    }
    const first = el.querySelector<HTMLElement>('[autofocus], [data-autofocus]') ?? (opts.focus === false ? null : focusables(el)[0] ?? el);
    first?.focus();
    el.addEventListener('keydown', own);
    // A press elsewhere: a pointer's, which a finger on iOS gives where it sends no mouse press (a tap on the page, on
    // nothing that takes a click, 0679), or a mouse's.
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('mousedown', outside, true);
    document.addEventListener('keydown', escape, true);
    return transient;
  }

  function dialog(mount: WindowMount, opts: DialogOptions): WindowTransient {
    makeRoom(null);
    o.closeMenu();
    const root = document.createElement('dialog');
    root.className = 'modal-backdrop window-dialog';
    if (opts.alert) root.setAttribute('role', 'alertdialog');
    root.setAttribute('aria-label', opts.label);
    const el = document.createElement('div');
    el.className = ['window-dialog-box', opts.className].filter(Boolean).join(' ');
    if (opts.testid) el.dataset.testid = opts.testid;
    root.append(el);
    // Where focus is now, to give it back to: before the dialog's contents may take it.
    const previous = focusPlace();
    let stop: ((how: WindowClosing) => void) | void;
    let release: () => void = () => undefined;
    let done: WindowClosing | null = null;
    let told: (how: WindowClosing) => void = () => undefined;
    const closed = new Promise<WindowClosing>((resolve) => (told = resolve));
    function close(how: WindowClosing = 'done') {
      if (done) return;
      done = how;
      gone(shown);
      // Focus back where it was (openModal's), the page behind no longer inert; then the feature told.
      release();
      root.remove();
      try {
        stop?.(how);
      } catch (e) {
        console.error('[kuraa] a dialog did not stop cleanly', e);
      }
      told(how);
    }
    // A press on the page around its box.
    root.addEventListener('mousedown', (e) => {
      if (e.target === root && opts.away) close('away');
    });
    const transient: WindowTransient = { element: el, close, move: () => undefined, open: () => !done, closed };
    const shown: Shown = { element: el, close };
    open.push(shown);
    document.body.append(root);
    try {
      stop = mount(el, transient);
    } catch (e) {
      close('done');
      throw e;
    }
    if (!done) release = openModal(root, { onEscape: () => close('escape'), previous });
    return transient;
  }

  return {
    menu,
    choose,
    popover,
    dialog,
    closeTransients: () => {
      o.closeMenu();
      makeRoom(null);
    },
    ask: (message, value, ok) => o.ask(message, value, ok),
    confirm: (message, ok, danger) => o.confirm(message, ok, danger),
    chooseImages: (images) => o.chooseImages(images),
  };
}

/** A window menu's item as the core's menu draws it. */
function contextItem(i: WindowMenuItem): ContextItem {
  return {
    label: i.label,
    run: () => i.run(),
    ...(i.checked !== undefined ? { checked: i.checked } : {}),
    ...(i.keys ? { keys: i.keys } : {}),
    ...(i.disabled ? { disabled: true } : {}),
    ...(i.danger ? { danger: true } : {}),
    ...(i.divided ? { divided: true } : {}),
    ...(i.swatch ? { swatch: i.swatch } : {}),
    ...(i.title ? { title: i.title } : {}),
    ...(i.testid ? { testid: i.testid } : {}),
    ...(i.edit ? { edit: i.edit } : {}),
  };
}
