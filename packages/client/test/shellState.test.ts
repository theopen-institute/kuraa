// The window's shared state (0635, shellState.ts): late-bound members, and taking it outside a component.
import { describe, expect, it } from 'vitest';
import { makeShellState, testShellState, useShellState, withShellState } from '../src/shellState.js';

describe('the shared state', () => {
  it('says which late-bound member was asked for before it was given, and calls it once it is', async () => {
    const shared = testShellState();
    const state = makeShellState({ ...shared });
    expect(() => state.select('a.md')).toThrow(/select/);
    // Taken apart before it is given, as composables do as they are made: bound at the call.
    const { refreshTree } = state;
    const asked: (string | null | undefined)[] = [];
    state.give({ refreshTree: async (p) => void asked.push(p) });
    await refreshTree('b.md');
    expect(asked).toEqual(['b.md']);
  });

  it('is taken outside a component only where a test gives it', () => {
    expect(() => useShellState()).toThrow(/no ShellState/);
    const state = testShellState();
    expect(withShellState(state, () => useShellState())).toBe(state);
    expect(() => useShellState()).toThrow(/no ShellState/);
  });
});
