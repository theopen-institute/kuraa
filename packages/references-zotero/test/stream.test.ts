// Zotero's streaming API (decision 0177): a key's subscription, each library's
// new version told, the connection made again when it drops, and stopped.
import { describe, expect, it } from 'vitest';
import { watchZotero } from '../src/stream.js';

class FakeSocket {
  static made: FakeSocket[] = [];
  readonly sent: string[] = [];
  closed = false;
  onopen: ((e: unknown) => void) | null = null;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onclose: ((e: unknown) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  constructor(readonly url: string) {
    FakeSocket.made.push(this);
  }
  send(data: string) {
    this.sent.push(data);
  }
  close() {
    this.closed = true;
  }
  say(m: object) {
    this.onmessage?.({ data: JSON.stringify(m) });
  }
}

describe('Zotero’s stream', () => {
  it('subscribes with the key, tells of each library’s new version, comes back when dropped, and stops', () => {
    FakeSocket.made = [];
    const timers: { fn: () => void; ms: number }[] = [];
    const told: string[] = [];
    const stop = watchZotero('KEY123', (l) => told.push(l), {
      url: 'wss://stream.zotero.test',
      WebSocket: FakeSocket,
      setTimeout: (fn, ms) => timers.push({ fn, ms }),
      clearTimeout: () => undefined,
    });
    const s = FakeSocket.made[0]!;
    expect(s.url).toBe('wss://stream.zotero.test');
    s.say({ event: 'connected', retry: 2000 });
    expect(JSON.parse(s.sent[0]!)).toEqual({ action: 'createSubscriptions', subscriptions: [{ apiKey: 'KEY123' }] });
    s.say({ event: 'subscriptionsCreated', subscriptions: [{ apiKey: 'KEY123', topics: ['/users/1', '/groups/7'] }] });
    s.say({ event: 'topicUpdated', topic: '/groups/7', version: 12 });
    s.say({ event: 'topicUpdated', topic: '/somewhere/else', version: 1 });
    expect(told).toEqual(['groups/7']);

    // Dropped: made again after Zotero's retry, longer each time.
    s.onclose?.({});
    expect(timers.map((t) => t.ms)).toEqual([10_000]);
    timers[0]!.fn();
    expect(FakeSocket.made).toHaveLength(2);
    FakeSocket.made[1]!.onclose?.({});
    expect(timers.map((t) => t.ms)).toEqual([10_000, 20_000]);

    // Stopped: closed, and not made again.
    stop();
    timers[1]!.fn();
    expect(FakeSocket.made).toHaveLength(2);
  });
});
