// What a hub does by its kind (hub-profile.ts; 0831 R6): its options one kind's (HubOptions), a computer's, a server's
// or a server device's, and its profile said once from them.
import { describe, expect, it } from 'vitest';
import { hubKind, hubProfile } from '../src/hub-profile.js';
import type { ServerRole } from '../src/hub-types.js';

const part = {} as ServerRole;
const youOnServerDevice = { dir: '/you', serverDevice: { found: false, source: async () => null } };

describe('a hub’s profile', () => {
  it('is said from its kind: a server’s by its part, a server device’s by owner: false, else a computer’s', () => {
    expect(hubKind({ root: '/w' })).toBe('app');
    expect(hubKind({ root: '/w', server: part })).toBe('server');
    expect(hubKind({ root: '/w', owner: false })).toBe('serverDevice');
  });

  it('a computer’s: its owner’s while it listens on this computer alone, making workspaces, their history apart unless said', () => {
    expect(hubProfile({ root: '/w' })).toEqual({
      kind: 'app', isServer: false, isServerDevice: false, owner: true, oneFolder: false, managesPerson: true, watchesFiles: true,
      answersEarly: true, headless: false, mayCreate: true, keepsHistoryApart: true, usesDeviceServices: true, asksYourServers: true,
      waitsAtMeetingPlaces: true, hasPerson: true,
    });
    expect(hubProfile({ root: '/w', host: '0.0.0.0' })).toMatchObject({ owner: false, managesPerson: false, mayCreate: true });
    expect(hubProfile({ folder: { dir: '/w' }, historyApart: false })).toMatchObject({ oneFolder: true, keepsHistoryApart: false });
  });

  it('a server’s: headless, no person, nothing made, though it listens on this computer alone', () => {
    expect(hubProfile({ root: '/w', server: part })).toEqual({
      kind: 'server', isServer: true, isServerDevice: false, owner: true, oneFolder: false, managesPerson: false, watchesFiles: false,
      answersEarly: false, headless: true, mayCreate: false, keepsHistoryApart: false, usesDeviceServices: false, asksYourServers: false,
      waitsAtMeetingPlaces: false, hasPerson: false,
    });
  });

  it('a server device’s: no owner, its person’s settings kept where it is given them, making workspaces unless told not to', () => {
    expect(hubProfile({ root: '/w', owner: false, create: false, you: youOnServerDevice })).toEqual({
      kind: 'serverDevice', isServer: false, isServerDevice: true, owner: false, oneFolder: false, managesPerson: false, watchesFiles: true,
      answersEarly: true, headless: false, mayCreate: false, keepsHistoryApart: false, usesDeviceServices: true, asksYourServers: true,
      waitsAtMeetingPlaces: true, hasPerson: true,
    });
    expect(hubProfile({ root: '/w', owner: false })).toMatchObject({ isServerDevice: false, owner: false, mayCreate: true, keepsHistoryApart: true });
  });
});
