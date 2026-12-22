// The page's list of the workspace's files (listedFiles.ts): a title typed in an open document told of its file alone,
// the list as listed not changing with it (0835).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick, ref, shallowRef, watch } from 'vue';
import type { TreeFile } from '../src/api.js';
import { useListedFiles } from '../src/listedFiles.js';
import { testShellState, withShellState } from '../src/shellState.js';

function listed(initial: TreeFile[], shownNow: string[] = []) {
  const files = shallowRef<TreeFile[]>(initial);
  const shown = ref<string[]>(shownNow);
  const askedDrafts = shallowRef(new Set<string>());
  const edited: TreeFile[] = [];
  const state = testShellState({ files });
  state.give({ drafts: () => new Set() });
  const l = withShellState(state, () => useListedFiles({ shown, askedDrafts, draftType: () => 'pandoc-markdown', edited: (f) => edited.push(f) }));
  let listChanged = 0;
  watch(l.treeListed, () => listChanged++);
  return { ...l, files, shown, askedDrafts, edited, listChanged: () => listChanged };
}

const A: TreeFile = { path: 'a.md', type: 'pandoc-markdown', title: 'Alpha' };
const B: TreeFile = { path: 'notes/b.md', type: 'pandoc-markdown', title: 'Beta' };
const C: TreeFile = { path: 'c.txt', type: null };

describe('a title typed', () => {
  beforeEach(() => vi.stubGlobal('document', { title: '' }));
  afterEach(() => vi.unstubAllGlobals());

  it('is told of its file alone, as the list has it now: twenty characters, twenty files told, the list unchanged', async () => {
    const l = listed([A, B, C], ['a.md']);
    let title = 'Alpha';
    for (const ch of 'abcdefghijklmnopqrst') {
      title += ch;
      l.setLiveTitle('a.md', title);
      await nextTick();
    }
    expect(l.edited.map((f) => f.title)).toEqual([...'abcdefghijklmnopqrst'].map((_, i) => `Alpha${'abcdefghijklmnopqrst'.slice(0, i + 1)}`));
    expect(l.edited.every((f) => f.path === 'a.md' && f.type === 'pandoc-markdown')).toBe(true);
    expect(l.listChanged()).toBe(0);
    // What the list and a file's name say are as typed.
    expect(l.fileAt('a.md')?.title).toBe(title);
    expect(l.nameOf('a.md')).toBe(title);
    expect(l.treeFiles.value.find((f) => f.path === 'a.md')?.title).toBe(title);
    expect(l.shownFiles.value.find((f) => f.path === 'a.md')?.title).toBe(title);
    // The others as they were, the same files.
    expect(l.fileAt('notes/b.md')).toBe(B);
    // The same title again: nothing to tell.
    l.setLiveTitle('a.md', title);
    await nextTick();
    expect(l.edited).toHaveLength(20);
  });

  it('tells its icon and conflicts so too', async () => {
    const l = listed([A, B], ['notes/b.md']);
    l.setLiveIcon('notes/b.md', '🌊');
    await nextTick();
    l.setLiveConflicts('notes/b.md', 2);
    await nextTick();
    expect(l.edited).toEqual([{ ...B, icon: '🌊' }, { ...B, icon: '🌊', conflicts: 2 }]);
    expect(l.listChanged()).toBe(0);
  });

  it('a new document’s row, before it has a file (0378): its coming the list’s change, its title typed its own', async () => {
    const l = listed([A], ['new.md']);
    l.askedDrafts.value = new Set(['new.md']);
    await nextTick();
    expect(l.listChanged()).toBe(1);
    l.setLiveTitle('new.md', 'N');
    await nextTick();
    expect(l.edited).toEqual([{ path: 'new.md', type: 'pandoc-markdown', title: 'N' }]);
    expect(l.listChanged()).toBe(1);
    expect(l.treeFiles.value.map((f) => f.path)).toEqual(['a.md', 'new.md']);
  });

  it('the host’s list catching up is the list’s change; a title kept no longer, as listed, tells nothing more', async () => {
    const l = listed([A, B], ['a.md']);
    l.setLiveTitle('a.md', 'Alphabet');
    await nextTick();
    expect(l.edited).toHaveLength(1);
    l.files.value = [{ ...A, title: 'Alphabet' }, B];
    await nextTick();
    expect(l.listChanged()).toBe(1);
    expect(l.edited).toHaveLength(1);
    // The pane left: its live title let go of, the list having it.
    l.shown.value = [];
    await nextTick();
    expect(l.liveTitles.value.has('a.md')).toBe(false);
    expect(l.edited).toHaveLength(1);
    expect(l.fileAt('a.md')?.title).toBe('Alphabet');
  });

  it('a file not in the list (one kept from it, 0687) is told of nowhere', async () => {
    const l = listed([A, { path: 'kept.md', type: 'pandoc-markdown', title: 'Kept', unlisted: true }], ['kept.md']);
    l.setLiveTitle('kept.md', 'Kept again');
    await nextTick();
    expect(l.edited).toEqual([]);
    expect(l.fileAt('kept.md')?.title).toBe('Kept');
  });
});

describe('conflicts as the editor says them (1000 A13)', () => {
  beforeEach(() => vi.stubGlobal('document', { title: '' }));
  afterEach(() => vi.unstubAllGlobals());

  it('let go of once no pane shows the file and the list has caught up: a later merge’s conflicts shown', async () => {
    const D: TreeFile = { ...A, conflicts: 2 };
    const l = listed([D, B], ['a.md']);
    // Resolved in the editor: none, ahead of the host's list.
    l.setLiveConflicts('a.md', 0);
    await nextTick();
    expect(l.fileAt('a.md')?.conflicts).toBeUndefined();
    l.files.value = [A, B];
    await nextTick();
    // The tab closed.
    l.shown.value = [];
    await nextTick();
    // A merge from another device keeps two in it again.
    l.files.value = [{ ...A, conflicts: 2 }, B];
    await nextTick();
    expect(l.fileAt('a.md')?.conflicts).toBe(2);
    expect(l.shownFiles.value.find((f) => f.path === 'a.md')?.conflicts).toBe(2);
  });

  it('kept, the tab closed, until the list has them or has changed since', async () => {
    const l = listed([{ ...A, conflicts: 1 }, B], ['a.md']);
    l.setLiveConflicts('a.md', 0);
    await nextTick();
    // Closed before the host's list caught up: still none, as the editor said.
    l.shown.value = [];
    await nextTick();
    expect(l.fileAt('a.md')?.conflicts).toBeUndefined();
    // The list catches up, then another merge: as the list says.
    l.files.value = [A, B];
    await nextTick();
    l.files.value = [{ ...A, conflicts: 3 }, B];
    await nextTick();
    expect(l.fileAt('a.md')?.conflicts).toBe(3);
  });

  it('closed with one, resolved elsewhere: none', async () => {
    const l = listed([A, B], ['a.md']);
    l.setLiveConflicts('a.md', 1);
    await nextTick();
    l.shown.value = [];
    await nextTick();
    expect(l.fileAt('a.md')?.conflicts).toBe(1);
    l.files.value = [{ ...A, conflicts: 1 }, B];
    await nextTick();
    l.files.value = [A, B];
    await nextTick();
    expect(l.fileAt('a.md')?.conflicts).toBeUndefined();
  });
});
