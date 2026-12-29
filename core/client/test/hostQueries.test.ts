// What the window reads of the host again and again, as queries (0831 R9: hostQueries.ts): the open workspace's link
// read from its five answers, kept under the host it is from, asked again every few seconds and not while the window is
// hidden; who may change a file never another file's; what was known of a file standing where the host does not answer.
import { afterEach, describe, expect, it, vi } from 'vitest';

// TanStack Query (0363) takes a page with no window for a server, and polls nothing there: a window, before it loads.
vi.hoisted(() => {
  (globalThis as { window?: unknown }).window ??= globalThis;
});
import { createRenderer, defineComponent, h, ref, shallowRef } from 'vue';
import { focusManager, VueQueryPlugin } from '@tanstack/vue-query';
import { ApiError, type FileAccess, type HostApi, type PeersInfo } from '../src/api.js';
import { makeQueryClient } from '../src/forApi.js';
import { useFileQueries, useMayMakeQueries, useWorkspaceLink } from '../src/hostQueries.js';

afterEach(() => {
  focusManager.setFocused(undefined);
  vi.useRealTimers();
});

/** Vue without a page (as audit-low.test.ts): `setup` run in a component, with the page's query cache. */
function mountBare(setup: () => void) {
  type El = { children: El[]; parent: El | null };
  const el = (): El => ({ children: [], parent: null });
  const { createApp } = createRenderer<El, El>({
    insert: (child, parent) => {
      child.parent = parent;
      parent.children.push(child);
    },
    remove: (child) => {
      if (child.parent) child.parent.children = child.parent.children.filter((c) => c !== child);
      child.parent = null;
    },
    createElement: el,
    createText: el,
    createComment: el,
    setText: () => undefined,
    setElementText: () => undefined,
    parentNode: (node) => node.parent,
    nextSibling: () => null,
    patchProp: () => undefined,
  });
  const app = createApp(defineComponent({
    setup() {
      setup();
      return () => h('div');
    },
  }));
  app.use(VueQueryPlugin, { queryClient: makeQueryClient() });
  app.mount(el());
  return app;
}

/** A host answering its six questions; `peers` as given. */
function host(baseUrl: string, peers: () => Promise<PeersInfo>) {
  return {
    baseUrl,
    peers: vi.fn(peers),
    backups: vi.fn(async () => ({ backups: [] })),
    heldDeletions: vi.fn(async () => ({ held: [] })),
    deletedElsewhere: vi.fn(async () => ({ notices: [] })),
    notKept: vi.fn(async () => ({ files: [] })),
    historyChecked: vi.fn(async () => ({ checked: null })),
  };
}
const alone = { enabled: false, devices: [] } as unknown as PeersInfo;

describe('the open workspace’s link', () => {
  it('is read from its host’s answers, asked again every few seconds, and not while the window is hidden', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] });
    const a = host('http://a', async () => alone);
    let link!: ReturnType<typeof useWorkspaceLink>['link'];
    const app = mountBare(() => {
      ({ link } = useWorkspaceLink({ api: shallowRef(a as unknown as HostApi), ready: ref(true), savingBattery: () => false }));
    });
    expect(link.value).toBeNull();
    await vi.advanceTimersByTimeAsync(0);
    expect(link.value).toMatchObject({ reachable: true, devices: null, online: null, heldDeletions: [] });
    expect(a.peers).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(5000);
    expect(a.peers).toHaveBeenCalledTimes(2);
    expect(a.historyChecked).toHaveBeenCalledTimes(2);
    // Hidden: nothing asked.
    focusManager.setFocused(false);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(a.peers).toHaveBeenCalledTimes(2);
    // Seen again: asked again.
    focusManager.setFocused(true);
    await vi.advanceTimersByTimeAsync(5000);
    expect(a.peers).toHaveBeenCalledTimes(3);
    app.unmount();
  });

  it('says a host that refused its devices reachable, one not reached not', async () => {
    const refused = host('http://r', async () => {
      throw new ApiError(403, 'Not allowed');
    });
    const gone = host('http://g', async () => {
      throw new ApiError(0, 'Not reached');
    });
    const api = shallowRef(refused as unknown as HostApi);
    let link!: ReturnType<typeof useWorkspaceLink>['link'];
    const app = mountBare(() => {
      ({ link } = useWorkspaceLink({ api, ready: ref(true), savingBattery: () => false }));
    });
    await vi.waitFor(() => expect(link.value).toMatchObject({ reachable: true, devices: null, trouble: [] }));
    api.value = gone as unknown as HostApi;
    await vi.waitFor(() => expect(link.value).toMatchObject({ reachable: false }));
    app.unmount();
  });

  it('never shows an answer from a workspace no longer open', async () => {
    let answer!: (p: PeersInfo) => void;
    const slow = host('http://slow', () => new Promise<PeersInfo>((resolve) => (answer = resolve)));
    const quick = host('http://quick', async () => ({ enabled: true, devices: [{ id: 'd', online: true }] }) as unknown as PeersInfo);
    const api = shallowRef(slow as unknown as HostApi);
    let link!: ReturnType<typeof useWorkspaceLink>['link'];
    const app = mountBare(() => {
      ({ link } = useWorkspaceLink({ api, ready: ref(true), savingBattery: () => false }));
    });
    await vi.waitFor(() => expect(slow.peers).toHaveBeenCalled());
    api.value = quick as unknown as HostApi;
    await vi.waitFor(() => expect(link.value?.devices).toEqual({ online: 1, total: 1, servers: 0 }));
    // The first workspace's answer comes late: kept under its own host, not shown for this one.
    answer(alone);
    await new Promise((r) => setTimeout(r, 10));
    expect(link.value?.devices).toEqual({ online: 1, total: 1, servers: 0 });
    app.unmount();
  });
});

describe('who may change each file shown', () => {
  it('is said of that file alone, and stands where the host stops answering', async () => {
    const may: Record<string, FileAccess> = {
      'a.md': { canWrite: true } as FileAccess,
      'b.md': { canWrite: false } as FileAccess,
    };
    let offline = false;
    const api = {
      baseUrl: 'http://h',
      access: vi.fn(async (p: string) => {
        if (offline) throw new ApiError(0, 'Not reached');
        return may[p]!;
      }),
      outsideLink: vi.fn(async () => null),
    };
    const paths = ref(['a.md']);
    let files!: ReturnType<typeof useFileQueries>;
    const app = mountBare(() => {
      files = useFileQueries({ api: shallowRef(api as unknown as HostApi), paths: () => paths.value, savingBattery: () => false });
    });
    expect(files.accessOf('a.md')).toBeUndefined();
    await vi.waitFor(() => expect(files.accessOf('a.md')?.canWrite).toBe(true));
    // Another file shown: nothing known of it until its host says, never the first one's.
    paths.value = ['b.md'];
    expect(files.accessOf('b.md')).toBeUndefined();
    await vi.waitFor(() => expect(files.accessOf('b.md')?.canWrite).toBe(false));
    // Not answered: what was known stands; a file nothing was known of is known to have nothing said.
    offline = true;
    paths.value = ['b.md', 'c.md'];
    files.load();
    await vi.waitFor(() => expect(files.accessOf('c.md')).toBeNull());
    expect(files.accessOf('b.md')?.canWrite).toBe(false);
    app.unmount();
  });
});

describe('whether you may make a file in a folder', () => {
  it('is asked again of every folder once where ＋ is says otherwise: the rules changed (only-read.spec, 0.32.1)', async () => {
    // Timers alone: ＋'s folder read again as the interval comes, while a folder's answer is still within its keeping.
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] });
    let may = false;
    const api = { baseUrl: 'http://h', mayMake: vi.fn(async (_folder: string) => may) };
    let queries!: ReturnType<typeof useMayMakeQueries>;
    const app = mountBare(() => {
      queries = useMayMakeQueries({ api: shallowRef(api as unknown as HostApi), folder: ref(''), shared: ref(true), savingBattery: () => false });
    });
    const asked = async (folder: string) => {
      const answer = queries.mayMakeIn(folder);
      await vi.advanceTimersByTimeAsync(0);
      return answer;
    };
    await vi.advanceTimersByTimeAsync(0);
    expect(queries.here.value).toBe(false);
    expect(await asked('drafts')).toBe(false);
    // Kept a while: not asked again at once.
    expect(await asked('drafts')).toBe(false);
    expect(api.mayMake.mock.calls.filter(([f]) => f === 'drafts')).toHaveLength(1);
    // Another device changed the rules (no feed says so): ＋'s folder, read again, says otherwise; the folder's kept answer
    // is let go of, though not yet as old as it is kept for.
    may = true;
    await vi.advanceTimersByTimeAsync(10_000);
    expect(queries.here.value).toBe(true);
    expect(await asked('drafts')).toBe(true);
    app.unmount();
  });
});
