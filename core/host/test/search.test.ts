// Searching the workspace (@kuraa-writer/search's host half, 0124, 0154): tracked and
// untracked text files as .gitignore leaves them, never through links, not
// binary or large files; open documents as they are being edited; by words,
// from an index kept as files change, or for exact text.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import WebSocket from 'ws';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Transform } from 'prosemirror-transform';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc';
import { connectHeadless, type HeadlessClient } from '@kuraa-writer/session-prosemirror/testing';
import { startHost, type RunningHost } from './kuraa-host.js';
import { ASKED_BY } from '@kuraa-writer/feature-kit';
import { searchFeature, type PropertyList, type SearchResult } from '@kuraa-writer/search';
import { annotationsFeature, writePage, type Item } from '@kuraa-writer/annotations';
import { commentsFeature } from '@kuraa-writer/comments';
import { codingFeature, writeCodebook } from '@kuraa-writer/coding';
import { linksFeature } from '@kuraa-writer/links';
import { libraryFeature } from '@kuraa-writer/library';
import { standardManifests } from '@kuraa-writer/own-components';
import { manifestOf } from './manifest-of.js';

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
  const start = () => startHost({ manifests: standardManifests, dir, port: 0, timings: { flushMs: 60_000, idleCommitMs: 60_000, maxCommitMs: 60_000, dropMs: 60_000 }, features: [searchFeature] });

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

  it('finds regular expressions between slashes (0593), beside words and conditions, whatever their case; in it with Match case', async () => {
    const lines = (r: SearchResult) => r.files.flatMap((f) => f.lines.map((l) => [f.path, l.text, l.found] as const));
    // A pattern alone: every file it is found in, each line marked where it is.
    expect(lines(await search('/t[a-z]de (was|came)/'))).toEqual([
      ['notes.md', 'The Tide was out.', 'Tide was'],
      ['notes.md', 'The tide came back.', 'tide came'],
    ]);
    // Beside a word and a condition: every one must hold.
    expect(paths(await search('model /<-\\s*\\d/'))).toEqual(['code.R']);
    expect(paths(await search('tide /^x <-/ type:md'))).toEqual([]);
    expect(paths(await search('/^# \\w+/ type:md'))).toEqual(['notes.md']);
    // Match case: a query that is one pattern is found in its case; anything else is the text as typed.
    const exact = await search('/T[a-z]de/', true);
    expect(exact.files.flatMap((f) => f.lines.map((l) => l.text))).toEqual(['The Tide was out.']);
    expect((await search('/T[a-z]de/ x', true)).files).toEqual([]);
    // One that is not a regular expression is said, nothing searched for.
    const bad = await search('tide /sea(s');
    expect(bad.files).toEqual([]);
    expect(bad.problem).toMatch(/^\/sea\(s\/ is not a valid regular expression: missing closing \)/);
    expect((await search('/(a)\\1/', true)).problem).toMatch(/invalid escape sequence/);
  });

  it('tells pages that what is found may have changed, as files change (0593)', async () => {
    const ws = new WebSocket(`${running.url.replace(/^http/, 'ws')}/changes`);
    const said: { type: string; feature?: string; message?: unknown }[] = [];
    ws.on('open', () => ws.send(JSON.stringify({ token: running.token })));
    ws.on('message', (data) => said.push(JSON.parse(String(data)) as (typeof said)[number]));
    ws.on('error', () => undefined);
    try {
      await expect.poll(() => said.some((m) => m.type === 'ready'), { timeout: 10_000 }).toBe(true);
      // Watching starts with the host; a moment for the system's watching to settle (FSEvents).
      await new Promise((r) => setTimeout(r, 300));
      writeFileSync(join(dir, 'draft.txt'), 'lugworm tables\n');
      await expect.poll(() => said.some((m) => m.type === 'feature' && m.feature === 'search' && (m.message as { found?: unknown } | undefined)?.found === true), { timeout: 15_000 }).toBe(true);
      expect(paths(await search('/lug\\w+/'))).toEqual(['draft.txt']);
    } finally {
      ws.close();
    }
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
    expect(existsSync(join(dir, '.git', 'kuraa', 'work', 'features', 'search', 'index.json'))).toBe(true);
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

  it('narrows by what other components add (0218): codes and comments, from coding and comments while they are on', async () => {
    await running.close();
    running = await startHost({ manifests: standardManifests, dir, port: 0, timings: { flushMs: 60_000, idleCommitMs: 60_000, maxCommitMs: 60_000, dropMs: 60_000 }, features: [searchFeature, annotationsFeature, codingFeature, commentsFeature] });
    const turn = (id: string, on: boolean) => fetch(`${running.url}/api/features/${id}`, { method: 'PATCH', headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ on, by: ADA }) });
    // The annotations base, and the types on it (0299).
    for (const id of ['annotations', 'coding', 'comments']) expect((await turn(id, true)).status).toBe(200);
    // Harbour under Place; codings, comments and a reply by two people on the notes, a comment on the draft.
    mkdirSync(join(dir, '.kuraa'), { recursive: true });
    writeFileSync(join(dir, '.kuraa', 'codebook.jsonld'), writeCodebook({ scheme: 'urn:uuid:s', label: 'Codebook', codes: [{ id: 'urn:uuid:place', label: 'Place' }, { id: 'urn:uuid:harbour', label: 'Harbour', broader: 'urn:uuid:place' }] }));
    const item = (id: string, motivation: string, body: Item['body'], on = '../notes.md'): Item => ({ id, type: 'Annotation', motivation, body, target: { source: on, selector: [] } } as Item);
    const said = (value: string) => ({ type: 'TextualBody', value, purpose: 'commenting' });
    const me = 'a'.repeat(64);
    const you = 'b'.repeat(64);
    const write = (path: string, items: Item[], person: string) => {
      mkdirSync(join(dir, path.slice(0, path.lastIndexOf('/'))), { recursive: true });
      writeFileSync(join(dir, path), writePage(items, person)!);
    };
    write(`notes.md.annotations/@${me}.jsonld`, [
      item('urn:uuid:k1', 'classifying', { type: 'SpecificResource', source: 'urn:uuid:harbour', purpose: 'classifying' }),
      item('urn:uuid:c1', 'commenting', said('Which harbour?')),
      item('urn:uuid:r1', 'replying', said('The old one.')),
    ], me);
    write(`notes.md.annotations/@${you}.jsonld`, [item('urn:uuid:c2', 'commenting', said('Dates?'))], you);
    write(`draft.txt.annotations/@${me}.jsonld`, [item('urn:uuid:c3', 'commenting', said('Tables of what?'), '../draft.txt')], me);

    expect(paths(await search('code:place'))).toEqual(['notes.md']);
    expect(paths(await search('tide code:harbour'))).toEqual(['notes.md']);
    expect(paths(await search('tide comments:>1'))).toEqual(['notes.md']);
    expect(paths(await search('tide comments:1')).sort()).toEqual(['draft.txt']);
    expect(paths(await search('tide -has:comments'))).toEqual(['code.R']);
    const r = await search('tide code:harbour comments:>0');
    expect(r.conditions).toEqual([
      { key: 'code', op: ':', value: 'harbour', not: false, from: 'coding' },
      { key: 'comments', op: '>', value: '0', not: false, from: 'comments' },
    ]);
    expect(r.files[0]!.values).toEqual([{ key: 'code', value: 'Harbour, Place' }, { key: 'comments', value: '2' }]);
    // What it can be narrowed by: theirs too, with what each is and its values in use, in the order components are
    // listed (their manifests', 0417 §4: Comments before Coding).
    const list = (await (await api('/api/features/search/properties')).json()) as PropertyList;
    expect(list.added).toEqual([
      { key: 'comments', from: 'comments', about: 'how many comments are on it', kind: 'number', count: 2, values: [] },
      { key: 'code', from: 'coding', about: 'a code on it, or under one', kind: 'tags', count: 1, values: [{ value: 'Harbour', count: 1 }, { value: 'Place', count: 1 }] },
    ]);
    // Off: no such property, so the words as typed.
    for (const id of ['coding', 'comments', 'annotations']) expect((await turn(id, false)).status).toBe(200);
    const off = await search('code:place');
    expect(off.conditions).toBeUndefined();
    expect(paths(off)).toEqual([]);
    expect(((await (await api('/api/features/search/properties')).json()) as PropertyList).added).toBeUndefined();
  });

  it('narrows by links and citations (0218, 0990): links-to and linked-from from Links, cites from the Library', async () => {
    writeFileSync(join(dir, 'storm.md'), '---\ntitle: Storm\nkuraa-document-id: k7f3q2ab\n---\n\nThe tide rose, as @hall2017 says [see also @smith2020, p. 3].\n');
    writeFileSync(join(dir, 'index.md'), '---\ntitle: Index\n---\n\nThe tide: <doc:k7f3q2ab>, and [the notes](notes.md). Mail ada@example.org.\n');
    await running.close();
    running = await startHost({ manifests: standardManifests, dir, port: 0, timings: { flushMs: 60_000, idleCommitMs: 60_000, maxCommitMs: 60_000, dropMs: 60_000 }, features: [searchFeature, linksFeature, libraryFeature] });
    // The workspace's index reads the documents as the host starts: looked at until it has.
    await expect.poll(async () => paths(await search('tide linked-from:index.md')).sort(), { timeout: 10_000 }).toEqual(['notes.md', 'storm.md']);
    expect(paths(await search('links-to:storm.md'))).toEqual(['index.md']);
    expect(paths(await search('tide -has:linked-from')).sort()).toEqual(['code.R', 'draft.txt', 'index.md']);
    expect(paths(await search('cites:hall2017'))).toEqual(['storm.md']);
    expect(paths(await search('tide has:cites'))).toEqual(['storm.md']);
    const r = await search('tide cites:smith2020');
    expect(r.conditions).toEqual([{ key: 'cites', op: ':', value: 'smith2020', not: false, from: 'library' }]);
    expect(r.files[0]!.values).toEqual([{ key: 'cites', value: 'hall2017, smith2020' }]);
    const list = (await (await api('/api/features/search/properties')).json()) as PropertyList;
    expect(list.added?.find((a) => a.key === 'cites')).toMatchObject({ from: 'library', kind: 'tags', count: 1 });
    expect(list.added?.find((a) => a.key === 'linked-from')).toMatchObject({ from: 'links', kind: 'tags', count: 2, values: [{ value: 'index.md', count: 2 }] });
  });

  it('passes over another component’s properties that are not keys, or are taken, and does not wait for one that is slow (0218)', async () => {
    const { contribute, defineHost } = await import('@kuraa-writer/host-kit');
    const { PROPERTIES } = await import('@kuraa-writer/search/contract');
    const bad = defineHost({
      id: 'bad-props',
      contributes: [contribute(PROPERTIES, {
        properties: [{ key: 'words', kind: 'number', about: 'a built-in' }, { key: 'Big Key', kind: 'text', about: 'no key' }, { key: 'mood', kind: 'text', about: 'how it feels' }],
        values: (paths) => Object.fromEntries(paths.map((p) => [p, { mood: p === 'notes.md' ? 'calm' : 'tense', words: 1 }])),
      })],
    });
    const slow = defineHost({
      id: 'slow-props',
      contributes: [contribute(PROPERTIES, {
        properties: [{ key: 'mood', kind: 'text', about: 'taken' }, { key: 'pace', kind: 'text', about: 'never comes' }],
        values: () => new Promise<never>(() => undefined),
      })],
    });
    await running.close();
    running = await startHost({ manifests: [...standardManifests, manifestOf('bad-props', { uses: { 'search.properties': '1.0' }, onByDefault: true }), manifestOf('slow-props', { uses: { 'search.properties': '1.0' }, onByDefault: true })], dir, port: 0, timings: { flushMs: 60_000, idleCommitMs: 60_000, maxCommitMs: 60_000, dropMs: 60_000 }, features: [searchFeature, bad, slow] });
    expect(paths(await search('tide mood:calm'))).toEqual(['notes.md']);
    // words still the built-in's.
    expect(paths(await search('tide words:1'))).toEqual([]);
    const at = Date.now();
    expect(paths(await search('tide pace:fast'))).toEqual([]);
    // Not waited for beyond a few seconds.
    expect(Date.now() - at).toBeLessThan(9000);
    const list = (await (await api('/api/features/search/properties')).json()) as PropertyList;
    expect(list.added?.map((a) => [a.key, a.from])).toEqual([['mood', 'bad-props'], ['pace', 'slow-props']]);
    expect(list.added![0]!.values.map((v) => v.value)).toContain('calm');
    expect(list.added![1]!.count).toBe(0);
  }, 20_000);

  it('keeps saved searches in the workspace’s file, one saved or taken away at a time, committed (0220)', async () => {
    const post = (body: object) => fetch(`${running.url}/api/features/search/searches`, { method: 'POST', headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json', [ASKED_BY]: encodeURIComponent(JSON.stringify(ADA)) }, body: JSON.stringify(body) });
    type Saved = { searches: { name: string; query: string }[]; problem?: string };
    const saved = async () => (await (await api('/api/features/search/searches')).json()) as Saved;
    expect(await saved()).toEqual({ searches: [] });
    expect((await post({ save: { name: 'Tides', query: 'tide  -in:elsewhere' } })).status).toBe(200);
    expect((await post({ save: { name: 'Notes', query: 'type:md' } })).status).toBe(200);
    expect((await saved()).searches).toEqual([{ name: 'Tides', query: 'tide  -in:elsewhere' }, { name: 'Notes', query: 'type:md' }]);
    const file = () => readFileSync(join(dir, '.kuraa-searches.yml'), 'utf8');
    expect(file()).toContain('name: Tides');
    await expect.poll(() => git(dir, 'status', '--porcelain', '--', '.kuraa-searches.yml'), { timeout: 5000 }).toBe('');
    // Credited to whoever saved it.
    expect(git(dir, 'log', '-1', '--format=%(trailers:key=Co-authored-by,valueonly)', '--', '.kuraa-searches.yml')).toContain('Ada <ada@example.org>');
    // Saved again under its name, in any case: in its place.
    await post({ save: { name: 'tides', query: 'tide' } });
    expect((await saved()).searches).toEqual([{ name: 'tides', query: 'tide' }, { name: 'Notes', query: 'type:md' }]);
    await post({ remove: 'NOTES' });
    expect((await saved()).searches).toEqual([{ name: 'tides', query: 'tide' }]);
    // Nothing to save, or to take away.
    expect((await post({ save: { name: 'x' } })).status).toBe(400);
    // Taken away, the last: no file.
    await post({ remove: 'tides' });
    expect(existsSync(join(dir, '.kuraa-searches.yml'))).toBe(false);
    // A file that is not saved searches: said, left as it is.
    writeFileSync(join(dir, '.kuraa-searches.yml'), 'searches: [unclosed\n');
    expect((await saved()).problem).toMatch(/can’t be read\. Mend or delete it/);
    expect((await post({ save: { name: 'A', query: 'a' } })).status).toBe(409);
    expect(file()).toBe('searches: [unclosed\n');
  });

  it('lists what a search finds, many at once, with their values and no lines (0220)', async () => {
    for (let i = 0; i < 40; i++) writeFileSync(join(dir, `n${String(i).padStart(2, '0')}.md`), `---\ntitle: Note ${i}\nstage: ${i % 2 ? 'odd' : 'even'}\n---\n\nShells ${i}.\n`);
    const r = (await (await api(`/api/features/search/search?q=${encodeURIComponent('shells stage:even')}&list=1`)).json()) as SearchResult;
    expect(r.files).toHaveLength(20);
    expect(r.truncated).toBe(false);
    expect(r.files.every((f) => f.lines.length === 0 && /^Note \d+$/.test(f.title ?? ''))).toBe(true);
    expect(r.files[0]!.values).toEqual([{ key: 'stage', value: 'even' }]);
    // Not a list: a page of them, with their lines.
    const page = await search('shells');
    expect(page.files).toHaveLength(30);
    expect(page.files[0]!.lines.length).toBeGreaterThan(0);
    expect(paths((await (await api(`/api/features/search/search?q=shells&list=1`)).json()) as SearchResult)).toHaveLength(40);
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
