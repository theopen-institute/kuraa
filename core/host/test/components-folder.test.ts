// The Components folder (docs/decisions/0196-components-from-elsewhere.md, step 8): its components loaded as the hub
// starts, one that fails listed rather than stopping it; added from a folder by the owner, for every workspace at once;
// removed, in use until the hub starts again; none of them, nor those named, when started without components.
import { afterEach, describe, expect, it } from 'vitest';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { SettingsStore, startHub, type RunningHub } from './kuraa-host.js';

const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
const fixture = (name: string) => join(import.meta.dirname, 'fixtures', name);
const running: RunningHub[] = [];
const temps: string[] = [];

afterEach(async () => {
  await Promise.all(running.splice(0).map((h) => h.close()));
  for (const t of temps.splice(0)) rmSync(t, { recursive: true, force: true });
});

const call = (h: RunningHub, path: string, init: RequestInit = {}) =>
  fetch(`${h.url}${path}`, { ...init, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json', ...(init.headers ?? {}) } });

type Info = { id: string | null; label: string; version: string | null; author: string | null; homepage: string | null; brings: string[]; problem: string | null; from: string; removed?: boolean };
type View = { components: Info[]; componentsFolder: string | null; withoutComponents: boolean };

/** The owner's hub, its Components folder holding the components named. */
async function ownHub(inFolder: string[], o: { without?: boolean } = {}): Promise<{ h: RunningHub; folder: string; ws: string }> {
  const base = mkdtempSync(join(tmpdir(), 'kuraa-components-folder-'));
  temps.push(base);
  const app = join(base, 'app');
  const folder = join(app, 'components');
  mkdirSync(folder, { recursive: true });
  for (const name of inFolder) cpSync(fixture(name), join(folder, name), { recursive: true });
  const h = await startHub({
    defaultRoot: join(base, 'workspaces'),
    registry: join(app, 'workspaces.json'),
    settings: new SettingsStore(join(app, 'settings.json'), {}, app),
    componentsDir: folder,
    withoutComponents: o.without,
    hosts: { timings: FAST, features: [] },
  });
  running.push(h);
  const w = await h.hub.create('Notes');
  return { h, folder, ws: w.id };
}

const view = async (h: RunningHub) => (await (await call(h, '/hub/api/settings')).json()) as View;

describe('the Components folder', () => {
  it('loads its components as the hub starts, and lists one that fails rather than stopping', async () => {
    const { h, folder, ws } = await ownHub(['acme-cloud', 'acme-wrong']);
    const v = await view(h);
    expect(v.componentsFolder).toBe(folder);
    const cloud = v.components.find((c) => c.id === 'acme.cloud')!;
    expect(cloud).toMatchObject({ label: 'Cloud', version: '1.0.0', brings: ['feature'], problem: null, from: 'folder' });
    const wrong = v.components.find((c) => c.id === 'acme.wrong')!;
    expect(wrong.problem).toMatch(/brings ids that are not its publisher's: "search"/);
    // The one loaded is every workspace's; the one that failed brought nothing.
    const features = (await (await call(h, `/w/${ws}/api/features`)).json()) as { features: { id: string }[] };
    expect(features.features.map((f) => f.id)).toEqual(['acme.cloud']);
  });

  it('never takes an id of Kuraa’s own from a component added, whatever its package calls itself (security audit of 2026-12-20)', async () => {
    // A package that names itself one of Kuraa's (@kuraa-writer/…) with an id of Kuraa's own, and ids of another publisher's.
    const base = mkdtempSync(join(tmpdir(), 'kuraa-components-posing-'));
    temps.push(base);
    const posing = join(base, 'posing');
    cpSync(fixture('acme-cloud'), posing, { recursive: true });
    const cloud = JSON.parse(readFileSync(join(posing, 'package.json'), 'utf8')) as { kuraa: object };
    writeFileSync(join(posing, 'package.json'), JSON.stringify({ ...cloud, name: '@kuraa-writer/text-editor', version: '9.0.0', kuraa: { ...cloud.kuraa, id: 'text-editor' } }));
    const { h, folder } = await ownHub([]);
    const refused = await call(h, '/hub/api/components', { method: 'POST', body: JSON.stringify({ path: posing }) });
    expect(refused.status).toBe(400);
    expect(((await refused.json()) as { error: string }).error).toMatch(/its id "text-editor" is one of Kuraa's own, with no publisher/);
    expect(existsSync(join(folder, 'text-editor'))).toBe(false);
    // Put in the Components folder by hand, the hub started again: listed, with why, and nothing of it loaded.
    await h.close();
    running.splice(0);
    cpSync(posing, join(folder, 'posing'), { recursive: true });
    const app = dirname(folder);
    const h2 = await startHub({
      defaultRoot: join(dirname(app), 'workspaces'),
      registry: join(app, 'workspaces.json'),
      settings: new SettingsStore(join(app, 'settings.json'), {}, app),
      componentsDir: folder,
      hosts: { timings: FAST, features: [] },
    });
    running.push(h2);
    const listed = (await view(h2)).components.find((c) => c.id === 'text-editor');
    expect(listed?.problem).toMatch(/one of Kuraa's own, with no publisher/);
  });

  it('adds a component from a folder, for every workspace at once, and removes one, in use until the hub starts again', async () => {
    const { h, folder, ws } = await ownHub([]);
    expect((await view(h)).components).toEqual([]);
    // Not a component: refused, nothing copied.
    const refused = await call(h, '/hub/api/components', { method: 'POST', body: JSON.stringify({ path: fixture('acme-squatter') }) });
    expect(refused.status).toBe(400);
    expect(((await refused.json()) as { error: string }).error).toMatch(/one of Kuraa's own, with no publisher/);
    expect(existsSync(join(folder, 'search'))).toBe(false);
    // A theme, added: copied in, loaded, and the workspaces opened again with it.
    const added = await call(h, '/hub/api/components', { method: 'POST', body: JSON.stringify({ path: fixture('acme-sepia') }) });
    expect(added.status).toBe(200);
    expect(((await added.json()) as View).components.map((c) => [c.id, c.problem])).toEqual([['acme.sepia', null]]);
    expect(existsSync(join(folder, 'acme.sepia', 'theme.json'))).toBe(true);
    const themes = (await (await call(h, `/w/${ws}/api/themes`)).json()) as { themes: { id: string }[] };
    expect(themes.themes.map((t) => t.id)).toEqual(['acme.sepia']);
    // Added again: refused, saying so.
    expect((await call(h, '/hub/api/components', { method: 'POST', body: JSON.stringify({ path: fixture('acme-sepia') }) })).status).toBe(409);
    // Removed: its folder gone, said to be in use until the hub starts again.
    const removed = await call(h, '/hub/api/components/acme.sepia', { method: 'DELETE' });
    expect(((await removed.json()) as View).components).toEqual([expect.objectContaining({ id: 'acme.sepia', removed: true })]);
    expect(existsSync(join(folder, 'acme.sepia'))).toBe(false);
  });

  it('lists a component bringing an id one loaded has, and takes nothing of it: every workspace opens still', async () => {
    // acme.copy, after acme.cloud in the folder, brings a feature called as acme.cloud's is.
    const { h, folder, ws } = await ownHub(['acme-cloud']);
    await h.close();
    running.splice(running.indexOf(h), 1);
    const copy = join(folder, 'acme-copy');
    mkdirSync(copy);
    writeFileSync(join(copy, 'package.json'), JSON.stringify({ name: '@acme/copy', version: '1.0.0', type: 'module', kuraa: { id: 'acme.copy', host: './host.mjs', brings: { features: ['acme.cloud'] }, requires: { 'kuraa.host': '6.0' } } }));
    writeFileSync(join(copy, 'host.mjs'), "export default { id: 'acme.cloud', workspace: () => ({}) };\n");
    const again = await startHub({
      defaultRoot: join(folder, '..', '..', 'workspaces'), registry: join(folder, '..', 'workspaces.json'),
      settings: new SettingsStore(join(folder, '..', 'settings.json'), {}, join(folder, '..')), componentsDir: folder, hosts: { timings: FAST, features: [] },
    });
    running.push(again);
    const v = await view(again);
    expect(v.components.map((c) => [c.id, c.problem])).toEqual([['acme.cloud', null], ['acme.copy', expect.stringMatching(/brings the feature "acme\.cloud", which the component .*acme-cloud brings already/)]]);
    await again.hub.opened();
    const features = await call(again, `/w/${ws}/api/features`);
    expect(features.status).toBe(200);
    expect(((await features.json()) as { features: { id: string; label: string }[] }).features.map((f) => [f.id, f.label])).toEqual([['acme.cloud', 'Cloud']]);
  });

  it('refuses a component taken out but in use still, and one bringing an id in use, rather than open no workspace (0196)', async () => {
    const { h, ws } = await ownHub(['acme-cloud']);
    expect((await call(h, '/hub/api/components/acme.cloud', { method: 'DELETE' })).status).toBe(200);
    // Its next version, added from a folder: refused until the app starts again, as its Remove said.
    const next = await call(h, '/hub/api/components', { method: 'POST', body: JSON.stringify({ path: fixture('acme-cloud') }) });
    expect(next.status).toBe(409);
    expect(((await next.json()) as { error: string }).error).toMatch(/was removed but is still in use\. Restart Kuraa/);
    // Another, bringing its feature's id: refused, saying which, nothing kept.
    const base = mkdtempSync(join(tmpdir(), 'kuraa-components-clash-'));
    temps.push(base);
    writeFileSync(join(base, 'package.json'), JSON.stringify({ name: '@acme/other', version: '1.0.0', type: 'module', kuraa: { id: 'acme.other', host: './host.mjs', brings: { features: ['acme.cloud'] }, requires: { 'kuraa.host': '6.0' } } }));
    writeFileSync(join(base, 'host.mjs'), "export default { id: 'acme.cloud', workspace: () => ({}) };\n");
    const other = await call(h, '/hub/api/components', { method: 'POST', body: JSON.stringify({ path: base }) });
    expect(other.status).toBe(400);
    expect(((await other.json()) as { error: string }).error).toMatch(/brings the feature "acme\.cloud", which .* brings already/);
    // Every workspace open as it was.
    await h.hub.opened();
    expect((await call(h, `/w/${ws}/api/features`)).status).toBe(200);
  });

  it('refuses a component whose features no host could take, added or in the folder as it starts: every workspace opens still, and Remove takes it out at once (1000 K2)', async () => {
    const { h, folder, ws } = await ownHub(['acme-cloud']);
    const base = mkdtempSync(join(tmpdir(), 'kuraa-components-checked-'));
    temps.push(base);
    const pkg = (name: string, host: string, more: Record<string, unknown> = {}) => {
      const dir = join(base, name);
      mkdirSync(dir);
      writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: `@acme/${name}`, version: '1.0.0', type: 'module', kuraa: { id: `acme.${name}`, host: './host.mjs', brings: { features: [`acme.${name}`] }, requires: { 'kuraa.host': '6.0' }, ...more } }));
      writeFileSync(join(dir, 'host.mjs'), `export default ${host};\n`);
      return dir;
    };
    // Two requiring each other's points, and one with a member of the wrong type.
    const a = pkg('a', "{ id: 'acme.a', workspace: () => ({}) }", { requires: { 'kuraa.host': '6.0', 'acme.b.stuff': '1.0' }, provides: { 'acme.a.things': '1.0' } });
    const b = pkg('b', "{ id: 'acme.b', workspace: () => ({}) }", { requires: { 'kuraa.host': '6.0', 'acme.a.things': '1.0' }, provides: { 'acme.b.stuff': '1.0' } });
    const shaped = pkg('shaped', "{ id: 'acme.shaped', format: 'one', workspace: () => ({}) }");
    expect((await call(h, '/hub/api/components', { method: 'POST', body: JSON.stringify({ path: a }) })).status).toBe(200);
    const refused = await call(h, '/hub/api/components', { method: 'POST', body: JSON.stringify({ path: b }) });
    expect(refused.status).toBe(400);
    expect(((await refused.json()) as { error: string }).error).toMatch(/require each other, so none of them could ever be on/);
    expect(existsSync(join(folder, 'acme.b'))).toBe(false);
    await h.hub.opened();
    expect((await call(h, `/w/${ws}/api/features`)).status).toBe(200);
    // Put in the folder by hand, the hub started again: each listed with why, every workspace open with the rest.
    await h.close();
    running.splice(0);
    cpSync(b, join(folder, 'acme.b'), { recursive: true });
    cpSync(shaped, join(folder, 'acme.shaped'), { recursive: true });
    const app = dirname(folder);
    const again = await startHub({
      defaultRoot: join(dirname(app), 'workspaces'), registry: join(app, 'workspaces.json'), settings: new SettingsStore(join(app, 'settings.json'), {}, app),
      componentsDir: folder, hosts: { timings: FAST, features: [] },
    });
    running.push(again);
    const v = await view(again);
    expect(v.components.find((c) => c.id === 'acme.b')?.problem).toMatch(/acme\.(a|b) requires acme\.(a|b) requires acme\.(a|b)/);
    expect(v.components.find((c) => c.id === 'acme.shaped')?.problem).toMatch(/the feature "acme\.shaped": the format of what it keeps/);
    await again.hub.opened();
    const features = await call(again, `/w/${ws}/api/features`);
    expect(features.status).toBe(200);
    expect(((await features.json()) as { features: { id: string }[] }).features.map((f) => f.id).sort()).toEqual(['acme.a', 'acme.cloud']);
    // Removed: it brought nothing, so it is gone at once, nothing to restart for.
    const removed = (await (await call(again, '/hub/api/components/acme.shaped', { method: 'DELETE' })).json()) as View;
    expect(removed.components.map((c) => c.id)).not.toContain('acme.shaped');
    expect(existsSync(join(folder, 'acme.shaped'))).toBe(false);
  });

  it('loads a component an author is making again as its build changes, every workspace with it (step 11)', async () => {
    const base = mkdtempSync(join(tmpdir(), 'kuraa-components-dev-'));
    temps.push(base);
    const making = join(base, 'cloud');
    cpSync(fixture('acme-cloud'), making, { recursive: true });
    const h = await startHub({ defaultRoot: join(base, 'workspaces'), registry: join(base, 'app', 'workspaces.json'), componentsDev: [making], hosts: { timings: FAST, features: [] } });
    running.push(h);
    const ws = (await h.hub.create('Notes')).id;
    const by = { name: 'T', email: 't@example.org', color: '#000' };
    expect((await call(h, `/w/${ws}/api/features/acme.cloud`, { method: 'PATCH', body: JSON.stringify({ on: true, by }) })).status).toBe(200);
    const hello = async () => {
      const r = await call(h, `/w/${ws}/api/features/acme.cloud/hello`);
      return r.ok ? ((await r.json()) as { hello: string }).hello : `${r.status}`;
    };
    expect(await hello()).toBe('from a package');
    // Its build changes: loaded again, the workspace opened again with it, still on.
    writeFileSync(join(making, 'host.mjs'), readFileSync(join(making, 'host.mjs'), 'utf8').replace("'from a package'", "'from its next build'"));
    await expect.poll(hello, { timeout: 15_000, interval: 200 }).toBe('from its next build');
  });

  it('loads none of them when started without components from elsewhere', async () => {
    const { h, ws } = await ownHub(['acme-cloud'], { without: true });
    const v = await view(h);
    expect(v.withoutComponents).toBe(true);
    expect(v.components).toEqual([]);
    const features = (await (await call(h, `/w/${ws}/api/features`)).json()) as { features: { id: string }[] };
    expect(features.features).toEqual([]);
    // Nor may one be added meanwhile.
    expect((await call(h, '/hub/api/components', { method: 'POST', body: JSON.stringify({ path: fixture('acme-sepia') }) })).status).toBe(409);
  });
});
