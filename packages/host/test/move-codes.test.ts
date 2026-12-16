// A move to another workspace takes its codes along (0798): the workspace it lands in is told what arrived and from
// where (`kuraa.moved-in`), and coding there brings the codes its codings name from the codebook of the workspace it
// came from, marked as brought; the move's note says so.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { standardManifests } from '@kuraa-writer/own-components';
import { annotationsFeature } from '@kuraa-writer/annotations';
import { codingFeature } from '@kuraa-writer/coding';
import { startHub, type RunningHub } from './kuraa-host.js';
import { createPerson } from '../src/peers/person.js';

const FAST = { flushMs: 100, idleCommitMs: 400, maxCommitMs: 3000, dropMs: 300 };
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const dirs: string[] = [];
const running: RunningHub[] = [];
let me = '';
const was = process.env.KURAA_PERSON;

beforeAll(async () => {
  process.env.KURAA_PERSON = join(mkdtempSync(join(tmpdir(), 'kuraa-movecodes-person-')), 'person.json');
  me = (await createPerson('Ana Lee')).id;
});
afterAll(() => {
  if (was === undefined) delete process.env.KURAA_PERSON;
  else process.env.KURAA_PERSON = was;
});
afterEach(async () => {
  for (const r of running.splice(0)) await r.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

async function hub(): Promise<RunningHub> {
  const root = mkdtempSync(join(tmpdir(), 'kuraa-movecodes-'));
  dirs.push(root);
  const h = await startHub({ root, hosts: { manifests: standardManifests, timings: FAST, features: [annotationsFeature, codingFeature] } });
  running.push(h);
  return h;
}

const call = (h: RunningHub, path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST') =>
  fetch(h.url + path, { method, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

async function workspace(h: RunningHub, name: string): Promise<{ id: string; path: string }> {
  const r = await call(h, '/hub/api/workspaces', { kind: 'new', name });
  expect(r.status).toBe(201);
  const w = ((await r.json()) as { workspace: { id: string; path: string } }).workspace;
  // Coding on, with the base it is built on.
  for (const id of ['annotations', 'coding']) {
    const on = await call(h, `/w/${w.id}/api/features/${id}`, { on: true, by: { name: 'Ana Lee' } }, 'PATCH');
    expect(on.status, await on.clone().text()).toBe(200);
  }
  return w;
}

/** What is on the disk committed, as another program would (the host commits what it writes itself). */
async function settled(dir: string): Promise<void> {
  for (let i = 0; i < 100; i++) {
    try {
      git(dir, 'add', '-A');
      git(dir, 'commit', '-qm', 'Changed on the disk');
    } catch {
      // Nothing left to commit, or the host committing it now.
    }
    if (!git(dir, 'status', '--porcelain')) return;
    await new Promise((r) => setTimeout(r, 100));
  }
}

describe('codes that come with a move (0798)', () => {
  it('brings the codes the moved codings name into the codebook there, marked as from where they came, and says so', async () => {
    const h = await hub();
    const one = await workspace(h, 'Fieldwork');
    const two = await workspace(h, 'Thesis');
    const add = async (w: { id: string }, label: string, broader?: string) => {
      const r = await call(h, `/w/${w.id}/api/features/coding/codebook`, { op: 'add', label, ...(broader ? { broader } : {}) });
      expect(r.status, await r.clone().text()).toBe(200);
      return ((await r.json()) as { id: string }).id;
    };
    const feeling = await add(one, 'Feeling');
    const distrust = await add(one, 'Distrust', feeling);
    await add(one, 'Unused');
    await add(two, 'Care');

    mkdirSync(join(one.path, 'Notes/a.md.annotations'), { recursive: true });
    writeFileSync(join(one.path, 'Notes/a.md'), '# A\n\nThe office was closed again.\n');
    writeFileSync(join(one.path, `Notes/a.md.annotations/@${me}.jsonld`), `${JSON.stringify({
      '@context': 'http://www.w3.org/ns/anno.jsonld', type: 'AnnotationPage', items: [{
        id: 'urn:uuid:00000000-0000-4000-8000-000000000001', type: 'Annotation', motivation: 'classifying', created: '2026-12-15T10:00:00Z',
        creator: { id: `urn:kuraa:person:${me}`, type: 'Person', name: 'Ana Lee' },
        body: { type: 'SpecificResource', source: distrust, purpose: 'classifying' },
        target: { source: '../a.md', selector: { type: 'TextQuoteSelector', exact: 'closed again' } },
      }],
    }, null, 2)}\n`);
    await settled(one.path);

    const r = await call(h, '/hub/api/move', { from: one.id, path: 'Notes', to: two.id, folder: '' });
    expect(r.status, await r.clone().text()).toBe(200);
    const moved = (await r.json()) as { path: string; notes: string[] };
    expect(moved.path).toBe('Notes');
    expect(moved.notes).toEqual(['2 codes were added to this workspace’s codebook from Fieldwork, for now: keep, merge or delete them in Codes.']);

    // There: Distrust and Feeling, which it is under, brought and marked; Unused not; Care as it was.
    const book = ((await (await call(h, `/w/${two.id}/api/features/coding/codebook`)).json()) as { book: { codes: { id: string; label: string; broader?: string; from?: string }[] } }).book;
    expect(book.codes.map((c) => [c.label, c.from ?? null]).sort()).toEqual([['Care', null], ['Distrust', 'Fieldwork'], ['Feeling', 'Fieldwork']]);
    expect(book.codes.find((c) => c.id === distrust)!.broader).toBe(feeling);
    // Committed there.
    expect(git(two.path, 'status', '--porcelain', '.kuraa/codebook.jsonld')).toBe('');
    expect(readFileSync(join(two.path, '.kuraa/codebook.jsonld'), 'utf8')).toContain('"broughtFrom":"Fieldwork"');
    // And nothing is missing now.
    expect(await (await call(h, `/w/${two.id}/api/features/coding/missing`)).json()).toEqual([]);
  });
});
