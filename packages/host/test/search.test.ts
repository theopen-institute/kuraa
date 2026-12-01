// Searching the workspace (@kuraa/search's host half, 0124, 0154): tracked and
// untracked text files as .gitignore leaves them, never through links, not
// binary or large files; open documents as they are being edited; by words,
// from an index kept as files change, or for exact text.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Transform } from 'prosemirror-transform';
import { pandocMarkdown } from '@kuraa/format-pandoc';
import { connectHeadless, type HeadlessClient } from '@kuraa/session/testing';
import { startHost, type RunningHost } from '../src/index.js';
import { searchFeature, type PropertyList, type SearchResult } from '@kuraa/search';

const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const ADA = { name: 'Ada', email: 'ada@example.org', color: '#123456' };

describe('search', () => {
  let dir: string;
  let outside: string;
  let running: RunningHost;
  const clients: HeadlessClient[] = [];

  const api = (path: string) => fetch(running.url + path, { headers: { authorization: `Bearer ${running.token}` } });
  const search = async (q: string, caseSensitive = false) => (await (await api(`/api/features/search/search?q=${encodeURIComponent(q)}${caseSensitive ? '&case=1' : ''}`)).json()) as SearchResult;
  const paths = (r: SearchResult) => r.files.map((f) => f.path);
  const start = () => startHost({ dir, port: 0, timings: { flushMs: 60_000, idleCommitMs: 60_000, maxCommitMs: 60_000, dropMs: 60_000 }, features: [searchFeature] });

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-search-'));
    outside = mkdtempSync(join(tmpdir(), 'kuraa-outside-'));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'T');
    git(dir, 'config', 'user.email', 't@example.org');
    writeFileSync(join(dir, 'notes.md'), '---\ntitle: Field notes\n---\n\n# Day one\n\nThe Tide was out.\n\nThe tide came back.\n');
    writeFileSync(join(dir, 'code.R'), '# tide model\nx <- 1\n');
    writeFileSync(join(dir, 'tides.csv'), 'site,tide\nA,high\n');
    writeFileSync(join(dir, '.gitignore'), '*.log\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
    // Untracked, ignored, binary, not UTF-8, large, and a link out of the workspace.
    writeFileSync(join(dir, 'draft.txt'), 'tide tables\n');
    writeFileSync(join(dir, 'run.log'), 'tide in the log\n');
    writeFileSync(join(dir, 'latin.txt'), Buffer.from('tide at the caf\xe9\n', 'latin1'));
    writeFileSync(join(dir, 'data.bin'), Buffer.concat([Buffer.from('tide'), Buffer.alloc(64), Buffer.from('tide')]));
    writeFileSync(join(dir, 'big.csv'), `tide\n${'x'.repeat(3 * 1024 * 1024)}\n`);
    // The app's own, about a folder (0093).
    writeFileSync(join(dir, '.kuraa-order'), 'tide.md\n');
    writeFileSync(join(outside, 'secret.txt'), 'tide secret\n');
    symlinkSync(outside, join(dir, 'elsewhere'));
    symlinkSync(join(outside, 'secret.txt'), join(dir, 'secret.txt'));
    running = await start();
  });

  afterEach(async () => {
    for (const c of clients.splice(0)) c.destroy();
    await running.close().catch(() => undefined);
    rmSync(dir, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  });

  it('finds words in text files, tracked or not, and nothing else', async () => {
    const r = await search('tide');
    expect(r.mode).toBe('words');
    expect(paths(r).sort()).toEqual(['code.R', 'draft.txt', 'notes.md']);
    expect(r.truncated).toBe(false);
    const notes = r.files.find((f) => f.path === 'notes.md')!;
    expect(notes).toMatchObject({ type: 'pandoc-markdown', title: 'Field notes', live: false, more: false });
    expect(notes.lines).toEqual([
      { line: 7, text: 'The Tide was out.', marks: [[4, 8]], at: 4, found: 'Tide' },
      { line: 9, text: 'The tide came back.', marks: [[4, 8]], at: 4, found: 'tide' },
    ]);
    expect(r.files.find((f) => f.path === 'code.R')).toMatchObject({ type: 'text', lines: [{ line: 1, marks: [[2, 6]] }] });
    expect(r.files.find((f) => f.path === 'code.R')).not.toHaveProperty('title');
  });

  it('finds every word, in any order and any of its forms, the best first', async () => {
    writeFileSync(join(dir, 'houses.md'), '---\ntitle: Am Meer\nlang: de\n---\n\nDie Häuser stehen am Wasser.\n');
    writeFileSync(join(dir, 'tides.md'), '---\ntitle: Tides\nlang: en\n---\n\nWe measured the tides twice.\n');
    // In another order, and as another form of the word (stemmed in the document's language and the query's).
    expect(paths(await search('back tide')).sort()).toEqual(['notes.md']);
    expect(paths(await search('Haus'))).toEqual(['houses.md']);
    expect((await search('haus')).files[0]!.lines[0]).toMatchObject({ found: 'Häuser' });
    expect(paths(await search('measuring'))).toEqual(['tides.md']);
    // A typo, and a word still being typed.
    expect(paths(await search('measurd '))).toEqual(['tides.md']);
    expect(paths(await search('meas'))).toEqual(['tides.md']);
    // A word in the title counts for more: the document named for it first.
    expect(paths(await search('tides'))[0]).toBe('tides.md');
    // A phrase as written.
    expect(paths(await search('"tide came"'))).toEqual(['notes.md']);
    expect(paths(await search('"came tide"'))).toEqual([]);
  });

  it('matches exact text and its case when asked, and takes text that looks like options or patterns literally', async () => {
    const exact = await search('Tide', true);
    expect(exact.mode).toBe('exact');
    expect(exact.files.flatMap((f) => f.lines.map((l) => l.text))).toEqual(['The Tide was out.']);
    expect((await search('ide was', true)).files.map((f) => f.path)).toEqual(['notes.md']);
    // CSV files are not searched, even for exact text.
    expect((await search('site,tide', true)).files).toEqual([]);
    expect((await search('--help', true)).files).toEqual([]);
    expect((await search('x <- 1', true)).files.map((f) => f.path)).toEqual(['code.R']);
    expect((await search('.*', true)).files).toEqual([]);
    // By words, text of no words is a phrase.
    expect((await search('<-')).files.map((f) => f.path)).toEqual(['code.R']);
    expect((await search('.*')).files).toEqual([]);
    expect((await api('/api/features/search/search?q=')).status).toBe(400);
  });

  it('lists files found by words a page at a time, saying how many there are', async () => {
    for (let i = 0; i < 35; i++) writeFileSync(join(dir, `crab-${String(i).padStart(2, '0')}.txt`), `crab ${'crab '.repeat(i)}\n`);
    const first = await search('crab');
    expect(first).toMatchObject({ truncated: true, total: 35 });
    expect(first.files).toHaveLength(30);
    // The file with the word most often first.
    expect(first.files[0]!.path).toBe('crab-34.txt');
    const rest = (await (await api('/api/features/search/search?q=crab&from=30')).json()) as SearchResult;
    expect(rest).toMatchObject({ truncated: false, total: 35 });
    expect(new Set([...paths(first), ...paths(rest)]).size).toBe(35);
    // With a phrase, how many is not known before the files are read.
    expect(await search('"crab crab"')).toMatchObject({ truncated: true, total: null });
  });

  it('keeps its index on this device between starts, and checks it against the files', async () => {
    expect(paths(await search('tide')).sort()).toEqual(['code.R', 'draft.txt', 'notes.md']);
    await running.close();
    expect(existsSync(join(dir, '.git', 'kuraa', 'features', 'search', 'index.json'))).toBe(true);
    // Changed while the app was closed.
    writeFileSync(join(dir, 'draft.txt'), 'lugworm tables\n');
    running = await start();
    expect(paths(await search('tide')).sort()).toEqual(['code.R', 'notes.md']);
    expect(paths(await search('lugworm'))).toEqual(['draft.txt']);
  });

  it('keeps up with files added, changed and deleted outside the app', async () => {
    expect(paths(await search('lugworm'))).toEqual([]);
    writeFileSync(join(dir, 'worms.txt'), 'a lugworm cast\n');
    expect(paths(await search('lugworm'))).toEqual(['worms.txt']);
    writeFileSync(join(dir, 'draft.txt'), 'lugworm tables\n');
    await expect.poll(async () => paths(await search('lugworm')).sort(), { timeout: 5000 }).toEqual(['draft.txt', 'worms.txt']);
    rmSync(join(dir, 'worms.txt'));
    expect(paths(await search('lugworm'))).toEqual(['draft.txt']);
  });

  it('narrows by properties (0203): header fields, words, a set’s defaults, with or without words, as files change', async () => {
    mkdirSync(join(dir, 'tasks'));
    writeFileSync(join(dir, 'harbour.md'), '---\ntitle: The harbour\nstatus: First draft\nkeywords: [harbour, night]\ndue: 2026-11-20\n---\n\nThe tide at night, long and slow.\n');
    writeFileSync(join(dir, 'tasks', '.kuraa-set.yml'), 'properties:\n  - key: priority\n    type: number\n    default: 2\n');
    writeFileSync(join(dir, 'tasks', 'one.md'), '---\ntitle: One\npriority: 5\n---\n\nFix the tide table.\n');
    writeFileSync(join(dir, 'tasks', 'two.md'), '---\ntitle: Two\n---\n\nNothing yet.\n');
    expect(paths(await search('status:draft'))).toEqual(['harbour.md']);
    expect(paths(await search('tide status:draft'))).toEqual(['harbour.md']);
    expect(paths(await search('tide -status:draft')).sort()).toEqual(['code.R', 'draft.txt', 'notes.md', 'tasks/one.md']);
    expect(paths(await search('tag:night due:2026-11'))).toEqual(['harbour.md']);
    expect(paths(await search('words:>5 words:<10')).sort()).toEqual(['harbour.md']);
    // A set's default for a document without the field.
    expect(paths(await search('priority:2'))).toEqual(['tasks/two.md']);
    expect(paths(await search('priority:>=2')).sort()).toEqual(['tasks/one.md', 'tasks/two.md']);
    const r = await search('tide status:draft tag:harbour');
    expect(r.conditions).toEqual([
      { key: 'status', op: ':', value: 'draft', not: false },
      { key: 'tag', op: ':', value: 'harbour', not: false },
    ]);
    expect(r.files[0]!.values).toEqual([{ key: 'status', value: 'First draft' }, { key: 'tag', value: 'harbour, night' }]);
    // Not a field anywhere: words, as typed.
    expect((await search('colour:red')).conditions).toBeUndefined();
    // Waiting for its value: nothing asked for yet.
    expect(paths(await search('status:'))).toEqual([]);
    // What it can be narrowed by (0217): the fields with the values in use, a set's with its kind and default; folders; types.
    const list = (await (await api('/api/features/search/properties')).json()) as PropertyList;
    expect(list.fields.find((f) => f.key === 'status')).toEqual({ key: 'status', count: 1, kind: 'text', values: [{ value: 'First draft', count: 1 }] });
    expect(list.fields.find((f) => f.key === 'keywords')).toMatchObject({ kind: 'tags', values: [{ value: 'harbour', count: 1 }, { value: 'night', count: 1 }] });
    expect(list.fields.find((f) => f.key === 'priority')).toMatchObject({ kind: 'number', count: 2 });
    expect(list.folders).toEqual(['tasks']);
    expect(list.types.map((t) => t.id)).toContain('pandoc-markdown');
    // A field changed outside the app, and kept between starts.
    writeFileSync(join(dir, 'harbour.md'), '---\ntitle: The harbour\nstatus: Final draft\n---\n\nThe tide.\n');
    await expect.poll(async () => paths(await search('status:final')), { timeout: 5000 }).toEqual(['harbour.md']);
    await running.close();
    running = await start();
    expect(paths(await search('status:final'))).toEqual(['harbour.md']);
    // Match case is the text exactly as typed.
    expect(paths(await search('status:', true))).toEqual(['harbour.md']);
  });

  it('narrows by the history (0203): when made and last changed, by whom; conditions alone, the last changed first', async () => {
    const commitAs = (who: string, date: string, file: string, text: string) => {
      writeFileSync(join(dir, file), text);
      git(dir, 'add', file);
      execFileSync('git', ['commit', '-q', '-m', `${file} by ${who}`], { cwd: dir, env: { ...process.env, GIT_AUTHOR_NAME: who, GIT_AUTHOR_EMAIL: `${who.toLowerCase()}@example.org`, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } });
    };
    commitAs('Ana', '2001-01-05T12:00:00Z', 'a.md', '---\ntitle: A\nkeywords: [shore]\n---\n\nFirst.\n');
    commitAs('Bo', '2001-11-28T12:00:00Z', 'b.md', '---\ntitle: B\nkeywords: [shore]\n---\n\nSecond.\n');
    commitAs('Cy', '2001-12-03T12:00:00Z', 'a.md', '---\ntitle: A\nkeywords: [shore]\n---\n\nFirst, again.\n');
    // The last changed first: a (Cy, December) before b (Bo, November).
    expect(paths(await search('tag:shore'))).toEqual(['a.md', 'b.md']);
    expect(paths(await search('tag:shore created:2001-11'))).toEqual(['b.md']);
    expect(paths(await search('modified:2001-12'))).toEqual(['a.md']);
    expect(paths(await search('created:<2001-02'))).toEqual(['a.md']);
    expect(paths(await search('by:ana')).sort()).toEqual(['a.md']);
    expect(paths(await search('tag:shore -by:cy'))).toEqual(['b.md']);
    expect(paths(await search('modified-by:cy created-by:ana'))).toEqual(['a.md']);
    const r = await search('second modified:2001');
    expect(r.files.map((f) => [f.path, f.values])).toEqual([['b.md', [{ key: 'modified', value: '2001-11-28' }]]]);
    // Never committed: no history, so not found by it.
    writeFileSync(join(dir, 'c.md'), '---\ntitle: C\nkeywords: [shore]\n---\n\nThird.\n');
    expect(paths(await search('tag:shore'))).toEqual(['a.md', 'b.md', 'c.md']);
    expect(paths(await search('tag:shore modified:2001')).sort()).toEqual(['a.md', 'b.md']);
  });

  it('finds what is being typed in an open document before it reaches the file', async () => {
    const { room } = (await (await api('/api/rooms?path=notes.md')).json()) as { room: string };
    const c = connectHeadless({ url: running.url.replace(/^http/, 'ws') + '/collab', room, token: running.token, user: ADA, schema: pandocMarkdown.schema });
    clients.push(c);
    await c.ready;
    const doc = c.read();
    let pos = -1;
    doc.descendants((n, p) => {
      if (pos < 0 && n.isTextblock && n.textContent.includes('came back')) pos = p + 1;
      return pos < 0;
    });
    c.write(new Transform(doc).insert(pos, pandocMarkdown.schema.text('Seagrass and ')).doc);
    await new Promise((r) => setTimeout(r, 200));
    const r = await search('seagrass');
    expect(r.files).toMatchObject([{ path: 'notes.md', live: true, lines: [{ line: 9, text: 'Seagrass and The tide came back.', found: 'Seagrass' }] }]);
  });
});
