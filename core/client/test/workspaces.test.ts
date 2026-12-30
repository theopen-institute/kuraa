// The workspace last open is kept by its host's address: one on this computer by its name alone. And a workspace being
// copied here is listed as it begins, not once it is here. And one taken off the hub since the list was read is let go.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import type { HubWorkspace } from '../src/api.js';
import type { Settings } from '../src/settings.js';
import { keptAs } from '../src/keptAs.js';
import { forgetLast, keepLast, lastOr } from '../src/lastAnswers.js';
import { useWorkspaces } from '../src/workspaces.js';

describe('the workspace last open', () => {
  it('is kept for a host on this computer whatever port it takes this time (the desktop app’s changes at each start)', () => {
    expect(keptAs('http://127.0.0.1:53211')).toBe(keptAs('http://127.0.0.1:61002'));
    expect(keptAs('http://localhost:4321')).toBe('http://localhost');
  });

  it('is kept per address for a host elsewhere', () => {
    expect(keptAs('https://notes.example.org:8443')).toBe('https://notes.example.org:8443');
    expect(keptAs('http://192.168.1.20:4321')).not.toBe(keptAs('http://192.168.1.20:4322'));
  });
});

describe('a workspace being copied here', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('is listed, as opening, while its copy is under way, not only once it is here (or the page is loaded again)', async () => {
    vi.useFakeTimers();
    // The host's list: the copy's workspace on it, as opening, once the copy has begun (after asking your devices).
    let list: HubWorkspace[] = [{ id: 'mine', name: 'Mine', path: '', peers: true }];
    vi.stubGlobal('fetch', () => Promise.resolve(new Response(JSON.stringify({ workspaces: list, canAdd: true, canInvite: true }), { status: 200, headers: { 'content-type': 'application/json' } })));
    const settings = ref({ hostUrl: 'http://host.example', token: 'code' } as Settings);
    const w = useWorkspaces({ settings, active: () => true, preferred: () => undefined, onError: () => undefined });
    await vi.waitFor(() => expect(w.workspaces.value?.map((x) => x.id)).toEqual(['mine']));

    let copied!: () => void;
    const copy = w.whileUnderWay(new Promise<void>((r) => (copied = r)));
    list = [...list, { id: 'ipq', name: 'IPQ', path: '', peers: true, opening: true }];
    await vi.advanceTimersByTimeAsync(1000);
    await vi.advanceTimersByTimeAsync(1000);
    expect(w.workspaces.value?.find((x) => x.id === 'ipq')?.opening).toBe(true);

    // Copied and opened: so it says, and it is asked no more once nothing is under way or opening.
    list = list.map((x) => ({ ...x, opening: false }));
    copied();
    await copy;
    await vi.advanceTimersByTimeAsync(1000);
    expect(w.workspaces.value?.find((x) => x.id === 'ipq')?.opening).toBe(false);
    const asked = vi.fn(() => Promise.resolve(new Response('{}')));
    vi.stubGlobal('fetch', asked);
    await vi.advanceTimersByTimeAsync(5000);
    expect(asked).not.toHaveBeenCalled();
  });
});

describe('a workspace taken off the hub since its list was read (0536)', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('is let go: the list read again, once for many such answers, and another opened in its place', async () => {
    vi.useFakeTimers();
    let list: HubWorkspace[] = [{ id: 'ipq', name: 'IPQ', path: '', peers: true }, { id: 'mine', name: 'Mine', path: '', peers: true }];
    const listed = vi.fn();
    vi.stubGlobal('fetch', (url: string) => {
      if (url.endsWith('/hub/api/workspaces')) {
        listed();
        return Promise.resolve(Response.json({ workspaces: list, canAdd: true, canInvite: true }));
      }
      return Promise.resolve(Response.json({ error: 'No workspace ipq', noWorkspace: true }, { status: 404 }));
    });
    const settings = ref({ hostUrl: 'http://host.example', token: 'code' } as Settings);
    const w = useWorkspaces({ settings, active: () => true, preferred: () => 'ipq', onError: () => undefined });
    await vi.waitFor(() => expect(w.chosen.value).toBe('ipq'));
    expect(listed).toHaveBeenCalledTimes(1);

    // Taken off: its tree, its features, asked at once, each answered so.
    list = list.filter((x) => x.id !== 'ipq');
    await Promise.all([w.api.value.tree(), w.api.value.features(), w.api.value.workspace()].map((p) => p.catch(() => undefined)));
    expect(listed).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(listed).toHaveBeenCalledTimes(2);
    expect(w.chosen.value).toBe('mine');
  });

  it('is not taken for gone where a file in it is not found (a 404 not saying so)', async () => {
    vi.useFakeTimers();
    const listed = vi.fn();
    vi.stubGlobal('fetch', (url: string) => {
      if (url.endsWith('/hub/api/workspaces')) {
        listed();
        return Promise.resolve(Response.json({ workspaces: [{ id: 'mine', name: 'Mine', path: '', peers: true }], canAdd: true, canInvite: true }));
      }
      return Promise.resolve(Response.json({ error: 'No such file' }, { status: 404 }));
    });
    const settings = ref({ hostUrl: 'http://host.example', token: 'code' } as Settings);
    const w = useWorkspaces({ settings, active: () => true, preferred: () => undefined, onError: () => undefined });
    await vi.waitFor(() => expect(w.chosen.value).toBe('mine'));
    await w.api.value.tree().catch(() => undefined);
    await vi.advanceTimersByTimeAsync(1000);
    expect(listed).toHaveBeenCalledTimes(1);
  });
});

describe('the workspaces as the page last had them (1100)', () => {
  const HUB = 'http://127.0.0.1:47213';
  const workspace = (id: string): HubWorkspace => ({ id, name: id, path: '', peers: false });
  const said = (...ids: string[]) => ({ workspaces: ids.map(workspace), canAdd: true, canInvite: true });
  const browser = new Map<string, string>();

  afterEach(() => {
    browser.clear();
    forgetLast();
    vi.unstubAllGlobals();
  });

  /** A page that starts from a list with `mine` alone, told to open `opens`; `answer` has the host answer. */
  async function started(opens: string) {
    vi.stubGlobal('localStorage', { getItem: (k: string) => browser.get(k) ?? null, setItem: (k: string, v: string) => void browser.set(k, v), removeItem: (k: string) => void browser.delete(k) });
    await lastOr(`${HUB}/hub/api/workspaces`, async () => said('mine'));
    keepLast(`${HUB}/w/mine`, []);
    forgetLast();
    let answer = () => {};
    const held = new Promise<void>((r) => (answer = r));
    vi.stubGlobal('fetch', async () => {
      await held;
      return new Response(JSON.stringify(said('mine', 'added')), { status: 200, headers: { 'content-type': 'application/json' } });
    });
    const w = useWorkspaces({ settings: ref({ hostUrl: HUB, token: 'code' } as Settings), active: () => true, preferred: () => opens, onError: () => undefined });
    return { w, answer };
  }

  it('opens the one it is to open at once where the list has it', async () => {
    const { w, answer } = await started('mine');
    await vi.waitFor(() => expect(w.ready.value).toBe(true));
    expect(w.chosen.value).toBe('mine');
    answer();
    await vi.waitFor(() => expect(w.workspaces.value?.length).toBe(2));
    expect(w.chosen.value).toBe('mine');
  });

  it('waits for the host where the list lacks it (added since), and opens no other in its place', async () => {
    const { w, answer } = await started('added');
    await new Promise((r) => setTimeout(r, 20));
    expect(w.chosen.value).toBeNull();
    expect(w.ready.value).toBe(false);
    answer();
    await vi.waitFor(() => expect(w.chosen.value).toBe('added'));
  });
});
