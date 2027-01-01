// What is the open workspace's (1000 R6, workspaceScope.ts): held by its scope, made anew as another is chosen, so that
// nothing of one workspace is offered in another: the pane last closed (⌘'), what is held for a document not yet open,
// the open documents' titles as they are typed.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, effectScope, nextTick, ref, shallowRef, type Ref, type ShallowRef } from 'vue';
import { VueQueryPlugin } from '@tanstack/vue-query';
import type { DocumentSurface, OpenDocument } from '@kuraa-writer/page-kit';
import type { DocumentType } from '@kuraa-writer/kernel';
import { HostApi, type TreeFile } from '../src/api.js';
import { useDocumentTabs } from '../src/documentTabs.js';
import * as L from '../src/layout.js';
import { useListedFiles } from '../src/listedFiles.js';
import { useNewFiles } from '../src/newFiles.js';
import type { FileOps } from '../src/fileOps.js';
import type { Shell } from '../src/shell.js';
import { usePaneCommands } from '../src/paneCommands.js';
import { testShellState, withShellState } from '../src/shellState.js';
import { makeQueryClient } from '../src/forApi.js';
import { workspaceScopes } from '../src/workspaceScope.js';
import { useWorkspaceTree } from '../src/workspaceTree.js';

/** Two workspaces of one hub, with files of the same paths: the host's API and the one chosen, as workspaces.ts has them. */
function twoWorkspaces() {
  const api = shallowRef(new HostApi('http://hub.example/w/a', ''));
  const chosen = ref<string | null>('a');
  const open = async (id: string) => {
    chosen.value = id;
    api.value = new HostApi(`http://hub.example/w/${id}`, '');
    await nextTick();
  };
  return { api, chosen, open };
}

describe('the scope of the open workspace', () => {
  it('is made anew as another is chosen, the one before let go of with what it held', async () => {
    const w = twoWorkspaces();
    const scope = workspaceScopes(w.api, w.chosen);
    const a = scope.value;
    const kind = { name: 'test', make: () => ({ n: 0 }) };
    a.of(kind).n = 3;
    expect(a.of(kind).n).toBe(3);
    expect(a.isOpen()).toBe(true);
    await w.open('b');
    expect(a.isOpen()).toBe(false);
    expect(a.left).toBe(true);
    expect(scope.value.id).toBe('b');
    expect(scope.value.of(kind).n).toBe(0);
    // Back to the first: a scope of its own again, not the one let go of.
    await w.open('a');
    expect(scope.value).not.toBe(a);
    expect(scope.value.of(kind).n).toBe(0);
  });
});

describe('the pane last closed', () => {
  it('is not opened again by ⌘\' in another workspace, where files of the same paths are', async () => {
    const w = twoWorkspaces();
    const files = shallowRef<TreeFile[]>([{ path: 'x.md', type: null }, { path: 'y.md', type: null }]);
    const layout = shallowRef(L.single({ kind: 'file', path: 'x.md' }));
    const state = testShellState({ api: w.api, chosen: w.chosen, files, layout });
    const panes = withShellState(state, () => usePaneCommands({
      pages: () => [],
      folderViews: () => [],
      folderTarget: () => null,
      coreMenu: shallowRef(null),
      room: () => ({ phone: false, onePane: false, windows: false }),
      openWindow: () => false,
      created: () => undefined,
      ahead: { begin: () => undefined, made: () => undefined, failed: () => false },
      narrow: () => false,
      area: () => null,
      focusPane: () => undefined,
    }));
    // In the first: a pane beside, y.md opened in it, then closed.
    panes.splitPane('right');
    const beside = L.groupOrder(layout.value).find((g) => g !== layout.value.active)!;
    panes.select('y.md', { group: beside });
    panes.closePane(beside);
    expect(L.groupOrder(layout.value)).toHaveLength(1);

    // Another workspace, its own panes: ⌘' makes a pane showing what the one there shows, not the first's pane closed.
    await w.open('b');
    layout.value = L.single({ kind: 'file', path: 'x.md' });
    panes.splitPane('right');
    const made = L.groupOrder(layout.value).find((g) => g !== layout.value.active)!;
    expect(layout.value.groups[made]!.tabs.map((t) => L.targetOf(t))).toEqual([{ kind: 'file', path: 'x.md' }]);
  });
});

describe('what is held for a document not yet open', () => {
  beforeEach(() => vi.stubGlobal('document', { activeElement: null }));
  afterEach(() => vi.unstubAllGlobals());

  it('is not given to a document of the same path in another workspace', async () => {
    const w = twoWorkspaces();
    const scope = workspaceScopes(w.api, w.chosen);
    const layout = shallowRef(L.single({ kind: 'file', path: 'a.md' }));
    const revealed: unknown[] = [];
    const doc = { path: 'a.md', reveal: (at: unknown) => revealed.push(at), onChange: () => () => undefined } as unknown as OpenDocument;
    const surface = { id: 'editor', mount: (_el: HTMLElement, frame: { opened(d: OpenDocument | null): void }) => (frame.opened(doc), () => undefined) } as unknown as DocumentSurface;
    const docs = useDocumentTabs({
      layout,
      sourceIn: () => false,
      formatBar: () => false,
      known: () => true,
      isDraft: () => false,
      placeOf: () => null,
      keepPlace: () => undefined,
      setLiveTitle: () => undefined,
      setLiveIcon: () => undefined,
      setLiveConflicts: () => undefined,
      surfaces: () => [surface],
      scope: () => scope.value,
    });
    // Its first conflict asked for in the first workspace, before its document is open there; then another chosen.
    docs.reveal('a.md', { kind: 'conflict' });
    await w.open('b');
    const tab = layout.value.groups[layout.value.active]!.tabs[0]!.id;
    const unmount = docs.mountOf(layout.value.active, 'k', tab, 'a.md', { id: 'pandoc-markdown' } as DocumentType)({ closest: () => null } as unknown as HTMLElement);
    expect(revealed).toEqual([]);
    unmount();
  });
});

describe('the open documents\' titles as they are typed', () => {
  beforeEach(() => vi.stubGlobal('document', { title: '' }));
  afterEach(() => vi.unstubAllGlobals());

  it('are not shown for a file of the same path in another workspace', async () => {
    const w = twoWorkspaces();
    const files = shallowRef<TreeFile[]>([{ path: 'a.md', type: 'pandoc-markdown', title: 'Alpha' }]);
    const shown = ref<string[]>(['a.md']);
    const state = testShellState({ api: w.api, chosen: w.chosen, files });
    state.give({ drafts: () => new Set() });
    const l = withShellState(state, () => useListedFiles({ shown, askedDrafts: shallowRef(new Set<string>()), draftType: () => 'pandoc-markdown' }));
    l.setLiveTitle('a.md', 'Alpha typed');
    l.setLiveConflicts('a.md', 2);
    await nextTick();
    expect(l.shownFiles.value[0]).toMatchObject({ title: 'Alpha typed', conflicts: 2 });

    // Another workspace, whose a.md is another document.
    await w.open('b');
    files.value = [{ path: 'a.md', type: 'pandoc-markdown', title: 'Bravo' }];
    shown.value = [];
    await nextTick();
    expect(l.shownFiles.value[0]).toEqual({ path: 'a.md', type: 'pandoc-markdown', title: 'Bravo' });
  });
});

/** A host as the file list asks it, its change feed a socket the test speaks on. */
function fakeHost(id: string, files: TreeFile[]) {
  const said: ((e: { data: string }) => void)[] = [];
  const socket = {
    addEventListener: (type: string, fn: (e: { data: string }) => void) => void (type === 'message' && said.push(fn)),
    close: () => undefined,
  };
  const host = {
    baseUrl: `http://hub.example/w/${id}`,
    workspace: async () => ({ name: id }),
    tree: async () => ({ files }),
    changesSocket: () => socket,
    changeHeard: () => undefined,
  } as unknown as HostApi;
  return { host, say: (m: unknown) => said.forEach((fn) => fn({ data: JSON.stringify(m) })) };
}

/** useWorkspaceTree in a page of its own (the query client it reads), on the state given. */
function aTree(state: ReturnType<typeof testShellState>, shown: string[]) {
  const app = createApp({});
  app.use(VueQueryPlugin, { queryClient: makeQueryClient() });
  const scope = effectScope();
  const tree = app.runWithContext(() => scope.run(() => withShellState(state, () => useWorkspaceTree({
    folderMarks: shallowRef([]),
    orders: shallowRef({}),
    folderIcons: shallowRef({}),
    closingKept: () => undefined,
    shownMissing: () => undefined,
    openPaths: () => shown,
    shownAt: () => true,
    loadFeatures: async () => undefined,
    loadYou: async () => undefined,
    heardAgain: () => undefined,
    featureMessage: () => undefined,
    toolsChanged: () => undefined,
    notificationsChanged: () => undefined,
  }))))!;
  return { tree, stop: () => scope.stop() };
}

describe('the file list asked again soon', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('for a change said in a workspace left draws nothing again in the next, of the same paths', async () => {
    const a = fakeHost('a', [{ path: 'a.pdf', type: null }]);
    const b = fakeHost('b', [{ path: 'a.pdf', type: null }]);
    const api: ShallowRef<HostApi> = shallowRef(a.host);
    const chosen: Ref<string | null> = ref('a');
    const state = testShellState({ api, chosen });
    const { tree, stop } = aTree(state, ['a.pdf']);
    await vi.advanceTimersByTimeAsync(0);
    a.say({ type: 'ready' });

    // The first workspace's a.pdf changed, said by its feed; the next chosen before the list is asked again.
    a.say({ type: 'files', paths: ['a.pdf'] });
    chosen.value = 'b';
    api.value = b.host;
    await nextTick();
    await vi.advanceTimersByTimeAsync(500);
    expect(tree.shownDrawn.value.get('a.pdf')).toBeUndefined();

    // The next one's own change is drawn again, as before.
    b.say({ type: 'ready' });
    b.say({ type: 'files', paths: ['a.pdf'] });
    await vi.advanceTimersByTimeAsync(500);
    expect(tree.shownDrawn.value.get('a.pdf')).toBe(1);
    stop();
  });
});

describe('each shown file\'s drawing', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('is the workspace\'s: another\'s file of the same path starts from its own', async () => {
    const a = fakeHost('a', [{ path: 'a.pdf', type: null }]);
    const b = fakeHost('b', [{ path: 'a.pdf', type: null }]);
    const api: ShallowRef<HostApi> = shallowRef(a.host);
    const chosen: Ref<string | null> = ref('a');
    const { tree, stop } = aTree(testShellState({ api, chosen }), ['a.pdf']);
    await vi.advanceTimersByTimeAsync(0);
    a.say({ type: 'ready' });
    a.say({ type: 'files', paths: ['a.pdf'] });
    await vi.advanceTimersByTimeAsync(500);
    expect(tree.shownDrawn.value.get('a.pdf')).toBe(1);

    chosen.value = 'b';
    api.value = b.host;
    await nextTick();
    expect(tree.shownDrawn.value.get('a.pdf')).toBeUndefined();
    stop();
  });
});

describe('the new documents made here', () => {
  it('are the workspace\'s: none is another\'s file of the same path', async () => {
    const w = twoWorkspaces();
    const files = shallowRef<TreeFile[]>([]);
    const state = testShellState({ api: w.api, chosen: w.chosen, files, fileOps: () => ({ live: ref(false) }) as unknown as FileOps });
    const made = withShellState(state, () => useNewFiles({
      shell: {} as Shell,
      mainView: ref(null),
      mainPage: ref(null),
      shownFolder: () => undefined,
      readOnly: () => false,
      shownTypes: () => [],
    }));
    // In the first: a new document asked for, still with no file; another made here.
    made.openDraft('untitled.md');
    made.created('notes.md');
    expect(state.drafts().has('untitled.md')).toBe(true);
    expect(made.madeHere.value.has('notes.md')).toBe(true);

    // The next: its untitled.md and notes.md are files of its own, neither a draft nor made here.
    await w.open('b');
    expect(state.drafts().has('untitled.md')).toBe(false);
    expect(made.askedDrafts.value.size).toBe(0);
    expect(made.madeHere.value.has('notes.md')).toBe(false);
  });
});
