// The wake relay (0400, step 2): a phone registered, woken at most once in each gap, forgotten.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PushRelay, REGISTRATION_UNUSED_MS, WAKE_GAP_MS, type Pushed } from '../src/relay.js';

const dirs: string[] = [];
afterEach(() => {
  vi.useRealTimers();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const DEVICE = 'ab'.repeat(32);

function relay(answer: Pushed = 'sent') {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-push-'));
  dirs.push(dir);
  const sent: [string, boolean][] = [];
  const o = { answer };
  const file = join(dir, 'push-relay.json');
  const make = () => new PushRelay({ file, send: async (device, sandbox) => (sent.push([device, sandbox]), o.answer) });
  return { r: make(), make, sent, o };
}

describe('the wake relay', () => {
  it('gives a phone the same wake token until it asks for a new one, and keeps it across restarts', async () => {
    const { r, make } = relay();
    expect(await r.register('not hex', false, false)).toBeNull();
    const token = (await r.register(DEVICE, false, false))!;
    expect(token).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(await r.register(DEVICE.toUpperCase(), false, false)).toBe(token);
    // Kept: another relay reading the same file knows it.
    expect(await make().wake(token)).toBe('now');
    const renewed = (await r.register(DEVICE, false, true))!;
    expect(renewed).not.toBe(token);
    expect(await r.wake(token)).toBe('unknown');
  });

  it('pushes at most once in each gap, the wakes asked for meanwhile sent once at its end', async () => {
    vi.useFakeTimers();
    const { r, sent } = relay();
    const token = (await r.register(DEVICE, true, false))!;
    // Pushed to once as it registered (0969): Apple took it.
    expect(sent.splice(0)).toEqual([[DEVICE, true]]);
    expect(await r.wake(token)).toBe('now');
    expect(sent).toEqual([[DEVICE, true]]);
    expect(await r.wake(token)).toBe('later');
    expect(await r.wake(token)).toBe('later');
    expect(sent).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(WAKE_GAP_MS);
    expect(sent).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(WAKE_GAP_MS * 2);
    expect(sent).toHaveLength(2);
    expect(await r.wake(token)).toBe('now');
    expect(sent).toHaveLength(3);
  });

  it('takes no more phones than it may, and drops none for one more (0702, low)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-push-'));
    dirs.push(dir);
    const r = new PushRelay({ file: join(dir, 'push-relay.json'), send: async () => 'sent', most: 2 });
    const [a, b] = [(await r.register('a1'.repeat(32), false, false))!, (await r.register('b2'.repeat(32), false, false))!];
    expect(await r.register('c3'.repeat(32), false, false)).toBe('full');
    expect(await r.wake(a)).toBe('now');
    expect(await r.wake(b)).toBe('now');
    // One registered already is given its token still.
    expect(await r.register('a1'.repeat(32), false, false)).toBe(a);
  });

  it('forgets a phone Apple says is gone, and one forgotten by its token', async () => {
    const { r, o } = relay();
    const token = (await r.register(DEVICE, false, false))!;
    o.answer = 'gone';
    expect(await r.wake(token)).toBe('now');
    expect(await r.wake(token)).toBe('unknown');
    o.answer = 'sent';
    const again = (await r.register(DEVICE, false, false))!;
    expect(await r.forget('nonsense')).toBe(false);
    expect(await r.forget(again)).toBe(true);
    expect(await r.wake(again)).toBe('unknown');
  });

  it('keeps only a phone Apple takes as the app’s, so made-up tokens never fill it, and lets go of one long unused (0969, S-3)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-push-'));
    dirs.push(dir);
    const clock = { now: 1_000_000 };
    const o: { answer: Pushed } = { answer: 'gone' };
    const r = new PushRelay({ file: join(dir, 'push-relay.json'), send: async () => o.answer, most: 2, now: () => clock.now });
    // A token Apple says is none of the app's (any made-up one) is not kept; Apple not reached, asked again later.
    expect(await r.register('a1'.repeat(32), false, false)).toBeNull();
    o.answer = 'failed';
    expect(await r.register('a1'.repeat(32), false, false)).toBe('later');
    o.answer = 'sent';
    const a = (await r.register('a1'.repeat(32), false, false))!;
    const b = (await r.register('b2'.repeat(32), false, false))!;
    expect(await r.register('c3'.repeat(32), false, false)).toBe('full');
    // Months on, A registered again as its app started; a day after, B woken: neither let go of.
    clock.now += REGISTRATION_UNUSED_MS - 60_000;
    expect(await r.register('a1'.repeat(32), false, false)).toBe(a);
    clock.now += 24 * 60 * 60_000;
    expect(await r.wake(b)).toBe('now');
    expect(await r.register('c3'.repeat(32), false, false)).toBe('full');
    // Past A's time unused since, it makes room for a new phone; B, used a day later, is kept.
    clock.now += REGISTRATION_UNUSED_MS - 24 * 60 * 60_000 + 30_000;
    const c = (await r.register('c3'.repeat(32), false, false))!;
    expect(c).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(await r.wake(a)).toBe('unknown');
    expect(await r.wake(b)).toBe('now');
  });
});
