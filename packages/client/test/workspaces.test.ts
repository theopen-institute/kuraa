// The workspace last open is kept by its host's address: one on this computer by its name alone. And a workspace being
// copied here is listed as it begins, not once it is here.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import type { HubWorkspace } from '../src/api.js';
import type { Settings } from '../src/settings.js';
import { keptAs, useWorkspaces } from '../src/workspaces.js';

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
