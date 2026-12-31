// What a workspace's host raises itself, as the core (1113 §5; host-conditions.ts): deletions made outside the app
// held for an answer, in the device's list with its buttons, answered by the host; this device's history damaged.
import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, rmSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { NotificationGiven } from '@kuraa-writer/feature-kit';
import { doneSaid, HostConditions, LONG_DONE_MS, recoveryCondition, serverNewerCondition } from '../src/host-conditions.js';
import { NotificationList } from '../src/notificationList.js';
import type { NotificationAnswer } from '../src/host-ports.js';
import { SettingsStore, startHub } from './kuraa-host.js';

const temps: string[] = [];
const closing: (() => Promise<unknown>)[] = [];
const logged: string[] = [];
afterEach(async ({ task }) => {
  if (task.result?.state === 'fail' && logged.length) console.log(`What the hub logged:\n${logged.slice(-80).join('\n')}`);
  logged.length = 0;
  for (const close of closing.splice(0)) await close().catch(() => undefined);
  for (const d of temps.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('what the hub raises of no workspace (1113 §5)', () => {
  it('says your recovery key here only and a server of yours that can be updated, each with a button the window does', () => {
    expect(recoveryCondition()).toMatchObject({ key: 'recovery', kind: 'needs', nature: 'condition', actions: [{ id: 'save', label: 'Save it…' }] });
    expect(serverNewerCondition({ key: 'abc', name: 'Study' }, '0.40.0')).toEqual({
      key: 'server-newer/abc', kind: 'update', nature: 'condition', title: 'Study can be updated', body: 'Kuraa 0.40.0 is out. Update it from its view in Settings.', actions: [{ id: 'see', label: 'See it…' }],
    });
  });
});

describe('what a workspace’s host raises itself (1113 §5)', () => {
  it('says a render or a run that took long once, a click opening its document; one over soon, not', () => {
    const done = (o: object) => doneSaid({ what: 'render', path: 'Drafts/Book.md', ok: true, ms: LONG_DONE_MS, ...o });
    expect(done({ ms: LONG_DONE_MS - 1 })).toBeNull();
    expect(done({ format: 'PDF', ms: 42_400 })).toEqual({ key: 'done/render', kind: 'done', importance: 'passing', title: 'Book (PDF) is ready', body: 'Book, after 42 s', about: { path: 'Drafts/Book.md' } });
    expect(done({ format: 'PDF', ok: false })!.title).toBe('Rendering Book (PDF) failed');
    expect(done({ what: 'run' })!.title).toBe('The run in Book is done');
    expect(done({ what: 'run', ok: false })!.title).toBe('The run in Book failed');
  });

  it('deletions held and dismissed are not asked again as the device starts again; more gone meanwhile in one run, they are', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-held-'));
    temps.push(dir);
    const file = join(dir, 'notifications.json');
    const start = async () => {
      const list = new NotificationList({ file, log: () => undefined });
      await list.load();
      const fresh: boolean[] = [];
      list.onChange((c) => void (c.kind === 'raised' && fresh.push(c.fresh)));
      const conditions = new HostConditions({
        notifications: { raise: (source, given) => void list.raise(source, 'w1', given), withdraw: (source, key) => void list.withdraw(source, 'w1', key), over: () => undefined, onAction: () => () => undefined },
        answerHeld: async () => undefined,
        putBack: async () => undefined,
      });
      return { list, conditions, fresh, held: () => list.listed().find((n) => n.key === 'core:w1:held') };
    };
    const first = await start();
    first.conditions.heldNow(['a.md', 'b.md']);
    expect(first.fresh).toEqual([true]);
    first.list.dismiss('core:w1:held');
    expect(first.held()).toMatchObject({ dismissed: true });
    await first.list.flush();
    // Started again, the same held: the one it was, dismissed still, and not news.
    const again = await start();
    again.conditions.heldNow(['a.md', 'b.md']);
    expect(again.fresh).toEqual([false]);
    expect(again.held()).toMatchObject({ dismissed: true, at: first.held()!.at });
    // More gone: asked anew.
    await new Promise((r) => setTimeout(r, 5));
    again.conditions.heldNow(['a.md', 'b.md', 'c.md']);
    expect(again.fresh).toEqual([false, true]);
    expect(again.held()!.dismissed).toBeUndefined();
    await again.list.flush();
  });

  it('says the deletions held as one urgent condition, a later fact as more go; the history’s damage while it lasts', async () => {
    const said: string[] = [];
    const answered: string[] = [];
    let answer: NotificationAnswer | null = null;
    const conditions = new HostConditions({
      notifications: {
        raise: (source, given: NotificationGiven) => void said.push(`${source} ${given.key} ${given.importance} ${given.nature} at ${given.at ?? '-'}: ${given.title} | ${given.body} | ${(given.actions ?? []).map((a) => a.id).join(',')}`),
        withdraw: (source, key) => void said.push(`${source} ${key} withdrawn`),
        over: () => undefined,
        onAction: (_source, fn) => {
          answer = fn;
          return () => void (answer = null);
        },
      },
      answerHeld: async (a) => void answered.push(a),
      putBack: async (id) => {
        if (id === 'gone') throw Object.assign(new Error('That deletion is not told of here any more'), { status: 404 });
        if (id === 'busy') throw new Error('Not now');
        answered.push(`back ${id}`);
      },
    });
    const stop = conditions.listen();
    conditions.heldNow(['a/1.md', 'a/2.md']);
    expect(said.splice(0)).toEqual(['core held urgent condition at -: 2 files deleted outside Kuraa | 1.md, 2.md. Others still have them, in case it was a mistake. | delete,restore']);
    // One back: the same question about fewer. More gone: a later fact, asked again though dismissed.
    conditions.heldNow(['a/2.md']);
    expect(said.splice(0)).toEqual([expect.stringMatching(/^core held urgent condition at -: 1 file deleted outside Kuraa \| 2\.md\. /)]);
    conditions.heldNow(['a/2.md', 'a/3.md', 'a/4.md', 'a/5.md']);
    expect(said.splice(0)).toEqual(['core held withdrawn', expect.stringMatching(/^core held urgent condition at -: 4 files deleted outside Kuraa \| 2\.md, 3\.md, 4\.md and 1 more\. /)]);
    // Its buttons answered here; another's key, or a button it has not, is not its to answer.
    await answer!('held', 'restore');
    await answer!('held', 'other');
    await answer!('history', 'delete');
    expect(answered).toEqual(['restore']);
    conditions.heldNow([]);
    conditions.historyNow('the workspace’s history: a file is not here');
    conditions.historyNow(null);
    expect(said).toEqual(['core held withdrawn', expect.stringMatching(/^core history urgent condition at -: This device’s copy of the history is damaged \| Your files are fine/), 'core history withdrawn']);
    // What happened, once: many files deleted on another device, put back from its button, and then over; over too
    // where the host tells of it no more, which it says; not where it only could not just now.
    said.length = 0;
    conditions.deletedElsewhere({ id: 'ab12', at: new Date(5000).toISOString(), count: 4, paths: ['a/1.md', 'a/2.md', 'a/3.md', 'a/4.md'], from: 'f00d', by: ['Bo', 'Cy'], where: { trash: true } });
    conditions.deletedElsewhere({ id: 'cd34', at: 'when', count: 3, paths: ['b.md', 'c.md', 'd.md'], from: 'f00d', by: [], where: { kept: '/kept' } });
    expect(said.splice(0)).toEqual([
      'core deleted/ab12 undefined undefined at 5000: Bo and Cy deleted 4 files | 1.md, 2.md, 3.md and 1 more. They are in the Trash on this computer. | putback',
      expect.stringMatching(/^core deleted\/cd34 undefined undefined at \d+: 3 files were deleted on another device \| b\.md, c\.md, d\.md\. Kuraa keeps them here for 30 days\. \| putback$/),
    ]);
    await answer!('deleted/ab12', 'putback');
    await expect(answer!('deleted/gone', 'putback')).rejects.toThrow('told of here any more');
    await expect(answer!('deleted/busy', 'putback')).rejects.toThrow('Not now');
    expect(answered).toEqual(['restore', 'back ab12']);
    expect(said).toEqual(['core deleted/ab12 withdrawn', 'core deleted/gone withdrawn']);
    stop();
    expect(answer).toBeNull();
  });

  it('holds many files deleted outside the app in the device’s list, and puts them back as its button is pressed (0821)', async () => {
    const base = mkdtempSync(join(tmpdir(), 'kuraa-conditions-'));
    temps.push(base);
    const app = join(base, 'app');
    const h = await startHub({
      defaultRoot: join(base, 'workspaces'), registry: join(app, 'workspaces.json'), settings: new SettingsStore(join(app, 'settings.json'), {}, app),
      you: { dir: join(base, 'you') },
      log: (m) => void logged.push(m),
      hosts: { timings: { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300, outsideCommitMs: 200 }, features: [], manifests: [] },
    });
    closing.push(() => h.close());
    const ws = (await h.hub.create('Notes')).id;
    const host = h.hub.hostOf(ws)!.host;
    const dir = host.dir;
    const call = (path: string, body: unknown) => fetch(`${h.url}${path}`, { method: 'POST', body: JSON.stringify(body), headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
    for (let i = 1; i <= 12; i++) expect((await call(`/w/${ws}/api/files`, { path: `chapter-${i}.md`, content: `# ${i}\n` })).status).toBe(201);
    await expect.poll(async () => (await host.git.list('HEAD', { recursive: true, mayFail: true })).filter((e) => e.path.startsWith('chapter-')).length, { timeout: 15_000 }).toBe(12);
    const held = () => h.hub.notifications!.current().find((n) => n.key === `core:${ws}:held`);
    for (let i = 1; i <= 11; i++) unlinkSync(join(dir, `chapter-${i}.md`));
    // Told to look, as its watcher tells it: said here, so that the test waits on no file events of the system's.
    const look = () => (host as unknown as { outsideFiles: { soon(path: string | null): void } }).outsideFiles.soon(null);
    look();
    await expect.poll(() => held()?.title, { timeout: 15_000 }).toBe('11 files deleted outside Kuraa');
    expect(held()?.body).toBe('chapter-1.md, chapter-10.md, chapter-11.md and 8 more. Others still have them, in case it was a mistake.');
    expect(held()).toMatchObject({ source: 'core', kind: 'needs', nature: 'condition', importance: 'urgent', about: { workspace: ws }, actions: [{ id: 'delete', label: 'Delete for everyone' }, { id: 'restore', label: 'Put them back' }] });
    // The button pressed, as the page presses it: answered by the workspace's host, and the question is over.
    const r = await call('/hub/api/notifications/act', { key: `core:${ws}:held`, action: 'restore' });
    expect(r.status).toBe(200);
    expect(((await r.json()) as { notifications: { key: string }[] }).notifications.map((n) => n.key)).not.toContain(`core:${ws}:held`);
    expect(existsSync(join(dir, 'chapter-3.md'))).toBe(true);
    expect(held()).toBeUndefined();
  });
});
