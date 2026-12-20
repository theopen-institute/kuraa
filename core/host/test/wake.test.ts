// Waking a phone (0400, step 3): where it can be woken, kept from its hello; asked for once its branches lack ours, while
// it is away, at most once every 20 minutes; forgotten where the relay knows it no more.
import { describe, expect, it } from 'vitest';
import { postJson, readWake, readWakes, WAKE_EVERY_MS, Wakes, type WakeHeard } from '../src/peers/wake.js';

const PHONE = 'a'.repeat(64);
const TOKEN = 'T'.repeat(32);
const C1 = '1'.repeat(40);
const C2 = '2'.repeat(40);
const C3 = '3'.repeat(40);

function wakes(status = 202) {
  const kept: Record<string, WakeHeard> = {};
  const asked: [string, unknown][] = [];
  let now = 1_000_000;
  let saves = 0;
  const o = { status };
  const w = new Wakes({
    kept: () => kept,
    save: () => void saves++,
    log: () => undefined,
    post: async (url, body) => (asked.push([url, body]), o.status),
    now: () => now,
  });
  return { w, kept, asked, o, later: (ms: number) => (now += ms), saves: () => saves };
}

const settle = () => new Promise((r) => setTimeout(r, 0));

describe('waking a phone', () => {
  it('reads only an https relay and a token as the relay makes them', () => {
    expect(readWake({ relay: 'https://kuraa.example/', token: TOKEN })).toEqual({ relay: 'https://kuraa.example', token: TOKEN });
    expect(readWake({ relay: 'http://kuraa.example', token: TOKEN })).toBeNull();
    expect(readWake({ relay: 'https://a:b@kuraa.example', token: TOKEN })).toBeNull();
    expect(readWake({ relay: 'https://kuraa.example', token: 'short' })).toBeNull();
    expect(readWakes({ [PHONE]: { relay: 'https://kuraa.example', token: TOKEN, heads: { main: C1 }, at: 5 }, nokey: { relay: 'https://x.example', token: TOKEN, at: 1 } })).toEqual({
      [PHONE]: { relay: 'https://kuraa.example', token: TOKEN, heads: { main: C1 }, at: 5 },
    });
  });

  it('wakes a phone away whose branches lack ours, at most once in each while', async () => {
    const { w, asked, later } = wakes();
    w.heard(PHONE, { relay: 'https://kuraa.example', token: TOKEN }, { main: C1 });
    // The same branches: nothing to take.
    w.changed({ main: C1 }, new Set());
    // Connected: told already.
    w.changed({ main: C2 }, new Set([PHONE]));
    expect(asked).toEqual([]);
    w.changed({ main: C2 }, new Set());
    await settle();
    expect(asked).toEqual([['https://kuraa.example/push/wake', { token: TOKEN }]]);
    w.changed({ main: C3 }, new Set());
    await settle();
    expect(asked).toHaveLength(1);
    later(WAKE_EVERY_MS);
    w.changed({ main: C3 }, new Set());
    await settle();
    expect(asked).toHaveLength(2);
    // It took them (its refs said so, while connected): not woken for what it has.
    w.refs(PHONE, { main: C3 });
    later(WAKE_EVERY_MS);
    w.changed({ main: C3 }, new Set());
    await settle();
    expect(asked).toHaveLength(2);
  });

  it('forgets a phone the relay knows no more, and one whose hello says nothing of waking', async () => {
    const { w, kept, o } = wakes(404);
    w.heard(PHONE, { relay: 'https://kuraa.example', token: TOKEN }, {});
    w.changed({ main: C1 }, new Set());
    await settle();
    expect(kept[PHONE]).toBeUndefined();
    o.status = 202;
    w.heard(PHONE, { relay: 'https://kuraa.example', token: TOKEN }, {});
    expect(kept[PHONE]).toBeDefined();
    w.heard(PHONE, undefined, {});
    expect(kept[PHONE]).toBeUndefined();
  });

  // 0966: any member's phone names the relay, and every device of the workspace posted to it, following its redirects:
  // to this computer's services, or its network's.
  it('posts a wake only to a public address, a name looked up as it is connected to', async () => {
    await expect(postJson('https://127.0.0.1:9/push/wake', { token: TOKEN })).rejects.toThrow(/not a public address/);
    await expect(postJson('https://[::1]:9/push/wake', { token: TOKEN })).rejects.toThrow(/not a public address/);
    await expect(postJson('https://10.1.2.3:9/push/wake', { token: TOKEN })).rejects.toThrow(/not a public address/);
    await expect(postJson('https://169.254.169.254/push/wake', { token: TOKEN })).rejects.toThrow(/not a public address/);
    await expect(postJson('https://localhost:9/push/wake', { token: TOKEN })).rejects.toThrow(/at no public address/);
  });

  it('says a relay’s redirect, not followed, and keeps the phone', async () => {
    const logged: string[] = [];
    const kept: Record<string, WakeHeard> = {};
    const w = new Wakes({ kept: () => kept, save: () => undefined, log: (m) => void logged.push(m), post: async () => 307 });
    w.heard(PHONE, { relay: 'https://kuraa.example', token: TOKEN }, { main: C1 });
    w.changed({ main: C2 }, new Set());
    await settle();
    expect(logged.join('\n')).toContain('said 307');
    expect(kept[PHONE]).toBeTruthy();
  });
});
