// Markdown rendered with pandoc.wasm and Typst (decision 0107): each format, the
// files a document refers to copied in only as the host gives them, nothing
// else of the computer reachable, by pandoc or by a document's own Typst.
// Skipped where the programs have not been fetched (dev/scripts/fetch-render-tools.mjs).
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { RenderFormat, RendererContext } from '@kuraa-writer/run-kit';
import { BUNDLED_FACES } from '@kuraa-writer/theme-kit';
import vm from 'node:vm';
import { inflateSync } from 'node:zlib';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { pandocRenderer, pandocWasm, sealGlue, typstParts } from '../src/index.js';
import { FACES_TOOL } from '../src/faces.js';
import { FOLDERS, sources } from '../src/fetch.js';
import { codeOf } from '../src/typst.js';
import { FRONT_MATTER } from '../src/front-matter.js';
import { NUMBER_LINE, PART } from '../src/parts.js';
import { localJobs, type LocalJobs } from './local-jobs.js';

const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

// Each test twice: the programs run here (node:wasi, node:vm), and handed as jobs to where WebAssembly runs (0300), as
// an iPhone's host hands them to the app's render page; what is only here's, once.
describe.skipIf(!pandocWasm()).each(['here', 'there'] as const)('Markdown rendered without Podman (0107), the programs run %s', (where) => {
  let jobs: LocalJobs | undefined;
  beforeAll(async () => {
    if (where === 'there') jobs = await localJobs();
  });
  let dir: string;
  let ws: string;
  let scratch: string;
  let asked: string[];

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-pandoc-'));
    ws = join(dir, 'workspace');
    scratch = join(dir, 'scratch');
    mkdirSync(join(ws, 'novel', 'art'), { recursive: true });
    mkdirSync(join(ws, '.git'), { recursive: true });
    mkdirSync(scratch);
    writeFileSync(join(ws, 'novel', 'art', 'pixel.png'), PIXEL);
    writeFileSync(join(ws, '.git', 'config'), 'SECRET-GIT');
    writeFileSync(join(dir, 'outside.png'), PIXEL);
    asked = [];
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  /** As the host gives files: the workspace's, but .git. */
  const ctx = (o: Partial<RendererContext> = {}): RendererContext => ({
    scratch, workspace: ws, timeLimitMs: 120_000, signal: new AbortController().signal, log: () => {}, status: () => {},
    read: async (p) => {
      asked.push(p);
      if (p.split('/')[0] === '.git') return null;
      try {
        return readFileSync(join(ws, p));
      } catch {
        return null;
      }
    },
    ...(jobs ? { webAssembly: jobs } : {}),
    ...o,
  });
  const doc = (text: string) => {
    writeFileSync(join(ws, 'novel', 'a.md'), text);
    return join(ws, 'novel', 'a.md');
  };
  const render = async (input: string, format: RenderFormat, o?: Partial<RendererContext>) => {
    rmSync(scratch, { recursive: true, force: true });
    mkdirSync(scratch);
    const r = await pandocRenderer.render(ctx(o), { input, format });
    return { ...r, file: r.output ? join(scratch, r.output) : null };
  };
  const unzip = (file: string, entry: string) => execFileSync('unzip', ['-p', file, entry], { encoding: 'utf8' });
  const entries = (file: string) => execFileSync('unzip', ['-Z1', file], { encoding: 'utf8' }).split('\n');

  it('renders to HTML, Word and EPUB, its images inside, its header followed', async () => {
    const input = doc('---\ntitle: The Coast\nauthor: Ada Byron\ntoc: true\nnumber-sections: true\n---\n\n# Arrival\n\nThe boat. $e^{i\\pi}$\n\n![A pixel](art/pixel.png)\n\n# Departure\n\nThe tide.[^1]\n\n[^1]: A note.\n');
    const html = await render(input, 'html');
    expect(html).toMatchObject({ ok: true, message: 'Rendered to HTML.' });
    const page = readFileSync(html.file!, 'utf8');
    expect(page).toContain('data:image/png;base64');
    expect(page).toMatch(/<math/);
    expect(page).toMatch(/id="TOC"|role="doc-toc"/);
    expect(page).toMatch(/<span class="header-section-number">1<\/span>/);
    const word = await render(input, 'docx');
    expect(word.ok).toBe(true);
    expect(entries(word.file!).some((e) => /^word\/media\/.*\.png$/.test(e))).toBe(true);
    expect(unzip(word.file!, 'word/document.xml')).toContain('The tide.');
    const epub = await render(input, 'epub');
    expect(epub.ok).toBe(true);
    expect(entries(epub.file!).some((e) => /^EPUB\/media\/.*\.png$/.test(e))).toBe(true);
    // There, every step was a job: nothing ran here.
    if (jobs) expect(new Set(jobs.jobs.map((j) => j.program))).toEqual(new Set(['pandoc']));
  });

  it('plays a video in a page and an e-book, and has its words elsewhere, as a PDF’s everywhere (1167)', async () => {
    writeFileSync(join(ws, 'novel', 'art', 'tide.mp4'), 'a video');
    writeFileSync(join(ws, 'novel', 'art', 'chart.pdf'), '%PDF-');
    const input = doc('![The tide](art/tide.mp4)\n\nSee ![](art/chart.pdf) here.\n');
    const html = await render(input, 'html');
    const page = readFileSync(html.file!, 'utf8');
    expect(page).toMatch(/<video\s[^>]*src="data:video\/mp4;base64,/);
    expect(page).toContain('chart.pdf');
    expect(page).not.toContain('<embed');
    const word = await render(input, 'docx');
    expect(word.message).toBe('Rendered to Word.');
    expect(entries(word.file!).filter((e) => e.startsWith('word/media/'))).toEqual([]);
    expect(unzip(word.file!, 'word/document.xml')).toMatch(/The tide[^]*chart\.pdf/);
    const epub = await render(input, 'epub');
    expect(entries(epub.file!).some((e) => /^EPUB\/media\/.*\.mpg4$/.test(e))).toBe(true);
  });

  it('names the author it is given in each file\'s details, printed nowhere, where the document names none (0458, 1000 M5)', async () => {
    const named = async (text: string, format: RenderFormat, author = 'Ada "$&" <L> \\ & co') => {
      const input = doc(text);
      rmSync(scratch, { recursive: true, force: true });
      mkdirSync(scratch);
      const r = await pandocRenderer.render(ctx(), { input, format, author });
      expect(r, format).toMatchObject({ ok: true });
      return join(scratch, r.output!);
    };
    const SAID = 'Ada &quot;$&amp;&quot; &lt;L&gt; \\ &amp; co';
    const plain = '---\ntitle: The Coast\n---\n\nThe tide.\n';
    const page = readFileSync(await named(plain, 'html'), 'utf8');
    expect(page.split(SAID)).toHaveLength(2);
    expect(page).toContain(`<meta name="author" content="${SAID}" />`);
    const word = await named(plain, 'docx');
    expect(unzip(word, 'docProps/core.xml')).toContain(`<dc:creator>${SAID}</dc:creator>`);
    expect(unzip(word, 'word/document.xml')).not.toContain('Ada');
    const book = await named(plain, 'epub');
    expect(unzip(book, 'EPUB/content.opf')).toContain(`>${SAID}</dc:creator>`);
    expect(unzip(book, 'EPUB/text/title_page.xhtml')).not.toContain('Ada');
    expect(entries(book)[0]).toBe('mimetype');
    if (typstParts()) expect(readFileSync(await named(plain, 'pdf', 'Ada'), 'latin1')).toMatch(/\/Author\s*\(Ada\)/);

    // One of its own, an empty one, and one its header puts in the page's head.
    const theirs = '---\nauthor: Grace Hopper\n---\n\nThe tide.\n';
    expect(readFileSync(await named(theirs, 'html', 'Ada'), 'utf8')).not.toContain('Ada');
    expect(unzip(await named(theirs, 'docx', 'Ada'), 'docProps/core.xml')).toContain('<dc:creator>Grace Hopper</dc:creator>');
    expect(unzip(await named(theirs, 'epub', 'Ada'), 'EPUB/content.opf')).not.toContain('Ada');
    if (typstParts()) expect(readFileSync(await named(theirs, 'pdf', 'Ada'), 'latin1')).toMatch(/\/Author\s*\(Grace Hopper\)/);
    expect(readFileSync(await named('---\nauthor: ""\n---\n\nThe tide.\n', 'html', 'Ada'), 'utf8')).toContain('content="Ada"');
    expect(readFileSync(await named('---\nheader-includes: |\n  <meta name="author" content="Grace">\n---\n\nThe tide.\n', 'html', 'Ada'), 'utf8')).not.toContain('content="Ada"');
  });

  it('follows the links the host resolved (0182): to a section of the book, or their words alone, an autolink its title', async () => {
    const input = doc('# Arrival {#kuraa-document-1}\n\nSee [doc:a1](doc:a1), the [storm chapter](doc:a1), and <doc:b2> and [the quay](doc:b2). A [site](https://example.org).\n');
    rmSync(scratch, { recursive: true, force: true });
    mkdirSync(scratch);
    const r = await pandocRenderer.render(ctx(), { input, format: 'html', links: { 'doc:a1': { to: '#kuraa-document-1', text: 'The Storm' }, 'doc:b2': { to: null, text: 'The Harbour' } } });
    expect(r.ok).toBe(true);
    const page = readFileSync(join(scratch, r.output!), 'utf8');
    expect(page).toMatch(/<a href="#kuraa-document-1"[^>]*>The Storm<\/a>/);
    expect(page).toMatch(/<a href="#kuraa-document-1"[^>]*>storm chapter<\/a>/);
    expect(page).toMatch(/and The Harbour and the\s+quay\./);
    expect(page).toContain('<a href="https://example.org">site</a>');
    expect(page).not.toContain('doc:');
  });

  it('uses the files its header names: a bibliography, a cover; for a book joined by the host, those beside it', async () => {
    writeFileSync(join(ws, 'novel', 'refs.bib'), '@book{doe, author = {Doe, Jane}, title = {Tides}, year = {1999}}\n');
    const input = doc('---\ntitle: The Coast\nbibliography: refs.bib\ncover-image: art/pixel.png\n---\n\nAs shown [@doe].\n');
    const html = await render(input, 'html');
    expect(html.ok).toBe(true);
    expect(readFileSync(html.file!, 'utf8')).toMatch(/Doe[\s\S]*1999/);
    const epub = await render(input, 'epub');
    expect(epub).toMatchObject({ ok: true, message: 'Rendered to EPUB.' });
    expect(entries(epub.file!)).toContain('EPUB/text/cover.xhtml');
    // Joined by the host (0093) in the render's scratch, which is inside the workspace's .git as the
    // host keeps it, a cover beside it by the name the header gives.
    const hostScratch = join(ws, '.git', 'kuraa', 'cache', 'run', 'render', 'x');
    const joined = join(hostScratch, 'in');
    mkdirSync(joined, { recursive: true });
    writeFileSync(join(joined, 'cover.png'), PIXEL);
    writeFileSync(join(joined, 'book.md'), '---\ntitle: "Book"\ncover-image: "cover.png"\n---\n\n# One\n\n![A pixel](art/pixel.png)\n');
    const book = await pandocRenderer.render(ctx({ scratch: hostScratch }), { input: join(joined, 'book.md'), format: 'epub', resources: [join(ws, 'novel')] });
    expect(book).toMatchObject({ ok: true, message: 'Rendered to EPUB.' });
    expect(entries(join(hostScratch, book.output!))).toContain('EPUB/text/cover.xhtml');
    expect(asked).toContain('novel/art/pixel.png');
  });

  it('reads the workspace’s own bibliography the host names (0195) with the header’s, whose file wins a key both hold', async () => {
    mkdirSync(join(ws, '.kuraa'), { recursive: true });
    writeFileSync(join(ws, '.kuraa', 'references.json'), JSON.stringify([
      { id: 'hall', type: 'book', title: 'Refuge', author: [{ family: 'Hall' }], issued: { 'date-parts': [[2017]] } },
      { id: 'doe', type: 'book', title: 'Not this one', author: [{ family: 'Workspace' }], issued: { 'date-parts': [[2001]] } },
    ]));
    writeFileSync(join(ws, 'novel', 'refs.bib'), '@book{doe, author = {Doe, Jane}, title = {Tides}, year = {1999}}\n');
    const own = join(ws, '.kuraa', 'references.json');
    const go = async (text: string) => {
      rmSync(scratch, { recursive: true, force: true });
      mkdirSync(scratch);
      const r = await pandocRenderer.render(ctx(), { input: doc(text), format: 'html', bibliography: [own] });
      expect(r.ok).toBe(true);
      return { page: readFileSync(join(scratch, r.output!), 'utf8'), message: r.message };
    };
    // No header naming one: the workspace's alone, and nothing said of a file missing.
    const alone = await go('As shown [@hall].\n');
    expect(alone.page).toMatch(/Hall[\s\S]*2017/);
    expect(alone.message).not.toMatch(/not found/);
    // With the header's: both read, a key both hold the header's file's.
    const both = (await go('---\nbibliography: refs.bib\n---\n\nAs shown [@hall] and [@doe].\n')).page;
    expect(both).toMatch(/Hall[\s\S]*2017/);
    expect(both).toMatch(/Doe[\s\S]*1999/);
    expect(both).not.toContain('Not this one');
    expect(asked).toContain('.kuraa/references.json');
  });

  it.skipIf(!typstParts())('makes a PDF with Typst', async () => {
    const pdf = await render(doc('---\ntitle: The Coast\n---\n\n# Arrival\n\n![A pixel](art/pixel.png)\n'), 'pdf');
    expect(pdf).toMatchObject({ ok: true, message: 'Rendered to PDF.' });
    expect(readFileSync(pdf.file!).subarray(0, 5).toString()).toBe('%PDF-');
    // There, Typst given the copies and what pandoc wrote for it, and nothing of the scratch folder's own.
    const typst = jobs?.jobs.findLast((j) => j.program === 'typst');
    if (jobs) expect(Object.keys(typst!.files).sort()).toEqual(['out/document.typ', 'work/ws/novel/a.md', 'work/ws/novel/art/pixel.png'].sort());
  });

  it.skipIf(!typstParts())('breaks a table longer than a page across pages in a PDF', async () => {
    // 80 rows, about three pages: kept whole (as pandoc's figure is by default), it went to a page of its own after its
    // heading's, and ran off that page's bottom: two pages in all.
    const rows = Array.from({ length: 80 }, (_, i) => `| Row ${i} | Words in row ${i}. |`).join('\n');
    const pdf = await render(doc(`# Long\n\n| Name | Words |\n|---|---|\n${rows}\n`), 'pdf');
    expect(pdf).toMatchObject({ ok: true, message: 'Rendered to PDF.' });
    const pages = Math.max(...[...readFileSync(pdf.file!, 'latin1').matchAll(/\/Count (\d+)/g)].map((m) => Number(m[1])));
    expect(pages).toBeGreaterThanOrEqual(3);
  });

  // 0130: images placed (fig-align) and columns, in each format.
  const LAID_OUT = '![Right](art/pixel.png){width=40% fig-align=right}\n\n![](art/pixel.png){width=20%}\n\n'
    + ':::: columns\n::: {.column width=30%}\nLeft words.\n:::\n\n::: {.column width=70%}\nRight words.\n:::\n::::\n';

  it('places images and puts columns side by side in HTML and EPUB', async () => {
    const input = doc(LAID_OUT);
    const page = readFileSync((await render(input, 'html')).file!, 'utf8');
    expect(page).toMatch(/<figure style="text-align:right;margin-left:0;margin-right:0">/);
    expect(page).toMatch(/style="width:40.0%"/);
    // An image without a caption, alone on its line: centred, as in the editor.
    expect(page).toMatch(/<div style="text-align:center">\s*<p><img [^>]*style="width:20.0%"/);
    expect(page).toMatch(/<div class="columns" style="display:flex;gap:1.5em;align-items:flex-start">\s*<div class="column" style="flex:30 1 0;min-width:0">\s*<p>Left words.<\/p>/);
    const epub = await render(input, 'epub');
    expect(epub.ok).toBe(true);
    const chapter = entries(epub.file!).find((e) => /^EPUB\/text\/ch\d+\.xhtml$/.test(e))!;
    expect(unzip(epub.file!, chapter)).toContain('style="flex:70 1 0;min-width:0"');
  });

  it('places images and puts columns side by side in Word: placement styles aligned, columns a table without borders', async () => {
    const word = await render(doc(LAID_OUT), 'docx');
    expect(word.ok).toBe(true);
    const body = unzip(word.file!, 'word/document.xml');
    expect(body).toContain('<w:pStyle w:val="ImageRight" />');
    expect(body).toContain('<w:pStyle w:val="ImageCaptionRight" />');
    expect(body).toContain('<w:pStyle w:val="ImageCentre" />');
    expect(body).toMatch(/<w:tbl>[\s\S]*Left words[\s\S]*Right words[\s\S]*<\/w:tbl>/);
    expect(body).toContain('<w:tblLook w:firstRow="0"');
    const styles = unzip(word.file!, 'word/styles.xml');
    expect(styles).toMatch(/w:styleId="ImageRight">[\s\S]*?<w:jc w:val="right" \/>/);
    expect(styles).toMatch(/w:styleId="ImageCaptionRight">[\s\S]*?<w:basedOn w:val="ImageCaption" \/>[\s\S]*?<w:jc w:val="right" \/>/);
    expect(styles).toMatch(/w:styleId="ImageCentre">[\s\S]*?<w:jc w:val="center" \/>/);
  });

  it.skipIf(!typstParts())('places images and puts columns side by side in a PDF: Typst’s figure placement and grid', async () => {
    const pdf = await render(doc(LAID_OUT), 'pdf');
    expect(pdf).toMatchObject({ ok: true, message: 'Rendered to PDF.' });
    const typ = readFileSync(join(scratch, 'out', 'document.typ'), 'utf8');
    expect(typ).toMatch(/#\[#show figure: set align\(right\)\s*#figure\(image\("[^"]*pixel\.png", width: 40\.0%/);
    expect(typ).toMatch(/#align\(center\)\[\s*#box\(image\("[^"]*pixel\.png", width: 20\.0%/);
    expect(typ).toMatch(/#grid\(columns: \(30fr, 70fr\), column-gutter: 1\.5em,\s*\[\s*Left words\.\s*\],\s*\[\s*Right words\.\s*\],\s*\)/);
  });

  // 0448: images cropped, the picture kept whole, in each format. The pixel is square: cut 20% across and half down,
  // what shows is 0.8 wide to 0.5 tall.
  const CROPPED = '![Coast](art/pixel.png "The title"){width=40% crop="10% 20% 40% 0%"}\n\nA ![](art/pixel.png){crop=25%} inline.\n';

  it('crops images in HTML and EPUB: a frame as tall as what shows, the picture whole inside it', async () => {
    const input = doc(CROPPED);
    const page = readFileSync((await render(input, 'html')).file!, 'utf8');
    expect(page).toContain('<span class="kuraa-crop" style="display:inline-block;vertical-align:bottom;overflow:hidden;width:40%;max-width:100%"><span style="display:block;position:relative;padding-top:62.5%"><span style="position:absolute;display:block;width:125%;height:200%;left:0%;top:-20%"><img');
    expect(page).toMatch(/<img src="data:image\/png;base64,[^"]+" title="The title" style="position:absolute;max-width:none;left:50%;top:50%;width:100%;height:100%;transform:translate\(-50%,-50%\)"/);
    // With no width, its own less what is cut: half of a pixel.
    expect(page).toContain('width:0.5px;max-width:100%"><span style="display:block;position:relative;padding-top:100%">');
    expect(page).not.toContain('crop=');
    const epub = await render(input, 'epub');
    expect(epub.ok).toBe(true);
    const chapter = entries(epub.file!).find((e) => /^EPUB\/text\/ch\d+\.xhtml$/.test(e))!;
    expect(unzip(epub.file!, chapter)).toContain('padding-top:62.5%');
  });

  it('crops images in Word by Word’s own crop, the title as it was, the size what shows', async () => {
    const word = await render(doc(CROPPED), 'docx');
    expect(word.ok).toBe(true);
    const body = unzip(word.file!, 'word/document.xml');
    expect(body).not.toContain('kuraa-crop');
    expect(body).toContain('title="The title"');
    expect(body).toMatch(/<a:blip r:embed="[^"]+" \/><a:srcRect l="0" t="10000" r="20000" b="40000" \/><a:stretch>/);
    expect(body).toContain('<a:srcRect l="25000" t="25000" r="25000" b="25000" />');
    const [cx, cy] = /<wp:extent cx="(\d+)" cy="(\d+)"/.exec(body)!.slice(1).map(Number) as [number, number];
    expect(cy / cx).toBeCloseTo(0.625, 3);
  });

  it.skipIf(!typstParts())('crops images in a PDF: a box clipping the picture, laid out by Typst', async () => {
    const pdf = await render(doc(CROPPED), 'pdf');
    expect(pdf).toMatchObject({ ok: true, message: 'Rendered to PDF.' });
    const typ = readFileSync(join(scratch, 'out', 'document.typ'), 'utf8');
    expect(typ).toContain('let w = size.width * 0.4');
    expect(typ).toMatch(/box\(clip: true, width: w, height: ih \* 0\.5, place\(top \+ left, dx: -iw \* 0, dy: -ih \* 0\.1, pic\)\)/);
    expect(typ).toMatch(/let pic = image\("[^"]*pixel\.png", width: iw, height: ih, alt: "Coast"\)/);
    expect(typ).toContain('let w = calc.min(size.width, measure(image(');
  });

  // 0449: images turned, the picture kept as it is, in each format; a turned image cropped as it is shown. The picture is
  // twice as wide as it is tall: a quarter turn makes it twice as tall as wide.
  const WIDE = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAADUlEQVR4nGM4oQEEJwAHrwIxhE/biwAAAABJRU5ErkJggg==', 'base64');
  const TURNED = '![Tall](art/wide.png){width=30% rotate=90}\n\nA ![](art/wide.png){rotate=270 crop="0% 0% 50% 0%"} square.\n';
  const turned = () => {
    writeFileSync(join(ws, 'novel', 'art', 'wide.png'), WIDE);
    return doc(TURNED);
  };

  it('turns images in HTML: the picture turned about its middle in a frame of its turned shape', async () => {
    const page = readFileSync((await render(turned(), 'html')).file!, 'utf8');
    expect(page).toContain('width:30%;max-width:100%"><span style="display:block;position:relative;padding-top:200%"><span style="position:absolute;display:block;width:100%;height:100%;left:0%;top:0%"><img');
    expect(page).toContain('style="position:absolute;max-width:none;left:50%;top:50%;width:200%;height:50%;transform:translate(-50%,-50%) rotate(90deg)"');
    // Turned, then its bottom half cut: a square, a pixel wide.
    expect(page).toContain('width:1px;max-width:100%"><span style="display:block;position:relative;padding-top:100%">');
    expect(page).toContain('rotate(270deg)');
    expect(page).not.toContain('rotate=');
  });

  it('turns images in Word by Word’s own turn, its crop turned back, the room in its line what shows', async () => {
    const word = await render(turned(), 'docx');
    expect(word.ok).toBe(true);
    const body = unzip(word.file!, 'word/document.xml');
    expect(body).not.toContain('kuraa-crop');
    expect(body).toContain('<a:xfrm rot="5400000">');
    expect(body).toContain('<a:xfrm rot="16200000">');
    // The shape keeps its unturned shape (wide), its line's room made tall.
    const [cx, cy] = /<wp:extent cx="(\d+)" cy="(\d+)"/.exec(body)!.slice(1).map(Number) as [number, number];
    expect(cx / cy).toBeCloseTo(2, 3);
    const [b, l, r, t] = /<wp:effectExtent b="(-?\d+)" l="(-?\d+)" r="(-?\d+)" t="(-?\d+)" \/>/.exec(body)!.slice(1).map(Number) as [number, number, number, number];
    for (const v of [b, t, -l, -r]) expect(Math.abs(v - (cx - cy) / 2)).toBeLessThanOrEqual(1);
    // Its bottom cut once turned a quarter anticlockwise is the picture's left.
    expect(body).toContain('<a:srcRect l="50000" t="0" r="0" b="0" />');
  });

  it.skipIf(!typstParts())('turns images in a PDF: Typst’s rotate, its room made for it, clipped', async () => {
    const pdf = await render(turned(), 'pdf');
    expect(pdf).toMatchObject({ ok: true, message: 'Rendered to PDF.' });
    const typ = readFileSync(join(scratch, 'out', 'document.typ'), 'utf8');
    expect(typ).toMatch(/let pic = rotate\(90deg, reflow: true, image\("[^"]*wide\.png", width: ih, height: iw, alt: "Tall"\)\)/);
    expect(typ).toMatch(/let w = calc\.min\(size\.width, measure\(image\("[^"]*wide\.png"\)\)\.height \* 1\)/);
  });

  // 0501: figures, tables, equations, sections and theorems numbered, as the editor numbers them, and referred to.
  const NUMBERED = '---\nlof: true\nlot: true\n---\n\n# Preface {- #sec-preface}\n\n# Results {#sec-results}\n\n![A pixel](art/pixel.png){#fig-pixel}\n\n'
    + '| a | b |\n|---|---|\n| 1 | 2 |\n\n: Counts {#tbl-counts}\n\n$$\nE = mc^2\n$$ {#eq-energy}\n\n'
    + '::: {#thm-line}\n## Line\nA line is straight.\n:::\n\n'
    + 'See @fig-pixel, [@tbl-counts], @eq-energy, @sec-results, @sec-preface and @thm-line; also @fig-missing.\n';

  it('numbers what is labelled and refers to it in HTML: captions, an equation’s number, a theorem, lists, links', async () => {
    const html = await render(doc(NUMBERED), 'html');
    expect(html.ok).toBe(true);
    const page = readFileSync(html.file!, 'utf8').replace(/\s+/g, ' ');
    expect(page).toMatch(/<figcaption[^>]*><strong>Figure 1:<\/strong> A pixel/);
    expect(page).toMatch(/<caption><strong>Table 1:<\/strong> Counts/);
    expect(page).toMatch(/id="eq-energy"[\s\S]*<math[\s\S]*\(1\)/);
    // In italic, as LaTeX's plain style has a theorem (0498).
    expect(page).toContain('<strong>Theorem 1 (Line).</strong> <em>A line is straight.</em>');
    expect(page).toContain('<a href="#fig-pixel">Figure 1</a>');
    expect(page).toContain('<a href="#tbl-counts">Table 1</a>');
    expect(page).toContain('<a href="#eq-energy">Equation 1</a>');
    expect(page).toContain('<a href="#sec-results">Section 1</a>');
    // Marked as not numbered: not counted, and said by its title (1117).
    expect(page).toContain('<a href="#sec-preface">Preface</a>');
    expect(page).toContain('<a href="#thm-line">Theorem 1</a>');
    expect(page).toContain('<strong>?@fig-missing</strong>');
    expect(page).toMatch(/List of Figures[\s\S]*Figure 1: A pixel[\s\S]*List of Tables[\s\S]*Table 1: Counts/);
    expect(html.message).toContain('#fig-missing');
    // No citation of a label, nor a bibliography made for one.
    expect(page).not.toContain('(fig-pixel?)');
  });

  it('numbers what is labelled in Word, and in a PDF Typst makes with no numbers of its own', async () => {
    const word = await render(doc(NUMBERED), 'docx');
    expect(word.ok).toBe(true);
    const body = unzip(word.file!, 'word/document.xml');
    expect(body).toContain('Figure 1:');
    expect(body).toContain('Table 1:');
    expect(body).toContain('Theorem 1');
    expect(body).toContain('(1)');
    if (!typstParts()) return;
    const pdf = await render(doc(NUMBERED), 'pdf');
    expect(pdf.ok).toBe(true);
    expect(pdf.message).toMatch(/^Rendered to PDF\. Nothing in the document is labelled #fig-missing/);
    expect(readFileSync(pdf.file!).subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('numbers within each chapter where the header asks (1115): one not numbered goes on from the chapter before, and before the first none is named', async () => {
    const page = readFileSync((await render(doc('---\nlof: true\ncrossref:\n  chapters: true\n---\n\n# Preface {-}\n\n![Before](art/pixel.png){#fig-before}\n\n'
      + '# Arrival\n\n![Quay](art/pixel.png){#fig-quay}\n\n## The boat\n\n![Boat](art/pixel.png){#fig-boat}\n\n'
      + '# Departure\n\n::: {#fig-both}\n![One](art/pixel.png){#fig-one}\n\n![Two](art/pixel.png){#fig-two}\n\nBoth\n:::\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n: Counts {#tbl-counts}\n\n$$\nE = mc^2\n$$ {#eq-energy}\n\n'
      + '# Afterword {-}\n\n![After](art/pixel.png){#fig-after}\n\nSee @fig-boat, @fig-two, @tbl-counts and @eq-energy.\n'), 'html')).file!, 'utf8').replace(/\s+/g, ' ');
    expect([...page.matchAll(/<strong>(Figure|Table) ([\d.]+):<\/strong> (\w+)/g)].map((m) => `${m[1]} ${m[2]} ${m[3]}`)).toEqual([
      'Figure 1 Before', 'Figure 1.1 Quay', 'Figure 1.2 Boat', 'Figure 2.1 Both', 'Table 2.1 Counts', 'Figure 2.2 After',
    ]);
    expect(page).toContain('See <a href="#fig-boat">Figure 1.2</a>, <a href="#fig-two">Figure 2.1 (b)</a>, <a href="#tbl-counts">Table 2.1</a> and <a href="#eq-energy">Equation 2.1</a>.');
    expect(page).toMatch(/List of Figures[\s\S]*Figure 1\.2: Boat[\s\S]*Figure 2\.1: Both/);
    expect(page).toContain('(2.1)');
  });

  // 1115: a book's front matter, as Compile joins it.
  const FRONT = `---\ntitle: The Coast\ntoc: true\nlof: true\n---\n\n::: {#d1 .${FRONT_MATTER}}\n::: text-center\nFor M.^[Her note.]\n:::\n:::\n\n::: {#d2 .${FRONT_MATTER}}\n## Aside\n\nAll alike.\n:::\n\n`
    + 'It began.\n\n# Arrival\n\n![Quay](art/pixel.png){#fig-quay}\n\nSee [whose](#d1).\n';
  /** Each of these in the text, in this order. */
  const inOrder = (text: string, ...parts: string[]) => {
    const at = parts.map((p) => text.indexOf(p));
    expect(at.every((x, i) => x >= 0 && (!i || x > at[i - 1]!)), JSON.stringify(Object.fromEntries(parts.map((p, i) => [p, at[i]])))).toBe(true);
  };

  it('puts a book’s front matter between its title and its contents, none of it in them, in HTML and EPUB (1115)', async () => {
    const page = readFileSync((await render(doc(FRONT), 'html')).file!, 'utf8');
    inOrder(page, '<h1 class="title">', 'For M.', 'All alike.', '<nav id="TOC"', 'List of Figures', 'It began.');
    expect(/<nav id="TOC"[\s\S]*?<\/nav>/.exec(page)![0]).not.toContain('Aside');
    expect(page).not.toContain('kuraa-contents');
    const epub = (await render(doc(FRONT.replace('lof: true\n', '')), 'epub')).file!;
    expect(entries(epub)[0]).toBe('mimetype');
    const spine = [...unzip(epub, 'EPUB/content.opf').matchAll(/<itemref idref="([^"]+)"/g)].map((m) => m[1]);
    expect(spine).toEqual(['title_page_xhtml', 'ch001_xhtml', 'ch002_xhtml', 'nav', 'ch003_xhtml', 'ch004_xhtml']);
    const dedication = unzip(epub, 'EPUB/text/ch001.xhtml');
    expect(dedication).toContain('<body epub:type="frontmatter">');
    expect(dedication).toContain('Her note.');
    expect(dedication).not.toContain('<h1');
    // What begins the text with no heading is a chapter of its own, by the book's title, as where nothing is before it.
    expect(unzip(epub, 'EPUB/text/ch003.xhtml')).toMatch(/<h1 class="unnumbered">The Coast<\/h1>\s*<p>It began\./);
    const nav = unzip(epub, 'EPUB/nav.xhtml');
    expect(nav).toContain('Arrival');
    expect(nav).not.toContain('Aside');
  });

  it('puts a book’s front matter on pages of its own in Word and in a PDF, its notes kept (1115)', async () => {
    const word = (await render(doc(FRONT), 'docx')).file!;
    const body = unzip(word, 'word/document.xml');
    inOrder(body, 'The Coast', '<w:br w:type="page" />', 'For M.', 'All alike.', 'w:val="Table of Contents"', 'List of Figures', 'It began.');
    expect(body.match(/<w:br w:type="page" \/>/g)).toHaveLength(3);
    expect(body).not.toContain('kuraa-contents');
    // One list of figures: not pandoc's own too, which it gives Word where a header says `lof`.
    expect(body).not.toContain('w:docPartGallery w:val="List of Figures"');
    expect(unzip(word, 'word/footnotes.xml')).toContain('Her note.');
    if (!typstParts()) return;
    expect(await render(doc(FRONT), 'pdf')).toMatchObject({ ok: true, message: 'Rendered to PDF.' });
    const typ = readFileSync(join(scratch, 'out', 'document.typ'), 'utf8');
    inOrder(typ, '#show: doc => conf(', '#pagebreak()', 'For M.', 'All alike.', '#outline(\n  title: auto', 'List of Figures', 'It began.');
    expect(typ).toContain('#heading(level: 2, outlined: false, numbering: none)[Aside]');
  });

  // 1116: a book's parts, and its headings' numbers on a line of their own, as Compile joins it.
  const BOOK = '---\ntitle: The Coast\ntoc: true\ncrossref:\n  chapters: true\n---\n\n'
    + `# Part I[: ]{.${NUMBER_LINE}}The Shore {#p1 .${PART} .unnumbered}\n\nOf the shore.\n\n# Chapter One[: ]{.${NUMBER_LINE}}Arrival {#sec-arrival}\n\n![Quay](art/pixel.png){#fig-quay}\n\n`
    + `# Part II[: ]{.${NUMBER_LINE}}The Sea {.${PART} .unnumbered}\n\n# Chapter Two[: ]{.${NUMBER_LINE}}Departure {#sec-departure}\n\n![Tide](art/pixel.png){#fig-tide}\n\nSee [the shore](#p1), @sec-departure and @fig-tide.\n`;

  it('puts a book’s parts above its chapters, counted apart, and a number on its line in the heading, not in the contents, in HTML and EPUB (1116)', async () => {
    const page = readFileSync((await render(doc(BOOK), 'html')).file!, 'utf8').replace(/\s+/g, ' ');
    const contents = /<nav id="TOC"[\s\S]*?<\/nav>/.exec(page)![0].replace(/<[^>]*>/g, '');
    inOrder(contents, 'Part I: The Shore', 'Chapter One: Arrival', 'Part II: The Sea', 'Chapter Two: Departure');
    expect(page).toMatch(/<div style="break-before:page"><\/div> <h1 class="kuraa-part unnumbered text-center" style="[^"]*text-align:center" id="p1">Part I<br \/>The Shore<\/h1> <p>Of the shore\.<\/p> <div style="break-before:page"><\/div> <h1 id="sec-arrival">Chapter One<br \/>Arrival<\/h1>/);
    expect(page).toContain('<strong>Figure 2.1:</strong> Tide');
    expect(page).toContain('<a href="#sec-departure">Section 2</a> and <a href="#fig-tide">Figure 2.1</a>');
    // Every heading numbered: a part is not, and the chapters go on through it.
    const numbered = readFileSync((await render(doc(BOOK.replace('toc: true', 'number-sections: true')), 'html')).file!, 'utf8').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ');
    inOrder(numbered, ' Part IThe Shore', '1 Chapter OneArrival', ' Part IIThe Sea', '2 Chapter TwoDeparture');
    const epub = (await render(doc(BOOK), 'epub')).file!;
    expect(entries(epub)[0]).toBe('mimetype');
    expect(unzip(epub, 'EPUB/nav.xhtml').replace(/<[^>]*>/g, '')).toMatch(/Part I: The Shore\s*Chapter One: Arrival\s*Part II: The Sea\s*Chapter Two: Departure/);
    // On a page of its own, with its own words, which are not centred with it.
    const part = unzip(epub, 'EPUB/text/ch001.xhtml');
    expect(part).toMatch(/<section [^>]*epub:type="part">\s*<h1 [^>]*text-align:center">Part I<br \/>The Shore<\/h1>\s*<p>Of the shore\.<\/p>\s*<\/section>/);
    expect(unzip(epub, 'EPUB/text/ch002.xhtml')).toContain('Chapter One<br />Arrival</h1>');
  });

  it('puts a book’s parts on pages of their own in Word and in a PDF, and a number on its line (1116)', async () => {
    const begins = (xml: string) => [...xml.matchAll(/<w:p>(?:(?!<w:p>)[\s\S])*?<w:pageBreakBefore \/>(<w:spacing w:before="3600" \/><w:jc w:val="center" \/>)?(?:(?!<w:p>)[\s\S])*?<\/w:p>/g)].map((m) => `${m[1] ? 'part ' : ''}${m[0].replace(/<w:br \/>/g, '/').replace(/<[^>]*>/g, '')}`);
    const body = unzip((await render(doc(BOOK), 'docx')).file!, 'word/document.xml');
    expect(begins(body)).toEqual(['part Part I /The Shore', 'Chapter One /Arrival', 'part Part II /The Sea', 'Chapter Two /Departure']);
    expect(body).not.toContain('<!--kuraa');
    // After front matter and no contents, one page's end, not two with an empty page between.
    const front = unzip((await render(doc(BOOK.replace('toc: true\n', '').replace('---\n\n#', `---\n\n::: {.${FRONT_MATTER}}\nFor M.\n:::\n\n#`)), 'docx')).file!, 'word/document.xml');
    expect(front.match(/<w:br w:type="page" \/>/g)).toHaveLength(1);
    expect(begins(front)[0]).toBe('part Part I /The Shore');
    if (!typstParts()) return;
    expect(await render(doc(BOOK), 'pdf')).toMatchObject({ ok: true, message: 'Rendered to PDF.' });
    const typ = readFileSync(join(scratch, 'out', 'document.typ'), 'utf8');
    inOrder(typ, '#show outline:', '#outline(', '#pagebreak(weak: true)\n#v(30%)', '<p1>', 'Of the shore.\n\n#pagebreak(weak: true)\n= Chapter One#[#text[:]<kuraa-number-line>] Arrival');
  });

  // 0498: callouts, theorems' names, proofs and epigraphs, as the editor draws them.
  const BLOCKS = '::: {.callout-warning title="Mind the gap"}\nKeep back.\n:::\n\n::: callout-tip\n## Try this\nA tip.\n:::\n\n'
    + '::: {#def-line name="Line"}\nA line is straight.\n:::\n\n::: proof\nObvious.\n:::\n\n'
    + '::: epigraph\nAll happy families are alike.\n\nTolstoy\n:::\n';

  it('draws callouts, proofs and epigraphs in HTML, and names a theorem by its name', async () => {
    const html = await render(doc(BLOCKS), 'html');
    expect(html.ok).toBe(true);
    const page = readFileSync(html.file!, 'utf8').replace(/\s+/g, ' ');
    // A box in its colour, its title in it; a heading it starts with as its title.
    // Its title said once, not again as the box's tooltip.
    expect(page).toMatch(/<div class="callout-warning" style="border-left:3px solid #[0-9a-f]{6};background:#[0-9a-f]{6};[^"]*"> <p><span class="orange" style="color:#[0-9a-f]{6}"><strong>Mind the gap<\/strong><\/span><\/p> <p>Keep back.<\/p>/);
    expect(page).toMatch(/<span class="green" style="color:#[0-9a-f]{6}"><strong>Try this<\/strong><\/span><\/p> <p>A tip.<\/p>/);
    expect(page).not.toContain('<h2');
    // A definition upright, named.
    expect(page).toContain('<div id="def-line"> <p><strong>Definition 1 (Line).</strong> A line is straight.');
    expect(page).toMatch(/<em>Proof.<\/em> Obvious.<span style="float:right">∎<\/span>/);
    expect(page).toMatch(/<div class="epigraph" style="margin:1em 0 1.5em 35%"> <p><em>All happy families are alike.<\/em><\/p> <div class="text-right" style="text-align:right"> <p>Tolstoy<\/p>/);
  });

  it('draws callouts, proofs and epigraphs in Word and in a PDF', async () => {
    const word = await render(doc(BLOCKS), 'docx');
    expect(word.ok).toBe(true);
    const body = unzip(word.file!, 'word/document.xml');
    expect(body).toContain('Mind the gap');
    expect(body).toContain('∎');
    expect(body).toMatch(/Tolstoy/);
    if (!typstParts()) return;
    const pdf = await render(doc(BLOCKS), 'pdf');
    expect(pdf).toMatchObject({ ok: true, message: 'Rendered to PDF.' });
    const typ = readFileSync(join(scratch, 'out', 'document.typ'), 'utf8');
    expect(typ).toMatch(/#block\(width: 100%, inset: \(x: 10pt, y: 8pt\), radius: 3pt, fill: rgb\("#[0-9a-f]{6}"\), stroke: \(left: 3pt \+ rgb\("#[0-9a-f]{6}"\)\)\)\[/);
    expect(typ).toContain('#h(1fr)∎');
    expect(typ).toContain('#pad(left: 35%)[');
  });

  // 0499: what the document makes, where it is written: its contents, references, lists and glossary.
  const MADE = '---\nbibliography: refs.bib\n---\n\n::: toc\n:::\n\n# Arrival\n\nAs shown [@doe], with @gls-mean-free-path.\n\n'
    + '![A pixel](art/pixel.png){#fig-pixel}\n\n## The boats {.unlisted}\n\n::: {.callout-note}\n## Aside\nNot listed.\n:::\n\n'
    + '# Terms\n\n::: glossary\nZeta\n: Last.\n\nMean free path\n: How far.\n:::\n\n::: lof\n:::\n\n::: {#refs}\n:::\n\nAfter the references.\n';

  it('makes the contents, the references, a list of figures and a glossary where they are written, in HTML', async () => {
    writeFileSync(join(ws, 'novel', 'refs.bib'), '@book{doe, author = {Doe, Jane}, title = {Tides}, year = {1999}}\n');
    const html = await render(doc(MADE), 'html');
    expect(html.ok).toBe(true);
    const page = readFileSync(html.file!, 'utf8').replace(/\s+/g, ' ');
    // The contents: its title, the headings listed and linked, not one marked unlisted nor a callout's.
    // (Pandoc writes a div starting with a heading as a section.)
    expect(page).toMatch(/<section class="[^"]*toc"> <h1 class="unnumbered unlisted">Contents<\/h1> <ul> <li><a href="#arrival">Arrival<\/a><\/li> <li><a href="#terms">Terms<\/a><\/li> <\/ul> <\/section>/);
    // The glossary sorted, its terms referred to by their words.
    expect(page).toMatch(/<a href="#gls-mean-free-path">Mean free path<\/a>/);
    expect(page.indexOf('id="gls-mean-free-path"')).toBeLessThan(page.indexOf('id="gls-zeta"'));
    // The figures listed where `::: lof` is, its title given.
    expect(page).toMatch(/<section class="[^"]*lof"> <h1 class="unnumbered unlisted">List of Figures<\/h1> <ul> <li><a href="#fig-pixel">Figure 1: A pixel<\/a><\/li>/);
    // The references where `::: {#refs}` is, before what follows it, titled.
    expect(page).toMatch(/<h1 class="unnumbered">References<\/h1>[\s\S]*Doe[\s\S]*Tides[\s\S]*After the references\./);
  });

  it('makes the contents an outline in a PDF, and a list in Word', async () => {
    writeFileSync(join(ws, 'novel', 'refs.bib'), '@book{doe, author = {Doe, Jane}, title = {Tides}, year = {1999}}\n');
    const word = await render(doc(MADE), 'docx');
    expect(word.ok).toBe(true);
    const body = unzip(word.file!, 'word/document.xml');
    expect(body).toContain('Contents');
    expect(body).toContain('Tides');
    if (!typstParts()) return;
    const pdf = await render(doc(MADE), 'pdf');
    expect(pdf).toMatchObject({ ok: true, message: 'Rendered to PDF.' });
    expect(readFileSync(join(scratch, 'out', 'document.typ'), 'utf8')).toContain('#outline(title: none, depth: 3)');
  });

  // 1159: an index of the terms marked in the text, where it is written.
  const INDEXED = '::: toc\n:::\n\n::: lof\n:::\n\n```{=typst}\n#pagebreak()\n```\n\n# The [harbour]{.index}\n\nAn [*old* boat]{.index entry="Boats, old"}, and a [Zephyr]{.index}.\n\n'
    + '```{=typst}\n#pagebreak()\n```\n\nThe [Harbour]{.index} again, and the [harbour]{.index}.\n\n![A [lamp]{.index}](art/pixel.png){#fig-lamp}\n\nSee @fig-lamp.\n\n::: index\n:::\n';

  it('makes an index of the terms marked, in order, each once: links to its places, in HTML', async () => {
    const page = readFileSync((await render(doc(INDEXED), 'html')).file!, 'utf8').replace(/\s+/g, ' ');
    const made = page.slice(page.indexOf('>Index</h1>'));
    expect(made).toMatch(/<p><a href="#index-\d">Boats, old<\/a><\/p> <p>harbour, <a href="#index-1">1<\/a>, <a href="#index-\d">2<\/a>, <a href="#index-\d">3<\/a><\/p> <p><a href="#index-\d">lamp<\/a><\/p> <p><a href="#index-\d">Zephyr<\/a><\/p>/);
    // Each place once, though a heading and a caption are written again in the lists.
    for (let n = 1; n <= 6; n++) expect(page.match(new RegExp(`id="index-${n}"`, 'g'))).toHaveLength(1);
    expect(page).not.toContain('id="index-7"');
    expect(page).not.toContain('data-entry');
  });

  it.skipIf(!typstParts())('gives the index its pages in a PDF, each once', async () => {
    const pdf = await render(doc(INDEXED), 'pdf');
    expect(pdf).toMatchObject({ ok: true, message: 'Rendered to PDF.' });
    const typ = readFileSync(join(scratch, 'out', 'document.typ'), 'utf8');
    expect(typ).toContain('par[#"Boats, old", #pages(("index-2",))]');
    expect(typ).toMatch(/par\[#"harbour", #pages\(\("index-1", "index-\d", "index-\d",\)\)\]/);
    if (process.env.KURAA_KEEP_PDF) copyFileSync(pdf.file!, process.env.KURAA_KEEP_PDF);
  });

  // 0439: text colours, backgrounds and alignment by named classes, in each format.
  const LOOKS = 'A [red words]{.red} and [**marked**]{.yellow-background} here.\n\n::: text-center\nCentred words.\n:::\n\n# Right {.text-right}\n';

  it('colours and aligns in HTML and EPUB: inline styles, the classes kept', async () => {
    const input = doc(LOOKS);
    const page = readFileSync((await render(input, 'html')).file!, 'utf8');
    expect(page).toContain('<span class="red" style="color:#c0352f">red words</span>');
    expect(page).toContain('<span class="yellow-background" style="background-color:#faefc2"><strong>marked</strong></span>');
    expect(page).toMatch(/<div class="text-center" style="text-align:center">\s*<p>Centred words.<\/p>/);
    expect(page).toMatch(/<h1[^>]*class="text-right"[^>]*style="text-align:right"/);
    const epub = await render(input, 'epub');
    expect(epub.ok).toBe(true);
    const chapter = entries(epub.file!).find((e) => /^EPUB\/text\/ch\d+\.xhtml$/.test(e))!;
    expect(unzip(epub.file!, chapter)).toContain('style="color:#c0352f"');
  });

  it('colours and aligns in Word: character styles coloured, a paragraph style aligned', async () => {
    const word = await render(doc(LOOKS), 'docx');
    expect(word.ok).toBe(true);
    const body = unzip(word.file!, 'word/document.xml');
    expect(body).toContain('<w:rStyle w:val="RedText" />');
    expect(body).toContain('<w:rStyle w:val="YellowBackground" />');
    expect(body).toContain('<w:pStyle w:val="TextCentre" />');
    const styles = unzip(word.file!, 'word/styles.xml');
    expect(styles).toMatch(/w:styleId="RedText">[\s\S]*?<w:color w:val="C0352F" \/>/);
    expect(styles).toMatch(/w:styleId="YellowBackground">[\s\S]*?<w:shd w:val="clear" w:color="auto" w:fill="FAEFC2" \/>/);
    expect(styles).toMatch(/w:styleId="TextCentre">[\s\S]*?<w:jc w:val="center" \/>/);
    // A heading's own alignment on its paragraph, its Heading style kept, as pandoc gives it no custom style.
    expect(body).toMatch(/<w:p><w:pPr><w:pStyle w:val="Heading1" \/><w:jc w:val="right" \/><\/w:pPr>(?:(?!<\/w:p>)[\s\S])*Right/);
    expect(body).not.toContain('kuraa-align');
  });

  it('aligns a heading in Word that the Alignment menu put in an aligned div, as HTML and PDF do', async () => {
    const word = await render(doc('::: text-center\n## Centred heading\n\nCentred words.\n:::\n\n::: text-justify\n### Justified heading\n:::\n\n## Left alone\n'), 'docx');
    expect(word.ok).toBe(true);
    const body = unzip(word.file!, 'word/document.xml');
    expect(body).toMatch(/<w:pStyle w:val="Heading2" \/><w:jc w:val="center" \/><\/w:pPr>(?:(?!<\/w:p>)[\s\S])*Centred heading/);
    expect(body).toMatch(/<w:pStyle w:val="Heading3" \/><w:jc w:val="both" \/><\/w:pPr>(?:(?!<\/w:p>)[\s\S])*Justified heading/);
    expect(body).toMatch(/<w:pStyle w:val="Heading2" \/><\/w:pPr>(?:(?!<\/w:p>)[\s\S])*Left alone/);
    expect(body).toContain('<w:pStyle w:val="TextCentre" />');
    expect(body).not.toContain('kuraa-align');
  });

  it.skipIf(!typstParts())('colours and aligns in a PDF: Typst’s text fill, highlight and align', async () => {
    const pdf = await render(doc(LOOKS), 'pdf');
    expect(pdf).toMatchObject({ ok: true, message: 'Rendered to PDF.' });
    const typ = readFileSync(join(scratch, 'out', 'document.typ'), 'utf8');
    expect(typ).toContain('#text(fill: rgb("#c0352f"))[red words];');
    expect(typ).toMatch(/#highlight\(fill: rgb\("#faefc2"\)\)\[#strong\[marked\]\];/);
    // In a block of the line's width: pandoc's for the div is as wide as its words (1115).
    expect(typ).toMatch(/#block\(width: 100%\)\[#align\(center\)\[\s*Centred words\.\s*\]\]/);
    expect(typ).toMatch(/#align\(right\)\[\s*= Right/);
  });

  // 0471: export styles, the workspace's, in .kuraa/styles/<id>/style.yml.
  const FRAKTUR = readFileSync(join(import.meta.dirname, '..', '..', '..', 'dev', 'tests', 'e2e', 'fixtures', 'fonts', 'KaTeX_Fraktur-Regular.ttf'));
  const addStyle = (id: string, yaml: string, files: Record<string, Buffer | string> = {}) => {
    const at = join(ws, '.kuraa', 'styles', id);
    mkdirSync(join(at, 'fonts'), { recursive: true });
    writeFileSync(join(at, 'style.yml'), yaml);
    for (const [name, bytes] of Object.entries(files)) writeFileSync(join(at, name), bytes);
  };
  /** A PDF's text with its streams inflated, as far as they inflate. */
  const pdfText = (file: string) => {
    const bytes = readFileSync(file);
    const parts = [bytes.toString('latin1')];
    for (const m of bytes.toString('latin1').matchAll(/stream\r?\n/g)) {
      const start = m.index + m[0].length;
      const end = bytes.indexOf('endstream', start);
      try {
        parts.push(inflateSync(bytes.subarray(start, end)).toString('latin1'));
      } catch { /* not deflated */ }
    }
    return parts.join('\n');
  };
  const byDefault = (id: string) => writeFileSync(join(ws, '.kuraa', 'styles.yml'), `default: ${id}\n`);
  const MANUSCRIPT = 'name: Manuscript\nmainfont: KaTeX_Fraktur\nfontsize: 13\nlinestretch: 1.6\nmargin: 2.5cm\npapersize: a5\nfonts: [fonts/Fraktur.ttf]\n';

  it('takes the workspace’s default style, the header’s own settings winning one at a time, its toc and numbering where the header says none', async () => {
    addStyle('manuscript', `${MANUSCRIPT}toc: true\nnumber-sections: true\n`, { 'fonts/Fraktur.ttf': FRAKTUR });
    byDefault('manuscript');
    const html = await render(doc('---\ntitle: The Coast\nfontsize: 10pt\nnumber-sections: false\n---\n\n# Arrival\n\nThe boat.\n'), 'html');
    expect(html).toMatchObject({ ok: true, message: 'Rendered to HTML. Styled by Manuscript.' });
    const page = readFileSync(html.file!, 'utf8');
    expect(page).toContain('font-family: "KaTeX_Fraktur", serif;');
    expect(page).toContain('line-height: 1.6;');
    expect(page).toContain('font-size: 10pt;');
    expect(page).not.toContain('13pt');
    expect(page).toContain('padding-left: 2.5cm;');
    expect(page).toMatch(/id="TOC"|role="doc-toc"/);
    expect(page).not.toMatch(/class="header-section-number"/);
    // Its font in the page, embedded.
    expect(page).toMatch(/@font-face \{\s*font-family: "KaTeX_Fraktur";\s*font-weight: 400;\s*font-style: normal;\s*src: url\("?data:font\/[a-z0-9.+-]+;base64,AAEAAA/);
  });

  it('takes the style its header names in place of the workspace’s, by name or by its YAML file’s path; says what it could not have', async () => {
    addStyle('manuscript', MANUSCRIPT, { 'fonts/Fraktur.ttf': FRAKTUR });
    addStyle('plain', 'name: Plain\nlinestretch: 1.1\nmainfont: Not "a" font\nleading: 3\n');
    byDefault('manuscript');
    const named = await render(doc('---\nstyle: plain\n---\n\nThe boat.\n'), 'html');
    expect(named.ok).toBe(true);
    expect(named.message).toContain('Styled by Plain.');
    expect(named.message).toContain('Of the style, left out: mainfont is not the name of a font; leading is not a setting a style has.');
    const page = readFileSync(named.file!, 'utf8');
    expect(page).toContain('line-height: 1.1;');
    expect(page).not.toContain('KaTeX_Fraktur');
    writeFileSync(join(ws, 'novel', 'mine.yml'), 'linestretch: 2\n');
    const byPath = await render(doc('---\nstyle: mine.yml\n---\n\nThe boat.\n'), 'html');
    expect(byPath.message).toBe('Rendered to HTML. Styled by mine.');
    expect(readFileSync(byPath.file!, 'utf8')).toContain('line-height: 2;');
    const gone = await render(doc('---\nstyle: nowhere\n---\n\nThe boat.\n'), 'html');
    expect(gone).toMatchObject({ ok: true, message: 'Rendered to HTML. The style nowhere, which the header names, was not found. Rendered without it.' });
    const none = await render(doc('---\nstyle: none\n---\n\nThe boat.\n'), 'html');
    expect(none.message).toBe('Rendered to HTML.');
    expect(readFileSync(none.file!, 'utf8')).not.toContain('KaTeX_Fraktur');
    const outside = await render(doc('---\nstyle: ../../elsewhere.yml\n---\n\nThe boat.\n'), 'html');
    expect(outside.message).toMatch(/was not found and was left out/);
  });

  it('gives an EPUB the style as a stylesheet after pandoc’s own, its fonts embedded', async () => {
    addStyle('manuscript', MANUSCRIPT, { 'fonts/Fraktur.ttf': FRAKTUR });
    byDefault('manuscript');
    const epub = await render(doc('---\ntitle: The Coast\n---\n\n# Arrival\n\nThe boat.\n'), 'epub');
    expect(epub).toMatchObject({ ok: true, message: 'Rendered to EPUB. Styled by Manuscript.' });
    const files = entries(epub.file!);
    expect(files).toContain('EPUB/fonts/Fraktur.ttf');
    const sheets = files.filter((f) => /^EPUB\/styles\/.+\.css$/.test(f)).map((f) => unzip(epub.file!, f)).join('\n');
    // pandoc's own rules kept, then the style's.
    expect(sheets).toContain('nav#toc ol');
    expect(sheets).toMatch(/html \{\s*font-family: "KaTeX_Fraktur", serif;\s*font-size: 13pt;\s*line-height: 1.6;/);
    expect(sheets).toContain('src: url("../fonts/Fraktur.ttf")');
  });

  it.skipIf(!typstParts())('makes a PDF in the style: its paper, margins and size, its font given to Typst, its own Typst template', async () => {
    addStyle('manuscript', MANUSCRIPT, { 'fonts/Fraktur.ttf': FRAKTUR });
    byDefault('manuscript');
    const pdf = await render(doc('---\ntitle: The Coast\n---\n\nThe boat.\n'), 'pdf');
    expect(pdf).toMatchObject({ ok: true, message: 'Rendered to PDF. Styled by Manuscript.' });
    const typ = readFileSync(join(scratch, 'out', 'document.typ'), 'utf8');
    expect(typ).toContain('paper: "a5"');
    expect(typ).toContain('margin: (x: 2.5cm,y: 2.5cm,)');
    expect(typ).toContain('font: ("KaTeX_Fraktur",)');
    expect(typ).toContain('fontsize: 13pt');
    // The font is in the PDF (in its streams, compressed): Typst had it.
    expect(pdfText(pdf.file!)).toMatch(/\/BaseFont ?\/[A-Z]{6}\+KaTeX_Fraktur/);
    if (jobs) expect(Object.keys(jobs.jobs.findLast((j) => j.program === 'typst')!.files)).toContain('work/fonts/Fraktur.ttf');
    // A Typst template of its own: a file exporting conf, as pandoc's own.
    addStyle('own', 'name: Own\nformat:\n  pdf:\n    template: page.typ\n', { 'page.typ': '#let conf(..args, doc) = [Own page. #doc]\n' });
    const own = await render(doc('---\nstyle: own\n---\n\nThe boat.\n'), 'pdf');
    expect(own).toMatchObject({ ok: true, message: 'Rendered to PDF. Styled by Own.' });
    expect(readFileSync(join(scratch, 'out', 'document.typ'), 'utf8')).toContain('#import "/work/ws/.kuraa/styles/own/page.typ": conf');
  });

  // 1159: Kuraa's own fonts, downloaded when a PDF first names one; a font of the style's own under that name stays its own.
  it.skipIf(!typstParts())('sets a PDF in Kuraa’s fonts where a style or a header names them, asking for them where they are not here', async () => {
    const was = { KURAA_RENDER_TOOLS: process.env.KURAA_RENDER_TOOLS, KURAA_PANDOC_WASM: process.env.KURAA_PANDOC_WASM, KURAA_TYPST_WASM: process.env.KURAA_TYPST_WASM, KURAA_TYPST_FONTS: process.env.KURAA_TYPST_FONTS };
    const typst = typstParts()!;
    Object.assign(process.env, { KURAA_PANDOC_WASM: pandocWasm()!, KURAA_TYPST_WASM: dirname(typst.module), KURAA_TYPST_FONTS: typst.fonts, KURAA_RENDER_TOOLS: join(dir, 'tools') });
    try {
      addStyle('mine', 'name: Mine\nmainfont: newsreader\nmonofont: DejaVu Sans Mono\n');
      byDefault('mine');
      const text = '---\nmonofont: Recursive Mono\n---\n\nThe `boat`.\n';
      const without = await render(doc(text), 'pdf');
      if (where === 'here') expect(without).toMatchObject({ ok: false, needs: { tool: FACES_TOOL } });
      else expect(without.message).toBe('Rendered to PDF. Styled by Mine. Recursive Mono and newsreader are not on this device, so another font is in their place.');
      // Nothing is asked for in a format that names a font alone.
      expect((await render(doc(text), 'html')).ok).toBe(true);

      const faces = join(dir, 'tools', FOLDERS.faces);
      mkdirSync(faces, { recursive: true });
      for (const f of Object.values(sources.faces.families)) for (const [name] of f.files) writeFileSync(join(faces, name!), FRAKTUR);
      writeFileSync(join(faces, '.kuraa-fetched'), '');
      expect(await render(doc(text), 'pdf')).toMatchObject({ ok: true, message: 'Rendered to PDF. Styled by Mine.' });
      const typ = readFileSync(join(scratch, 'out', 'document.typ'), 'utf8');
      expect(typ).toContain('"Newsreader 16pt"');
      expect(typ).toContain('"Recursive Mn Lnr St"');
      expect(readdirSync(join(scratch, 'work', 'fonts')).sort()).toEqual(['Newsreader-Italic-Variable.ttf', 'Newsreader-Variable.ttf', ...['Bold', 'BoldItalic', 'Italic', 'Regular'].map((s) => `RecursiveMonoLnrSt-${s}.otf`)]);
    } finally {
      for (const [k, v] of Object.entries(was)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  });

  it('has each of the fonts Kuraa bundles for a PDF', () => {
    expect(Object.keys(sources.faces.families).sort()).toEqual(BUNDLED_FACES.map((f) => f.label).sort());
  });

  it('styles Word from the style’s settings where no Word template is named: fonts, sizes, spacing, page, columns, page numbers', async () => {
    addStyle('manuscript', 'name: Manuscript\nmainfont: KaTeX_Fraktur\nmonofont: Courier Prime\nfontsize: 13\nlinestretch: 2\npapersize: a5\nmargin: { top: 2cm, x: 1.5in }\ncolumns: 2\npage-numbering: "i"\n');
    byDefault('manuscript');
    const docx = await render(doc('---\ntitle: The Coast\n---\n\n# Arrival\n\nThe `boat`.\n'), 'docx');
    expect(docx).toMatchObject({ ok: true, message: 'Rendered to Word. Styled by Manuscript.' });
    const styles = unzip(docx.file!, 'word/styles.xml');
    // The theme's fonts named instead, for Latin text, the theme's kept for other scripts.
    expect(styles).not.toMatch(/w:(asciiTheme|hAnsiTheme)=/);
    expect(styles).toMatch(/<w:rPrDefault>\s*<w:rPr>\s*<w:rFonts w:ascii="KaTeX_Fraktur" w:hAnsi="KaTeX_Fraktur" w:eastAsiaTheme="minorEastAsia" w:cstheme="minorBidi" \/>\s*<w:sz w:val="26" \/>/);
    expect(styles).toMatch(/w:styleId="Heading1">[\s\S]*?<w:rFonts w:ascii="KaTeX_Fraktur"[\s\S]*?<w:sz w:val="43" \/>/);
    expect(styles).toMatch(/w:styleId="VerbatimChar">[\s\S]*?<w:rFonts w:ascii="Courier Prime" w:hAnsi="Courier Prime" \/>/);
    expect(styles).toMatch(/<w:pPrDefault>\s*<w:pPr>\s*<w:spacing w:after="200" w:line="480" w:lineRule="auto" \/>/);
    const body = unzip(docx.file!, 'word/document.xml');
    const section = /<w:sectPr>([\s\S]*?)<\/w:sectPr>\s*<\/w:body>/.exec(body)?.[1] ?? '';
    expect(section).toMatch(/^<w:footerReference w:type="default" r:id="rIdKuraaFooter" \/>\s*<w:footnotePr>[\s\S]*<\/w:footnotePr>\s*<w:pgSz w:w="8391" w:h="11906" \/><w:pgMar w:top="1134" w:right="2160" w:bottom="1440" w:left="2160" w:header="720" w:footer="720" w:gutter="0" \/><w:cols w:num="2" w:space="720" \/>/);
    expect(unzip(docx.file!, 'word/footer-kuraa.xml')).toContain('<w:fldSimple w:instr=" PAGE \\* roman ">');
    expect(unzip(docx.file!, 'word/_rels/document.xml.rels')).toContain('Id="rIdKuraaFooter" Target="footer-kuraa.xml"');
    expect(unzip(docx.file!, '[[]Content_Types].xml')).toContain('<Override PartName="/word/footer-kuraa.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml" />');
    // A paper Word is not given is said, the rest kept.
    addStyle('other', 'name: Other\npapersize: b4\nmargin: 1in\n');
    const other = await render(doc('---\nstyle: other\n---\n\nWords.\n'), 'docx');
    expect(other.message).toMatch(/Of the style, left out of Word: papersize b4, which Word is not given/);
    expect(unzip(other.file!, 'word/document.xml')).toMatch(/<w:pgMar w:top="1440" w:right="1440"/);
  });

  it('gives Word the style’s Word template where the header names none', async () => {
    // A Word template: a Word file whose Normal style is in a font of its own.
    const made = await render(doc('Words.\n'), 'docx');
    const parts = unzipSync(new Uint8Array(readFileSync(made.file!)));
    parts['word/styles.xml'] = strToU8(strFromU8(parts['word/styles.xml']!).replace('<w:style w:type="paragraph" w:default="1" w:styleId="Normal">', '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:rPr><w:rFonts w:ascii="Template Face" w:hAnsi="Template Face"/></w:rPr>'));
    addStyle('word', 'name: Word\nmainfont: KaTeX_Fraktur\npapersize: a5\nformat:\n  docx:\n    reference-doc: house.docx\n', { 'house.docx': Buffer.from(zipSync(parts)) });
    byDefault('word');
    const docx = await render(doc('Words.\n'), 'docx');
    expect(docx).toMatchObject({ ok: true, message: 'Rendered to Word. Styled by Word.' });
    expect(unzip(docx.file!, 'word/styles.xml')).toContain('Template Face');
    // The template's look is Word's own: the style's settings are not put over it.
    expect(unzip(docx.file!, 'word/styles.xml')).not.toContain('KaTeX_Fraktur');
    expect(unzip(docx.file!, 'word/document.xml')).not.toContain('<w:pgSz w:w="8391"');
  });

  it('copies in only what the host gives: nothing outside the workspace, nothing of .git; what cannot be had, its description', async () => {
    const input = doc(`Words.\n\n![Outside](../../outside.png)\n\n![Hosts](/etc/hosts)\n\n![Git](../.git/config)\n\n![Web](https://example.org/x.png)\n\n<img src="../.git/config">\n`);
    const r = await render(input, 'html');
    expect(r.ok).toBe(true);
    expect(r.message).toMatch(/4 images were not found/);
    const page = readFileSync(r.file!, 'utf8');
    expect(page).not.toContain('SECRET-GIT');
    expect(page).not.toContain(Buffer.from('SECRET-GIT').toString('base64'));
    expect(page).toContain('Outside');
    // Asked of the host only for what is in the workspace: and which style the workspace takes by default (0471).
    expect(asked).toEqual(['.git/config', '.kuraa/styles.yml']);
  });

  it.skipIf(!typstParts())('a document’s own Typst reads nothing but the copies, and gets no package', async () => {
    for (const path of ['/etc/hosts', join(dir, 'outside.png'), '../../../../etc/hosts', '/work/ws/.git/config']) {
      const r = await render(doc(`\`\`\`{=typst}\n#read("${path}")\n\`\`\`\n`), 'pdf');
      expect(r.ok, path).toBe(false);
      expect(r.message, path).toMatch(/^The document could not be rendered: Typst: (failed to load file|path .* would escape)/);
    }
    const started = Date.now();
    const pkg = await render(doc('```{=typst}\n#import "@preview/example:0.1.0": *\n```\n'), 'pdf');
    expect(pkg.ok).toBe(false);
    expect(pkg.message).toMatch(/failed to load package/);
    expect(Date.now() - started).toBeLessThan(20_000);
    // What was copied in, it can read (the image the document names); and its own Typst otherwise works: a page break.
    expect((await render(doc('![A pixel](art/pixel.png)\n\n```{=typst}\n#let b = read("/work/ws/novel/art/pixel.png", encoding: none)\nBytes: #b.len()\n#pagebreak()\n```\n\nTwo.\n'), 'pdf')).ok).toBe(true);
  });

  it.skipIf(!typstParts() || where === 'there')('seals Typst in a context with nothing of Node’s, no code from strings, and no imports', async () => {
    const context = vm.createContext(vm.constants.DONT_CONTEXTIFY, { codeGeneration: { strings: false, wasm: true } });
    vm.runInContext(await codeOf(typstParts()!.glue), context);
    const probe = async (code: string) => {
      try {
        return String(await vm.runInContext(code, context));
      } catch (e) {
        return `throws ${(e as Error).name}`;
      }
    };
    expect(await probe('typeof process + typeof require + typeof fetch + typeof Buffer')).toBe('undefinedundefinedundefinedundefined');
    expect(await probe('new Function("return 1")()')).toBe('throws EvalError');
    expect(await probe('eval("1")')).toBe('throws EvalError');
    expect(await probe('globalThis.constructor.constructor("return typeof process")()')).toBe('throws EvalError');
    expect(await probe('(async () => {}).constructor("return 1")')).toBe('throws EvalError');
    expect(await probe('import("node:fs").then(() => "imported", (e) => "refused")')).toBe('refused');
    // The glue's own new Function: the fixed few, nothing else.
    expect(await probe('__fixed("return true")()')).toBe('true');
    expect(await probe('__fixed("return process")')).toBe('throws Error');
  });

  it.skipIf(where === 'there')('refuses a typst.ts that makes or loads code in another way', () => {
    const ok = 'export class TypstCompilerBuilder {}\nfunction initSync() {}\nconst ret = new Function(getStringFromWasm0(arg0, arg1));\n';
    expect(sealGlue(ok)).not.toMatch(/new Function/);
    expect(() => sealGlue(`${ok}\nconst other = new Function('a', 'b');\n`)).toThrow(/does not expect/);
    expect(() => sealGlue(`${ok}\nawait import('fs');\n`)).toThrow(/does not expect/);
    expect(() => sealGlue('function initSync() {}\n')).toThrow(/knows how to drive/);
  });

  it.skipIf(where === 'there')('would rather an engine made a PDF its header asks LaTeX for', async () => {
    expect(await pandocRenderer.prefersEngine!({ input: doc('---\npdf-engine: xelatex\n---\nHi.\n'), format: 'pdf' })).toMatch(/xelatex/);
    expect(await pandocRenderer.prefersEngine!({ input: doc('---\noutput:\n  pdf_document:\n    latex_engine: lualatex\n---\nHi.\n'), format: 'pdf' })).toMatch(/lualatex/);
    expect(await pandocRenderer.prefersEngine!({ input: doc('---\npdf-engine: xelatex\n---\nHi.\n'), format: 'docx' })).toBeNull();
    expect(await pandocRenderer.prefersEngine!({ input: doc('Hi.\n'), format: 'pdf' })).toBeNull();
  });

  // There, a job runs to its end in this process: jobs stopped below.
  it.skipIf(where === 'there')('stops at its time limit, and when asked to', async () => {
    const long = doc(Array.from({ length: 20_000 }, (_, i) => `Paragraph ${i} of many words, and more of them.`).join('\n\n'));
    const r = await render(long, 'docx', { timeLimitMs: 50 });
    expect(r).toMatchObject({ ok: false });
    expect(r.message).toMatch(/longer than|stopped/);
    const stop = new AbortController();
    const going = render(long, 'docx', { signal: stop.signal });
    setTimeout(() => stop.abort(), 100);
    expect((await going).message).toMatch(/was stopped/);
  });
});
