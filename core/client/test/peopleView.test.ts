// Whether a server holds this device's latest work, as People and its view say (peopleView.ts, 0112): held only where
// it is (0459), taking it in for a moment, behind after that, and flagged once it has been for long.
import { describe, expect, it } from 'vitest';
import { deviceName, deviceState, deviceSync, label, mayClaim, onServer, serverHolds, youOwn, type Device, type Info } from '../src/peopleView.js';

const device = (o: Partial<Device>): Device => ({ name: 'srv', key: 'ab'.repeat(32), person: null, online: true, through: [], otherVersion: false, server: true, ...o }) as Device;

describe('a server holding your work (0112)', () => {
  const now = 1_000_000_000;
  it('holds it, takes it in for a moment, is behind after that, and long after ten minutes', () => {
    expect(serverHolds([device({ holdsMine: true, behindSince: null })], now)).toEqual({ state: 'holds' });
    // Behind for 30 s: work on its way, said to be taken in, never said to be held (0459).
    expect(serverHolds([device({ holdsMine: false, behindSince: now - 30_000 })], now)).toEqual({ state: 'taking', since: now - 30_000 });
    expect(serverHolds([device({ holdsMine: false, behindSince: now - 5 * 60_000 })], now)).toEqual({ state: 'behind', since: now - 5 * 60_000, long: false });
    expect(serverHolds([device({ holdsMine: false, behindSince: now - 11 * 60_000 })], now)).toMatchObject({ state: 'behind', long: true });
  });

  it('says nothing where none of its devices is connected', () => {
    expect(serverHolds([device({ online: false })], now)).toBeNull();
    expect(serverHolds([], now)).toBeNull();
  });
});

describe('a device on, and not reached (1157)', () => {
  const info = { devices: [] } as unknown as Info;
  it('says when it was on, not when it was last connected; connected, neither', () => {
    const at = Date.now() - 3600_000;
    expect(deviceState(info, device({ online: false, lastSeen: at - 1000, notReached: at }))).toMatchObject({ text: expect.stringMatching(/^can’t be reached, was on /), title: expect.any(String) });
    expect(deviceState(info, device({ online: false, lastSeen: at, notReached: null })).text).toMatch(/^offline, last seen /);
    expect(deviceState(info, device({ online: true, via: 'internet', notReached: at })).text).toBe('online');
  });
});

describe('a device having your work (0551)', () => {
  const now = 1_000_000_000;
  const mac = (o: Partial<Device>) => device({ name: 'mac', person: 'Ada', server: false, ...o });
  it('connected: synced, syncing for a moment, not synced since after that', () => {
    expect(deviceSync(mac({ holdsMine: true, behindSince: null }), now)).toMatchObject({ text: 'synced', behind: false });
    expect(deviceSync(mac({ holdsMine: false, behindSince: now - 30_000 }), now)).toMatchObject({ text: 'syncing…', behind: false });
    expect(deviceSync(mac({ holdsMine: false, behindSince: now - 5 * 60_000 }), now)).toMatchObject({ text: expect.stringMatching(/^not synced since /), behind: true });
  });

  it('away: when it last had it, if it ever did', () => {
    expect(deviceSync(mac({ online: false, lastSynced: now - 3600_000 }), now)).toMatchObject({ text: expect.stringMatching(/^last had all your work /), behind: false });
    expect(deviceSync(mac({ online: false, lastSynced: null }), now)).toBeNull();
  });

  it('away since it last had it, to the minute: the time said once, by when it was last seen (0900)', () => {
    const at = now - 3600_000;
    expect(deviceSync(mac({ online: false, lastSeen: at + 5_000, lastSynced: at }), now)).toMatchObject({ text: 'had all your work' });
    // Seen later than it last had it, or reached through another: both times said.
    expect(deviceSync(mac({ online: false, lastSeen: now - 60_000, lastSynced: at }), now)).toMatchObject({ text: expect.stringMatching(/^last had all your work /) });
    expect(deviceSync(mac({ online: false, through: ['cd'.repeat(32)], lastSeen: at, lastSynced: at }), now)).toMatchObject({ text: expect.stringMatching(/^last had all your work /) });
  });

  it('says nothing of a server connected (its view says it), nor of a separate workspace’s device', () => {
    expect(deviceSync(device({ holdsMine: true }), now)).toBeNull();
    expect(deviceSync(device({ online: false, lastSynced: now - 60_000 }), now)).toMatchObject({ text: expect.stringMatching(/^last had all your work /) });
  });
});

describe('Claim ownership… offered to anyone but the owner (0753, 0876, 0902)', () => {
  const ada = 'a'.repeat(64);
  const bo = 'b'.repeat(64);
  const info = (you: string, o: Partial<Info> = {}): Info =>
    ({
      enabled: true,
      devices: [],
      people: {
        founded: true,
        admin: you === ada,
        owner: ada,
        people: [
          { id: ada, role: 'owner', name: 'Ada', devices: [], you: you === ada },
          { id: bo, role: 'member', name: 'Bo', devices: [], you: you === bo },
        ],
      },
      ...o,
    }) as unknown as Info;

  it('not to its owner, on a device still in it or one taken out', () => {
    expect(youOwn(info(ada))).toBe(true);
    expect(mayClaim(info(ada))).toBe(false);
    expect(mayClaim(info(ada, { removed: true }))).toBe(false);
  });

  it('to anyone else in it', () => {
    expect(youOwn(info(bo))).toBe(false);
    expect(mayClaim(info(bo))).toBe(true);
  });

  it('not where there are no people to claim it from', () => {
    expect(mayClaim(info(bo, { people: undefined }))).toBe(false);
  });
});

// A person's device on a server told apart from the server itself (0920: a tester read "On kuraa.mateo.lol, synced" and
// the server "missing some of your work" as one thing saying two).
describe('a device on a server', () => {
  const onIt = device({ name: 'On kuraa.mateo.lol', person: 'Mateo', server: false });
  it('is said as a device on that server, whoever’s list it is in', () => {
    expect(onServer(onIt)).toBe('kuraa.mateo.lol');
    expect(deviceName(onIt, true)).toBe('Your device on kuraa.mateo.lol');
    expect(deviceName(onIt, false)).toBe('Device on kuraa.mateo.lol');
    expect(label(onIt)).toBe('Mateo’s device on kuraa.mateo.lol');
  });

  it('is not the server, nor a computer called otherwise', () => {
    expect(onServer(device({ name: 'On kuraa.mateo.lol', person: null, server: true }))).toBeNull();
    const mac = device({ name: 'Studio Mac', person: 'Mateo', server: false });
    expect(onServer(mac)).toBeNull();
    expect(deviceName(mac, true)).toBe('Studio Mac');
    expect(label(mac)).toBe('Mateo on Studio Mac');
  });
});
