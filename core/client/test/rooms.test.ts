// A document's room as a page part is given it (`kuraa.rooms`, rooms.ts): a view of the core's, not that object.
import { describe, expect, it } from 'vitest';
import type { Room } from '@kuraa-writer/page-kit';
import { roomView } from '../src/rooms.js';

describe('a room as a page part is given it (1000 K5)', () => {
  it('has the members kuraa.rooms says, each the core’s, and none of the shell’s', () => {
    const closed: string[] = [];
    const core = {
      path: 'a.md',
      ready: Promise.resolve(),
      standing: () => ({ connection: 'connected' }),
      mayChange: () => true,
      fileText: async () => '# A',
      close: () => void closed.push('a.md'),
      onWord: (word: string, fn: (m: unknown) => void) => (word === 'kuraa.runs' && fn({ type: 'packages', engine: 'r', message: 'Installed' }), () => undefined),
      // The shell's alone.
      status: () => ({ runner: {} }),
      runner: {},
      retoken: () => undefined,
      reconnect: () => undefined,
    } as unknown as Room;
    const view = roomView(core);
    expect(view).not.toBe(core);
    for (const shells of ['status', 'runner', 'retoken', 'reconnect', 'holder']) expect(shells in view, shells).toBe(false);
    expect(view.path).toBe('a.md');
    expect(view.ready).toBe(core.ready);
    expect(view.mayChange()).toBe(true);
    expect(view.standing()).toEqual({ connection: 'connected' });
    // A service's word of the document (1000 M2), heard through the view as the core's room says it.
    const heard: unknown[] = [];
    view.onWord('kuraa.runs', (m) => void heard.push(m));
    expect(heard).toEqual([{ type: 'packages', engine: 'r', message: 'Installed' }]);
    // Its own for each open: closing one closes the core's room it is a view of.
    expect(roomView(core)).not.toBe(view);
    view.close();
    expect(closed).toEqual(['a.md']);
  });
});
