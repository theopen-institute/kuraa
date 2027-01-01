// Kuraa Khaani (docs/decisions/0570-kuraa-khaani.md) on a host: a folder made a project, a document of a kind made in
// its kind's folder, one written from another (given an id for the link, and linked by it), the project's documents,
// links and next steps, and a document given a kind.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { standardManifests } from '@kuraa-writer/own-components';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ARRANGING, khaaniFeature, LATE } from '@kuraa-writer/khaani';
import { shapesFeature } from '@kuraa-writer/shapes';
import { wordsFeature } from '@kuraa-writer/words';
import { startHost, type RunningHost } from './kuraa-host.js';

const ANA = { name: 'Ana Lima', email: 'ana@example.org', color: '#d33' };
const FAST = { flushMs: 150, idleCommitMs: 500, maxCommitMs: 5000, dropMs: 400 };
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

describe('Kuraa Khaani', () => {
  let dir: string;
  let running: RunningHost;
  const api = (path: string, init: RequestInit = {}) =>
    fetch(running.url + path, { ...init, headers: { authorization: `Bearer ${running.token}`, 'content-type': 'application/json' } });
  const json = async (path: string, init?: RequestInit) => {
    const r = await api(path, init);
    expect(r.status, await r.clone().text()).toBe(200);
    return r.json();
  };
  const post = (path: string, body: object) => json(`/api/features/khaani/${path}`, { method: 'POST', body: JSON.stringify({ ...body, by: ANA }) });
  const file = (p: string) => readFileSync(join(dir, p), 'utf8');
  // Documents kept in their kinds' folders (0599) only where a test asks: the others' stay where they put them.
  // Projects read beforehand (0603) never: no reading meanwhile but each test's own.
  const was = { ...ARRANGING };
  const late = { ...LATE };
  beforeAll(() => {
    Object.assign(ARRANGING, { on: false, firstMs: 100, quietMs: 200 });
    LATE.warmMs = -1;
  });
  afterEach(() => {
    ARRANGING.on = false;
    LATE.waitMs = late.waitMs;
  });
  afterAll(() => {
    Object.assign(ARRANGING, was);
    Object.assign(LATE, late);
  });

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-khaani-'));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'Test Host');
    git(dir, 'config', 'user.email', 'host@example.org');
    mkdirSync(join(dir, 'study/notes'), { recursive: true });
    writeFileSync(join(dir, 'study/notes/dawn.md'), '---\ntitle: Dawn at the market\nkhaani-type: observation\n---\n\nThe stalls go up.\n');
    writeFileSync(join(dir, 'study/loose.md'), '---\ntitle: A loose note\n---\n\nWords.\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
    running = await startHost({ dir, timings: FAST, manifests: standardManifests, features: [khaaniFeature, shapesFeature, wordsFeature] });
    expect((await api('/api/features/khaani', { method: 'PATCH', body: JSON.stringify({ on: true, by: ANA }) })).status).toBe(200);
  });

  afterEach(async () => {
    await running.close().catch(() => undefined);
    rmSync(dir, { recursive: true, force: true });
  });

  it('makes a project, and writes a field memo from an observation, linked by its id', async () => {
    expect(await json('/api/features/khaani/project?folder=study')).toMatchObject({ project: null });
    await post('project', { folder: 'study' });
    expect(await json('/api/features/khaani/projects')).toEqual({ projects: ['study'], codes: {}, libraries: {} });

    let p = await json('/api/features/khaani/project?folder=study');
    expect(p.documents.map((d: { path: string; kind: string }) => [d.path, d.kind])).toEqual([['study/notes/dawn.md', 'observation']]);
    expect(p.unkinded).toEqual([{ path: 'study/loose.md', title: 'A loose note', words: 1, fields: { title: ['A loose note'] } }]);
    const step = p.steps.find((s: { action: { make?: string } }) => s.action.make === 'field-memo');
    expect(step.action).toEqual({ make: 'field-memo', from: 'study/notes/dawn.md', title: 'Dawn at the market, retold' });

    const { path } = await post('new', { folder: 'study', kind: 'field-memo', title: step.action.title, from: step.action.from });
    expect(path).toBe('study/Field memos/dawn-at-the-market-retold.md');
    const id = /kuraa-document-id: (\S+)/.exec(file('study/notes/dawn.md'))?.[1];
    expect(id).toBeTruthy();
    expect(file(path)).toContain(`from:\n  - doc:${id}`);
    expect(file(path)).toContain('khaani-type: field-memo');

    p = await json('/api/features/khaani/project?folder=study');
    const dawn = p.documents.find((d: { path: string }) => d.path === 'study/notes/dawn.md');
    expect(dawn.written).toEqual([path]);
    expect(p.steps.some((s: { about: string }) => s.about === 'study/notes/dawn.md')).toBe(false);
  });

  it('keeps favorites with the project, no document changed by one, and follows those renamed or moved (1033)', async () => {
    await post('project', { folder: 'study' });
    const dawn = 'study/notes/dawn.md';
    const before = { text: file(dawn), log: git(dir, 'log', '--format=%H', '--', dawn) };
    const stars = async () => (await json('/api/features/khaani/project?folder=study')).documents.filter((d: { favorite?: boolean }) => d.favorite).map((d: { path: string }) => d.path);
    expect(await stars()).toEqual([]);
    expect(await post('favorite', { folder: 'study', path: dawn, favorite: true })).toEqual({ path: dawn, favorite: true });
    expect(await stars()).toEqual([dawn]);
    expect(file('study/.kuraa-khaani-favorites')).toBe('notes/dawn.md\n');
    expect({ text: file(dawn), log: git(dir, 'log', '--format=%H', '--', dawn) }).toEqual(before);
    expect(git(dir, 'status', '--porcelain')).toBe('');
    // A document that is not there is refused.
    expect((await api('/api/features/khaani/favorite', { method: 'POST', body: JSON.stringify({ folder: 'study', path: 'study/none.md', favorite: true, by: ANA }) })).status).toBe(404);

    // Renamed, then its folder moved, then taken out of the project.
    const move = (from: string, to: string) => json('/api/files', { method: 'PATCH', body: JSON.stringify({ from, to, by: ANA }) });
    await move(dawn, 'study/notes/first light.md');
    await vi.waitFor(async () => expect(await stars()).toEqual(['study/notes/first light.md']), { timeout: 10_000 });
    await move('study/notes', 'study/fieldwork');
    await vi.waitFor(async () => expect(await stars()).toEqual(['study/fieldwork/first light.md']), { timeout: 10_000 });
    expect(await post('favorite', { folder: 'study', path: 'study/fieldwork/first light.md', favorite: false })).toMatchObject({ favorite: false });
    expect(await stars()).toEqual([]);
    expect(existsSync(join(dir, 'study/.kuraa-khaani-favorites'))).toBe(false);
  });

  it('begins a field memo as a copy of its observation, linked back, and says what was written from it (0604)', async () => {
    await post('project', { folder: 'study' });
    writeFileSync(join(dir, 'study/notes/dawn.md'), '---\ntitle: Dawn at the market\nkhaani-type: observation\nkhaani-date: 2026-12-09 05:40\nkhaani-location: Old market\n---\n\nThe stalls go up.\n\n## Later\n\nTea, then rain.\n');
    git(dir, 'commit', '-q', '-am', 'Dawn, dated');
    expect(await json(`/api/features/khaani/written?path=${encodeURIComponent('study/notes/dawn.md')}`)).toEqual({ folder: 'study', favorite: false, unkinded: false, library: null, written: [] });

    const { path } = await post('new', { folder: 'study', kind: 'field-memo', title: 'Dawn at the market, retold', from: 'study/notes/dawn.md', copy: true });
    const id = /kuraa-document-id: (\S+)/.exec(file('study/notes/dawn.md'))?.[1];
    const memo = file(path);
    expect(memo).toContain(`from:\n  - doc:${id}`);
    expect(memo).toContain('khaani-type: field-memo');
    expect(memo).toContain('The stalls go up.\n\n## Later\n\nTea, then rain.\n');
    // The observation's own fields stay its own: a field memo is dated and placed by what it was written from.
    expect(memo).not.toContain('khaani-date');
    expect(memo).not.toContain('Old market');
    expect(git(dir, 'log', '-1', '--format=%s', '--', path)).toBe('Write field memo Dawn at the market, retold, copied from study/notes/dawn.md');

    expect(await json(`/api/features/khaani/written?path=${encodeURIComponent('study/notes/dawn.md')}`)).toEqual({ folder: 'study', favorite: false, unkinded: false, library: null, written: [{ path, title: 'Dawn at the market, retold', kind: 'field-memo' }] });
    expect(await json('/api/features/khaani/written?path=loose.md')).toEqual({ folder: null, written: [] });
    // A document of the project with no kind: said, so that one can be chosen under its title (1147).
    writeFileSync(join(dir, 'study/notes/plain.md'), 'No kind yet.\n');
    expect(await json(`/api/features/khaani/written?path=${encodeURIComponent('study/notes/plain.md')}`)).toMatchObject({ folder: 'study', unkinded: true });
    rmSync(join(dir, 'study/notes/plain.md'));
    const p = await json('/api/features/khaani/project?folder=study');
    expect(p.documents.find((d: { path: string }) => d.path === 'study/notes/dawn.md')).toMatchObject({ dated: '2026-12-09 05:40', location: 'Old market', written: [path] });
    expect((await api('/api/features/khaani/new', { method: 'POST', body: JSON.stringify({ folder: 'study', kind: 'field-memo', title: 'Nothing', copy: true, by: ANA }) })).status).toBe(400);
  });

  it('marks a copy in its commit, and counts its words against its observation, not as written (0604 §3)', async () => {
    await post('project', { folder: 'study' });
    // Twelve words: the observation, as committed on another day.
    writeFileSync(join(dir, 'study/notes/dawn.md'), '---\ntitle: Dawn at the market\nkhaani-type: observation\n---\n\nThe stalls go up before light, then crates, then the first kettle.\n');
    execFileSync('git', ['commit', '-q', '-am', 'Dawn, written'], { cwd: dir, env: { ...process.env, GIT_AUTHOR_DATE: '2026-01-05T10:00:00+00:00', GIT_COMMITTER_DATE: '2026-01-05T10:00:00+00:00' } });
    const before = await json('/api/features/khaani/words?folder=study');
    const sum = (r: { days: { date: string; people: { net: number; added: number }[] }[] }, date: string) => {
      const people = r.days.find((d) => d.date === date)?.people ?? [];
      return { net: people.reduce((n, x) => n + x.net, 0), added: people.reduce((n, x) => n + x.added, 0) };
    };
    const at = (r: { days: { date: string; net: number; added: number }[] }, date: string) => r.days.find((d) => d.date === date) ?? { net: 0, added: 0 };
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const wordsBefore = sum(await json(`/api/features/words/days?since=${today}`), today);

    const { path } = await post('new', { folder: 'study', kind: 'field-memo', title: 'Dawn, retold', from: 'study/notes/dawn.md', copy: true });
    expect(git(dir, 'log', '-1', '--format=%B', '--', path)).toContain(`Kuraa-Copied: "study/notes/dawn.md" ${JSON.stringify(path)}`);
    const after = await json('/api/features/khaani/words?folder=study');
    const day = git(dir, 'log', '-1', '--format=%ad', '--date=format:%Y-%m-%d', '--', path);
    expect(day).toBe(today);
    // The project holds the copy's twelve words more; none of them written (the day had the first commit's already).
    expect(after.total).toBe(before.total + 12);
    expect(at(after, day)).toMatchObject({ net: at(before, day).net + 12, added: at(before, day).added });
    // Word counts, the same.
    expect(sum(await json(`/api/features/words/days?since=${day}`), day)).toEqual({ net: wordsBefore.net + 12, added: wordsBefore.added });
    // What is written in it then is written, as in any document.
    writeFileSync(join(dir, path), file(path).replace('the first kettle.', 'the first kettle. Nobody speaks yet.'));
    git(dir, 'commit', '-q', '-am', 'Retold a little');
    const later = await json('/api/features/khaani/words?folder=study');
    expect(at(later, day)).toMatchObject({ net: at(before, day).net + 15, added: at(before, day).added + 3 });
    // A copy of a file that is not there is refused.
    expect((await api('/api/features/khaani/new', { method: 'POST', body: JSON.stringify({ folder: 'study', kind: 'field-memo', title: 'Of nothing', from: 'study/none.md', copy: true, by: ANA }) })).status).toBe(404);
  });

  it('dates a new observation by the day the client says (khaani-date), and reads that day back', async () => {
    await post('project', { folder: 'study' });
    const { path } = await post('new', { folder: 'study', kind: 'observation', title: 'Tea at the stall', date: '2026-12-10' });
    expect(file(path)).toContain('khaani-date: 2026-12-10');
    const p = await json('/api/features/khaani/project?folder=study');
    expect(p.documents.find((d: { path: string }) => d.path === path)).toMatchObject({ kind: 'observation', dated: '2026-12-10' });
    expect((await api('/api/features/khaani/new', { method: 'POST', body: JSON.stringify({ folder: 'study', kind: 'observation', title: 'Later', date: 'today', by: ANA }) })).status).toBe(400);
  });

  it('writes what a new reading response reads (an item of a library, by its address), and no other kind’s', async () => {
    await post('project', { folder: 'study' });
    const item = 'http://zotero.org/users/123/items/ABCD2345';
    const { path } = await post('new', { folder: 'study', kind: 'reading-response', title: 'What Kinship Is', source: item });
    expect(file(path)).toContain(`source: ${item}`);
    const p = await json('/api/features/khaani/project?folder=study');
    expect(p.documents.find((d: { path: string }) => d.path === path)).toMatchObject({ kind: 'reading-response', source: item });
    expect(p.steps.some((s: { about: string; label: string }) => s.about === path && s.label === 'Say what it reads')).toBe(false);
    const other = await post('new', { folder: 'study', kind: 'observation', title: 'Not a reading', source: item });
    expect(file(other.path)).not.toContain('source:');
  });

  it('makes a concept map with its three sections, and gives a document a kind', async () => {
    await post('project', { folder: 'study' });
    const { path } = await post('new', { folder: 'study', kind: 'concept-map', title: 'Trust' });
    expect(file(path)).toMatch(/## Observations \{#observations\}\n\n## Arguments \{#arguments\}\n\n## Next steps \{#next-steps\}\n/);
    expect(file(path)).not.toContain('shape-version');
    await post('kind', { path: 'study/loose.md', kind: 'reading-response' });
    expect(file('study/loose.md')).toContain('khaani-type: reading-response');
    const p = await json('/api/features/khaani/project?folder=study');
    expect(p.unkinded).toEqual([]);
    expect(p.project.code).toBeNull();
    expect(p.steps.map((s: { label: string }) => s.label)).toEqual(expect.arrayContaining(['Fill in Arguments', 'Say what it reads', 'Write a literature memo']));
  });

  it('reads a concept map by the workspace’s shape in place of Khaani’s, and begins one from it (0586 step 4)', async () => {
    await post('project', { folder: 'study' });
    mkdirSync(join(dir, '.kuraa/shapes'), { recursive: true });
    writeFileSync(join(dir, '.kuraa/shapes/concept-map.yml'), [
      'id: concept-map',
      'version: 2',
      'record-version: true',
      'extends: khaani.concept-map',
      'body: any* section(observations) any* section(gaps) any* section(next-steps) any*',
      'parts:',
      '  arguments: null',
      '  claim: null',
      '  gaps:',
      '    heading: { words: [Gaps], id: gaps }',
      '    content: any*',
      '',
    ].join('\n'));
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'A project concept map');
    const { path } = await post('new', { folder: 'study', kind: 'concept-map', title: 'Trust' });
    expect(file(path)).toMatch(/## Observations \{#observations\}\n\n## Gaps \{#gaps\}\n\n## Next steps \{#next-steps\}\n/);
    const p = await json('/api/features/khaani/project?folder=study');
    const map = p.documents.find((d: { path: string }) => d.path === path);
    expect(map.findings.map((f: { part: string | null }) => f.part)).not.toContain('arguments');
    expect(p.steps.map((s: { label: string }) => s.label)).not.toContain('Fill in Arguments');
    // Its version recorded, as that shape says: one written to an older one said so, and still read.
    expect(file(path)).toContain('shape-version: 2');
    writeFileSync(join(dir, path), file(path).replace('shape-version: 2', 'shape-version: 1'));
    git(dir, 'commit', '-q', '-am', 'An older map');
    const later = await json('/api/features/khaani/project?folder=study');
    const older = later.documents.find((d: { path: string }) => d.path === path);
    expect(older.findings.map((f: { says: string }) => f.says)).toContain('Written to version 1 of Concept map, which is at version 2 now');
    expect(older.map.missing).toEqual([]);
  });

  it('keeps a project’s code in its file, and a concept map’s code in its header', async () => {
    await post('project', { folder: 'study' });
    await post('project-code', { folder: 'study', code: 'urn:uuid:root' });
    expect(file('study/.kuraa-khaani.yml')).toContain('code: urn:uuid:root');
    expect(file('study/.kuraa-khaani.yml')).toContain('observation: Observations');
    expect(await json('/api/features/khaani/projects')).toEqual({ projects: ['study'], codes: { study: 'urn:uuid:root' }, libraries: {} });
    const { path } = await post('new', { folder: 'study', kind: 'concept-map', title: 'Trust', code: 'urn:uuid:trust' });
    expect(file(path)).toContain('code: urn:uuid:trust');
    await post('map-code', { path, code: 'urn:uuid:credit' });
    expect(file(path)).toContain('code: urn:uuid:credit');
    await post('project-code', { folder: 'study', code: null });
    expect(file('study/.kuraa-khaani.yml')).not.toContain('code:');
  });

  it('copies kinds from another field, an import’s, into the documents of no kind; and asks again for those it says later', async () => {
    writeFileSync(join(dir, 'study/a.md'), '---\ntitle: At the gate\ntype: Observation\n---\n\nWords.\n');
    writeFileSync(join(dir, 'study/b.md'), '---\ntitle: The gate, retold\ntype: Field memo\n---\n\nWords.\n');
    writeFileSync(join(dir, 'study/c.md'), '---\ntitle: Errands\ntype: Errand\n---\n\nWords.\n');
    writeFileSync(join(dir, 'study/d.md'), '---\ntitle: Already one\nkhaani-type: concept-map\ntype: Observation\n---\n\nWords.\n');
    await post('project', { folder: 'study' });
    let p = await json('/api/features/khaani/project?folder=study');
    expect(p.unkinded.find((u: { path: string }) => u.path === 'study/a.md').fields).toMatchObject({ title: ['At the gate'], type: ['Observation'] });

    const r = await post('copy-kinds', { folder: 'study', from: { field: 'type', values: { Observation: 'observation', 'Field memo': 'field-memo' } } });
    expect(r).toEqual({ copied: 2 });
    expect(file('study/a.md')).toContain('khaani-type: observation');
    expect(file('study/b.md')).toContain('khaani-type: field-memo');
    expect(file('study/c.md')).not.toContain('khaani-type:');
    expect(file('study/d.md')).toContain('khaani-type: concept-map');
    expect(file('study/.kuraa-khaani.yml')).toContain(['kindsFrom:', '  field: type', '  values:', '    Observation: observation', '    Field memo: field-memo'].join('\n'));

    // One brought in later, saying its kind as the others did: a next step, which copies it.
    writeFileSync(join(dir, 'study/e.md'), '---\ntitle: At the gate again\ntype: Observation\n---\n\nWords.\n');
    await expect.poll(async () => (await json('/api/features/khaani/project?folder=study')).steps.find((s: { id: string }) => s.id === 'copy:type')?.text, { timeout: 10_000 }).toBe('1 document says its kind in “type”');
    p = await json('/api/features/khaani/project?folder=study');
    expect(p.project.kindsFrom.field).toBe('type');
  });

  it('dates observations from another field, an import’s, at a step, leaving those dated as they are (0602)', async () => {
    writeFileSync(join(dir, 'study/a.md'), '---\ntitle: At the gate\nkhaani-type: observation\ncreated-time: 2025-12-13\nlast-edited-time: 2026-01-02\n---\n\nWords.\n');
    writeFileSync(join(dir, 'study/b.md'), '---\ntitle: Dated\nkhaani-type: observation\nkhaani-date: 2025-11-01\ncreated-time: 2025-12-14\n---\n\nWords.\n');
    writeFileSync(join(dir, 'study/c.md'), '---\ntitle: A memo\nkhaani-type: field-memo\ncreated-time: 2025-12-15\n---\n\nWords.\n');
    await post('project', { folder: 'study' });
    const p = await json('/api/features/khaani/project?folder=study');
    const doc = (path: string) => p.documents.find((d: { path: string }) => d.path === path);
    expect(doc('study/a.md')).toMatchObject({ dated: null, datesSaid: { 'created-time': '2025-12-13', 'last-edited-time': '2026-01-02' } });
    expect(doc('study/b.md')).toMatchObject({ dated: '2025-11-01', datesSaid: null });
    expect(doc('study/c.md')).toMatchObject({ dated: '2025-12-15', datesSaid: null });
    expect(p.steps.find((s: { id: string }) => s.id.startsWith('dates:'))).toMatchObject({ id: 'dates:created-time', text: '1 observation has no date, and “created-time” says one', action: { dates: 'created-time' } });

    expect(await post('take-dates', { folder: 'study', field: 'created-time' })).toEqual({ dated: 1 });
    expect(file('study/a.md')).toContain('khaani-date: 2025-12-13');
    expect(file('study/b.md')).toContain('khaani-date: 2025-11-01');
    expect(file('study/c.md')).not.toContain('khaani-date');
    const after = await json('/api/features/khaani/project?folder=study');
    expect(after.steps.some((s: { id: string }) => s.id.startsWith('dates:'))).toBe(false);
  });

  it('counts a project’s words, and those written in it each day, from the history', async () => {
    await post('project', { folder: 'study' });
    const commitOn = (date: string, message: string) =>
      execFileSync('git', ['commit', '-q', '-m', message], { cwd: dir, env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } });
    writeFileSync(join(dir, 'study/notes/noon.md'), '---\ntitle: Noon\nkhaani-type: observation\n---\n\nThe crowd thins out now.\n');
    writeFileSync(join(dir, 'elsewhere.md'), '---\ntitle: Not the project’s\n---\n\nSeven words that are not the project’s.\n');
    git(dir, 'add', '-A');
    commitOn('2026-12-05T10:00:00+01:00', 'Noon');
    // Rewritten: two words fewer, three written.
    writeFileSync(join(dir, 'study/notes/noon.md'), '---\ntitle: Noon\nkhaani-type: observation\n---\n\nNobody stays long.\n');
    git(dir, 'add', '-A');
    commitOn('2026-12-07T09:00:00+01:00', 'Noon, again');

    const w = await json('/api/features/khaani/words?folder=study');
    // The stalls go up (4), Words (1), Nobody stays long (3).
    expect(w.total).toBe(8);
    expect(w.days).toEqual(expect.arrayContaining([{ date: '2026-12-05', net: 5, added: 5 }, { date: '2026-12-07', net: -2, added: 3 }]));
    // The days add up to what the folder holds; the document outside it is not counted.
    expect(w.days.reduce((n: number, d: { net: number }) => n + d.net, 0)).toBe(8);
    const p = await json('/api/features/khaani/project?folder=study');
    expect(p.documents.find((d: { path: string }) => d.path === 'study/notes/noon.md').words).toBe(3);
  });

  it('answers without when documents last changed where the history is not read in time, then with it; and reads a document again once it changed (0603)', async () => {
    await post('project', { folder: 'study' });
    LATE.waitMs = 0;
    const dawn = (p: { documents: { path: string; title: string; changed: string | null }[] }) => p.documents.find((d) => d.path === 'study/notes/dawn.md')!;
    expect(dawn(await json('/api/features/khaani/project?folder=study')).changed).toBeNull();
    // Read on meanwhile, and known when next asked.
    await expect.poll(async () => dawn(await json('/api/features/khaani/project?folder=study')).changed, { timeout: 10_000 }).not.toBeNull();

    // What was read is read again once the document's text has changed.
    writeFileSync(join(dir, 'study/notes/dawn.md'), '---\ntitle: Dawn, the stalls\nkhaani-type: observation\n---\n\nThe stalls go up, one by one.\n');
    await expect.poll(async () => dawn(await json('/api/features/khaani/project?folder=study')).title, { timeout: 10_000 }).toBe('Dawn, the stalls');
    expect(dawn(await json('/api/features/khaani/project?folder=study'))).toMatchObject({ words: 7 });
  });

  it('keeps each document of a kind in its kind’s folder, and follows a kind’s folder renamed (0599)', async () => {
    ARRANGING.on = true;
    mkdirSync(join(dir, 'study/Observations/Site A'), { recursive: true });
    writeFileSync(join(dir, 'study/Observations/dawn.md'), '---\ntitle: Another dawn\nkhaani-type: observation\n---\n\nStill dark.\n');
    writeFileSync(join(dir, 'study/Observations/Site A/noon.md'), '---\ntitle: Noon\nkhaani-type: observation\n---\n\nHot.\n');
    writeFileSync(join(dir, 'study/Observations/memo.md'), '---\ntitle: A memo among them\nkhaani-type: field-memo\n---\n\nRetold, of [the dawn](../notes/dawn.md).\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'More');
    await post('project', { folder: 'study' });

    // Out of place: into its kind's folder, numbered where its name is taken there; in its place (deeper too): left.
    await expect.poll(() => existsSync(join(dir, 'study/Observations/dawn-2.md')), { timeout: 10_000 }).toBe(true);
    expect(existsSync(join(dir, 'study/notes/dawn.md'))).toBe(false);
    expect(file('study/Observations/dawn-2.md')).toContain('title: Dawn at the market');
    await expect.poll(() => existsSync(join(dir, 'study/Field memos/memo.md')), { timeout: 10_000 }).toBe(true);
    expect(existsSync(join(dir, 'study/Observations/Site A/noon.md'))).toBe(true);
    expect(existsSync(join(dir, 'study/loose.md'))).toBe(true);
    // Both in one commit (1149), a link from one to the other following both.
    await expect.poll(() => git(dir, 'log', '-1', '--format=%s', '--', 'study/Field memos/memo.md')).toBe('Keep documents in the folders of their kinds');
    expect(git(dir, 'log', '-1', '--format=%H', '--', 'study/Observations/dawn-2.md')).toBe(git(dir, 'log', '-1', '--format=%H', '--', 'study/Field memos/memo.md'));
    expect(file('study/Field memos/memo.md')).toContain('[the dawn](../Observations/dawn-2.md)');

    // Given a kind: moved to its folder.
    await post('kind', { path: 'study/loose.md', kind: 'reading-response' });
    await expect.poll(() => existsSync(join(dir, 'study/Reading responses/loose.md')), { timeout: 10_000 }).toBe(true);
    expect(existsSync(join(dir, 'study/loose.md'))).toBe(false);
    await expect.poll(() => git(dir, 'log', '-1', '--format=%s', '--', 'study/Reading responses/loose.md')).toBe('Keep loose.md with the reading responses, in study/Reading responses');

    // A kind's folder renamed: the project's file follows it, and nothing is moved back.
    expect((await api('/api/files', { method: 'PATCH', body: JSON.stringify({ from: 'study/Observations', to: 'study/Field notes' }) })).status).toBe(200);
    await expect.poll(() => file('study/.kuraa-khaani.yml'), { timeout: 10_000 }).toContain('observation: Field notes');
    expect(file('study/.kuraa-khaani.yml')).toContain('field-memo: Field memos');
    const p = await json('/api/features/khaani/project?folder=study');
    expect(p.project.folders.observation).toBe('Field notes');
    await new Promise((r) => setTimeout(r, 1000));
    expect(existsSync(join(dir, 'study/Observations'))).toBe(false);
    expect(existsSync(join(dir, 'study/Field notes/Site A/noon.md'))).toBe(true);
    const { path } = await post('new', { folder: 'study', kind: 'observation', title: 'Dusk' });
    expect(path).toBe('study/Field notes/dusk.md');
  });
});
