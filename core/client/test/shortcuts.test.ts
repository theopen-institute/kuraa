import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { keydownHandler } from 'prosemirror-keymap';
import type { FormatEditor } from '@kuraa-writer/prosemirror-kit';
import { helpSheet, keyOwners, listed } from '../src/help.js';
import { APP_KEY_DEFAULTS, APP_KEYS, keyMatches, onlyTypes, specOnlyTypes } from '../src/keys.js';
import { acceptable, changeable, editorSlot, keysOfPress, pressOf, useShortcuts } from '../src/shortcuts.js';
import { S } from '../src/strings.js';
import { makeYourSettings } from '../src/yourSettings.js';

const press = (o: Partial<KeyboardEvent>) => ({ key: '', code: '', metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...o });
/** Keys as a press says them: the key, and its place. */
const KEYS: [string, string][] = [
  ['a', 'KeyA'], ['z', 'KeyZ'], ['Z', 'KeyZ'], ['ø', 'KeyO'], ['1', 'Digit1'], ['/', 'Slash'], ['?', 'Slash'], [',', 'Comma'], ["'", 'Quote'], ['\\', 'Backslash'],
  ['Enter', 'Enter'], ['Tab', 'Tab'], [' ', 'Space'], ['Backspace', 'Backspace'], ['ArrowLeft', 'ArrowLeft'], ['Escape', 'Escape'], ['F8', 'F8'], ['F12', 'F12'],
];

describe('your shortcuts (0526)', () => {
  it('read a key press as key bindings write keys, by the key’s place where a modifier changed its character', () => {
    expect(keysOfPress(press({ key: 'B', code: 'KeyB', metaKey: true, shiftKey: true }), true)).toBe('Mod-Shift-b');
    // ⌥O types ø on a Mac; ⇧8 types *.
    expect(keysOfPress(press({ key: 'ø', code: 'KeyO', metaKey: true, altKey: true }), true)).toBe('Mod-Alt-o');
    expect(keysOfPress(press({ key: '*', code: 'Digit8', metaKey: true, shiftKey: true }), true)).toBe('Mod-Shift-8');
    expect(keysOfPress(press({ key: '<', code: 'Comma', metaKey: true, shiftKey: true }), true)).toBe('Mod-Shift-,');
    expect(keysOfPress(press({ key: 'ArrowLeft', code: 'ArrowLeft', metaKey: true, ctrlKey: true }), true)).toBe('Ctrl-Mod-ArrowLeft');
    // Ctrl is Mod off a Mac.
    expect(keysOfPress(press({ key: 'b', code: 'KeyB', ctrlKey: true }), false)).toBe('Mod-b');
    expect(keysOfPress(press({ key: 'F5', code: 'F5' }), false)).toBe('F5');
    // Only modifiers held: not yet keys.
    expect(keysOfPress(press({ key: 'Meta', code: 'MetaLeft', metaKey: true }), true)).toBeNull();
  });

  it('take keys with ⌘ or Ctrl, ⌥ on a key that types nothing, or a function key; never a character typed', () => {
    for (const k of ['Mod-b', 'Ctrl-b', 'Mod-Alt-Shift-1', 'Alt-ArrowLeft', 'F8', 'Shift-F10']) expect(acceptable(k)).toBe(true);
    for (const k of ['b', 'Shift-b', 'Alt-e', 'Enter', 'Tab', '']) expect(acceptable(k)).toBe(false);
    // An editor's Enter and Tab stay as they are; a key without any at first may be given some.
    expect(changeable('Enter')).toBe(false);
    expect(changeable('Mod-Enter')).toBe(true);
    expect(changeable('')).toBe(true);
  });

  it('tell a key that only types, which no keys but those that only type answer to (0831 R5: the page’s keys return at once)', () => {
    for (const o of [{ key: 'a' }, { key: 'A', shiftKey: true }, { key: 'Enter' }, { key: 'Tab' }, { key: ' ' }, { key: 'ArrowLeft' }]) expect(onlyTypes(press(o))).toBe(true);
    for (const o of [{ key: 'a', metaKey: true }, { key: 'a', ctrlKey: true }, { key: 'ArrowLeft', altKey: true }, { key: 'F8' }, { key: 'F19' }, { key: 'Escape' }]) expect(onlyTypes(press(o))).toBe(false);
    for (const k of ['b', 'Shift-b', 'Enter', 'Tab', 'ArrowDown']) expect(specOnlyTypes(k)).toBe(true);
    for (const k of ['Mod-b', 'Ctrl-b', 'Alt-ArrowLeft', 'F8', 'Shift-F10', 'Escape', '']) expect(specOnlyTypes(k)).toBe(false);
    // None of the app's keys, nor any you may give.
    for (const k of Object.values(APP_KEY_DEFAULTS)) expect(specOnlyTypes(k)).toBe(false);
    fc.assert(fc.property(fc.constantFrom('Mod-', 'Ctrl-', 'Alt-', 'Shift-', 'Mod-Shift-', 'Ctrl-Mod-', ''), fc.constantFrom(...KEYS.map(([k]) => k)), (mods, key) => {
      const spec = `${mods}${key}`;
      return !acceptable(spec) || !specOnlyTypes(spec);
    }));
    // A press that only types matches no keys but those that only type: whatever it is, whatever the keys.
    fc.assert(fc.property(
      fc.constantFrom(...KEYS), fc.boolean(), fc.boolean(), fc.boolean(), fc.boolean(), fc.boolean(),
      fc.constantFrom('Mod-', 'Ctrl-', 'Alt-', 'Shift-', 'Mod-Shift-', 'Ctrl-Mod-', 'Mod-Alt-', ''), fc.constantFrom(...KEYS.map(([k]) => k)),
      ([key, code], metaKey, ctrlKey, altKey, shiftKey, windows, mods, specKey) => {
        const e = press({ key, code, metaKey, ctrlKey, altKey, shiftKey });
        const spec = `${mods}${specKey}`;
        return !onlyTypes(e) || !keyMatches(e, spec, windows) || specOnlyTypes(spec);
      },
    ));
  });

  it('keep a slot’s default until you change it, a default you gave to another its own no more, and the app’s keys where they are read', () => {
    const sent: Record<string, string>[] = [];
    const yours = makeYourSettings({ changed: (c) => sent.push(c.shortcuts!) });
    const sc = useShortcuts({ inBrowser: false, yours });
    sc.resetAll();
    expect(sc.keysOf('notes:comment', 'Mod-Alt-m')).toBe('Mod-Alt-m');
    expect(APP_KEYS.menu).toBe(APP_KEY_DEFAULTS.menu);

    sc.set('core:settings', 'Mod-Shift-,', APP_KEY_DEFAULTS.menu);
    expect(APP_KEYS.menu).toBe('Mod-Shift-,');
    expect(sent.at(-1)).toEqual({ 'core:settings': 'Mod-Shift-,' });

    // Bold's ⌘B given to a command: the editor's no more, wherever it is asked.
    sc.set('notes:comment', 'Mod-b', 'Mod-Alt-m');
    expect(sc.editorKeys('Mod-b')).toBe('');
    expect(sc.keysOf('notes:comment', 'Mod-Alt-m')).toBe('Mod-b');

    // Given back its default: no change kept.
    sc.set('core:settings', 'Mod-,', APP_KEY_DEFAULTS.menu);
    expect(sc.changes.value).toEqual({ 'notes:comment': 'Mod-b' });
    expect(APP_KEYS.menu).toBe('Mod-,');

    // None.
    sc.set(editorSlot('Mod-i'), '', 'Mod-i');
    expect(sc.editorKeys('Mod-i')).toBe('');

    // Another device's change.
    yours.rows.shortcuts!.take({ 'core:help': 'F1' });
    expect(APP_KEYS.help).toBe('F1');
    expect(sc.editorKeys('Mod-b')).toBe('Mod-b');
    sc.resetAll();
    expect(APP_KEYS.help).toBe(APP_KEY_DEFAULTS.help);
  });

  it('hand an editor its module’s own key as a press its key bindings answer', () => {
    const done: string[] = [];
    const run = (name: string) => () => (done.push(name), true);
    const handler = keydownHandler({ 'Mod-b': run('bold'), 'Mod-Shift-x': run('strike'), 'Mod-Alt-1': run('h1'), 'Mod-Shift-8': run('bullets'), 'Mod-[': run('lift'), 'Mod-Shift-.': run('quote') });
    const view = { state: {}, dispatch: () => undefined } as never;
    // Mod as the key bindings take it here: ⌘ on a Mac, else Ctrl.
    const mac = typeof navigator !== 'undefined' && /Mac|iP(hone|[oa]d)/.test(navigator.platform);
    for (const k of ['Mod-b', 'Mod-Shift-x', 'Mod-Alt-1', 'Mod-Shift-8', 'Mod-[', 'Mod-Shift-.']) {
      expect(handler(view, pressOf(k, mac) as unknown as KeyboardEvent), k).toBe(true);
    }
    expect(done).toEqual(['bold', 'strike', 'h1', 'bullets', 'lift', 'quote']);
    // The other system's Mod is not this one's.
    expect(handler(view, pressOf('Mod-b', !mac) as unknown as KeyboardEvent)).toBe(false);
  });

  it('give each key on the sheet that may be changed its slot, and say who has each key', () => {
    const md: FormatEditor = {
      label: 'Markdown',
      help: [
        { group: 'Text', does: 'Bold', type: '**bold**', keys: ['Mod-b'] },
        { group: 'Editing', does: 'Next cell', keys: ['Tab'] },
      ],
    };
    const editorKeys = (k: string) => (k === 'Mod-b' ? 'Mod-Shift-b' : k);
    const sheet = helpSheet({ md }, { editorKeys, coreKeys: (id) => (id === 'core:close-pane' ? 'Mod-Alt-w' : '') });
    const lines = sheet.flatMap((g) => g.items);
    const bold = lines.find((i) => i.does === 'Bold')!;
    expect(bold.keys).toEqual(['Mod-Shift-b']);
    expect(bold.slots).toEqual([{ id: 'editor:Mod-b', keys: 'Mod-Shift-b', initial: 'Mod-b' }]);
    // Tab is typing's: on the sheet, not to be changed.
    expect(lines.find((i) => i.does === 'Next cell')!.slots).toEqual([{ id: '', keys: 'Tab', initial: 'Tab' }]);
    // The app's commands without keys: listed once given some.
    const close = lines.find((i) => i.does === S.commands.closePane)!;
    expect(listed(close)).toBe(true);
    expect(listed(lines.find((i) => i.does === S.commands.splitWindowRight)!)).toBe(false);

    const owners = keyOwners(sheet);
    expect(owners.get('Mod-Shift-b')?.slot).toBe('editor:Mod-b');
    expect(owners.get('Mod-Alt-w')?.slot).toBe('core:close-pane');
    // Undo's keys are no slot's: they stay as they are.
    expect(owners.get('Mod-z')?.slot).toBe('');
  });
});
