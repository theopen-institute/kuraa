// The answers to files deleted many at once (0821, 0822, 0824; heldDeletions.ts): said to the open workspace's host, then
// what is held and the files asked again; one that fails said.
import { describe, expect, it } from 'vitest';
import { shallowRef } from 'vue';
import type { HostApi } from '../src/api.js';
import { useHeldDeletions } from '../src/heldDeletions.js';
import { testShellState, withShellState } from '../src/shellState.js';

function page(refused?: Error) {
  const did: string[] = [];
  const host = (name: string) => {
    const said = (what: string) => async (x: string) => {
      if (refused) throw refused;
      did.push(`${name}: ${what} ${x}`);
    };
    return { answerHeldDeletions: said('answer'), putBackDeletedElsewhere: said('put back'), seenDeletedElsewhere: said('seen') } as unknown as HostApi;
  };
  const api = shallowRef(host('one'));
  const state = testShellState({ api, refreshTree: async () => void did.push('files') });
  const held = withShellState(state, () => useHeldDeletions({ loadLink: async () => void did.push('link') }));
  return { ...held, did, state, open: (name: string) => (api.value = host(name)) };
}

describe('files deleted many at once', () => {
  it('held: your answer said, then what is held and the files asked again (0821)', async () => {
    const p = page();
    await p.answerHeld('restore');
    await p.answerHeld('delete');
    expect(p.did).toEqual(['one: answer restore', 'link', 'files', 'one: answer delete', 'link', 'files']);
  });

  it('deleted elsewhere: put back, the files asked again (0824); or only seen (0822)', async () => {
    const p = page();
    await p.putBackDeletedElsewhere('d1');
    await p.seenDeletedElsewhere('d2');
    expect(p.did).toEqual(['one: put back d1', 'link', 'files', 'one: seen d2', 'link']);
  });

  it('are said to the workspace open as you answer', async () => {
    const p = page();
    p.open('two');
    await p.answerHeld('delete');
    expect(p.did[0]).toBe('two: answer delete');
  });

  it('say what went wrong, and ask nothing again', async () => {
    const no = new Error('not now');
    for (const act of ['answerHeld', 'putBackDeletedElsewhere', 'seenDeletedElsewhere'] as const) {
      const p = page(no);
      await p[act]('delete');
      expect(p.state.error.value).toBe(no);
      expect(p.did).toEqual([]);
    }
  });
});
