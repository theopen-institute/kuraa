// Your components from a git repository or a zip file (docs/decisions/0925-your-components-from-a-git-repository-or-a-zip.md):
// added from a repository's branch, its source kept by the host; a newer commit found and offered, an older version or
// another id said and not offered; an update put beside the one in use and taking its place as the hub starts again;
// added from a zip file, in its one top folder or at its top; a zip file reaching outside its folder refused whole.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strToU8, zipSync } from 'fflate';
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
const post = (h: RunningHub, path: string, body: unknown = {}) => call(h, path, { method: 'POST', body: JSON.stringify(body) });

type Info = { id: string | null; version: string | null; problem: string | null; source?: { kind: string; url?: string; branch?: string; commit?: string; name?: string }; update?: { version?: string; problem?: string; commit: string } | null; checked?: number; updated?: string };
type View = { components: Info[] };

/** A git repository holding the sepia theme (its version as given) on main, in a folder of its own: its address. */
const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8', env: gitEnv() }).trim();
/** This process's environment without a GIT_DIR or GIT_WORK_TREE a hook or a bisect leaves, which would aim git elsewhere. */
function gitEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  delete env.GIT_DIR;
  delete env.GIT_WORK_TREE;
  delete env.GIT_INDEX_FILE;
  return env;
}
function sepiaRepository(base: string, o: { folder?: string } = {}): { dir: string; url: string; at: string } {
  const dir = join(base, 'sepia-repo');
  const at = o.folder ? join(dir, o.folder) : dir;
  mkdirSync(at, { recursive: true });
  cpSync(fixture('acme-sepia'), at, { recursive: true });
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, '-c', 'user.name=Author', '-c', 'user.email=a@example.org', 'add', '.');
  git(dir, '-c', 'user.name=Author', '-c', 'user.email=a@example.org', 'commit', '-q', '-m', 'Sepia 1.0.0');
  return { dir, url: `file://${dir}`, at };
}
/** The repository's component at another version (and id), committed. */
function release(r: { dir: string; at: string }, version: string, id = 'acme.sepia'): string {
  const file = join(r.at, 'package.json');
  const pkg = JSON.parse(readFileSync(file, 'utf8')) as { version: string; kuraa: { id: string } };
  pkg.version = version;
  pkg.kuraa.id = id;
  writeFileSync(file, JSON.stringify(pkg, null, 2));
  git(r.dir, '-c', 'user.name=Author', '-c', 'user.email=a@example.org', 'commit', '-q', '-am', `Sepia ${version}`);
  return git(r.dir, 'rev-parse', 'HEAD');
}

/** The owner's hub, with an empty Components folder (or the one given, as it starts again). */
async function ownHub(o: { base?: string } = {}): Promise<{ h: RunningHub; base: string; folder: string }> {
  const base = o.base ?? mkdtempSync(join(tmpdir(), 'kuraa-component-sources-'));
  if (!o.base) temps.push(base);
  const app = join(base, 'app');
  const folder = join(app, 'components');
  mkdirSync(folder, { recursive: true });
  const h = await startHub({
    defaultRoot: join(base, 'workspaces'), registry: join(app, 'workspaces.json'), settings: new SettingsStore(join(app, 'settings.json'), {}, app),
    componentsDir: folder, hosts: { timings: FAST, features: [] },
  });
  running.push(h);
  return { h, base, folder };
}
const view = async (h: RunningHub) => (await (await call(h, '/hub/api/settings')).json()) as View;
const sepia = (v: View) => v.components.find((c) => c.id === 'acme.sepia');

describe('a component from a git repository (0925)', () => {
  it('is added from its branch, its source kept; a newer version offered, put beside it, and in use as the hub starts again', async () => {
    const { h, base, folder } = await ownHub();
    const r = sepiaRepository(base);
    const added = await post(h, '/hub/api/components', { git: { url: r.url } });
    expect(added.status).toBe(200);
    const first = git(r.dir, 'rev-parse', 'HEAD');
    expect(sepia((await added.json()) as View)).toMatchObject({ version: '1.0.0', problem: null, source: { kind: 'git', url: r.url, branch: 'main', commit: first } });
    expect(existsSync(join(folder, 'acme.sepia', 'theme.json'))).toBe(true);
    expect(existsSync(join(folder, 'acme.sepia', '.git'))).toBe(false);
    // Nothing newer: none offered.
    expect(sepia((await (await post(h, '/hub/api/components/check', { force: true })).json()) as View)).toMatchObject({ update: null, checked: expect.any(Number) });
    // A newer version on the branch: offered, then put beside the one in use.
    const next = release(r, '1.1.0');
    expect(sepia((await (await post(h, '/hub/api/components/check', { force: true })).json()) as View)!.update).toEqual({ commit: next, version: '1.1.0' });
    const updated = await post(h, '/hub/api/components/acme.sepia/update');
    expect(updated.status).toBe(200);
    expect(sepia((await updated.json()) as View)).toMatchObject({ version: '1.0.0', updated: '1.1.0' });
    // The hub started again: the update in its place, its source at the new commit.
    await h.close();
    running.splice(running.indexOf(h), 1);
    const again = await ownHub({ base });
    expect(sepia(await view(again.h))).toMatchObject({ version: '1.1.0', problem: null, source: { kind: 'git', commit: next } });
    expect(existsSync(join(folder, '.updates', 'acme.sepia'))).toBe(false);
  });

  it('keeps a version chosen, older or newer, until its branch is followed again (1155)', async () => {
    const { h, base } = await ownHub();
    const r = sepiaRepository(base);
    git(r.dir, 'tag', 'v1.0.0');
    const first = git(r.dir, 'rev-parse', 'HEAD');
    release(r, '1.1.0');
    git(r.dir, '-c', 'user.name=Author', '-c', 'user.email=a@example.org', 'tag', '-a', 'v1.1.0', '-m', '1.1.0');
    // Added at a version: kept there, nothing newer offered, its repository's versions listed.
    const added = await post(h, '/hub/api/components', { git: { url: r.url, branch: 'v1.0.0' } });
    expect(added.status, await added.clone().text()).toBe(200);
    expect(sepia((await added.json()) as View)).toMatchObject({ version: '1.0.0', source: { branch: 'main', tag: 'v1.0.0', commit: first } });
    const checked = async () => sepia((await (await post(h, '/hub/api/components/check', { force: true })).json()) as View);
    expect(await checked()).toMatchObject({ update: null, versions: ['v1.1.0', 'v1.0.0'] });
    // Another chosen, taken as an update is; then the one in use again, which gives that up.
    const choose = async (version: string | null) => sepia((await (await post(h, '/hub/api/components/acme.sepia/update', { version })).json()) as View);
    expect(await choose('v1.1.0')).toMatchObject({ version: '1.0.0', updated: '1.1.0' });
    const back = await choose('v1.0.0');
    expect(back).toMatchObject({ source: { tag: 'v1.0.0' } });
    expect(back).not.toHaveProperty('updated');
    // Its branch followed again: the newest is taken.
    expect(await choose(null)).toMatchObject({ updated: '1.1.0' });
    expect((await post(h, '/hub/api/components/acme.sepia/update', { version: 'v9' })).status).toBe(400);
  });

  it('is told of in the notifications while it could be updated, looked for as the hub starts (1143)', async () => {
    const { h, base } = await ownHub();
    const r = sepiaRepository(base);
    await post(h, '/hub/api/components', { git: { url: r.url } });
    const said = (x: RunningHub) => x.hub.notifications!.current().filter((n) => n.id.startsWith('component-newer/')).map((n) => [n.id, n.title, n.body]);
    await post(h, '/hub/api/components/check', { force: true });
    expect(said(h)).toEqual([]);
    release(r, '1.1.0');
    await h.close();
    running.splice(running.indexOf(h), 1);
    const again = await ownHub({ base });
    await expect.poll(() => said(again.h)).toEqual([['component-newer/acme.sepia', '@acme/kuraa-sepia can be updated', 'Version 1.1.0 is out.']]);
    // Updated, it waits for Kuraa to start again: nothing more to do.
    await post(again.h, '/hub/api/components/acme.sepia/update');
    expect(said(again.h)).toEqual([]);
    await post(again.h, '/hub/api/components/check', { force: true });
    expect(said(again.h)).toEqual([]);
  });

  it('says, and does not offer, an older version or another component on the branch', async () => {
    const { h, base } = await ownHub();
    const r = sepiaRepository(base);
    release(r, '2.0.0');
    expect((await post(h, '/hub/api/components', { git: { url: r.url, branch: 'main' } })).status).toBe(200);
    release(r, '1.5.0');
    expect(sepia((await (await post(h, '/hub/api/components/check', { force: true })).json()) as View)!.update).toMatchObject({ problem: 'its newest commit is version 1.5.0, older than the 2.0.0 here' });
    release(r, '2.1.0', 'acme.other');
    expect(sepia((await (await post(h, '/hub/api/components/check', { force: true })).json()) as View)!.update).toMatchObject({ problem: 'its newest commit is another component, acme.other' });
    const refused = await post(h, '/hub/api/components/acme.sepia/update');
    expect(refused.status).toBe(400);
  });

  it('is added from a folder in the repository; a branch it lacks, or an address that is none, refused', async () => {
    const { h, base } = await ownHub();
    const r = sepiaRepository(base, { folder: 'packages/sepia' });
    const none = await post(h, '/hub/api/components', { git: { url: r.url } });
    expect(((await none.json()) as { error: string }).error).toMatch(/no component at its top/);
    expect(((await (await post(h, '/hub/api/components', { git: { url: r.url, branch: 'stable' } })).json()) as { error: string }).error).toMatch(/has no branch stable: it has main/);
    expect(((await (await post(h, '/hub/api/components', { git: { url: 'not an address' } })).json()) as { error: string }).error).toMatch(/is not a git repository’s address/);
    expect(((await (await post(h, '/hub/api/components', { git: { url: r.url, folder: '../x' } })).json()) as { error: string }).error).toMatch(/a path inside it/);
    const added = await post(h, '/hub/api/components', { git: { url: r.url, folder: 'packages/sepia' } });
    expect(added.status).toBe(200);
    expect(sepia((await added.json()) as View)).toMatchObject({ source: { kind: 'git', folder: 'packages/sepia' } });
  });
});

/** A zip file of the sepia theme, its files under `prefix` (and any more given), as base64. */
function sepiaZip(prefix: string, version = '1.0.0', more: Record<string, Uint8Array> = {}): string {
  const pkg = JSON.parse(readFileSync(join(fixture('acme-sepia'), 'package.json'), 'utf8')) as { version: string };
  pkg.version = version;
  const files = { [`${prefix}package.json`]: strToU8(JSON.stringify(pkg)), [`${prefix}theme.json`]: new Uint8Array(readFileSync(join(fixture('acme-sepia'), 'theme.json'))), ...more };
  return Buffer.from(zipSync(files)).toString('base64');
}

describe('a component from a zip file (0925)', () => {
  it('is added from its one top folder, kept as a zip file’s; updated by another of the same id, in use as the hub starts again', async () => {
    const { h, base } = await ownHub();
    const added = await post(h, '/hub/api/components', { zip: { name: 'sepia-main.zip', data: sepiaZip('sepia-main/', '1.0.0', { 'sepia-main/node_modules/x/index.js': strToU8('x') }) } });
    expect(added.status).toBe(200);
    expect(sepia((await added.json()) as View)).toMatchObject({ version: '1.0.0', source: { kind: 'zip', name: 'sepia-main.zip' } });
    // Another component's zip file, as this one's update: refused.
    const other = await post(h, '/hub/api/components', { zip: { name: 'x.zip', data: sepiaZip('') }, replace: 'acme.other' });
    expect(((await other.json()) as { error: string }).error).toMatch(/holds acme.sepia, not acme.other/);
    // Added again without saying it updates it: refused, pointing at updating it.
    expect(((await (await post(h, '/hub/api/components', { zip: { name: 'x.zip', data: sepiaZip('') } })).json()) as { error: string }).error).toMatch(/added already: update it from Your components/);
    const updated = await post(h, '/hub/api/components', { zip: { name: 'sepia-1.2.zip', data: sepiaZip('', '1.2.0') }, replace: 'acme.sepia' });
    expect(sepia((await updated.json()) as View)).toMatchObject({ version: '1.0.0', updated: '1.2.0' });
    await h.close();
    running.splice(running.indexOf(h), 1);
    const again = await ownHub({ base });
    expect(sepia(await view(again.h))).toMatchObject({ version: '1.2.0', source: { kind: 'zip', name: 'sepia-1.2.zip' } });
    expect(existsSync(join(again.folder, 'acme.sepia', 'node_modules'))).toBe(false);
  });

  it('refuses a zip file reaching outside its folder, or holding no component, leaving nothing', async () => {
    const { h, base, folder } = await ownHub();
    const out = await post(h, '/hub/api/components', { zip: { name: 'bad.zip', data: sepiaZip('', '1.0.0', { '../../escaped.txt': strToU8('x') }) } });
    expect(out.status).toBe(400);
    expect(((await out.json()) as { error: string }).error).toMatch(/holds a file outside its own folder/);
    expect(existsSync(join(base, 'escaped.txt'))).toBe(false);
    const empty = await post(h, '/hub/api/components', { zip: { name: 'empty.zip', data: Buffer.from(zipSync({ 'readme.txt': strToU8('hi') })).toString('base64') } });
    expect(((await empty.json()) as { error: string }).error).toMatch(/has no component in it/);
    expect((await view(h)).components).toEqual([]);
    expect(existsSync(join(folder, '.staging'))).toBe(true);
    expect(execFileSync('ls', ['-A', join(folder, '.staging')], { encoding: 'utf8' }).trim()).toBe('');
  });
});
