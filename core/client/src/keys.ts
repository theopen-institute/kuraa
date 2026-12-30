// Keys as people read them, and as the app's own handlers match them. Keys are
// written as ProseMirror and CodeMirror write them ('Mod-Shift-f', 'Mod-Alt-o',
// 'Shift-F10'), so one spelling serves the key bindings, the handlers here and
// the Markdown and shortcuts sheet (HelpSheet.vue): what the sheet lists is
// what the keys do.
import { reactive } from 'vue';
import { CODE_RUN_KEYS } from '@kuraa-writer/page-kit';

/** A function key (F1–F19), a shortcut without a modifier. */
const FUNCTION_KEY = /^F([1-9]|1[0-9])$/;

/**
 * Whether a key pressed only types (0831 R5): no ⌘, Ctrl or ⌥ (Shift types too), and no function key nor Escape. None
 * of the app's keys is one; a component's command may have one, which `specOnlyTypes` tells.
 */
export function onlyTypes(e: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey'>): boolean {
  return !e.metaKey && !e.ctrlKey && !e.altKey && e.key !== 'Escape' && !FUNCTION_KEY.test(e.key);
}

/** Whether keys, as written ('Mod-Shift-b'), are pressed with nothing but a key that only types (`onlyTypes`). */
export function specOnlyTypes(spec: string): boolean {
  if (!spec) return false;
  const p = parse(spec);
  return !p.mod && !p.ctrl && !p.alt && p.key !== 'Escape' && !FUNCTION_KEY.test(p.key);
}

/** Whether this is a Mac (⌘ rather than Ctrl). */
export const isMac = (): boolean =>
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);

/** Whether this is Windows, where AltGr is told to the page as Ctrl and Alt both held. */
export const isWindows = (): boolean =>
  typeof navigator !== 'undefined' && /Win/.test(navigator.platform || navigator.userAgent);

/**
 * Whether this page is in Safari, which keeps some keys for itself before a page has them (0526: ⌘, opens Safari's own
 * Settings, whatever the page does). Not the desktop app's web view (WebKit too), whose user agent does not say Safari.
 */
export const isSafari = (): boolean =>
  typeof navigator !== 'undefined' && /Safari\//.test(navigator.userAgent) && !/Chrome|Chromium|CriOS|FxiOS|Edg|Firefox|OPR/.test(navigator.userAgent);

/**
 * Keys the browser this page is in keeps for itself, never given to the page (0526): Safari's ⌘, (on Apple's systems,
 * the only ones it runs on; not a WebKit browser elsewhere); none in the desktop app.
 */
export function browserKeys(inBrowser: boolean): string[] {
  return inBrowser && isMac() && isSafari() ? ['Mod-,'] : [];
}

/** The keys the client itself handles, by what they do, as they are at first (0526: you may change most of them). */
export const APP_KEY_DEFAULTS = {
  menu: 'Mod-,',
  preferences: 'Mod-Alt-,',
  help: 'Mod-/',
  /** A new document (0156): in a browser, which keeps ⌘N (Ctrl+N) for a window of its own; the desktop app has ⌘N too (DESKTOP_NEW_DOCUMENT). */
  newDocument: 'Mod-Alt-n',
  /** Navigation (the sidebar, or another surface in its column) hidden or shown again (0168). */
  navigation: 'Mod-\\',
  /**
   * The active pane split right (0489, which made 0192's pane beside a split): what it shows, again; with one pane, the
   * pane last closed opened again as it was.
   */
  beside: "Mod-'",
  /** The active pane split down (0178, again in 0489). */
  splitDown: "Mod-Shift-'",
  /**
   * Back and forward in the active pane's tab (0192): ⌃⌘← and ⌃⌘→ on a Mac, as editors there have them (⌘[ is a
   * list's, out of it, in the editor; ⌘← the line's start); Alt+← and Alt+→ elsewhere, as browsers have them.
   */
  back: isMac() ? 'Ctrl-Mod-ArrowLeft' : 'Alt-ArrowLeft',
  forward: isMac() ? 'Ctrl-Mod-ArrowRight' : 'Alt-ArrowRight',
  /**
   * The open document's source, or its text again: ⌥⌘S (Ctrl+Alt+S), S for source, as the app's own ⌥⌘ keys are (a new
   * document's ⌥⌘N); where Source is in the View menu and Go to file's list, as there.
   */
  source: 'Mod-Alt-s',
  undo: 'Mod-z',
  redo: 'Mod-Shift-z',
  /** A code chunk's, where a component draws it (0322): the contract's, as it says them. */
  runChunk: CODE_RUN_KEYS.chunk,
  runLine: CODE_RUN_KEYS.line,
} as const;

export type AppKeyName = keyof typeof APP_KEY_DEFAULTS;

/**
 * The keys the client itself handles, by what they do, as they are now (0526): the defaults, with your changes
 * (shortcuts.ts writes them here), and none where the browser keeps a key for itself. Reactive, so what shows a key
 * shows the one that works; '' where it has none.
 */
export const APP_KEYS: { [K in AppKeyName]: string } = reactive({ ...APP_KEY_DEFAULTS });

/**
 * A workspace's key, by its number (0394), where workspaces have keys at all: ⌘1–⌘9 (Ctrl+1–9) in an app, which has no
 * tabs of its own; ⌃⌘1–⌃⌘9 in a browser on a Mac, as ⌘1–⌘9 are its tabs'; none in other browsers, where both are its
 * tabs' (Ctrl+1–9, Alt+1–9) and Ctrl+Alt is AltGr on Windows, ⌥⌘1–3 (headings) elsewhere.
 */
export function workspaceKeySpec(n: number, inBrowser: boolean, mac = isMac()): string | null {
  if (!inBrowser) return `Mod-${n}`;
  return mac ? `Ctrl-Mod-${n}` : null;
}

/** The numbers a workspace's key may have (0394). */
export const WORKSPACE_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

/**
 * The keys that move among the tabs and the panes (0178, 0993), in the Kuraa app alone: a browser keeps ⌃Tab and its
 * tabs' numbers for its own tabs. ⌃Tab and ⌃⇧Tab the next and the previous tab of the pane worked in, as browsers and
 * editors have them; ⌃` and ⌃⇧` the next and the previous pane, as ⌘` is the next window on a Mac.
 */
export const TAB_KEYS = { nextTab: 'Ctrl-Tab', previousTab: 'Ctrl-Shift-Tab', nextPane: 'Ctrl-`', previousPane: 'Ctrl-Shift-`',
  // By direction (1117): the pane on a side gone to, the pane worked in moved that way, as terminals have them; its tab
  // moved along its row, as browsers have it.
  paneLeft: 'Mod-Alt-ArrowLeft', paneRight: 'Mod-Alt-ArrowRight', paneUp: 'Mod-Alt-ArrowUp', paneDown: 'Mod-Alt-ArrowDown',
  movePaneLeft: 'Mod-Alt-Shift-ArrowLeft', movePaneRight: 'Mod-Alt-Shift-ArrowRight', movePaneUp: 'Mod-Alt-Shift-ArrowUp', movePaneDown: 'Mod-Alt-Shift-ArrowDown',
  moveTabLeft: 'Ctrl-Shift-PageUp', moveTabRight: 'Ctrl-Shift-PageDown',
} as const;

/** The sides a pane may have another on, each with its keys (1117). */
export const PANE_SIDES = [
  { side: 'left', go: TAB_KEYS.paneLeft, move: TAB_KEYS.movePaneLeft },
  { side: 'right', go: TAB_KEYS.paneRight, move: TAB_KEYS.movePaneRight },
  { side: 'up', go: TAB_KEYS.paneUp, move: TAB_KEYS.movePaneUp },
  { side: 'down', go: TAB_KEYS.paneDown, move: TAB_KEYS.movePaneDown },
] as const;

/**
 * A tab's key by its place (0993), 9 the last: ⌃1–⌃9 on a Mac, Alt+1–9 elsewhere, as editors have them; ⌘1–⌘9 (Ctrl+1–9)
 * are the workspaces' (0394, 0532).
 */
export const tabNumberSpec = (n: number, mac = isMac()): string => (mac ? `Ctrl-${n}` : `Alt-${n}`);

/** What a key among the tabs and panes does (0993): a tab or a pane after (1) or before (-1), a tab by its place; a pane by its side, the pane or the tab moved (1117). */
export type TabKey = { tab: -1 | 1 } | { pane: -1 | 1 } | { at: number } | { toward: PaneSide } | { movePane: PaneSide } | { moveTab: -1 | 1 };
type PaneSide = (typeof PANE_SIDES)[number]['side'];

/** What a key press does among the tabs and panes (0993), if it is one of their keys: with ⌘ (Ctrl elsewhere) a pane's side alone, never with Windows' key. */
export function tabKeyOf(e: Pick<KeyboardEvent, 'key' | 'code' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>, mac = isMac()): TabKey | null {
  const k = (spec: string) => keyMatches(e, spec, false);
  // ⌃⌥ and an arrow is a Mac's screen reader's.
  const side = mac === e.metaKey && mac !== e.ctrlKey ? PANE_SIDES.find((s) => k(s.go) || k(s.move)) : undefined;
  if (side) return e.shiftKey ? { movePane: side.side } : { toward: side.side };
  if (e.metaKey) return null;
  if (k(TAB_KEYS.moveTabLeft)) return { moveTab: -1 };
  if (k(TAB_KEYS.moveTabRight)) return { moveTab: 1 };
  if (k(TAB_KEYS.nextTab)) return { tab: 1 };
  if (k(TAB_KEYS.previousTab)) return { tab: -1 };
  if (k(TAB_KEYS.nextPane)) return { pane: 1 };
  if (k(TAB_KEYS.previousPane)) return { pane: -1 };
  const n = WORKSPACE_NUMBERS.find((x) => k(tabNumberSpec(x, mac)));
  return n ? { at: n } : null;
}

/** A new document in the desktop app: its File menu's New Document, as the System menu bar puts it there (0369, step 4). */
export const DESKTOP_NEW_DOCUMENT = 'Mod-n';

/**
 * Keys never given to a component (0189), though the page does not handle them itself: the desktop app's menu's
 * (in a browser, mostly the browser's own: a window, a tab, the address), and editing's everywhere. A component that
 * claims one is refused it, as for the app's own, where before it took it and the key did one thing or the other.
 */
export const RESERVED_KEYS = {
  newDocument: DESKTOP_NEW_DOCUMENT,
  openFolder: 'Mod-o',
  reload: 'Mod-r',
  actualSize: 'Mod-0',
  zoomIn: 'Mod-=',
  zoomOut: 'Mod--',
  closeWindow: 'Mod-w',
  quit: 'Mod-q',
  newTab: 'Mod-t',
  address: 'Mod-l',
  selectAll: 'Mod-a',
  copy: 'Mod-c',
  cut: 'Mod-x',
  paste: 'Mod-v',
  // Among the tabs and the panes (0993): the app's, and a browser's for its own tabs.
  ...TAB_KEYS,
} as const;

export interface ParsedKeys { mod: boolean; ctrl: boolean; alt: boolean; shift: boolean; key: string }
type Parsed = ParsedKeys;

/** Keys as their modifiers and the key itself. */
export function parseKeys(spec: string): ParsedKeys {
  return parse(spec);
}

function parse(spec: string): Parsed {
  // The key itself may be '-' ('Mod--'), so split off modifiers from the front only.
  const out: Parsed = { mod: false, ctrl: false, alt: false, shift: false, key: '' };
  let rest = spec;
  for (;;) {
    const m = /^(Mod|Cmd|Meta|Ctrl|Control|Alt|Option|Shift)-(.+)$/.exec(rest);
    if (!m) break;
    const which = m[1]!;
    if (which === 'Mod' || which === 'Cmd' || which === 'Meta') out.mod = true;
    else if (which === 'Ctrl' || which === 'Control') out.ctrl = true;
    else if (which === 'Alt' || which === 'Option') out.alt = true;
    else out.shift = true;
    rest = m[2]!;
  }
  out.key = rest;
  return out;
}

const MAC_NAMES: Record<string, string> = {
  Enter: '↩', Escape: 'Esc', Backspace: '⌫', Delete: '⌦', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Tab: '⇥', ' ': 'Space', Space: 'Space',
};
const PC_NAMES: Record<string, string> = {
  Escape: 'Esc', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ' ': 'Space',
};

/**
 * Whether this is a touch screen with nothing to point with, as the styles' `(hover: none)` tells it: a phone or tablet,
 * whose keyboard (if any) is mostly not there, so its words name no keys, as its menus show none (0349).
 */
export const touchOnly = (): boolean => typeof matchMedia === 'function' && matchMedia('(hover: none)').matches;

/** A key as people read it: '⇧⌘F' on a Mac, 'Ctrl+Shift+F' elsewhere ('' for none). */
export function keyLabel(spec: string, mac = isMac()): string {
  if (!spec) return '';
  const p = parse(spec);
  const key = p.key.length === 1 ? p.key.toUpperCase() : p.key;
  if (mac) {
    const named = MAC_NAMES[key] ?? key;
    return `${p.ctrl ? '⌃' : ''}${p.alt ? '⌥' : ''}${p.shift ? '⇧' : ''}${p.mod ? '⌘' : ''}${named}`;
  }
  const parts = [p.mod || p.ctrl ? 'Ctrl' : '', p.alt ? 'Alt' : '', p.shift ? 'Shift' : '', PC_NAMES[key] ?? key].filter(Boolean);
  return parts.join('+');
}

/** The physical key (KeyboardEvent.code) a spec's key is on, where the character may change with ⌥ (⌥O types ø). */
export function codeFor(key: string): string | null {
  if (/^[a-z]$/i.test(key)) return `Key${key.toUpperCase()}`;
  if (/^[0-9]$/.test(key)) return `Digit${key}`;
  return ({ ',': 'Comma', '.': 'Period', '/': 'Slash', '[': 'BracketLeft', ']': 'BracketRight', '\\': 'Backslash', "'": 'Quote', '-': 'Minus', '=': 'Equal', ';': 'Semicolon', '`': 'Backquote' } as Record<string, string>)[key] ?? null;
}

/**
 * Whether a key event is the key `spec` names. Mod is ⌘ or Ctrl (either, on any
 * system, as the client always took them); Shift and Alt must be as written. A
 * slash is taken however it is typed, as some keyboards need Shift for it.
 */
export function keyMatches(
  e: Pick<KeyboardEvent, 'key' | 'code' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'> & { getModifierState?: (key: string) => boolean },
  spec: string,
  windows = isWindows(),
): boolean {
  if (!spec) return false;
  const p = parse(spec);
  // AltGr types a character (ó on a Polish keyboard, @ on a German one) and is no shortcut (0136):
  // Windows tells it as Ctrl and Alt, so by the physical key it was Mod-Alt-o, and the character
  // was never typed. Where the browser does not say AltGr, a character that is not the
  // shortcut's own, typed with both held on Windows, is taken for it.
  if (e.getModifierState?.('AltGraph')) return false;
  if (windows && e.ctrlKey && e.altKey && !e.metaKey && [...e.key].length === 1 && e.key.toLowerCase() !== p.key.toLowerCase()) return false;
  if (p.mod !== (e.metaKey || e.ctrlKey) && !p.ctrl) return false;
  if (p.ctrl && !e.ctrlKey) return false;
  // ⌃ and ⌘ both (Ctrl-Mod-…, 0192): ⌘ too, not ⌃ alone.
  if (p.ctrl && p.mod && !e.metaKey && isMac()) return false;
  if (p.alt !== e.altKey) return false;
  if (p.key === '/') return e.key === '/' || (e.code === 'Slash' && !e.shiftKey);
  if (p.shift !== e.shiftKey) return false;
  if (e.key.toLowerCase() === p.key.toLowerCase()) return true;
  // A letter is the one typed, by the keyboard's layout (⌃Y on a German one is on the key a US one has Z on, and is
  // ⌃Y), as the editor's keys take it (prosemirror-keymap); the physical key only where what was typed is no letter
  // of A–Z: a modifier changed it (⌥O types ø), or the layout is not Latin (⌃ and the key of Я is ⌃Z).
  if (/^[a-z]$/i.test(p.key) && /^[a-z]$/i.test(e.key)) return false;
  const code = codeFor(p.key);
  return !!code && e.code === code;
}

/** The kinds of input Backspace deletes in. */
const TEXT_INPUTS = new Set(['', 'text', 'search', 'url', 'tel', 'email', 'password', 'number', 'date', 'datetime-local', 'month', 'time', 'week']);

/**
 * Whether text is typed where a key went: an editor, a text field, a text area, a list to choose from. ⌘Z there is the
 * text's own undo, never the files' (0397), even where the text has nothing left to undo.
 */
export function typesText(target: EventTarget | null): boolean {
  const t = target as Partial<HTMLInputElement> | null;
  if (!t || typeof t.tagName !== 'string') return false;
  if (t.isContentEditable) return true;
  const tag = t.tagName.toUpperCase();
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return tag === 'INPUT' && TEXT_INPUTS.has((t.type ?? '').toLowerCase());
}

/**
 * Whether Backspace, here, would take the window back a page: in a WebKit view (the desktop app on
 * macOS), Backspace with nothing to delete text in goes back, ⇧Backspace forward, and the page before
 * the workspace is the app's starting page, which waits there for a hub that has long started. So the
 * page prevents it: plain Backspace (or ⇧) anywhere text is not being typed, a read-only editor
 * included (a note in place that cannot be written back, a document one may not change). Browsers no
 * longer go back on it, so there nothing is lost.
 */
export function backspaceGoesBack(
  e: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'defaultPrevented'> & { target: EventTarget | null },
): boolean {
  if (e.key !== 'Backspace' || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return false;
  const t = e.target as Partial<HTMLInputElement> | null;
  if (!t || typeof t.tagName !== 'string') return true;
  if (t.isContentEditable) return false;
  const tag = t.tagName.toUpperCase();
  if (tag === 'TEXTAREA') return !!(t.readOnly || t.disabled);
  if (tag === 'INPUT') return !!(t.readOnly || t.disabled) || !TEXT_INPUTS.has((t.type ?? '').toLowerCase());
  return true;
}
