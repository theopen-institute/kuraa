// Templates (docs/decisions/0211-templates.md) on a host: the templates folders
// and their templates in order; a new document from a template, in a folder,
// with its title and the template's other fields, and an id of its own; a
// folder made a templates folder and an ordinary one again; a document saved as
// a template, a templates folder made where there is none; a folder's template
// for new documents (step 2): a draft there begins with it, its title to type,
// nothing on disk until something is typed; the name following the template
// renamed, forgotten when it is deleted.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { standardManifests } from '@kuraa-writer/own-components';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc';
import { compileFeature } from '@kuraa-writer/compile';
import { linksFeature } from '@kuraa-writer/links';
import { connectHeadless, type HeadlessClient } from '@kuraa-writer/session-prosemirror/testing';
import { templatesFeature } from '@kuraa-writer/templates';
import { wordsFeature } from '@kuraa-writer/words';
import { ASKED_BY } from '@kuraa-writer/feature-kit';
import { startHost, type RunningHost } from './kuraa-host.js';

const ANA = { name: 'Ana Lima', email: 'ana@example.org', color: '#d33' };
const FAST = { flushMs: 150, idleCommitMs: 500, maxCommitMs: 5000, dropMs: 400 };
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

async function until<T>(get: () => Promise<T>, ok: (v: T) => boolean, what: string, ms = 10_000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = await get();
    if (ok(v)) return v;
    if (Date.now() > end) throw new Error(`Timed out waiting for ${what}: ${JSON.stringify(v)}`);
    await new Promise((r) => setTimeout(r, 50));
  }
}

describe('Templates', () => {
  let dir: string;
  let running: RunningHost;
  const api = (path: string, init: RequestInit = {}) =>
    fetch(running.url + path, { ...init, headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json', ...(init.headers as Record<string, string> | undefined) } });
  // Who asks a feature's typed route (0417 §8): in its header, the body as it is.
  const by = { [ASKED_BY]: encodeURIComponent(JSON.stringify(ANA)) };
  const get = async (route: string) => {
    const r = await api(`/api/features/templates/${route}`);
    return { status: r.status, body: (await r.json()) as Record<string, unknown> };
  };
  const send = async (method: string, route: string, body?: object) => {
    const r = await api(`/api/features/templates/${route}`, { method, headers: by, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: r.status, body: (await r.json()) as Record<string, unknown> };
  };
  const read = (p: string) => readFileSync(join(dir, p), 'utf8');

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-templates-'));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'Test Host');
    git(dir, 'config', 'user.email', 'host@example.org');
    mkdirSync(join(dir, 'Templates/people'), { recursive: true });
    mkdirSync(join(dir, 'novel'), { recursive: true });
    writeFileSync(join(dir, 'Templates/.kuraa-templates.yml'), 'templates: true\n');
    writeFileSync(join(dir, 'Templates/scene.md'), '---\ntitle: Scene\nstatus: To do\ndocument-id: tmpl01\n---\n\n## Where\n\n## Who\n');
    writeFileSync(join(dir, 'Templates/chapter.md'), '---\ntitle: Chapter\n---\n\nOpening line.\n');
    writeFileSync(join(dir, 'Templates/.kuraa-order'), 'scene.md\nchapter.md\n');
    writeFileSync(join(dir, 'Templates/people/hero.md'), '---\ntitle: Hero\nlabel: Person\n---\n\n## Wants\n');
    writeFileSync(join(dir, 'novel/one.md'), '---\ntitle: One\nstatus: Draft\n---\n\nIt began at sea.\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
    running = await startHost({ dir, timings: FAST, manifests: standardManifests, features: [linksFeature, compileFeature, wordsFeature, templatesFeature] });
  });

  const clients: HeadlessClient[] = [];
  /** A draft's room (New document, 0097), joined: what it begins with. */
  const draft = async (path: string, by = '') => {
    const { room } = (await (await api(`/api/rooms?path=${encodeURIComponent(path)}&draft=1${by}`)).json()) as { room: string };
    const c = connectHeadless({ url: running.url.replace(/^http/, 'ws') + '/collab', room, token: running.token, user: ANA, schema: pandocMarkdown.schema });
    clients.push(c);
    await c.ready;
    return c;
  };

  afterEach(async () => {
    for (const c of clients.splice(0)) c.destroy();
    await running.close().catch(() => undefined);
    rmSync(dir, { recursive: true, force: true });
  });

  it('lists the templates folders and their templates, each folder in its order', async () => {
    const r = await get('templates');
    expect(r.body.folders).toEqual(['Templates']);
    expect(r.body.templates).toEqual([
      { path: 'Templates/scene.md', title: 'Scene', folder: 'Templates' },
      { path: 'Templates/chapter.md', title: 'Chapter', folder: 'Templates' },
      { path: 'Templates/people/hero.md', title: 'Hero', folder: 'Templates/people' },
    ]);
  });

  it('makes a new document from a template, in a folder, with its title, the template’s fields and an id of its own', async () => {
    const r = await send('POST', 'new', { template: 'Templates/scene.md', folder: 'novel', title: 'At the harbour' });
    expect(r).toEqual({ status: 200, body: { path: 'novel/at-the-harbour.md' } });
    const text = read('novel/at-the-harbour.md');
    expect(text).toContain('title: At the harbour');
    expect(text).toContain('status: To do');
    expect(text).toContain('## Where\n\n## Who');
    // Links gives a document made with another's id one of its own (0182).
    expect(text).not.toContain('tmpl01');
    expect(text).toMatch(/kuraa-document-id: ["']?[a-z0-9]{8}["']?/);
    expect(git(dir, 'log', '-1', '--format=%s%n%b')).toMatch(/^New novel\/at-the-harbour\.md from template Templates\/scene\.md[\s\S]*Co-authored-by: Ana Lima/);
    // At the top level too; a name taken gets a number.
    expect((await send('POST', 'new', { template: 'Templates/chapter.md', folder: '', title: 'One' })).body).toEqual({ path: 'one.md' });
    expect((await send('POST', 'new', { template: 'Templates/chapter.md', folder: 'novel', title: 'One' })).body).toEqual({ path: 'novel/one-2.md' });
  });

  it('refuses what is not a template, no title, and folders above the workspace', async () => {
    expect((await send('POST', 'new', { template: 'novel/one.md', folder: 'novel', title: 'X' })).status).toBe(400);
    expect((await send('POST', 'new', { template: 'Templates/scene.md', folder: 'novel', title: '  ' })).status).toBe(400);
    expect((await send('POST', 'new', { template: 'Templates/scene.md', folder: '../out', title: 'X' })).status).toBe(400);
    expect((await send('POST', 'new', { template: 'Templates/.kuraa-templates.yml', folder: 'novel', title: 'X' })).status).toBe(400);
  });

  it('makes a folder a templates folder, and an ordinary one again, its documents staying', async () => {
    expect((await send('POST', 'folder', { folder: 'novel' })).status).toBe(200);
    expect(existsSync(join(dir, 'novel/.kuraa-templates.yml'))).toBe(true);
    expect((await get('templates')).body.folders).toEqual(['novel', 'Templates']);
    expect((await send('POST', 'folder', { folder: 'novel' })).status).toBe(409);
    expect((await send('POST', 'folder', { folder: '' })).status).toBe(400);
    expect((await send('DELETE', `folder?folder=novel`)).status).toBe(200);
    expect(existsSync(join(dir, 'novel/.kuraa-templates.yml'))).toBe(false);
    expect(existsSync(join(dir, 'novel/one.md'))).toBe(true);
    expect((await get('templates')).body.folders).toEqual(['Templates']);
  });

  it('saves a document as a template, in the templates folder', async () => {
    const r = await send('POST', 'save', { path: 'novel/one.md' });
    expect(r.body).toEqual({ path: 'Templates/one.md', folder: 'Templates', title: 'One' });
    expect(read('Templates/one.md')).toContain('It began at sea.');
    expect((await send('POST', 'save', { path: 'Templates/one.md' })).status).toBe(409);
  });

  it('makes a Templates folder where there is none, with the first template saved', async () => {
    await send('DELETE', 'folder?folder=Templates');
    const r = await send('POST', 'save', { path: 'novel/one.md' });
    expect(r.body).toMatchObject({ path: 'Templates/one.md', folder: 'Templates' });
    expect(existsSync(join(dir, 'Templates/.kuraa-templates.yml'))).toBe(true);
    // In the commit that saved it; the folder, arranged, names it first in a commit of its own after (0306).
    expect(git(dir, 'log', '-1', '--grep=as a template', '--name-only', '--format=').split('\n').sort()).toEqual(['Templates/.kuraa-templates.yml', 'Templates/one.md']);
    expect(git(dir, 'log', '-1', '--format=%s')).toBe('Order after adding 2 files');
  });

  it('begins a draft in a folder with its template: its title to type, its fields and text, an id of its own; nothing on disk until something is typed', async () => {
    expect((await send('POST', 'default', { folder: 'novel', template: 'Templates/scene.md' })).body).toEqual({ folder: 'novel', template: 'Templates/scene.md', shape: null });
    expect(read('novel/.kuraa-templates.yml')).toContain('new: Templates/scene.md');
    expect((await get('templates')).body.defaults).toEqual({ novel: 'Templates/scene.md' });
    const c = await draft('novel/untitled-ab12c.md');
    const begun = pandocMarkdown.serialize(c.read());
    expect(pandocMarkdown.header!.title!.read(begun)).toBeNull();
    expect(begun).toContain('status: To do');
    expect(begun).toContain('## Where\n\n## Who');
    expect(begun).not.toContain('tmpl01');
    expect(begun).toMatch(/kuraa-document-id: ["']?[a-z0-9]{8}["']?/);
    // Untouched: nothing on disk.
    await new Promise((r) => setTimeout(r, 600));
    expect(existsSync(join(dir, 'novel/untitled-ab12c.md'))).toBe(false);
    // Its title typed: made.
    c.write(pandocMarkdown.parse(pandocMarkdown.header!.title!.write(begun, 'Harbour')).doc);
    await until(async () => (existsSync(join(dir, 'novel/untitled-ab12c.md')) ? read('novel/untitled-ab12c.md') : ''), (t) => t.includes('title: Harbour'), 'the file made');
    expect(read('novel/untitled-ab12c.md')).toContain('## Where');
    // A folder inside it begins with it too, until it says blank for itself, and again once it says nothing (1111).
    const inner = async (name: string) => pandocMarkdown.serialize((await draft(`novel/act one/untitled-${name}.md`)).read());
    expect(await inner('in001')).toContain('## Where');
    expect((await get('templates?folder=novel/act%20one')).body.above).toEqual({ folder: 'novel', title: 'Scene' });
    await send('POST', 'default', { folder: 'novel/act one', template: null, blank: true });
    expect(read('novel/act one/.kuraa-templates.yml')).toContain('blank: true');
    expect(await inner('in002')).not.toContain('## Where');
    await send('POST', 'default', { folder: 'novel/act one', template: null });
    expect(existsSync(join(dir, 'novel/act one/.kuraa-templates.yml'))).toBe(false);
    expect(await inner('in003')).toContain('## Where');
    // Another folder's draft, and the top level's, are blank, until the top level names one.
    expect(pandocMarkdown.serialize((await draft('elsewhere/untitled-zz999.md')).read())).not.toContain('## Where');
    expect(pandocMarkdown.serialize((await draft('untitled-top01.md')).read())).not.toContain('Opening line');
    await send('POST', 'default', { folder: '', template: 'Templates/chapter.md' });
    expect(read('.kuraa-templates.yml')).toContain('new: Templates/chapter.md');
    expect(pandocMarkdown.serialize((await draft('untitled-top02.md')).read())).toContain('Opening line.');
  });

  it('gives a document the pictures its template keeps: made from it, saved as one, and a draft once it is written (1143)', async () => {
    const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a1d5e5a90000000049454e44ae426082', 'hex');
    mkdirSync(join(dir, 'Templates/visit.md.files'));
    for (const n of ['map.png', 'key.png']) writeFileSync(join(dir, 'Templates/visit.md.files', n), PNG);
    writeFileSync(join(dir, 'Templates/visit.md'), '---\ntitle: Visit\n---\n\n![The map](visit.md.files/map.png)\n\n![The key](visit.md.files/key.png)\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'A visit');
    await until(() => get('templates'), (r) => JSON.stringify(r.body.templates).includes('visit.md'), 'the template listed');
    // New from template…, and Save as template of what it made.
    expect((await send('POST', 'new', { template: 'Templates/visit.md', folder: 'novel', title: 'Bay' })).body).toEqual({ path: 'novel/bay.md' });
    expect(read('novel/bay.md')).toContain('![The map](bay.md.files/map.png)');
    expect(readFileSync(join(dir, 'novel/bay.md.files/map.png'))).toEqual(PNG);
    expect((await send('POST', 'save', { path: 'novel/bay.md' })).body.path).toBe('Templates/bay.md');
    expect(read('Templates/bay.md')).toContain('![The key](bay.md.files/key.png)');
    expect(existsSync(join(dir, 'Templates/bay.md.files/key.png'))).toBe(true);
    // A draft shows them at once, with nothing on disk; written, it has those its text still names.
    await send('POST', 'default', { folder: 'novel', template: 'Templates/visit.md' });
    const at = 'novel/untitled-ij90k.md';
    const c = await draft(at);
    const begun = pandocMarkdown.serialize(c.read());
    expect(begun).toContain('![The map](untitled-ij90k.md.files/map.png)');
    const shown = await api(`/api/raw?path=${encodeURIComponent(`${at}.files/map.png`)}`);
    expect([shown.status, Buffer.from(await shown.arrayBuffer()).equals(PNG)]).toEqual([200, true]);
    expect((await api(`/api/raw?path=${encodeURIComponent(`${at}.files/other.png`)}`)).status).toBe(404);
    expect(existsSync(join(dir, `${at}.files`))).toBe(false);
    c.write(pandocMarkdown.parse(begun.replace(/!\[The key\]\(.*\)/, 'No key.')).doc);
    await until(async () => existsSync(join(dir, `${at}.files/map.png`)), (there) => there, 'its picture copied');
    expect(read(at)).toContain('![The map](untitled-ij90k.md.files/map.png)');
    await until(async () => git(dir, 'status', '--porcelain'), (s) => s === '', 'all of it committed');
    expect(existsSync(join(dir, `${at}.files/key.png`))).toBe(false);
  });

  it('fills in the date, the name and the folder as a document is made from a template, which keeps the words', async () => {
    const LOG = '---\ntitle: Log {{date}}\nauthor: "{{name}}"\n---\n\n{{name}}, in {{folder}}, {{weather}}.\n';
    writeFileSync(join(dir, 'Templates/log.md'), LOG);
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'A log');
    await until(() => get('templates'), (r) => JSON.stringify(r.body.templates).includes('log.md'), 'the template listed');
    // The title it begins its documents with, for the dialog.
    const { templates } = (await (await api('/api/features/templates/templates?folder=novel&date=2026-12-30', { headers: by })).json()) as { templates: { path: string; begins?: string }[] };
    expect(templates.filter((t) => t.begins)).toEqual([{ path: 'Templates/log.md', title: 'Log {{date}}', folder: 'Templates', begins: 'Log 2026-12-30' }]);
    // New from template…: whoever asks, on their day.
    expect((await send('POST', 'new', { template: 'Templates/log.md', folder: 'novel', title: 'Sea', date: '2026-12-30' })).status).toBe(200);
    expect(read('novel/sea.md')).toMatch(/title: Sea\nauthor: "?Ana Lima"?\n[\s\S]*\nAna Lima, in novel, \{\{weather\}\}\.\n/);
    // A draft from the folder's template, for whoever opens it: its title there to be changed, and nothing on disk while it is as it began.
    await send('POST', 'default', { folder: 'novel', template: 'Templates/log.md' });
    const c = await draft('novel/untitled-ef56g.md', '&name=Ana%20Lima&date=2020-01-02');
    const begun = pandocMarkdown.serialize(c.read());
    expect(pandocMarkdown.header!.title!.read(begun)).toBe('Log 2020-01-02');
    expect(begun).toContain('Ana Lima, in novel, {{weather}}.');
    c.write(pandocMarkdown.parse(begun.replace('novel,', 'novel, dry,')).doc);
    await until(async () => existsSync(join(dir, 'novel/untitled-ef56g.md')), (there) => there, 'the file made');
    // Typed in and taken away again at once: as it began, on whatever day.
    const same = await draft('novel/untitled-gh78i.md', '&name=Ana%20Lima&date=2020-01-02');
    const was = pandocMarkdown.serialize(same.read());
    same.write(pandocMarkdown.parse(was.replace('novel,', 'novel, dry,')).doc);
    same.write(pandocMarkdown.parse(was).doc);
    await new Promise((r) => setTimeout(r, 600));
    expect(existsSync(join(dir, 'novel/untitled-gh78i.md'))).toBe(false);
    // A template made from a template keeps the words.
    await send('POST', 'new', { template: 'Templates/log.md', folder: 'Templates/people', title: 'Talk', date: '2026-12-30' });
    expect(read('Templates/people/talk.md')).toContain('{{name}}, in {{folder}}');
    expect(read('Templates/log.md')).toBe(LOG);
  });

  it('leaves its templates out of the words written each day and of a book of the folder they are in', async () => {
    const ask = async (path: string) => (await (await api(`/api/features/${path}`, { headers: by })).json()) as Record<string, unknown>;
    // It began at sea: one.md's words alone, of all committed today.
    const { days } = (await ask('words/days?since=2020-01-01')) as { days: { people: { net: number }[] }[] };
    expect(days.map((d) => d.people.map((p) => p.net))).toEqual([[4]]);
    const book = async (folder: string) => ((await ask(`compile/contents?folder=${folder}`)).items as { path: string }[]).map((i) => i.path);
    expect(await book('')).toEqual(['novel', 'novel/one.md']);
    expect(await book('Templates')).toEqual(['Templates/people', 'Templates/people/hero.md', 'Templates/scene.md', 'Templates/chapter.md']);
  });

  it('names only templates, and none again; the file kept while it says something', async () => {
    expect((await send('POST', 'default', { folder: 'novel', template: 'novel/one.md' })).status).toBe(400);
    await send('POST', 'folder', { folder: 'novel' });
    await send('POST', 'default', { folder: 'novel', template: 'Templates/scene.md' });
    expect(read('novel/.kuraa-templates.yml')).toMatch(/templates: true[\s\S]*new: Templates\/scene\.md/);
    // Blank again: the file still says it is a templates folder.
    await send('POST', 'default', { folder: 'novel', template: null });
    expect(read('novel/.kuraa-templates.yml')).not.toContain('new:');
    expect((await get('templates')).body.folders).toEqual(['novel', 'Templates']);
    // Nor a templates folder: the file goes.
    await send('DELETE', 'folder?folder=novel');
    expect(existsSync(join(dir, 'novel/.kuraa-templates.yml'))).toBe(false);
  });

  it('follows the template when it, or its folder, is renamed, and forgets it when it is deleted', async () => {
    await send('POST', 'default', { folder: 'novel', template: 'Templates/scene.md' });
    const move = (from: string, to: string) => api('/api/files', { method: 'PATCH', body: JSON.stringify({ from, to }) });
    expect((await move('Templates/scene.md', 'Templates/a-scene.md')).status).toBe(200);
    await until(async () => read('novel/.kuraa-templates.yml'), (t) => t.includes('new: Templates/a-scene.md'), 'the template followed');
    expect((await move('Templates', 'Kit')).status).toBe(200);
    await until(async () => read('novel/.kuraa-templates.yml'), (t) => t.includes('new: Kit/a-scene.md'), 'its folder followed');
    expect(pandocMarkdown.serialize((await draft('novel/untitled-cd34e.md')).read())).toContain('## Where');
    expect((await api(`/api/files?path=${encodeURIComponent('Kit/a-scene.md')}`, { method: 'DELETE' })).status).toBe(200);
    await until(async () => existsSync(join(dir, 'novel/.kuraa-templates.yml')), (there) => !there, 'the template forgotten');
  });
});
