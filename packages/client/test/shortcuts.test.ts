import { describe, expect, it } from 'vitest';
import { keydownHandler } from 'prosemirror-keymap';
import type { FormatEditor } from '@kuraa-writer/prosemirror-kit';
import { helpSheet, keyOwners, listed } from '../src/help.js';
import { APP_KEY_DEFAULTS, APP_KEYS } from '../src/keys.js';
import { acceptable, changeable, editorSlot, keysOfPress, pressOf, useShortcuts } from '../src/shortcuts.js';
import { S } from '../src/strings.js';

const press = (o: Partial<KeyboardEvent>) => ({ key: '', code: '', metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...o });

describe('your shortcuts (0521)', () => {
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

  it('keep a slot’s default until you change it, a default you gave to another its own no more, and the app’s keys where they are read', () => {
    const sent: Record<string, string>[] = [];
    const sc = useShortcuts({ inBrowser: false, changed: (c) => sent.push(c) });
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
    sc.apply({ 'core:help': 'F1' });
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
