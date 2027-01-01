// What is done to the host's workspaces from the page (workspaceActions.ts), as another is chosen (1000 A14, C1): the one
// open is left only once the next is chosen, and an answer that comes after another was chosen does nothing to it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick, ref, shallowRef, watch } from 'vue';
import { ApiError, HostApi, type HubWorkspace, type TreeFile, type WorkspaceInfo } from '../src/api.js';
import { askCopies, copiesAsked } from '../src/copiesAsked.js';
import { HubApi } from '../src/hubApi.js';
import type { Settings } from '../src/settings.js';
import { useRenames } from '../src/renames.js';
import { testShellState, withShellState } from '../src/shellState.js';
import { S } from '../src/strings.js';
import { useWorkspaceActions } from '../src/workspaceActions.js';
import { useWorkspaces } from '../src/workspaces.js';

/** The questions the page asks, answered as each test says. */
const asked = vi.hoisted(() => ({ text: null as null | ((said: string | null) => void), choice: 'ok' as 'ok' | 'other' | null, sure: true, said: [] as string[], question: '', boxes: [] as string[], ticked: null as number | null }));
vi.mock('../src/ask.js', () => ({
  askText: () => new Promise<string | null>((resolve) => (asked.text = resolve)),
  askConfirm: (m: string) => (asked.said.push(m), Promise.resolve(asked.sure)),
  askConfirmChecked: () => Promise.resolve({ yes: true, checked: false }),
  askConfirmOneOf: (said: string, _ok: string, boxes: string[]) => ((asked.question = said), (asked.boxes = boxes), Promise.resolve({ yes: true, ticked: asked.ticked })),
  askChoice: (m: string) => (asked.said.push(m), Promise.resolve(asked.choice)),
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
    namingWorkspace: shallowRef(null),
    closeSettings: () => Promise.resolve(true),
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

describe('a workspace whose folder another computer took (1000 B8)', () => {
  beforeEach(() => {
    asked.said = [];
    asked.choice = 'ok';
    asked.sure = true;
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    asked.choice = 'ok';
    asked.sure = true;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const TAKEN: HubWorkspace = { ...NEW, error: 'Its folder was opened on another computer.', takeBack: true };
  async function choosing() {
    const win = await aWindow();
    win.answer([OLD, TAKEN]);
    await win.w.load();
    const takeBack = vi.spyOn(HubApi.prototype, 'takeBack').mockImplementation(() => (win.answer([OLD, NEW]), Promise.resolve(NEW)));
    const remove = vi.spyOn(HubApi.prototype, 'remove').mockResolvedValue(null);
    await win.actions.switchWorkspace('new');
    return { win, takeBack, remove };
  }

  it('is taken back once asked again, saying what it does, then opened', async () => {
    const { win, takeBack, remove } = await choosing();
    expect(asked.said).toEqual([S.app.takenElsewhere('New'), S.app.takeBackSure('New')]);
    expect(takeBack).toHaveBeenCalledWith('new');
    expect(remove).not.toHaveBeenCalled();
    expect(win.w.chosen.value).toBe('new');
  });

  it('is left as it is where the second question is answered no, or the first', async () => {
    asked.sure = false;
    const no = await choosing();
    expect(no.takeBack).not.toHaveBeenCalled();
    asked.choice = null;
    const neither = await choosing();
    expect(neither.takeBack).not.toHaveBeenCalled();
    expect(neither.remove).not.toHaveBeenCalled();
    expect(neither.win.w.chosen.value).toBe('old');
  });

  it('is taken off the list where that is chosen', async () => {
    asked.choice = 'other';
    const { takeBack, remove } = await choosing();
    expect(takeBack).not.toHaveBeenCalled();
    expect(remove).toHaveBeenCalledWith('new');
  });
});

describe('an answer that comes once another workspace is open (1000 C1)', () => {
  beforeEach(() => vi.spyOn(console, 'warn').mockImplementation(() => undefined));
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('a name typed for Rename workspace… renames nothing', async () => {
    const win = await aWindow();
    win.answer([OLD, NEW]);
    await win.w.load();
    const renamed = vi.spyOn(HostApi.prototype, 'renameWorkspace').mockResolvedValue('Renamed');
    const renaming = win.actions.renameWorkspace();
    // The prompt open on the old one; meanwhile, the new one opened (from another window, a key, the list read again).
    await win.actions.switchWorkspace('new');
    asked.text!('Renamed');
    await renaming;
    expect(renamed).not.toHaveBeenCalled();
  });

  it('Invite people… opens on no other workspace', async () => {
    const win = await aWindow();
    win.answer([OLD, NEW]);
    await win.w.load();
    let answered!: (v: { enabled: boolean }) => void;
    vi.spyOn(HostApi.prototype, 'peers').mockReturnValue(new Promise((resolve) => (answered = resolve)) as never);
    const inviting = win.actions.invite();
    await win.actions.switchWorkspace('new');
    answered({ enabled: true });
    await inviting;
    expect(win.inviting.value).toBeNull();
  });
});

describe('a rename answered once another workspace is open (1000 C1)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('moves no tab of the other\'s, nor keeps its panes with it', async () => {
    const api = shallowRef(new HostApi('http://hub.example/w/old', ''));
    const chosen = ref<string | null>('old');
    const followed: string[] = [];
    const kept: string[] = [];
    const state = testShellState({ api, chosen, followRename: (from, to) => void followed.push(`${from}→${to}`), keepLayout: () => void kept.push(String(chosen.value)) });
    const { filesApi } = withShellState(state, () => useRenames());
    let answered!: () => void;
    vi.spyOn(HostApi.prototype, 'renameFile').mockReturnValue(new Promise((resolve) => (answered = () => resolve({} as never))) as never);
    const renaming = filesApi.value.renameFile('a.md', 'b.md');
    expect([...state.renaming()].map((m) => m.to)).toEqual(['b.md']);
    // Another workspace opened while its host answers: its panes, kept, know nothing of it.
    chosen.value = 'new';
    api.value = new HostApi('http://hub.example/w/new', '');
    await nextTick();
    expect([...state.renaming()]).toEqual([]);
    answered();
    await renaming;
    expect(followed).toEqual([]);
    expect(kept).toEqual(['old']);
  });
});

describe('Duplicate… (0914, 1070, 1074)', () => {
  beforeEach(() => {
    asked.said = [];
    asked.boxes = [];
    asked.ticked = null;
    asked.sure = true;
  });
  afterEach(() => {
    asked.ticked = null;
    asked.sure = true;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  /** The workspace duplicated, with others in it or not; what the hub was asked. */
  async function duplicating(others: boolean, refusal?: ApiError, othersFiles = false) {
    const win = await aWindow();
    const people = [{ id: 'ada', you: true }, ...(others ? [{ id: 'bo' }] : [])];
    vi.spyOn(HostApi.prototype, 'peers').mockResolvedValue({ enabled: true, people: { founded: true, people, ...(othersFiles ? { othersFiles } : {}) } } as never);
    win.answer([OLD, NEW]);
    const answer = (without: string[] = []) => (refusal && !without.length ? Promise.reject(refusal) : Promise.resolve(NEW));
    const duplicate = vi.spyOn(HubApi.prototype, 'duplicate').mockImplementation((_id, _sealed, without) => answer(without));
    const fork = vi.spyOn(HubApi.prototype, 'forkBeside').mockImplementation((_id, without) => answer(without));
    await win.actions.duplicateWorkspace('old');
    return { win, duplicate, fork };
  }

  it('of one you are alone in: no places to keep; its one box, a sealed copy', async () => {
    asked.ticked = 0;
    const { win, duplicate, fork } = await duplicating(false);
    expect(asked.boxes).toEqual([S.openFolder.sealedBox]);
    expect(duplicate.mock.calls).toEqual([['old', true, []]]);
    expect(fork).not.toHaveBeenCalled();
    expect(win.w.chosen.value).toBe('new');
  });

  it('says what it leaves out only where some files are for others alone', async () => {
    await duplicating(true);
    expect(asked.question).not.toContain('except');
    vi.restoreAllMocks();
    await duplicating(true, undefined, true);
    expect(asked.question).toContain('except the files you can’t read');
  });

  it('of a shared one, everyone’s place kept: a fork made beside it; else a copy of your own', async () => {
    asked.ticked = 0;
    const kept = await duplicating(true);
    expect(asked.boxes).toEqual([S.menu.duplicatePlaces, S.openFolder.sealedBox]);
    expect(kept.fork.mock.calls).toEqual([['old', []]]);
    expect(kept.duplicate).not.toHaveBeenCalled();
    vi.restoreAllMocks();
    for (const [ticked, sealed] of [[null, false], [1, true]] as const) {
      asked.ticked = ticked;
      const own = await duplicating(true);
      expect(own.duplicate.mock.calls).toEqual([['old', sealed, []]]);
      expect(own.fork).not.toHaveBeenCalled();
      vi.restoreAllMocks();
    }
  });

  it('refused for past versions no device can give: made without them once asked, naming their files; not where answered no', async () => {
    const refusal = new ApiError(409, 'It would lack two.', { error: 'It would lack two.', lacking: ['a.pdf', 'b.mov'] });
    const { duplicate, win } = await duplicating(false, refusal);
    expect(asked.said).toEqual([S.menu.copyWithoutAsk('It would lack two.', ['a.pdf', 'b.mov'])]);
    expect(asked.said[0]).toContain('a.pdf and b.mov');
    expect(duplicate.mock.calls).toEqual([['old', false, []], ['old', false, ['a.pdf', 'b.mov']]]);
    expect(win.w.chosen.value).toBe('new');
    vi.restoreAllMocks();
    asked.sure = false;
    const no = await duplicating(false, refusal);
    expect(no.duplicate).toHaveBeenCalledTimes(1);
    expect(no.win.w.chosen.value).toBe('old');
    expect(no.win.error.value).toBeNull();
  });
});

describe('workspaces of yours asked for here (1140)', () => {
  const NOVEL = { id: 'novel', name: 'Novel', on: ['Ada’s Mac'] };
  const GRANT = { id: 'grant', name: 'Grant', on: ['Ada’s Mac'] };
  beforeEach(() => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('are kept until each is here, or said not to be: a page closed meanwhile copies the rest as it is next opened', async () => {
    const win = await aWindow();
    const hub = win.w.hubApi.value;
    const opened: string[] = [];
    let answer: (id: string) => Promise<HubWorkspace> = () => Promise.reject(new ApiError(0, 'Failed to fetch'));
    vi.spyOn(HubApi.prototype, 'openYours').mockImplementation((id: string) => (opened.push(id), answer(id)) as never);
    // Its host gone as the first is copied: both still asked for.
    await win.actions.copyYours([NOVEL, GRANT]);
    expect(copiesAsked(hub).map((w) => w.id)).toEqual(['novel', 'grant']);
    // Opened again: one comes, and none of your devices has the other, which is said once.
    answer = (id) => (id === 'novel' ? Promise.resolve(NEW) : Promise.reject(new ApiError(404, 'None of your devices has it')));
    await win.actions.copyAsked();
    expect(opened).toEqual(['novel', 'grant', 'novel', 'grant']);
    expect(copiesAsked(hub)).toEqual([]);
    // One here by then is not asked for again.
    askCopies(hub, [NOVEL]);
    win.answer([OLD, { ...NEW, workspace: 'novel' }]);
    await win.w.load();
    await win.actions.copyAsked();
    expect(opened).toHaveLength(4);
    expect(copiesAsked(hub)).toEqual([]);
  });
});
