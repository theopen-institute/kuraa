// The keys the page hears, in one place (1000 S8, pageKeys.ts): each of what answers to them does as it did before it
// was registered there, in the order said there, and keys something has are refused the next to ask for them.
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { nextTick, ref, shallowRef } from 'vue';
import type { FormatEditor } from '@kuraa-writer/prosemirror-kit';
import { useAppCommands, type AppCommandsContext } from '../src/appCommands.js';
import { useAppKeys, type AppKeysContext } from '../src/appKeys.js';
import type { HubWorkspace } from '../src/api.js';
import { claimKeys, commandsOf } from '../src/commands.js';
import type { FileOps } from '../src/fileOps.js';
import { holdKeys } from '../src/focus.js';
import * as L from '../src/layout.js';
import { useNavColumn } from '../src/navColumn.js';
import { usePageAlone } from '../src/pageAlone.js';
import { makePageKeys, type PageKeys } from '../src/pageKeys.js';
import { testShellState, withShellState } from '../src/shellState.js';
import { useShortcuts } from '../src/shortcuts.js';
import { useWorkspaceKeys } from '../src/workspaceKeys.js';
import { makeYourSettings } from '../src/yourSettings.js';

const mac = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform);
type Pressed = KeyboardEvent & { stopped: string };
/** A key pressed: `mod` as this system has it. */
function key(k: string, o: { mod?: boolean; ctrl?: boolean; alt?: boolean; shift?: boolean; code?: string; target?: unknown } = {}): Pressed {
  const e = {
    key: k, code: o.code ?? '', metaKey: !!o.mod && mac, ctrlKey: !!o.ctrl || (!!o.mod && !mac), altKey: !!o.alt, shiftKey: !!o.shift, isComposing: false,
    target: o.target ?? null, defaultPrevented: false, stopped: '',
    preventDefault: () => void (e.defaultPrevented = true),
    stopPropagation: () => void (e.stopped ||= 'on'),
    stopImmediatePropagation: () => void (e.stopped = 'here'),
  };
  return e as unknown as Pressed;
}
/** A key as the window hears it: before the page, on the page (`page`: what has the focus there), and after it. */
function press(keys: PageKeys, e: Pressed, page?: (e: Pressed) => void): Pressed {
  keys.first(e);
  if (!e.stopped) page?.(e);
  if (!e.stopped) keys.then(e);
  return e;
}

/** What each test may ask of the page: `open`, what `document.querySelector` finds. */
let open = false;
beforeEach(() => {
  open = false;
  // Outside a component: Vue warns of the hooks of a component's life.
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.stubGlobal('document', { querySelector: () => (open ? {} : null), activeElement: null, documentElement: {}, addEventListener: () => undefined });
  return () => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  };
});

const ws = (id: string): HubWorkspace => ({ id, name: id, peers: false });

function page(o: { tabKeys?: boolean; workspaces?: string[]; editors?: Record<string, FormatEditor>; coreList?: boolean } = {}) {
  const did: string[] = [];
  const say = (what: string) => () => void did.push(what);
  const undo = vi.fn((redo: boolean) => (did.push(redo ? 'redo' : 'undo'), true));
  const state = testShellState({
    layout: shallowRef(L.single({ kind: 'file', path: 'a.md' })), hub: shallowRef((o.workspaces ?? ['one', 'two']).map(ws)), chosen: ref('one'),
    fileOps: () => ({ undo }) as unknown as FileOps,
  });
  const [helpOpen, settingsOpen, pageAlone] = [ref(false), ref(false), ref(false)];
  const component = vi.fn((_e: KeyboardEvent) => false);
  const typed = ref(false);
  const yours = makeYourSettings({ changed: () => undefined });
  const shortcuts = useShortcuts({ inBrowser: false, yours });
  onTestFinished(() => shortcuts.resetAll());
  shortcuts.resetAll();
  shortcuts.register(state.keys, () => o.editors ?? {});
  withShellState(state, () => {
    useAppKeys({
      shell: () => ({}) as never, helpOpen, settingsOpen, pageAlone, navigationDrawn: () => true, navHidden: ref(false), setNavHidden: (h) => did.push(`nav ${h}`),
      updateWaiting: ref(null), showReleaseNotes: say('notes'), openSettings: say('settings'), toggleHelp: say('help'), newDocument: say('new'),
      splitPane: (side) => did.push(`split ${side}`), goTab: (dir) => did.push(`go ${dir}`), tabKeys: o.tabKeys ?? true,
      stepTab: (s) => did.push(`tab ${s}`), showTabAt: (n) => did.push(`tab at ${n}`), stepPane: (s) => did.push(`pane ${s}`),
      commandKey: component, commandsTyped: () => typed.value,
    } as AppKeysContext);
    useWorkspaceKeys({ inBrowser: false, settingsOpen: () => settingsOpen.value, open: (id) => did.push(`open ${id}`), yours });
    useAppCommands({
      activeTab: () => null, stillThere: () => true, newDocumentKeys: () => undefined, canAddWorkspace: () => false, tabKeys: () => true, workspaces: () => [],
      navigationDrawn: () => false, navHidden: ref(false), type: () => ({ id: 'md' }), viewing: () => null, document: () => null, showSource: ref(false), formatBar: ref(true),
      setFormatBar: (shown: boolean) => did.push(`bar ${shown}`), readOnly: () => false, conflicts: () => 0, formatMenu: () => [], coreKeys: (id: string) => shortcuts.keysOf(id), editorKeys: (k: string) => k,
      featureCommands: () => [],
    } as unknown as AppCommandsContext);
  });
  return { keys: state.keys, did, state, helpOpen, settingsOpen, pageAlone, component, typed, shortcuts };
}
/** A dialog over the page, until the test ends or it is let go of. */
function dialog(): () => void {
  const off = holdKeys();
  onTestFinished(off);
  return off;
}

describe('the page’s keys, in one place (1000 S8)', () => {
  it('do the app’s own, each its default prevented; while a dialog is open they wait, but for the sheet’s own', () => {
    const p = page();
    for (const e of [key(',', { mod: true }), key(',', { mod: true, alt: true }), key('/', { mod: true }), key('n', { mod: true, alt: true }), key('\\', { mod: true }), key("'", { mod: true }), key("'", { mod: true, shift: true }), key('z', { mod: true }), key('y', { mod: true })]) {
      expect(press(p.keys, e).defaultPrevented, e.key).toBe(true);
    }
    expect(p.did).toEqual(['settings', 'settings', 'help', 'new', 'nav true', 'split right', 'split down', 'undo', 'redo']);
    p.did.length = 0;
    dialog();
    press(p.keys, key(',', { mod: true }));
    press(p.keys, key('/', { mod: true }));
    expect(p.did).toEqual([]);
    p.helpOpen.value = true;
    press(p.keys, key('/', { mod: true }));
    press(p.keys, key('n', { mod: true, alt: true }));
    expect(p.did).toEqual(['help']);
  });

  it('pass over a key something on the page took, and ⌘Z where text is typed', () => {
    const p = page();
    press(p.keys, key('/', { mod: true }), (e) => e.preventDefault());
    expect(press(p.keys, key('z', { mod: true, target: { tagName: 'TEXTAREA' } })).defaultPrevented).toBe(false);
    expect(p.did).toEqual([]);
  });

  it('go back and forward, and among the tabs, before anything on the page has the key', () => {
    const p = page();
    const editor = vi.fn();
    const back = mac ? key('ArrowLeft', { mod: true, ctrl: true }) : key('ArrowLeft', { alt: true });
    press(p.keys, back, editor);
    press(p.keys, key('Tab', { ctrl: true }), editor);
    press(p.keys, key('`', { ctrl: true, shift: true }), editor);
    press(p.keys, mac ? key('3', { ctrl: true }) : key('3', { alt: true }), editor);
    expect(p.did).toEqual(['go -1', 'tab 1', 'pane -1', 'tab at 3']);
    expect(editor).not.toHaveBeenCalled();
    // The page alone: no other pane to go to; a dialog: none of them.
    p.pageAlone.value = true;
    press(p.keys, key('`', { ctrl: true }), editor);
    expect(editor).toHaveBeenCalledTimes(1);
    dialog();
    press(p.keys, key('Tab', { ctrl: true }), editor);
    expect(p.did).toHaveLength(4);
    // A browser's own.
    const b = page({ tabKeys: false });
    press(b.keys, key('Tab', { ctrl: true }));
    expect(b.did).toEqual([]);
  });

  it('open a workspace by its key, in Settings alone over the page too; a component’s command where there is none in that place', () => {
    const p = page();
    press(p.keys, key('2', { mod: true }));
    expect(p.did).toEqual(['open two']);
    press(p.keys, key('5', { mod: true }));
    expect(p.component).toHaveBeenCalledTimes(1);
    dialog();
    press(p.keys, key('2', { mod: true }));
    expect(p.did).toHaveLength(1);
    p.settingsOpen.value = true;
    press(p.keys, key('2', { mod: true }));
    expect(p.did).toEqual(['open two', 'open two']);
    dialog();
    press(p.keys, key('2', { mod: true }));
    expect(p.did).toHaveLength(2);
  });

  it('do the app’s commands by the keys you gave them, and leave the rest to the components’', () => {
    const p = page();
    p.shortcuts.set('core:format-bar', 'Mod-Shift-u', '');
    expect(press(p.keys, key('u', { mod: true, shift: true })).defaultPrevented).toBe(true);
    expect(p.did).toEqual(['bar false']);
    expect(p.component).not.toHaveBeenCalled();
    press(p.keys, key('u', { mod: true, alt: true }));
    expect(p.component).toHaveBeenCalledTimes(1);
  });

  it('look at a key that only types where a component’s command has such keys, else at none (0831 R5)', () => {
    const p = page();
    press(p.keys, key('a'));
    expect(p.component).not.toHaveBeenCalled();
    p.typed.value = true;
    press(p.keys, key('a'));
    expect(p.component).toHaveBeenCalledTimes(1);
  });

  it('keep Backspace from going back a page, over a dialog too, and leave it to a field', () => {
    const p = page();
    dialog();
    expect(press(p.keys, key('Backspace')).defaultPrevented).toBe(true);
    expect(press(p.keys, key('Backspace', { target: { tagName: 'TEXTAREA' } })).defaultPrevented).toBe(false);
  });

  it('hand an editor’s key given away to the page, and a new one to the editor as its own (0526)', () => {
    vi.stubGlobal('KeyboardEvent', class { defaultPrevented = false; constructor(readonly type: string, init: object) { Object.assign(this, init); } });
    const got: string[] = [];
    const target = { tagName: 'DIV', isContentEditable: true, closest: () => ({}), dispatchEvent: (e: KeyboardEvent) => got.push(e.key) };
    const editor = vi.fn();
    const p = page();
    // Bold's ⌘B given to the formatting bar: the page's, never the editor's.
    p.shortcuts.set('core:format-bar', 'Mod-b', '');
    const e = press(p.keys, key('b', { mod: true, target }), editor);
    expect(p.did).toEqual(['bar false']);
    expect(e).toMatchObject({ defaultPrevented: true, stopped: 'here' });
    expect(editor).not.toHaveBeenCalled();
    // Italic on ⇧⌘I: handed over as ⌘I; ⌘I itself nobody's.
    p.shortcuts.set('editor:Mod-i', 'Mod-Shift-i', 'Mod-i');
    press(p.keys, key('i', { mod: true, shift: true, target }), editor);
    expect(got).toEqual(['i']);
    press(p.keys, key('i', { mod: true, target }), editor);
    expect(editor).not.toHaveBeenCalled();
    // Outside an editor, nothing of it.
    press(p.keys, key('i', { mod: true }), editor);
    expect(editor).toHaveBeenCalledTimes(1);
  });

  it('leave the page alone by Escape before the editor has it, but not under a menu (0120)', () => {
    const keys = makePageKeys();
    const alone = ref(true);
    withShellState(testShellState({ keys }), () => usePageAlone({ pageAlone: alone, setPageAlone: (on) => (alone.value = on), view: () => null, shown: () => true }));
    const editor = vi.fn();
    open = true;
    press(keys, key('Escape'), editor);
    expect(alone.value).toBe(true);
    open = false;
    press(keys, key('Escape'), editor);
    expect(alone.value).toBe(false);
    expect(editor).toHaveBeenCalledTimes(1);
  });

  it('close the drawer by Escape, a peek with it (0294, 0490)', () => {
    vi.stubGlobal('window', { innerWidth: 390, addEventListener: () => undefined });
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => undefined }));
    const keys = makePageKeys();
    const nav = withShellState(testShellState({ keys }), () => useNavColumn({ drawn: () => true, focusPage: () => undefined }));
    const peek = vi.fn(() => true);
    keys.register('peek', { hear: peek });
    nav.setNavHidden(false);
    press(keys, key('Escape'), (e) => e.preventDefault());
    expect(nav.navHidden.value).toBe(false);
    press(keys, key('Escape'));
    expect(nav.navHidden.value).toBe(true);
    expect(peek).toHaveBeenCalledTimes(1);
  });
});

describe('keys two would have (1000 S8)', () => {
  it('are none of the app’s own', () => {
    expect(page().keys.clashes.value).toEqual([]);
  });

  it('are refused the one that asks after, and it does not hear them; its others it does', () => {
    const keys = makePageKeys();
    const heard: string[] = [];
    keys.register('core', { keys: () => [{ keys: 'Shift-Mod-U', by: 'the bar' }, { keys: 'Mod-j', by: 'the join' }], hear: (e) => (heard.push(`core ${e.key}`), true) });
    keys.register('app', { keys: () => [{ keys: 'Mod-Shift-u', by: 'the app (up)' }], hear: () => (heard.push('app'), false) });
    expect(keys.clashes.value).toEqual([{ place: 'core', keys: 'Shift-Mod-U', asked: 'the bar', by: 'the app (up)' }]);
    press(keys, key('u', { mod: true, shift: true }));
    press(keys, key('j', { mod: true }));
    expect(heard).toEqual(['app', 'app', 'core j']);
    expect(() => keys.register('core', {})).toThrow('have a hearer for core already');
  });

  it('are refused a component, told whose they are: the app’s, the menu’s, the browser’s, an editor’s, one you gave (0189, 0526)', async () => {
    const p = page({ editors: { md: { label: 'Markdown', help: [{ group: 'Text', does: 'Bold', keys: ['Mod-b'] }] } } });
    const wants = { open: 'Mod-o', all: 'Mod-a', fresh: 'Mod-n', fine: 'Mod-Alt-y', tab: 'Ctrl-Tab', pane: 'Ctrl-`', third: 'Alt-3', space: 'Ctrl-Mod-4', help: 'Mod-/', source: 'Mod-Alt-s', redo: 'Mod-y', bold: 'Mod-b', bar: 'Mod-Shift-u' };
    const commands = commandsOf({ id: 'grabby' }, 'Grabby', { menus: [{ commands: Object.entries(wants).map(([id, keys]) => ({ id, label: id, keys, run: () => undefined })) }] });
    const refused = () => Object.fromEntries(claimKeys(commands, p.keys.taken.value).refused.map((r) => [r.command.id, r.by]));
    const by = {
      open: 'the app or the browser (openFolder)', all: 'the app or the browser (selectAll)', fresh: 'the app or the browser (newDocument)',
      tab: 'the app or the browser (nextTab)', pane: 'the app or the browser (nextPane)', third: 'the app (tab 3)', space: 'the app (workspace 4)',
      help: 'the app (help)', source: 'the app (source)', redo: 'the app (redo)', bold: 'the md editor (Bold)',
    };
    expect(refused()).toEqual(by);
    // As you change them: ⇧⌘U given to the formatting bar, the editor's ⌘B given up.
    p.shortcuts.set('core:format-bar', 'Mod-Shift-u', '');
    p.shortcuts.set('editor:Mod-b', '', 'Mod-b');
    await nextTick();
    const { bold: _, ...rest } = by;
    expect(refused()).toEqual({ ...rest, bar: 'the app (format-bar)' });
  });
});
