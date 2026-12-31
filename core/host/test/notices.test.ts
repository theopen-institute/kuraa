// The hub's notices (0391; 0628): what the person may want to hear of while Kuraa is not in front, told as events to
// the features listening (host-kit's `NOTICES`), which decide what becomes a notification. The core names none of
// them: these listeners are a test's (System notifications' own is tested in its package).
import { describe, expect, it } from 'vitest';
import { contribute, defineHost, NOTICES, type NoticeEvent, type NoticeWays } from '@kuraa-writer/host-kit';
import { makePlatform, NO_PLATFORM } from '@kuraa-writer/platform-kit';
import { Notices } from '../src/notices.js';
import { syncTroubleWords } from '@kuraa-writer/core-routes';
import { LASTING_MS, SyncLasting, syncCondition, troubleOf } from '../src/syncNotices.js';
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
    // Read once for an event: for whether its kind is wanted, and for what a listener asks.
    expect(reads).toBe(1);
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
    await n.tell({ kind: 'over', workspace: 'w1', tag: 'core:w1:sync' });
    expect([quiet, unnamed, unallowed].map((l) => l.heard.length)).toEqual([0, 0, 0]);
    expect(logs).toEqual([
      'the feature unnamed listens to kuraa.notices, which its manifest does not name: passed over',
      'the feature unallowed listens to kuraa.notices without its manifest saying it may tell the person ("may": ["notify"]): passed over',
    ]);
  });

  it('says a notice with its kind as declared, the core’s or a manifest’s (1113 §4)', async () => {
    const a = listening('a');
    const cloud = { ...manifestOf('acme.cloud', { may: ['notify'] }), notices: { kinds: [{ id: 'acme.cloud.synced', label: 'A sync finished', off: true }] } };
    const n = new Notices({ features: [a.feature], manifests: [listens('a'), cloud], on: () => true, platform: NO_PLATFORM, you: async () => ({ noticeKinds: { 'acme.cloud.synced': true } }), tellPages: () => false, log: () => undefined });
    await n.tell({ kind: 'said', workspace: 'w1', notice: { kind: 'acme.cloud.synced', title: 'Synced' } });
    await n.tell({ kind: 'said', workspace: null, notice: { kind: 'update', title: 'Kuraa 9 is ready' } });
    await n.tell({ kind: 'said', workspace: 'w1', notice: { kind: 'unknown.kind', title: 'x' } });
    expect(a.heard.map((h) => (h.event.kind === 'said' ? h.event.declared : null))).toEqual([
      { id: 'acme.cloud.synced', label: 'A sync finished', off: true },
      { id: 'update', label: 'An update ready' },
      undefined,
    ]);
  });

  it('says the kinds a person may turn off, by component, and tells none of a kind they turned off (1114 §7)', async () => {
    const a = listening('a');
    const cloud = { ...manifestOf('acme.cloud', { label: 'Cloud' }), notices: { kinds: [{ id: 'acme.cloud.synced', label: 'A sync finished', off: true }, { id: 'acme.cloud', label: 'Cloud trouble' }] } };
    const unused = { ...manifestOf('acme.other', { label: 'Other' }), notices: { kinds: [{ id: 'acme.other', label: 'Other things' }] } };
    let yours: YouSettings | null = { noticeKinds: { done: false, needs: false } };
    const n = new Notices({ features: [a.feature], manifests: [listens('a'), cloud, unused], on: (id) => id !== 'acme.other', platform: NO_PLATFORM, you: async () => yours, tellPages: () => false, log: () => undefined });
    // The core's first, without what needs the person; then each component's with a feature in use, by its name.
    expect(n.groups()).toEqual([
      { component: null, name: 'Kuraa', kinds: [{ id: 'done', label: 'Long renders and runs done' }, { id: 'sync', label: 'Sync trouble that lasts' }, { id: 'update', label: 'An update ready' }, { id: 'deletions', label: 'Files deleted on another device' }] },
      { component: 'acme.cloud', name: 'Cloud', kinds: [{ id: 'acme.cloud.synced', label: 'A sync finished', off: true }, { id: 'acme.cloud', label: 'Cloud trouble' }] },
    ]);
    // Turned off, or off until turned on: not wanted. What needs the person, always.
    expect([...(await n.wanted(['done', 'update', 'needs', 'acme.cloud.synced', 'acme.cloud', 'unknown.kind']))]).toEqual(['update', 'needs', 'acme.cloud', 'unknown.kind']);
    // None told of a kind not wanted: a notice said, a render done; one wanted is.
    await n.tell({ kind: 'said', workspace: 'w1', notice: { kind: 'acme.cloud.synced', title: 'Synced' } });
    await n.tell({ kind: 'done', workspace: 'w1', what: 'render', path: 'a.md', ok: true, ms: 60_000 });
    await n.tell({ kind: 'said', workspace: 'w1', notice: { kind: 'acme.cloud', title: 'Trouble' } });
    expect(a.heard.map((h) => (h.event.kind === 'said' ? h.event.notice.kind : h.event.kind))).toEqual(['acme.cloud']);
    // Turned on, the one off until then; the switches as System notifications kept them before, still read.
    yours = { noticeKinds: { 'acme.cloud.synced': true }, features: { notifications: { update: false } } } as YouSettings;
    expect([...(await n.wanted(['done', 'update', 'acme.cloud.synced']))]).toEqual(['done', 'acme.cloud.synced']);
    // Asked at once, from the settings as last read; and a kind said since in the person's own settings goes by
    // that, whatever the old switch says: turned on again, it is on.
    expect([n.wants('update'), n.wants('done'), n.wants('needs')]).toEqual([false, true, true]);
    yours = { noticeKinds: { update: true }, features: { notifications: { update: false, done: false } } } as YouSettings;
    await n.refresh();
    expect([n.wants('update'), n.wants('done')]).toEqual([true, false]);
  });

  it('tells no listener anything while the device does not interrupt its person (1114 §7)', async () => {
    const a = listening('a');
    let interrupts = false;
    const n = new Notices({ features: [a.feature], manifests: [listens('a')], on: () => true, interrupts: () => interrupts, platform: NO_PLATFORM, you: async () => null, tellPages: () => false, log: () => undefined });
    const event: NoticeEvent = { kind: 'said', workspace: null, notice: { kind: 'update', title: 'Kuraa 9 is ready' } };
    expect(n.listening).toBe(false);
    await n.tell(event);
    expect(a.heard).toEqual([]);
    // What is over is taken away all the same: that interrupts nobody.
    await n.tell({ kind: 'over', workspace: 'w1', tag: 'core:w1:sync' });
    expect(a.heard.map((h) => h.event.kind)).toEqual(['over']);
    interrupts = true;
    expect(n.listening).toBe(true);
    await n.tell(event);
    expect(a.heard).toHaveLength(2);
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
  it('has lasted once it has been seen for an hour, or is known to have begun an hour before; anew once it is over (1114 §3)', () => {
    const w = new SyncLasting();
    const t = { line: 'x', since: null };
    expect(w.look('w1', t, 0)).toBe(false);
    expect(w.look('w1', t, LASTING_MS - 1)).toBe(false);
    expect(w.look('w1', t, LASTING_MS)).toBe(true);
    expect(w.look('w1', t, LASTING_MS * 2)).toBe(true);
    // Over, and begun again: an hour from then.
    expect(w.look('w1', null, LASTING_MS * 3)).toBe(false);
    expect(w.look('w1', t, LASTING_MS * 3 + 1)).toBe(false);
    // Known to have begun long before it was first seen: at once.
    expect(w.look('w2', { line: 'y', since: 0 }, LASTING_MS * 4)).toBe(true);
    // No longer open: seen as new when it is again.
    w.keepOnly(new Set(['w1']));
    expect(w.look('w2', t, LASTING_MS * 4 + 1)).toBe(false);
    expect(syncCondition('Notes', t)).toEqual({ key: 'sync', kind: 'sync', nature: 'condition', title: 'Notes is not syncing', body: 'x' });
    expect(syncCondition('', t).title).toBe('A workspace is not syncing');
  });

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
