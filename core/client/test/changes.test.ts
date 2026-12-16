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
