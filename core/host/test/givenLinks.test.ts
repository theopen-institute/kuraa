// Links handed to a server you run for a workspace it gives (0698): no more in a day than HANDED_A_DAY_MOST, whatever
// the server says is left (0702, low).
import { describe, expect, it, vi } from 'vitest';
import { GIVEN_LINKS, GivenLinks, HANDED_A_DAY_MOST } from '../src/hub-givenLinks.js';

describe('links handed to a server', () => {
  it('are no more in a day than HANDED_A_DAY_MOST, however often it says none are left', async () => {
    let made = 0;
    const servers = {
      list: async () => [{ key: 'aa'.repeat(32), name: 'field', role: 'admin' }],
      admin: {
        givenHeld: async () => ({ digest: `d${made}`, given: [{ workspace: 'ws', name: 'Notes', left: 0 }] }),
        giveLinks: vi.fn(async () => undefined),
      },
    };
    const given = new GivenLinks({
      servers: () => servers as never,
      makeLinks: async (_ws: string, n: number) => Array.from({ length: n }, () => `link${made++}`),
      revoke: async () => undefined,
      held: async () => false,
      log: () => undefined,
    });
    for (let i = 0; i < 30; i++) await given.topUp();
    expect(made).toBe(HANDED_A_DAY_MOST);
    expect(HANDED_A_DAY_MOST).toBeGreaterThan(GIVEN_LINKS);
  });
});
