import { describe, expect, it } from 'vitest';
import { SHELL_MENUS_2, SHELL_SURFACES_2, type NavigationFile } from '@kuraa-writer/page-kit';
import { contributionsOf, fakePageContext } from '@kuraa-writer/component-fakes';
import { find, findCommands, findHeadings, MAX_LISTED, parts } from '../src/match.js';
import manifest from '../package.json' with { type: 'json' };
import { quickOpenClient } from '../src/client.js';

const files: NavigationFile[] = [
  { path: 'runs/kelp-survey.md', type: 'pandoc-markdown', title: 'Kelp survey, northern transect' },
  { path: 'notes/café-notes.md', type: 'pandoc-markdown', title: 'Café notes' },
  { path: 'chapters/one/index.md', type: 'pandoc-markdown', title: 'The tide comes in' },
  { path: 'code/model.R', type: 'text' },
  { path: 'drafts/untitled.md', type: 'pandoc-markdown', title: null },
];
const paths = (q: string) => find(files, q).map((f) => f.path);

describe('quick open (0157)', () => {
  it('is on by default, a surface in the shell’s dialog layer opened by ⌘P (0417 §2)', () => {
    expect(manifest.kuraa.onByDefault).toBe(true);
    expect(manifest.kuraa.requires).toMatchObject({ 'shell.surfaces': '2.0' });
    const ctx = fakePageContext({ id: 'quickopen' });
    const part = ctx.start(quickOpenClient);
    const [surface] = contributionsOf(part, SHELL_SURFACES_2);
    expect(surface).toMatchObject({ id: 'quickopen', place: { layer: 'dialog' }, narrow: 'full', opens: { command: 'open', keys: 'Mod-p' } });
    // Its command (⇧⌘P) opens the same surface, at the commands.
    contributionsOf(part, SHELL_MENUS_2)[0]!.commands!.find((c) => c.id === 'commands')!.run!();
    expect(ctx.surfaces).toEqual([{ did: 'open', id: 'quickopen', arg: { commands: true } }]);
  });

  it('finds a document by letters of its title, in order, words in any order, accents not minded', () => {
    expect(paths('kelp')).toEqual(['runs/kelp-survey.md']);
    expect(paths('ksv')).toEqual(['runs/kelp-survey.md']);
    expect(paths('comes tide')).toEqual(['chapters/one/index.md']);
    expect(paths('cafe')).toEqual(['notes/café-notes.md']);
    expect(paths('zzz')).toEqual([]);
  });

  it('finds a PDF by the title given it, and shows it by that (1112)', () => {
    const pdf: NavigationFile = { path: 'sources/smith2019.pdf', type: 'pdf', called: 'Tides and their keepers' };
    expect(find([...files, pdf], 'keepers')).toMatchObject([{ path: pdf.path, shown: 'Tides and their keepers' }]);
    expect(find([...files, pdf], 'smith')).toMatchObject([{ path: pdf.path }]);
  });

  it('finds the open document’s headings: all in order, or the best first (1112)', () => {
    const headings = [{ level: 1, text: 'Methods', pos: 0 }, { level: 2, text: 'Site and season', pos: 9 }, { level: 1, text: 'Results', pos: 30 }];
    expect(findHeadings(headings, ' ').map((h) => h.heading.text)).toEqual(['Methods', 'Site and season', 'Results']);
    expect(findHeadings(headings, 'season').map((h) => h.heading)).toEqual([headings[1]]);
    expect(findHeadings(headings, 'zzz')).toEqual([]);
  });

  it('finds a file by its name or its folders, and shows a document by its title and other files by name', () => {
    expect(paths('model')).toEqual(['code/model.R']);
    expect(paths('chapters one')).toEqual(['chapters/one/index.md']);
    const [model] = find(files, 'model');
    expect(model).toMatchObject({ shown: 'model.R', where: 'code/model.R' });
    expect(model!.shownAt).toEqual([0, 1, 2, 3, 4]);
    const [untitled] = find(files, 'untitled');
    expect(untitled!.shown).toBe('untitled.md');
  });

  it('marks the letters matched in the title', () => {
    const [kelp] = find(files, 'kelp');
    expect(kelp!.shownAt).toEqual([0, 1, 2, 3]);
    expect(parts(kelp!.shown, kelp!.shownAt).slice(0, 2)).toEqual([{ text: 'Kelp', matched: true }, { text: ' survey, northern transect', matched: false }]);
  });

  it('lists every file by what it is shown as before anything is typed, at most a number of them', () => {
    expect(find(files, '').map((f) => f.shown)).toEqual(['Café notes', 'Kelp survey, northern transect', 'model.R', 'The tide comes in', 'untitled.md']);
    const many = Array.from({ length: MAX_LISTED + 10 }, (_, i) => ({ path: `n${i}.md`, type: 'pandoc-markdown', title: `Note ${i}` }));
    expect(find(many, '')).toHaveLength(MAX_LISTED);
    expect(find(many, 'note')).toHaveLength(MAX_LISTED);
  });

  it('lists the files opened lately first before anything is typed, most recent first, then the rest by name (0955)', () => {
    const listed = find(files, '', ['code/model.R', 'gone.md', 'runs/kelp-survey.md', 'code/model.R']);
    expect(listed.map((f) => [f.shown, !!f.recent])).toEqual([
      ['model.R', true], ['Kelp survey, northern transect', true],
      ['Café notes', false], ['The tide comes in', false], ['untitled.md', false],
    ]);
    // Typed: by how well they match alone, as before.
    expect(find(files, 'kelp', ['code/model.R']).map((f) => f.path)).toEqual(['runs/kelp-survey.md']);
  });

  it('lists the commands that can be done now, leaving out one listed but not (0909: the open workspace)', () => {
    const run = () => undefined;
    const commands = [
      { id: 'core:workspace:a', label: 'Fieldwork', group: 'Workspaces', disabled: true, run },
      { id: 'core:workspace:b', label: 'Thesis', group: 'Workspaces', keys: 'Mod-2', run },
    ];
    expect(findCommands(commands, '').map((c) => c.command.id)).toEqual(['core:workspace:b']);
    expect(findCommands(commands, 'workspaces').map((c) => c.command.id)).toEqual(['core:workspace:b']);
    expect(findCommands(commands, 'field')).toEqual([]);
  });
});
