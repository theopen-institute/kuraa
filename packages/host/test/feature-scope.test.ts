// Scope (0417 §10): where a feature is switched on, its manifest's `scope`. A workspace's in its .kuraa/features.json, as
// before; a person's and a device's not by any workspace (an entry there is not read, and the workspace's switch refuses
// them), their host parts held to what the scope allows (a device's none, a person's its part for the person alone),
// said as a component is loaded; how they stand with no workspace open, for the page to run them there too; and a
// device's switched on this device, kept by its hub, which its notices follow.
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineHost } from '@kuraa-writer/host-kit';
import { HostFeatures } from '../src/features.js';
import { loadComponents, manifestProblem, SettingsStore, startHost, startHub, type RunningHost, type RunningHub } from '../src/index.js';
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
    expect(manifestProblem({ id: 'acme.sepia', theme: './theme.json', requires: { 'kuraa.theme': '1.0' }, scope: 'device' }, null)).toMatch(/"scope", "category"\) but brings none/);
  });

  it('refuses a device’s feature with a host part, and a person’s with a workspace’s part, saying why', () => {
    const taps = defineHost({ id: 'taps', person: () => ({}) });
    expect(() => new HostFeatures({ log } as never, [taps], [manifestOf('taps', { scope: 'device' })])).toThrow(/the feature "taps": a device's feature \("scope": "device"\) has no host part/);
    const mine = defineHost({ id: 'mine', workspace: () => ({}), person: () => ({}) });
    expect(() => new HostFeatures({ log } as never, [mine], [manifestOf('mine', { scope: 'person' })])).toThrow(/a person's feature \("scope": "person"\) has no "workspace": .*its part for the person \("person"\) alone/);
    // Its part for the person alone is what a person's may have.
    expect(() => new HostFeatures({ log } as never, [defineHost({ id: 'mine', person: () => ({}) })], [manifestOf('mine', { scope: 'person' })])).not.toThrow();
  });

  it('refuses a component whose host half is not what its scope allows, as it is loaded (and so as check loads it)', async () => {
    const at = temp('kuraa-scope-component-');
    const cases = [['device', /a device's feature \("scope": "device"\) has no host part/], ['person', /a person's feature \("scope": "person"\) has no "workspace"/]] as const;
    for (const [scope, said] of cases) {
      const dir = join(at, scope);
      cpSync(join(import.meta.dirname, 'fixtures', 'acme-cloud'), dir, { recursive: true });
      const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { kuraa: Record<string, unknown> };
      pkg.kuraa.scope = scope;
      writeFileSync(join(dir, 'package.json'), JSON.stringify(pkg));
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
    const running: RunningHost = await startHost({ dir, timings: FAST, features: [], manifests: [pageOnly('taps', { scope: 'device', onByDefault: true }), pageOnly('theme', { scope: 'person' }), pageOnly('words', { onByDefault: true })] });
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
    expect(await json('/api/features/taps', { method: 'PATCH', body: JSON.stringify({ on: false }) })).toEqual({ status: 409, body: { error: 'taps is switched on for each device, in Settings › Host, not for a workspace' } });
    expect((await json('/api/features/theme', { method: 'PATCH', body: JSON.stringify({ on: false }) })).body.error).toBe('theme is switched on for each person, in Settings › Components, under For you, not for a workspace');
  });

  it('stands with no workspace open as the features and manifests say: on, but where it requires a workspace’s', () => {
    const scoped = HostFeatures.scoped([], [
      pageOnly('taps', { scope: 'device', onByDefault: true }),
      pageOnly('marks', { provides: { 'marks.notes': '1.0' } }),
      pageOnly('notes', { scope: 'person', requires: { 'marks.notes': '1.0' } }),
      pageOnly('theme', { scope: 'person' }),
    ], log);
    expect(scoped.map((s) => [s.id, s.scope, s.on])).toEqual([['taps', 'device', true], ['notes', 'person', false], ['theme', 'person', true]]);
    expect(scoped[1]!.requires).toContain('marks');
    expect(scoped[0]).toMatchObject({ onByDefault: true, mayChange: false, settings: {} });
  });
});

describe('a device’s features, switched on this device (0417 §10)', () => {
  it('are kept by the hub, apart from its other settings; said with no workspace open; its notices follow them', async () => {
    const base = temp('kuraa-scope-hub-');
    const app = join(base, 'app');
    const manifests = [pageOnly('notifications', { scope: 'device', onByDefault: true }), pageOnly('theme', { scope: 'person', onByDefault: true }), pageOnly('words', { onByDefault: true })];
    const h: RunningHub = await startHub({ defaultRoot: join(base, 'workspaces'), registry: join(app, 'workspaces.json'), settings: new SettingsStore(join(app, 'settings.json'), {}, app), hosts: { timings: FAST, features: [], manifests } });
    closing.push(() => h.close());
    const call = async (path: string, init: RequestInit = {}) => {
      const r = await fetch(`${h.url}${path}`, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });
      return { status: r.status, body: (await r.json()) as Record<string, unknown> };
    };
    // With no workspace open: the person's and the device's, as they stand.
    expect(((await call('/hub/api/features')).body.features as { id: string }[]).map((f) => f.id)).toEqual(['notifications', 'theme']);
    expect((await call('/hub/api/device-features')).body).toEqual({ features: {} });
    expect(h.hub.deviceFeatureOn('notifications')).toBe(true);
    // Off here: kept, and the hub's notices are off.
    expect((await call('/hub/api/device-features', { method: 'PUT', body: JSON.stringify({ id: 'notifications', on: false }) })).body).toEqual({ features: { notifications: false } });
    expect((JSON.parse(readFileSync(join(app, 'settings.json'), 'utf8')) as { deviceFeatures: unknown }).deviceFeatures).toEqual({ notifications: false });
    expect(h.hub.deviceFeatureOn('notifications')).toBe(false);
    expect(await h.hub.notices.say(null, { kind: 'update', title: 'Kuraa 9 is ready' })).toBe('off');
    // The rest of the settings, saved from the page, never undo it.
    const view = (await call('/hub/api/settings')).body as { settings: Record<string, unknown> };
    await call('/hub/api/settings', { method: 'PUT', body: JSON.stringify({ ...view.settings, deviceFeatures: {} }) });
    expect((await call('/hub/api/device-features')).body).toEqual({ features: { notifications: false } });
    // On again, its default: nothing said.
    expect((await call('/hub/api/device-features', { method: 'PUT', body: JSON.stringify({ id: 'notifications', on: true }) })).body).toEqual({ features: {} });
    // Only a device's, and one that is here.
    expect((await call('/hub/api/device-features', { method: 'PUT', body: JSON.stringify({ id: 'theme', on: false }) })).status).toBe(409);
    expect((await call('/hub/api/device-features', { method: 'PUT', body: JSON.stringify({ id: 'nothing', on: false }) })).status).toBe(404);
  });
});
