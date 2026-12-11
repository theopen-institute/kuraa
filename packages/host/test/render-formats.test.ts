// Formats renderers describe (docs/decisions/0196-components-from-elsewhere.md, step 9): beyond Kuraa's own four, a
// renderer's own, each with its name, its output's extension and media type: listed for a document, rendered to,
// and its output named and sent as described.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Renderer } from '@kuraa-writer/run-kit';
import { startHost, type RunningHost } from './kuraa-host.js';
import { codeFeature, withCode } from './code-features.js';
import { formatsOf } from '../src/renders.js';

const SLIDES = { id: 'acme.slides', label: 'Slides', extension: '.slides.html', mediaType: 'text/html; charset=utf-8' };

describe('formats described', () => {
  it('are Kuraa’s own first, as Kuraa names them, then each a renderer describes; one undescribed or wrongly, left out', () => {
    const formats = formatsOf([
      { formats: ['acme.slides', 'pdf', 'acme.vague', 'acme.bad', 'html'], describes: [SLIDES, { id: 'acme.bad', label: '', extension: 'x', mediaType: 'text' }, { id: 'pdf', label: 'Mine', extension: '.p', mediaType: 'a/b' }] },
      null,
    ]);
    expect(formats.map((f) => [f.id, f.label, f.extension])).toEqual([['html', 'HTML', '.html'], ['pdf', 'PDF', '.pdf'], ['acme.slides', 'Slides', '.slides.html']]);
  });
});

describe('a renderer’s own format, on a host', () => {
  let dir: string;
  let running: RunningHost;
  const renderer: Renderer = {
    id: 'acme-slides',
    label: 'Slides',
    extensions: ['.md'],
    formats: ['html', 'acme.slides'],
    describes: [SLIDES],
    async unavailable() { return null; },
    async render(ctx, req) {
      mkdirSync(join(ctx.scratch, 'out'), { recursive: true });
      writeFileSync(join(ctx.scratch, 'out', 'out.html'), req.format === 'acme.slides' ? '<section>Slide one</section>' : '<p>Page</p>');
      return { ok: true, output: 'out/out.html', message: 'Rendered.', log: '' };
    },
  };
  const api = (path: string, init: RequestInit = {}) =>
    fetch(running.url + path, { ...init, headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json' } });

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-render-formats-'));
    const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'pipe' });
    git('init', '-q', '-b', 'main');
    git('config', 'user.name', 'T');
    git('config', 'user.email', 't@example.org');
    writeFileSync(join(dir, 'talk.md'), '# Talk\n\nSlide one.\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'Initial');
    running = await startHost({ dir, ...withCode([codeFeature('acme-slides', { renderers: [renderer] })]), run: { engines: [] } });
  });
  afterEach(async () => {
    await running.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('is listed, rendered to, and its output named and sent as described', async () => {
    const info = (await (await api('/api/renders?path=talk.md')).json()) as { formats: string[]; described: { id: string; label: string }[] };
    expect(info.formats).toEqual(['html', 'acme.slides']);
    expect(info.described.map((d) => d.label)).toEqual(['HTML', 'Slides']);
    expect((await api('/api/renders', { method: 'POST', body: JSON.stringify({ path: 'talk.md', format: 'acme.slides' }) })).status).toBeLessThan(300);
    await expect.poll(async () => ((await (await api('/api/renders?path=talk.md')).json()) as { renders: { format: string; state: string }[] }).renders.find((r) => r.format === 'acme.slides')?.state, { timeout: 15_000 }).toBe('done');
    const file = await api('/api/renders/file?path=talk.md&format=acme.slides');
    expect(file.status).toBe(200);
    expect(await file.text()).toBe('<section>Slide one</section>');
    expect(file.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(file.headers.get('content-disposition')).toContain('filename=talk.slides.html');
    // HTML, so opened alone it may run nothing.
    expect(file.headers.get('content-security-policy')).toContain('sandbox');
  });

  it('refuses a format nothing renders the document to, and one that is not a format’s id', async () => {
    const none = await api('/api/renders', { method: 'POST', body: JSON.stringify({ path: 'talk.md', format: 'acme.other' }) });
    expect(none.status).toBe(422);
    expect(((await none.json()) as { message: string }).message).toMatch(/cannot be rendered to acme\.other/);
    expect((await api('/api/renders', { method: 'POST', body: JSON.stringify({ path: 'talk.md', format: '../etc' }) })).status).toBe(400);
  });
});
