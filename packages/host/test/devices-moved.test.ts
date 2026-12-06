// What the core kept for devices before 0427 §4, moved once to where Devices and device-remarkable keep it now
// (packages/host/src/devices-moved.ts): the tablet's pairing device-remarkable's own credential, whether it may be
// changed from Kuraa Devices' choice, the notebooks linked and the PDF links Devices' own files, what the tablet kept on
// this computer device-remarkable's cache; on a computer of the person's and in a seat (0385), never over what is there.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { Host } from '../src/host.js';
import { moveDevicesOnce } from '../src/devices-moved.js';
import { personFile } from '../src/peers/person.js';
import { plainAt, seatKeeper } from '../src/credentialed.js';

const TOKEN = 'device-token-of-the-tablet';
const ACCOUNT = { name: 'ana@example.org', limits: 'Kept for a month.' };

describe('what was kept for devices before 0427, moved once', () => {
  let cache: string;
  let person: string;
  const was = process.env.KURAA_CACHE;
  const wasPerson = process.env.KURAA_PERSON;
  const folder = () => dirname(personFile());
  const json = (...at: string[]) => JSON.parse(readFileSync(join(...at), 'utf8')) as unknown;
  /** The old layout, as the core kept it in `at`: the pairing with its switch, the links, the PDF links, the tablet's cache. */
  const old = (at: string, o: { writes?: boolean } = {}) => {
    const d = join(at, 'devices');
    mkdirSync(join(d, 'links'), { recursive: true });
    mkdirSync(join(d, 'cache', 'remarkable'), { recursive: true });
    writeFileSync(join(d, 'remarkable.json'), JSON.stringify({ credential: TOKEN, account: ACCOUNT, ...(o.writes ? { writes: true } : {}) }));
    writeFileSync(join(d, 'links', 'abc.json'), '{"links":[]}');
    writeFileSync(join(d, 'pdf-links.json'), '{"links":["kept"]}');
    writeFileSync(join(d, 'cache', 'remarkable', 'pace.json'), '{"until":0}');
    return d;
  };

  // A person folder and a cache of their own: the run's are shared by every test file at once.
  beforeAll(() => {
    cache = mkdtempSync(join(tmpdir(), 'kuraa-devices-moved-cache-'));
    process.env.KURAA_CACHE = cache;
    person = mkdtempSync(join(tmpdir(), 'kuraa-devices-moved-person-'));
    process.env.KURAA_PERSON = join(person, 'person.json');
  });
  afterAll(() => {
    if (was === undefined) delete process.env.KURAA_CACHE;
    else process.env.KURAA_CACHE = was;
    if (wasPerson === undefined) delete process.env.KURAA_PERSON;
    else process.env.KURAA_PERSON = wasPerson;
    rmSync(cache, { recursive: true, force: true });
    rmSync(person, { recursive: true, force: true });
  });

  it('moves the pairing, its switch, the links, the PDF links and the cache on a computer of theirs, then leaves nothing behind', async () => {
    const d = old(folder(), { writes: true });
    const logs: string[] = [];
    const host = { options: { managePerson: true }, log: (m: string) => void logs.push(m) } as unknown as Host;

    await moveDevicesOnce(host, folder());

    // The pairing, device-remarkable's own credential now, whose account it is and what its plan keeps with it.
    expect(await plainAt('features.device-remarkable').read('pairing')).toMatchObject({ credential: TOKEN, account: ACCOUNT });
    // Whether it may be changed from Kuraa, Devices' choice; the links and PDF links its own files; the cache the tablet's.
    expect(json(folder(), 'features', 'devices', 'writes.json')).toEqual({ devices: { remarkable: true } });
    expect(json(folder(), 'features', 'devices', 'links', 'abc.json')).toEqual({ links: [] });
    expect(json(folder(), 'features', 'devices', 'pdf-links.json')).toEqual({ links: ['kept'] });
    expect(existsSync(join(cache, 'features', 'device-remarkable', 'pace.json'))).toBe(true);
    // Nothing left where it was, and said so once.
    expect(existsSync(d)).toBe(false);
    expect(logs).toEqual([expect.stringMatching(/moved your pairings \(remarkable\)/)]);

    // Once: started again, nothing to move, nothing said.
    await moveDevicesOnce(host, folder());
    expect(logs).toHaveLength(1);
  });

  it('moves a seat’s into its own folder, never the server’s person’s', async () => {
    const seat = mkdtempSync(join(tmpdir(), 'kuraa-devices-moved-seat-'));
    try {
      old(seat);
      const host = { options: { seatCredentials: { folder: seat } }, log: () => undefined } as unknown as Host;
      await moveDevicesOnce(host, seat);
      expect(await seatKeeper(join(seat, 'features.device-remarkable')).read('pairing')).toMatchObject({ credential: TOKEN, account: ACCOUNT });
      expect(json(seat, 'features', 'devices', 'links', 'abc.json')).toEqual({ links: [] });
      expect(existsSync(join(seat, 'cache', 'features', 'device-remarkable', 'pace.json'))).toBe(true);
      // Changing it from Kuraa was off: no switch written.
      expect(existsSync(join(seat, 'features', 'devices', 'writes.json'))).toBe(false);
      expect(existsSync(join(seat, 'devices'))).toBe(false);
    } finally {
      rmSync(seat, { recursive: true, force: true });
    }
  });

  it('never moves over what is there already', async () => {
    old(folder());
    // Paired again since, and links kept since: both stay as they are.
    await plainAt('features.device-remarkable').keep('pairing', { credential: 'newer', account: { name: 'bo' } });
    writeFileSync(join(folder(), 'features', 'devices', 'pdf-links.json'), '{"links":["newer"]}');
    await moveDevicesOnce({ options: { managePerson: true }, log: () => undefined } as unknown as Host, folder());
    expect(await plainAt('features.device-remarkable').read('pairing')).toMatchObject({ credential: 'newer', account: { name: 'bo' } });
    expect(json(folder(), 'features', 'devices', 'pdf-links.json')).toEqual({ links: ['newer'] });
  });
});
