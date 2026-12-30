// The pure logic of decision 0044: errors in plain words with the original kept,
// counts with their plurals, keys as people read them and as handlers match
// them, the file tree's keys, and the shortcuts sheet.
import { describe, expect, it } from 'vitest';
import type { FormatEditor, HelpItem } from '@kuraa-writer/prosemirror-kit';
import { ApiError } from '../src/api.js';
import { explain } from '../src/errors.js';
import { count, plural, S } from '../src/strings.js';
import { backspaceGoesBack, keyLabel, keyMatches, tabKeyOf } from '../src/keys.js';
import { helpMatches, helpSheet } from '../src/help.js';

describe('errors in plain words', () => {
  it('says the common ones plainly by the kind the host says they are (0325), and keeps what was said for Details', () => {
    const said = "git push failed (128): fatal: unable to access 'https://github.com/a/b.git/': Could not resolve host: github.com";
    const git = explain(new ApiError(500, said, { error: said, kind: 'remote-unreachable' }));
    expect(git.text).toBe(S.errors.remoteUnreachable);
    expect(git.details).toContain('Could not resolve host');
    expect(explain(new ApiError(500, 'x', { kind: 'git-busy' })).text).toBe(S.errors.gitBusy);
    expect(explain(new ApiError(500, 'x', { kind: 'disk-full' })).text).toBe(S.errors.diskFull);
    // Git's own words are the host's to read: here, without a kind, they are hidden behind Details.
    expect(explain(new Error('fatal: Could not resolve host: github.com')).text).toBe(S.errors.generic);
    // A kind the page has no words for: said as the message is.
    expect(explain(new ApiError(500, 'Give it a name.', { kind: 'later' })).text).toBe('Give it a name.');
  });

  it('knows a host that cannot be reached, and an access code turned down, by their status', () => {
    expect(explain(new ApiError(0, 'Cannot reach the host at http://x: Failed to fetch')).text).toBe(S.errors.unreachable);
    expect(explain(new ApiError(401, 'Unauthorized')).text).toBe(S.errors.accessCode);
  });

  it('shows a message that already reads as a sentence as it is', () => {
    expect(explain(new ApiError(403, 'Making invitations from the app is turned off on this host'))).toEqual({ text: 'Making invitations from the app is turned off on this host', details: null });
    expect(explain('Name the workspace.')).toEqual({ text: 'Name the workspace.', details: null });
  });

  it('shows the host’s own sentence where it leads, git’s words after it under Details', () => {
    const hint = 'github.com needs a token, and this computer has none. Add one in Settings › Workspace › Personal backup.';
    const git = "fatal: could not read Username for 'https://github.com': terminal prompts disabled";
    expect(explain(new ApiError(500, `${hint}\n${git}`, { kind: 'remote-auth' }))).toEqual({ text: hint, details: git });
    // A program's output on its first line is not a lead.
    expect(explain(new Error(`${git}\n${hint}`)).text).toBe(S.errors.generic);
  });

  it('hides output that is not for people behind Details', () => {
    const e = explain(new Error('TypeError: x is undefined\n    at foo (app.js:1:2)'));
    expect(e.text).toBe(S.errors.generic);
    expect(e.details).toContain('TypeError');
    expect(explain(null)).toEqual({ text: S.errors.generic, details: null });
  });
});

describe('counts', () => {
  it('uses the plural rules, not a hand-made "s"', () => {
    expect(count(1, 'file', 'files')).toBe('1 file');
    expect(count(0, 'file', 'files')).toBe('0 files');
    expect(count(2, 'match', 'matches')).toBe('2 matches');
    expect(count(1200, 'change', 'changes')).toBe('1,200 changes');
    expect(plural(1, 'part differs', 'parts differ')).toBe('part differs');
    expect(S.offline.unsent(4)).toBe('4 changes to send.');
  });
});

describe('keys', () => {
  it('shows keys for the system', () => {
    expect(keyLabel('Mod-Shift-f', true)).toBe('⇧⌘F');
    expect(keyLabel('Mod-Shift-f', false)).toBe('Ctrl+Shift+F');
    expect(keyLabel('Mod-Alt-o', true)).toBe('⌥⌘O');
    expect(keyLabel('Mod-Shift-Enter', true)).toBe('⇧⌘↩');
    expect(keyLabel('Shift-F10', false)).toBe('Shift+F10');
    expect(keyLabel('Mod-/', false)).toBe('Ctrl+/');
    expect(keyLabel('Mod-Shift-.', true)).toBe('⇧⌘.');
  });

  it('matches key events as the handlers need, whatever ⌥ does to the character', () => {
    const e = (key: string, code: string, mods: Partial<Record<'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey', boolean>> = {}) =>
      ({ key, code, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...mods });
    expect(keyMatches(e('ø', 'KeyO', { metaKey: true, altKey: true }), 'Mod-Alt-o')).toBe(true);
    // A letter by the layout, as the editor takes it: ⌃Y on a German keyboard (the key a US one has Z on) is ⌃Y, not ⌃Z.
    expect(keyMatches(e('y', 'KeyZ', { ctrlKey: true }), 'Mod-z')).toBe(false);
    expect(keyMatches(e('y', 'KeyZ', { ctrlKey: true }), 'Mod-y')).toBe(true);
    expect(keyMatches(e('z', 'KeyY', { ctrlKey: true }), 'Mod-z')).toBe(true);
    // A layout that is not Latin: by the physical key.
    expect(keyMatches(e('я', 'KeyZ', { ctrlKey: true }), 'Mod-z')).toBe(true);
    expect(keyMatches(e('o', 'KeyO', { metaKey: true }), 'Mod-Alt-o')).toBe(false);
    expect(keyMatches(e('F', 'KeyF', { ctrlKey: true, shiftKey: true }), 'Mod-Shift-f')).toBe(true);
    expect(keyMatches(e('f', 'KeyF', { ctrlKey: true }), 'Mod-Shift-f')).toBe(false);
    expect(keyMatches(e(',', 'Comma', { metaKey: true }), 'Mod-,')).toBe(true);
    // A slash typed with Shift (some keyboards) is still ⌘/.
    expect(keyMatches(e('/', 'Digit7', { metaKey: true, shiftKey: true }), 'Mod-/')).toBe(true);
    expect(keyMatches(e('/', 'Slash'), 'Mod-/')).toBe(false);
    // ⌘\ (0168) by its key, where the layout types something else there (# on a German keyboard).
    expect(keyMatches(e('\\', 'Backslash', { metaKey: true }), 'Mod-\\')).toBe(true);
    expect(keyMatches(e('#', 'Backslash', { ctrlKey: true }), 'Mod-\\')).toBe(true);
    expect(keyMatches(e('\\', 'Backslash'), 'Mod-\\')).toBe(false);
    expect(keyLabel('Mod-\\', true)).toBe('⌘\\');
    expect(keyLabel('Mod-\\', false)).toBe('Ctrl+\\');
  });

  it('takes AltGr for typing, not for Ctrl+Alt (0136)', () => {
    const e = (key: string, code: string, altGraph: boolean | null, mods: Partial<Record<'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey', boolean>> = {}) => ({
      key, code, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...mods,
      ...(altGraph === null ? {} : { getModifierState: (k: string) => k === 'AltGraph' && altGraph }),
    });
    const both = { ctrlKey: true, altKey: true };
    // Windows tells AltGr as Ctrl and Alt: a Polish keyboard's ó, a German one's @ and a French one's <.
    expect(keyMatches(e('ó', 'KeyO', true, both), 'Mod-Alt-o', true)).toBe(false);
    expect(keyMatches(e('ó', 'KeyO', false, both), 'Mod-Alt-o', true)).toBe(false);
    expect(keyMatches(e('ó', 'KeyO', null, both), 'Mod-Alt-o', true)).toBe(false);
    expect(keyMatches(e('<', 'Comma', false, both), 'Mod-Alt-,', true)).toBe(false);
    expect(keyMatches(e('ķ', 'KeyK', true, both), 'Mod-Alt-k')).toBe(false);
    // Ctrl+Alt themselves still are the shortcut, on Windows and elsewhere.
    expect(keyMatches(e('o', 'KeyO', false, both), 'Mod-Alt-o', true)).toBe(true);
    expect(keyMatches(e('O', 'KeyO', false, { ...both, shiftKey: true }), 'Mod-Alt-Shift-o', true)).toBe(true);
    expect(keyMatches(e(',', 'Comma', false, both), 'Mod-Alt-,', true)).toBe(true);
    expect(keyMatches(e('ArrowUp', 'ArrowUp', false, both), 'Mod-Alt-ArrowUp', true)).toBe(true);
    // Off Windows the physical key decides, as ⌥ changes the character on a Mac.
    expect(keyMatches(e('ø', 'KeyO', false, { metaKey: true, altKey: true }), 'Mod-Alt-o', false)).toBe(true);
    expect(keyMatches(e('ø', 'KeyO', false, both), 'Mod-Alt-o', false)).toBe(true);
  });
});

describe('the tabs’ and the panes’ keys (0993)', () => {
  const e = (key: string, code: string, mods: Partial<Record<'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey', boolean>> = {}) =>
    ({ key, code, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...mods });

  it('⌃Tab and ⌃⇧Tab the next and the previous tab, ⌃` and ⌃⇧` the next and the previous pane, on every system', () => {
    for (const mac of [true, false]) {
      expect(tabKeyOf(e('Tab', 'Tab', { ctrlKey: true }), mac)).toEqual({ tab: 1 });
      expect(tabKeyOf(e('Tab', 'Tab', { ctrlKey: true, shiftKey: true }), mac)).toEqual({ tab: -1 });
      expect(tabKeyOf(e('`', 'Backquote', { ctrlKey: true }), mac)).toEqual({ pane: 1 });
      // ⇧` types ~: the key, by its place.
      expect(tabKeyOf(e('~', 'Backquote', { ctrlKey: true, shiftKey: true }), mac)).toEqual({ pane: -1 });
      // Tab alone is typing's, and ⌘ never one of these.
      expect(tabKeyOf(e('Tab', 'Tab'), mac)).toBeNull();
      expect(tabKeyOf(e('Tab', 'Tab', { ctrlKey: true, metaKey: true }), mac)).toBeNull();
    }
    expect(keyLabel('Ctrl-Shift-Tab', true)).toBe('⌃⇧⇥');
    expect(keyLabel('Ctrl-`', false)).toBe('Ctrl+`');
  });

  it('⌥⌘ (Ctrl+Alt) and an arrow the pane on that side, with ⇧ the pane moved; ⌃⇧⇞ and ⌃⇧⇟ the tab moved (1117)', () => {
    const arrow = e('ArrowLeft', 'ArrowLeft', { altKey: true });
    expect(tabKeyOf({ ...arrow, metaKey: true }, true)).toEqual({ toward: 'left' });
    expect(tabKeyOf({ ...arrow, metaKey: true, shiftKey: true }, true)).toEqual({ movePane: 'left' });
    expect(tabKeyOf({ ...arrow, ctrlKey: true }, false)).toEqual({ toward: 'left' });
    // ⌃⌥ is VoiceOver's on a Mac; Windows' own key never one.
    expect(tabKeyOf({ ...arrow, ctrlKey: true }, true)).toBeNull();
    expect(tabKeyOf({ ...arrow, metaKey: true }, false)).toBeNull();
    for (const mac of [true, false]) {
      expect(tabKeyOf(e('PageUp', 'PageUp', { ctrlKey: true, shiftKey: true }), mac)).toEqual({ moveTab: -1 });
      expect(tabKeyOf(e('PageDown', 'PageDown', { ctrlKey: true, shiftKey: true }), mac)).toEqual({ moveTab: 1 });
    }
  });

  it('a tab by its place: ⌃1–⌃9 on a Mac, Alt+1–9 elsewhere; ⌘1–⌘9 (Ctrl+1–9) the workspaces’', () => {
    expect(tabKeyOf(e('3', 'Digit3', { ctrlKey: true }), true)).toEqual({ at: 3 });
    expect(tabKeyOf(e('9', 'Digit9', { ctrlKey: true }), true)).toEqual({ at: 9 });
    expect(tabKeyOf(e('3', 'Digit3', { metaKey: true }), true)).toBeNull();
    expect(tabKeyOf(e('3', 'Digit3', { altKey: true }), false)).toEqual({ at: 3 });
    expect(tabKeyOf(e('3', 'Digit3', { ctrlKey: true }), false)).toBeNull();
    // ⌃⌥ is AltGr on Windows, ⌥⌘1–3 the headings'.
    expect(tabKeyOf(e('3', 'Digit3', { ctrlKey: true, altKey: true }), false)).toBeNull();
  });

  it('on the sheet in the app alone, where a browser keeps them for its own tabs', () => {
    const keys = (tabKeys: boolean) => helpSheet({}, { tabKeys }).flatMap((g) => g.items.flatMap((i) => i.keys ?? []));
    expect(keys(true)).toEqual(expect.arrayContaining(['Ctrl-Tab', 'Ctrl-Shift-Tab', 'Ctrl-`', 'Ctrl-Shift-`']));
    expect(keys(false)).not.toContain('Ctrl-Tab');
  });
});

describe('the shortcuts sheet', () => {
  it('lists each module’s lines once, grouped as they group them, then the client’s keys', () => {
    const md: FormatEditor = { label: 'Markdown', help: [{ group: 'Text', type: '**bold**', keys: ['Mod-b'], does: 'Bold' }] };
    const rmd: FormatEditor = { label: 'R Markdown', help: [...md.help!, { group: 'Notes', type: '^[text]', does: 'Inline note' }] };
    // A component's line in the client's group (Search's, 0089) is listed in it.
    const search = { label: 'Search', help: [{ group: S.help.findYourWay, does: 'Search every file', keys: ['Mod-Shift-f'] }] } as FormatEditor;
    // The file list's keys are the file tree's (0087): in the client's group of that name.
    const files = { label: 'File tree', help: [{ group: S.help.tree, does: 'Rename', keys: ['F2'] }] } as FormatEditor;
    const sheet = helpSheet({ md, rmd, search, files });
    expect(sheet.map((g) => g.title).slice(0, 2)).toEqual(['Text', 'Notes']);
    expect(sheet[0]!.items).toHaveLength(1);
    expect(sheet.slice(0, 2).every((g) => !g.app)).toBe(true);
    const keys = sheet.filter((g) => g.app).flatMap((g) => g.items.flatMap((i) => i.keys ?? []));
    expect(keys).toEqual(expect.arrayContaining(['Mod-/', 'Mod-,', 'Mod-Shift-f', 'F2']));
    // Find's keys are its feature's (0313), and a chunk's run keys the code component's (0322): no longer the client's.
    expect(keys).not.toContain('Mod-f');
    expect(keys).not.toContain('Mod-Enter');
  });

  it('lists a module’s line in the client’s group of the same title, first', () => {
    const rmd: FormatEditor = { label: 'R Markdown', help: [{ group: S.help.app, keys: ['Mod-Alt-i'], does: 'New R chunk' }] };
    const sheet = helpSheet({ rmd });
    expect(sheet.filter((g) => g.title === S.help.app)).toHaveLength(1);
    const app = sheet.find((g) => g.title === S.help.app)!;
    expect(app.app).toBe(true);
    expect(app.items[0]!.does).toBe('New R chunk');
    expect(app.items.map((i) => i.does)).toContain(S.help.undo);
  });

  it('filters by what a line is, its note, its cue or its keys as shown', () => {
    const link: HelpItem = { group: 'Text', does: 'Link', type: '[text](url)', keys: ['Mod-k'], note: 'opens with a click' };
    const label = (k: string) => (k === 'Mod-k' ? '⌘K' : k);
    expect(helpMatches(link, '', label)).toBe(true);
    expect(helpMatches(link, 'LINK', label)).toBe(true);
    expect(helpMatches(link, 'click', label)).toBe(true);
    expect(helpMatches(link, '](url', label)).toBe(true);
    expect(helpMatches(link, '⌘k', label)).toBe(true);
    expect(helpMatches(link, 'text link', label)).toBe(true);
    expect(helpMatches(link, 'bold', label)).toBe(false);
  });
});

describe('Backspace where no text is typed', () => {
  const press = (target: object | null, more: Partial<KeyboardEvent> = {}) =>
    backspaceGoesBack({ key: 'Backspace', metaKey: false, ctrlKey: false, altKey: false, defaultPrevented: false, target: target as EventTarget | null, ...more });
  const el = (tagName: string, o: object = {}) => ({ tagName, isContentEditable: false, ...o });

  it('is kept from going back a page: a read-only editor, a button, the page itself (the desktop app went back to its starting page)', () => {
    expect(press(el('DIV', { contentEditable: 'false' }))).toBe(true);
    expect(press(el('BUTTON'))).toBe(true);
    expect(press(el('BODY'))).toBe(true);
    expect(press(null)).toBe(true);
    expect(press(el('INPUT', { type: 'checkbox' }))).toBe(true);
    expect(press(el('INPUT', { type: 'text', readOnly: true }))).toBe(true);
    expect(press(el('TEXTAREA', { disabled: true }))).toBe(true);
    // ⇧Backspace would go forward.
    expect(press(el('DIV'), { shiftKey: true })).toBe(true);
  });

  it('deletes where text is typed, and leaves ⌘, ⌃ and ⌥ Backspace and other keys to whoever has them', () => {
    expect(press(el('DIV', { isContentEditable: true }))).toBe(false);
    expect(press(el('INPUT', { type: 'text' }))).toBe(false);
    expect(press(el('INPUT', { type: 'search' }))).toBe(false);
    expect(press(el('TEXTAREA'))).toBe(false);
    expect(press(el('DIV'), { metaKey: true })).toBe(false);
    expect(press(el('DIV'), { ctrlKey: true })).toBe(false);
    expect(press(el('DIV'), { altKey: true })).toBe(false);
    expect(press(el('DIV'), { key: 'Delete' })).toBe(false);
    expect(press(el('DIV'), { defaultPrevented: true })).toBe(false);
  });
});
