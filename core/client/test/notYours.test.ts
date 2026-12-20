// Links to files not yours to read (0960): the list's word first, else the host's, asked once and told.
import { describe, expect, it } from 'vitest';
import { notYoursOf } from '../src/notYours.js';

function page(list: Record<string, { unlisted?: true }>, host: Record<string, boolean>) {
  const asked: string[] = [];
  let told = 0;
  const n = notYoursOf({
    listed: (p) => list[p],
    ask: async (p) => {
      asked.push(p);
      if (p === 'broken.md') throw new Error('offline');
      return host[p] ?? false;
    },
    learned: () => void told++,
  });
  return { n, asked, told: () => told };
}

describe('a link’s file not yours to read (0960)', () => {
  it('is known from the list where it has it: held but not yours, or yours', async () => {
    const { n, asked } = page({ 'notes.md': {}, 'plans/party.md': { unlisted: true } }, {});
    expect(n.known('notes.md')).toBe(false);
    expect(n.known('plans/party.md')).toBe(true);
    expect(await n.check('plans/party.md')).toBe(true);
    expect(asked).toEqual([]);
  });

  it('is asked of the host once where the list does not have it, and what shows links told when it is not yours', async () => {
    const { n, asked, told } = page({}, { 'plans/party.md': true });
    expect(n.known('plans/party.md')).toBe(false);
    expect(n.known('gone.md')).toBe(false);
    expect(await n.check('plans/party.md')).toBe(true);
    expect(await n.check('gone.md')).toBe(false);
    expect(n.known('plans/party.md')).toBe(true);
    expect(asked).toEqual(['plans/party.md', 'gone.md']);
    // Told once, for the one not yours: a file simply not there changes nothing shown.
    expect(told()).toBe(1);
  });

  it('a host that cannot say leaves the link not found, and another workspace asks again', async () => {
    const { n, asked } = page({}, { 'plans/party.md': true });
    expect(await n.check('broken.md')).toBe(false);
    expect(await n.check('plans/party.md')).toBe(true);
    n.reset();
    expect(n.known('plans/party.md')).toBe(false);
    expect(asked.filter((p) => p === 'plans/party.md')).toHaveLength(2);
  });
});
