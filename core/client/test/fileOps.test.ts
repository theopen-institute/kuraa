// What is done to files answered after another workspace was chosen (1000 R6, fileOps.ts): asked of the workspace it was
// asked in, and nothing more done of it in the next one (nothing said, opened, or kept on its stack to undo).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, ref, shallowRef } from 'vue';
import type { TypeRegistry } from '@kuraa-writer/kernel';
import type { HostApi, TreeFile } from '../src/api.js';
import { fileDialogs, fileOperations, type FileOpsOptions } from '../src/fileOps.js';
import { testShellState } from '../src/shellState.js';

/** A request the test answers when it chooses. */
function later<T>() {
  let answer!: (v: T) => void;
  const asked = new Promise<T>((r) => (answer = r));
  return { asked, answer };
}

/** A host whose file requests are recorded, each answered as the test says (at once, unless held). */
function aHost(id: string) {
  const calls: string[] = [];
  const held: ((v: unknown) => void)[] = [];
  let holding = false;
  const answer = <T>(v: T): Promise<T> => {
    if (!holding) return Promise.resolve(v);
    const l = later<T>();
    held.push(l.answer as (v: unknown) => void);
    return l.asked;
  };
  const host = {
    baseUrl: `http://hub.example/w/${id}`,
    deleteFile: (p: string) => (calls.push(`delete ${p}`), answer({ undo: `undo-${p}` })),
    restoreDeleted: (u: string) => (calls.push(`restore ${u}`), answer({})),
    renameFile: (from: string, to: string) => (calls.push(`move ${from} ${to}`), answer({})),
    setOrder: (folder: string, names: string[]) => (calls.push(`order ${folder}${names.length ? `: ${names.join(' ')}` : ''}`), answer({})),
    createFile: (p: string) => (calls.push(`make ${p}`), answer({})),
    fields: (p: string) => (calls.push(`fields ${p}`), answer({ text: 'status: Read' })),
    setFields: (p: string, text: string | null) => (calls.push(`set ${p} ${text}`), answer({})),
  } as unknown as HostApi;
  return { host, calls, hold: () => (holding = true), answerOne: () => held.shift()?.({ undo: 'held' }) };
}

function twoWorkspaces(more: TreeFile[] = [], over: Parameters<typeof testShellState>[0] = {}) {
  const a = aHost('a');
  const b = aHost('b');
  const api = shallowRef(a.host);
  const chosen = ref<string | null>('a');
  const chosenRows = ref<string[] | null>(null);
  const orders = ref<Record<string, string[]>>({});
  const files: TreeFile[] = [{ path: 'x.md', type: null }, { path: 'y.md', type: null }, { path: 'f/z.md', type: null }, { path: 'g/w.md', type: null }, ...more];
  const refreshTree = vi.fn(async () => undefined);
  const state = testShellState({ api, chosen, refreshTree, ...over });
  const o = {
    api: () => api.value,
    files: () => files,
    listed: () => files,
    fileOf: (p: string) => files.find((f) => f.path === p),
    shown: () => [],
    registry: () => ({ resolve: () => null, get: () => undefined }) as unknown as TypeRegistry,
    shared: () => false,
    youOwn: () => true,
    youAdmin: () => true,
    sealed: () => null,
    privateSealed: () => false,
    orders: () => orders.value,
    ways: () => [],
    reveals: () => false,
    isWhole: (folder: string) => folder === 'f',
    workspaceName: () => 'A',
    elsewhere: () => undefined,
    chosen: () => chosenRows.value,
    documentSettings: () => undefined,
    created: () => undefined,
    draft: () => undefined,
    permissions: () => undefined,
    addFiles: () => undefined,
    reveal: () => undefined,
  } as FileOpsOptions;
  const d = fileDialogs(o);
  const scope = effectScope();
  const ops = scope.run(() => fileOperations(o, d, state))!;
  const open = async (id: string) => {
    chosen.value = id;
    api.value = id === 'a' ? a.host : b.host;
    await nextTick();
  };
  return { a, b, o, state, d, ops, open, files, chosenRows, orders, refreshTree, stop: () => scope.stop() };
}

describe('Move to…', () => {
  it('leaves out the sets where a folder is moved, which would show it nowhere; not where a document is (0312)', () => {
    const w = twoWorkspaces();
    w.d.moving.value = { from: ['g'], name: 'g' };
    expect(w.d.notInto.value).toEqual(['f']);
    w.d.moving.value = { from: ['x.md'], name: 'x' };
    expect(w.d.notInto.value).toEqual([]);
    w.stop();
  });
});

describe('a file action answered after another workspace was chosen', () => {
  beforeEach(() => vi.spyOn(console, 'warn').mockImplementation(() => undefined));
  afterEach(() => vi.restoreAllMocks());

  it('a delete: nothing said in the next, and nothing to undo there that would act on its host', async () => {
    const w = twoWorkspaces();
    w.a.hold();
    const going = w.ops.remove('x.md');
    await w.open('b');
    w.a.answerOne();
    await going;
    expect(w.a.calls).toEqual(['delete x.md']);
    expect(w.state.notice.value).toBeNull();
    expect(w.refreshTree).not.toHaveBeenCalled();
    // Its Undo, had it been kept, would have put the first's file back through the next one's host.
    expect(w.ops.undo()).toBe(false);
    await nextTick();
    expect(w.b.calls).toEqual([]);
    w.stop();
  });

  it('several moved: each asked of the first, none of the next, and none kept to undo there', async () => {
    const w = twoWorkspaces();
    w.a.hold();
    w.d.moving.value = { from: ['x.md', 'y.md'], name: '' };
    w.ops.movedTo('f');
    await w.open('b');
    // The first's rename answered after the switch; the second still asked of the first.
    w.a.answerOne();
    await vi.waitFor(() => expect(w.a.calls).toEqual(['move x.md f/x.md', 'move y.md f/y.md']));
    w.a.answerOne();
    await new Promise((r) => setTimeout(r, 0));
    expect(w.b.calls).toEqual([]);
    expect(w.refreshTree).not.toHaveBeenCalled();
    expect(w.ops.undo()).toBe(false);
    w.stop();
  });

  it('a dialog open for the first (Move to…) is closed as the next is chosen, not answered on its files', async () => {
    const w = twoWorkspaces();
    w.d.moving.value = { from: ['x.md'], name: 'x' };
    await w.open('b');
    expect(w.d.moving.value).toBeNull();
    w.stop();
  });

  it('in the workspace still open: said, and undone on its own host', async () => {
    const w = twoWorkspaces();
    await w.ops.remove('x.md');
    expect(w.state.notice.value?.text).toBeTruthy();
    expect(w.ops.undo()).toBe(true);
    await vi.waitFor(() => expect(w.a.calls).toEqual(['delete x.md', 'restore undo-x.md']));
    w.stop();
  });
});

describe('a new document left with a title', () => {
  const left = async (may?: boolean) => {
    const path = ref<string | null>(null);
    const w = twoWorkspaces([{ path: 'untitled-20270102t1322z-43se7.md', type: 'pandoc', title: 'The tide' }], { path });
    if (may !== undefined) w.o.mayMakeIn = async () => may;
    path.value = 'untitled-20270102t1322z-43se7.md';
    await nextTick();
    path.value = 'x.md';
    await nextTick();
    await new Promise((r) => setTimeout(r));
    w.stop();
    return w.a.calls;
  };
  it('is named after it', async () => {
    expect(await left()).toEqual(['move untitled-20270102t1322z-43se7.md the-tide.md']);
    expect(await left(true)).toEqual(['move untitled-20270102t1322z-43se7.md the-tide.md']);
  });
  it('keeps its name where the person only reads it (found by the people sim)', async () => {
    expect(await left(false)).toEqual([]);
  });
});

describe('New document after… (1115)', () => {
  const after = async (w: ReturnType<typeof twoWorkspaces>, path: string) => {
    await w.ops.fileMenu(path, { x: 0, y: 0 });
    w.ops.menuList.value.find((i) => i.testid === 'context:new-after')!.run?.();
    await vi.waitFor(() => expect(w.d.creating.value).not.toBeNull());
  };

  it('makes one right after it in its folder, undone together', async () => {
    const w = twoWorkspaces();
    w.files.splice(0, w.files.length, { path: 'f/a.md', type: 'markdown' }, { path: 'f/b.md', type: 'markdown' });
    await after(w, 'f/a.md');
    expect(w.d.creating.value).toBe('f/');
    expect(await w.ops.made({ path: 'f/new.md', type: 'markdown', title: null })).toBe(true);
    expect(w.a.calls).toEqual(['make f/new.md', 'order f: a.md new.md b.md']);
    expect(w.ops.undo()).toBe(true);
    await vi.waitFor(() => expect(w.a.calls.slice(2)).toEqual(['delete f/new.md']));
    w.stop();
  });

  it('is at the end after the last, and nowhere in particular where New file… is asked for next', async () => {
    const w = twoWorkspaces();
    w.files.splice(0, w.files.length, { path: 'a.md', type: 'markdown' }, { path: 'b.md', type: 'markdown' });
    await after(w, 'b.md');
    w.d.creating.value = null;
    await w.ops.fileMenu('', { x: 0, y: 0 });
    w.ops.menuList.value.find((i) => i.testid === 'context:new-file')!.run?.();
    await vi.waitFor(() => expect(w.d.creating.value).toBe(''));
    await w.ops.made({ path: 'c.md', type: 'markdown', title: null });
    expect(w.a.calls).toEqual(['make c.md']);
    await after(w, 'b.md');
    await w.ops.made({ path: 'd.md', type: 'markdown', title: null });
    expect(w.a.calls.slice(1)).toEqual(['make d.md', 'order : a.md b.md d.md']);
    w.stop();
  });
});

it('a view’s own rows chosen: its menu is for those it names, whatever navigation has chosen, and for the one alone where it names none (1117)', async () => {
  const w = twoWorkspaces();
  w.files.splice(0, w.files.length, { path: 'x.md', type: 'markdown' }, { path: 'y.md', type: 'markdown' }, { path: 'z.md', type: 'markdown' });
  const label = async (together?: string[]) => {
    await w.ops.fileMenu('x.md', { x: 0, y: 0 }, together);
    return w.ops.menuList.value.find((i) => i.testid === 'context:delete')!.label;
  };
  const alone = await label();
  expect(await label(['x.md', 'y.md', 'z.md'])).toContain('3');
  w.chosenRows.value = ['x.md', 'y.md'];
  expect(await label()).toContain('2');
  expect(await label([])).toBe(alone);
  expect(await label(['y.md', 'z.md'])).toBe(alone);
  w.stop();
});

describe('several moved at once, to a place in a folder (1118)', () => {
  it('each moved, then the folder’s order made; undone together, the orders put back once all are back, and done again', async () => {
    const w = twoWorkspaces();
    w.orders.value = { f: ['z.md'] };
    expect(await w.ops.moveAll(['x.md', 'g'], 'f', ['x.md', 'g', 'z.md'])).toBe(true);
    expect(w.a.calls.splice(0)).toEqual(['move x.md f/x.md', 'move g f/g', 'order f: x.md g z.md']);
    w.orders.value = { f: ['x.md', 'g', 'z.md'] };
    expect(w.ops.undo()).toBe(true);
    await vi.waitFor(() => expect(w.a.calls).toEqual(['move f/g g', 'move f/x.md x.md', 'order f: z.md']));
    w.a.calls.splice(0);
    w.orders.value = { f: ['z.md'] };
    await vi.waitFor(() => expect(w.ops.undo(true)).toBe(true));
    await vi.waitFor(() => expect(w.a.calls).toEqual(['move g f/g', 'move x.md f/x.md', 'order f: x.md g z.md']));
    w.stop();
  });

  it('those there already are only put where the order given has them', async () => {
    const w = twoWorkspaces();
    expect(await w.ops.moveAll(['f/z.md', 'y.md'], 'f', ['y.md', 'z.md'])).toBe(true);
    expect(w.a.calls).toEqual(['move y.md f/y.md', 'order f: y.md z.md']);
    w.stop();
  });

  it('a name taken there, or two of one name, moves none', async () => {
    const w = twoWorkspaces();
    w.files.push({ path: 'g/x.md', type: null }, { path: 'f/y.md', type: null });
    expect(await w.ops.moveAll(['x.md', 'g/x.md'], 'f', ['x.md', 'x.md'])).toBe(false);
    expect(await w.ops.moveAll(['x.md', 'y.md'], 'f')).toBe(false);
    expect(w.a.calls).toEqual([]);
    w.stop();
  });
});
