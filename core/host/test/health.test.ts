// A workspace's health counted (docs/decisions/0744-a-workspaces-health-in-settings-workspace.md): its records by kind,
// lately, and those its base's order holds twice; its bases begun again; its history's versions by whom; its files by
// kind, the hidden left out.
import { afterAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileKind, filesHealth, historyFiles, historyHealth, recordsHealth, workspaceHealth } from '../src/health.js';
import { repositoryAt } from '../src/repositoryAt.js';
import { PastVersionsFacts } from '../src/peers/letGo.js';
import type { MemberRecord, RecordKind } from '../src/peers/records.js';

const dirs: string[] = [];
afterAll(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
function temp(): string {
  const d = realpathSync(mkdtempSync(join(tmpdir(), 'kuraa-health-')));
  dirs.push(d);
  return d;
}

const NOW = Date.UTC(2026, 11, 14, 12);
const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
let n = 0;
const record = (kind: RecordKind, at: number, o: Partial<MemberRecord> = {}): MemberRecord => ({ v: 1, kind, workspace: 'w1', subject: `s${n}`, by: 'd1', at, sig: `sig${n++}`, ...o });

describe('records', () => {
  it('counts them by kind, lately, and the week before', () => {
    const held = [
      record('vouch', NOW - 30 * DAY),
      record('signs', NOW - 3 * DAY),
      record('signs', NOW - 2 * HOUR),
      record('policy', NOW - 10 * DAY),
      record('policy', NOW - 1 * HOUR),
      record('policy', NOW - 1 * HOUR, { workspace: 'other' }),
    ];
    const h = recordsHealth(held, null, 'w1', NOW);
    expect(h.held).toBe(5);
    expect(h.lastDay).toBe(2);
    // Days 1 to 8 back: the signs three days back only (the policy ten days back is older).
    expect(h.weekBefore).toBe(1);
    expect(h.kinds.find((k) => k.kind === 'signs')).toEqual({ kind: 'signs', held: 2, inOrder: 0, lastDay: 1, lastWeek: 2 });
    expect(h.kinds.find((k) => k.kind === 'policy')).toMatchObject({ held: 2, lastDay: 1, lastWeek: 1 });
    expect(h.order).toBeNull();
    expect(h.checkpoints).toEqual({ first: null, count: 0, lastDay: 0 });
  });

  it('counts what the checkpoints place and what waits, and the checkpoints: the first, how many, how many lately', () => {
    const signs = record('signs', NOW - 5 * DAY);
    const ops = [1, 2, 3].map((d) => record('policy', NOW - d * DAY));
    const first = record('checkpoint', NOW - 9 * DAY);
    const more = [1, 2, 3, 4].map((h) => record('checkpoint', NOW - h * HOUR, { previous: 'b' }));
    const chain = [first, ...more].map((r) => ({ id: r.subject, previous: r.previous ?? null, placed: [], state: '0'.repeat(64), signers: [r.by] }));
    // Two operations placed, one waiting in the tail.
    const settled = { order: [signs, ...ops], chain, owner: null, writer: null, appointed: 0, open: false, ended: false, dispute: false, chainAt: null, begun: [], keys: ops.slice(0, 2).map((r) => `p:${r.subject}`), placed: ops.slice(0, 2), notes: [], final: [], tail: ops.slice(2), settles: 1, tailWaitsFor: null, waitingFor: null, disagrees: [], base: null, stateAfter: () => '0'.repeat(64), fullAfter: () => undefined };
    const h = recordsHealth([signs, ...ops, first, ...more], settled, 'w1', NOW);
    expect(h.order).toEqual({ records: 3, settled: 2 });
    expect(h.kinds.find((k) => k.kind === 'policy')).toMatchObject({ held: 3, inOrder: 2 });
    expect(h.kinds.find((k) => k.kind === 'signs')).toMatchObject({ held: 1, inOrder: 0 });
    expect(h.checkpoints).toEqual({ first: NOW - 9 * DAY, count: 5, lastDay: 4 });
  });
});

const git = (dir: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'commit.gpgsign=false', ...args], { cwd: dir, encoding: 'utf8' });
const commitAs = (dir: string, name: string, when: number, file: string) => {
  writeFileSync(join(dir, file), `${name} ${when}`);
  git(dir, 'add', '.');
  const date = new Date(when).toISOString();
  execFileSync('git', ['-c', `user.name=${name}`, '-c', 'user.email=x@example.org', '-c', 'commit.gpgsign=false', 'commit', '-qm', file], {
    cwd: dir,
    env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date },
  });
};

describe('history', () => {
  it('counts the versions, since when, the last week’s, and by whom', async () => {
    const dir = temp();
    git(dir, 'init', '-q', '-b', 'main');
    commitAs(dir, 'Ana', NOW - 40 * DAY, 'a.md');
    commitAs(dir, 'Ben', NOW - 3 * DAY, 'b.md');
    commitAs(dir, 'Ana', NOW - 1 * DAY, 'c.md');
    const h = await historyHealth(repositoryAt(dir), NOW);
    expect(h).toEqual({ versions: 3, since: Math.floor((NOW - 40 * DAY) / 1000) * 1000, lastWeek: 2, by: [{ name: 'Ana', versions: 2 }, { name: 'Ben', versions: 1 }] });
  });

  it('is none where nothing was saved yet', async () => {
    const dir = temp();
    git(dir, 'init', '-q', '-b', 'main');
    expect(await historyHealth(repositoryAt(dir), NOW)).toBeNull();
  });
});

describe('the files whose versions take the most room', () => {
  it('weighs each binary file by all its versions, one deleted too, and no text', async () => {
    const dir = temp();
    git(dir, 'init', '-q', '-b', 'main');
    const save = (file: string, bytes: Buffer | null) => {
      if (bytes) writeFileSync(join(dir, file), bytes);
      else rmSync(join(dir, file));
      git(dir, 'add', '-A');
      git(dir, '-c', 'user.name=Ana', '-c', 'user.email=x@example.org', 'commit', '-qm', file);
    };
    const bytes = (size: number, fill: number) => Buffer.alloc(size, Buffer.from([0, fill]));
    save('paper.pdf', bytes(3000, 1));
    save('paper.pdf', bytes(4000, 2));
    save('old.png', bytes(5000, 3));
    save('old.png', null);
    save('long.md', Buffer.from('words '.repeat(5000)));
    save('small.png', bytes(100, 4));
    expect(await historyFiles(repositoryAt(dir), 1000)).toEqual([
      { path: 'paper.pdf', versions: 2, bytes: 7000, deleted: false },
      { path: 'old.png', versions: 1, bytes: 5000, deleted: true },
    ]);
  });
});

describe('files', () => {
  it('counts them by kind, the hidden left out, the largest first', async () => {
    const dir = temp();
    mkdirSync(join(dir, 'notes'));
    mkdirSync(join(dir, '.kuraa'));
    writeFileSync(join(dir, 'a.md'), 'x'.repeat(10));
    writeFileSync(join(dir, 'notes', 'b.md'), 'x'.repeat(300));
    writeFileSync(join(dir, 'notes', 'photo.JPG'), 'x'.repeat(200));
    writeFileSync(join(dir, 'paper.pdf'), 'x'.repeat(50));
    writeFileSync(join(dir, 'data.csv'), 'x'.repeat(5));
    writeFileSync(join(dir, 'thing.bin'), 'x'.repeat(1));
    writeFileSync(join(dir, '.kuraa', 'settings.json'), 'x'.repeat(9999));
    writeFileSync(join(dir, '.git'), 'gitdir: elsewhere');
    const f = await filesHealth(dir);
    expect(f).toEqual({
      counts: { documents: 2, pictures: 1, pdfs: 1, data: 1, other: 1 },
      bytes: 566,
      largest: [
        { path: 'notes/b.md', bytes: 300 },
        { path: 'notes/photo.JPG', bytes: 200 },
        { path: 'paper.pdf', bytes: 50 },
        { path: 'a.md', bytes: 10 },
        { path: 'data.csv', bytes: 5 },
      ],
    });
    expect(fileKind('x.Rmd')).toBe('documents');
  });

  it('is none where the folder is gone, and a workspace that does not sync has no records', async () => {
    const dir = temp();
    git(dir, 'init', '-q', '-b', 'main');
    const h = await workspaceHealth({ dir: join(dir, 'gone'), repo: repositoryAt(dir), peers: null, facts: new PastVersionsFacts(), fetched: false, now: NOW });
    expect(h).toMatchObject({ records: null, history: null, files: null, carries: [] });
    // Nothing let go of here (0756): said as nothing, not as unknown.
    expect(h.pastVersions).toMatchObject({ letGo: { versions: 0, bytes: 0 }, checked: null, lacking: null });
  });
});
