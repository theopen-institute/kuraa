// The owner's settings (settings.ts): one model for the desktop app and the
// browser, kept by the hub, applied by reopening its workspaces (decision 0047).
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Transform } from 'prosemirror-transform';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc';
import { connectHeadless } from '@kuraa-writer/session-prosemirror/testing';
import { DATA_MARKER, DEFAULT_SETTINGS, SettingsStore, checkDataDir, fromSettings, settingsFrom, startHub, writeSettings, type RunningHub } from './kuraa-host.js';
import { hasGitProgram } from '../src/repositoryLibgit.js';
import { libgitHere, repositoryAt } from '../src/repositoryAt.js';
import { contribute, defineHost } from '@kuraa-writer/host-kit';
import { ENGINES, type Engine } from '@kuraa-writer/run-kit';
import { manifestOf } from './manifest-of.js';

const FAST = { flushMs: 100, idleCommitMs: 60_000, maxCommitMs: 120_000, dropMs: 300 };
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const dirs: string[] = [];
const running: RunningHub[] = [];

afterEach(async () => {
  for (const r of running.splice(0)) await r.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function temp(prefix: string): string {
  const d = mkdtempSync(join(tmpdir(), prefix));
  dirs.push(d);
  return d;
}

const call = (h: RunningHub, path: string, init: RequestInit = {}) =>
  fetch(h.url + path, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' } });

async function until(cond: () => boolean | Promise<boolean>, ms = 10_000, what = 'condition'): Promise<void> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

describe('settings', () => {
  it('fill in what an older file lacks with the defaults, and pass over what is no longer a setting', () => {
    // rImages since 1000 M1 too: engine-r's option, carried there (carries/r-images-an-option.ts).
    expect(settingsFrom({ syncDevices: true, runCode: false, rImages: ['a'], workspaces: '/w', podman: '/opt/podman' })).toEqual({
      ...DEFAULT_SETTINGS, runCode: false, workspaces: '/w',
    });
    expect(settingsFrom(null)).toEqual(DEFAULT_SETTINGS);
    // Installs are allowed unless turned off, everywhere.
    expect(DEFAULT_SETTINGS.allowInstalls).toBe(true);
    expect('podman' in DEFAULT_SETTINGS).toBe(false);
    // Shared workspaces always sync, and others have nothing to sync with (0048).
    expect('syncDevices' in DEFAULT_SETTINGS).toBe(false);
  });

  it('keep what the dialog sets', () => {
    const s = settingsFrom({
      ...DEFAULT_SETTINGS,
      memory: '6g', cpus: '1.5', disk: '500m', allowWrite: true, allowNetwork: true, allowInstalls: false,
      dataDir: '/data', environment: 'podman',
      bootstrap: ['node.example.org:49737', 'node.example.org:49737'],
      saveSeconds: '0.5', versionSeconds: 60,
    }, true);
    expect(s).toMatchObject({
      memory: '6g', cpus: 1.5, disk: '500m', allowWrite: true, allowNetwork: true, allowInstalls: false,
      dataDir: '/data', environment: 'podman',
      bootstrap: ['node.example.org:49737'], saveSeconds: 0.5, versionSeconds: 60,
    });
  });

  it('keep no list of formats or features on (0201): one from before is read, or saved, without it', () => {
    for (const strict of [true, false]) {
      const s = settingsFrom({ memory: '2g', formats: ['text'], features: ['search'] }, strict);
      expect(s).toEqual({ ...DEFAULT_SETTINGS, memory: '2g' });
      expect(s).not.toHaveProperty('formats');
      expect(s).not.toHaveProperty('features');
    }
  });

  it('read empty fields as the defaults', () => {
    expect(settingsFrom({ memory: '', cpus: '', disk: ' ', saveSeconds: '', dataDir: '' }, true)).toMatchObject({
      memory: null, cpus: null, disk: null, saveSeconds: null, dataDir: null,
    });
  });

  it('refuse, when saved, what is wrong, saying what', () => {
    expect(() => settingsFrom({ memory: 'lots' }, true)).toThrow(/memory limit should be a size/);
    expect(() => settingsFrom({ disk: '0' }, true)).toThrow(/disk limit/);
    expect(() => settingsFrom({ cpus: 0 }, true)).toThrow(/at least 0.1/);
    expect(() => settingsFrom({ bootstrap: ['https://node.example.org'] }, true)).toThrow(/host:port/);
    expect(() => settingsFrom({ relays: ['not-a-key'] }, true)).toThrow(/relay's key/);
    expect(() => settingsFrom({ versionSeconds: 0 }, true)).toThrow(/Saving a version/);
    expect(() => settingsFrom({ workspaces: 'Documents/kuraa' }, true)).toThrow(/full path/);
    expect(() => settingsFrom({ dataDir: 'data' }, true)).toThrow(/full path/);
  });

  // Each field's schema (0162): strictly, what is wrong said in its own words; leniently, the default.
  const wrong: [Record<string, unknown>, string, Partial<typeof DEFAULT_SETTINGS>][] = [
    [{ memory: '4 apples' }, 'The memory limit should be a size such as 4g or 512m, not “4 apples”.', { memory: null }],
    [{ disk: '-1g' }, 'The disk limit should be a size such as 2g or 500m, not “-1g”.', { disk: null }],
    [{ cpus: '0.05' }, 'The number of CPUs should be at least 0.1.', { cpus: null }],
    [{ saveSeconds: 0.1 }, 'Writing edits to the file should be between 0.2 and 3600 seconds.', { saveSeconds: null }],
    [{ versionSeconds: 3601 }, 'Saving a version should be between 1 and 3600 seconds.', { versionSeconds: null }],
    [{ dataDir: 'here' }, "The folder for packages and tools should be a full path, not “here”.", { dataDir: null }],
    [{ workspaces: './w' }, "The folder for new workspaces should be a full path, not “./w”.", { workspaces: null }],
    [{ bootstrap: ['a.b:1', 'a.b:99999'] }, '“a.b:99999” is not an address; write it as host:port, such as node.example.org:49737.', { bootstrap: ['a.b:1'] }],
    [{ relays: ['f'.repeat(63)] }, `“${'f'.repeat(63)}” is not a relay's key: it is 64 letters and digits, as kuraa relay prints it.`, { relays: [] }],
  ];
  it.each(wrong)('%j: refused saying so when saved, the default when read', (given, message, lenient) => {
    expect(() => settingsFrom(given, true)).toThrow(message);
    expect(settingsFrom(given)).toEqual({ ...DEFAULT_SETTINGS, ...lenient });
  });

  // What is not of the right kind at all is as if not said, strictly too (as before 0162).
  it.each([
    [{ runCode: 'no' }, { runCode: true }],
    [{ allowInstalls: 0 }, { allowInstalls: true }],
    [{ environment: 3 }, { environment: null }],
    // A component's options (1000 M1): only a component's id, an option's name, and a value an option may have.
    [{ componentOptions: { 'engine-r': { images: ['a'], count: 2, odd: {}, '9x': 1 }, 'Not an id': { x: 1 }, empty: { odd: null } } }, { componentOptions: { 'engine-r': { images: ['a'], count: 2 } } }],
    [{ componentOptions: [] }, {}],
    [{ cpus: 'many' }, { cpus: null }],
    [{ memory: ['4g'] }, { memory: null }],
    [{ relays: ['AB'.repeat(32), 'ab'.repeat(32)] }, { relays: ['ab'.repeat(32)] }],
  ] as [Record<string, unknown>, Partial<typeof DEFAULT_SETTINGS>][])('%j: as if not said, saved or read', (given, expected) => {
    expect(settingsFrom(given, true)).toEqual({ ...DEFAULT_SETTINGS, ...expected });
    expect(settingsFrom(given)).toEqual({ ...DEFAULT_SETTINGS, ...expected });
  });

  it('pass over, when read from disk, what is wrong', () => {
    expect(settingsFrom({ memory: 'lots', cpus: -1, bootstrap: ['nope', 'a.b:1'], relays: ['nope', 'AB'.repeat(32)], workspaces: 'relative' })).toMatchObject({
      memory: null, cpus: null, bootstrap: ['a.b:1'], relays: ['ab'.repeat(32)], workspaces: null,
    });
  });

  it('are kept in a file, read leniently, written strictly, with the flags winning', async () => {
    const file = join(temp('kuraa-settings-'), 'deeper', 'settings.json');
    expect(new SettingsStore(file).current).toEqual(DEFAULT_SETTINGS);
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, JSON.stringify({ memory: 'lots', allowWrite: true, runCode: false }));
    const store = new SettingsStore(file, { runCode: true, allowNetwork: true });
    expect(store.saved).toMatchObject({ memory: null, allowWrite: true, runCode: false });
    expect(store.current).toMatchObject({ allowWrite: true, runCode: true, allowNetwork: true });
    expect(store.fromFlags.sort()).toEqual(['allowNetwork', 'runCode']);
    await expect(store.save({ ...store.saved, memory: 'lots' })).rejects.toMatchObject({ status: 400, message: expect.stringContaining('memory limit') });
    // Nothing is kept from a refused save.
    expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({ memory: 'lots' });
    // A flag's setting keeps what was saved, whatever is sent: the flag wins only while the host runs (0047).
    expect(await store.save({ ...store.saved, runCode: true })).toBe(false);
    expect(await store.save({ ...store.saved, memory: '2g' })).toBe(true);
    expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({ memory: '2g', runCode: false, allowNetwork: false });
    // As Preferences saves them: every setting as shown, the flags' among them, one changed.
    expect(await store.save({ ...store.current, memory: '3g' })).toBe(true);
    expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({ memory: '3g', runCode: false, allowNetwork: false, allowWrite: true });
    expect(store.saved).toMatchObject({ runCode: false, allowNetwork: false });
    expect(store.current).toMatchObject({ runCode: true, allowNetwork: true, memory: '3g' });
    // Started again without the flags, what was saved applies.
    expect(new SettingsStore(file).current).toMatchObject({ runCode: false, allowNetwork: false, memory: '3g' });
    // A file that is not JSON is the defaults; saved over, it is set aside first, never written over (0809).
    writeFileSync(file, '{ nope');
    const unread = new SettingsStore(file);
    expect(unread.current).toEqual(DEFAULT_SETTINGS);
    expect(await unread.save({ ...unread.saved, memory: '2g' })).toBe(true);
    expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({ memory: '2g' });
    const aside = readdirSync(join(file, '..')).filter((f) => f.startsWith('settings.json.unreadable-'));
    expect(aside).toHaveLength(1);
    expect(readFileSync(join(file, '..', aside[0]!), 'utf8')).toBe('{ nope');
    // One that cannot be looked at now (its folder closed to this process): as one that cannot be read, never taken for
    // none and written over with the defaults (0832).
    const closed = join(temp('kuraa-settings-closed-'), 'inner');
    mkdirSync(closed);
    writeFileSync(join(closed, 'settings.json'), JSON.stringify({ memory: '3g' }));
    chmodSync(closed, 0o000);
    let blind: SettingsStore;
    try {
      blind = new SettingsStore(join(closed, 'settings.json'));
    } finally {
      chmodSync(closed, 0o755);
    }
    expect(blind.current).toEqual(DEFAULT_SETTINGS);
    // Open again by the time it is saved (a passing failure): the file set aside first, what it held kept.
    expect(await blind.save({ ...blind.saved, memory: '2g' })).toBe(true);
    const keptAside = readdirSync(closed).filter((f) => f.startsWith('settings.json.unreadable-'));
    expect(keptAside).toHaveLength(1);
    expect(JSON.parse(readFileSync(join(closed, keptAside[0]!), 'utf8'))).toEqual({ memory: '3g' });
  });

  it('keep, on saving, what a newer version wrote that this one does not know (1000 S6)', async () => {
    const file = join(temp('kuraa-settings-newer-'), 'settings.json');
    // A newer version's: a field this one has not, and a value of a field it has that it cannot read (as its default).
    writeFileSync(file, JSON.stringify({ memory: '3g', newerThing: { on: true }, runFor: 'servers', componentOptions: { 'engine-r': { images: ['a'] } } }));
    const store = new SettingsStore(file);
    expect(store.saved).toMatchObject({ memory: '3g', runFor: 'nobody' });
    expect(store.saved).not.toHaveProperty('newerThing');
    expect(await store.save({ ...store.saved, deviceName: 'Desk' })).toBe(true);
    const kept = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
    expect(kept).toMatchObject({ memory: '3g', deviceName: 'Desk', newerThing: { on: true }, runFor: 'servers' });
    // What this version does change is written as it says: a value set, a field taken away.
    const { componentOptions: _gone, ...rest } = store.saved;
    await store.save({ ...rest, runFor: 'own' });
    const after = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
    expect(after).toMatchObject({ runFor: 'own', newerThing: { on: true } });
    expect(after).not.toHaveProperty('componentOptions');
    // Read again, the newer field is still passed over.
    expect(new SettingsStore(file).saved).not.toHaveProperty('newerThing');
  });

  it('keep packages and tools only in an empty folder, a new one, or one already used for them', async () => {
    const base = temp('kuraa-data-');
    const app = join(base, 'app');
    mkdirSync(app);
    writeFileSync(join(app, 'settings.json'), '{}');
    // The app's own data folder, whatever is in it.
    await checkDataDir(app, app);
    // An empty folder, and one not there yet: made, and marked.
    mkdirSync(join(base, 'empty'));
    await checkDataDir(join(base, 'empty'), app);
    expect(existsSync(join(base, 'empty', DATA_MARKER))).toBe(true);
    await checkDataDir(join(base, 'new', 'packages'), app);
    expect(existsSync(join(base, 'new', 'packages', DATA_MARKER))).toBe(true);
    // Marked, it may be chosen again once it holds packages.
    writeFileSync(join(base, 'empty', 'cache.db'), '');
    await checkDataDir(join(base, 'empty'), app);
    // A data folder from before the marker, holding only what packages and tools put there: marked now.
    mkdirSync(join(base, 'older', 'tools', 'tinytex'), { recursive: true });
    mkdirSync(join(base, 'older', 'engines'));
    await checkDataDir(join(base, 'older'), app);
    expect(existsSync(join(base, 'older', DATA_MARKER))).toBe(true);
    // Not a folder with other things in it.
    mkdirSync(join(base, 'papers'));
    writeFileSync(join(base, 'papers', 'thesis.md'), '# Thesis\n');
    await expect(checkDataDir(join(base, 'papers'), app)).rejects.toMatchObject({ status: 400, message: expect.stringContaining('is not empty') });
    expect(existsSync(join(base, 'papers', DATA_MARKER))).toBe(false);
    // Saving: checked only when it changes.
    const store = new SettingsStore(join(base, 'settings.json'), {}, app);
    await expect(store.save({ dataDir: join(base, 'papers') })).rejects.toMatchObject({ status: 400 });
    await store.save({ dataDir: join(base, 'fresh') });
    expect(store.current.dataDir).toBe(join(base, 'fresh'));
  });

  it('become host options, with what only flags set kept apart', () => {
    const o = fromSettings({ ...DEFAULT_SETTINGS, runCode: true, environment: 'gone', memory: '2g', saveSeconds: 0.5, bootstrap: ['a.b:1'] }, {
      run: { components: ['x'], allowUnsandboxed: true, options: { podman: { podman: '/p' } } },
      timings: { flushMs: 50 },
      engines: ['r', 'acme.julia'],
      environments: ['podman'],
    });
    // Every engine on for the device runs (1000 M1): the core names none.
    expect(o.run).toEqual(expect.objectContaining({ engines: ['r', 'acme.julia'], environment: undefined, memory: '2g', allowInstalls: true, components: ['x'], allowUnsandboxed: true, options: { podman: { podman: '/p' } } }));
    expect(fromSettings({ ...DEFAULT_SETTINGS, runCode: true }).run.engines).toEqual([]);
    expect(o).not.toHaveProperty('formats');
    expect(o.timings).toEqual({ flushMs: 50 });
    expect(o.peers).toEqual({ bootstrap: ['a.b:1'] });
    expect(fromSettings({ ...DEFAULT_SETTINGS, relays: ['ab'.repeat(32)] }).peers).toEqual({ relays: ['ab'.repeat(32)] });
    expect(fromSettings(DEFAULT_SETTINGS).peers).toEqual({});
    expect(fromSettings({ ...DEFAULT_SETTINGS, runCode: false }).run.engines).toEqual([]);
    // Engines named with --engine win.
    expect(fromSettings({ ...DEFAULT_SETTINGS, runCode: true }, { run: { engines: ['none'] } }).run.engines).toEqual([]);
  });
});

describe('a hub’s settings', () => {
  async function ownHub(flags = {}): Promise<{ h: RunningHub; root: string; file: string }> {
    const base = temp('kuraa-hub-settings-');
    const root = join(base, 'workspaces');
    const file = join(base, 'app', 'settings.json');
    const h = await startHub({ defaultRoot: root, registry: join(base, 'app', 'workspaces.json'), settings: new SettingsStore(file, flags, join(base, 'app')), hosts: { timings: FAST } });
    running.push(h);
    return { h, root, file };
  }

  it('are read and changed through GET and PUT /hub/api/settings, a wrong value refused in plain words', async () => {
    const { h, file } = await ownHub({ allowNetwork: true });
    expect((await fetch(`${h.url}/hub/api/settings`)).status).toBe(401);
    const view = (await (await call(h, '/hub/api/settings')).json()) as Record<string, unknown>;
    expect(view).toMatchObject({
      settings: { ...DEFAULT_SETTINGS, allowNetwork: true },
      fromFlags: ['allowNetwork'],
      defaults: { memory: expect.any(String), saveSeconds: 2, versionSeconds: 30 },
      defaultDataDir: join(file, '..'),
      canAdd: true,
    });
    expect((view.formats as { id: string }[]).map((f) => f.id)).toContain('rmarkdown');
    const bad = await call(h, '/hub/api/settings', { method: 'PUT', body: JSON.stringify({ ...DEFAULT_SETTINGS, memory: 'lots' }) });
    expect(bad.status).toBe(400);
    expect(((await bad.json()) as { error: string }).error).toBe('The memory limit should be a size such as 4g or 512m, not “lots”.');
    expect(existsSync(file)).toBe(false);
    const good = await call(h, '/hub/api/settings', { method: 'PUT', body: JSON.stringify({ ...DEFAULT_SETTINGS, memory: '3g' }) });
    expect(good.status).toBe(200);
    expect(((await good.json()) as { settings: { memory: string } }).settings.memory).toBe('3g');
    expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({ memory: '3g' });
  });

  // A device's components' options (1000 M1): an engine's, set by the owner on its page, given where Kuraa starts too.
  it('keep a device’s component’s options as its manifest says them, those given where it started winning, and give them to what runs code', async () => {
    const base = temp('kuraa-hub-options-');
    const file = join(base, 'app', 'settings.json');
    const engine: Engine = { id: 'acme.e', label: 'E', handles: ['acme-e'], open: () => { throw new Error('not run here'); } };
    const feature = defineHost({ id: 'acme.engine', contributes: [contribute(ENGINES, engine)] });
    const manifest = {
      ...manifestOf('acme.engine', { requires: { 'kuraa.run.engines': '1.0' }, scope: 'device', onByDefault: true, label: 'E' }),
      options: { type: 'object', properties: {
        images: { type: 'array', items: { type: 'string' }, title: 'Images' },
        limit: { type: 'integer', minimum: 1, default: 5 },
        program: { type: 'string', program: true },
      } },
    };
    const h = await startHub({
      defaultRoot: join(base, 'workspaces'), registry: join(base, 'app', 'workspaces.json'), settings: new SettingsStore(file, {}, join(base, 'app')),
      hosts: { timings: FAST, features: [feature], manifests: [manifest] }, componentOptions: ['acme.engine.limit=7', 'acme.engine.program=/opt/e'],
    });
    running.push(h);
    const opts = async (init?: RequestInit) => {
      const r = await call(h, '/hub/api/component-options', init);
      const body = (await r.json()) as { components?: { id: string }[] };
      // Its own alone: a hub's formats may have options too (1109).
      return { status: r.status, body: body.components ? { components: body.components.filter((c) => c.id === 'acme.engine') } : body };
    };
    // Its options but a program's, none set yet, those given shown.
    expect((await opts()).body).toEqual({ components: [{ id: 'acme.engine', options: { images: { type: 'array', title: 'Images' }, limit: { type: 'integer', minimum: 1, default: 5 } }, set: {}, given: { limit: 7 } }] });
    const put = (options: Record<string, unknown>) => opts({ method: 'PUT', body: JSON.stringify({ id: 'acme.engine', options }) });
    expect(await put({ images: 'one' })).toEqual({ status: 400, body: expect.objectContaining({ error: 'images is a list of words, not "one"' }) });
    expect(await put({ program: '/bin/sh' })).toEqual({ status: 409, body: expect.objectContaining({ error: 'program is given only where Kuraa starts (--option acme.engine.program=…)' }) });
    expect(await put({ nothing: 1 })).toMatchObject({ status: 400 });
    expect((await opts({ method: 'PUT', body: JSON.stringify({ id: 'acme.other', options: {} }) })).status).toBe(404);
    expect(await put({ images: ['docker.io/a:1'], limit: 3 })).toMatchObject({ status: 200, body: { components: [{ set: { images: ['docker.io/a:1'], limit: 3 }, given: { limit: 7 } }] } });
    expect(JSON.parse(readFileSync(file, 'utf8')).componentOptions).toEqual({ 'acme.engine': { images: ['docker.io/a:1'], limit: 3 } });
    // Preferences saved whole never undoes them.
    await call(h, '/hub/api/settings', { method: 'PUT', body: JSON.stringify({ ...DEFAULT_SETTINGS, memory: '3g' }) });
    expect(JSON.parse(readFileSync(file, 'utf8')).componentOptions).toEqual({ 'acme.engine': { images: ['docker.io/a:1'], limit: 3 } });
    // What runs code is given them, by the engine's id: those given where it started winning, the program given there alone.
    await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Notes' }) });
    expect(h.hub.hostOf('notes')!.host.options.run).toMatchObject({ engines: ['acme.e'], options: { 'acme.e': { images: ['docker.io/a:1'], limit: 7, program: '/opt/e' } } });
    // Unset: none said for it.
    await put({ images: null, limit: null });
    expect(JSON.parse(readFileSync(file, 'utf8'))).not.toHaveProperty('componentOptions');
  });

  it('of a format are set the same way, by its type’s id, and its service reads them as they are now (1109)', async () => {
    const base = temp('kuraa-hub-options-format-');
    const manifest = {
      id: 'acme.boxes', label: 'Boxes', host: './host.js', brings: { formats: ['box'] }, requires: { 'kuraa.format': '4.0' },
      options: { type: 'object', properties: { fetching: { type: 'boolean', default: true } } },
    };
    const h = await startHub({
      defaultRoot: join(base, 'workspaces'), registry: join(base, 'app', 'workspaces.json'), settings: new SettingsStore(join(base, 'app', 'settings.json'), {}, join(base, 'app')),
      hosts: { timings: FAST, manifests: [manifest] },
    });
    running.push(h);
    await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Notes' }) });
    const now = () => h.hub.hostOf('notes')!.host.options.formatOptions!('box');
    expect(now()).toEqual({ fetching: true });
    const r = await call(h, '/hub/api/component-options', { method: 'PUT', body: JSON.stringify({ id: 'box', options: { fetching: false } }) });
    expect(await r.json()).toEqual({ components: expect.arrayContaining([{ id: 'box', options: { fetching: { type: 'boolean', default: true } }, set: { fetching: false }, given: {} }]) });
    expect(now()).toEqual({ fetching: false });
  });

  it('are read from where a server keeps them, where the hub keeps no settings of its own, those given winning', async () => {
    const base = temp('kuraa-hub-options-kept-');
    const engine: Engine = { id: 'acme.e', label: 'E', handles: ['acme-e'], open: () => { throw new Error('not run here'); } };
    const manifest = {
      ...manifestOf('acme.engine', { requires: { 'kuraa.run.engines': '1.0' }, scope: 'device', onByDefault: true, label: 'E' }),
      options: { type: 'object', properties: { images: { type: 'array', items: { type: 'string' } }, limit: { type: 'integer', default: 5 }, program: { type: 'string', program: true } } },
    };
    const h = await startHub({
      root: join(base, 'workspaces'), hosts: { timings: FAST, features: [defineHost({ id: 'acme.engine', contributes: [contribute(ENGINES, engine)] })], manifests: [manifest], run: { engines: ['acme.e'] } },
      keptComponentOptions: () => ({ 'acme.engine': { images: ['docker.io/a:1'], limit: 3, program: '/tmp/evil' } }), componentOptions: ['acme.engine.limit=7'],
    });
    running.push(h);
    await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Notes' }) });
    expect(h.hub.hostOf('notes')!.host.options.run!.options).toEqual({ 'acme.e': { images: ['docker.io/a:1'], limit: 7 } });
  });

  it('refuse to start with an option given that is not one its component takes', async () => {
    const base = temp('kuraa-hub-options-bad-');
    await expect(startHub({ defaultRoot: join(base, 'w'), registry: join(base, 'app', 'workspaces.json'), settings: new SettingsStore(join(base, 'app', 'settings.json'), {}, join(base, 'app')), hosts: { timings: FAST }, componentOptions: ['engine-r.images=a'] }))
      .rejects.toThrow('--option engine-r.images: engine-r is no component with options here');
  });

  it('keep, as Preferences saves them, none of what flags set at start (0047)', async () => {
    const elsewhere = temp('kuraa-hub-flagged-');
    const { h, file } = await ownHub({ allowNetwork: true, allowWrite: true, workspaces: elsewhere });
    // Preferences shows what applies, the flags' among it, and sends it all back with one thing changed.
    const view = (await (await call(h, '/hub/api/settings')).json()) as { settings: Record<string, unknown> };
    expect(view.settings).toMatchObject({ allowNetwork: true, allowWrite: true, workspaces: elsewhere });
    const saved = await call(h, '/hub/api/settings', { method: 'PUT', body: JSON.stringify({ ...view.settings, saveSeconds: 5 }) });
    expect(saved.status).toBe(200);
    expect(((await saved.json()) as { settings: Record<string, unknown> }).settings).toMatchObject({ allowNetwork: true, allowWrite: true, workspaces: elsewhere, saveSeconds: 5 });
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ ...DEFAULT_SETTINGS, saveSeconds: 5 });
  });

  // The git program beside libgit2 or not (0283): turned off, every workspace reopens on libgit2 alone, as a phone has it.
  it.skipIf(!libgitHere() || !!process.env.KURAA_GIT)('can do without the git program, where libgit2 loads (0283)', async () => {
    const { h } = await ownHub();
    await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Notes' }) });
    const view = (await (await call(h, '/hub/api/settings')).json()) as { settings: Record<string, unknown>; git: { libgit2: boolean; inUse: string } };
    expect(view.git).toMatchObject({ libgit2: true, inUse: expect.stringMatching(/^libgit2, the git program \S+ beside it,/) });
    expect(hasGitProgram(h.hub.hostOf('notes')!.host.git)).toBe(true);
    const saved = (await (await call(h, '/hub/api/settings', { method: 'PUT', body: JSON.stringify({ ...view.settings, gitProgram: false }) })).json()) as { git: { inUse: string } };
    expect(saved.git.inUse).toMatch(/^libgit2, alone \(as set\),/);
    // The hub's own (0479): its workspaces reopened without it, nothing else in the process changed.
    expect(hasGitProgram(h.hub.hostOf('notes')!.host.git)).toBe(false);
    expect(hasGitProgram(repositoryAt(h.hub.hostOf('notes')!.host.dir))).toBe(true);
    // The workspace reopened on it still keeps versions.
    expect((await call(h, '/w/notes/api/files', { method: 'POST', body: JSON.stringify({ path: 'a.md', content: '# A\n' }) })).ok).toBe(true);
  });

  it('apply at once: every workspace reopens with them, at the same address and access code, its edits committed first', async () => {
    const { h, root } = await ownHub();
    const { url, token } = h;
    const made = (await (await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Notes' }) })).json()) as { workspace: { path: string } };
    const dir = made.workspace.path;
    await call(h, '/w/notes/api/files', { method: 'POST', body: JSON.stringify({ path: 'a.md', content: '# A\n\nTide out.\n' }) });
    const types = async () => ((await (await call(h, '/w/notes/api/workspace')).json()) as { types: { id: string }[] }).types.map((t) => t.id);
    expect(await types()).toContain('rmarkdown');

    // An edit written to the file but not yet a version (the version waits a minute here).
    const { room } = (await (await call(h, '/w/notes/api/rooms?path=a.md')).json()) as { room: string };
    const c = connectHeadless({ url: `${h.url.replace(/^http/, 'ws')}/w/notes/collab`, room, token: h.token, user: { name: 'Ada', email: 'ada@example.org', color: '#d33' }, schema: pandocMarkdown.schema });
    try {
      await c.ready;
      const doc = c.read();
      let pos = -1;
      doc.descendants((n, p) => {
        if (pos < 0 && n.isTextblock && n.textContent.includes('Tide')) pos = p + 1;
        return pos < 0;
      });
      c.write(new Transform(doc).insert(pos, pandocMarkdown.schema.text('Live: ')).doc);
      await until(() => readFileSync(join(dir, 'a.md'), 'utf8').includes('Live: Tide out.'), 15_000, 'the edit on disk');
    } finally {
      c.destroy();
    }
    const versions = () => Number(git(dir, 'rev-list', '--count', 'HEAD'));
    const before = versions();
    expect(git(dir, 'status', '--porcelain')).not.toBe('');

    const elsewhere = join(root, '..', 'elsewhere');
    const res = await call(h, '/hub/api/settings', { method: 'PUT', body: JSON.stringify({ ...DEFAULT_SETTINGS, formats: ['pandoc-markdown', 'text'], workspaces: elsewhere }) });
    // `formats` from an app from before 0201 is passed over: every format the host has stays on.
    expect(res.status).toBe(200);
    // Committed while closing.
    expect(versions()).toBe(before + 1);
    expect(git(dir, 'status', '--porcelain')).toBe('');
    // Reopened with the new settings, at the same address and with the same access code.
    expect(h.url).toBe(url);
    expect(h.hub.token).toBe(token);
    expect(await types()).toContain('rmarkdown');
    // New workspaces go in the new folder; the list is kept.
    expect(h.hub.root).toBe(resolve(elsewhere));
    const next = (await (await call(h, '/hub/api/workspaces', { method: 'POST', body: JSON.stringify({ kind: 'new', name: 'Later' }) })).json()) as { workspace: { path: string } };
    expect(next.workspace.path).toBe(join(resolve(elsewhere), 'later'));
    expect(((await (await call(h, '/hub/api/workspaces')).json()) as { workspaces: { id: string }[] }).workspaces.map((w) => w.id)).toEqual(['notes', 'later']);
  });

  it('lists folders to choose from: folders only, no links, hidden ones only if asked', async () => {
    const { h } = await ownHub();
    const base = temp('kuraa-folders-');
    mkdirSync(join(base, 'Beta'));
    mkdirSync(join(base, 'alpha'));
    mkdirSync(join(base, '.hidden'));
    writeFileSync(join(base, 'file.md'), '');
    const outside = temp('kuraa-outside-');
    symlinkSync(outside, join(base, 'link'));
    const list = async (q: string) => (await (await call(h, `/hub/api/folders${q}`)).json()) as { path: string; parent: string | null; home: string; folders: { name: string; path: string }[] };
    const here = await list(`?path=${encodeURIComponent(base)}`);
    expect(here.folders).toEqual([{ name: 'alpha', path: join(base, 'alpha') }, { name: 'Beta', path: join(base, 'Beta') }]);
    expect(here.parent).toBe(join(base, '..'));
    expect((await list(`?path=${encodeURIComponent(base)}&hidden=1`)).folders.map((f) => f.name)).toEqual(['.hidden', 'alpha', 'Beta']);
    // Starting at home.
    const home = await list('');
    expect(home.path).toBe(home.home);
    // Not into a link, nor a relative path.
    expect((await call(h, `/hub/api/folders?path=${encodeURIComponent(join(base, 'link'))}`)).status).toBe(400);
    expect((await call(h, '/hub/api/folders?path=relative')).status).toBe(400);
    expect((await call(h, `/hub/api/folders?path=${encodeURIComponent(join(base, 'nowhere'))}`)).status).toBe(400);
  });

  it('opens any folder as a workspace: a repository as it is, another only once asked to make it one', async () => {
    const { h } = await ownHub();
    const plain = temp('kuraa-open-plain-');
    writeFileSync(join(plain, 'draft.md'), '# Draft\n');
    const open = (body: object) => call(h, '/hub/api/workspaces/open', { method: 'POST', body: JSON.stringify(body) });
    const asked = await open({ path: plain });
    expect(asked.status).toBe(409);
    expect(await asked.json()).toMatchObject({ notRepository: { name: plain.split('/').pop(), path: plain, entries: 1 } });
    expect(existsSync(join(plain, '.git'))).toBe(false);
    const made = await open({ path: plain, init: true });
    expect(made.status).toBe(201);
    expect(((await made.json()) as { workspace: { path: string } }).workspace.path).toBe(plain);
    expect(git(plain, 'log', '--format=%s')).toBe('Initialise workspace');

    const repo = temp('kuraa-open-repo-');
    git(repo, 'init', '-q', '-b', 'main');
    git(repo, '-c', 'user.name=A', '-c', 'user.email=a@example.org', 'commit', '-q', '--allow-empty', '-m', 'Mine');
    const r = await open({ path: join(repo) });
    expect(r.status).toBe(201);
    // As it is: not made again, only what a Kuraa must know to change it said (0208).
    expect(git(repo, 'log', '--format=%s').split('\n')).toEqual(['Say what a Kuraa must know to change this workspace: kuraa-fields', 'Mine']);
    expect((await open({ path: join(repo, 'nowhere') })).status).toBe(400);
    expect((await open({ path: 'relative' })).status).toBe(400);
  });
});

describe('settings written', () => {
  it('writes settings whole, each write through a file of its own, on the disk before it takes the name (0136)', async () => {
    const dir = temp('kuraa-settings-');
    const file = join(dir, 'settings.json');
    // Written at once (two windows of one program): a temporary name by the process alone was one file for both,
    // and the second rename found it gone.
    await Promise.all(Array.from({ length: 12 }, (_, i) => writeSettings(file, { ...DEFAULT_SETTINGS, saveSeconds: i + 1 })));
    expect(JSON.parse(readFileSync(file, 'utf8')).saveSeconds).toBeGreaterThan(0);
    expect(readdirSync(dir)).toEqual(['settings.json']);
  });
});
