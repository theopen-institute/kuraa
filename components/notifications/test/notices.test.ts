// System notifications' host half (0391; 0628): what becomes of the hub's events, where the person wants it, and how.
import { describe, expect, it } from 'vitest';
import { makePlatform, type SystemNotification } from '@kuraa-writer/platform-kit';
import type { FeatureSettings, NoticeEvent, NoticeWays } from '@kuraa-writer/host-kit';
import { LONG_DONE_MS, doneNotice, noticesListener, tell } from '../src/index.js';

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

  it('says none that is not a notice; which kinds the person wants is the hub’s to say (1114 §7), whatever its own settings hold', async () => {
    const a = ways({ shows: true, settings: { comments: false } });
    expect(await tell('w1', { kind: 'comments', title: 'x' }, a.w)).toBe('shown');
    expect(await tell('w1', { kind: 'Made Up', title: 'x' }, a.w)).toBe('off');
    expect(await tell('w1', { kind: 'done', title: '  ' }, a.w)).toBe('off');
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

describe('what is over (0651; 1114 §3)', () => {
  it("is taken away by the listener through the device's app, else by its workspace's pages", async () => {
    const l = noticesListener();
    const over: NoticeEvent = { kind: 'over', workspace: 'w1', tag: 'core:w1:sync' };
    const app = ways({ shows: true, person: 'ana' });
    await l.heard(over, app.w);
    expect(app.withdrawn).toEqual([['core:w1:sync', 'ana']]);
    // A browser's host: its pages told to take theirs away; of no workspace, none to tell.
    const pages = ways({});
    await l.heard(over, pages.w);
    await l.heard({ kind: 'over', workspace: null, tag: 'core::x' }, pages.w);
    expect(pages.told.map(([, m]) => m)).toEqual([{ withdraw: 'core:w1:sync' }]);
    // As the app is given it: the tag, and whose.
    const said: unknown[] = [];
    const platform = makePlatform({ notify: '1.3' }, async (service, method, args) => void said.push([service, method, args]));
    await platform.get('notify')!.withdraw!('core:w1:sync', 'ana');
    expect(said).toEqual([['notify', 'withdraw', ['core:w1:sync', 'ana']]]);
  });
});
