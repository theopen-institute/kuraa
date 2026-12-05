import { describe, expect, it } from 'vitest';
import { SHELL_SURFACES, type NavigationFile, type PageContext, type Surface } from '@kuraa/feature-kit/client';
import { find, MAX_LISTED, parts } from '../src/match.js';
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
    expect(manifest.kuraa.requires).toMatchObject({ 'shell.surfaces': '1.0' });
    const part = quickOpenClient.page({} as PageContext);
    const surface = part?.contributes?.find((c) => c.point.id === SHELL_SURFACES.id)?.contribution as Surface | undefined;
    expect(surface).toMatchObject({ id: 'quickopen', place: { layer: 'dialog' }, narrow: 'full', opens: { command: 'open', keys: 'Mod-p' } });
  });

  it('finds a document by letters of its title, in order, words in any order, accents not minded', () => {
    expect(paths('kelp')).toEqual(['runs/kelp-survey.md']);
    expect(paths('ksv')).toEqual(['runs/kelp-survey.md']);
    expect(paths('comes tide')).toEqual(['chapters/one/index.md']);
    expect(paths('cafe')).toEqual(['notes/café-notes.md']);
    expect(paths('zzz')).toEqual([]);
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
});
