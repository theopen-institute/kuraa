// The app's own files (0613 2G): one rule, the kernel's, that the host, the page and every component ask.
import { describe, expect, it } from 'vitest';
import { APP_FOLDER, inAppFolder, isAppName, isAppPath, KEEP_FILE } from '../src/app-files.js';
import { buildTree } from '../src/order.js';

describe('the app’s own files', () => {
  it('are the workspace’s folder at the top, and what is in it', () => {
    expect(APP_FOLDER).toBe('.kuraa');
    for (const p of ['.kuraa', '.kuraa/features.json', '.kuraa/imports/k/doc.md']) {
      expect(inAppFolder(p)).toBe(true);
      expect(isAppPath(p)).toBe(true);
    }
    // A folder of the writer's that only begins so, or one named so further down, is not it.
    for (const p of ['.kuraanotes/a.md', 'notes/.kuraa/a.md', 'notes/.kuraa', '.kuraa.md']) expect(inAppFolder(p)).toBe(false);
  });

  it('are files about their folder, by name, in any folder (0093)', () => {
    for (const n of ['.kuraa-order', '.kuraa-compile.yml', '.kuraa-notes.md']) expect(isAppName(n)).toBe(true);
    for (const n of ['.kuraa', '.kuraaorder', 'kuraa-order', 'notes.md', KEEP_FILE]) expect(isAppName(n)).toBe(false);
    expect(isAppPath('.kuraa-order')).toBe(true);
    expect(isAppPath('book/part-1/.kuraa-set.yml')).toBe(true);
    expect(isAppPath('book/part-1/chapter.md')).toBe(false);
    expect(isAppPath('book/.kuraa-x/chapter.md')).toBe(false);
  });

  it('leave git’s placeholder to each view: the file list has it, so the folder is there', () => {
    expect(KEEP_FILE).toBe('.gitkeep');
    expect(isAppPath('notes/.gitkeep')).toBe(false);
  });

  it('are not in the file tree, nor is the placeholder; the writer’s own .kuraa further down is', () => {
    const tree = buildTree([{ path: '.kuraa/run.json' }, { path: 'notes/.gitkeep' }, { path: 'drafts/.kuraa/a.md' }, { path: 'a.md' }]);
    expect(tree.children.map((c) => c.name)).toEqual(['drafts', 'notes', 'a.md']);
    expect(tree.folders.get('notes')!.children).toEqual([]);
    expect(tree.folders.get('drafts')!.children.map((c) => c.name)).toEqual(['.kuraa']);
  });
});
