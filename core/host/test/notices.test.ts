// The hub's notices (0391; 0628): what the person may want to hear of while Kuraa is not in front, told as events to
// the features listening (host-kit's `NOTICES`), which decide what becomes a notification. The core names none of
// them: these listeners are a test's (System notifications' own is tested in its package).
import { describe, expect, it } from 'vitest';
import { contribute, defineHost, NOTICES, type NoticeEvent, type NoticeWays } from '@kuraa-writer/host-kit';
import { makePlatform, NO_PLATFORM } from '@kuraa-writer/platform-kit';
import { Notices } from '../src/notices.js';
import { syncTroubleWords } from '@kuraa-writer/core-routes';
import { troubleOf } from '../src/syncNotices.js';
import type { PeersStatus } from '../src/peers/peers.js';
import type { YouSettings } from '../src/you.js';
import { manifestOf } from './manifest-of.js';

/** A feature listening to the hub's notices, recording what it is told and with what. */
function listening(id: string) {
  const heard: { event: NoticeEvent; ways: NoticeWays }[] = [];
  return { heard, feature: defineHost({ id, contributes: [contribute(NOTICES, { heard: (event, ways) => void heard.push({ event, ways }) })] }) };
}

const listens = (id: string, o: { may?: string[]; uses?: Record<string, string> } = {}) => manifestOf(id, { scope: 'device', onByDefault: true, uses: o.uses ?? { 'kuraa.notices': '1.0' }, may: o.may ?? ['notify'] });

describe("the hub's notices (0628)", () => {
  it("tells each feature listening and in use on the device, with its own settings for the person, the device's notify and its own pages", async () => {
    const shows = listening('shows');
    const off = listening('off');
    const told: [string, string, unknown][] = [];
    let reads = 0;
    const logs: string[] = [];
    const notify = { show: async () => true, allow: async () => true };
    const n = new Notices({
      features: [shows.feature, off.feature],
      manifests: [listens('shows'), listens('off')],
      on: (id) => id === 'shows',
      platform: makePlatform({}, undefined, { notify }),
      person: () => 'ana',
      you: async () => (reads++, { features: { shows: { comments: false }, off: { done: false } } } as YouSettings),
      tellPages: (ws, feature, message) => (told.push([ws, feature, message]), true),
      log: (m) => logs.push(m),
    });
    expect(n.listening).toBe(true);
    const event: NoticeEvent = { kind: 'said', workspace: 'w1', notice: { kind: 'comments', title: 'Ana replied' } };
    await n.tell(event);
    expect(off.heard).toEqual([]);
    expect(shows.heard.map((h) => h.event)).toEqual([event]);
    const ways = shows.heard[0]!.ways;
    expect(ways.person).toBe('ana');
    expect(ways.notify).toBe(notify);
    // Read only as asked, once for an event.
    expect(reads).toBe(0);
    expect(await ways.settings()).toEqual({ comments: false });
    expect(await ways.settings()).toEqual({ comments: false });
    expect(reads).toBe(1);
    // Its own page parts, by its own id.
    expect(ways.tellPages('w1', { notification: { title: 'x' } })).toBe(true);
    expect(told).toEqual([['w1', 'shows', { notification: { title: 'x' } }]]);
    ways.log('hello');
    expect(logs).toEqual(['shows: hello']);
  });

  it('tells none where none is in use (on a server none is), and passes over one whose manifest does not say it listens and may tell the person', async () => {
    const quiet = listening('quiet');
    const unnamed = listening('unnamed');
    const unallowed = listening('unallowed');
    const logs: string[] = [];
    const n = new Notices({
      features: [quiet.feature, unnamed.feature, unallowed.feature],
      manifests: [listens('quiet'), listens('unnamed', { uses: {} }), listens('unallowed', { may: [] })],
      on: (id) => id !== 'quiet',
      platform: NO_PLATFORM,
      you: async () => null,
      tellPages: () => false,
      log: (m) => logs.push(m),
    });
    expect(n.listening).toBe(false);
    await n.tell({ kind: 'sync', workspaces: [] });
    expect([quiet, unnamed, unallowed].map((l) => l.heard.length)).toEqual([0, 0, 0]);
    expect(logs).toEqual([
      'the feature unnamed listens to kuraa.notices, which its manifest does not name: passed over',
      'the feature unallowed listens to kuraa.notices without its manifest saying it may tell the person ("may": ["notify"]): passed over',
    ]);
  });

  it('says a notice with its kind as declared, the core’s or a manifest’s (1113 §4)', async () => {
    const a = listening('a');
    const cloud = { ...manifestOf('acme.cloud', { may: ['notify'] }), notices: { kinds: [{ id: 'acme.cloud.synced', label: 'A sync finished', off: true }] } };
    const n = new Notices({ features: [a.feature], manifests: [listens('a'), cloud], on: () => true, platform: NO_PLATFORM, you: async () => null, tellPages: () => false, log: () => undefined });
    await n.tell({ kind: 'said', workspace: 'w1', notice: { kind: 'acme.cloud.synced', title: 'Synced' } });
    await n.tell({ kind: 'said', workspace: null, notice: { kind: 'update', title: 'Kuraa 9 is ready' } });
    await n.tell({ kind: 'said', workspace: 'w1', notice: { kind: 'unknown.kind', title: 'x' } });
    expect(a.heard.map((h) => (h.event.kind === 'said' ? h.event.declared : null))).toEqual([
      { id: 'acme.cloud.synced', label: 'A sync finished', off: true },
      { id: 'update', label: 'An update ready' },
      undefined,
    ]);
  });

  it('says the kinds a person may turn off, by component, and asks the listeners in use which are wanted (1114 §7)', async () => {
    // A listener that keeps the person's switches: a kind off where they turned it off, or declared off and not turned on.
    const picky = defineHost({ id: 'picky', contributes: [contribute(NOTICES, { heard: () => undefined, wanted: async (kind, ways) => ((await ways.settings())[kind.id] as boolean | undefined) ?? !kind.off })] });
    const throws = defineHost({ id: 'throws', contributes: [contribute(NOTICES, { heard: () => undefined, wanted: () => { throw new Error('no'); } })] });
    const cloud = { ...manifestOf('acme.cloud', { label: 'Cloud' }), notices: { kinds: [{ id: 'acme.cloud.synced', label: 'A sync finished', off: true }, { id: 'acme.cloud', label: 'Cloud trouble' }] } };
    const unused = { ...manifestOf('acme.other', { label: 'Other' }), notices: { kinds: [{ id: 'acme.other', label: 'Other things' }] } };
    let on = true;
    const logs: string[] = [];
    const n = new Notices({
      features: [picky, throws],
      manifests: [listens('picky', { uses: { 'kuraa.notices': '1.2' } }), listens('throws', { uses: { 'kuraa.notices': '1.2' } }), cloud, unused],
      on: (id) => id !== 'acme.other' && (id !== 'picky' || on),
      platform: NO_PLATFORM,
      you: async () => ({ features: { picky: { done: false, needs: false } } } as YouSettings),
      tellPages: () => false,
      log: (m) => logs.push(m),
    });
    // The core's first, without what needs the person; then each component's with a feature in use, by its name.
    expect(n.groups()).toEqual([
      { name: 'Kuraa', kinds: [{ id: 'done', label: 'Long renders and runs done' }, { id: 'sync', label: 'Sync trouble that lasts' }, { id: 'update', label: 'An update ready' }, { id: 'deletions', label: 'Files deleted on another device' }] },
      { name: 'Cloud', kinds: [{ id: 'acme.cloud.synced', label: 'A sync finished', off: true }, { id: 'acme.cloud', label: 'Cloud trouble' }] },
    ]);
    // Turned off, or off until turned on: not wanted. What needs the person, always; one that throws is not counted.
    expect([...(await n.wanted(['done', 'update', 'needs', 'acme.cloud.synced', 'acme.cloud', 'unknown.kind']))]).toEqual(['update', 'needs', 'acme.cloud', 'unknown.kind']);
    expect(logs.some((m) => m.startsWith('throws: asked whether update is wanted: no'))).toBe(true);
    // The listener not in use on the device: every kind wanted.
    on = false;
    expect([...(await n.wanted(['done', 'acme.cloud.synced']))]).toEqual(['done', 'acme.cloud.synced']);
  });

  it('tells no listener anything while the device does not interrupt its person, and still asks which kinds are wanted (1114 §7)', async () => {
    const heard: NoticeEvent[] = [];
    const a = defineHost({ id: 'a', contributes: [contribute(NOTICES, { heard: (event) => void heard.push(event), wanted: (kind) => kind.id !== 'done' })] });
    let interrupts = false;
    const n = new Notices({ features: [a], manifests: [listens('a', { uses: { 'kuraa.notices': '1.2' } })], on: () => true, interrupts: () => interrupts, platform: NO_PLATFORM, you: async () => null, tellPages: () => false, log: () => undefined });
    const event: NoticeEvent = { kind: 'said', workspace: null, notice: { kind: 'update', title: 'Kuraa 9 is ready' } };
    expect(n.listening).toBe(false);
    await n.tell(event);
    expect(heard).toEqual([]);
    expect([...(await n.wanted(['done', 'update']))]).toEqual(['update']);
    interrupts = true;
    expect(n.listening).toBe(true);
    await n.tell(event);
    expect(heard).toHaveLength(1);
  });

  it('gives null for notify where the device has no app, none of the settings where none are kept, and logs what a listener throws', async () => {
    const throws = defineHost({ id: 'throws', contributes: [contribute(NOTICES, { heard: () => Promise.reject(new Error('no')) })] });
    const after = listening('after');
    const logs: string[] = [];
    const n = new Notices({ features: [throws, after.feature], manifests: [listens('throws'), listens('after')], on: () => true, platform: NO_PLATFORM, you: async () => null, tellPages: () => false, log: (m) => logs.push(m) });
    await n.tell({ kind: 'done', workspace: 'w1', what: 'run', path: 'a.md', ok: true, ms: 5 });
    expect(logs).toEqual(['throws: told of a notice: no']);
    expect(after.heard[0]!.ways.notify).toBeNull();
    expect(await after.heard[0]!.ways.settings()).toEqual({});
  });
});

describe('sync trouble (0391)', () => {
  type Device = Partial<PeersStatus['devices'][number]>;
  const status = (o: Omit<Partial<PeersStatus>, 'devices'> & { devices?: Device[] }) =>
    ({ removed: false, noContactSince: null, network: { kind: 'open', tcp: null, lan: false }, ...o, devices: (o.devices ?? []).map((d: Device) => ({ name: 'Server', server: false, online: false, ...d })) }) as unknown as PeersStatus;

  it('is only what fails (0662): an online copy failing while online, this device removed, another Kuraa, a full server; never delayed or offline', () => {
    expect(troubleOf(null, ['fatal: Authentication failed\nmore'])).toEqual({ line: syncTroubleWords.online('fatal: Authentication failed'), since: null });
    expect(troubleOf(status({ network: { kind: 'unreachable', tcp: null, lan: false } }), ['fatal: unable to access'])).toBeNull();
    expect(troubleOf(status({ removed: true }), [])?.line).toBe(syncTroubleWords.removed);
    expect(troubleOf(status({ devices: [{ name: 'Laptop', kuraa: 'newer' }] }), [])?.line).toBe('Laptop runs a newer Kuraa. Update Kuraa here to sync with it.');
    // Kuraas apart told only where nothing carries this device's work (0995): a server on this Kuraa still does.
    expect(troubleOf(status({ devices: [{ name: 'Laptop', kuraa: 'newer' }, { name: 'srv', server: true }] }), [])).toBeNull();
    // In the page's words (0995 step 8), a server's as theirs to mend where this person runs it.
    expect(troubleOf(status({ devices: [{ name: 'srv', key: 'k', server: true, kuraa: 'older' }] }), [])?.line).toBe(syncTroubleWords.serverOlder('srv'));
    expect(troubleOf(status({ devices: [{ name: 'srv', key: 'k', server: true, kuraa: 'older' }] }), [], new Set(['k']))?.line).toBe(syncTroubleWords.yourServerOlder('srv'));
    // One on an older Kuraa is that one's to update, and told there (0858).
    expect(troubleOf(status({ devices: [{ name: 'Laptop', kuraa: 'older' }] }), [])).toBeNull();
    expect(troubleOf(status({ devices: [{ server: true, online: true, health: { lowOnSpace: true } as never }] }), [])?.line).toBe(syncTroubleWords.serverFull('Server'));
    // Delayed, not failing: the light is yellow, and nobody is told.
    expect(troubleOf(status({ devices: [{ server: true, online: true, holdsMine: false, behindSince: 5 }] }), [])).toBeNull();
    expect(troubleOf(status({ noContactSince: 7, devices: [{ server: true }] }), [])).toBeNull();
    expect(troubleOf(status({ noContactSince: 7, network: { kind: 'unreachable', tcp: null, lan: false }, devices: [{ server: true }] }), [])).toBeNull();
    expect(troubleOf(status({ noContactSince: 7, devices: [{ server: false }] }), [])).toBeNull();
    expect(troubleOf(status({}), [])).toBeNull();
  });
});
