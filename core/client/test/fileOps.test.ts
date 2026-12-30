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
    setOrder: (folder: string) => (calls.push(`order ${folder}`), answer({})),
  } as unknown as HostApi;
  return { host, calls, hold: () => (holding = true), answerOne: () => held.shift()?.({ undo: 'held' }) };
}

function twoWorkspaces() {
  const a = aHost('a');
  const b = aHost('b');
  const api = shallowRef(a.host);
  const chosen = ref<string | null>('a');
  const files: TreeFile[] = [{ path: 'x.md', type: null }, { path: 'y.md', type: null }, { path: 'f/z.md', type: null }, { path: 'g/w.md', type: null }];
  const refreshTree = vi.fn(async () => undefined);
  const state = testShellState({ api, chosen, refreshTree });
  const o = {
    api: () => api.value,
    files: () => files,
    listed: () => files,
    fileOf: (p: string) => files.find((f) => f.path === p),
    shown: () => [],
    registry: () => ({ resolve: () => null }) as unknown as TypeRegistry,
    shared: () => false,
    youOwn: () => true,
    youAdmin: () => true,
    sealed: () => null,
    privateSealed: () => false,
    orders: () => ({}),
    ways: () => [],
    reveals: () => false,
    isWhole: (folder: string) => folder === 'f',
    workspaceName: () => 'A',
    elsewhere: () => undefined,
    chosen: () => null,
    documentSettings: () => undefined,
    created: () => undefined,
    draft: () => undefined,
    permissions: () => undefined,
    addFiles: () => undefined,
    reveal: () => undefined,
  } satisfies FileOpsOptions;
  const d = fileDialogs(o);
  const scope = effectScope();
  const ops = scope.run(() => fileOperations(o, d, state))!;
  const open = async (id: string) => {
    chosen.value = id;
    api.value = id === 'a' ? a.host : b.host;
    await nextTick();
  };
  return { a, b, state, d, ops, open, refreshTree, stop: () => scope.stop() };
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
