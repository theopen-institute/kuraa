import { describe, expect, it } from 'vitest';
import { HookBus } from '../src/hook-bus.js';

describe('HookBus', () => {
  it('runs before-hooks in order, lets them modify or veto, then after-hooks', async () => {
    const bus = new HookBus();
    const seen: string[] = [];
    bus.on<{ n: number }>('save', { order: 2, before: (p) => ({ n: p.n * 10 }) });
    bus.on<{ n: number }>('save', { order: 1, before: (p) => ({ n: p.n + 1 }), after: () => { seen.push('after'); } });
    expect(await bus.before('save', { n: 1 })).toEqual({ n: 20 });
    bus.on<{ n: number }>('save', { order: 3, before: () => false });
    expect(await bus.before('save', { n: 1 })).toBeNull();
    await bus.after('save', {});
    expect(seen).toEqual(['after']);
  });
});
