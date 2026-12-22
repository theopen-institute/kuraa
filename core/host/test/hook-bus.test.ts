import { describe, expect, it } from 'vitest';
import { HookBus } from '../src/hook-bus.js';

describe('HookBus', () => {
  it('tells its handlers after the fact, in order, until one is taken off', async () => {
    const bus = new HookBus();
    const seen: string[] = [];
    bus.on<{ n: number }>('save', { order: 2, after: (p) => void seen.push(`second ${p.n}`) });
    const off = bus.on<{ n: number }>('save', { order: 1, after: (p) => void seen.push(`first ${p.n}`) });
    await bus.after('save', { n: 1 });
    off();
    await bus.after('save', { n: 2 });
    expect(seen).toEqual(['first 1', 'second 1', 'second 2']);
  });
});
