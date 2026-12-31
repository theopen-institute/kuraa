// The window's shared state (0635): what most of App.vue's composables were handed by hand, one option line each (the
// hub and the open workspace's host, whether it is open, the workspace chosen, its files, the panes, your settings,
// what the app says, you), in one object provided once at App.vue's root and taken by `useShellState()`. With it, the
// late-bound members: what a composable made further down gives (the file list asked again, a file opened, the new
// documents with no file yet, renames on their way, the tabs following a rename), so that composables which need each
// other (the file list, new files, renames, the tabs' places) find each other through it, not through lambdas App.vue
// threads between them.
//
// The rule (0635): a new composable takes `ShellState` (`useShellState()`) for these, and options only for what is its
// own. The older ones are switched over too, each in a merge of its own; the record lists those still taking them by
// hand.
//
// Late-bound members are functions, called where they are needed: called before the composable that gives them is made,
// they throw, naming which. A composable gives its own (`state.give({ ... })`) as it is made.
import { computed, getCurrentInstance, hasInjectionContext, inject, provide, ref, shallowRef, type ComponentInternalInstance, type InjectionKey, type Ref, type ShallowRef } from 'vue';
import type { OpenIn } from '@kuraa-writer/page-kit';
import { HostApi, HubApi, type HubWorkspace, type TreeFile, type WorkspaceInfo } from './api.js';
import * as L from './layout.js';
import type { FileOps } from './fileOps.js';
import { makePageKeys, type PageKeys } from './pageKeys.js';
import { newPane, paneLookups, type Pane, type PaneLookups } from './panes.js';
import type { Renaming } from './renames.js';
import type { Rooms } from './rooms.js';
import { defaultSettings, type Settings } from './settings.js';
import type { Notice } from './types.js';
import { workspaceScopes, type WorkspaceScope } from './workspaceScope.js';

/** Files by path, the first where two have one: a lookup, not a scan of the list (0613 2H). */
export function byPath<F extends { path: string }>(list: readonly F[]): Map<string, F> {
  const out = new Map<string, F>();
  for (const f of list) if (!out.has(f.path)) out.set(f.path, f);
  return out;
}

/** What App.vue makes and shares as it is: refs and functions held from the start. */
export interface ShellShared {
  /** The hub, and its workspaces as it lists them (workspaces.ts). */
  hubApi: Readonly<Ref<HubApi>>;
  hub: Readonly<Ref<HubWorkspace[] | null>>;
  /** The open workspace's host. */
  api: Readonly<Ref<HostApi>>;
  /** Whether the workspace is open; the one chosen; whether the person's settings are being edited (nothing is asked meanwhile). */
  ready: Readonly<Ref<boolean>>;
  chosen: Readonly<Ref<string | null>>;
  editingSettings: Ref<boolean>;
  /**
   * The open workspace's scope (1000 R6, workspaceScope.ts): made anew as the workspace chosen changes, holding what is
   * that workspace's alone; a late answer acts only while the scope it was asked in is still open (`isOpen`).
   */
  scope: Readonly<Ref<WorkspaceScope>>;
  /** The open workspace as its host says it, its files, and the same by path. */
  workspace: ShallowRef<WorkspaceInfo | null>;
  files: ShallowRef<TreeFile[]>;
  fileByPath: Readonly<Ref<ReadonlyMap<string, TreeFile>>>;
  /** The main area's panes (0178), and the open document: the active pane's file. */
  layout: ShallowRef<L.Layout>;
  path: Readonly<Ref<string | null>>;
  /** Each pane's own, its tab shown and that tab's file, by group; what a tab's place is kept by (panes.ts). */
  panes: PaneLookups;
  /**
   * The documents' rooms (rooms.ts), given as they are made (useRooms): none before, when a pane has no standing yet
   * (usePanes reads it as it comes).
   */
  rooms: ShallowRef<Rooms | undefined>;
  /** Your settings, as this page has them. */
  settings: Readonly<Ref<Settings>>;
  /** What went wrong last, a note, and saying either (notices.ts). */
  error: Ref<unknown>;
  notice: Ref<Notice | null>;
  fail: (e: unknown) => void;
  notify: (text: string, kind?: Notice['kind'], options?: { document?: boolean }) => void;
  /** You, as the files you make say. */
  person: () => { name: string; email: string; color?: string };
  /** Whether this device is saving its battery now (0389). */
  savingBattery: () => boolean;
  /** The keys the page hears (1000 S8, pageKeys.ts): what answers to some registers here. */
  keys: PageKeys;
}

/** What composables made further down give, bound as they are made (`give`). */
export interface ShellLate {
  /** The file list asked again, and a file opened once it is there (workspaceTree.ts). */
  refreshTree: (selectPath?: string | null) => Promise<void>;
  /** The panes were read as kept from before: the next file list closes the tabs of files gone since (workspaceTree.ts). */
  layoutRestored: () => void;
  /**
   * The file list asked again a moment after the files are said to have changed (`paths`; null: any may have), a move or
   * a delete shown in it at once while the host makes it, and each shown file's drawing by path (workspaceTree.ts).
   */
  treeSoon: (paths?: string[] | null) => void;
  movedAtOnce: (from: readonly string[], folder: string, names: string[] | null, done: () => Promise<boolean | undefined> | undefined) => Promise<boolean>;
  removedAtOnce: (path: string) => void;
  shownDrawn: () => ReadonlyMap<string, number>;
  /** A file opened, in the active pane or a tab of its own (paneCommands.ts). */
  select: (p: string | null, how?: { in?: OpenIn; group?: string }) => void;
  /** New documents with no file yet (0097), by path (newFiles.ts). */
  drafts: () => ReadonlySet<string>;
  /** Renames and moves made here that the host has not answered yet; those cut off, settled by a file list (renames.ts). */
  renaming: () => Iterable<Renaming>;
  settleCutOff: (now: Set<string>, shown: Set<string>) => void;
  /** The tabs, and where you were in each, follow a file or folder renamed or moved; the panes kept (tabPlaces.ts). */
  followRename: (from: string, to: string, skip?: (t: L.Tab) => boolean) => void;
  keepLayout: () => void;
  /** What is done to files (0087): new files, renames, moves, deletes, undo, the menus (fileOps.ts, given by App.vue). */
  fileOps: () => FileOps;
}

export interface ShellState extends ShellShared, ShellLate {
  /** Late-bound members given by the composable that makes them (one given again replaces it). */
  give(part: Partial<ShellLate>): void;
}

const LATE: readonly (keyof ShellLate)[] = ['refreshTree', 'layoutRestored', 'treeSoon', 'movedAtOnce', 'removedAtOnce', 'shownDrawn', 'select', 'drafts', 'renaming', 'settleCutOff', 'followRename', 'keepLayout', 'fileOps'];

/** The window's shared state, from what App.vue made; its late-bound members given later. */
export function makeShellState(shared: ShellShared): ShellState {
  const given: Partial<ShellLate> = {};
  const late = {} as ShellLate;
  for (const k of LATE) {
    (late as unknown as Record<string, unknown>)[k] = (...args: unknown[]) => {
      const f = given[k] as ((...a: unknown[]) => unknown) | undefined;
      if (!f) throw new Error(`ShellState: ${k} was asked for before the composable that gives it was made`);
      return f(...args);
    };
  }
  return {
    ...shared,
    ...late,
    give(part) {
      Object.assign(given, part);
    },
  };
}

const SHELL_STATE: InjectionKey<ShellState> = Symbol('kuraa.shellState');
/** The state each component provided, for its own setup: `inject` sees only what a parent provides. */
const own = new WeakMap<ComponentInternalInstance, ShellState>();
/** The state a test gives composables it calls outside any component (withShellState). */
let outside: ShellState | null = null;

/** Provided at App.vue's root, for its own composables and every component under it. */
export function provideShellState(state: ShellState): ShellState {
  provide(SHELL_STATE, state);
  const at = getCurrentInstance();
  if (at) own.set(at, state);
  return state;
}

/** The window's shared state, as App.vue provided it (or a test, withShellState). */
export function useShellState(): ShellState {
  const at = getCurrentInstance();
  const state = (at && own.get(at)) ?? (hasInjectionContext() ? inject(SHELL_STATE, null) : null) ?? outside;
  if (!state) {
    throw new Error('useShellState(): no ShellState here. App.vue provides it at the root (provideShellState); a test calling a composable outside a component gives one with withShellState(testShellState(), …).');
  }
  return state;
}

/** For tests: `fn` run with `state` as the shared state its composables take, outside any component. */
export function withShellState<T>(state: ShellState, fn: () => T): T {
  const was = outside;
  outside = state;
  try {
    return fn();
  } finally {
    outside = was;
  }
}

/** For tests: the panes of `layout`, each group's own made at its first asking. */
function testPanes(layout: Readonly<Ref<L.Layout>>): PaneLookups {
  const own = new Map<string, Pane>();
  const noPane = newPane();
  return paneLookups(layout, (group) => {
    if (!layout.value.groups[group]) return noPane;
    if (!own.has(group)) own.set(group, newPane());
    return own.get(group)!;
  }, noPane);
}

/**
 * For tests: a shared state of nothing in particular (no workspace open, no files, one empty pane), with what the test
 * gives in its place; the late-bound members do nothing until given (by `over`, or by the composable under test).
 */
export function testShellState(over: Partial<ShellShared & ShellLate> = {}): ShellState {
  const files = over.files ?? shallowRef<TreeFile[]>([]);
  const layout = over.layout ?? shallowRef(L.single());
  const notice = over.notice ?? shallowRef<Notice | null>(null);
  const error = over.error ?? shallowRef<unknown>(null);
  const api = over.api ?? shallowRef(new HostApi('http://localhost', ''));
  const chosen = over.chosen ?? ref<string | null>(null);
  const shared: ShellShared = {
    hubApi: shallowRef(new HubApi('http://localhost', '')),
    hub: shallowRef(null),
    api,
    ready: ref(true),
    chosen,
    editingSettings: ref(false),
    // Made anew as the test changes the host or the workspace chosen, as the window's is.
    scope: over.scope ?? workspaceScopes(api, chosen),
    workspace: shallowRef(null),
    files,
    fileByPath: computed(() => byPath(files.value)),
    layout,
    path: computed(() => {
      const t = L.shownTab(layout.value.groups[layout.value.active]);
      return t?.kind === 'file' ? t.path : null;
    }),
    panes: testPanes(layout),
    rooms: shallowRef(undefined),
    settings: shallowRef(defaultSettings()),
    error,
    notice,
    fail: (e) => (error.value = e),
    notify: (text, kind = 'info') => (notice.value = { kind, text }),
    person: () => ({ name: 'Test', email: 'test@example.com' }),
    savingBattery: () => false,
    keys: makePageKeys(),
  };
  for (const k of Object.keys(shared) as (keyof ShellShared)[]) if (over[k] !== undefined) (shared as unknown as Record<string, unknown>)[k] = over[k];
  const state = makeShellState(shared);
  const nothing: ShellLate = {
    refreshTree: async () => undefined,
    layoutRestored: () => undefined,
    treeSoon: () => undefined,
    movedAtOnce: async (_from, _folder, _names, done) => (await done()) ?? false,
    removedAtOnce: () => undefined,
    shownDrawn: () => new Map(),
    select: () => undefined,
    drafts: () => new Set(),
    renaming: () => [],
    settleCutOff: () => undefined,
    followRename: () => undefined,
    keepLayout: () => undefined,
    // None in a test unless given: what is done to files is tried in the window.
    fileOps: () => {
      throw new Error('testShellState: no file actions here (give fileOps)');
    },
  };
  const late: Partial<ShellLate> = {};
  for (const k of LATE) (late as Record<string, unknown>)[k] = over[k] ?? nothing[k];
  state.give(late);
  return state;
}
