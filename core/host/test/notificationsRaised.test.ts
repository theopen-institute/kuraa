// A component's notifications in the device's list (1113 §1, §2): raised by its part as its workspace's, kept by the
// hub; its conditions over as the part closes (the component turned off, the workspace closed), its events kept across
// a restart; all of a workspace's gone with it. A kind its manifest does not declare is refused. And the list as the
// hub gives it to its person's pages, with what they make of each: seen, dismissed.
import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { contribute, defineHost, NOTICES, type NoticeEvent, type WorkspaceContext } from '@kuraa-writer/host-kit';
import type { Platform } from '@kuraa-writer/platform-kit';
import { SettingsStore, startHub, type RunningHub } from './kuraa-host.js';
import { manifestOf } from './manifest-of.js';

const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
const temps: string[] = [];
const closing: (() => Promise<unknown>)[] = [];
/** What the hub logged: said where the test failed. */
const logged: string[] = [];
afterEach(async ({ task }) => {
  if (task.result?.state === 'fail' && logged.length) console.log(`What the hub logged:\n${logged.slice(-80).join('\n')}`);
  logged.length = 0;
  for (const close of closing.splice(0)) await close().catch(() => undefined);
  for (const d of temps.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** Not the hub's own about the test's person, whose recovery key is on this device only (0949). */
const notRecovery = (key: string) => key !== 'core::recovery';

describe('a component’s notifications, kept by the hub (1113)', () => {
  it('are its workspace’s in the device’s list; its conditions over as its part closes, its events kept', async () => {
    const base = mkdtempSync(join(tmpdir(), 'kuraa-raised-'));
    temps.push(base);
    const app = join(base, 'app');
    mkdirSync(app, { recursive: true });
    const refused: string[] = [];
    let part: WorkspaceContext | null = null;
    // Raises as it opens: what is true (a condition), and what happened (an event) once.
    let published = false;
    /** What the hub told the notices' listeners was said: its tag and its words. */
    const heard: string[] = [];
    const sites = defineHost({
      id: 'sites',
      contributes: [contribute(NOTICES, { heard: (e) => void (e.kind === 'said' ? heard.push(`${e.notice.tag}|${e.notice.title}`) : e.kind === 'over' && heard.push(`over ${e.workspace}|${e.tag}`)) })],
      workspace: (ctx) => {
        part = ctx;
        ctx.notifications.raise({ key: 'unpublished', kind: 'sites', nature: 'condition', title: '2 pages not published', about: { path: 'index.md' } });
        if (!published) ctx.notifications.raise({ key: 'published/1', kind: 'sites.published', title: 'Published', at: Date.now() });
        published = true;
        try {
          ctx.notifications.raise({ key: 'x', kind: 'comments', title: 'Another’s kind', at: Date.now() });
        } catch (e) {
          refused.push((e as Error).message);
        }
        return {};
      },
    });
    const manifest = { ...manifestOf('sites', { scope: 'person', onByDefault: true, may: ['notify'], uses: { 'kuraa.notices': '1.1' } }), notices: { kinds: [{ id: 'sites', label: 'Pages not published' }, { id: 'sites.published', label: 'Pages published' }] } };
    const start = async (): Promise<RunningHub> => {
      const h = await startHub({
        defaultRoot: join(base, 'workspaces'), registry: join(app, 'workspaces.json'), settings: new SettingsStore(join(app, 'settings.json'), {}, app),
        you: { dir: join(base, 'you') },
        log: (m) => void logged.push(m),
        hosts: { timings: FAST, features: [sites], manifests: [manifest] },
      });
      closing.push(() => h.close());
      return h;
    };
    let h = await start();
    const keys = () => h.hub.notifications!.current().map((n) => n.key).filter(notRecovery);
    const here = async (on: boolean | null) => {
      const r = await fetch(`${h.url}/hub/api/person-here`, { method: 'PUT', body: JSON.stringify({ id: 'sites', on }), headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
      expect(r.status).toBe(200);
    };
    const ws = (await h.hub.create('Notes')).id;
    await expect.poll(keys).toEqual([`sites:${ws}:unpublished`, `sites:${ws}:published/1`]);
    expect(h.hub.notifications!.current().find((n) => notRecovery(n.key))).toMatchObject({ source: 'sites', kind: 'sites', nature: 'condition', importance: 'normal', about: { workspace: ws, path: 'index.md' }, title: '2 pages not published' });
    expect(refused).toEqual([expect.stringMatching(/^The feature sites says a notice of a kind its manifest does not declare \("comments"/)]);
    // Withdrawn by its key, as its fact ends; raised again, there again.
    part!.notifications.withdraw('unpublished');
    expect(keys()).toEqual([`sites:${ws}:published/1`]);
    part!.notifications.raise({ key: 'unpublished', kind: 'sites', nature: 'condition', title: '1 page not published' });
    expect(keys()).toEqual([`sites:${ws}:unpublished`, `sites:${ws}:published/1`]);
    // Turned off here: its part closes, and what it said was true is no longer said; what happened stays.
    const was = part!;
    await here(false);
    await expect.poll(keys).toEqual([`sites:${ws}:published/1`]);
    expect(() => was.notifications.raise({ key: 'late', kind: 'sites', title: 'After it closed', at: Date.now() })).toThrow();
    // On again: its part opens, and says what is true again.
    await here(null);
    await expect.poll(keys).toEqual([`sites:${ws}:unpublished`, `sites:${ws}:published/1`]);
    // Across a restart: the event from its file, the condition as its part says it again.
    await h.close();
    expect((JSON.parse(readFileSync(join(app, '.kuraa-notifications.json'), 'utf8')) as { events: { key: string }[] }).events.map((e) => e.key)).toEqual([`sites:${ws}:published/1`]);
    h = await start();
    await expect.poll(keys).toEqual([`sites:${ws}:unpublished`, `sites:${ws}:published/1`]);
    // As its person's pages ask for it: each with what they have made of it.
    const call = async (path: string, body?: unknown) => {
      const r = await fetch(`${h.url}${path}`, { ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }), headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
      return { status: r.status, said: ((await r.json()) as { notifications?: { key: string; unseen?: true; dismissed?: true }[] }).notifications?.filter((n) => notRecovery(n.key)).map((n) => [n.key, ...(n.unseen ? ['unseen'] : []), ...(n.dismissed ? ['dismissed'] : [])]) };
    };
    expect(await call('/hub/api/notifications')).toEqual({ status: 200, said: [[`sites:${ws}:unpublished`], [`sites:${ws}:published/1`, 'unseen']] });
    expect((await call('/hub/api/notifications/seen', { keys: [`sites:${ws}:published/1`] })).said).toEqual([[`sites:${ws}:unpublished`], [`sites:${ws}:published/1`]]);
    // A condition dismissed stays while it is true, and across its part closing and opening again (the component
    // turned off and on: it is the one that was true); an event dismissed is gone.
    expect((await call('/hub/api/notifications/dismiss', { key: `sites:${ws}:unpublished` })).said).toEqual([[`sites:${ws}:unpublished`, 'dismissed'], [`sites:${ws}:published/1`]]);
    expect((await call('/hub/api/notifications/dismiss', { key: `sites:${ws}:published/1` })).said).toEqual([[`sites:${ws}:unpublished`, 'dismissed']]);
    expect((await call('/hub/api/notifications/dismiss', { key: `sites:${ws}:published/1` })).status).toBe(404);
    await here(false);
    await expect.poll(keys).toEqual([]);
    await here(null);
    await expect.poll(async () => (await call('/hub/api/notifications')).said).toEqual([[`sites:${ws}:unpublished`, 'dismissed']]);
    expect((await call('/hub/api/notifications/seen', { keys: 'all' })).status).toBe(400);
    // A button of one pressed (1114 §3): its part told, by the key it raised it with; what it refuses said; a button
    // it has not, or one nobody answers, refused.
    const pressed: string[] = [];
    part!.notifications.onAction((key, action) => {
      if (action === 'no') throw new Error('Not while offline');
      pressed.push(`${key}:${action}`);
    });
    part!.notifications.raise({ key: 'held', kind: 'sites', nature: 'condition', importance: 'urgent', title: '3 pages held', actions: [{ id: 'publish', label: 'Publish' }, { id: 'no', label: 'No' }] });
    const act = async (key: string, action: string) => {
      const r = await fetch(`${h.url}/hub/api/notifications/act`, { method: 'POST', body: JSON.stringify({ key, action }), headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
      return [r.status, r.status === 200 ? '' : ((await r.json()) as { error: string }).error];
    };
    expect(await act(`sites:${ws}:held`, 'publish')).toEqual([200, '']);
    expect(pressed).toEqual(['held:publish']);
    expect(await act(`sites:${ws}:held`, 'no')).toEqual([422, 'Not while offline']);
    expect((await act(`sites:${ws}:held`, 'other'))[0]).toBe(404);
    expect((await act(`sites:${ws}:gone`, 'publish'))[0]).toBe(404);
    // What is new is told to the notices' listeners (0391), which say it by the system: once for each thing it is
    // about. Three events about one document raised together are one telling, the newest's words. A condition is told as
    // it becomes true, under its own key, not as it is said again; and what was told of it is over with it (1114 §3).
    // The last raised above told first: anything of what came before may have been, on a busy computer.
    await expect.poll(() => heard).toContain(`sites:${ws}:held|3 pages held`);
    heard.length = 0;
    const t = Date.now() - 1000;
    for (const [i, n] of [3, 1, 2].entries()) part!.notifications.raise({ key: `said/${i}`, kind: 'sites.published', title: `Published ${n}`, at: t + n, about: { path: 'index.md' } });
    part!.notifications.raise({ key: 'said/alone', kind: 'sites.published', title: 'Alone', at: t });
    await expect.poll(() => heard).toEqual([`sites:${ws}:index.md|Published 3`, `sites:${ws}:said/alone|Alone`]);
    heard.length = 0;
    part!.notifications.raise({ key: 'stuck', kind: 'sites', nature: 'condition', title: 'Publishing is stuck', about: { path: 'index.md' } });
    part!.notifications.raise({ key: 'stuck', kind: 'sites', nature: 'condition', title: 'Publishing is stuck', body: 'Still', about: { path: 'index.md' } });
    await expect.poll(() => heard).toEqual([`sites:${ws}:stuck|Publishing is stuck`]);
    part!.notifications.withdraw('stuck');
    await expect.poll(() => heard).toEqual([`sites:${ws}:stuck|Publishing is stuck`, `over ${ws}|sites:${ws}:stuck`]);
    for (const key of ['said/0', 'said/1', 'said/2', 'said/alone']) part!.notifications.withdraw(key);
    // The core's own (§5), of no workspace: raised as `core`, of a kind the core has; its button answered once
    // something of the core's listens, and by nobody before.
    const core = h.hub.coreNotifications(null);
    expect(() => core.raise({ key: 'asks', kind: 'sites', title: 'Not the core’s kind', at: Date.now() })).toThrow(/not the core’s/);
    core.raise({ key: 'asks', kind: 'update', title: 'Update ready', at: Date.now(), actions: [{ id: 'go', label: 'Restart to update' }] });
    expect((await act('core::asks', 'go'))[0]).toBe(409);
    const stop = core.onAction((key, action) => void pressed.push(`core ${key}:${action}`));
    expect((await act('core::asks', 'go'))[0]).toBe(200);
    expect(pressed.at(-1)).toBe('core asks:go');
    stop();
    core.withdraw('asks');
    expect(keys()).not.toContain('core::asks');
    part!.notifications.withdraw('held');
    // What its person made of them, for their other devices (§3): in their settings' store, this device's file,
    // sealed.
    core.raise({ key: 'update', kind: 'update', title: 'Update ready', at: Date.now() });
    expect((await call('/hub/api/notifications/dismiss', { key: 'core::update' })).status).toBe(200);
    const carried = () => {
      const dir = join(base, 'you', 'notifications');
      return existsSync(dir) ? readdirSync(dir).map((device) => (JSON.parse(readFileSync(join(dir, device, 'read.json'), 'utf8')) as { value: string }).value.slice(0, 3)) : [];
    };
    await expect.poll(carried, { timeout: 10_000 }).toEqual(['v2.']);
    // The workspace taken off this device: all that was raised in it goes with it.
    await h.hub.remove(ws);
    expect(keys()).toEqual([]);
    await h.hub.notifications!.flush();
    expect((JSON.parse(readFileSync(join(app, '.kuraa-notifications.json'), 'utf8')) as { events: unknown[] }).events).toEqual([]);
  });

  it('gives none of a kind its person turned off, and keeps no event of one (1114 §7)', async () => {
    const base = mkdtempSync(join(tmpdir(), 'kuraa-raised-'));
    temps.push(base);
    const app = join(base, 'app');
    mkdirSync(app, { recursive: true });
    let part: WorkspaceContext | null = null;
    const heard: NoticeEvent[] = [];
    const sites = defineHost({
      id: 'sites',
      contributes: [contribute(NOTICES, { heard: (e) => void heard.push(e) })],
      workspace: (ctx) => {
        part = ctx;
        ctx.notifications.raise({ key: 'unpublished', kind: 'sites', nature: 'condition', title: '2 pages not published' });
        ctx.notifications.raise({ key: 'published/1', kind: 'sites.published', title: 'Published', at: Date.now() });
        return {};
      },
    });
    const manifest = { ...manifestOf('sites', { scope: 'person', onByDefault: true, label: 'Sites', may: ['notify'], uses: { 'kuraa.notices': '1.1' } }), notices: { kinds: [{ id: 'sites', label: 'Pages not published' }, { id: 'sites.published', label: 'Pages published', off: true }] } };
    // The device's app, as far as the number on its icon goes (§7 of 1114's steps).
    const badges: number[] = [];
    const notify = { show: async () => false, allow: async () => false, badge: async (n: number) => void badges.push(n) };
    const platform = { get: (n: string) => (n === 'notify' ? notify : null), has: (n: string) => n === 'notify', offered: () => ['notify'] } as unknown as Platform;
    const h = await startHub({
      defaultRoot: join(base, 'workspaces'), registry: join(app, 'workspaces.json'), settings: new SettingsStore(join(app, 'settings.json'), {}, app),
      you: { dir: join(base, 'you') },
      log: (m) => void logged.push(m),
      platform,
      hosts: { timings: FAST, features: [sites], manifests: [manifest] },
    });
    closing.push(() => h.close());
    const ws = (await h.hub.create('Notes')).id;
    const ask = async (path: string) => (await (await fetch(`${h.url}${path}`, { headers: { authorization: `Bearer ${h.token}` } })).json()) as { notifications?: { key: string }[]; groups?: { name: string; kinds: { id: string }[] }[] };
    const given = async () => (await ask('/hub/api/notifications')).notifications!.map((n) => n.key).filter(notRecovery);
    const kept = () => h.hub.notifications!.current().map((n) => n.key).filter(notRecovery);
    /** The kinds as the person switches them: one of their settings. */
    const kinds = async (noticeKinds: Record<string, boolean>) => {
      await expect.poll(async () => (await fetch(`${h.url}/hub/api/you`, { method: 'PATCH', body: JSON.stringify({ change: { noticeKinds } }), headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } })).status, { timeout: 20_000 }).toBe(200);
    };
    // The event of a kind off until turned on: not kept. The condition: there.
    await expect.poll(kept).toEqual([`sites:${ws}:unpublished`]);
    expect(await given()).toEqual([`sites:${ws}:unpublished`]);
    // Its switches, for who draws them: the core's, then the component's under its name.
    expect((await ask('/hub/api/notifications/kinds')).groups!.map((g) => [g.name, ...g.kinds.map((k) => k.id)])).toEqual([['Kuraa', 'done', 'sync', 'update', 'deletions'], ['Sites', 'sites', 'sites.published']]);
    // The condition's kind turned off: not given while it is, though still true; given again once it is on.
    await kinds({ sites: false });
    expect(await given()).toEqual([]);
    expect(kept()).toEqual([`sites:${ws}:unpublished`]);
    await kinds({ sites: true, 'sites.published': true });
    expect(await given()).toEqual([`sites:${ws}:unpublished`]);
    // Notifications on this device (1114 §7), the device's: on unless turned off, by its owner; kept.
    const hereAt = async (on?: boolean) => {
      const r = await fetch(`${h.url}/hub/api/notifications/here`, { ...(on === undefined ? {} : { method: 'PUT', body: JSON.stringify({ on }) }), headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
      return [r.status, ((await r.json()) as { on?: boolean }).on];
    };
    expect(await hereAt()).toEqual([200, true]);
    expect(h.hub.notices.listening).toBe(true);
    expect(await hereAt(false)).toEqual([200, false]);
    expect(h.hub.notices.listening).toBe(false);
    // The list stays.
    expect(await given()).toEqual([`sites:${ws}:unpublished`]);
    expect(await hereAt(true)).toEqual([200, true]);
    // On again, an event of the kind is kept: what happened while it was off is not there.
    part!.notifications.raise({ key: 'published/2', kind: 'sites.published', title: 'Published again', at: Date.now() });
    await new Promise((r) => setTimeout(r, 50));
    expect(await given()).toEqual([`sites:${ws}:unpublished`, `sites:${ws}:published/2`]);
    // The number on the app's icon: the events not yet seen, said as it changes (none at first: one a run before
    // left is taken away); a condition is not counted. None once they are seen, and none while the device does not
    // interrupt its person.
    await expect.poll(() => badges).toEqual([0, 1]);
    part!.notifications.raise({ key: 'published/3', kind: 'sites.published', title: 'Published once more', at: Date.now() });
    await expect.poll(() => badges).toEqual([0, 1, 2]);
    expect(await hereAt(false)).toEqual([200, false]);
    await expect.poll(() => badges).toEqual([0, 1, 2, 0]);
    expect(await hereAt(true)).toEqual([200, true]);
    await expect.poll(() => badges).toEqual([0, 1, 2, 0, 2]);
    await fetch(`${h.url}/hub/api/notifications/seen`, { method: 'POST', body: JSON.stringify({ keys: [`sites:${ws}:published/2`, `sites:${ws}:published/3`] }), headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
    await expect.poll(() => badges).toEqual([0, 1, 2, 0, 2, 0]);
    // The kind turned off with events of it kept and not seen: they are none at once, and the number goes with them;
    // on again, none of them is back.
    part!.notifications.raise({ key: 'published/4', kind: 'sites.published', title: 'Published a fourth time', at: Date.now() });
    await expect.poll(() => badges).toEqual([0, 1, 2, 0, 2, 0, 1]);
    await kinds({ sites: true, 'sites.published': false });
    await expect.poll(kept).toEqual([`sites:${ws}:unpublished`]);
    await expect.poll(() => badges).toEqual([0, 1, 2, 0, 2, 0, 1, 0]);
    await kinds({ sites: true, 'sites.published': true });
    expect(await given()).toEqual([`sites:${ws}:unpublished`]);
    // A notice (0391), from a component and from the device's app (an update ready): said once through the list,
    // so told as everything new in it is, and not kept.
    const before = heard.length;
    part!.notice({ kind: 'sites.published', title: 'Said once', path: 'a.md' });
    await expect.poll(() => heard.length).toBe(before + 1);
    h.hub.notice({ kind: 'update', title: 'Kuraa 9 is ready', tag: 'update' });
    h.hub.notice({ kind: 'sites', title: 'Not the core’s to say' });
    await expect.poll(() => heard.slice(before).map((e) => (e.kind === 'said' ? [e.notice.title, e.notice.path ?? null, e.workspace] : e.kind))).toEqual([['Said once', 'a.md', ws], ['Kuraa 9 is ready', null, null]]);
    expect(logged.some((m) => m.includes('a notice was not said'))).toBe(true);
    // Two with no tag, said together, are two: both heard, each under a tag of its own, so that neither takes the
    // other's place. With one tag, whatever its words, the newer takes the older's; another tag is another.
    const saidSince = (from: number) => heard.slice(from).flatMap((e) => (e.kind === 'said' ? [e.notice] : []));
    const untagged = heard.length;
    part!.notice({ kind: 'sites.published', title: 'One' });
    part!.notice({ kind: 'sites.published', title: 'Two' });
    await expect.poll(() => saidSince(untagged).map((n) => n.title)).toEqual(['One', 'Two']);
    expect(new Set(saidSince(untagged).map((n) => n.tag)).size).toBe(2);
    const tagged = heard.length;
    for (const [title, tag] of [['Three', 'My site'], ['Four', 'My site'], ['Five', 'Другой сайт']] as const) part!.notice({ kind: 'sites.published', title, tag });
    await expect.poll(() => saidSince(tagged).map((n) => n.title)).toEqual(['Four', 'Five']);
    expect(await given()).toEqual([`sites:${ws}:unpublished`]);
  });
});
