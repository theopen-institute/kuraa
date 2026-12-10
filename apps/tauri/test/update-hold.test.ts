// A release that would leave a server behind (0293), decided by the host (update-hold.ts, 0613 §4.9; the shell's
// updates.rs before): held a week at most, unless the person says Update Anyway; the week kept in update-held.json.
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { hold, HELD_MOST_MS, protocolsOf, serversSaid, updateHold, type LeftBehind } from '../src/update-hold.js';

const DAY = 24 * 3600 * 1000;
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('an update held for servers it would leave behind', () => {
  it('is held a week at most, unless the person says', () => {
    const now = 100 * DAY;
    expect(hold(0, false, null, now)).toBe('go');
    expect(hold(0, false, now - 30 * DAY, now)).toBe('go');
    expect(hold(2, false, null, now)).toBe('held');
    expect(hold(1, false, now - 6 * DAY, now)).toBe('held');
    expect(hold(1, false, now - HELD_MOST_MS, now)).toBe('long');
    expect(hold(1, true, null, now)).toBe('go');
    // A clock gone back: held, not gone ahead.
    expect(hold(1, false, now + DAY, now)).toBe('held');
  });

  it('reads a release’s protocols, or none, and names the servers as the log says them', () => {
    expect(protocolsOf(17, 15)).toEqual({ protocol: 17, min: 15 });
    expect(protocolsOf(undefined, undefined)).toBeNull();
    expect(protocolsOf(17, undefined)).toBeNull();
    expect(protocolsOf(15, 17)).toBeNull();
    expect(protocolsOf('17', 15)).toBeNull();
    expect(serversSaid([{ workspace: 'Notes', server: 'hub', release: '0.19.2' }, { workspace: 'Book', server: 'box', release: null }])).toBe('hub (Notes, 0.19.2), box (Book)');
  });

  it('answers the shell { hold, servers }, keeping since when in update-held.json, as the shell kept it', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'update-hold-'));
    dirs.push(dir);
    const file = join(dir, 'update-held.json');
    const behind: LeftBehind[] = [{ workspace: 'Notes', server: 'hub', release: '0.19.2' }];
    let servers = behind;
    let now = 100 * DAY;
    const log: string[] = [];
    const o = { file, leftBehind: async () => servers, log: (l: string) => log.push(l), now: () => now };
    const asked = { version: '1.2.0', protocol: 17, min: 16, anyway: false };

    expect(await updateHold(o, asked)).toEqual({ hold: true, servers: behind });
    // Kept in seconds, as updates.rs kept it: a hold begun before this is still counted from then.
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ since: (100 * DAY) / 1000 });
    expect(log.at(-1)).toContain('1.2.0 not downloaded: it would no longer sync with hub (Notes, 0.19.2)');
    now += 6 * DAY;
    expect((await updateHold(o, asked)).hold).toBe(true);
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ since: (100 * DAY) / 1000 });
    // Update Anyway: it goes ahead, the hold forgotten.
    expect(await updateHold(o, { ...asked, anyway: true })).toEqual({ hold: false, servers: [] });
    expect(existsSync(file)).toBe(false);
    // A week after the first held, it goes ahead whoever it leaves behind.
    writeFileSync(file, JSON.stringify({ since: (now - 7 * DAY) / 1000 }));
    expect(await updateHold(o, asked)).toEqual({ hold: false, servers: [] });
    expect(log.at(-1)).toContain('held a week for them: it goes ahead');
    expect(existsSync(file)).toBe(false);
    // The servers caught up: it goes ahead.
    servers = [];
    expect(await updateHold(o, asked)).toEqual({ hold: false, servers: [] });
  });

  it('lets a release go ahead that says no protocols, or whose servers are not known', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'update-hold-'));
    dirs.push(dir);
    const file = join(dir, 'update-held.json');
    writeFileSync(file, JSON.stringify({ since: 1 }));
    const log: string[] = [];
    const o = { file, leftBehind: async (): Promise<LeftBehind[]> => { throw new Error('not running'); }, log: (l: string) => log.push(l) };
    expect(await updateHold(o, { version: '1.2.0', protocol: undefined, min: undefined, anyway: false })).toEqual({ hold: false, servers: [] });
    expect(existsSync(file)).toBe(false);
    expect(await updateHold(o, { version: '1.2.0', protocol: 17, min: 16, anyway: false })).toEqual({ hold: false, servers: [] });
    expect(log.at(-1)).toContain('is not known (not running): it goes ahead');
  });
});
