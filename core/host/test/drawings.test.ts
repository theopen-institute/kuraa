// Blocks drawn by block renderers (0196, step 12): a page sends what it drew, the host checks it again and keeps it,
// and a render puts it in place of its block (HTML, Word, PDF, EPUB, with pandoc.wasm); a block of a language drawn
// here that has no drawing since it last changed is its text, the render saying so.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { pandocWasm, typstParts } from '@kuraa-writer/render-pandoc';
import { startHost, type RunningHost } from './kuraa-host.js';
import type { RenderInfo, RenderState } from '../src/renders.js';
import { PANDOC, withCode } from './code-features.js';

const ID = 'kd-tide';
const DRAWING = `<svg xmlns="http://www.w3.org/2000/svg" id="${ID}" viewBox="0 0 40 20" width="40" height="20"><style>#${ID} rect{fill:#3b6ea8}</style><rect width="40" height="20"/><text x="4" y="14">Tide</text></svg>`;
const ADA = { name: 'Ada', email: 'ada@example.org', color: '#123456' };

describe.skipIf(!pandocWasm())('blocks drawn, in renders', () => {
  let dir: string;
  let running: RunningHost;
  const api = (path: string, init: RequestInit = {}) =>
    fetch(running.url + path, { ...init, headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json' } });
  const keep = (b: Record<string, unknown>) => api('/api/drawings', { method: 'POST', body: JSON.stringify({ language: 'mermaid', text: 'graph TD\n  A-->B', renderer: 'mermaid', version: '12.4.0', svg: DRAWING, ...b }) });

  async function render(path: string, format = 'html'): Promise<RenderState> {
    const res = await api('/api/renders', { method: 'POST', body: JSON.stringify({ path, format, by: ADA }) });
    const state = (await res.json()) as RenderState;
    if (res.status !== 202) return state;
    for (let i = 0; i < 500; i++) {
      const info = (await (await api(`/api/renders?path=${encodeURIComponent(path)}`)).json()) as RenderInfo;
      const r = info.renders.find((x) => x.format === format);
      if (r && r.state !== 'rendering') return r;
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error('render did not finish');
  }
  const output = async (path: string, format: string) => Buffer.from(await (await api(`/api/renders/file?path=${encodeURIComponent(path)}&format=${format}`)).arrayBuffer());

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-drawings-'));
    const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'pipe' });
    git('init', '-q', '-b', 'main');
    git('config', 'user.name', 'T');
    git('config', 'user.email', 't@example.org');
    writeFileSync(join(dir, 'tide.md'), '# Tide\n\n```mermaid\ngraph TD\n  A-->B\n```\n\nBetween.\n\n```{mermaid}\ngraph TD\n  A-->B\n```\n\n```mermaid\ngraph TD\n  A-->C\n```\n\n```python\ngraph TD\n  A-->B\n```\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'Initial');
    running = await startHost({ dir, ...withCode([PANDOC]), run: { engines: [] } });
  });
  afterEach(async () => {
    await running.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('a document included is put in, and a Quarto document is exported with its code shown (1158)', async () => {
    writeFileSync(join(dir, 'whole.qmd'), '# Whole\n\n{{< include tide.md >}}\n\n```{r}\n#| echo: true\nplot(tide)\n```\n');
    const r = await render('whole.qmd');
    expect(r).toMatchObject({ state: 'done' });
    const html = (await output('whole.qmd', 'html')).toString();
    expect(html).toContain('Between.');
    expect(html).not.toContain('include tide.md');
    expect(html).toMatch(/<pre[^>]*class="[^"]*\br\b/);
    expect(html).not.toContain('echo: true');
    writeFileSync(join(dir, 'gone.md'), '{{< include nowhere.md >}}\n');
    expect(await render('gone.md')).toMatchObject({ state: 'failed', message: 'nowhere.md, which gone.md includes, is not there.' });
  });

  it('are their text until a drawing is kept, and nothing is said of them', async () => {
    const r = await render('tide.md');
    expect(r).toMatchObject({ state: 'done', message: 'Rendered to HTML.' });
    expect((await output('tide.md', 'html')).toString()).not.toContain('<svg');
  });

  it('are kept checked, and refused saying why', async () => {
    expect((await keep({})).status).toBe(200);
    const script = await keep({ svg: `<svg id="${ID}"><script>alert(1)</script></svg>` });
    expect(script.status).toBe(422);
    expect(((await script.json()) as { error: string }).error).toMatch(/<script>/);
    expect((await keep({ language: 'Not a language!' })).status).toBe(422);
    expect((await keep({ svg: 'x'.repeat(3 * 1024 * 1024) })).status).toBe(400);
  });

  it('put each drawing in place of its block, a chunk’s too; a block of a language drawn with none its text, said', async () => {
    expect((await keep({})).status).toBe(200);
    const r = await render('tide.md');
    expect(r.state).toBe('done');
    expect(r.message).toBe('Rendered to HTML. A block is shown as its text: it has not been drawn since it last changed. Open the document to draw it, then render it again.');
    const page = (await output('tide.md', 'html')).toString();
    // Each an image of its own, its data in the page (so that its styles reach nothing else), twice; the other mermaid
    // block and the Python one as code.
    const images = [...page.matchAll(/<img src="data:image\/svg\+xml;base64,([A-Za-z0-9+/=]+)" class="kuraa-drawing"/g)].map((m) => Buffer.from(m[1]!, 'base64').toString());
    expect(images).toHaveLength(2);
    for (const svg of images) expect(svg).toContain('Tide</text>');
    expect(page.match(/<pre class="sourceCode mermaid">/g)).toHaveLength(1);
    expect(page).toContain('<pre class="sourceCode python">');
    expect(page).not.toContain('{mermaid}');

    // Word: the drawing among its media.
    expect((await render('tide.md', 'docx')).state).toBe('done');
    const docx = join(dir, '..', `${basename(dir)}.docx`);
    writeFileSync(docx, await output('tide.md', 'docx'));
    try {
      expect(execFileSync('unzip', ['-Z1', docx], { encoding: 'utf8' })).toMatch(/^word\/media\/.+\.svg$/m);
    } finally {
      rmSync(docx, { force: true });
    }

    if (typstParts()) expect((await render('tide.md', 'pdf')).state).toBe('done');
    expect((await render('tide.md', 'epub')).state).toBe('done');
  });
});
