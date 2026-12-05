import { describe, expect, it } from 'vitest';
import { defineClientFeature, SHELL_MENUS, SHELL_PROVIDERS, type ClientFeature, type FeatureClientContext, type FeatureMenuItem, type ShellMenus, type ShellProviders } from '@kuraa/feature-kit/client';
import { claimKeys, commandHelp, commandsOf, menuItem, normalKeys, takenKeys, type CommandSources } from '../src/commands.js';
import { feature4Shell } from '../src/feature4Shell.js';

/** A feature 4 page half's commands and search, as the shell reads them (0417 step 4b: its points). */
function sources(feature: ClientFeature): CommandSources {
  const given = feature4Shell(feature, {} as FeatureClientContext);
  const menus = given.filter((c) => c.point.id === SHELL_MENUS.id).map((c) => c.contribution as ShellMenus);
  const providers = given.filter((c) => c.point.id === SHELL_PROVIDERS.id).map((c) => c.contribution as ShellProviders);
  return { menus, search: providers.find((p) => p.search)?.search ?? null };
}

const feature = defineClientFeature({
  id: 'notes',
  commands: [
    { id: 'note', label: 'Note', keys: 'Mod-Alt-n', about: 'editor', help: 'Note the selection' },
    { id: 'quiet', label: 'Quiet', keys: 'Mod-Alt-q', help: false },
    { id: 'plain', label: 'Plain' },
  ],
  panels: [{ id: 'notes', label: 'Notes', about: 'document', keys: 'Alt-Mod-K', mount: () => () => undefined }],
});

describe('features’ commands (0091)', () => {
  it('are refused keys the desktop app’s menu, the browser and editing keep, as the app’s own are (0189)', () => {
    const grabby = defineClientFeature({ id: 'grabby', commands: [{ id: 'open', label: 'Open', keys: 'Mod-o' }, { id: 'all', label: 'All', keys: 'Mod-a' }, { id: 'fresh', label: 'Fresh', keys: 'Mod-n' }, { id: 'fine', label: 'Fine', keys: 'Mod-Alt-y' }] });
    const { refused } = claimKeys(commandsOf(grabby, 'Grabby', sources(grabby)), takenKeys({}));
    expect(refused.map((r) => [r.command.id, r.by])).toEqual([
      ['open', 'the app or the browser (openFolder)'],
      ['all', 'the app or the browser (selectAll)'],
      ['fresh', 'the app or the browser (newDocument)'],
    ]);
  });

  it('are a feature’s own and one for each of its panels', () => {
    const list = commandsOf(feature, 'Notes', sources(feature));
    expect(list.map((c) => [c.id, c.about, c.panel ?? null])).toEqual([
      ['note', 'editor', null], ['quiet', 'workspace', null], ['plain', 'workspace', null], ['panel:notes', 'document', 'notes'],
    ]);
  });

  it('include a search’s, whose keys put the cursor in navigation’s field (0156), listed on the sheet', () => {
    const finder = defineClientFeature({ id: 'finder', search: { placeholder: 'Search', keys: 'Mod-Shift-f', help: 'Search every file', mount: () => () => undefined } });
    const list = commandsOf(finder, 'Finding your way', sources(finder));
    expect(list.map((c) => [c.id, c.keys, c.search ?? null, c.panel ?? null])).toEqual([['search', 'Mod-Shift-f', true, null]]);
    expect(commandHelp(list)).toEqual([{ group: 'Finding your way', does: 'Search every file', keys: ['Mod-Shift-f'] }]);
  });

  it('include one for each navigation view (its contributions to sidebar.views), whose keys show it (0176), listed on the sheet where it has keys', () => {
    const tree = defineClientFeature({
      id: 'tree',
      views: [
        { id: 'files', label: 'Files', keys: 'Mod-Shift-e', help: 'Show the files', mount: () => () => undefined },
        { id: 'plain', label: 'Plain', mount: () => () => undefined },
      ],
      // A command of its own may not pass for a view's.
      commands: [{ id: 'view:files', label: 'Not a view' }],
    });
    const list = commandsOf(tree, 'Files', { ...sources(tree), views: tree.views });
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
    const other = defineClientFeature({ id: 'other', commands: [{ id: 'grab', label: 'Grab', keys: 'Mod-Alt-K' }, { id: 'undo', label: 'Undo', keys: 'Mod-z' }] });
    const { bound, refused } = claimKeys([...commandsOf(feature, 'Notes', sources(feature)), ...commandsOf(other, 'Other', sources(other))], [{ keys: 'Mod-z', by: 'the app (undo)' }]);
    expect(refused.map((r) => [r.command.id, r.by])).toEqual([['grab', 'the feature notes (panel:notes)'], ['undo', 'the app (undo)']]);
    expect(bound.map((c) => c.id)).toEqual(['note', 'quiet', 'plain', 'panel:notes']);
  });

  it('list their keys on the sheet, under the feature’s heading, unless they say not to', () => {
    expect(commandHelp(commandsOf(feature, 'Notes', sources(feature)))).toEqual([
      { group: 'Notes', does: 'Note the selection', keys: ['Mod-Alt-n'] },
      { group: 'Notes', does: 'Notes', keys: ['Alt-Mod-K'] },
    ]);
  });

  it('fill menu items that name them', () => {
    const list = commandsOf(feature, 'Notes', sources(feature));
    const ran: string[] = [];
    const find = (id: string) => list.find((c) => c.id === id);
    const item = menuItem({ command: 'panel:notes', testid: 'menu-notes' }, find, (c) => ran.push(c.id)) as FeatureMenuItem;
    expect([item.label, item.keys, item.testid]).toEqual(['Notes', 'Alt-Mod-K', 'menu-notes']);
    item.run();
    expect(ran).toEqual(['panel:notes']);
    expect((menuItem({ command: 'note', label: 'Note this' }, find, () => undefined) as FeatureMenuItem).label).toBe('Note this');
    const note = { note: 'R ready' };
    expect(menuItem(note, find, () => undefined)).toBe(note);
    expect(menuItem({ command: 'missing' }, find, () => undefined)).toBeNull();
    const own = { label: 'Own', run: () => undefined };
    expect(menuItem(own, find, () => undefined)).toBe(own);
  });
});
