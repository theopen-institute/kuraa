// Following the workspace's change feed (0204, changes.ts): what the host says is passed on; a socket that
// closes is opened again, sooner once one was let in; let in again, the page is told anything may have
// changed meanwhile; a host gone quiet is taken as gone; and once stopped, nothing more.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { followChanges } from '../src/changes.js';

class FakeSocket extends EventTarget {
  closed = false;
  say(m: unknown) {
    this.dispatchEvent(Object.assign(new Event('message'), { data: JSON.stringify(m) }));
  }
  close() {
    if (this.closed) return;
    this.closed = true;
    this.dispatchEvent(new Event('close'));
  }
}

describe('following the change feed', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('passes on that your settings changed (0205), where the page listens for it', () => {
    const sockets: FakeSocket[] = [];
    const told: string[] = [];
    const open = () => {
      const s = new FakeSocket();
      sockets.push(s);
      return s as unknown as WebSocket;
    };
    const stop = followChanges(open, { files: () => undefined, ready: () => undefined, you: () => told.push('you') });
    sockets[0]!.say({ type: 'ready' });
    sockets[0]!.say({ type: 'you' });
    expect(told).toEqual(['you']);
    stop();
    // A page that does not listen for it passes it over.
    const quiet = followChanges(open, { files: () => undefined, ready: () => undefined });
    expect(() => sockets[1]!.say({ type: 'you' })).not.toThrow();
    quiet();
    // A component's word to its client halves about no document (0305): its id and its message; one with neither, passed over.
    const words: [string, unknown][] = [];
    const components = followChanges(open, { files: () => undefined, ready: () => undefined, feature: (f, m) => words.push([f, m]) });
    sockets[2]!.say({ type: 'ready' });
    sockets[2]!.say({ type: 'feature', feature: 'sets', message: { changed: true } });
    sockets[2]!.say({ type: 'feature', message: { changed: true } });
    sockets[2]!.say({ type: 'feature', feature: 'sets' });
    expect(words).toEqual([['sets', { changed: true }]]);
    components();
  });

  it('passes on what else the host’s feed says the changes of, and each change of them (0622); an older host’s, none', () => {
    const sockets: FakeSocket[] = [];
    const open = () => {
      const s = new FakeSocket();
      sockets.push(s);
      return s as unknown as WebSocket;
    };
    const says: string[][] = [];
    const told: string[] = [];
    const stop = followChanges(open, { files: () => undefined, ready: (_first, s) => says.push(s), told: (what) => told.push(what) });
    // What this page knows of, in its own order: anything else said passed over.
    sockets[0]!.say({ type: 'ready', says: ['downloads', 'peers', 'weather', 7] });
    sockets[0]!.say({ type: 'peers' });
    sockets[0]!.say({ type: 'downloads' });
    sockets[0]!.say({ type: 'weather' });
    expect(says).toEqual([['peers', 'downloads']]);
    expect(told).toEqual(['peers', 'downloads']);
    // A host of an earlier release says none: what reads them goes on asking every few seconds.
    sockets[0]!.close();
    vi.advanceTimersByTime(2000);
    sockets[1]!.say({ type: 'ready' });
    expect(says).toEqual([['peers', 'downloads'], []]);
    stop();
  });

  it('passes on what changed, and comes again after the host was away, told anything may have changed', () => {
    const sockets: FakeSocket[] = [];
    const told: unknown[] = [];
    const stop = followChanges(() => {
      const s = new FakeSocket();
      sockets.push(s);
      return s as unknown as WebSocket;
    }, { files: (paths) => told.push(paths), ready: (first) => told.push(first ? 'first' : 'again') });
    expect(sockets).toHaveLength(1);
    sockets[0]!.say({ type: 'ready' });
    sockets[0]!.say({ type: 'files', at: 'now', paths: ['a.md', 7, 'b.pdf'] });
    sockets[0]!.say({ type: 'files', at: 'now', paths: null });
    sockets[0]!.say({ type: 'alive' });
    expect(told).toEqual(['first', ['a.md', 'b.pdf'], null]);

    // The host stops: opened again after a moment, and again, waiting longer each time it fails.
    sockets[0]!.close();
    vi.advanceTimersByTime(2000);
    expect(sockets).toHaveLength(2);
    sockets[1]!.close();
    vi.advanceTimersByTime(1000);
    expect(sockets).toHaveLength(2);
    vi.advanceTimersByTime(2000);
    expect(sockets).toHaveLength(3);
    sockets[2]!.say({ type: 'ready' });
    expect(told.at(-1)).toBe('again');

    // Nothing heard for long (the host says it is there every half minute): taken as gone, and opened again.
    vi.advanceTimersByTime(75_000);
    expect(sockets[2]!.closed).toBe(true);
    vi.advanceTimersByTime(2000);
    expect(sockets).toHaveLength(4);

    stop();
    expect(sockets[3]!.closed).toBe(true);
    vi.advanceTimersByTime(120_000);
    expect(sockets).toHaveLength(4);
  });
});

describe('the page come back to the front (0943)', () => {
  let page: EventTarget & { hidden: boolean };
  let win: EventTarget;
  let follow: typeof followChanges;
  let BACK_EVENT: string;
  beforeEach(async () => {
    vi.useFakeTimers();
    page = Object.assign(new EventTarget(), { hidden: false });
    vi.stubGlobal('document', page);
    win = new EventTarget();
    vi.stubGlobal('window', win);
    // Each test its own page: the signal listens once, as the module is first used.
    vi.resetModules();
    ({ followChanges: follow } = await import('../src/changes.js'));
    ({ BACK_EVENT } = await import('../src/cameBack.js'));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const away = (ms: number) => {
    page.hidden = true;
    page.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(ms);
    page.hidden = false;
    page.dispatchEvent(new Event('visibilitychange'));
  };

  it('comes again at once, not at the end of the wait its tries grew to; and a socket away long, never told it died, is made anew', () => {
    const sockets: FakeSocket[] = [];
    const stop = follow(() => {
      const s = new FakeSocket();
      sockets.push(s);
      return s as unknown as WebSocket;
    }, { files: () => undefined, ready: () => undefined });
    sockets[0]!.say({ type: 'ready' });

    // Away a moment: the socket that is open kept.
    away(3000);
    expect(sockets).toHaveLength(1);
    expect(sockets[0]!.closed).toBe(false);

    // The host gone while the page was hidden, its tries waiting longer each time: back, it tries at once.
    page.hidden = true;
    page.dispatchEvent(new Event('visibilitychange'));
    sockets[0]!.close();
    for (let i = 0; i < 5; i++) {
      vi.advanceTimersByTime(40_000);
      sockets.at(-1)!.close();
    }
    const tried = sockets.length;
    page.hidden = false;
    page.dispatchEvent(new Event('visibilitychange'));
    expect(sockets).toHaveLength(tried + 1);
    sockets.at(-1)!.say({ type: 'ready' });

    // Away long, the socket still saying it is open (a phone's app suspended): let go of, and another made at once.
    vi.advanceTimersByTime(5000);
    const open = sockets.at(-1)!;
    away(20_000);
    expect(open.closed).toBe(true);
    expect(sockets.at(-1)).not.toBe(open);
    expect(sockets.at(-1)!.closed).toBe(false);

    // The app around the page saying its host is back (iOS): the same, once a moment has passed since the last.
    vi.advanceTimersByTime(5000);
    const before = sockets.at(-1)!;
    win.dispatchEvent(new Event(BACK_EVENT));
    expect(before.closed).toBe(true);
    expect(sockets.at(-1)!.closed).toBe(false);
    // Said again at once (the page seen, then the app's word): one socket made, not two.
    const count = sockets.length;
    win.dispatchEvent(new Event(BACK_EVENT));
    expect(sockets).toHaveLength(count);

    // The app back after a moment away (0969: it says how long): its host was running all along, the socket is kept.
    vi.advanceTimersByTime(5000);
    const kept = sockets.at(-1)!;
    win.dispatchEvent(new CustomEvent(BACK_EVENT, { detail: { awayMs: 2000 } }));
    expect(kept.closed).toBe(false);
    expect(sockets).toHaveLength(count);
    // After long away, made anew as before.
    vi.advanceTimersByTime(5000);
    win.dispatchEvent(new CustomEvent(BACK_EVENT, { detail: { awayMs: 60_000 } }));
    expect(kept.closed).toBe(true);
    expect(sockets).toHaveLength(count + 1);

    stop();
    away(20_000);
    expect(sockets).toHaveLength(count + 1);
  });
});
