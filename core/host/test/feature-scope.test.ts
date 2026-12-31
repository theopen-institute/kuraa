// Scope (0417 §10): where a feature is switched on, its manifest's `scope`. A workspace's in its .kuraa/features.json, as
// before; a person's and a device's not by any workspace (an entry's `on` there is not read, and the workspace's switch
// refuses them, though a person's keeps settings there, 0592), their host parts held to what the scope allows (a
// device's none, a person's nothing a workspace shares), said as a component is loaded; a manifest saying none read as a
// person's (0592); how they stand with no workspace open, for the page to run them there too; and a
// device's switched on this device, kept by its hub, which its notices follow; and a person's off for you kept off by a
// host serving you alone (1000 R7). A server's (1001) loaded by no host, so listed to no page.
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { z } from 'zod';
import { defineRoute, type PersonChoices } from '@kuraa-writer/feature-kit';
import { GIT_SITES, contribute, defineHost, NOTICES, route, servicePoint, type NoticeEvent } from '@kuraa-writer/host-kit';
import type { Platform, SearchIndexService } from '@kuraa-writer/platform-kit';
import { HostFeatures } from '../src/features.js';
import { loadComponents, manifestProblem, SettingsStore, startHost, startHub, type RunningHost, type RunningHub } from './kuraa-host.js';
import { manifestOf } from './manifest-of.js';

const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
const temps: string[] = [];
const closing: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  await Promise.all(closing.splice(0).map((c) => c()));
  for (const t of temps.splice(0)) rmSync(t, { recursive: true, force: true });
});
const temp = (prefix: string) => {
  const d = mkdtempSync(join(tmpdir(), prefix));
  temps.push(d);
  return d;
};
beforeAll(() => {
  process.env.KURAA_PERSON = join(mkdtempSync(join(tmpdir(), 'kuraa-scope-person-')), 'person.json');
});

/** A page half's manifest alone (0417 §4: a feature with no host part, known by it). */
const pageOnly = (id: string, o: { scope?: string; onByDefault?: boolean; requires?: Record<string, string>; provides?: Record<string, string> } = {}) => ({
  id,
  label: id,
  page: './page.js',
  brings: { features: [id] },
  requires: { 'kuraa.page': '6.0', ...o.requires },
  ...(o.provides ? { provides: o.provides } : {}),
  ...(o.scope ? { scope: o.scope } : {}),
  ...(o.onByDefault !== undefined ? { onByDefault: o.onByDefault } : {}),
});
const log = () => undefined;

describe('scope in the manifest (0417 §10)', () => {
  it('is a workspace, a person or a device, said only by a component that brings a feature', () => {
    expect(manifestProblem(pageOnly('acme.taps', { scope: 'device' }), null)).toBeNull();
    expect(manifestProblem(pageOnly('acme.mine', { scope: 'person' }), null)).toBeNull();
    expect(manifestProblem(pageOnly('acme.words', { scope: 'workspace' }), null)).toBeNull();
    expect(manifestProblem(pageOnly('acme.taps', { scope: 'phone' }), null)).toMatch(/its "scope" is where the feature it brings is switched on: "workspace", "person", "device"/);
    expect(manifestProblem({ id: 'acme.sepia', theme: './theme.json', requires: { 'kuraa.theme': '1.0' }, scope: 'device' }, null)).toMatch(/"scope", "category", "listedWith", "settingsTopic"\) but brings none/);
  });

  it('refuses a device’s feature with a host part, and a person’s with what a workspace shares, saying why', () => {
    const taps = defineHost({ id: 'taps', person: () => ({}) });
    expect(() => new HostFeatures({ log } as never, [taps], [manifestOf('taps', { scope: 'device' })])).toThrow(/the feature "taps": a device's feature \("scope": "device"\) has no host part/);
    const shared = defineHost({ id: 'mine', workspace: () => ({}), companions: ['.mine'] });
    expect(() => new HostFeatures({ log } as never, [shared], [manifestOf('mine', { scope: 'person' })])).toThrow(/a person's feature \("scope": "person"\) has no "companions": what everyone in a workspace shares is the workspace's/);
    // A part for the open workspace and one for the person are what a person's may have (0592).
    const mine = defineHost({ id: 'mine', workspace: () => ({}), person: () => ({}) });
    expect(() => new HostFeatures({ log } as never, [mine], [manifestOf('mine', { scope: 'person' })])).not.toThrow();
  });

  it('is a person’s where the manifest says none, but the workspace’s where its host half keeps what a workspace shares (0592)', () => {
    const reads = defineHost({ id: 'reads', workspace: () => ({}) });
    const keeps = defineHost({ id: 'keeps', workspace: () => ({}), companions: ['.keeps'] });
    const known = new HostFeatures({ log } as never, [reads, keeps], [manifestOf('reads', { scope: null }), manifestOf('keeps', { scope: null }), pageOnly('page')]);
    expect(['reads', 'keeps', 'page'].map((id) => known.scopeOf(id))).toEqual(['person', 'workspace', 'person']);
    // A host half given with no manifest at all, a test's, is a workspace's, as before.
    expect(new HostFeatures({ log } as never, [defineHost({ id: 'bare', workspace: () => ({}) })], []).scopeOf('bare')).toBe('workspace');
  });

  it('refuses a component whose host half is not what its scope allows, as it is loaded (and so as check loads it)', async () => {
    const at = temp('kuraa-scope-component-');
    const cases = [['device', /a device's feature \("scope": "device"\) has no host part/], ['person', /a person's feature \("scope": "person"\) has no "companions"/]] as const;
    for (const [scope, said] of cases) {
      const dir = join(at, scope);
      cpSync(join(import.meta.dirname, 'fixtures', 'acme-cloud'), dir, { recursive: true });
      const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { kuraa: Record<string, unknown> };
      pkg.kuraa.scope = scope;
      writeFileSync(join(dir, 'package.json'), JSON.stringify(pkg));
      // What a workspace shares: its companions.
      writeFileSync(join(dir, 'host.mjs'), "export default { id: 'acme.cloud', workspace: () => ({}), companions: ['.cloud'] };\n");
      const loaded = await loadComponents([dir], { tolerant: true, from: 'folder' });
      expect(loaded.components[0]!.problem).toMatch(said);
      expect(loaded.features).toEqual([]);
      await expect(loadComponents([dir])).rejects.toThrow(said);
    }
  });
});

describe('a person’s and a device’s feature for a workspace (0417 §10)', () => {
  it('is not the workspace’s: its entry in .kuraa/features.json not read, its switch refused, its settings none', async () => {
    const dir = temp('kuraa-scope-workspace-');
    const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' });
    git('init', '-q', '-b', 'main');
    git('config', 'user.name', 'Test Host');
    git('config', 'user.email', 'host@example.org');
    mkdirSync(join(dir, '.kuraa'));
    // Said off, with settings, as a workspace from before scope might.
    writeFileSync(join(dir, '.kuraa', 'features.json'), JSON.stringify({ taps: { on: false, strong: true }, theme: { on: false } }));
    git('add', '-A');
    git('commit', '-q', '-m', 'Initial');
    const running: RunningHost = await startHost({ dir, timings: FAST, features: [], manifests: [pageOnly('taps', { scope: 'device', onByDefault: true }), pageOnly('theme', { scope: 'person' }), pageOnly('words', { scope: 'workspace', onByDefault: true })] });
    closing.push(() => running.close());
    const json = async (path: string, init: RequestInit = {}) => {
      const r = await fetch(`${running.url}${path}`, { ...init, headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json' } });
      return { status: r.status, body: (await r.json()) as Record<string, unknown> };
    };
    type Status = { id: string; on: boolean; workspace: boolean; scope?: string; onByDefault?: boolean; settings: object };
    const features = (await json('/api/features')).body.features as Status[];
    expect(features.find((f) => f.id === 'taps')).toMatchObject({ on: true, workspace: true, scope: 'device', onByDefault: true, settings: {} });
    expect(features.find((f) => f.id === 'theme')).toMatchObject({ on: true, workspace: true, scope: 'person', settings: {} });
    // A workspace's says nothing of scope.
    expect(features.find((f) => f.id === 'words')!.scope).toBeUndefined();
    expect(await json('/api/features/taps', { method: 'PATCH', body: JSON.stringify({ on: false }) })).toEqual({ status: 409, body: { error: 'taps is switched on for each device, in Settings › Components, in the Device tab, not for a workspace' } });
    expect((await json('/api/features/theme', { method: 'PATCH', body: JSON.stringify({ on: false }) })).body.error).toBe('theme is switched on for each person, in Settings › Components, in the You tab, not for a workspace');
    // A person's has settings for the workspace all the same (0592: Running code's packages), never its switch: the
    // `on` a workspace from before wrote for it dropped as they are saved.
    const changed = await json('/api/features/theme', { method: 'PATCH', body: JSON.stringify({ settings: { packages: ['dplyr'] } }) });
    expect(changed.status).toBe(200);
    expect(changed.body).toMatchObject({ on: true, scope: 'person', settings: { packages: ['dplyr'] } });
    expect(JSON.parse(readFileSync(join(dir, '.kuraa', 'features.json'), 'utf8')).theme).toEqual({ packages: ['dplyr'] });
    // A device's has none.
    expect((await json('/api/features/taps', { method: 'PATCH', body: JSON.stringify({ settings: { strong: false } }) })).status).toBe(409);
  });

  it('stands with no workspace open as the features and manifests say: on, but where it requires a workspace’s', () => {
    const scoped = HostFeatures.scoped([], [
      pageOnly('taps', { scope: 'device', onByDefault: true }),
      pageOnly('marks', { scope: 'workspace', provides: { 'marks.notes': '1.0' } }),
      pageOnly('notes', { scope: 'person', requires: { 'marks.notes': '1.0' } }),
      pageOnly('theme', { scope: 'person' }),
    ], log);
    expect(scoped.map((s) => [s.id, s.scope, s.on])).toEqual([['taps', 'device', true], ['notes', 'person', false], ['theme', 'person', true]]);
    expect(scoped[1]!.requires).toContain('marks');
    expect(scoped[0]).toMatchObject({ onByDefault: true, mayChange: false, settings: {} });
  });

  it('is off with no workspace open where a person’s has a part for the workspace, with nothing to work on (0592)', () => {
    const cards = defineHost({ id: 'cards', workspace: () => ({}) });
    const yours = defineHost({ id: 'yours', person: () => ({}) });
    const scoped = HostFeatures.scoped([cards, yours], [manifestOf('cards', { scope: 'person', onByDefault: true }), manifestOf('yours', { scope: 'person', onByDefault: true }), pageOnly('find', { scope: 'person', onByDefault: true })], log);
    expect(scoped.map((s) => [s.id, s.on])).toEqual([['cards', false], ['yours', true], ['find', true]]);
  });

  it('is never a server’s (1001): a host given one, as the app’s own is given Kuraa’s, loads and lists none', () => {
    const relay = defineHost({ id: 'relay', server: () => ({}) });
    const manifest = { id: 'relay', host: './host.js', scope: 'server', brings: { features: ['relay'] }, requires: { 'kuraa.server': '1.0' }, onByDefault: true };
    const known = new HostFeatures({ log } as never, [relay], [manifest, pageOnly('theme', { scope: 'person' })]);
    expect(known.onForHost('relay')).toBe(false);
    expect(known.onForHost('theme')).toBe(true);
    expect(HostFeatures.scoped([relay], [manifest], log)).toEqual([]);
    // Its part for a server still checked as it is given: a server's with a part for a workspace refused.
    expect(() => new HostFeatures({ log } as never, [defineHost({ id: 'relay', server: () => ({}), workspace: () => ({}) })], [manifest])).toThrow(/a server's feature \("scope": "server"\) runs in the server's own process alone/);
  });
});

describe('a device’s features, switched on this device (0417 §10)', () => {
  it('are kept by the hub, apart from its other settings; said with no workspace open; its notices follow them', async () => {
    const base = temp('kuraa-scope-hub-');
    const app = join(base, 'app');
    // A device's feature listening to the hub's notices (0628), as System notifications does: its host half only contributes.
    const heard: NoticeEvent[] = [];
    const notifications = defineHost({ id: 'notifications', contributes: [contribute(NOTICES, { heard: (e) => void heard.push(e) })] });
    const manifests = [manifestOf('notifications', { scope: 'device', onByDefault: true, uses: { 'kuraa.notices': '1.0' }, may: ['notify'] }), pageOnly('theme', { scope: 'person', onByDefault: true }), pageOnly('words', { scope: 'workspace', onByDefault: true }), pageOnly('menus', { scope: 'device' })];
    const h: RunningHub = await startHub({ defaultRoot: join(base, 'workspaces'), registry: join(app, 'workspaces.json'), settings: new SettingsStore(join(app, 'settings.json'), {}, app), hosts: { timings: FAST, features: [notifications], manifests } });
    closing.push(() => h.close());
    const call = async (path: string, init: RequestInit = {}) => {
      const r = await fetch(`${h.url}${path}`, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
      return { status: r.status, body: (await r.json()) as Record<string, unknown> };
    };
    // With no workspace open: the person's and the device's, as they stand.
    expect(((await call('/hub/api/features')).body.features as { id: string }[]).map((f) => f.id)).toEqual(['notifications', 'theme', 'menus']);
    expect((await call('/hub/api/device-features')).body).toEqual({ features: {} });
    expect(h.hub.device.deviceFeatureOn('notifications')).toBe(true);
    // Said with no workspace open (an update ready, said by the app): told to it.
    h.hub.notice({ kind: 'update', title: 'Kuraa 9 is ready' });
    // Through the list, so under a key of its own there (1113), with its kind as the core declares it (1113 §4); one that is not the core's is not the app's to say.
    await expect.poll(() => heard).toEqual([{ kind: 'said', workspace: null, notice: { kind: 'update', title: 'Kuraa 9 is ready', tag: expect.stringMatching(/^core::said\/./) }, declared: { id: 'update', label: 'An update ready' } }]);
    h.hub.notice({ kind: 'comments', title: 'Not the app’s' });
    // Off here: kept, and the hub's notices told to it no more.
    expect((await call('/hub/api/device-features', { method: 'PUT', body: JSON.stringify({ id: 'notifications', on: false }) })).body).toEqual({ features: { notifications: false } });
    expect((JSON.parse(readFileSync(join(app, 'settings.json'), 'utf8')) as { deviceFeatures: unknown }).deviceFeatures).toEqual({ notifications: false });
    expect(h.hub.device.deviceFeatureOn('notifications')).toBe(false);
    expect(h.hub.notices.listening).toBe(false);
    await h.hub.notices.tell({ kind: 'said', workspace: null, notice: { kind: 'update', title: 'Kuraa 10 is ready' } });
    expect(heard).toHaveLength(1);
    // The rest of the settings, saved from the page, never undo it.
    const view = (await call('/hub/api/settings')).body as { settings: Record<string, unknown> };
    await call('/hub/api/settings', { method: 'PUT', body: JSON.stringify({ ...view.settings, deviceFeatures: {} }) });
    expect((await call('/hub/api/device-features')).body).toEqual({ features: { notifications: false } });
    // On again, its default: nothing said.
    expect((await call('/hub/api/device-features', { method: 'PUT', body: JSON.stringify({ id: 'notifications', on: true }) })).body).toEqual({ features: {} });
    // One whose manifest says no default (1017): off is kept, as the page may have it on at first.
    expect((await call('/hub/api/device-features', { method: 'PUT', body: JSON.stringify({ id: 'menus', on: false }) })).body).toEqual({ features: { menus: false } });
    // Only a device's, and one that is here.
    expect((await call('/hub/api/device-features', { method: 'PUT', body: JSON.stringify({ id: 'theme', on: false }) })).status).toBe(409);
    expect((await call('/hub/api/device-features', { method: 'PUT', body: JSON.stringify({ id: 'nothing', on: false }) })).status).toBe(404);
  });

  it('are every one on where the hub keeps no settings of its own, whatever their default (0874): a server has no switch', async () => {
    const base = temp('kuraa-scope-noswitch-');
    // Off by default, as Podman is; a hub with no settings store (a server's) has it on, as whoever runs it gave it.
    const quiet = defineHost({ id: 'quiet', contributes: [contribute(NOTICES, { heard: () => undefined })] });
    const manifests = [manifestOf('quiet', { scope: 'device', onByDefault: false, uses: { 'kuraa.notices': '1.0' }, may: ['notify'] })];
    const h: RunningHub = await startHub({ defaultRoot: join(base, 'workspaces'), registry: join(base, 'workspaces.json'), hosts: { timings: FAST, features: [quiet], manifests } });
    closing.push(() => h.close());
    expect(h.hub.device.deviceFeatureOn('quiet')).toBe(true);
    expect(h.hub.device.deviceFeatureOn('nothing')).toBe(false);
    // With a store, its default: off until switched.
    const app = join(base, 'app');
    mkdirSync(app, { recursive: true });
    const s: RunningHub = await startHub({ defaultRoot: join(base, 'workspaces2'), registry: join(app, 'workspaces.json'), settings: new SettingsStore(join(app, 'settings.json'), {}, app), hosts: { timings: FAST, features: [quiet], manifests } });
    closing.push(() => s.close());
    expect(s.hub.device.deviceFeatureOn('quiet')).toBe(false);
  });
});

describe('a person’s feature off for you, where the host serves you alone (1000 R7)', () => {
  const WHICH = defineRoute({ method: 'GET', path: 'which', reply: z.object({ part: z.string() }) });
  const MINE = defineRoute({ method: 'GET', path: 'mine', reply: z.object({ part: z.string() }) });

  it('runs nothing: its workspace part and its part for you not started, its routes refused, its contributions not listed; on again, started', async () => {
    const dir = temp('kuraa-scope-off-for-you-');
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
    const started: string[] = [];
    const closed: string[] = [];
    const mine = defineHost({
      id: 'mine',
      contributes: [contribute(GIT_SITES, { id: 'git', label: 'Mine' })],
      workspace: () => (started.push('workspace'), { routes: [route(WHICH, () => ({ part: 'workspace' }))], close: () => void closed.push('workspace') }),
      person: () => (started.push('person'), { routes: [route(MINE, () => ({ part: 'person' }))], close: () => void closed.push('person') }),
    });
    // Off for you, though on by its manifest: in this workspace, over your default (0657).
    let choices: PersonChoices = { person: {}, workspace: { mine: false } };
    const running = await startHost({
      dir, timings: FAST, managePerson: true, features: [mine], run: { engines: [], components: [] },
      manifests: [manifestOf('mine', { scope: 'person', onByDefault: true, requires: { 'kuraa.host.person': '1.0' }, uses: { 'kuraa.git-sites': '1.1' } })],
      personChoices: async () => choices,
    });
    closing.push(() => running.close());
    const ask = async (path: string) => {
      const r = await fetch(`${running.url}/api/features/mine/${path}`, { headers: { authorization: `Bearer ${running.token}` } });
      return { status: r.status, body: (await r.json()) as Record<string, unknown> };
    };
    // Its part for you runs by your default (no workspace's exception is its): on.
    await expect.poll(() => started).toEqual(['person']);
    expect(await ask('which')).toEqual({ status: 409, body: { error: 'mine is off for you' } });
    expect(running.host.features.gitSites()).toEqual([]);
    // The page is told it is on for the workspace, and lays your choices over it itself (chosenOn).
    const status = (await running.host.features.status()).find((f) => f.id === 'mine')!;
    expect(status.on).toBe(true);
    // Off by your default too: its part for you closed, and its route refused.
    choices = { person: { mine: false } };
    await running.host.personChoicesChanged();
    expect(closed).toEqual(['person']);
    expect((await ask('mine')).status).toBe(409);
    // On again: started, as on a workspace's switch.
    choices = { person: {} };
    await running.host.personChoicesChanged();
    await expect.poll(() => started).toEqual(['person', 'workspace', 'person']);
    expect(await ask('which')).toEqual({ status: 200, body: { part: 'workspace' } });
    expect(await ask('mine')).toEqual({ status: 200, body: { part: 'person' } });
    expect(running.host.features.gitSites().map((k) => k.key)).toEqual(['mine.git']);
  });

  it('keeps to this device’s exceptions, kept by the hub with its settings, and to your default where you have none here', async () => {
    const base = temp('kuraa-scope-here-');
    const app = join(base, 'app');
    mkdirSync(app, { recursive: true });
    const mine = defineHost({ id: 'mine', workspace: () => ({ routes: [route(WHICH, () => ({ part: 'workspace' }))] }) });
    const h: RunningHub = await startHub({
      defaultRoot: join(base, 'workspaces'), registry: join(app, 'workspaces.json'), settings: new SettingsStore(join(app, 'settings.json'), {}, app),
      you: { dir: join(base, 'you') },
      hosts: { timings: FAST, features: [mine], manifests: [manifestOf('mine', { scope: 'person', onByDefault: false })] },
    });
    closing.push(() => h.close());
    const call = async (path: string, init: RequestInit = {}) => {
      const r = await fetch(`${h.url}${path}`, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
      return { status: r.status, body: (await r.json()) as Record<string, unknown> };
    };
    const ws = (await h.hub.create('Notes')).id;
    // Off by its manifest, and never switched: off for you, its route refused.
    expect(await call(`/w/${ws}/api/features/mine/which`)).toEqual({ status: 409, body: { error: 'mine is off for you' } });
    // On on this device: kept by the hub, and running here.
    expect((await call('/hub/api/person-here', { method: 'PUT', body: JSON.stringify({ id: 'mine', on: true }) })).body).toEqual({ features: { mine: true } });
    expect((JSON.parse(readFileSync(join(app, 'settings.json'), 'utf8')) as { personHere: unknown }).personHere).toEqual({ mine: true });
    expect(await call(`/w/${ws}/api/features/mine/which`)).toEqual({ status: 200, body: { part: 'workspace' } });
    // The rest of the settings, saved from the page, never undo it.
    const view = (await call('/hub/api/settings')).body as { settings: Record<string, unknown> };
    await call('/hub/api/settings', { method: 'PUT', body: JSON.stringify({ ...view.settings, personHere: {} }) });
    expect((await call('/hub/api/person-here')).body).toEqual({ features: { mine: true } });
    // As elsewhere again: off.
    expect((await call('/hub/api/person-here', { method: 'PUT', body: JSON.stringify({ id: 'mine', on: null }) })).body).toEqual({ features: {} });
    expect((await call(`/w/${ws}/api/features/mine/which`)).status).toBe(409);
  });

  it('is given none of the device’s own services: the system’s search, models run by its app; on again, given', async () => {
    const base = temp('kuraa-scope-services-');
    const app = join(base, 'app');
    mkdirSync(app, { recursive: true });
    const put: unknown[] = [];
    const onnx = { open: async () => 1, run: async () => [], close: async () => undefined };
    const services: Record<string, unknown> = { onnx, searchIndex: { put: async (items: unknown) => void put.push(items), remove: async () => undefined, forget: async () => undefined, clear: async () => undefined } };
    const platform = { get: (n: string) => services[n] ?? null, has: (n: string) => n in services, offered: () => Object.keys(services) } as unknown as Platform;
    const h: RunningHub = await startHub({
      defaultRoot: join(base, 'workspaces'), registry: join(app, 'workspaces.json'), settings: new SettingsStore(join(app, 'settings.json'), {}, app),
      you: { dir: join(base, 'you') }, platform,
      hosts: { timings: FAST, features: [defineHost({ id: 'mine', person: () => ({}) })], manifests: [manifestOf('mine', { scope: 'person', onByDefault: true, requires: { 'kuraa.host.person': '1.0' } })] },
    });
    closing.push(() => h.close());
    await h.hub.create('Notes');
    const given = (name: string) => (h.hub as unknown as { services: { devicePlatform(name: string, feature: string): SearchIndexService | null } }).services.devicePlatform(name, 'mine');
    const here = (on: boolean | null) => fetch(`${h.url}/hub/api/person-here`, { method: 'PUT', headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ id: 'mine', on }) });
    const search = given('searchIndex')!;
    await search.put([]);
    expect(put).toHaveLength(1);
    expect(given('onnx')).toBe(onnx);
    // Off for you, on this device: none given, and what was given before takes nothing more.
    expect((await here(false)).status).toBe(200);
    expect(given('searchIndex')).toBeNull();
    expect(given('onnx')).toBeNull();
    await search.put([]);
    expect(put).toHaveLength(1);
    // On again.
    await here(null);
    expect(given('onnx')).toBe(onnx);
    await given('searchIndex')!.put([]);
    expect(put).toHaveLength(2);
  });

  it('is off in a workspace still opening as it is switched off', async () => {
    const base = temp('kuraa-scope-opening-');
    const app = join(base, 'app');
    mkdirSync(app, { recursive: true });
    const mine = defineHost({ id: 'mine', workspace: () => ({ routes: [route(WHICH, () => ({ part: 'workspace' }))] }) });
    const h: RunningHub = await startHub({
      defaultRoot: join(base, 'workspaces'), registry: join(app, 'workspaces.json'), settings: new SettingsStore(join(app, 'settings.json'), {}, app),
      you: { dir: join(base, 'you') },
      hosts: { timings: FAST, features: [mine], manifests: [manifestOf('mine', { scope: 'person', onByDefault: true })] },
    });
    closing.push(() => h.close());
    const here = (on: boolean | null) => fetch(`${h.url}/hub/api/person-here`, { method: 'PUT', headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ id: 'mine', on }) });
    // Switched while the workspace opens: as your settings are read for your parts, what you switched read already, the
    // workspace not yet among the hub's open ones.
    const hub = h.hub as unknown as { yoursSet(): Promise<unknown>; you: { o: { changed?: () => void } } };
    // Nothing else of yours said to change after (the workspace noted in your settings, say): that would have it read again.
    hub.you.o.changed = undefined;
    const read = hub.yoursSet.bind(hub);
    let switched = 0;
    hub.yoursSet = async () => {
      if (!switched) {
        switched = 1;
        switched = (await here(false)).status;
      }
      return read();
    };
    const ws = (await h.hub.create('Notes')).id;
    await expect.poll(() => switched).toBe(200);
    const status = async () => (await fetch(`${h.url}/w/${ws}/api/features/mine/which`, { headers: { authorization: `Bearer ${h.token}` } })).status;
    await expect.poll(status).toBe(409);
    // On again: running.
    await here(null);
    expect(await status()).toBe(200);
  });

  it('takes back what it gave the device once switched off (offForPerson): theirs alone, at the switch or as the hub next starts; not as the hub stops', async () => {
    const base = temp('kuraa-scope-take-back-');
    const app = join(base, 'app');
    mkdirSync(app, { recursive: true });
    const calls: unknown[][] = [];
    let fails = false;
    const said = (name: string) => async (...a: unknown[]) => {
      calls.push([name, ...a]);
      if (fails) throw new Error('busy');
    };
    const services: Record<string, unknown> = { onnx: {}, searchIndex: { put: said('put'), remove: said('remove'), forget: said('forget'), clear: said('clear') } };
    const platform = { get: (n: string) => services[n] ?? null, has: (n: string) => n in services, offered: () => Object.keys(services) } as unknown as Platform;
    const SEARCH = servicePoint<SearchIndexService>('platform.searchIndex', 1);
    const ran: string[] = [];
    const seen: unknown[] = [];
    const mine = defineHost({
      id: 'mine',
      person: () => (ran.push('on'), { close: () => void ran.push('closed') }),
      offForPerson: async (ctx) => {
        ran.push('off');
        const index = ctx.service(SEARCH)!;
        // Taking out alone: nothing given, and none of the rest.
        await index.put([{ workspace: 'w', path: 'a.md', title: 'A' }]);
        seen.push(ctx.service(servicePoint<object>('platform.onnx', 1)), ctx.service(servicePoint<object>('kuraa.workspaces', 1)), Object.keys(ctx).sort());
        await index.clear();
      },
    });
    const logs: string[] = [];
    const start = async (): Promise<RunningHub> => {
      const h = await startHub({
        defaultRoot: join(base, 'workspaces'), registry: join(app, 'workspaces.json'), settings: new SettingsStore(join(app, 'settings.json'), {}, app),
        you: { dir: join(base, 'you') }, platform,
        log: (m) => void logs.push(m),
        hosts: { timings: FAST, features: [mine], manifests: [manifestOf('mine', { scope: 'person', onByDefault: true, requires: { 'kuraa.host.person': '1.1' }, uses: { 'platform.searchIndex': '1.0', 'platform.onnx': '1.0', 'kuraa.workspaces': '1.0' } })] },
      });
      closing.push(() => h.close());
      return h;
    };
    const here = (h: RunningHub, on: boolean | null) => fetch(`${h.url}/hub/api/person-here`, { method: 'PUT', headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ id: 'mine', on }) });
    let h = await start();
    await h.hub.create('Notes');
    await expect.poll(() => ran).toEqual(['on']);
    // Stopped and started again, on: nothing taken out.
    await h.close();
    h = await start();
    await expect.poll(() => ran).toEqual(['on', 'closed', 'on']);
    expect(calls).toEqual([]);
    // Off: its part closed first, then what it gave taken out, its person's alone; it could not be this time.
    ran.length = 0;
    fails = true;
    await here(h, false);
    await expect.poll(() => logs.filter((m) => m.includes('busy'))).toHaveLength(1);
    expect(ran).toEqual(['closed', 'off']);
    expect(calls).toEqual([['clear', 'first']]);
    expect(seen).toEqual([null, null, ['id', 'kept', 'log', 'service']]);
    // Tried again as the hub next starts.
    fails = false;
    calls.length = ran.length = 0;
    await h.close();
    expect(ran).toEqual([]);
    h = await start();
    await expect.poll(() => calls).toEqual([['clear', 'first']]);
    expect(ran).toEqual(['off']);
    // On again: its part started, nothing more taken out.
    await here(h, null);
    await expect.poll(() => ran).toEqual(['off', 'on']);
    expect(calls).toHaveLength(1);
  });

  it('is every one on where the host serves no one person (a server’s own)', async () => {
    const dir = temp('kuraa-scope-no-one-');
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
    const mine = defineHost({ id: 'mine', workspace: () => ({ routes: [route(WHICH, () => ({ part: 'workspace' }))] }) });
    const running = await startHost({ dir, timings: FAST, features: [mine], manifests: [manifestOf('mine', { scope: 'person', onByDefault: false })] });
    closing.push(() => running.close());
    const r = await fetch(`${running.url}/api/features/mine/which`, { headers: { authorization: `Bearer ${running.token}` } });
    expect(await r.json()).toEqual({ part: 'workspace' });
  });
});
