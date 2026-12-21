// "May this person change this path", asked on every way of the host's own to a commit, as the gate will ask it of the
// commit (1000 R1): the core's file routes refuse what is not this person's to change before anything is written, and
// do what is; a live room takes no edit of theirs to such a file.
import { describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ADA, api, connect, git, head, insertAt, repo, start, until } from './peers-setup.js';

/** Someone else, named by a rule: no one on this device. */
const SOMEONE = 'c'.repeat(64);

/** A workspace with a policy, on one device, whose person may change neither notes.md nor what is in chapters/. */
async function onlyReading() {
  const dir = repo();
  mkdirSync(join(dir, 'chapters'));
  writeFileSync(join(dir, 'chapters/one.md'), '# One\n');
  writeFileSync(join(dir, 'free.md'), '# Free\n');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'More');
  const a = await start(dir);
  await a.host.peers!.setRule('notes.md', [SOMEONE]);
  await a.host.peers!.setRule('chapters/', [SOMEONE]);
  await until(async () => !(await a.host.peers!.access('notes.md')).canWrite, 15_000, 'the rules');
  return { a, dir };
}

describe('the file routes ask whether this person may change the path (1000 R1)', () => {
  it('refuse making, moving and deleting what the policy keeps from them, before anything is written; do what it does not', async () => {
    const { a, dir } = await onlyReading();
    const files = (init: RequestInit, query = '') => api(a, `/api/files${query}`, init);
    const said = async (r: Response) => ({ status: r.status, error: ((await r.json()) as { error?: string }).error });
    const before = head(dir);

    // Making: a file, a folder, where the rules keep them out.
    expect(await said(await files({ method: 'POST', body: JSON.stringify({ path: 'chapters/two.md', content: '# Two\n' }) }))).toEqual({ status: 403, error: 'You may not make chapters/two.md' });
    expect(existsSync(join(dir, 'chapters/two.md'))).toBe(false);
    expect(await said(await api(a, '/api/folders', { method: 'POST', body: JSON.stringify({ path: 'chapters/later' }) }))).toEqual({ status: 403, error: 'You may not make chapters/later' });
    expect(existsSync(join(dir, 'chapters/later'))).toBe(false);
    // Moving: from where they may not, or to.
    expect(await said(await files({ method: 'PATCH', body: JSON.stringify({ from: 'notes.md', to: 'kept.md' }) }))).toEqual({ status: 403, error: 'You may not change notes.md' });
    expect(await said(await files({ method: 'PATCH', body: JSON.stringify({ from: 'free.md', to: 'chapters/free.md' }) }))).toEqual({ status: 403, error: 'You may not make chapters/free.md' });
    // A folder, by what is in it.
    expect(await said(await files({ method: 'PATCH', body: JSON.stringify({ from: 'chapters', to: 'parts' }) }))).toEqual({ status: 403, error: 'You may not change chapters/one.md' });
    expect(existsSync(join(dir, 'notes.md')) && existsSync(join(dir, 'free.md')) && existsSync(join(dir, 'chapters/one.md'))).toBe(true);
    // Deleting.
    expect(await said(await files({ method: 'DELETE' }, '?path=notes.md'))).toEqual({ status: 403, error: 'You may not change notes.md' });
    expect(await said(await files({ method: 'DELETE' }, '?path=chapters'))).toEqual({ status: 403, error: 'You may not change chapters/one.md' });
    expect(existsSync(join(dir, 'notes.md')) && existsSync(join(dir, 'chapters/one.md'))).toBe(true);
    // Nothing committed, nothing left in the working tree.
    expect(head(dir)).toBe(before);
    expect(git(dir, 'status', '--porcelain')).toBe('');

    // What the rules leave to anyone: done.
    expect((await files({ method: 'POST', body: JSON.stringify({ path: 'mine.md', content: '# Mine\n' }) })).status).toBe(201);
    expect((await api(a, '/api/folders', { method: 'POST', body: JSON.stringify({ path: 'drafts' }) })).status).toBe(201);
    expect((await files({ method: 'PATCH', body: JSON.stringify({ from: 'free.md', to: 'drafts/free.md' }) })).status).toBe(200);
    expect(existsSync(join(dir, 'drafts/free.md'))).toBe(true);
    expect((await files({ method: 'DELETE' }, '?path=mine.md')).status).toBe(200);
    expect(existsSync(join(dir, 'mine.md'))).toBe(false);
    // And the page is told the same as the routes ask (FileAccess.canWrite, mayMake).
    expect((await a.host.peers!.access('chapters/one.md')).canWrite).toBe(false);
    expect((await a.host.peers!.access('drafts/free.md')).canWrite).toBe(true);
    expect(await a.host.peers!.mayMake('chapters')).toBe(false);
    expect(await a.host.peers!.mayMake('drafts')).toBe(true);
  });
});

describe('a live room asks whether this person may change its file (1000 R1)', () => {
  it('takes no edit of theirs to a file the policy keeps from them; takes it where it does not', async () => {
    const { a, dir } = await onlyReading();
    const before = head(dir);
    const notes = readFileSync(join(dir, 'notes.md'), 'utf8');
    const c = await connect(a, ADA, 'notes.md');
    await until(() => c.read().textContent.includes('tide'), 5000, 'the document');
    // A page that types in it anyway (it shows it read only: FileAccess.canWrite): not taken by the host.
    c.write(insertAt(c.read(), 'The tide', 'Ada was here: '));
    await new Promise((r) => setTimeout(r, 1500));
    expect(await a.host.liveTextOf('notes.md')).not.toContain('Ada was here');
    expect(readFileSync(join(dir, 'notes.md'), 'utf8')).toBe(notes);
    expect(head(dir)).toBe(before);
    // A file the rules leave to anyone: taken, written and committed.
    writeFileSync(join(dir, 'free.md'), '# Free\n\nThe tide came in.\n');
    await until(() => git(dir, 'status', '--porcelain') === '', 10_000, 'free.md committed');
    const free = await connect(a, ADA, 'free.md');
    await until(() => free.read().textContent.includes('tide'), 5000, 'free.md');
    free.write(insertAt(free.read(), 'The tide', 'Ada was here: '));
    await until(() => readFileSync(join(dir, 'free.md'), 'utf8').includes('Ada was here'), 10_000, 'free.md written');
  });
});
