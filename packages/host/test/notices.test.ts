// Notices (0391): what the person hears of while Kuraa is not in front, where they want it, and how.
import { describe, expect, it } from 'vitest';
import { makePlatform, NO_PLATFORM, type SystemNotification } from '@kuraa-writer/platform-kit';
import { Notices, type NoticesOptions } from '../src/notices.js';
import { LASTING_MS, SyncWatch, troubleOf } from '../src/syncNotices.js';
import type { PeersStatus } from '../src/peers/peers.js';
import type { YouSettings } from '../src/you.js';

function notices(o: { you?: YouSettings | null; on?: boolean; shows?: boolean | null; pages?: boolean; person?: string }) {
  const shown: SystemNotification[] = [];
  const told: [string, SystemNotification][] = [];
  const platform =
    o.shows === null || o.shows === undefined
      ? NO_PLATFORM
      : makePlatform({}, undefined, {
          notify: {
            show: async (n) => (shown.push(n), o.shows!),
            allow: async () => true,
          },
        });
  const options: NoticesOptions = {
    platform,
    you: async () => o.you ?? null,
    on: () => o.on ?? true,
    tellPages: (ws, n) => (told.push([ws, n]), o.pages ?? true),
    ...(o.person ? { person: () => o.person! } : {}),
    log: () => undefined,
  };
  return { n: new Notices(options), shown, told };
}

describe('notices (0391)', () => {
  it("shows one through the device's app, opening its document, and says when it was not shown", async () => {
    const a = notices({ shows: true });
    expect(await a.n.say('w1', { kind: 'done', title: 'Book (PDF) is ready', path: 'Book.md', tag: 't' })).toBe('shown');
    expect(a.shown).toEqual([{ title: 'Book (PDF) is ready', tag: 't', open: { workspace: 'w1', path: 'Book.md' } }]);
    const b = notices({ shows: false });
    expect(await b.n.say(null, { kind: 'update', title: 'Kuraa 1.0 is ready' })).toBe('unshown');
    // Of no workspace: opens nothing; each with a tag of its own.
    expect(b.shown[0]!.open).toBeUndefined();
    expect(b.shown[0]!.tag).toMatch(/^update:/);
    expect(b.told).toEqual([]);
  });

  it('says whose it is, on a device several people are signed in on (0479)', async () => {
    const a = notices({ shows: true, person: '0123456789abcdef' });
    await a.n.say('w1', { kind: 'done', title: 'Ready', path: 'a.md', tag: 't' });
    await a.n.say(null, { kind: 'update', title: 'Kuraa 1.0 is ready' });
    expect(a.shown).toEqual([
      { title: 'Ready', tag: 't', open: { workspace: 'w1', path: 'a.md', person: '0123456789abcdef' }, person: '0123456789abcdef' },
      expect.objectContaining({ person: '0123456789abcdef' }),
    ]);
    // As the app is given it: whose, in what a click opens too.
    const said: unknown[] = [];
    const p = makePlatform({ notify: '1.2' }, async (service, method, args) => void said.push([service, method, args]));
    void p.get('notify')!.show(a.shown[0]!);
    void p.get('notify')!.clear!('first');
    expect(said).toEqual([
      ['notify', 'show', [{ title: 'Ready', tag: 't', open: { workspace: 'w1', path: 'a.md', person: '0123456789abcdef' }, person: '0123456789abcdef' }]],
      ['notify', 'clear', ['first']],
    ]);
  });

  it("tells the workspace's pages where the host has no app", async () => {
    const a = notices({});
    expect(await a.n.say('w1', { kind: 'sync', title: 'Notes is not syncing', tag: 'sync:w1' })).toBe('told');
    expect(a.told).toEqual([['w1', { title: 'Notes is not syncing', tag: 'sync:w1', open: { workspace: 'w1' } }]]);
    expect(await notices({ pages: false }).n.say('w1', { kind: 'sync', title: 'x' })).toBe('unshown');
    expect(await a.n.say(null, { kind: 'update', title: 'x' })).toBe('unshown');
  });

  it('says none where the component is off for this device, or the kind turned off, nor one that is not a notice', async () => {
    expect(await notices({ shows: true, on: false }).n.say('w1', { kind: 'done', title: 'x' })).toBe('off');
    // A device's feature (0417 §10): hiding it as a workspace's feature is hidden is not how it is turned off.
    expect(await notices({ shows: true, you: { featuresHidden: ['notifications'] } }).n.say('w1', { kind: 'done', title: 'x' })).toBe('shown');
    const kindOff = notices({ shows: true, you: { features: { notifications: { comments: false } } } });
    expect(await kindOff.n.say('w1', { kind: 'comments', title: 'x' })).toBe('off');
    expect(await kindOff.n.say('w1', { kind: 'done', title: 'x' })).toBe('shown');
    expect(await kindOff.n.say('w1', { kind: 'made-up', title: 'x' } as never)).toBe('off');
    expect(await kindOff.n.say('w1', { kind: 'done', title: '  ' })).toBe('off');
  });
});

describe('sync trouble that lasts (0391)', () => {
  type Device = Partial<PeersStatus['devices'][number]>;
  const status = (o: Omit<Partial<PeersStatus>, 'devices'> & { devices?: Device[] }) =>
    ({ removed: false, noContactSince: null, network: { kind: 'open', tcp: null, lan: false }, ...o, devices: (o.devices ?? []).map((d: Device) => ({ name: 'Server', server: false, online: false, related: false, ...d })) }) as unknown as PeersStatus;

  it('is an online copy that fails, a server behind, no server reached, or this device removed; never being offline', () => {
    expect(troubleOf(null, ['fatal: Authentication failed\nmore'])).toEqual({ line: 'Its personal backup fails: fatal: Authentication failed', since: null });
    expect(troubleOf(status({ removed: true }), [])?.line).toBe('This device was removed from the workspace.');
    expect(troubleOf(status({ devices: [{ server: true, online: true, holdsMine: false, behindSince: 5 }] }), [])).toEqual({ line: 'Server has not taken what this device has.', since: 5 });
    expect(troubleOf(status({ noContactSince: 7, devices: [{ server: true }] }), [])).toEqual({ line: 'No server of the workspace has been reached.', since: 7 });
    expect(troubleOf(status({ noContactSince: 7, network: { kind: 'unreachable', tcp: null, lan: false }, devices: [{ server: true }] }), [])).toBeNull();
    expect(troubleOf(status({ noContactSince: 7, devices: [{ server: false }] }), [])).toBeNull();
    expect(troubleOf(status({}), [])).toBeNull();
  });

  it('is told once it has lasted an hour, once each time it starts', () => {
    const w = new SyncWatch();
    const t = { line: 'x', since: null };
    expect(w.look('w1', t, 0)).toBeNull();
    expect(w.look('w1', t, LASTING_MS - 1)).toBeNull();
    expect(w.look('w1', t, LASTING_MS)).toBe(t);
    expect(w.look('w1', t, LASTING_MS * 2)).toBeNull();
    expect(w.look('w1', null, LASTING_MS * 3)).toBeNull();
    // Known to have begun long before it was first seen: told at once.
    expect(w.look('w1', { line: 'y', since: 0 }, LASTING_MS * 4)).toEqual({ line: 'y', since: 0 });
  });
});
