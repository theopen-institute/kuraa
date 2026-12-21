import { describe, expect, it } from 'vitest';
import type { FeatureMenuItem, NavigationView, ShellCommand, ShellSearch, Surface } from '@kuraa-writer/page-kit';
import { claimKeys, commandHelp, commandsOf, menuItem, normalKeys, takenKeys, type CommandSources } from '../src/commands.js';

/** A feature's commands (`shell.menus`) and surfaces, as the shell reads them from its points (0417 §1, §2). */
const sources = (commands: ShellCommand[], o: CommandSources = {}): CommandSources => ({ menus: [{ commands }], ...o });
const mount = () => () => undefined;

const notes = { id: 'notes' };
const notesSources = sources(
  [
    { id: 'note', label: 'Note', keys: 'Mod-Alt-n', about: 'editor', help: 'Note the selection' },
    { id: 'quiet', label: 'Quiet', keys: 'Mod-Alt-q', help: false },
    { id: 'plain', label: 'Plain' },
  ],
  { surfaces: [{ id: 'notes.list', label: 'Notes', about: 'document', place: { region: 'beside' }, opens: { keys: 'Alt-Mod-K' }, mount } as Surface] },
);

describe('features’ commands (0091)', () => {
  it('are refused keys the desktop app’s menu, the browser and editing keep, as the app’s own are (0189)', () => {
    const grabby = sources([
      { id: 'open', label: 'Open', keys: 'Mod-o' },
      { id: 'all', label: 'All', keys: 'Mod-a' },
      { id: 'fresh', label: 'Fresh', keys: 'Mod-n' },
      { id: 'fine', label: 'Fine', keys: 'Mod-Alt-y' },
      // The tabs' and the panes' (0993), the app's and a browser's.
      { id: 'tab', label: 'Tab', keys: 'Ctrl-Tab' },
      { id: 'pane', label: 'Pane', keys: 'Ctrl-`' },
      { id: 'third', label: 'Third', keys: 'Alt-3' },
    ]);
    const { refused } = claimKeys(commandsOf({ id: 'grabby' }, 'Grabby', grabby), takenKeys({}));
    expect(refused.map((r) => [r.command.id, r.by])).toEqual([
      ['open', 'the app or the browser (openFolder)'],
      ['all', 'the app or the browser (selectAll)'],
      ['fresh', 'the app or the browser (newDocument)'],
      ['tab', 'the app or the browser (nextTab)'],
      ['pane', 'the app or the browser (nextPane)'],
      ['third', 'the app (tab 3)'],
    ]);
  });

  it('are a feature’s own and one for each of its surfaces opened by keys (0417 §2)', () => {
    const list = commandsOf(notes, 'Notes', notesSources);
    expect(list.map((c) => [c.id, c.about, c.surface ?? null])).toEqual([
      ['note', 'editor', null], ['quiet', 'workspace', null], ['plain', 'workspace', null], ['list', 'document', 'notes.list'],
    ]);
  });

  it('include a search’s, whose keys put the cursor in navigation’s field (0156), listed on the sheet', () => {
    const search = { placeholder: 'Search', keys: 'Mod-Shift-f', help: 'Search every file', mount } as ShellSearch;
    const list = commandsOf({ id: 'finder' }, 'Finding your way', { search });
    expect(list.map((c) => [c.id, c.keys, c.search ?? null])).toEqual([['search', 'Mod-Shift-f', true]]);
    expect(commandHelp(list)).toEqual([{ group: 'Finding your way', does: 'Search every file', keys: ['Mod-Shift-f'] }]);
  });

  it('include one for each navigation view (its contributions to shell.views), whose keys show it (0176), listed on the sheet where it has keys', () => {
    const views = [
      { id: 'files', label: 'Files', keys: 'Mod-Shift-e', help: 'Show the files', mount },
      { id: 'plain', label: 'Plain', mount },
    ] as NavigationView[];
    // A command of its own may not pass for a view's.
    const list = commandsOf({ id: 'tree' }, 'Files', sources([{ id: 'view:files', label: 'Not a view' }], { views }));
    expect(list.map((c) => [c.id, c.keys ?? null, c.view ?? null, c.help])).toEqual([
      ['view:files', 'Mod-Shift-e', 'files', 'Show the files'],
      ['view:plain', null, 'plain', 'Show Plain'],
    ]);
    expect(commandHelp(list)).toEqual([{ group: 'Files', does: 'Show the files', keys: ['Mod-Shift-e'] }]);
  });

  it('compare keys however they are written', () => {
    expect(normalKeys('Alt-Mod-K')).toBe(normalKeys('Mod-Alt-k'));
    expect(normalKeys('Cmd-Option-k')).toBe('Mod-Alt-k');
    expect(normalKeys('Mod-Shift-f')).not.toBe(normalKeys('Mod-f'));
    expect(normalKeys('Shift-F10')).toBe('Shift-F10');
  });

  it('keep keys for the first to claim them, never what the app or a format has', () => {
    const other = sources([{ id: 'grab', label: 'Grab', keys: 'Mod-Alt-K' }, { id: 'undo', label: 'Undo', keys: 'Mod-z' }]);
    const { bound, refused } = claimKeys([...commandsOf(notes, 'Notes', notesSources), ...commandsOf({ id: 'other' }, 'Other', other)], [{ keys: 'Mod-z', by: 'the app (undo)' }]);
    expect(refused.map((r) => [r.command.id, r.by])).toEqual([['grab', 'the feature notes (list)'], ['undo', 'the app (undo)']]);
    expect(bound.map((c) => c.id)).toEqual(['note', 'quiet', 'plain', 'list']);
  });

  it('list their keys on the sheet, under the feature’s heading, unless they say not to', () => {
    expect(commandHelp(commandsOf(notes, 'Notes', notesSources))).toEqual([
      { group: 'Notes', does: 'Note the selection', keys: ['Mod-Alt-n'] },
      { group: 'Notes', does: 'Notes', keys: ['Alt-Mod-K'] },
    ]);
  });

  it('fill menu items that name them', () => {
    const list = commandsOf(notes, 'Notes', notesSources);
    const ran: string[] = [];
    const find = (id: string) => list.find((c) => c.id === id);
    const item = menuItem({ command: 'list', testid: 'menu-notes' }, find, (c) => ran.push(c.id)) as FeatureMenuItem;
    expect([item.label, item.keys, item.testid]).toEqual(['Notes', 'Alt-Mod-K', 'menu-notes']);
    item.run();
    expect(ran).toEqual(['list']);
    expect((menuItem({ command: 'note', label: 'Note this' }, find, () => undefined) as FeatureMenuItem).label).toBe('Note this');
    const note = { note: 'R ready' };
    expect(menuItem(note, find, () => undefined)).toBe(note);
    expect(menuItem({ command: 'missing' }, find, () => undefined)).toBeNull();
    const own = { label: 'Own', run: () => undefined };
    expect(menuItem(own, find, () => undefined)).toBe(own);
  });
});
