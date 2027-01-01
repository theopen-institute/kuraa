// A reading of this device's own host asked again where it was not reached (1153): as the app comes back to the front its
// host listens a moment after the page is awake, and what was on its way as they were frozen is lost.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineRoute } from '@kuraa-writer/feature-kit';
import { AGAIN_FOR_MS } from '../src/askAgain.js';
import { BACK_EVENT } from '../src/cameBack.js';
import { HostApi } from '../src/hostApi.js';
import { forgetLanes } from '../src/openingLane.js';

const HERE = 'http://127.0.0.1:47213/w/notes';
const ME = { name: 'A', email: '', color: '' };

/** The host: listening or not, as the test says; how often it was asked. */
function host() {
  const h = { listens: false, asked: 0, cut: false };
  vi.stubGlobal('fetch', async () => {
    h.asked++;
    if (!h.listens) throw new TypeError('Load failed');
    if (h.cut) {
      h.cut = false;
      return { ok: true, status: 200, json: async () => { throw new TypeError('Load failed'); } };
    }
    return Response.json({ files: [] });
  });
  return h;
}
/** How it went so far: what it gave, or why not; null while it waits. */
function outcome(p: Promise<unknown>) {
  const o: { said: unknown } = { said: null };
  p.then((v) => (o.said = v), (e: Error) => (o.said = e));
  return o;
}
/** The page and its window, the same for every test: what follows them does so once. */
const page = Object.assign(new EventTarget(), { hidden: false });
const win = new EventTarget();
function hide(now: boolean) {
  page.hidden = now;
  page.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(() => {
  vi.useFakeTimers();
  forgetLanes();
  page.hidden = false;
  vi.stubGlobal('document', page);
  vi.stubGlobal('window', win);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('a reading of this device’s host, not reached (1153)', () => {
  it('waits for it, and is answered once it listens', async () => {
    const h = host();
    const api = new HostApi(HERE, 'code');
    const tree = outcome(api.tree());
    const route = outcome(api.featureRoute('f', defineRoute({ method: 'GET', path: 'x' }), {}, ME));
    await vi.advanceTimersByTimeAsync(4000);
    expect([tree.said, route.said]).toEqual([null, null]);
    h.listens = true;
    await vi.advanceTimersByTimeAsync(1000);
    expect(tree.said).toEqual({ files: [] });
    expect(route.said).toBeUndefined();
  });

  it('is asked again where its answer was cut off on its way', async () => {
    const h = host();
    h.listens = h.cut = true;
    const tree = outcome(new HostApi(HERE, 'code').tree());
    await vi.advanceTimersByTimeAsync(200);
    expect(tree.said).toEqual({ files: [] });
    expect(h.asked).toBe(2);
  });

  it('says it is not reached after a while', async () => {
    host();
    const tree = outcome(new HostApi(HERE, 'code').tree());
    await vi.advanceTimersByTimeAsync(AGAIN_FOR_MS - 1000);
    expect(tree.said).toBeNull();
    await vi.advanceTimersByTimeAsync(2500);
    expect(tree.said).toMatchObject({ status: 0, code: 'unavailable' });
  });

  it('counts that time from coming back, not from before the app was frozen, and asks at once', async () => {
    const h = host();
    const tree = outcome(new HostApi(HERE, 'code').tree());
    await vi.advanceTimersByTimeAsync(0);
    hide(true);
    // Frozen for an hour: no timer ran, and the clock went on.
    vi.setSystemTime(Date.now() + 3_600_000);
    await vi.advanceTimersByTimeAsync(5000);
    expect(tree.said).toBeNull();
    hide(false);
    await vi.advanceTimersByTimeAsync(AGAIN_FOR_MS - 1000);
    expect(tree.said).toBeNull();
    h.listens = true;
    win.dispatchEvent(new CustomEvent(BACK_EVENT, { detail: { awayMs: 3_600_000 } }));
    await vi.advanceTimersByTimeAsync(0);
    expect(tree.said).toEqual({ files: [] });
  });

  it('fails at once for a change, for a host elsewhere, and for what tells the connection by it', async () => {
    const h = host();
    const change = outcome(new HostApi(HERE, 'code').setOrder('', []));
    const elsewhere = outcome(new HostApi('https://kuraa.example/w/notes', 'code').tree());
    await vi.advanceTimersByTimeAsync(0);
    expect(change.said).toMatchObject({ status: 0 });
    expect(elsewhere.said).toMatchObject({ status: 0 });
    expect(h.asked).toBe(2);
    const now = outcome(new HostApi(HERE, 'code').peersNow());
    await vi.advanceTimersByTimeAsync(0);
    expect(now.said).toMatchObject({ status: 0 });
  });

  it('waits no longer once what asked has let go', async () => {
    const h = host();
    const stop = new AbortController();
    const file = outcome(new HostApi(HERE, 'code').rawFile('a.png', stop.signal));
    await vi.advanceTimersByTimeAsync(150);
    stop.abort();
    await vi.advanceTimersByTimeAsync(0);
    expect((file.said as Error).name).toBe('AbortError');
    const { asked } = h;
    await vi.advanceTimersByTimeAsync(5000);
    expect(h.asked).toBe(asked);
  });
});
