// Your shortcuts (0526): the one keyboard map's keys as you changed them. Each key on the page belongs to a slot, named
// by what it does: the app's own (`core:settings`), a component's command (`<feature>:<command>`, as its contributions
// say it), an editor module's key (`editor:<its key>`, as its help lists it). A slot keeps its default until you give it
// other keys or none; your changes are a setting of yours (`shortcuts`), so they follow you to your other devices.
//
// The app's keys are written into APP_KEYS, which every place that handles or shows them reads; components' commands
// claim their keys as changed (featureHost.ts); an editor module's keys, built into its own key bindings, are changed at
// the page's edge: a key you gave one, pressed in the editor, is handed to the editor as the module's own key, and its
// own key, given away, never reaches it.
import { computed, ref, watchEffect, type Ref } from 'vue';
import { browserStorage } from '@kuraa-writer/feature-kit/storage';
import type { FormatEditor } from '@kuraa-writer/prosemirror-kit';
import { editorsKeys, normalKeys } from './commands.js';
import { APP_KEY_DEFAULTS, APP_KEYS, browserKeys, codeFor, isMac, keyMatches, parseKeys, type AppKeyName } from './keys.js';
import type { PageKeys } from './pageKeys.js';

/** Your changes, by slot: the keys it has now ('' for none), where they are not its default. */
export type ShortcutChanges = Record<string, string>;

/** The app's keys you may change, by their slot (the rest, undo and redo and a code chunk's, are as they are everywhere). */
export const APP_SLOTS: Partial<Record<AppKeyName, string>> = {
  menu: 'core:settings',
  preferences: 'core:preferences',
  help: 'core:help',
  newDocument: 'core:new-document',
  navigation: 'core:navigation',
  beside: 'core:beside',
  splitDown: 'core:split-down',
  back: 'core:back',
  forward: 'core:forward',
  source: 'core:source',
};

/** The app's commands that have no keys at first, which you may give some (0526): by their slot, as Go to file's `>` names them. */
export const CORE_KEYLESS = [
  'core:split-window-right',
  'core:split-window-down',
  'core:close-pane',
  'core:close-tab',
  'core:add-workspace',
  'core:format-bar',
  'core:document-settings',
  'core:copy-link',
] as const;

/**
 * The app's commands done by their keys where Go to file's list has them, which says when they apply (a document open,
 * and not a layout's): those without keys at first, and Source, which has some.
 */
export const CORE_BY_LIST: readonly string[] = [...CORE_KEYLESS, 'core:source'];

/** An editor module's key, as its slot: by the key it has at first, as the module writes it. */
export const editorSlot = (keys: string): string => `editor:${keys}`;
const EDITOR = 'editor:';

/** A function key (F1–F19), which is a shortcut without a modifier. */
const FUNCTION_KEY = /^F([1-9]|1[0-9])$/;

/**
 * Whether these keys may be a shortcut you give: with ⌘ or Ctrl; with ⌥ (Alt) only on a key that types nothing (an
 * arrow, Enter); or a function key. Not ⌥ and a letter, which types a character on a Mac (⌥E), nor Shift alone.
 */
export function acceptable(spec: string): boolean {
  const p = parseKeys(spec);
  if (!p.key) return false;
  if (p.mod || p.ctrl) return true;
  if (FUNCTION_KEY.test(p.key)) return true;
  return p.alt && p.key.length > 1;
}

/** Whether a key a slot has at first may be changed: one a shortcut may be (Tab and Enter, typing's, stay as they are). */
export const changeable = (spec: string): boolean => !spec || acceptable(spec);

const NAMED: Record<string, string> = { ' ': 'Space', Spacebar: 'Space' };
const CODE_KEYS: Record<string, string> = {
  Comma: ',', Period: '.', Slash: '/', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Quote: "'", Minus: '-', Equal: '=', Semicolon: ';', Backquote: '`',
};

/**
 * The keys a key press is, as key bindings write them ('Mod-Shift-b'), for a shortcut being given: by the key's place
 * where a modifier may change its character (⌥O types ø, ⇧8 types *); null while only modifiers are held. ⌘ is Mod on a
 * Mac, and Ctrl elsewhere; ⌃ on a Mac is Ctrl.
 */
export function keysOfPress(e: Pick<KeyboardEvent, 'key' | 'code' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>, mac = isMac()): string | null {
  if (['Meta', 'Control', 'Alt', 'Shift', 'AltGraph', 'CapsLock', 'Fn', 'OS', 'Hyper', 'Super'].includes(e.key)) return null;
  let key: string;
  if (/^Key[A-Z]$/.test(e.code)) key = e.code.slice(3).toLowerCase();
  else if (/^Digit[0-9]$/.test(e.code)) key = e.code.slice(5);
  else if (CODE_KEYS[e.code]) key = CODE_KEYS[e.code]!;
  else key = NAMED[e.key] ?? (e.key.length === 1 ? e.key.toLowerCase() : e.key);
  const mod = mac ? e.metaKey : e.ctrlKey;
  const ctrl = mac && e.ctrlKey;
  return `${ctrl ? 'Ctrl-' : ''}${mod ? 'Mod-' : ''}${e.altKey ? 'Alt-' : ''}${e.shiftKey ? 'Shift-' : ''}${key}`;
}

const KEY = 'kuraa:shortcuts';

/** Your changes as this browser keeps them (as the hub's are, where it keeps your settings). */
export function loadShortcuts(): ShortcutChanges {
  try {
    const v = JSON.parse(browserStorage().local.get(KEY) ?? '{}') as unknown;
    return checkedShortcuts(v) ?? {};
  } catch {
    return {};
  }
}

export function saveShortcuts(c: ShortcutChanges): void {
  browserStorage().local.set(KEY, JSON.stringify(c));
}

/** Changes as kept: each a slot's name and its keys, or '' (none); the rest passed over. The host checks them alike. */
export function checkedShortcuts(v: unknown): ShortcutChanges | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  return Object.fromEntries(Object.entries(v).filter(([id, k]) => id.length <= 200 && typeof k === 'string' && k.length <= 60).slice(0, 1000)) as ShortcutChanges;
}

/** The legacy keyCode of a key, which ProseMirror's key bindings still read for a shifted or ⌥ key. */
function keyCodeOf(key: string): number {
  if (/^[a-z]$/i.test(key)) return key.toUpperCase().charCodeAt(0);
  if (/^[0-9]$/.test(key)) return key.charCodeAt(0);
  const f = FUNCTION_KEY.exec(key);
  if (f) return 111 + Number(f[1]);
  return ({
    ',': 188, '.': 190, '/': 191, '[': 219, ']': 221, '\\': 220, "'": 222, '-': 189, '=': 187, ';': 186, '`': 192,
    Enter: 13, Tab: 9, Backspace: 8, Delete: 46, Escape: 27, Space: 32, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Home: 36, End: 35, PageUp: 33, PageDown: 34,
  } as Record<string, number>)[key] ?? 0;
}

/** Key presses made here, handing an editor its module's own key: no one else acts on them. */
const handed = new WeakSet<Event>();

/** Whether a key press is one made here for an editor (0526): what acts on keys passes it over. */
export const handedOn = (e: Event): boolean => handed.has(e);

/** A key press of `spec` as a person's would be: what it says of itself, for the key bindings that read it. */
export function pressOf(spec: string, mac = isMac()) {
  const p = parseKeys(spec);
  return {
    key: p.key === 'Space' ? ' ' : p.key,
    code: codeFor(p.key) ?? '',
    metaKey: mac && p.mod,
    ctrlKey: p.ctrl || (!mac && p.mod),
    altKey: p.alt,
    shiftKey: p.shift,
    keyCode: keyCodeOf(p.key),
  };
}

/** A key press of `spec` on `target`, as a person's would be, for the editor there to answer. */
function press(target: EventTarget, spec: string): boolean {
  const { keyCode, ...init } = pressOf(spec);
  const e = new KeyboardEvent('keydown', { ...init, bubbles: true, cancelable: true });
  Object.defineProperty(e, 'keyCode', { value: keyCode });
  Object.defineProperty(e, 'which', { value: keyCode });
  handed.add(e);
  target.dispatchEvent(e);  return e.defaultPrevented;
}

export interface ShortcutsOptions {
  /** Whether the page is in a browser (which keeps some keys for itself), not the desktop app. */
  inBrowser: boolean;
  /** Your changes changed here: sent with your settings. */
  changed: (c: ShortcutChanges) => void;
}

export interface Shortcuts {
  /** Your changes, by slot. */
  changes: Readonly<Ref<ShortcutChanges>>;
  /** A slot's keys now: yours, else its default (`initial`), unless you gave that to another slot ('' for none). */
  keysOf: (id: string, initial?: string) => string;
  /** The keys an editor module's key has now ('' for none). */
  editorKeys: (initial: string) => string;
  /** Keys the browser keeps for itself here. */
  browserKeys: string[];
  /** Give a slot keys ('' for none); `initial`, its default, so that giving it back is no change. */
  set: (id: string, keys: string, initial: string) => void;
  /** Every slot back to its default. */
  resetAll: () => void;
  /** Your changes as another device of yours made them. */
  apply: (c: ShortcutChanges) => void;
  /**
   * The editors' keys, registered with the page's: those the modules (`editors`) list and the browser's own claimed, and
   * your changes to them made at the page's edge: a key you gave an editor module's key, pressed in an editor, handed to
   * it as the module's own; one it no longer has passed to the page's keys and never to the editor.
   */
  register: (keys: PageKeys, editors: () => Record<string, FormatEditor>) => void;
}

export function useShortcuts(o: ShortcutsOptions): Shortcuts {
  const changes = ref<ShortcutChanges>(loadShortcuts());
  const taken = browserKeys(o.inBrowser);
  const takenSet = new Set(taken.map(normalKeys));
  /** The keys you gave, each to the slot that has it. */
  const yours = computed(() => {
    const out = new Map<string, string>();
    for (const [id, k] of Object.entries(changes.value)) if (k) out.set(normalKeys(k), id);
    return out;
  });

  function keysOf(id: string, initial = ''): string {
    const c = changes.value;
    if (Object.hasOwn(c, id)) return c[id]!;
    if (!initial || takenSet.has(normalKeys(initial))) return '';
    // A default you gave to something else is that one's.
    const holder = yours.value.get(normalKeys(initial));
    return holder && holder !== id ? '' : initial;
  }
  const editorKeys = (initial: string) => keysOf(editorSlot(initial), initial);

  // The app's own keys, as they are now, where everything that handles or shows them reads them: at once, so a key
  // pressed straight after a change is the new one's.
  watchEffect(() => {
    for (const name of Object.keys(APP_KEY_DEFAULTS) as AppKeyName[]) {
      const slot = APP_SLOTS[name];
      const initial = APP_KEY_DEFAULTS[name];
      APP_KEYS[name] = slot ? keysOf(slot, initial) : initial;
    }
  }, { flush: 'sync' });

  function store(next: ShortcutChanges) {
    changes.value = next;
    saveShortcuts(next);
  }
  function set(id: string, keys: string, initial: string) {
    const next = { ...changes.value };
    const def = initial && !takenSet.has(normalKeys(initial)) ? initial : '';
    const same = keys ? !!def && normalKeys(keys) === normalKeys(def) : !def;
    if (same) delete next[id];
    else next[id] = keys;
    store(next);
    o.changed(next);
  }
  function resetAll() {
    store({});
    o.changed({});
  }
  function apply(c: ShortcutChanges) {
    if (JSON.stringify(c) !== JSON.stringify(changes.value)) store(c);
  }

  /** The editor modules' keys changed: each new key to the module's own, and those given away. */
  const editorChanges = computed(() => {
    const handTo: { keys: string; initial: string }[] = [];
    const gone: string[] = [];
    for (const [id, k] of Object.entries(changes.value)) {
      if (!id.startsWith(EDITOR)) continue;
      const initial = id.slice(EDITOR.length);
      if (k) handTo.push({ keys: k, initial });
      gone.push(initial);
    }
    // Keys you gave to the app or a command: theirs, in the editor too (a module's own key among them, though its slot
    // may be as it was; an `editor` command's, done where the page's keys do it).
    for (const [k, holder] of yours.value) if (!holder.startsWith(EDITOR)) gone.push(k);
    return { handTo, gone };
  });

  function register(keys: PageKeys, editors: () => Record<string, FormatEditor>): void {
    keys.register('browser', { keys: () => taken.map((k) => ({ keys: k, by: 'the browser' })) });
    keys.register('editors', { keys: () => editorsKeys(editors(), editorKeys) });
    const hear = (e: KeyboardEvent): boolean => {
      if (e.isComposing || e.defaultPrevented) return false;
      const target = e.target as Element | null;
      if (!target?.closest?.('.ProseMirror')) return false;
      const { handTo, gone } = editorChanges.value;
      if (!handTo.length && !gone.length) return false;
      const to = handTo.find((h) => keyMatches(e, h.keys));
      if (to) {
        // The module's own key, as if pressed: the editor answers it as it always did.
        e.stopImmediatePropagation();
        e.preventDefault();
        press(target, to.initial);
        return true;
      }
      // A key the editor no longer has: not the editor's, but the page's (what you gave it to, if anything).
      if (!gone.some((k) => keyMatches(e, k))) return false;
      e.stopImmediatePropagation();
      keys.then(e);
      // Nor the browser's own (⌘B in editable text makes bold itself, in Chrome and Safari).
      e.preventDefault();
      return true;
    };
    // Typed keys too: a module's own may be one given away. In a dialog as on the page: an editor may be in one.
    keys.register('editors-changed', { typed: () => true, inDialog: () => true, hear });
  }

  return { changes, keysOf, editorKeys, browserKeys: taken, set, resetAll, apply, register };
}
