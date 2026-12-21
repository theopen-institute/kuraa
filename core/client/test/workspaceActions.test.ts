// What is done to the host's workspaces from the page (workspaceActions.ts), as another is chosen (1000 A14, C1): the one
// open is left only once the next is chosen.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick, ref, shallowRef, watch } from 'vue';
import type { HubWorkspace, TreeFile, WorkspaceInfo } from '../src/api.js';
import type { Settings } from '../src/settings.js';
import { testShellState, withShellState } from '../src/shellState.js';
import { S } from '../src/strings.js';
import { useWorkspaceActions } from '../src/workspaceActions.js';
import { useWorkspaces } from '../src/workspaces.js';

/** The questions the page asks, answered as each test says. */
const asked = vi.hoisted(() => ({ text: null as null | ((said: string | null) => void) }));
vi.mock('../src/ask.js', () => ({
  askText: () => new Promise<string | null>((resolve) => (asked.text = resolve)),
  askConfirm: () => Promise.resolve(true),
  askConfirmChecked: () => Promise.resolve({ yes: true, checked: false }),
  askChoice: () => Promise.resolve('ok'),
  askChoiceChecked: () => Promise.resolve({ chose: 'ok', checked: false }),
  askTell: () => Promise.resolve(),
}));

const OLD: HubWorkspace = { id: 'old', name: 'Old', path: '/old', peers: false };
const NEW: HubWorkspace = { id: 'new', name: 'New', path: '/new', peers: false };

/**
 * A window on a hub, as App.vue makes it: its workspaces, the one chosen with its files and what its host says of it,
 * which go as it is left (its scope let go of); the hub's list answered as `list` says, or not at all.
 */
async function aWindow() {
  let list: HubWorkspace[] | 'unanswered' = [OLD];
  vi.stubGlobal('fetch', (url: string) => {
    if (url.endsWith('/hub/api/workspaces')) {
      if (list === 'unanswered') return Promise.reject(new TypeError('Failed to fetch'));
      return Promise.resolve(Response.json({ workspaces: list, canAdd: true, canInvite: true }));
    }
    return Promise.resolve(Response.json({}));
  });
  const error = shallowRef<unknown>(null);
  const settings = ref({ hostUrl: 'http://hub.example', token: 'code', name: 'Ada', email: 'ada@example.com' } as Settings);
  const w = useWorkspaces({ settings, active: () => true, preferred: () => undefined, onError: (m) => (error.value = m) });
  await vi.waitFor(() => expect(w.chosen.value).toBe('old'));
  const files = shallowRef<TreeFile[]>([{ path: 'a.md', type: null }]);
  const workspace = shallowRef<WorkspaceInfo | null>({ name: 'Old' } as WorkspaceInfo);
  // Left as its scope is let go of (App.vue's).
  watch(w.scope, () => {
    files.value = [];
    workspace.value = null;
  });
  const state = testShellState({ hubApi: w.hubApi, hub: w.workspaces, api: w.api, chosen: w.chosen, scope: w.scope, ready: w.ready, files, workspace, error, settings });
  const inviting = shallowRef<{ syncing: boolean } | null>(null);
  const actions = withShellState(state, () => useWorkspaceActions({
    hub: w.workspaces,
    chosen: w.chosen,
    canAdd: w.canAdd,
    canOpenFolder: w.canOpenFolder,
    ownerOff: w.ownerOff,
    workspacesFolder: w.folder,
    hasTrash: w.hasTrash,
    loadHub: (id) => w.load(id),
    whileUnderWay: w.whileUnderWay,
    shell: () => ({}) as never,
    carryYours: () => undefined,
    addingWorkspace: ref(false),
    inviting,
    claiming: shallowRef(null),
    historyKey: ref(0),
  }));
  return { w, files, workspace, error, inviting, actions, answer: (l: HubWorkspace[] | 'unanswered') => (list = l) };
}

describe('another workspace opened (1000 A14)', () => {
  beforeEach(() => vi.spyOn(console, 'warn').mockImplementation(() => undefined));
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('where the hub\'s list is not read, leaves the one open as it was, and says why', async () => {
    const win = await aWindow();
    const scope = win.w.scope.value;
    win.answer('unanswered');
    await win.actions.workspaceAdded(NEW);
    await nextTick();
    expect(win.w.chosen.value).toBe('old');
    expect(win.w.scope.value).toBe(scope);
    expect(scope.isOpen()).toBe(true);
    expect(win.files.value.map((f) => f.path)).toEqual(['a.md']);
    expect(win.workspace.value?.name).toBe('Old');
    expect(win.error.value).toMatch(/Cannot reach the host at http:\/\/hub\.example/);
  });

  it('where the list has it but it cannot be opened, leaves the one open as it was, and says why', async () => {
    const win = await aWindow();
    win.answer([OLD, { ...NEW, error: 'its folder is gone' }]);
    await win.actions.workspaceAdded(NEW);
    await nextTick();
    expect(win.w.chosen.value).toBe('old');
    expect(win.files.value.map((f) => f.path)).toEqual(['a.md']);
    expect(win.error.value).toBe(S.app.cannotOpenWorkspace('New', 'its folder is gone'));
  });

  it('where it is chosen, leaves the one open then, as its scope is let go of', async () => {
    const win = await aWindow();
    const scope = win.w.scope.value;
    win.answer([OLD, NEW]);
    await win.actions.workspaceAdded(NEW);
    await nextTick();
    expect(win.w.chosen.value).toBe('new');
    expect(scope.left).toBe(true);
    expect(win.files.value).toEqual([]);
  });
});
