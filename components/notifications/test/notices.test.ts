// System notifications' host half (0391; 0628): what becomes of the hub's events, where the person wants it, and how.
import { describe, expect, it } from 'vitest';
import { makePlatform, type SystemNotification } from '@kuraa-writer/platform-kit';
import type { FeatureSettings, NoticeEvent, NoticeWays } from '@kuraa-writer/host-kit';
import { LASTING_MS, LONG_DONE_MS, doneNotice, noticesListener, SyncWatch, tell } from '../src/index.js';

function ways(o: { settings?: FeatureSettings; shows?: boolean | null; pages?: boolean; person?: string }) {
  const shown: SystemNotification[] = [];
  const withdrawn: [string, string | undefined][] = [];
  const told: [string, unknown][] = [];
  const w: NoticeWays = {
    ...(o.person ? { person: o.person } : {}),
    settings: async () => o.settings ?? {},
    notify:
      o.shows === null || o.shows === undefined
        ? null
        : { show: async (n) => (shown.push(n as SystemNotification), o.shows!), withdraw: async (tag, person) => void withdrawn.push([tag, person]) },
    tellPages: (ws, message) => (told.push([ws, message]), o.pages ?? true),
    log: () => undefined,
  };
  return { w, shown, withdrawn, told };
}

describe('notices (0391)', () => {
  it("shows one through the device's app, opening its document, and says when it was not shown", async () => {
    const a = ways({ shows: true });
    expect(await tell('w1', { kind: 'done', title: 'Book (PDF) is ready', path: 'Book.md', tag: 't' }, a.w)).toBe('shown');
    expect(a.shown).toEqual([{ title: 'Book (PDF) is ready', tag: 't', open: { workspace: 'w1', path: 'Book.md' } }]);
    const b = ways({ shows: false });
    expect(await tell(null, { kind: 'update', title: 'Kuraa 1.0 is ready' }, b.w)).toBe('unshown');
    // Of no workspace: opens nothing; each with a tag of its own.
    expect(b.shown[0]!.open).toBeUndefined();
    expect(b.shown[0]!.tag).toMatch(/^update:/);
    expect(b.told).toEqual([]);
  });

  it('says whose it is, on a device several people are signed in on (0479)', async () => {
    const a = ways({ shows: true, person: '0123456789abcdef' });
    await tell('w1', { kind: 'done', title: 'Ready', path: 'a.md', tag: 't' }, a.w);
    await tell(null, { kind: 'update', title: 'Kuraa 1.0 is ready' }, a.w);
    expect(a.shown).toEqual([
      { title: 'Ready', tag: 't', open: { workspace: 'w1', path: 'a.md', person: '0123456789abcdef' }, person: '0123456789abcdef' },
      expect.objectContaining({ person: '0123456789abcdef' }),
    ]);
    // As the app is given it: whose, in what a click opens too.
    const said: unknown[] = [];
    const p = makePlatform({ notify: '1.2' }, async (service, method, args) => void said.push([service, method, args]));
    void p.get('notify')!.show(a.shown[0]!);
    expect(said).toEqual([['notify', 'show', [{ title: 'Ready', tag: 't', open: { workspace: 'w1', path: 'a.md', person: '0123456789abcdef' }, person: '0123456789abcdef' }]]]);
  });

  it("tells the workspace's pages where the host has no app, as the page part reads it", async () => {
    const a = ways({});
    expect(await tell('w1', { kind: 'sync', title: 'Notes is not syncing', tag: 'sync:w1' }, a.w)).toBe('told');
    expect(a.told).toEqual([['w1', { notification: { title: 'Notes is not syncing', tag: 'sync:w1', open: { workspace: 'w1' } } }]]);
    expect(await tell('w1', { kind: 'sync', title: 'x' }, ways({ pages: false }).w)).toBe('unshown');
    expect(await tell(null, { kind: 'update', title: 'x' }, a.w)).toBe('unshown');
  });

  it('says none of a kind turned off in its settings, nor one that is not a notice', async () => {
    const kindOff = ways({ shows: true, settings: { comments: false } });
    expect(await tell('w1', { kind: 'comments', title: 'x' }, kindOff.w)).toBe('off');
    expect(await tell('w1', { kind: 'done', title: 'x' }, kindOff.w)).toBe('shown');
    expect(await tell('w1', { kind: 'Made Up', title: 'x' }, kindOff.w)).toBe('off');
    expect(await tell('w1', { kind: 'done', title: '  ' }, kindOff.w)).toBe('off');
  });

  it('says one of a kind declared off only once the person turned it on (1113 §4)', async () => {
    const declared = { id: 'acme.cloud.synced', label: 'A sync finished', off: true };
    expect(await tell('w1', { kind: 'acme.cloud.synced', title: 'Synced' }, ways({ shows: true }).w, declared)).toBe('off');
    expect(await tell('w1', { kind: 'acme.cloud.synced', title: 'Synced' }, ways({ shows: true, settings: { 'acme.cloud.synced': true } }).w, declared)).toBe('shown');
    // As the hub tells it: the kind's declaration with the notice said.
    const viaHub = ways({ shows: true });
    await noticesListener().heard({ kind: 'said', workspace: 'w1', notice: { kind: 'acme.cloud.synced', title: 'Synced' }, declared }, viaHub.w);
    expect(viaHub.shown).toEqual([]);
  });
});

describe('the kinds wanted (1114 §7)', () => {
  it('are those not turned off, and those declared off only once turned on: what the hub asks before it lists or keeps one', async () => {
    const wanted = noticesListener().wanted!;
    const { w } = ways({ settings: { comments: false, 'acme.cloud.synced': true } });
    expect(await wanted({ id: 'comments', label: 'Comments and replies' }, w)).toBe(false);
    expect(await wanted({ id: 'done', label: 'Long renders and runs done' }, w)).toBe(true);
    expect(await wanted({ id: 'acme.cloud.synced', label: 'A sync finished', off: true }, w)).toBe(true);
    expect(await wanted({ id: 'acme.cloud.synced', label: 'A sync finished', off: true }, ways({}).w)).toBe(false);
  });
});

describe('renders and runs done (0391: `done`)', () => {
  const done = (o: Partial<Extract<NoticeEvent, { kind: 'done' }>>): Extract<NoticeEvent, { kind: 'done' }> => ({ kind: 'done', workspace: 'w1', what: 'render', path: 'Drafts/Book.md', ok: true, ms: LONG_DONE_MS, ...o });

  it('is told where it took long enough to have gone to something else, a click opening its document', () => {
    expect(doneNotice(done({ ms: LONG_DONE_MS - 1 }))).toBeNull();
    expect(doneNotice(done({ format: 'PDF', ms: 42_400 }))).toEqual({ kind: 'done', title: 'Book (PDF) is ready', body: 'Book, after 42 s', path: 'Drafts/Book.md' });
    expect(doneNotice(done({ format: 'PDF', ok: false }))!.title).toBe('Rendering Book (PDF) failed');
    expect(doneNotice(done({ what: 'run' }))!.title).toBe('The run in Book is done');
    expect(doneNotice(done({ what: 'run', ok: false }))!.title).toBe('The run in Book failed');
  });

  it('is shown by the listener, as the hub tells it', async () => {
    const a = ways({ shows: true });
    const l = noticesListener();
    await l.heard(done({ ms: 1000 }), a.w);
    await l.heard(done({ format: 'HTML' }), a.w);
    expect(a.shown.map((n) => [n.title, n.open])).toEqual([['Book (HTML) is ready', { workspace: 'w1', path: 'Drafts/Book.md' }]]);
  });
});

describe('sync trouble that lasts (0391)', () => {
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

  it('is taken away once it is over (0651), and where it may have been told before the hub started', () => {
    const w = new SyncWatch();
    const t = { line: 'x', since: 0 };
    // Seen first with no trouble: what may be left from before taken away, once.
    expect(w.step('w1', null, 0)).toEqual({ tell: null, withdraw: { told: false } });
    expect(w.step('w1', null, 1)).toEqual({ tell: null, withdraw: null });
    // Trouble not yet told, then over: nothing to take away.
    expect(w.step('w1', { line: 'x', since: null }, 2)).toEqual({ tell: null, withdraw: null });
    expect(w.step('w1', null, 3)).toEqual({ tell: null, withdraw: null });
    // Told, then over: taken away, once.
    expect(w.step('w1', t, LASTING_MS)).toEqual({ tell: t, withdraw: null });
    expect(w.step('w1', t, LASTING_MS + 1)).toEqual({ tell: null, withdraw: null });
    expect(w.step('w1', null, LASTING_MS + 2)).toEqual({ tell: null, withdraw: { told: true } });
    expect(w.step('w1', null, LASTING_MS + 3)).toEqual({ tell: null, withdraw: null });
    // Closed and opened again: looked at as new.
    w.keepOnly(new Set());
    expect(w.step('w1', null, LASTING_MS + 4)).toEqual({ tell: null, withdraw: { told: false } });
  });

  it("is taken away by the listener through the device's app, else by the pages it was told to", async () => {
    let at = 0;
    const l = noticesListener(() => at);
    const trouble = { line: 'No server of the workspace has been reached.', since: 0 };
    const round = (trouble: { line: string; since: number | null } | null): NoticeEvent => ({ kind: 'sync', workspaces: [{ id: 'w1', name: 'Notes', trouble }] });
    const app = ways({ shows: true, person: 'ana' });
    at = LASTING_MS;
    await l.heard(round(trouble), app.w);
    expect(app.shown.map((n) => n.tag)).toEqual(['sync:w1']);
    expect(app.withdrawn).toEqual([]);
    await l.heard(round(null), app.w);
    expect(app.withdrawn).toEqual([['sync:w1', 'ana']]);
    // A browser's host: its pages told to take theirs away, only where they were told of it.
    const pages = ways({});
    const p = noticesListener(() => at);
    await p.heard(round(null), pages.w);
    expect(pages.told).toEqual([]);
    await p.heard(round(trouble), pages.w);
    await p.heard(round(null), pages.w);
    expect(pages.told.map(([, m]) => m)).toEqual([expect.objectContaining({ notification: expect.objectContaining({ tag: 'sync:w1' }) }), { withdraw: 'sync:w1' }]);
    // As the app is given it: the tag, and whose.
    const said: unknown[] = [];
    const platform = makePlatform({ notify: '1.3' }, async (service, method, args) => void said.push([service, method, args]));
    await platform.get('notify')!.withdraw!('sync:w1', 'ana');
    expect(said).toEqual([['notify', 'withdraw', ['sync:w1', 'ana']]]);
  });

  it("is told by the listener from the hub's rounds, each person's apart, a workspace no longer open forgotten", async () => {
    let at = 0;
    const l = noticesListener(() => at);
    const ana = ways({ shows: true, person: 'ana' });
    const ben = ways({ shows: true, person: 'ben' });
    const trouble = { line: 'No server of the workspace has been reached.', since: null };
    const round = (trouble: { line: string; since: number | null } | null, ...ids: string[]): NoticeEvent => ({ kind: 'sync', workspaces: ids.map((id) => ({ id, name: id === 'w1' ? 'Notes' : '', trouble })) });
    await l.heard(round(trouble, 'w1', 'w2'), ana.w);
    at = LASTING_MS / 2;
    await l.heard(round(trouble, 'w1'), ben.w);
    at = LASTING_MS;
    await l.heard(round(trouble, 'w1', 'w2'), ana.w);
    await l.heard(round(trouble, 'w1'), ben.w);
    expect(ana.shown.map((n) => [n.title, n.body, n.tag])).toEqual([
      ['Notes is not syncing', trouble.line, 'sync:w1'],
      ['A workspace is not syncing', trouble.line, 'sync:w2'],
    ]);
    // Ben's began later: not yet.
    expect(ben.shown).toEqual([]);
    // Told once; w2 closed is forgotten, and told again only an hour after it is seen anew.
    at = LASTING_MS * 2;
    await l.heard(round(trouble, 'w1'), ana.w);
    at = LASTING_MS * 2 + 1;
    await l.heard(round(trouble, 'w1', 'w2'), ana.w);
    expect(ana.shown).toHaveLength(2);
    // A kind turned off: none.
    const off = ways({ shows: true, person: 'cy', settings: { sync: false } });
    await l.heard(round({ ...trouble, since: 0 }, 'w1'), off.w);
    expect(off.shown).toEqual([]);
  });
});
