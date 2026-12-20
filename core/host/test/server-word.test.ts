// Which server devices hold an update back (0953): a server's device replaced by another of the same server heard from
// since, or not heard from in 30 days, no longer does; the server's newest device speaks for it.
import { describe, expect, it } from 'vitest';
import { SERVER_SILENT_MS, speaksForItsServer, type ServerDeviceHeard } from '../src/peers/serverWord.js';

const DAY = 86_400_000;
const now = 100 * DAY;
const device = (key: string, server: string | null, web: string | null, daysAgo: number): ServerDeviceHeard => ({ key, server, web, heard: now - daysAgo * DAY });

describe('a server device speaks for its server (0953)', () => {
  it('alone, heard from lately', () => {
    const d = device('a', 'S', null, 2);
    expect(speaksForItsServer(d, [d], now)).toBe(true);
  });

  it('not once another device of the same server was heard from since, as its server is now', () => {
    const old = device('old', 'S', 'https://kuraa.example.org', 12);
    const fresh = device('new', 'S', 'https://kuraa.example.org', 0);
    expect(speaksForItsServer(old, [old, fresh], now)).toBe(false);
    expect(speaksForItsServer(fresh, [old, fresh], now)).toBe(true);
  });

  it('nor where the server was set up again with a new key, said by the web side both gave', () => {
    const old = device('old', 'S1', 'https://kuraa.example.org', 12);
    const fresh = device('new', 'S2', 'https://kuraa.example.org', 0);
    expect(speaksForItsServer(old, [old, fresh], now)).toBe(false);
  });

  it('another server’s device, heard since, changes nothing', () => {
    const d = device('a', 'S1', 'https://one.example.org', 12);
    const other = device('b', 'S2', 'https://two.example.org', 0);
    const unsaid = device('c', null, null, 0);
    expect(speaksForItsServer(d, [d, other, unsaid], now)).toBe(true);
    // Neither key nor web side known: never the same server as another that says none.
    const lone = device('d', null, null, 5);
    expect(speaksForItsServer(lone, [lone, unsaid], now)).toBe(true);
  });

  it('not after 30 days unheard', () => {
    const d = device('a', 'S', null, 0);
    expect(speaksForItsServer({ ...d, heard: now - SERVER_SILENT_MS }, [d], now)).toBe(true);
    expect(speaksForItsServer({ ...d, heard: now - SERVER_SILENT_MS - 1 }, [d], now)).toBe(false);
  });
});
