// Links between documents (docs/decisions/0182-links-between-documents.md) on a
// host: a document made here is given its id as it is made, in the commit that
// adds it (New file, a component's new files: the core gives it, 1000 M6,
// document-ids.test.ts); one that comes with an id keeps it, unless another
// document has it already; and where each id is, followed as documents are
// renamed, moved outside the app and retitled.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc';
import { linksFeature } from '@kuraa-writer/links';
import { connectHeadless, type HeadlessClient } from '@kuraa-writer/session-prosemirror/testing';
import { startHost, type RunningHost } from './kuraa-host.js';
import { standardManifests } from '@kuraa-writer/own-components';

const ANA = { name: 'Ana Lima', email: 'ana@example.org', color: '#d33' };
const FAST = { flushMs: 150, idleCommitMs: 500, maxCommitMs: 5000, dropMs: 400 };
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const ID_LINE = /^kuraa-document-id: ([a-z0-9]{8})$/m;

async function until<T>(get: () => Promise<T>, ok: (v: T) => boolean, what: string, ms = 10_000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = await get();
    if (ok(v)) return v;
    if (Date.now() > end) throw new Error(`Timed out waiting for ${what}: ${JSON.stringify(v)}`);
    await new Promise((r) => setTimeout(r, 50));
  }
}

describe('Links: ids', () => {
  let dir: string;
  let running: RunningHost;
  const api = (path: string, init: RequestInit = {}) =>
    fetch(running.url + path, { ...init, headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json' } });
  const lookup = async () => (await (await api('/api/features/links/ids')).json()) as { ids: Record<string, string>; titles: Record<string, string | null>; twice: Record<string, string[]>; headings?: Record<string, { anchor: string }[]>; aliases?: Record<string, Record<string, string>> };
  const make = async (path: string, content: string) => {
    const r = await api('/api/files', { method: 'POST', body: JSON.stringify({ path, content }) });
    expect(r.status).toBe(201);
  };
  const read = (p: string) => readFileSync(join(dir, p), 'utf8');

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-links-'));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'Test Host');
    git(dir, 'config', 'user.email', 'host@example.org');
    mkdirSync(join(dir, 'part'), { recursive: true });
    writeFileSync(join(dir, 'storm.md'), '---\ntitle: The Storm\nkuraa-document-id: k7f3q2ab\n---\n\nRain.\n');
    writeFileSync(join(dir, 'part/calm.md'), '---\ntitle: Calm\n---\n\nStill.\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
    running = await startHost({ manifests: standardManifests, dir, timings: FAST, features: [linksFeature] });
  });

  const clients: HeadlessClient[] = [];
  afterEach(async () => {
    for (const c of clients.splice(0)) c.destroy();
    await running.close().catch(() => undefined);
    rmSync(dir, { recursive: true, force: true });
  });

  // 0983: what each document was read as is kept on the device, and a host started again reads only what changed.
  it('keeps what it read of each document between starts, and reads one changed meanwhile anew', async () => {
    writeFileSync(join(dir, 'storm.md'), '---\ntitle: The Storm\nkuraa-document-id: k7f3q2ab\n---\n\n# Rain\n\nRain.\n');
    git(dir, 'commit', '-qam', 'A heading');
    await running.close();
    running = await startHost({ manifests: standardManifests, dir, timings: FAST, features: [linksFeature] });
    const first = await lookup();
    expect(first.ids).toEqual({ k7f3q2ab: 'storm.md' });
    expect(first.headings?.['storm.md']?.map((h) => h.anchor)).toEqual(['rain']);
    // Written a moment after the round, or as the host closes.
    await running.close();
    const kept = join(dir, '.git/kuraa/work/features/links/readings.json');
    type Kept = { docs: Record<string, { mark: string; read: { carried: { id: string; title: string | null } | null; headings: { anchor: string }[] | null } }> };
    const saved = await until(async () => (existsSync(kept) ? (JSON.parse(readFileSync(kept, 'utf8')) as Kept) : null), (k) => !!k?.docs['storm.md']?.read.headings?.length, 'the readings written') as Kept;
    expect(saved.docs['storm.md']?.read.carried).toEqual({ id: 'k7f3q2ab', title: 'The Storm' });

    // What is kept is what an unchanged document is read as: said here with a title its text does not have.
    saved.docs['storm.md']!.read.carried!.title = 'As kept';
    writeFileSync(kept, JSON.stringify(saved));
    running = await startHost({ manifests: standardManifests, dir, timings: FAST, features: [linksFeature] });
    expect((await lookup()).titles['storm.md']).toBe('As kept');

    // Changed while the host was closed: its text is another, so it is read anew, whatever was kept of it.
    await running.close();
    writeFileSync(join(dir, 'storm.md'), '---\ntitle: The Gale\nkuraa-document-id: k7f3q2ab\n---\n\n# Wind\n\nWind.\n');
    running = await startHost({ manifests: standardManifests, dir, timings: FAST, features: [linksFeature] });
    const after = await lookup();
    expect(after.titles['storm.md']).toBe('The Gale');
    expect(after.headings?.['storm.md']?.map((h) => h.anchor)).toEqual(['wind']);
  });

  it('gives a document made here its id as it is made, in the commit that adds it', async () => {
    await make('new.md', '---\ntitle: New\n---\n');
    const id = ID_LINE.exec(read('new.md'))?.[1];
    expect(id).toBeTruthy();
    // In its first version: the commit that made it, and no other.
    expect(git(dir, 'log', '--format=%s', '--', 'new.md')).toBe('Create new.md');
    expect(git(dir, 'show', 'HEAD:new.md')).toContain(`kuraa-document-id: ${id}`);

    // A header with a title and more keeps all of it.
    await make('titled.md', '---\ntitle: Titled\nauthor: Ana\n---\n\nText.\n');
    expect(read('titled.md')).toMatch(/^---\ntitle: Titled\nauthor: Ana\nkuraa-document-id: ["']?[a-z0-9]{8}["']?\n---\n\nText\.\n$/);

    // A component's new files too (an import, a split), through the core's own making of files.
    await running.host.createFiles([{ path: 'imported/one.md', text: '---\ntitle: One\n---\n\nText.\n' }, { path: 'imported/data.csv', text: 'a,b\n' }], { message: 'Import' });
    expect(read('imported/one.md')).toMatch(ID_LINE);
    expect(read('imported/data.csv')).toBe('a,b\n');

    // A plain Markdown file (a README) is never given a header for it: it is given one when it is first linked to.
    await make('README.md', '# Read me\n');
    expect(read('README.md')).toBe('# Read me\n');
    await make('empty.md', '');
    expect(read('empty.md')).toBe('');

    const ids = await until(lookup, (l) => Object.keys(l.ids).length === 4, 'the new documents in the lookup');
    expect(Object.values(ids.ids).sort()).toEqual(['imported/one.md', 'new.md', 'storm.md', 'titled.md']);
  });

  it('begins a draft (New file, 0097) with its id, before anything is typed: nothing on disk until something is, then in its first commit', async () => {
    const { room } = (await (await api(`/api/rooms?path=${encodeURIComponent('drafts/harbour.md')}&draft=1`)).json()) as { room: string };
    const c = connectHeadless({ url: running.url.replace(/^http/, 'ws') + '/collab', room, token: running.token, user: ANA, schema: pandocMarkdown.schema });
    clients.push(c);
    await c.ready;
    // In the room from the start, so nothing changes under the cursor as its title is typed.
    const id = ID_LINE.exec(pandocMarkdown.serialize(c.read()))?.[1];
    expect(id).toBeTruthy();
    // Untouched: nothing on disk.
    await new Promise((r) => setTimeout(r, 600));
    expect(existsSync(join(dir, 'drafts'))).toBe(false);
    // Its title typed (the page writes it into the header, first), then more.
    c.write(pandocMarkdown.parse(`---\ntitle: Harbour\nkuraa-document-id: ${id}\n---\n\nLog, day one.\n`).doc);
    await until(async () => (existsSync(join(dir, 'drafts/harbour.md')) ? read('drafts/harbour.md') : ''), (t) => t.includes('Log, day one.'), 'the file made');
    expect(read('drafts/harbour.md')).toBe(`---\ntitle: Harbour\nkuraa-document-id: ${id}\n---\n\nLog, day one.\n`);
    await until(async () => git(dir, 'log', '--format=%H', '--', 'drafts/harbour.md'), (h) => h !== '', 'the file committed');
    const first = git(dir, 'log', '--format=%H', '--', 'drafts/harbour.md').split('\n').pop()!;
    expect(git(dir, 'show', `${first}:drafts/harbour.md`)).toContain(`kuraa-document-id: ${id}`);
  });

  it('makes no file for a draft with nothing written in it, its id and an emptied title not; a document left empty deleted only when asked to (0682)', async () => {
    const { room } = (await (await api(`/api/rooms?path=${encodeURIComponent('drafts/empty.md')}&draft=1`)).json()) as { room: string };
    const c = connectHeadless({ url: running.url.replace(/^http/, 'ws') + '/collab', room, token: running.token, user: ANA, schema: pandocMarkdown.schema });
    clients.push(c);
    await c.ready;
    const id = ID_LINE.exec(pandocMarkdown.serialize(c.read()))?.[1];
    expect(id).toBeTruthy();
    // A title typed and taken away again (its field left empty), the text an empty paragraph: still no file.
    c.write(pandocMarkdown.parse(`---\ntitle: ""\nkuraa-document-id: ${id}\n---\n\n`).doc);
    await new Promise((r) => setTimeout(r, 600));
    expect(existsSync(join(dir, 'drafts/empty.md'))).toBe(false);
    // Asked to delete it if nothing is written: there is nothing to delete.
    expect(await (await api(`/api/files?path=${encodeURIComponent('drafts/empty.md')}&unwritten=1`, { method: 'DELETE' })).json()).toMatchObject({ commit: null, kept: false });
    // Written in: made. Then emptied again: kept while something is written, deleted, and committed so, once nothing is.
    c.write(pandocMarkdown.parse(`---\nkuraa-document-id: ${id}\n---\n\nA word.\n`).doc);
    await until(async () => (existsSync(join(dir, 'drafts/empty.md')) ? read('drafts/empty.md') : ''), (t) => t.includes('A word.'), 'the file made');
    expect(await (await api(`/api/files?path=${encodeURIComponent('drafts/empty.md')}&unwritten=1`, { method: 'DELETE' })).json()).toMatchObject({ commit: null, kept: true });
    expect(existsSync(join(dir, 'drafts/empty.md'))).toBe(true);
    c.write(pandocMarkdown.parse(`---\nkuraa-document-id: ${id}\n---\n\n`).doc);
    // (Asked again until the room has the emptied text: it is kept while it has the word.)
    const unwritten = async () => (await (await api(`/api/files?path=${encodeURIComponent('drafts/empty.md')}&unwritten=1`, { method: 'DELETE' })).json()) as { commit: string | null };
    await until(unwritten, (r) => r.commit !== null, 'deleted once nothing is written');
    expect(existsSync(join(dir, 'drafts/empty.md'))).toBe(false);
    expect(git(dir, 'log', '-1', '--format=%s', '--', 'drafts/empty.md')).toBe('Delete drafts/empty.md (nothing written in it)');
  });

  it('keeps the id a document comes with, unless another document has it already: a copy is given its own', async () => {
    await make('moved-in.md', '---\ntitle: From elsewhere\nkuraa-document-id: zz99yy88\n---\n');
    expect(read('moved-in.md')).toContain('kuraa-document-id: zz99yy88');
    await lookup();
    await make('copy.md', '---\ntitle: The Storm\nkuraa-document-id: k7f3q2ab\n---\n\nRain.\n');
    const id = ID_LINE.exec(read('copy.md'))?.[1];
    expect(id).toBeTruthy();
    expect(id).not.toBe('k7f3q2ab');
  });

  it('reads an id by its name before 0207, and gives a copy of one its own by the name now, the name before taken away', async () => {
    await lookup();
    // Written on the disk, as a document from before 0207 comes (by a merge, or a checkout).
    writeFileSync(join(dir, 'harbour.md'), '---\ntitle: Harbour\ndocument-id: old0harb\n---\n\nBoats.\n');
    await until(lookup, (l) => l.ids.old0harb === 'harbour.md', 'the id by its name before in the lookup');
    await make('harbour-copy.md', '---\ntitle: Harbour\ndocument-id: old0harb\n---\n\nBoats.\n');
    const copy = read('harbour-copy.md');
    expect(copy).toMatch(/^---\ntitle: Harbour\nkuraa-document-id: ["']?[a-z0-9]{8}["']?\n---\n\nBoats\.\n$/);
    expect(copy).not.toContain('old0harb');
    expect(read('harbour.md')).toContain('document-id: old0harb');
  });

  it('gives a copy its own id though it is made as the host starts, before every document has been read (0189)', async () => {
    // At once: no lookup asked first, so which ids are taken may not be known yet.
    await make('copy.md', '---\ntitle: The Storm\nkuraa-document-id: k7f3q2ab\n---\n\nRain.\n');
    const copy = await until(async () => read('copy.md'), (t) => ID_LINE.test(t) && !t.includes('k7f3q2ab'), 'the copy given an id of its own');
    expect(copy).toMatch(/^---\ntitle: The Storm\nkuraa-document-id: ["']?[a-z0-9]{8}["']?\n---\n\nRain\.\n$/);
    expect(read('storm.md')).toContain('kuraa-document-id: k7f3q2ab');
    expect((await until(lookup, (l) => Object.keys(l.ids).length === 2, 'both in the lookup')).twice).toEqual({});
  });

  it('leaves what is not a document as it is; while it is off, a document is given its id all the same (the core’s, 1000 M6)', async () => {
    await make('notes.txt', 'plain\n');
    expect(read('notes.txt')).toBe('plain\n');
    await api('/api/features/links', { method: 'PATCH', body: JSON.stringify({ on: false, by: ANA }) });
    await make('off.md', '---\ntitle: Off\n---\n');
    expect(read('off.md')).toMatch(ID_LINE);
  });

  it('gives a copy made outside the app an id of its own, the original keeping its; a move gives none', async () => {
    await lookup();
    copyFileSync(join(dir, 'storm.md'), join(dir, 'storm-copy.md'));
    const copy = await until(async () => read('storm-copy.md'), (t) => ID_LINE.test(t) && !t.includes('k7f3q2ab'), 'the copy given an id of its own');
    expect(read('storm.md')).toContain('kuraa-document-id: k7f3q2ab');
    expect(copy).toMatch(/^---\ntitle: The Storm\nkuraa-document-id: ["']?[a-z0-9]{8}["']?\n---\n\nRain\.\n$/);
    await until(async () => git(dir, 'log', '-1', '--format=%s'), (s) => s.startsWith('Give storm-copy.md an id of its own'), 'its commit');
    const ids = await until(lookup, (l) => Object.keys(l.ids).length === 2, 'both in the lookup');
    expect(ids.ids.k7f3q2ab).toBe('storm.md');
    expect(ids.twice).toEqual({});
    // Moved outside the app: the same document, its id as it was.
    renameSync(join(dir, 'storm.md'), join(dir, 'part/storm.md'));
    await until(lookup, (l) => l.ids.k7f3q2ab === 'part/storm.md', 'the move followed');
    expect(read('part/storm.md')).toContain('kuraa-document-id: k7f3q2ab');
  });

  it('says a linked document’s headings, and keeps what a reworded heading was called, so a link to it still finds it', async () => {
    await lookup();
    writeFileSync(join(dir, 'storm.md'), '---\ntitle: The Storm\nkuraa-document-id: k7f3q2ab\n---\n\n# The Harbour\n\nBoats.\n');
    await until(lookup, (l) => l.headings?.['storm.md']?.[0]?.anchor === 'the-harbour', 'its heading read');
    const headings = (await (await api('/api/features/links/headings?path=storm.md')).json()) as { headings: { anchor: string; text: string; line: number }[] };
    expect(headings.headings).toEqual([{ anchor: 'the-harbour', text: 'The Harbour', level: 1, line: 6 }]);
    // Reworded: the link naming what it was called still finds it.
    writeFileSync(join(dir, 'storm.md'), '---\ntitle: The Storm\nkuraa-document-id: k7f3q2ab\n---\n\n# The Old Harbour\n\nBoats.\n');
    const l = await until(lookup, (x) => x.headings?.['storm.md']?.[0]?.anchor === 'the-old-harbour', 'its heading read again');
    expect(l.aliases).toEqual({ 'storm.md': { 'the-harbour': 'the-old-harbour' } });
  });

  it('says which documents link to one: by its id, or by its path, not by what only looks like a link', async () => {
    mkdirSync(join(dir, 'notes'), { recursive: true });
    writeFileSync(join(dir, 'notes/day.md'), '---\ntitle: A day\n---\n\nSee <doc:k7f3q2ab>.\n');
    writeFileSync(join(dir, 'notes/old.md'), '---\ntitle: Old\n---\n\nSee [it](../storm.md).\n');
    writeFileSync(join(dir, 'notes/code.md'), '---\ntitle: Code\n---\n\n`<doc:k7f3q2ab>`\n');
    const linkedFrom = async (p: string) => (await (await api(`/api/features/links/linked-from?path=${encodeURIComponent(p)}`)).json()) as { documents: { path: string; title: string | null }[] };
    expect((await linkedFrom('storm.md')).documents).toEqual([{ path: 'notes/day.md', title: 'A day' }, { path: 'notes/old.md', title: 'Old' }]);
    expect((await linkedFrom('part/calm.md')).documents).toEqual([]);
    expect((await api('/api/features/links/linked-from?path=../x.md')).status).toBe(400);
  });

  it('says where each id is, and each such document’s title, as they are renamed, moved outside the app and retitled', async () => {
    expect(await lookup()).toEqual({ ids: { k7f3q2ab: 'storm.md' }, titles: { 'storm.md': 'The Storm' }, twice: {}, headings: { 'storm.md': [] }, aliases: {} });
    expect(await (await api('/api/features/links/id?path=storm.md')).json()).toEqual({ id: 'k7f3q2ab' });
    expect(await (await api('/api/features/links/id?path=part/calm.md')).json()).toEqual({ id: null });
    expect((await api('/api/features/links/id?path=../x.md')).status).toBe(400);

    // Renamed in the app.
    const r = await api('/api/files', { method: 'PATCH', body: JSON.stringify({ from: 'storm.md', to: 'the-storm.md' }) });
    expect(r.status).toBe(200);
    await until(lookup, (l) => l.ids.k7f3q2ab === 'the-storm.md', 'the rename followed');

    // Moved into a folder, and retitled, outside the app (Finder, an editor).
    renameSync(join(dir, 'the-storm.md'), join(dir, 'part/storm.md'));
    writeFileSync(join(dir, 'part/storm.md'), read('part/storm.md').replace('The Storm', 'The Great Storm'));
    // The watcher says the new path and the old one apart, in either order: followed once both are taken.
    const moved = await until(lookup, (l) => l.ids.k7f3q2ab === 'part/storm.md' && l.titles['part/storm.md'] === 'The Great Storm' && !('the-storm.md' in l.titles), 'the move outside the app followed');
    expect(moved.titles).toEqual({ 'part/storm.md': 'The Great Storm' });
  });
});
