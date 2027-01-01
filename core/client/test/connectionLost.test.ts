// When the page says its connection to the host is lost (0662): after a moment for a host elsewhere, longer for the app's
// own, which the app starts again by itself (1015), and counted from the page's return, not from before it was frozen.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, shallowRef } from 'vue';
import type { WorkspaceLink } from '../src/types.js';

const link = (reachable: boolean): WorkspaceLink => ({ reachable, devices: null, online: null, state: null, trouble: [], health: null });

describe('the connection to the host, lost', () => {
  let page: EventTarget;
  /** What the host answers when asked whether it is there: refused, unless a test says. */
  let answer: () => Promise<unknown>;
  beforeEach(() => {
    vi.useFakeTimers({ now: 1_000_000 });
    vi.resetModules();
    page = new EventTarget();
    vi.stubGlobal('window', page);
    vi.stubGlobal('document', new EventTarget());
    answer = () => Promise.reject(new TypeError('Failed to fetch'));
    vi.stubGlobal('fetch', () => answer());
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  async function using(own: boolean) {
    // Loaded anew for each test, together: what listens to the page's return does so once for each loading.
    const { useConnectionLost } = await import('../src/connectionLost.js');
    const { testShellState, withShellState } = await import('../src/shellState.js');
    const at = shallowRef(link(true));
    const scope = effectScope();
    const { offline } = scope.run(() => withShellState(testShellState(), () => useConnectionLost({ status: () => null, typed: () => false, link: () => at.value, own: () => own, baseUrl: () => 'http://127.0.0.1:4000' })))!;
    const reach = async (reachable: boolean) => {
      at.value = link(reachable);
      await nextTick();
    };
    return { offline, reach, scope };
  }

  it('is said after 3.5 s of a host elsewhere, and after 12 s of the app’s own', async () => {
    for (const [own, before, after] of [[false, 3400, 200], [true, 11_900, 200]] as const) {
      const { offline, reach, scope } = await using(own);
      await reach(false);
      vi.advanceTimersByTime(before);
      expect(offline.value).toBe(false);
      await vi.advanceTimersByTimeAsync(after);
      expect(offline.value).toBe(true);
      await reach(true);
      expect(offline.value).toBe(false);
      scope.stop();
    }
  });

  it('is counted from the page’s return, and not said where the host answers by then', async () => {
    const { offline, reach, scope } = await using(true);
    await reach(false);
    // Frozen with the page, the timer runs out the moment it is back.
    await vi.advanceTimersByTimeAsync(12_100);
    expect(offline.value).toBe(true);
    page.dispatchEvent(new CustomEvent('kuraa:back', { detail: { awayMs: 180_000 } }));
    expect(offline.value).toBe(false);
    vi.advanceTimersByTime(4000);
    expect(offline.value).toBe(false);
    await reach(true);
    vi.advanceTimersByTime(20_000);
    expect(offline.value).toBe(false);
    scope.stop();
  });

  it('is not said while the app’s own host is at work, nor as soon as it answers, but is where it stays lost', async () => {
    let done: (v: unknown) => void = () => undefined;
    answer = () => new Promise((r) => (done = r));
    const { offline, reach, scope } = await using(true);
    await reach(false);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(offline.value).toBe(false);
    done({});
    await vi.advanceTimersByTimeAsync(11_900);
    expect(offline.value).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    expect(offline.value).toBe(true);
    scope.stop();
  });
});
