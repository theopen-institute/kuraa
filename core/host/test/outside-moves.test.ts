// A move made in the file browser (0800): what is kept beside a document goes with it (its comments, its pictures),
// references follow, and the commit says the move; what cannot be followed is left, the file list saying whose it was;
// a document open while it is moved follows it, never written again at its old name.
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { annotationsFeature, writePage } from '@kuraa-writer/annotations';
import { commentsFeature } from '@kuraa-writer/comments';
import { standardManifests } from '@kuraa-writer/own-components';
import { startHost, type RunningHost } from './kuraa-host.js';
import { createPerson } from '../src/peers/person.js';
import { similarity, message } from '../src/outside-moves.js';

const FAST = { flushMs: 150, idleCommitMs: 600, maxCommitMs: 5000, dropMs: 400, outsideCommitMs: 200 };
const ALICE = { name: 'Alice Ng', email: 'alice@example.org', color: '#d33' };
const REPORT = '# Report\n\n![The bay](report.md.files/bay.png)\n\nFrom [the data](data.csv).\n\nA second paragraph.\n\nAnd a third.\n';
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const dirs: string[] = [];
const running: RunningHost[] = [];
let ME = '';
let MINE = '';

beforeAll(async () => {
  process.env.KURAA_PERSON = join(mkdtempSync(join(tmpdir(), 'kuraa-outside-moves-person-')), 'person.json');
  ME = (await createPerson('Alice Ng')).id;
  MINE = `@${ME}.jsonld`;
});

afterEach(async () => {
  for (const r of running.splice(0)) await r.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

async function until(cond: () => boolean | Promise<boolean>, what: string, said: string[] = [], ms = 15_000): Promise<void> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`Timed out waiting for ${what}. The host said:\n${said.join('\n') || '(nothing)'}`);
}

/** The files of the commit checked out, but the workspace's own folder. */
const committed = (dir: string) => git(dir, 'ls-tree', '-r', '--name-only', 'HEAD').split('\n').filter((p) => p && !p.startsWith('.kuraa/'));
/** The commits' subjects since `from`, oldest first. */
const since = (dir: string, from: string) => git(dir, 'log', '--reverse', '--format=%s', `${from}..HEAD`).split('\n').filter(Boolean);
const read = (dir: string, p: string) => readFileSync(join(dir, p), 'utf8');

/**
 * A workspace with a report, its picture and its comments beside it, a page linking to it, and a folder to move it
 * into; the host started on it with comments on, everything committed.
 */
async function workspace(): Promise<{ dir: string; h: RunningHost; said: string[]; start: string }> {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-outside-moves-'));
  dirs.push(dir);
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 'Test Host');
  git(dir, 'config', 'user.email', 'host@example.org');
  writeFileSync(join(dir, 'report.md'), REPORT);
  mkdirSync(join(dir, 'report.md.files'));
  writeFileSync(join(dir, 'report.md.files', 'bay.png'), 'not really a png');
  writeFileSync(join(dir, 'data.csv'), 'a,b\n1,2\n');
  writeFileSync(join(dir, 'index.md'), '# Index\n\nSee [the report](report.md).\n');
  mkdirSync(join(dir, 'ch'));
  writeFileSync(join(dir, 'ch', '.gitkeep'), '');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'Initial');
  const said: string[] = [];
  const h = await startHost({ manifests: standardManifests, dir, timings: FAST, features: [annotationsFeature, commentsFeature], log: (m: string) => said.push(m) });
  running.push(h);
  for (const id of ['annotations', 'comments']) {
    const res = await fetch(`${h.url}/api/features/${id}`, { method: 'PATCH', headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ on: true, by: ALICE }) });
    expect(res.status).toBe(200);
  }
  // A comment of Alice's, kept beside the report (0082), committed as one made outside the app is (0373).
  mkdirSync(join(dir, 'report.md.annotations'));
  const page = writePage([{ id: 'urn:uuid:1', type: 'Annotation', motivation: 'commenting', created: '2026-12-15T00:00:00Z', modified: '2026-12-15T00:00:00Z', body: { type: 'TextualBody', value: 'Which bay?', format: 'text/markdown', purpose: 'commenting' }, target: { source: 'report.md', selector: [{ type: 'TextQuoteSelector', exact: 'The bay', prefix: '', suffix: '' }] } }], ME)!;
  writeFileSync(join(dir, 'report.md.annotations', MINE), page);
  await until(() => committed(dir).includes(`report.md.annotations/${MINE}`) && git(dir, 'status', '--porcelain') === '', 'the comment committed', said);
  return { dir, h, said, start: git(dir, 'rev-parse', 'HEAD') };
}

describe('what a move made in the file browser takes with it (0800)', () => {
  it('carries a document’s comments and pictures when it is dragged alone, and references follow', async () => {
    const { dir, said, start } = await workspace();
    renameSync(join(dir, 'report.md'), join(dir, 'ch', 'report.md'));
    await until(() => committed(dir).includes(`ch/report.md.annotations/${MINE}`), 'the move committed', said);
    expect(committed(dir).sort()).toEqual(['ch/.gitkeep', 'ch/report.md', `ch/report.md.annotations/${MINE}`, 'ch/report.md.files/bay.png', 'data.csv', 'index.md']);
    expect(since(dir, start)).toEqual(['Move report.md to ch/']);
    // Said as a move (0222), each thing moved.
    const body = git(dir, 'log', '-1', '--format=%b');
    for (const [a, b] of [['report.md', 'ch/report.md'], ['report.md.files', 'ch/report.md.files'], ['report.md.annotations', 'ch/report.md.annotations']]) expect(body).toContain(`"${a}" "${b}"`);
    // The page pointing to it follows; the report's own links from its new place, its picture's beside it as before.
    expect(read(dir, 'index.md')).toContain('[the report](ch/report.md)');
    expect(read(dir, 'ch/report.md')).toContain('[the data](../data.csv)');
    expect(read(dir, 'ch/report.md')).toContain('![The bay](report.md.files/bay.png)');
    expect(existsSync(join(dir, 'report.md.annotations'))).toBe(false);
    expect(git(dir, 'status', '--porcelain')).toBe('');
  });

  it('takes a document moved and edited a little for the one moved, and one renamed in place by its bytes', async () => {
    const { dir, said, start } = await workspace();
    renameSync(join(dir, 'report.md'), join(dir, 'ch', 'report.md'));
    writeFileSync(join(dir, 'ch', 'report.md'), `${REPORT}\nA line added in another editor.\n`);
    await until(() => committed(dir).includes('ch/report.md.files/bay.png'), 'the edited move committed', said);
    expect(since(dir, start)).toEqual(['Move report.md to ch/']);
    const next = git(dir, 'rev-parse', 'HEAD');
    renameSync(join(dir, 'ch', 'report.md'), join(dir, 'ch', 'chapter-1.md'));
    await until(() => committed(dir).includes(`ch/chapter-1.md.annotations/${MINE}`), 'the rename committed', said);
    expect(since(dir, next)).toEqual(['Rename ch/report.md to ch/chapter-1.md']);
    expect(committed(dir)).toContain('ch/chapter-1.md.files/bay.png');
    expect(read(dir, 'index.md')).toContain('[the report](ch/chapter-1.md)');
    // Its picture's link names its new folder.
    expect(read(dir, 'ch/chapter-1.md')).toContain('![The bay](chapter-1.md.files/bay.png)');
  });

  it('takes a document renamed and rewritten at once for the one with its id', async () => {
    const { dir, said } = await workspace();
    const header = '---\nkuraa-document-id: 0b5f7c1e-3c55-4d43-9b0e-2f6d8c1a7e90\n---\n\n';
    writeFileSync(join(dir, 'report.md'), header + REPORT);
    await until(() => git(dir, 'show', 'HEAD:report.md').startsWith('---') && git(dir, 'status', '--porcelain') === '', 'its id committed', said);
    const from = git(dir, 'rev-parse', 'HEAD');
    unlinkSync(join(dir, 'report.md'));
    writeFileSync(join(dir, 'ch', 'paper.md'), `${header}# Paper\n\nAll of it written anew.\n`);
    await until(() => committed(dir).includes(`ch/paper.md.annotations/${MINE}`), 'the move committed', said);
    expect(since(dir, from)).toEqual(['Rename report.md to ch/paper.md']);
    expect(read(dir, 'index.md')).toContain('[the report](ch/paper.md)');
  });

  it('commits a document dragged with its folders as one move, references following', async () => {
    const { dir, h, said, start } = await workspace();
    for (const p of ['report.md', 'report.md.files', 'report.md.annotations']) renameSync(join(dir, p), join(dir, 'ch', p));
    await until(() => committed(dir).includes(`ch/report.md.annotations/${MINE}`) && !committed(dir).includes('report.md'), 'the move committed', said);
    expect(since(dir, start)).toEqual(['Move report.md to ch/']);
    expect(read(dir, 'index.md')).toContain('[the report](ch/report.md)');
    expect(read(dir, 'ch/report.md')).toContain('[the data](../data.csv)');
    expect(git(dir, 'status', '--porcelain')).toBe('');
    const tree = (await (await fetch(`${h.url}/api/tree`, { headers: { authorization: `Bearer ${h.token}` } })).json()) as { files: { path: string; notSynced?: string }[] };
    expect(tree.files.filter((f) => f.notSynced)).toEqual([]);
  });

  it('leaves what was kept beside a document deleted, the file list saying whose it was', async () => {
    const { dir, h, said } = await workspace();
    unlinkSync(join(dir, 'report.md'));
    await until(() => !committed(dir).includes('report.md'), 'the deletion committed', said);
    expect(committed(dir)).toContain(`report.md.annotations/${MINE}`);
    const tree = (await (await fetch(`${h.url}/api/tree`, { headers: { authorization: `Bearer ${h.token}` } })).json()) as { files: { path: string; of?: string; besideGone?: string }[] };
    const left = tree.files.filter((f) => f.besideGone);
    expect(left.map((f) => [f.path, f.besideGone]).sort()).toEqual([[`report.md.annotations/${MINE}`, 'report.md'], ['report.md.files/bay.png', 'report.md']]);
    expect(tree.files.find((f) => f.path === 'index.md')!.besideGone).toBeUndefined();
  });

  it('follows a document open in the app when it is moved, never writing it again where it was', async () => {
    const { dir, h, said, start } = await workspace();
    const res = await fetch(`${h.url}/api/rooms?path=report.md`, { headers: { authorization: `Bearer ${h.token}` } });
    expect(res.ok).toBe(true);
    renameSync(join(dir, 'report.md'), join(dir, 'ch', 'report.md'));
    await until(() => committed(dir).includes(`ch/report.md.annotations/${MINE}`) && !committed(dir).includes('report.md'), 'the move committed', said);
    expect(since(dir, start)).toEqual(['Move report.md to ch/']);
    await new Promise((r) => setTimeout(r, 800));
    expect(existsSync(join(dir, 'report.md'))).toBe(false);
  });
});

describe('telling a move', () => {
  it('takes half the lines in common for much the same text', () => {
    expect(similarity('a\nb\nc\nd', 'a\nb\nc\nd')).toBe(1);
    expect(similarity('a\nb\nc\nd', 'a\nb\nx\ny')).toBe(0.5);
    expect(similarity('a\nb', 'x\ny\nz')).toBe(0);
  });

  it('names a move as the app does', () => {
    expect(message([{ from: 'a.md', to: 'ch/a.md' }])).toBe('Move a.md to ch/');
    expect(message([{ from: 'ch/a.md', to: 'a.md' }])).toBe('Move ch/a.md to the top level');
    expect(message([{ from: 'a.md', to: 'b.md' }])).toBe('Rename a.md to b.md');
    expect(message([{ from: 'a.md', to: 'ch/a.md' }, { from: 'b.md', to: 'ch/b.md' }])).toBe('Move a.md, b.md to ch/');
    expect(message([{ from: 'a.md', to: 'ch/a.md' }, { from: 'b.md', to: 'c.md' }])).toBe('Move or rename a.md, b.md');
  });
});
