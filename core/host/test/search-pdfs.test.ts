// Searching the text of PDFs in the workspace (0213): read by the PDF format on the host, as its view counts places
// in it (0202), kept on this device by the file's content, read in the background so that a search never waits.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pdfFile } from '@kuraa-writer/format-pdf';
import { searchFeature, type SearchResult } from '@kuraa-writer/search';
import { startHost, type RunningHost } from './kuraa-host.js';
import { pagesPdf } from '../../../dev/tests/e2e/pdfs.js';
import { tinyDocx } from '../../../components/format-office/test/files.js';
import { standardManifests } from '@kuraa-writer/own-components';

const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const PDF = pagesPdf([['A survey of the shore', 'Kelp grows in the shallows'], ['Notes', 'The lugworm casts on the sand at low tide']]);

describe('search in PDFs (0213)', () => {
  let dir: string;
  let running: RunningHost;

  const api = (path: string) => fetch(running.url + path, { headers: { authorization: `Bearer ${running.token}` } });
  const ask = async (q: string, caseSensitive = false) => (await (await api(`/api/features/search/search?q=${encodeURIComponent(q)}${caseSensitive ? '&case=1' : ''}`)).json()) as SearchResult;
  /** Searched once every file that is not text has been read (they are read in the background). */
  const search = async (q: string, caseSensitive = false) => {
    for (let i = 0; i < 400; i++) {
      const r = await ask(q);
      if (!r.reading) return caseSensitive ? ask(q, true) : r;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    throw new Error('still reading');
  };
  const paths = (r: SearchResult) => r.files.map((f) => f.path).sort();
  const start = () => startHost({ manifests: standardManifests, dir, port: 0, timings: { flushMs: 60_000, idleCommitMs: 60_000, maxCommitMs: 60_000, dropMs: 60_000 }, features: [searchFeature] });

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-search-pdf-'));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'T');
    git(dir, 'config', 'user.email', 't@example.org');
    writeFileSync(join(dir, 'notes.md'), '---\ntitle: Field notes\n---\n\nThe lugworm again.\n');
    writeFileSync(join(dir, 'survey.pdf'), PDF);
    // Not a PDF pdf.js reads, though named as one; and a picture.
    writeFileSync(join(dir, 'broken.pdf'), '%PDF-1.4\nnothing here at all lugworm\n');
    writeFileSync(join(dir, 'photo.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]));
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
    running = await start();
  });

  afterEach(async () => {
    await running.close().catch(() => undefined);
    rmSync(dir, { recursive: true, force: true });
  });

  it('finds words in a PDF, each line by its page, where the PDF’s view counts them', async () => {
    const r = await search('lugworm');
    expect(paths(r)).toEqual(['notes.md', 'survey.pdf']);
    const pdf = r.files.find((f) => f.path === 'survey.pdf')!;
    expect(pdf).toMatchObject({ type: null, live: false });
    expect(pdf.lines).toHaveLength(1);
    const line = pdf.lines[0]!;
    expect(line).toMatchObject({ page: 2, found: 'lugworm', text: 'The lugworm casts on the sand at low tide' });
    // Its line and place in it are in the text as the view reads it (pdfTextOf): the offset the view brings into view.
    const text = (await pdfFile.text!(new Uint8Array(PDF))).text;
    const at = text.split('\n').slice(0, line.line - 1).reduce((n, l) => n + l.length + 1, 0) + line.at;
    expect(text.slice(at, at + 'lugworm'.length)).toBe('lugworm');
    // In any of its forms, and with the other words of the PDF.
    expect(paths(await search('shallow kelp'))).toEqual(['survey.pdf']);
    expect((await search('shallow kelp')).files[0]!.lines[0]).toMatchObject({ page: 1 });
  });

  it('finds words in a Word document, by its paragraphs (1115)', async () => {
    writeFileSync(join(dir, 'letter.docx'), tinyDocx('Dear Ada,', 'The curlews are back.'));
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'A letter');
    await running.close();
    running = await start();
    const r = await search('curlew');
    expect(paths(r)).toEqual(['letter.docx']);
    expect(r.files[0]!.lines).toMatchObject([{ line: 2, text: 'The curlews are back.' }]);
  });

  it('finds exact text in a PDF once it has been read', async () => {
    await search('anything');
    const r = await search('low tide', true);
    expect(r.mode).toBe('exact');
    expect(paths(r)).toEqual(['survey.pdf']);
    expect(r.files[0]!.lines[0]).toMatchObject({ page: 2, found: 'low tide' });
  });

  it('passes over a PDF that cannot be read, and files that are not text, without failing', async () => {
    const r = await search('lugworm');
    expect(paths(r)).not.toContain('broken.pdf');
    expect(paths(r)).not.toContain('photo.png');
    expect((await search('nothing', true)).files).toEqual([]);
  });

  it('reads a PDF once, keeping its text on this device (not in the workspace) by its content, between starts', async () => {
    await search('lugworm');
    const texts = running.host.shownTexts;
    // survey.pdf, and broken.pdf tried once.
    expect(texts.reads).toBe(2);
    await search('kelp');
    await search('lugworm', true);
    expect(texts.reads).toBe(2);
    expect(readdirSync(join(dir, '.git', 'kuraa', 'cache', 'text')).filter((n) => n.endsWith('.json'))).toHaveLength(2);
    expect(git(dir, 'status', '--porcelain')).toBe('');
    // Kept between starts, and found again by its content wherever it is.
    await running.close();
    rmSync(join(dir, '.git', 'kuraa', 'work', 'features', 'search'), { recursive: true, force: true });
    git(dir, 'mv', 'survey.pdf', 'renamed.pdf');
    running = await start();
    expect(paths(await search('lugworm'))).toEqual(['notes.md', 'renamed.pdf']);
    expect(running.host.shownTexts.reads).toBe(0);
    // Changed: read again, once the host has seen it change.
    writeFileSync(join(dir, 'renamed.pdf'), pagesPdf([['Bladderwrack on the rocks']]));
    await expect.poll(async () => paths(await search('bladderwrack')), { timeout: 15_000 }).toEqual(['renamed.pdf']);
    expect(running.host.shownTexts.reads).toBe(1);
    expect(paths(await search('lugworm'))).toEqual(['notes.md']);
  });

  it('narrows PDFs by properties that apply to them, and passes them over for those that do not (0203)', async () => {
    await search('lugworm');
    // A PDF has no words counted, no header, no title: never found by them, and nothing fails.
    expect(paths(await search('lugworm words:>0'))).toEqual(['notes.md']);
    expect(paths(await search('lugworm title:shore'))).toEqual([]);
    expect(paths(await search('lugworm type:pdf'))).toEqual(['survey.pdf']);
    expect(paths(await search('lugworm -type:pdf'))).toEqual(['notes.md']);
  });

  it('never reads a PDF larger than the host reads', async () => {
    await search('lugworm');
    const texts = running.host.shownTexts;
    const reads = texts.reads;
    (texts as unknown as { o: { maxBytes?: number } }).o.maxBytes = 100;
    writeFileSync(join(dir, 'large.pdf'), pagesPdf([['Sea lettuce']]));
    expect(paths(await search('lettuce'))).toEqual([]);
    expect(texts.reads).toBe(reads);
  });
});
