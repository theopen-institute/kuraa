// Components named by package (docs/decisions/0196-components-from-elsewhere.md, step 3): a package's manifest read
// before anything of it runs, every kind it brings taken, ids from elsewhere their publisher's.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadComponents, manifestProblem, startHost, withComponents, type RunningHost } from '../src/index.js';
import { FEATURE_API_MINOR } from '@kuraa/feature-kit';

const fixture = (name: string) => join(import.meta.dirname, 'fixtures', name);
const ECHO = fixture('echo-engine.mjs');

describe('components named by package', () => {
  it('take every kind a package brings, by its manifest, in the order named', async () => {
    const loaded = await loadComponents([fixture('acme-both'), fixture('acme-cloud')]);
    expect(loaded.features.map((f) => f.id)).toEqual(['acme.both', 'acme.cloud']);
    expect(loaded.run).toHaveLength(1);
    expect((loaded.run[0] as { engines: { id: string }[] }).engines.map((e) => e.id)).toEqual(['acme.echo']);
  });

  it('take a module with no manifest as a run component, as before', async () => {
    const loaded = await loadComponents([ECHO]);
    expect(loaded).toEqual({ run: [ECHO], features: [], themes: [], styles: [] });
    // Nothing named by package: the options as they were.
    const o = { features: [], run: { components: [] } };
    expect(await withComponents(o)).toBe(o);
  });

  it('take a theme as data, checked, and refuse one that hides the app’s text or warnings (0196, step 4)', async () => {
    const loaded = await loadComponents([fixture('acme-sepia')]);
    expect(loaded.run).toEqual([]);
    expect(loaded.features).toEqual([]);
    expect(loaded.themes).toEqual([{ id: 'acme.sepia', theme: expect.objectContaining({ label: 'Sepia', light: expect.objectContaining({ bg: '#f4ecd8' }) }) }]);
    await expect(loadComponents([fixture('acme-unreadable')])).rejects.toThrow(/The component .*acme-unreadable: its theme: its light "warn" \(#fbfaf8\) is too close to "bg"/);
    // The same theme named twice: refused.
    await expect(loadComponents([fixture('acme-sepia'), fixture('acme-sepia')])).rejects.toThrow(/Two components are the theme "acme\.sepia"/);
  });

  it('take a style as text, named by its label, no larger than a style may be (0202, step 4)', async () => {
    const loaded = await loadComponents([fixture('acme-compact')]);
    expect(loaded.styles).toEqual([{ id: 'acme.compact', label: 'Compact', description: 'Tighter lines and square corners.', css: expect.stringContaining('--doc-leading: 1.35') }]);
    expect(loaded.themes).toEqual([]);
    await expect(loadComponents([fixture('acme-compact'), fixture('acme-compact')])).rejects.toThrow(/Two components are the style "acme\.compact"/);
    const pkg = mkdtempSync(join(tmpdir(), 'kuraa-style-'));
    try {
      writeFileSync(join(pkg, 'package.json'), JSON.stringify({ name: '@acme/huge', kuraa: { id: 'acme.huge', style: './style.css' } }));
      writeFileSync(join(pkg, 'style.css'), 'a{}'.repeat(200_000));
      await expect(loadComponents([pkg])).rejects.toThrow(/its style is larger than a style may be \(512 KB\)/);
      writeFileSync(join(pkg, 'style.css'), Buffer.from([0xff, 0xfe, 0x00]));
      await expect(loadComponents([pkg])).rejects.toThrow(/its style is not text/);
      // No label: known by its id.
      writeFileSync(join(pkg, 'style.css'), 'a { color: red }');
      expect((await loadComponents([pkg])).styles).toEqual([{ id: 'acme.huge', label: 'acme.huge', css: 'a { color: red }' }]);
    } finally {
      rmSync(pkg, { recursive: true, force: true });
    }
    expect(manifestProblem({ id: 'acme.compact', style: './style.css', label: '' }, null)).toMatch(/its "label" is its name for people/);
    expect(manifestProblem({ id: 'acme.compact', style: 3 }, null)).toMatch(/"style" is the path of a file/);
    expect(manifestProblem({ id: 'acme.compact', style: './s.css', contracts: { style: '1.0' } }, null)).toBeNull();
    expect(manifestProblem({ id: 'acme.compact', style: './s.css', contracts: { style: '1.1' } }, null)).toMatch(/it needs a newer Kuraa/);
  });

  it('read the fonts a theme brings beside it, each checked to be a WOFF2 font (0202, step 3)', async () => {
    const [fraktur] = (await loadComponents([fixture('acme-fraktur')])).themes;
    expect(fraktur!.theme.fontFiles).toEqual([{ family: 'Fraktur', file: 'fonts/KaTeX_Fraktur-Regular.woff2', weight: '400' }]);
    expect(fraktur!.fontBytes).toHaveLength(1);
    expect(new TextDecoder().decode(fraktur!.fontBytes![0]!.slice(0, 4))).toBe('wOF2');
    // One that is not a font, though named like one; one that is not there.
    const pkg = mkdtempSync(join(tmpdir(), 'kuraa-font-'));
    try {
      const theme = (file: string) => JSON.stringify({ label: 'Fake', fonts: { serif: 'Fake, serif' }, fontFiles: [{ family: 'Fake', file }] });
      writeFileSync(join(pkg, 'package.json'), JSON.stringify({ name: '@acme/fake', kuraa: { id: 'acme.fake', theme: './theme.json' } }));
      writeFileSync(join(pkg, 'fake.woff2'), '<svg onload="alert(1)"/>');
      writeFileSync(join(pkg, 'theme.json'), theme('fake.woff2'));
      await expect(loadComponents([pkg])).rejects.toThrow(/its theme's font fake\.woff2 is not a WOFF2 font/);
      writeFileSync(join(pkg, 'theme.json'), theme('gone.woff2'));
      await expect(loadComponents([pkg])).rejects.toThrow(/its theme's font gone\.woff2 could not be read/);
    } finally {
      rmSync(pkg, { recursive: true, force: true });
    }
  });

  it('refuse ids that are not the publisher’s, and a package from elsewhere taking one of Kuraa’s own', async () => {
    await expect(loadComponents([fixture('acme-wrong')])).rejects.toThrow(/\(acme\.wrong\) brings ids that are not its publisher's: "search" \(each is acme\.…\)/);
    // Refused before its module is loaded (which would throw "never loaded").
    await expect(loadComponents([fixture('acme-squatter')])).rejects.toThrow(/its id "search" is one of Kuraa's own, with no publisher/);
  });

  it('check a manifest before anything of it runs', () => {
    const ok = { id: 'acme.cloud', host: './host.js' };
    expect(manifestProblem(ok, '@acme/kuraa-cloud')).toBeNull();
    // Kuraa's own: a word, from a package published as @kuraa/….
    expect(manifestProblem({ id: 'search', host: './host.js' }, '@kuraa/search')).toBeNull();
    expect(manifestProblem({ id: 'search', host: './host.js' }, null)).toMatch(/one of Kuraa's own/);
    expect(manifestProblem('acme.cloud', null)).toMatch(/not an object/);
    expect(manifestProblem({ id: 'Acme.Cloud', host: './h.js' }, null)).toMatch(/its id/);
    expect(manifestProblem({ id: 'acme.cloud' }, null)).toMatch(/names nothing it brings/);
    expect(manifestProblem({ id: 'acme.cloud', host: 3 }, null)).toMatch(/"host" is the path of a file/);
    // A theme alone: no code at all (0196, step 4).
    expect(manifestProblem({ id: 'acme.sepia', theme: './theme.json', contracts: { theme: '1.0' } }, null)).toBeNull();
    // Written for sizes (0202, theme 1.1) or font files (1.2); one for a theme format still to come is refused.
    expect(manifestProblem({ id: 'acme.large', theme: './theme.json', contracts: { theme: '1.1' } }, null)).toBeNull();
    expect(manifestProblem({ id: 'acme.large', theme: './theme.json', contracts: { theme: '1.3' } }, null)).toMatch(/it needs a newer Kuraa/);
    // Contracts: the same major, a minor no newer than this host's.
    expect(manifestProblem({ ...ok, contracts: { feature: '2.0', run: '1.0' } }, null)).toBeNull();
    expect(manifestProblem({ ...ok, contracts: { feature: '2.99' } }, null)).toMatch(new RegExp(`written for version 2\\.99 of the feature API; this host speaks version 2\\.${FEATURE_API_MINOR}: it needs a newer Kuraa`));
    expect(manifestProblem({ ...ok, contracts: { feature: '3.0' } }, null)).toMatch(new RegExp(`version 3\\.0 of the feature API; this host speaks version 2\\.${FEATURE_API_MINOR}$`));
    expect(manifestProblem({ ...ok, contracts: { feature: '2' } }, null)).toMatch(/major\.minor/);
    expect(manifestProblem({ ...ok, contracts: { sandbox: '1.0' } }, null)).toMatch(/a contract this host does not have \("sandbox"/);
  });
});

describe('a feature from a package, on a host', () => {
  let dir: string;
  let running: RunningHost | undefined;
  afterEach(async () => {
    await running?.close();
    running = undefined;
    rmSync(dir, { recursive: true, force: true });
  });

  it('is offered as any feature is: turned on, its routes asked', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-packages-'));
    const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'pipe' });
    git('init', '-q', '-b', 'main');
    git('config', 'user.name', 'T');
    git('config', 'user.email', 't@example.org');
    writeFileSync(join(dir, 'notes.md'), '# Notes\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'Initial');
    running = await startHost({ dir, features: [], run: { engines: [], components: [fixture('acme-cloud')] } });
    const api = (path: string, init: RequestInit = {}) =>
      fetch(running!.url + path, { ...init, headers: { authorization: `Bearer ${running!.token}`, 'content-type': 'application/json' } });
    const status = (await (await api('/api/features')).json()) as { features: { id: string; label: string; on: boolean }[] };
    expect(status.features.map((f) => [f.id, f.label, f.on])).toEqual([['acme.cloud', 'Cloud', false]]);
    const by = { name: 'T', email: 't@example.org', color: '#000' };
    expect((await api('/api/features/acme.cloud', { method: 'PATCH', body: JSON.stringify({ on: true, by }) })).status).toBe(200);
    expect(await (await api('/api/features/acme.cloud/hello')).json()).toEqual({ hello: 'from a package' });
  });

  it('offers the themes of the components named, for everyone using it to choose from (0196, step 4)', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-packages-'));
    const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'pipe' });
    git('init', '-q', '-b', 'main');
    git('config', 'user.name', 'T');
    git('config', 'user.email', 't@example.org');
    writeFileSync(join(dir, 'notes.md'), '# Notes\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'Initial');
    running = await startHost({ dir, features: [], run: { engines: [], components: [fixture('acme-sepia'), fixture('acme-fraktur')] } });
    const get = (path: string) => fetch(`${running!.url}${path}`, { headers: { authorization: `Bearer ${running!.token}` } });
    const listed = (await (await get('/api/themes')).json()) as { themes: Record<string, unknown>[] };
    expect(listed.themes.map((t) => [t.id, (t.theme as { label: string }).label])).toEqual([['acme.sepia', 'Sepia'], ['acme.fraktur', 'Fraktur']]);
    // A theme's fonts (0202, step 3): not in the list, each asked for by its place.
    expect(listed.themes.every((t) => !('fontBytes' in t))).toBe(true);
    const font = await get('/api/themes/acme.fraktur/fonts/0');
    expect(font.status).toBe(200);
    expect(font.headers.get('content-type')).toBe('font/woff2');
    expect(new TextDecoder().decode(new Uint8Array(await font.arrayBuffer()).slice(0, 4))).toBe('wOF2');
    expect((await get('/api/themes/acme.fraktur/fonts/1')).status).toBe(404);
    expect((await get('/api/themes/acme.sepia/fonts/0')).status).toBe(404);
  });

  it('offers the styles of the components named, their CSS each asked for (0202, step 4)', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-packages-'));
    const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'pipe' });
    git('init', '-q', '-b', 'main');
    git('config', 'user.name', 'T');
    git('config', 'user.email', 't@example.org');
    writeFileSync(join(dir, 'notes.md'), '# Notes\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'Initial');
    running = await startHost({ dir, features: [], run: { engines: [], components: [fixture('acme-compact')] } });
    const get = (path: string) => fetch(`${running!.url}${path}`, { headers: { authorization: `Bearer ${running!.token}` } });
    expect(await (await get('/api/styles')).json()).toEqual({ styles: [{ id: 'acme.compact', label: 'Compact', description: 'Tighter lines and square corners.' }] });
    const css = await get('/api/styles/acme.compact');
    expect(css.headers.get('content-type')).toBe('text/css; charset=utf-8');
    expect(await css.text()).toContain('button { border-radius: 0; }');
    expect((await get('/api/styles/acme.other')).status).toBe(404);
  });
});
