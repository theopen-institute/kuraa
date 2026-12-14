import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StopParts, stepTimer } from '../src/slowSteps.js';

describe('a start’s slow steps said (slowSteps.ts)', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('says nothing of a start that goes as it should', () => {
    const said: string[] = [];
    const steps = stepTimer('opening', (m) => said.push(m));
    steps.begin('reading its branch');
    vi.advanceTimersByTime(300);
    steps.begin('opening its features');
    vi.advanceTimersByTime(300);
    steps.done();
    expect(said).toEqual([]);
  });

  it('names a slow step once it is done, and the whole', () => {
    const said: string[] = [];
    const steps = stepTimer('opening', (m) => said.push(m));
    steps.begin('reading its branch');
    vi.advanceTimersByTime(200);
    steps.begin('starting the DHT node');
    vi.advanceTimersByTime(2500);
    steps.done();
    expect(said).toEqual(['opening: starting the DHT node took 2500 ms', 'opening took 2700 ms in all (reading its branch 200 ms, starting the DHT node 2500 ms)']);
  });

  it('names a step still under way, at 5 s, 30 s and 2 minutes, and nothing once it ends', () => {
    const said: string[] = [];
    const steps = stepTimer('peers: starting', (m) => said.push(m));
    steps.begin('looking the workspace up');
    vi.advanceTimersByTime(31_000);
    expect(said).toEqual(['peers: starting: still looking the workspace up, after 5 s', 'peers: starting: still looking the workspace up, after 30 s']);
    steps.done();
    vi.advanceTimersByTime(200_000);
    expect(said.slice(2)).toEqual(['peers: starting: looking the workspace up took 31000 ms', 'peers: starting took 31000 ms in all (looking the workspace up 31000 ms)']);
  });

  it('says where a slow whole went, step by step, when no one step was slow', () => {
    const said: string[] = [];
    const steps = stepTimer('peers: starting', (m) => said.push(m));
    steps.begin('reading this device');
    vi.advanceTimersByTime(20);
    steps.begin('saying whose this device is');
    vi.advanceTimersByTime(600);
    steps.begin('starting the DHT node');
    vi.advanceTimersByTime(500);
    steps.done();
    expect(said).toEqual(['peers: starting took 1120 ms in all (saying whose this device is 600 ms, starting the DHT node 500 ms)']);
  });

  it('says a step’s end once, however often it is done', () => {
    const said: string[] = [];
    const steps = stepTimer('opening', (m) => said.push(m));
    steps.begin('reading its spaces');
    vi.advanceTimersByTime(1500);
    steps.done();
    steps.done();
    steps.begin('after the end');
    vi.advanceTimersByTime(10_000);
    expect(said).toEqual(['opening: reading its spaces took 1500 ms', 'opening took 1500 ms in all (reading its spaces 1500 ms)']);
  });
});

describe('the parts of a stop (0774)', () => {
  /** A part under way until `end()`. */
  const underWay = () => {
    let end!: () => void;
    return { promise: new Promise<void>((r) => (end = r)), end: () => end() };
  };

  it('says each part that took long, overlapping or not, in the order they ended, leaving out those that did not', async () => {
    let t = 0;
    const parts = new StopParts(() => t);
    const pushing = underWay();
    const lettingGo = underWay();
    const pushed = parts.time('pushing to its online copies', pushing.promise);
    t = 500;
    const letGo = parts.time('letting its devices go', lettingGo.promise);
    // Steps timed inside the letting go, told as they end.
    parts.add('fetches under way', 10);
    parts.add('the DHT', 1900);
    t = 2500;
    lettingGo.end();
    await letGo;
    t = 3000;
    pushing.end();
    await pushed;
    expect(parts.said()).toBe('; the DHT 1900 ms, letting its devices go 2000 ms, pushing to its online copies 3000 ms');
  });

  it('times a part that failed, its failure passed on, and says nothing when nothing took long', async () => {
    let t = 0;
    const parts = new StopParts(() => t);
    const failing = underWay();
    const runs = parts.time('its runs', failing.promise.then(() => Promise.reject(new Error('no'))));
    t = 20;
    failing.end();
    await expect(runs).rejects.toThrow('no');
    expect(parts.said()).toBe('');
    const pages = underWay();
    const closed = parts.time('its pages', pages.promise);
    t = 140;
    pages.end();
    await closed;
    expect(parts.said()).toBe('; its pages 120 ms');
  });
});
