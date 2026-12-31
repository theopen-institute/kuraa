// Rendering documents through features that run code (0427 §6): the host knows no renderer, so
// these use one from outside the packages (fixtures/render-engine) and the
// test environments, which start no real process. Rendering in Podman, with
// R and pandoc, is in render-podman.test.ts.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { Transform } from 'prosemirror-transform';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc';
import { pandocWasm, typstParts } from '@kuraa-writer/render-pandoc';
import { connectHeadless, type HeadlessClient } from '@kuraa-writer/session-prosemirror/testing';
import { writeFile, readFile } from 'node:fs/promises';
import { strFromU8, unzipSync } from 'fflate';
import { PDFDocument } from 'pdf-lib';
import type { Renderer, RendererContext, RenderRequest, RenderResult } from '@kuraa-writer/run-kit';
import type { MadeFrom } from '@kuraa-writer/run-kit';
import { startHost, type RunningHost, type RunOptions } from './kuraa-host.js';
import { Renders, type RenderInfo, type RenderState } from '../src/renders.js';
import type { Runner } from '../src/runner.js';
import { DeviceDownloads, Downloads } from '../src/downloads.js';
import { PANDOC, withCode } from './code-features.js';
import { standardManifests } from '@kuraa-writer/own-components';
import { annotationsFeature } from '@kuraa-writer/annotations';
import { commentsFeature } from '@kuraa-writer/comments';
import { compileFeature } from '@kuraa-writer/compile';

const PAPER = join(import.meta.dirname, 'fixtures/render-engine');
const ENVS = join(import.meta.dirname, 'fixtures/environments');
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const ADA = { name: 'Ada', email: 'ada@example.org', color: '#123456' };

let dir = '';
let running: RunningHost | null = null;
const clients: HeadlessClient[] = [];

async function host(run: RunOptions | undefined, more: { pandoc?: boolean } = {}): Promise<RunningHost> {
  dir = mkdtempSync(join(tmpdir(), 'kuraa-render-'));
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 'T');
  git(dir, 'config', 'user.email', 't@example.org');
  writeFileSync(join(dir, 'notes.md'), '# Notes\n\nThe tide was out.\n');
  writeFileSync(join(dir, 'broken.md'), '# Broken\n\nFAIL\n');
  writeFileSync(join(dir, 'slow.md'), '# Slow\n\nSLOW\n');
  writeFileSync(join(dir, 'link.md'), '# Link\n\nLINK\n');
  writeFileSync(join(dir, 'code.R'), 'x <- 1\n');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'Initial');
  running = await startHost({ dir, port: 0, run, ...(more.pandoc ? withCode([PANDOC]) : {}), timings: { flushMs: 60_000, idleCommitMs: 60_000, maxCommitMs: 60_000, dropMs: 60_000 } });
  return running;
}

const api = (path: string, init: RequestInit = {}) =>
  fetch(running!.url + path, { ...init, headers: { authorization: `Bearer ${running!.token}`, 'content-type': 'application/json' } });

async function render(path: string, format = 'html', more: { author?: string } = {}): Promise<{ status: number; state: RenderState }> {
  const res = await api('/api/renders', { method: 'POST', body: JSON.stringify({ path, format, by: ADA, ...more }) });
  const state = (await res.json()) as RenderState;
  if (res.status !== 202) return { status: res.status, state };
  for (let i = 0; i < 200; i++) {
    const info = (await (await api(`/api/renders?path=${encodeURIComponent(path)}`)).json()) as RenderInfo;
    const r = info.renders.find((x) => x.format === format);
    if (r && r.state !== 'rendering') return { status: 202, state: r };
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error('render did not finish');
}

afterEach(async () => {
  for (const c of clients.splice(0)) c.destroy();
  await running?.close().catch(() => undefined);
  running = null;
  if (dir) rmSync(dir, { recursive: true, force: true });
});

const PAPER_ON: RunOptions = { engines: ['paper'], environment: 'fake', components: [PAPER, ENVS] };

describe('rendering documents', () => {
  it('renders the document as it is being edited, through the environment, read-only and offline', async () => {
    await host(PAPER_ON);
    // An edit in the open room, not yet written to the file (flushes wait a minute here).
    const { room } = (await (await api('/api/rooms?path=notes.md')).json()) as { room: string };
    const c = connectHeadless({ url: running!.url.replace(/^http/, 'ws') + '/collab', room, token: running!.token, user: ADA, schema: pandocMarkdown.schema });
    clients.push(c);
    await c.ready;
    const doc = c.read();
    let pos = -1;
    doc.descendants((n, p) => {
      if (pos < 0 && n.isTextblock && n.textContent.includes('tide')) pos = p + 1;
      return pos < 0;
    });
    c.write(new Transform(doc).insert(pos, pandocMarkdown.schema.text('Just now: ')).doc);
    await new Promise((r) => setTimeout(r, 200));

    const info = (await (await api('/api/renders?path=notes.md')).json()) as RenderInfo;
    expect(info).toMatchObject({ formats: ['html', 'docx'], unavailable: null, renders: [] });
    const { status, state } = await render('notes.md');
    expect(status).toBe(202);
    expect(state).toMatchObject({ state: 'done', message: 'Rendered to html.', by: 'Ada', output: { size: expect.any(Number) } });

    const res = await api('/api/renders/file?path=notes.md&format=html');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-security-policy')).toContain("sandbox; default-src 'none'");
    expect(res.headers.get('content-disposition')).toBe('attachment; filename=notes.html');
    const html = await res.text();
    expect(html).toContain('Just now: The tide was out.');
    expect(html).toMatch(/paper \S+notes.md html \[in fake, cwd \/scratch, workspace read-only, network false\]/);

    // Kept under .git/kuraa/cache/renders, never in the working tree; and kept across a restart.
    expect(git(dir, 'status', '--porcelain', '--untracked-files=all')).not.toContain('html');
    expect(readdirSync(join(dir, '.git', 'kuraa', 'cache', 'renders')).length).toBe(1);
    await running!.close();
    running = await startHost({ dir, port: 0, run: PAPER_ON });
    expect(((await (await api('/api/renders?path=notes.md')).json()) as RenderInfo).renders[0]).toMatchObject({ format: 'html', state: 'done' });
    expect((await api('/api/renders/file?path=notes.md&format=docx')).status).toBe(404);
  });

  it('says what an output was made from, committing the document first, and gives those files back (0081)', async () => {
    await host(PAPER_ON);
    const { room } = (await (await api('/api/rooms?path=notes.md')).json()) as { room: string };
    const c = connectHeadless({ url: running!.url.replace(/^http/, 'ws') + '/collab', room, token: running!.token, user: ADA, schema: pandocMarkdown.schema });
    clients.push(c);
    await c.ready;
    const doc = c.read();
    let pos = -1;
    doc.descendants((n, p) => {
      if (pos < 0 && n.isTextblock && n.textContent.includes('tide')) pos = p + 1;
      return pos < 0;
    });
    c.write(new Transform(doc).insert(pos, pandocMarkdown.schema.text('Just now: ')).doc);
    await new Promise((r) => setTimeout(r, 200));
    // Edited outside the app, and not committed.
    writeFileSync(join(dir, 'code.R'), 'x <- 2\n');

    const { state } = await render('notes.md');
    expect(state.state).toBe('done');
    // The edit being typed was committed (commits wait a minute here), so the commit named holds it.
    const made = state.output!.madeFrom!;
    expect(made).toEqual({ commit: git(dir, 'rev-parse', 'HEAD'), spaces: [], uncommitted: ['code.R'] });
    expect(git(dir, 'show', 'HEAD:notes.md')).toContain('Just now: The tide');

    // Changed since: the files it was made from are as they were.
    writeFileSync(join(dir, 'notes.md'), '# Notes\n\nRewritten.\n');
    git(dir, 'commit', '-q', '-am', 'Rewritten');
    const res = await api('/api/renders/made-from?path=notes.md&format=html');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/zip');
    expect(res.headers.get('content-disposition')).toBe('attachment; filename=notes-html-made-from.zip');
    const zip = join(dir, '.git', 'made-from.zip');
    writeFileSync(zip, Buffer.from(await res.arrayBuffer()));
    expect(execFileSync('unzip', ['-p', zip, 'notes-html-made-from/notes.md'], { encoding: 'utf8' })).toContain('Just now: The tide was out.');
    expect(execFileSync('unzip', ['-p', zip, 'notes-html-made-from/code.R'], { encoding: 'utf8' })).toBe('x <- 1\n');
    // A format never rendered says so.
    expect((await api('/api/renders/made-from?path=notes.md&format=docx')).status).toBe(404);
  });

  it('says why a render failed, with the log behind it, and keeps the last good output', async () => {
    await host(PAPER_ON);
    const { state } = await render('broken.md');
    expect(state).toMatchObject({ state: 'failed', message: 'The document could not be rendered: it says FAIL.', output: null });
    expect(state.log).toContain('line 3: FAIL');
    // A format the renderer does not make, and a file nothing renders.
    expect((await render('notes.md', 'pdf')).state.message).toBe('This document cannot be rendered to pdf.');
    expect((await render('code.R')).state.message).toBe('Nothing on this host renders this kind of file.');
    // A format nothing here makes (formats are open to renderers, 0196 step 9): refused as that; one not a format's id at all, as that.
    expect((await api('/api/renders', { method: 'POST', body: JSON.stringify({ path: 'notes.md', format: 'exe' }) })).status).toBe(422);
    expect((await api('/api/renders', { method: 'POST', body: JSON.stringify({ path: 'notes.md', format: 'EXE!' }) })).status).toBe(400);
  });

  it('stops a render that takes too long', async () => {
    await host({ ...PAPER_ON, renderTimeoutMs: 100 });
    expect((await render('slow.md')).state).toMatchObject({ state: 'failed', message: 'The render took longer than 100 ms and was stopped.' });
  });

  it('refuses an output that is a link (to anywhere on this computer)', async () => {
    await host(PAPER_ON);
    const { state } = await render('link.md');
    expect(state).toMatchObject({ state: 'failed', message: 'The render finished, but what it made could not be read.' });
    expect((await api('/api/renders/file?path=link.md&format=html')).status).toBe(404);
  });

  it('says what to do where nothing can render', async () => {
    await host({ engines: ['paper'], environment: 'down', components: [PAPER, ENVS] });
    expect(((await (await api('/api/renders?path=notes.md')).json()) as RenderInfo).unavailable).toBe('down is switched off');
    expect(await render('notes.md')).toMatchObject({ status: 422, state: { state: 'failed', message: 'down is switched off' } });
    await running!.close();
    rmSync(dir, { recursive: true, force: true });
    await host(undefined);
    expect((await render('notes.md')).state.message).toContain('Rendering is off on this host');
    expect(existsSync(join(dir, 'notes.html'))).toBe(false);
    expect(readFileSync(join(dir, 'notes.md'), 'utf8')).toBe('# Notes\n\nThe tide was out.\n');
  });
});

describe.skipIf(!pandocWasm())('a book exported to Word with its documents’ comments (0999)', () => {
  it('each document’s comments on its words in its own part; left out where its words are not there', async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-render-'));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'T');
    git(dir, 'config', 'user.email', 't@example.org');
    mkdirSync(join(dir, 'novel/a.md.annotations'), { recursive: true });
    mkdirSync(join(dir, 'novel/b.md.annotations'), { recursive: true });
    writeFileSync(join(dir, 'novel/a.md'), '---\ntitle: Arrival\n---\n\nThe sea came in at dawn.\n');
    writeFileSync(join(dir, 'novel/b.md'), '---\ntitle: Departure\n---\n\nThe sea went out at dawn.\n');
    const page = (items: object[]) => JSON.stringify({ '@context': 'http://www.w3.org/ns/anno.jsonld', id: 'x', type: 'AnnotationPage', items });
    const comment = (id: string, name: string, text: string, exact: string, prefix: string) => ({
      id: `urn:uuid:${id}`, type: 'Annotation', motivation: 'commenting', created: '2026-12-01T00:00:00Z', creator: { type: 'Person', name }, body: { type: 'TextualBody', value: text }, target: { source: '../x.md', selector: [{ type: 'TextQuoteSelector', exact, prefix, suffix: '.' }] },
    });
    writeFileSync(join(dir, `novel/a.md.annotations/@${'a'.repeat(64)}.jsonld`), page([comment('1', 'Ada', 'Which dawn?', 'at dawn', 'came in '), comment('2', 'Ada', 'Not here.', 'went out', 'sea ')]));
    writeFileSync(join(dir, `novel/b.md.annotations/@${'b'.repeat(64)}.jsonld`), page([comment('3', 'Ben', 'Again?', 'at dawn', 'went out ')]));
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
    running = await startHost({ dir, port: 0, run: { engines: [] }, ...withCode([PANDOC], { features: [annotationsFeature, commentsFeature, compileFeature], manifests: standardManifests }), timings: { flushMs: 60_000, idleCommitMs: 60_000, maxCommitMs: 60_000, dropMs: 60_000 } });
    const asked = await api('/api/renders', { method: 'POST', body: JSON.stringify({ path: 'novel/', format: 'docx', compile: { comments: 'everyone' }, by: ADA }) });
    expect(asked.status).toBe(202);
    let state: RenderState | undefined;
    for (let i = 0; i < 500 && state?.state !== 'done' && state?.state !== 'failed'; i++) {
      await new Promise((r) => setTimeout(r, 20));
      state = ((await (await api(`/api/renders?path=${encodeURIComponent('novel/')}`)).json()) as RenderInfo).renders.find((r) => r.format === 'docx');
    }
    expect(state).toMatchObject({ state: 'done', message: expect.stringContaining('With 2 comments. 1 comment left out: its words are not in the book.') });
    const zip = unzipSync(new Uint8Array(await (await api(`/api/renders/file?path=${encodeURIComponent('novel/')}&format=docx`)).arrayBuffer()));
    const comments = strFromU8(zip['word/comments.xml']!);
    expect([...comments.matchAll(/w:author="([^"]*)"/g)].map((m) => m[1])).toEqual(['Ada', 'Ben']);
    const text = [...strFromU8(zip['word/document.xml']!).matchAll(/<w:t[^>]*>([^<]*)<\/w:t>|<w:comment(Range(?:Start|End)) w:id="(\d+)"/g)]
      .map((m) => (m[1] !== undefined ? m[1] : `[${m[2] === 'RangeStart' ? '' : '/'}${m[3]}]`)).join('');
    expect(text).toContain('The sea came in [0]at dawn[/0].');
    expect(text).toContain('The sea went out [1]at dawn[/1].');
    expect(text.indexOf('Arrival')).toBeLessThan(text.indexOf('Departure'));
  });
});

describe.skipIf(!pandocWasm())('rendering Markdown with no environment (0107)', () => {
  it('renders Markdown with running code off, reading the workspace only as the host lets it; leaves R Markdown to where code runs', async () => {
    await host({ engines: [] }, { pandoc: true });
    mkdirSync(join(dir, 'art'));
    writeFileSync(join(dir, 'art', 'pixel.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64'));
    writeFileSync(join(dir, 'pictures.md'), '# Pictures\n\n![A pixel](art/pixel.png)\n\n![Git](.git/config)\n\n![Linked](linked.png)\n');
    symlinkSync(join(dir, '.git', 'config'), join(dir, 'linked.png'));
    writeFileSync(join(dir, 'report.Rmd'), '# Report\n');
    const info = (await (await api('/api/renders?path=pictures.md')).json()) as RenderInfo;
    expect(info).toMatchObject({ formats: ['html', 'docx', 'pdf', 'epub'], unavailable: null });
    const html = await render('pictures.md');
    expect(html).toMatchObject({ status: 202, state: { state: 'done' } });
    expect(html.state.message).toMatch(/^Rendered to HTML\. 2 images were not found/);
    const page = await (await api('/api/renders/file?path=pictures.md&format=html')).text();
    expect(page).toContain('data:image/png;base64');
    expect(page).not.toContain('[core]');
    expect((await render('pictures.md', 'docx')).state.state).toBe('done');
    // R Markdown runs code: only an engine renders it, and none is here.
    expect(((await (await api('/api/renders?path=report.Rmd')).json()) as RenderInfo).unavailable).toBe('Nothing on this host renders this kind of file.');
  });

  it('renders where code runs instead when the host’s Settings say so, or when the renderer would rather (LaTeX) and an engine can', async () => {
    const ran = (r: { state: RenderState }) => r.state.message;
    await host(PAPER_ON, { pandoc: true });
    // Both could: the built-in pandoc does.
    expect(ran(await render('notes.md'))).toBe('Rendered to HTML.');
    // A PDF asking for LaTeX: the engine would, but Paper makes no PDFs, so the built-in pandoc does, saying so.
    writeFileSync(join(dir, 'latex.md'), '---\npdf-engine: xelatex\n---\n\nWords.\n');
    if (typstParts()) expect(ran(await render('latex.md', 'pdf'))).toMatch(/^Rendered to PDF\. The header asks for xelatex/);
    await running!.close();
    rmSync(dir, { recursive: true, force: true });
    await host({ ...PAPER_ON, renderWhereCodeRuns: true }, { pandoc: true });
    expect(ran(await render('notes.md'))).toBe('Rendered to html.');
    // Where the engine cannot make a format, the built-in pandoc still does.
    expect(ran(await render('notes.md', 'epub'))).toBe('Rendered to EPUB.');
  });

  it('names the person exporting as the author in each file\'s details, where the document names none (0458)', async () => {
    await host({ engines: [] }, { pandoc: true });
    writeFileSync(join(dir, 'theirs.md'), '---\nauthor: Grace Hopper\n---\n\nWords.\n');
    const file = async (path: string, format: string) => new Uint8Array(await (await api(`/api/renders/file?path=${path}&format=${format}`)).arrayBuffer());
    const entry = (bytes: Uint8Array, name: string) => strFromU8(unzipSync(bytes)[name]!);
    const opf = (bytes: Uint8Array) => entry(bytes, /full-path="([^"]+)"/.exec(entry(bytes, 'META-INF/container.xml'))![1]!);
    const formats = ['html', 'docx', 'epub', ...(typstParts() ? ['pdf'] : [])];
    for (const format of formats) expect((await render('notes.md', format, { author: 'Ada <Lovelace> & co' })).state.state).toBe('done');
    expect(strFromU8(await file('notes.md', 'html'))).toContain('<meta name="author" content="Ada &lt;Lovelace&gt; &amp; co" />');
    expect(entry(await file('notes.md', 'docx'), 'docProps/core.xml')).toContain('<dc:creator>Ada &lt;Lovelace&gt; &amp; co</dc:creator>');
    const book = await file('notes.md', 'epub');
    expect(opf(book)).toContain('>Ada &lt;Lovelace&gt; &amp; co</dc:creator>');
    // The mimetype first and stored, as a reader looks for it.
    expect(strFromU8(book.subarray(30, 38))).toBe('mimetype');
    expect(strFromU8(book.subarray(38, 58))).toBe('application/epub+zip');
    if (typstParts()) expect((await PDFDocument.load(await file('notes.md', 'pdf'))).getAuthor()).toBe('Ada <Lovelace> & co');
    // Nothing on the page: the Word document's text as without it.
    expect(entry(await file('notes.md', 'docx'), 'word/document.xml')).not.toContain('Ada');

    // The document names its own: that, not the person exporting.
    for (const format of formats) expect((await render('theirs.md', format, { author: 'Ada' })).state.state).toBe('done');
    expect(strFromU8(await file('theirs.md', 'html'))).not.toContain('content="Ada"');
    expect(entry(await file('theirs.md', 'docx'), 'docProps/core.xml')).toContain('<dc:creator>Grace Hopper</dc:creator>');
    expect(opf(await file('theirs.md', 'epub'))).not.toContain('>Ada<');
    if (typstParts()) expect((await PDFDocument.load(await file('theirs.md', 'pdf'))).getAuthor()).toBe('Grace Hopper');

    // Asked without (the person turned it off, or a Kuraa from before): no author, as before.
    expect((await render('notes.md', 'docx')).state.state).toBe('done');
    expect(entry(await file('notes.md', 'docx'), 'docProps/core.xml')).toContain('<dc:creator></dc:creator>');
  });
});

describe('renders at once', () => {
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const until = async (cond: () => boolean) => {
    for (const end = Date.now() + 3000; !cond();) {
      if (Date.now() > end) throw new Error('Timed out waiting');
      await sleep(5);
    }
  };
  const made = async (ctx: RendererContext): Promise<RenderResult> => {
    await writeFile(join(ctx.scratch, 'out.html'), 'made');
    return { ok: true, output: 'out.html', message: 'Rendered.', log: '' };
  };
  const closing: Renders[] = [];
  afterEach(() => {
    for (const r of closing.splice(0)) r.close();
  });

  /** Renders of a.md, b.md and c.md by a renderer of the test's own that needs no environment, with a runner that offers only it. */
  function setup(render: Renderer['render'], o: { timeLimitMs?: number; graceMs?: number; takesComments?: Renderer['takesComments']; takesAuthor?: Renderer['takesAuthor']; reads?: string[]; typeFor?: ConstructorParameters<typeof Renders>[0]['typeFor']; compile?: ConstructorParameters<typeof Renders>[0]['compile'] } = {}): Renders {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-render-'));
    for (const name of ['a', 'b', 'c']) writeFileSync(join(dir, `${name}.md`), `# ${name}\n\nThe tide was out.\n`);
    const own: Renderer = { id: 'own', label: 'Own', extensions: o.reads ? ['.own'] : ['.md'], ...(o.reads ? { reads: o.reads } : {}), formats: ['html', 'docx'], unavailable: async () => null, render, ...(o.takesComments ? { takesComments: o.takesComments } : {}), ...(o.takesAuthor ? { takesAuthor: o.takesAuthor } : {}) };
    const runner = { standaloneFor: () => own, rendererFor: () => null, renderWhereCodeRuns: false, renderTimeLimitMs: o.timeLimitMs ?? 60_000, maxSessions: 8 } as unknown as Runner;
    const renders = new Renders({
      root: dir, stateDir: join(dir, '.state'), runner, downloads: new Downloads(() => undefined, new DeviceDownloads()), flush: async () => undefined, madeFrom: async () => ({}) as MadeFrom,
      compile: o.compile ?? (async () => 'no'), read: async () => null, log: () => undefined, ...(o.graceMs ? { graceMs: o.graceMs } : {}), ...(o.typeFor ? { typeFor: o.typeFor } : {}),
    });
    closing.push(renders);
    return renders;
  }

  it('gives the author to a renderer that names one in the format, and writes none itself in what another makes (0458, 1000 M5)', async () => {
    const page = '<html><head><title>a</title></head><body>a</body></html>';
    const asked: RenderRequest[] = [];
    const renders = setup(async (ctx, req) => {
      asked.push(req);
      await writeFile(join(ctx.scratch, 'out.html'), page);
      return { ok: true, output: 'out.html', message: 'Rendered.', log: '' };
    }, { takesAuthor: ['docx'] });
    const by = (format: string, author?: string) => renders.render('a.md', format, null, undefined, undefined, undefined, author).then((r) => r.done);
    expect((await by('html', 'Ada')).state).toBe('done');
    expect((await renders.output('a.md', 'html'))!.toString()).toBe(page);
    await by('docx', ' Ada\n  Byron ');
    await by('docx', ' \u0000 ');
    await by('docx');
    expect(asked.map((r) => r.author)).toEqual([undefined, 'Ada Byron', undefined, undefined]);
  });

  it('gives a renderer a document in the form it reads that its type gives, whatever the form is called (0428 §4, 1000 M5)', async () => {
    const read: { file: string; text: string }[] = [];
    const renders = setup(async (ctx, req) => {
      read.push({ file: basename(req.input), text: await readFile(req.input, 'utf8') });
      return made(ctx);
    }, { reads: ['plain', 'loud'], typeFor: () => ({ ...pandocMarkdown, interchange: { pandoc: () => 'no', loud: (t) => t.toUpperCase() } }) });
    expect((await (await renders.render('a.md', 'html', null)).done).state).toBe('done');
    expect(read).toEqual([{ file: 'a.md.own', text: '# A\n\nTHE TIDE WAS OUT.\n' }]);
  });

  it('asked for twice at once, render once, with the comments they were asked with (0216)', async () => {
    const asked: RenderRequest[] = [];
    const renders = setup(async (ctx, req) => {
      asked.push(req);
      return made(ctx);
    }, { takesComments: ['docx'] });
    const comments = [{ quote: { exact: 'tide' }, by: 'Ed', text: 'Which?', replies: [] }];
    const [a, b] = await Promise.all([0, 1].map(() => renders.render('a.md', 'docx', null, undefined, comments)));
    expect(b).toBe(a);
    expect((await a!.done).state).toBe('done');
    expect(asked.map((r) => r.comments)).toEqual([comments]);
  });

  it('made for another device, stops once that no longer wants it, nothing of it kept; not while someone else wants it too (1000 A11)', async () => {
    let begun = 0;
    // One that goes on until it is stopped, and one that makes its file however late it is stopped.
    const renders = setup((ctx, req) => new Promise<RenderResult>((r) => {
      begun++;
      ctx.signal.addEventListener('abort', () => void (req.format === 'html' ? Promise.resolve({ ok: false, message: 'Stopped.', log: '' }) : made(ctx)).then(r));
    }));
    const device = () => {
      const stop = new AbortController();
      return { stop: () => stop.abort(), render: (format: string) => renders.render('a.md', format, null, undefined, undefined, { mayRunCode: false, signal: stop.signal }) };
    };
    for (const [i, format] of ['html', 'docx'].entries()) {
      const one = device();
      const { done } = await one.render(format);
      await until(() => begun === i + 1);
      one.stop();
      expect(await done).toMatchObject({ state: 'failed', message: 'The render was stopped.' });
      expect(await renders.output('a.md', format)).toBeNull();
      expect((await renders.info('a.md')).renders).toEqual([]);
    }
    // Waiting behind one under way, asked for by a device and a person here: made for the person.
    const first = device();
    const holding = await first.render('html');
    await until(() => begun === 3);
    const other = device();
    const joined = await other.render('docx');
    expect(await renders.render('a.md', 'docx', null)).toBe(joined);
    other.stop();
    first.stop();
    await holding.done;
    await until(() => begun === 4);
    expect(joined.state.state).toBe('rendering');
    // Stopped and over before its folder goes: it makes its file as it is stopped.
    renders.close();
    await joined.done;
  });

  it('asked again once it has begun, render again after it: what was changed meanwhile is rendered', async () => {
    const read: string[] = [];
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    const renders = setup(async (ctx, req) => {
      read.push(await readFile(req.input, 'utf8'));
      if (read.length === 1) await held;
      return made(ctx);
    });
    const first = await renders.render('a.md', 'html', null);
    await until(() => read.length === 1);
    writeFileSync(join(dir, 'a.md'), '# a\n\nThe tide came in.\n');
    // Asked twice while the first renders: one render more, after it, joined by both.
    const [again, more] = await Promise.all([0, 1].map(() => renders.render('a.md', 'html', null)));
    expect(again).not.toBe(first);
    expect(more).toBe(again);
    release();
    expect((await first.done).state).toBe('done');
    expect((await again!.done).state).toBe('done');
    expect(read).toEqual(['# a\n\nThe tide was out.\n', '# a\n\nThe tide came in.\n']);
  });

  it('to a renderer that puts comments into no format: the document as it is, and said to be without them (0311)', async () => {
    const asked: RenderRequest[] = [];
    const read: string[] = [];
    const renders = setup(async (ctx, req) => {
      asked.push(req);
      read.push(await readFile(req.input, 'utf8'));
      return made(ctx);
    });
    const docx = await (await renders.render('a.md', 'docx', null, undefined, [{ quote: { exact: 'tide' }, by: 'Ed', text: 'Which?', replies: [] }])).done;
    expect(asked[0]!.comments).toBeUndefined();
    expect(read[0]).toBe('# a\n\nThe tide was out.\n');
    expect(docx.message).toBe('Rendered. Without its comments: what rendered it puts none in.');
  });

  it('given to a renderer that takes them, described apart from any format; the document as it is; what it put in said (0242)', async () => {
    const asked: RenderRequest[] = [];
    const read: string[] = [];
    const renders = setup(async (ctx, req) => {
      asked.push(req);
      read.push(await readFile(req.input, 'utf8'));
      const r = await made(ctx);
      return req.comments ? { ...r, comments: { placed: 1, atStart: 1 } } : r;
    }, { takesComments: ['docx'] });
    const comments = [{ quote: { exact: 'tide' }, by: 'Ed', text: 'Which?', replies: [] }, { quote: null, by: 'Ana', text: 'Good.', replies: [] }];
    const docx = await (await renders.render('a.md', 'docx', null, undefined, comments)).done;
    expect(asked[0]!.comments).toEqual(comments);
    expect(read[0]).toBe('# a\n\nThe tide was out.\n');
    expect(docx.message).toBe('Rendered. With 2 comments (1 at the start: on the whole document, or their words not found).');
    // A format it does not take them for: given none, and nothing said of them.
    const html = await (await renders.render('a.md', 'html', null, undefined, comments)).done;
    expect(asked[1]!.comments).toBeUndefined();
    expect(html.message).toBe('Rendered.');
  });

  it('a book’s documents’ comments, where its compile asked for them: given with where each document begins; what was left out said (0999)', async () => {
    const asked: RenderRequest[] = [];
    const comments = [
      { quote: { exact: 'tide' }, by: 'Ed', text: 'Which?', replies: [], within: 'kuraa-document-1' },
      { quote: null, by: 'Ana', text: 'Good.', replies: [], within: 'kuraa-document-2' },
    ];
    let given: typeof comments | [] = comments;
    const renders = setup(async (ctx, req) => {
      asked.push(req);
      const r = await made(ctx);
      return req.comments ? { ...r, comments: { placed: 1, atStart: 1, leftOut: 1 } } : r;
    }, {
      takesComments: ['docx'],
      compile: async () => ({ text: '# A {#kuraa-document-1}\n\nThe tide.\n\n# B {#kuraa-document-2}\n\nOut.\n', resources: [], comments: given, parts: ['kuraa-document-1', 'kuraa-document-2'] }),
    });
    const docx = await (await renders.render('book/', 'docx', null, {})).done;
    expect(asked[0]!.comments).toEqual(comments);
    expect(asked[0]!.parts).toEqual(['kuraa-document-1', 'kuraa-document-2']);
    expect(docx.message).toBe('Rendered. With 2 comments (1 on a whole document, at its start). 1 comment left out: its words are not in the book.');
    // Asked for, and none there: said.
    given = [];
    const none = await (await renders.render('book/', 'docx', null, {})).done;
    expect(asked[1]!.comments).toBeUndefined();
    expect(none.message).toBe('Rendered. No comments to put in.');
  });

  it('in documents that need no environment are so many on a host; the rest wait their turn, saying so (0107)', async () => {
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    let now = 0;
    let most = 0;
    const renders = setup(async (ctx) => {
      most = Math.max(most, ++now);
      await held;
      now--;
      return made(ctx);
    });
    const started = await Promise.all(['a.md', 'b.md', 'c.md'].map((p) => renders.render(p, 'html', null)));
    await until(() => now === 2);
    await sleep(30);
    expect(now).toBe(2);
    expect(started.filter((s) => s.state.progress === 'Waiting for another render…')).toHaveLength(1);
    release();
    for (const s of started) expect((await s.done).state).toBe('done');
    expect(most).toBe(2);
  });

  it('one whose renderer never finishes is given up a while past its time limit, stopped, and the document renders again (0106)', async () => {
    let first = true;
    let stopped = false;
    const renders = setup(async (ctx) => {
      if (!first) return made(ctx);
      first = false;
      ctx.signal.addEventListener('abort', () => (stopped = true));
      return new Promise<RenderResult>(() => undefined);
    }, { timeLimitMs: 20, graceMs: 20 });
    const hung = await renders.render('a.md', 'html', null);
    expect(await hung.done).toMatchObject({ state: 'failed', message: 'The render took longer than this host allows (20 ms) and was stopped.' });
    expect(stopped).toBe(true);
    expect((await (await renders.render('a.md', 'html', null)).done).state).toBe('done');
  });
});
