// Merging commits as every device does: by document, never stopping on a
// conflict, and the same commit wherever it is made.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { isShownType, TypeRegistry, type DocumentType, type MergeSide } from '@kuraa-writer/kernel';
import { createTextType } from '@kuraa-writer/text-type';
import { standardTypes } from '@kuraa-writer/own-components/formats';
import { Git } from '../src/git.js';
import { MERGE_VERSION, mergeCommits, mergeSignature, movedTrailer, renamesFollowed } from '../src/merging.js';
import { DeviceBudget, startHost, type RunningHost } from './kuraa-host.js';
import { backupsWith, giveWorkspaceId, withBackups } from './backupStore.js';
import { repositoryAt } from '../src/repositoryAt.js';
import { ProgramRepository } from './programRepository.js';

const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const registry = new TypeRegistry();
for (const t of standardTypes) if (!isShownType(t)) registry.register(t);
const dirs: string[] = [];
let running: RunningHost | null = null;

afterEach(async () => {
  await running?.close();
  running = null;
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function repo(): string {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-merge-'));
  dirs.push(dir);
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 'Base');
  git(dir, 'config', 'user.email', 'base@example.org');
  writeFileSync(join(dir, 'notes.md'), '# Notes\n\nThe tide was out.\n\nWe counted crabs.\n\nIt rained.\n');
  writeFileSync(join(dir, 'plot.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1, 2]));
  writeFileSync(join(dir, 'gone.md'), 'Soon gone.\n');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'Base');
  return dir;
}

/** Commit on a new branch from main, as `who`. */
function branch(dir: string, name: string, who: string, files: Record<string, string | Buffer | null>): string {
  git(dir, 'checkout', '-q', '-b', name, 'main');
  for (const [f, content] of Object.entries(files)) {
    if (content === null) git(dir, 'rm', '-q', f);
    else writeFileSync(join(dir, f), content);
  }
  git(dir, 'add', '-A');
  git(dir, '-c', `user.name=${who}`, '-c', `user.email=${who.toLowerCase()}@example.org`, 'commit', '-q', '-m', `${who}'s edit`);
  const head = git(dir, 'rev-parse', 'HEAD');
  git(dir, 'checkout', '-q', 'main');
  return head;
}

const opts = { typeFor: (p: string, h: string) => registry.resolve(p, h) };
const show = (dir: string, rev: string) => git(dir, 'show', rev);

describe('mergeCommits', () => {
  it('merges documents by words, keeps a clash as a conflict block, and makes the same commit either way round', async () => {
    const dir = repo();
    const ada = branch(dir, 'ada', 'Ada', { 'notes.md': '# Notes\n\nThe tide was far out.\n\nWe counted 40 crabs.\n\nIt rained.\n' });
    const bo = branch(dir, 'bo', 'Bo', { 'notes.md': '# Notes\n\nThe tide was out, at noon.\n\nWe counted 41 crabs.\n\nIt rained hard.\n' });
    const g = repositoryAt(dir);
    const one = await mergeCommits(g, ada, bo, opts);
    const two = await mergeCommits(g, bo, ada, opts);
    expect(one.kind).toBe('merge');
    expect(two.commit).toBe(one.commit);
    expect(one.conflicts).toEqual([{ path: 'notes.md', count: 1 }]);
    const [first, second] = [ada, bo].sort();
    const by = (c: string) => (c === ada ? 'Ada' : 'Bo');
    const crabs = (c: string) => (c === ada ? '40' : '41');
    expect(show(dir, `${one.commit}:notes.md`)).toBe([
      '# Notes', '', 'The tide was far out, at noon.', '',
      ':::: {.conflict}', `::: {.version by="${by(first!)}" commit="${first!.slice(0, 7)}"}`, `We counted ${crabs(first!)} crabs.`, ':::', '',
      `::: {.version by="${by(second!)}" commit="${second!.slice(0, 7)}"}`, `We counted ${crabs(second!)} crabs.`, ':::', '',
      // What both started from (0247).
      '::: {.original}', 'We counted crabs.', ':::', '::::', '',
      'It rained hard.',
    ].join('\n'));
    expect(git(dir, 'log', '-1', '--format=%an <%ae>%n%P%n%s', one.commit)).toBe(`Kuraa <merge@kuraa.invalid>\n${first} ${second}\nMerge ${first!.slice(0, 7)} and ${second!.slice(0, 7)}`);
    // The working tree and branches are untouched.
    expect(git(dir, 'status', '--porcelain')).toBe('');
    expect(git(dir, 'rev-parse', 'main')).not.toBe(one.commit);
  });

  it('keeps a file changed on one side and deleted on the other, and saves the other version of a binary file beside it', async () => {
    const dir = repo();
    const ada = branch(dir, 'ada', 'Ada', { 'gone.md': null, 'plot.png': Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 9]) });
    const bo = branch(dir, 'bo', 'Bo', { 'gone.md': 'Kept, and changed.\n', 'plot.png': Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 7]) });
    const r = await mergeCommits(repositoryAt(dir), ada, bo, opts);
    expect(show(dir, `${r.commit}:gone.md`)).toBe('Kept, and changed.');
    const second = [ada, bo].sort()[1]!;
    expect(r.copies).toEqual([`plot.conflict-${second.slice(0, 7)}.png`]);
    expect(git(dir, 'ls-tree', '--name-only', r.commit).split('\n')).toEqual(['gone.md', 'notes.md', 'plot.conflict-' + second.slice(0, 7) + '.png', 'plot.png']);
  });

  it('merges a binary file both sides changed without what both started from, which a device may have let go of (0756)', async () => {
    const dir = repo();
    const base = git(dir, 'rev-parse', 'main:plot.png');
    const ada = branch(dir, 'ada', 'Ada', { 'plot.png': Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 9]) });
    const bo = branch(dir, 'bo', 'Bo', { 'plot.png': Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 7]) });
    rmSync(join(dir, '.git', 'objects', base.slice(0, 2), base.slice(2)));
    const r = await mergeCommits(repositoryAt(dir), ada, bo, opts);
    const second = [ada, bo].sort()[1]!;
    expect(r.copies).toEqual([`plot.conflict-${second.slice(0, 7)}.png`]);
  });

  it('merges the files about features as JSON: two devices turning on different features leave both on, and no conflict', async () => {
    const dir = repo();
    mkdirSync(join(dir, '.kuraa'));
    writeFileSync(join(dir, '.kuraa/features.json'), '{\n  "search": {\n    "on": false\n  }\n}\n');
    writeFileSync(join(dir, '.kuraa/companions.json'), '{\n  "suffixes": []\n}\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Features');
    const ada = branch(dir, 'ada', 'Ada', {
      '.kuraa/features.json': '{\n  "marks": {\n    "on": true\n  },\n  "search": {\n    "on": false\n  }\n}\n',
      '.kuraa/companions.json': '{\n  "suffixes": [\n    ".marks"\n  ]\n}\n',
    });
    const bo = branch(dir, 'bo', 'Bo', {
      '.kuraa/features.json': '{\n  "annotations": {\n    "on": true\n  },\n  "search": {\n    "on": false\n  }\n}\n',
      '.kuraa/companions.json': '{\n  "suffixes": [\n    ".annotations"\n  ]\n}\n',
    });
    const g = repositoryAt(dir);
    const one = await mergeCommits(g, ada, bo, opts);
    expect(one.conflicts).toEqual([]);
    expect((await mergeCommits(g, bo, ada, opts)).commit).toBe(one.commit);
    expect(JSON.parse(show(dir, `${one.commit}:.kuraa/features.json`))).toEqual({ annotations: { on: true }, marks: { on: true }, search: { on: false } });
    expect(JSON.parse(show(dir, `${one.commit}:.kuraa/companions.json`))).toEqual({ suffixes: ['.annotations', '.marks'] });
  });

  it('fast-forwards when one contains the other', async () => {
    const dir = repo();
    const ada = branch(dir, 'ada', 'Ada', { 'notes.md': '# Notes\n' });
    const main = git(dir, 'rev-parse', 'main');
    expect(await mergeCommits(repositoryAt(dir), main, ada, opts)).toMatchObject({ commit: ada, kind: 'fast-forward' });
    expect(await mergeCommits(repositoryAt(dir), ada, main, opts)).toMatchObject({ commit: ada, kind: 'same' });
  });
});

/** A commit of these changes made on `parents` (the first's tree), by `who`: a merge where there are two. */
function make(dir: string, parents: string[], who: string, files: Record<string, string | Buffer | null>, executable: string[] = [], message = `${who}'s edit`): string {
  git(dir, 'checkout', '-q', '-f', '--detach', parents[0]!);
  git(dir, 'clean', '-q', '-fd');
  for (const [f, content] of Object.entries(files)) {
    if (content === null) rmSync(join(dir, f), { recursive: true, force: true });
    else {
      mkdirSync(join(dir, f, '..'), { recursive: true });
      writeFileSync(join(dir, f), content);
    }
  }
  git(dir, 'add', '-A');
  for (const f of executable) git(dir, 'update-index', '--chmod=+x', f);
  const tree = git(dir, 'write-tree');
  const commit = git(dir, '-c', `user.name=${who}`, '-c', `user.email=${who.toLowerCase()}@example.org`, 'commit-tree', tree, ...parents.flatMap((p) => ['-p', p]), '-m', message);
  git(dir, 'checkout', '-q', '-f', 'main');
  return commit;
}

describe('Kuraa’s own merges (0222)', () => {
  /** The merge both ways round, which must be the same commit. */
  async function both(dir: string, a: string, b: string) {
    const g = repositoryAt(dir);
    const one = await mergeCommits(g, a, b, opts);
    expect((await mergeCommits(g, b, a, opts)).commit).toBe(one.commit);
    return one;
  }
  const files = (dir: string, c: string) => git(dir, 'ls-tree', '-r', '--name-only', c).split('\n');

  it('takes a change made under a new name where the other side renamed the file unchanged, either way round', async () => {
    const dir = repo();
    const base = git(dir, 'rev-parse', 'main');
    const ada = make(dir, [base], 'Ada', { 'notes.md': null, 'field/notes.md': readFileSync(join(dir, 'notes.md')) });
    const bo = make(dir, [base], 'Bo', { 'notes.md': '# Notes\n\nThe tide was out.\n\nWe counted crabs.\n\nIt rained all day.\n' });
    const r = await both(dir, ada, bo);
    expect(r.conflicts).toEqual([]);
    expect(files(dir, r.commit)).toEqual(['field/notes.md', 'gone.md', 'plot.png']);
    expect(show(dir, `${r.commit}:field/notes.md`)).toContain('It rained all day.');
  });

  it('takes a change to where the host said it moved the file, though the move changed it too', async () => {
    const dir = repo();
    const base = git(dir, 'rev-parse', 'main');
    const moved = '# Field notes\n\nThe tide was out.\n\nWe counted crabs.\n\nIt rained.\n';
    const ada = make(dir, [base], 'Ada', { 'notes.md': null, 'field/notes.md': moved }, [], `Rename notes.md to field/notes.md\n\n${movedTrailer('notes.md', 'field/notes.md')}`);
    const bo = make(dir, [base], 'Bo', { 'notes.md': '# Notes\n\nThe tide was out.\n\nWe counted crabs.\n\nIt rained all day.\n' });
    const r = await both(dir, ada, bo);
    expect(r.conflicts).toEqual([]);
    expect(files(dir, r.commit)).toEqual(['field/notes.md', 'gone.md', 'plot.png']);
    expect(show(dir, `${r.commit}:field/notes.md`)).toBe('# Field notes\n\nThe tide was out.\n\nWe counted crabs.\n\nIt rained all day.');
    // Without the host's word for it, a file changed as it moved is another file: the change stays where it was made.
    const unsaid = make(dir, [base], 'Ada', { 'notes.md': null, 'field/notes.md': moved });
    expect(files(dir, (await both(dir, unsaid, bo)).commit)).toEqual(['field/notes.md', 'gone.md', 'notes.md', 'plot.png']);
  });

  it('follows a folder the host moved, and a move made after it', async () => {
    const dir = repo();
    const base = make(dir, ['main'], 'Base', { 'drafts/one.md': '# One\n\nFirst.\n\nSecond.\n\nThird.\n' });
    const a1 = make(dir, [base], 'Ada', { 'drafts/one.md': null, 'book/one.md': '# One\n\nFirst, see [two](two.md).\n\nSecond.\n\nThird.\n' }, [], `Move drafts/ to book/\n\n${movedTrailer('drafts', 'book')}`);
    const ada = make(dir, [a1], 'Ada', { 'book/one.md': null, 'book/part/one.md': '# One\n\nFirst, see [two](../two.md).\n\nSecond.\n\nThird.\n' }, [], `Move book/one.md to book/part/\n\n${movedTrailer('book/one.md', 'book/part/one.md')}`);
    const bo = make(dir, [base], 'Bo', { 'drafts/one.md': '# One\n\nFirst.\n\nSecond.\n\nThird, and Bo’s.\n' });
    const r = await both(dir, ada, bo);
    expect(files(dir, r.commit)).toEqual(['book/part/one.md', 'gone.md', 'notes.md', 'plot.png']);
    expect(show(dir, `${r.commit}:book/part/one.md`)).toBe('# One\n\nFirst, see [two](../two.md).\n\nSecond.\n\nThird, and Bo’s.');
  });

  it('guesses no rename where the same content left or came at more than one name', async () => {
    const dir = repo();
    const base = make(dir, ['main'], 'Base', { 'a.md': 'Same.\n', 'b.md': 'Same.\n' });
    const ada = make(dir, [base], 'Ada', { 'a.md': null, 'b.md': null, 'c.md': 'Same.\n', 'd.md': 'Same.\n' });
    const bo = make(dir, [base], 'Bo', { 'a.md': 'Changed.\n' });
    const r = await both(dir, ada, bo);
    // Changed on one side, deleted on the other: kept, changed, where it was.
    expect(files(dir, r.commit)).toEqual(['a.md', 'c.md', 'd.md', 'gone.md', 'notes.md', 'plot.png']);
    expect(show(dir, `${r.commit}:a.md`)).toBe('Changed.');
  });

  it('keeps a mode one side changed with the change the other made to the file', async () => {
    const dir = repo();
    const base = make(dir, ['main'], 'Base', { 'run.sh': 'echo one\necho two\n' });
    const ada = make(dir, [base], 'Ada', {}, ['run.sh']);
    const bo = make(dir, [base], 'Bo', { 'run.sh': 'echo one\necho three\n' });
    const r = await both(dir, ada, bo);
    expect(git(dir, 'ls-tree', r.commit, '--', 'run.sh')).toMatch(/^100755 /);
    expect(show(dir, `${r.commit}:run.sh`)).toBe('echo one\necho three');
  });

  it('merges changes to lines a line apart, in a file no type opens', async () => {
    const dir = repo();
    const base = make(dir, ['main'], 'Base', { 'list.txt': 'one\ntwo\nthree\nfour\nfive\n' });
    const ada = make(dir, [base], 'Ada', { 'list.txt': 'one\nTWO\nthree\nfour\nfive\n' });
    const bo = make(dir, [base], 'Bo', { 'list.txt': 'one\ntwo\nthree\nFOUR\nfive\n' });
    const r = await both(dir, ada, bo);
    expect(r.conflicts).toEqual([]);
    expect(show(dir, `${r.commit}:list.txt`)).toBe('one\nTWO\nthree\nFOUR\nfive');
  });

  it('keeps a folder where the other side has a file of its name, and the file beside it', async () => {
    const dir = repo();
    const base = make(dir, ['main'], 'Base', { drafts: 'A file.\n' });
    const ada = make(dir, [base], 'Ada', { drafts: null, 'drafts/one.md': 'In a folder now.\n' });
    const bo = make(dir, [base], 'Bo', { drafts: 'A file, changed.\n' });
    const r = await both(dir, ada, bo);
    const beside = `drafts.conflict-${bo.slice(0, 7)}`;
    expect(r.copies).toEqual([beside]);
    expect(files(dir, r.commit)).toEqual(expect.arrayContaining(['drafts/one.md', beside]));
    expect(show(dir, `${r.commit}:${beside}`)).toBe('A file, changed.');
  });

  /**
   * A commit made by git's plumbing alone (no working tree, which a disk that does not tell case or Unicode form apart
   * would take one name of two for), on `parent`, with these files added.
   */
  function plumbed(dir: string, parent: string, who: string, added: Record<string, string>): string {
    const env = { ...process.env, GIT_INDEX_FILE: join(mkdtempSync(join(tmpdir(), 'kuraa-merge-index-')), 'index') };
    dirs.push(dirname(env.GIT_INDEX_FILE));
    execFileSync('git', ['read-tree', parent], { cwd: dir, env });
    for (const [path, text] of Object.entries(added)) {
      const blob = execFileSync('git', ['hash-object', '-w', '--stdin'], { cwd: dir, input: text, encoding: 'utf8' }).trim();
      execFileSync('git', ['update-index', '--add', '--cacheinfo', `100644,${blob},${path}`], { cwd: dir, env });
    }
    const tree = execFileSync('git', ['write-tree'], { cwd: dir, env, encoding: 'utf8' }).trim();
    return git(dir, '-c', `user.name=${who}`, '-c', `user.email=${who.toLowerCase()}@example.org`, 'commit-tree', tree, '-p', parent, '-m', `${who}'s edit`);
  }

  it('keeps both of two names a disk takes for one, the same but for case or Unicode form: the later beside (0832)', async () => {
    for (const [one, other] of [['Chapter.md', 'chapter.md'], ['caf\u00e9.md', 'cafe\u0301.md']] as const) {
      const dir = repo();
      // As another system's git writes them: here, git on a Mac would compose a decomposed name given it.
      git(dir, 'config', 'core.precomposeunicode', 'false');
      const base = git(dir, 'rev-parse', 'main');
      const ada = plumbed(dir, base, 'Ada', { [one]: 'Ada’s chapter.\n' });
      const bo = plumbed(dir, base, 'Bo', { [other]: 'Bo’s chapter.\n' });
      const r = await both(dir, ada, bo);
      const [first, second] = [ada, bo].sort() as [string, string];
      const [kept, moved] = first === ada ? [one, other] : [other, one];
      const beside = moved.replace(/\.md$/, `.conflict-${second.slice(0, 7)}.md`);
      expect(r.copies).toEqual([beside]);
      const tree = execFileSync('git', ['ls-tree', '-r', '-z', '--name-only', r.commit], { cwd: dir, encoding: 'utf8' }).split('\0').filter(Boolean);
      expect(tree).toEqual(expect.arrayContaining([kept, beside]));
      expect(tree).not.toContain(moved);
      expect(execFileSync('git', ['cat-file', 'blob', `${r.commit}:${beside}`], { cwd: dir, encoding: 'utf8' })).toBe(second === ada ? 'Ada’s chapter.\n' : 'Bo’s chapter.\n');
      // Nothing between two names that differ otherwise.
      const plain = await both(dir, plumbed(dir, base, 'Ada', { 'one.md': 'One.\n' }), plumbed(dir, base, 'Bo', { 'two.md': 'Two.\n' }));
      expect(plain.copies).toEqual([]);
    }
  });

  it('merges from the merge of the common ancestors where there are several, so a choice each side made differently stays a conflict', async () => {
    const dir = repo();
    const base = make(dir, ['main'], 'Base', { 'list.txt': 'one\ntwo\nthree\n' });
    const ada = make(dir, [base], 'Ada', { 'list.txt': 'one\nAda\nthree\n' });
    const bo = make(dir, [base], 'Bo', { 'list.txt': 'one\nBo\nthree\n' });
    // Each merged the other's, choosing differently: two common ancestors, ada and bo.
    const x = make(dir, [ada, bo], 'Ada', { 'list.txt': 'one\nAda\nthree\n' });
    const y = make(dir, [bo, ada], 'Bo', { 'list.txt': 'one\nBo\nthree\n' });
    expect(git(dir, 'merge-base', '--all', x, y).split('\n')).toHaveLength(2);
    const r = await both(dir, x, y);
    expect(r.conflicts).toEqual([{ path: 'list.txt', count: 1 }]);
  });

  describe('merges a file from the latest version both sides had of it (1164)', () => {
    const body = (...ps: string[]) => `${ps.join('\n\n')}\n`;
    const [start, ferry, winter, road] = ['We met in March.', 'The old ferry kept a list.', 'It remembered the winter.', 'The road was made later.'];
    const text = (dir: string, c: string, path = 'notes.md') => show(dir, `${c}:${path}`);
    /** What was written together, in a commit of each side's own; then what each made of it alone. */
    const session = (more: Record<string, string> = {}) => {
      const dir = repo();
      const base = git(dir, 'rev-parse', 'main');
      const from = make(dir, [base], 'Ada', { 'notes.md': body(start) });
      const together = { 'notes.md': body(start, ferry, winter, road) };
      return { dir, from, ada: make(dir, [from], 'Ada', together), bo: make(dir, [from], 'Bo', { ...together, ...more }) };
    };

    it('so what was written together comes once, and what one then took out of it stays out', async () => {
      const { dir, ada, bo } = session({ 'bo.md': 'Bo’s own.\n' });
      const a = make(dir, [ada], 'Ada', { 'notes.md': body(start, `${winter} So did we.`, road, 'The log said so.') });
      const b = make(dir, [bo], 'Bo', { 'notes.md': body(start, ferry, `${winter} Nobody agreed.`, 'The bridge came first.') });
      const r = await both(dir, a, b);
      const merged = text(dir, r.commit);
      // What both typed on in, each its own way, is theirs to choose: that alone.
      expect(r.conflicts).toEqual([{ path: 'notes.md', count: 1 }]);
      expect(merged.slice(0, merged.indexOf('::::')).trim()).toBe(start);
      expect(merged).not.toContain(ferry);
      expect(merged).not.toContain(road);
      for (const own of ['So did we.', 'Nobody agreed.', 'The log said so.', 'The bridge came first.']) expect(merged).toContain(own);
    });

    it('under the name one side gave it since, and a file the other left as both had it deleted', async () => {
      const { dir, ada, bo } = session({ 'bo.md': 'Bo’s own.\n' });
      const moved = make(dir, [ada], 'Ada', { 'notes.md': null, 'ferry.md': body(start, winter, road) }, [], `Rename\n\n${movedTrailer('notes.md', 'ferry.md')}`);
      const b = make(dir, [bo], 'Bo', { 'notes.md': body(start, ferry, winter, `${road} Long after.`) });
      const r = await both(dir, moved, b);
      expect(r.conflicts).toEqual([]);
      expect(text(dir, r.commit, 'ferry.md')).toBe(body(start, winter, `${road} Long after.`).trimEnd());
      const gone = make(dir, [ada], 'Ada', { 'notes.md': null });
      expect(files(dir, (await both(dir, gone, bo)).commit)).not.toContain('notes.md');
      // Changed since, it stays, as it did.
      expect(files(dir, (await both(dir, gone, b)).commit)).toContain('notes.md');
    });

    it('the one furthest into both, where one went back to an earlier; not one a merge kept out', async () => {
      const { dir, from, ada, bo } = session({ 'bo.md': 'Bo’s own.\n' });
      const on = { 'notes.md': body(start, ferry, winter, road, 'More, together.') };
      const back = make(dir, [make(dir, [ada], 'Ada', on)], 'Ada', { 'notes.md': body(start, ferry, winter, road) });
      const b = make(dir, [make(dir, [bo], 'Bo', on)], 'Bo', { 'notes.md': body(`${start} In the rain.`, ferry, winter, road, 'More, together.') });
      expect(text(dir, (await both(dir, back, b)).commit)).toBe(body(`${start} In the rain.`, ferry, winter, road).trimEnd());
      // Bo's version merged by Ada, and not taken (0066): what Bo made of it since is a change to what Ada has.
      const own = make(dir, [from], 'Ada', { 'ada.md': 'Ada’s own.\n' });
      const refused = make(dir, [own, bo], 'Ada', {});
      const cy = make(dir, [make(dir, [from], 'Cy', { 'notes.md': body(start, ferry, winter, road), 'cy.md': 'Cy’s own.\n' })], 'Cy', { 'notes.md': body(start, ferry, winter, road, 'Cy wrote on.') });
      const r = await both(dir, make(dir, [refused], 'Ada', { 'notes.md': body(`${start} In the sun.`) }), cy);
      expect(text(dir, r.commit)).toContain('In the sun.');
      expect(text(dir, r.commit)).toContain(ferry);
    });
  });
});

describe('merges whatever this computer’s git settings (0025)', () => {
  /** Run `fn` with git set up against merging the same way as others: settings and attributes of the person's, the system's, and the repository's. */
  async function hostile<T>(dir: string, fn: () => Promise<T>): Promise<T> {
    const home = mkdtempSync(join(tmpdir(), 'kuraa-home-'));
    dirs.push(home);
    const union = join(home, 'attributes');
    writeFileSync(union, '* merge=union\n');
    const config = `[core]\n\tattributesFile = ${union}\n[merge]\n\trenames = false\n\tdirectoryRenames = false\n\tconflictStyle = diff3\n[i18n]\n\tcommitEncoding = ISO-8859-1\n\tlogOutputEncoding = ISO-8859-1\n`;
    writeFileSync(join(home, '.gitconfig'), config);
    mkdirSync(join(home, 'xdg', 'git'), { recursive: true });
    writeFileSync(join(home, 'xdg', 'git', 'attributes'), '* merge=union\n');
    writeFileSync(join(home, 'system'), config);
    // The repository's own: its settings, info/attributes, and a .gitattributes not committed.
    git(dir, 'config', 'merge.renames', 'false');
    git(dir, 'config', 'merge.conflictStyle', 'zdiff3');
    git(dir, 'config', 'i18n.commitEncoding', 'ISO-8859-1');
    mkdirSync(join(dir, '.git', 'info'), { recursive: true });
    writeFileSync(join(dir, '.git', 'info', 'attributes'), '* merge=union\n');
    writeFileSync(join(dir, '.gitattributes'), '* merge=union\n');
    const vars = { HOME: home, XDG_CONFIG_HOME: join(home, 'xdg'), GIT_CONFIG_GLOBAL: join(home, '.gitconfig'), GIT_CONFIG_SYSTEM: join(home, 'system'), GIT_CONFIG_PARAMETERS: "'merge.renames'='false'" };
    const was = Object.fromEntries(Object.keys(vars).map((k) => [k, process.env[k]]));
    Object.assign(process.env, vars);
    try {
      return await fn();
    } finally {
      for (const [k, v] of Object.entries(was)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
      rmSync(join(dir, '.gitattributes'));
    }
  }

  it('makes the same merge commit with hostile settings and attributes as without', async () => {
    const dir = repo();
    // A clash in one sentence (git: a conflict; with merge=union: both lines), and a file renamed on one side, changed on the other.
    writeFileSync(join(dir, 'a.md'), '# A\n\nOne.\n\nTwo.\n\nThree.\n\nFour.\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'A file');
    git(dir, 'checkout', '-q', '-b', 'ada');
    writeFileSync(join(dir, 'notes.md'), '# Notes\n\nThe tide was low.\n\nWe counted crabs.\n\nIt rained.\n');
    git(dir, 'mv', 'a.md', 'b.md');
    git(dir, 'commit', '-q', '-am', 'Ada');
    const ada = git(dir, 'rev-parse', 'HEAD');
    git(dir, 'checkout', '-q', '-b', 'bo', 'main');
    writeFileSync(join(dir, 'notes.md'), '# Notes\n\nThe tide was gone.\n\nWe counted crabs.\n\nIt rained.\n');
    writeFileSync(join(dir, 'a.md'), '# A\n\nOne.\n\nTwo.\n\nThree.\n\nFour, and five.\n');
    git(dir, 'commit', '-q', '-am', 'Bo');
    const bo = git(dir, 'rev-parse', 'HEAD');
    git(dir, 'checkout', '-q', 'main');

    const plain = await mergeCommits(repositoryAt(dir), ada, bo, opts);
    const odd = await hostile(dir, () => mergeCommits(repositoryAt(dir), ada, bo, opts));
    expect(odd).toEqual(plain);
    expect(plain.conflicts).toEqual([{ path: 'notes.md', count: 1 }]);
    expect(show(dir, `${plain.commit}:notes.md`)).toContain(':::: {.conflict}');
    // The change followed the rename.
    expect(git(dir, 'ls-tree', '--name-only', plain.commit).split('\n')).toEqual(['b.md', 'gone.md', 'notes.md', 'plot.png']);
    expect(show(dir, `${plain.commit}:b.md`)).toContain('Four, and five.');
    expect(git(dir, 'cat-file', 'commit', plain.commit)).not.toContain('encoding');
    expect(git(dir, 'log', '-1', '--format=%B', plain.commit)).toContain(`Kuraa-Merge: ${MERGE_VERSION}`);
  });

  // The merge's rules with ids of 64 digits, made through git itself: libgit2 as Kuraa carries it reads no sha256
  // repository (its sha256 is a build of its own that git2-rs does not offer), so the host opens none (0346, known limits).
  it('merges in a repository with sha256 ids', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-merge-'));
    dirs.push(dir);
    git(dir, 'init', '-q', '-b', 'main', '--object-format=sha256');
    git(dir, 'config', 'user.name', 'Base');
    git(dir, 'config', 'user.email', 'base@example.org');
    writeFileSync(join(dir, 'notes.md'), '# Notes\n\nThe tide was out.\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Base');
    const ada = branch(dir, 'ada', 'Ada', { 'notes.md': '# Notes\n\nThe tide was low.\n' });
    const bo = branch(dir, 'bo', 'Bo', { 'notes.md': '# Notes\n\nThe tide was gone.\n' });
    const r = await mergeCommits(ProgramRepository.at(dir), ada, bo, opts);
    expect(r.commit).toMatch(/^[0-9a-f]{64}$/);
    expect(r.conflicts).toEqual([{ path: 'notes.md', count: 1 }]);
  });

  it('merges a document both sides gave the same new name from what it was before, not as two that say the same (1141)', async () => {
    const dir = repo();
    const text = 'My grandmother said the water came at night.';
    const named = (more: string) => `---\ntitle: The north wall\n---\n\n${more}\n`;
    // As a host does: the move said, with what was written.
    const renamed = async (name: string, body: string) => {
      const made = await repositoryAt(dir).commitFiles({ base: git(dir, 'rev-parse', 'main'), changes: [{ path: 'untitled.md', content: null }, { path: 'north.md', content: named(body) }], message: `${name}\n\n${movedTrailer('untitled.md', 'north.md')}\n` });
      return made!.commit;
    };
    writeFileSync(join(dir, 'untitled.md'), named(text));
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Untitled');
    const merged = async (x: string, y: string) => {
      const r = await mergeCommits(repositoryAt(dir), x, y, opts);
      expect((await mergeCommits(repositoryAt(dir), y, x, opts)).commit).toBe(r.commit);
      return { ...r, text: show(dir, `${r.commit}:north.md`), files: git(dir, 'ls-tree', '--name-only', r.commit).split('\n') };
    };
    // Written apart, in two places: both, and what they share once.
    const ada = await renamed('ada', `${text}\n\nThe council remembered it differently.`);
    const bo = await renamed('bo', `Nobody agreed about the date.\n\n${text}`);
    const both = await merged(ada, bo);
    expect(both.conflicts).toEqual([]);
    expect(both.text).toBe(named(`Nobody agreed about the date.\n\n${text}\n\nThe council remembered it differently.`).trimEnd());
    expect(both.files).not.toContain('untitled.md');
    // One only renamed it: the other's text.
    expect((await merged(ada, await renamed('cy', text))).text).toBe(show(dir, `${ada}:north.md`));
    // At one place: two versions to choose from, said so.
    const clash = await merged(await renamed('ada', `**${text} So said the council.**`), await renamed('bo', `**${text} Nobody agreed.**`));
    expect(clash.conflicts).toEqual([{ path: 'north.md', count: 1 }]);
  });

  it('keeps a document one side deleted and the other changed with the comments that were beside it (1166)', async () => {
    const dir = repo();
    const on = async (base: string, changes: Parameters<ReturnType<typeof repositoryAt>['commitFiles']>[0]['changes']) => (await repositoryAt(dir).commitFiles({ base, changes, message: 'A change' }))!.commit;
    const [ada, bo, cy] = ['ada', 'bo', 'cy'].map((n) => `notes.md.annotations/@${n}.jsonld`) as [string, string, string];
    const start = await on(git(dir, 'rev-parse', 'main'), [...[ada, bo, cy].map((path) => ({ path, content: `{"by":"${path}"}\n` })), { path: 'notes.mdx/a.md', content: 'Its own.\n' }]);
    const files = async (x: string, y: string) => {
      const r = await mergeCommits(repositoryAt(dir), x, y, opts);
      expect((await mergeCommits(repositoryAt(dir), y, x, opts)).commit).toBe(r.commit);
      return git(dir, 'ls-tree', '-r', '--name-only', r.commit).split('\n').filter((p) => p.startsWith('notes'));
    };
    // Deleted with its comments, in two commits as a host does it; and a folder whose name only begins so.
    const deleted = await on(await on(start, [{ path: 'notes.md', content: null }, { path: ada, content: null }]), [bo, cy, 'notes.mdx/a.md'].map((path) => ({ path, content: null })));
    const text = readFileSync(join(dir, 'notes.md'), 'utf8');
    const changed = await on(start, [{ path: 'notes.md', content: `${text}\nAnd on.\n` }]);
    expect(await files(deleted, changed)).toEqual(['notes.md', ada, bo, cy]);
    // A comment the one who changed it took out is out; nobody changed it: gone, with all that was beside it.
    expect(await files(deleted, await on(changed, [{ path: cy, content: null }]))).toEqual(['notes.md', ada, bo]);
    expect(await files(deleted, await on(start, [{ path: 'gone.md', content: null }]))).toEqual([]);
  });

  it('puts what one side added in a folder the other moved where the folder went (1142)', async () => {
    const dir = repo();
    const start = git(dir, 'rev-parse', 'main');
    const on = async (changes: Parameters<ReturnType<typeof repositoryAt>['commitFiles']>[0]['changes'], message: string) => (await repositoryAt(dir).commitFiles({ base: start, changes, message }))!.commit;
    const text = readFileSync(join(dir, 'notes.md'), 'utf8');
    // The document renamed, and its comments' folder with it, and said.
    const moves = `Rename\n\n${movedTrailer('notes.md', 'tide.md')}\n${movedTrailer('notes.md.annotations', 'tide.md.annotations')}\n`;
    const renamed = await on([{ path: 'notes.md', content: null }, { path: 'tide.md', content: text }], moves);
    const files = async (x: string, y: string) => {
      const r = await mergeCommits(repositoryAt(dir), x, y, opts);
      expect((await mergeCommits(repositoryAt(dir), y, x, opts)).commit).toBe(r.commit);
      return git(dir, 'ls-tree', '-r', '--name-only', r.commit).split('\n').filter((p) => p.includes('.md'));
    };
    const replied = await on([{ path: 'notes.md.annotations/@bo.jsonld', content: '{}\n' }], 'A reply');
    expect(await files(renamed, replied)).toEqual(['gone.md', 'tide.md', 'tide.md.annotations/@bo.jsonld']);
    expect(await renamesFollowed(repositoryAt(dir), renamed, replied)).toEqual(new Map([['notes.md.annotations/@bo.jsonld', 'tide.md.annotations/@bo.jsonld']].map(([a, b]) => [a, [b]])));
    // None there as it was renamed, and so nothing said of it (1165); renamed twice; and a file whose name only begins so.
    const once = await on([{ path: 'notes.md', content: null }, { path: 'tide.md', content: text }], `Rename\n\n${movedTrailer('notes.md', 'tide.md')}\n`);
    expect(await files(once, replied)).toEqual(['gone.md', 'tide.md', 'tide.md.annotations/@bo.jsonld']);
    const twice = (await repositoryAt(dir).commitFiles({ base: once, changes: [{ path: 'tide.md', content: null }, { path: 'field/log.md', content: text }], message: `Move\n\n${movedTrailer('tide.md', 'field/log.md')}\n` }))!.commit;
    expect(await files(twice, replied)).toEqual(['field/log.md', 'field/log.md.annotations/@bo.jsonld', 'gone.md']);
    const other = await on([{ path: 'notes.mdx/a.md', content: 'Its own.\n' }, { path: 'notes.md.bak.md', content: 'Its own.\n' }], 'Another');
    expect(await files(once, other)).toEqual(['gone.md', 'notes.md.bak.md', 'notes.mdx/a.md', 'tide.md']);
    // Not to be changed by who made it: it comes in nowhere.
    const kept = await mergeCommits(repositoryAt(dir), renamed, replied, { ...opts, keeps: new Map([['notes.md.annotations/@bo.jsonld', null], ['tide.md.annotations/@bo.jsonld', null]]) });
    expect(git(dir, 'ls-tree', '-r', '--name-only', kept.commit)).not.toContain('@bo');
    // A folder still there, with something in it, has not gone: what is added in it stays.
    const partly = await on([{ path: 'notes.md', content: null }, { path: 'tide.md', content: text }, { path: 'notes.md.annotations/@ada.jsonld', content: '{}\n' }], moves);
    expect(await files(partly, replied)).toEqual(['gone.md', 'notes.md.annotations/@ada.jsonld', 'notes.md.annotations/@bo.jsonld', 'tide.md']);
  });

  it('tells a type that asks when each side last changed the file, whatever else it changed since, or was moved (1087)', async () => {
    const dir = repo();
    const told: (number | undefined)[][] = [];
    const type: DocumentType = { ...createTextType({ id: 'settings', label: 'Settings', files: [{ extensions: ['.settings'] }], version: 1 }), mergeByTime: true, merge: (_: string, a: string, b: string, sides: [MergeSide, MergeSide]) => {
      told.push(sides.map((s) => s.changed));
      return { text: (sides[1].changed ?? 0) > (sides[0].changed ?? 0) ? b : a, conflicts: 0 };
    } };
    const at = async (base: string, path: string, content: string, time: number, message = path) => {
      const who = { name: 'Ada', email: 'ada@example.org', time, zone: '+0000' };
      return (await repositoryAt(dir).commitFiles({ base, changes: [{ path, content }], message, author: who, committer: who }))!.commit;
    };
    const start = await at(git(dir, 'rev-parse', 'main'), 'a.settings', 'sort: none\n', 1_000);
    // The older choice on the side with the newer commit.
    const older = await at(await at(start, 'a.settings', 'sort: done\n', 2_000), 'other.md', 'Ticked.\n', 9_000);
    const newer = await at(start, 'a.settings', 'sort: modified\n', 3_000);
    const merge = async (x: string, y: string, path = 'a.settings') => show(dir, `${(await mergeCommits(repositoryAt(dir), x, y, { typeFor: () => type })).commit}:${path}`);
    expect(await merge(older, newer)).toBe('sort: modified');
    expect(told.pop()!.sort()).toEqual([2_000, 3_000]);
    expect(await merge(newer, older)).toBe('sort: modified');
    // Moved on one side: the other's change of it, under its old name, is still that side's last.
    const who = { name: 'Bo', email: 'bo@example.org', time: 1_500, zone: '+0000' };
    const moved = (await repositoryAt(dir).commitFiles({ base: start, changes: [{ path: 'a.settings', content: null }, { path: 'b.settings', content: 'sort: title\n' }], message: `Moved\n\n${movedTrailer('a.settings', 'b.settings')}\n`, author: who, committer: who }))!.commit;
    expect(await merge(moved, older, 'b.settings')).toBe('sort: done');
    expect(told.pop()!.sort()).toEqual([1_500, 2_000]);
  });

  it('says nothing of which git merges, which stores the objects only (0222)', () => {
    expect(mergeSignature([])).toBe(`merge@${MERGE_VERSION}`);
  });

  it('merges alike whatever order the types came in, and says every type a file may be read by (0222)', async () => {
    const dir = repo();
    const ada = branch(dir, 'ada', 'Ada', { 'notes.md': '# Notes\n\nThe tide was far out.\n\nWe counted crabs.\n\nIt rained.\n' });
    const bo = branch(dir, 'bo', 'Bo', { 'notes.md': '# Notes\n\nThe tide was out, at noon.\n\nWe counted crabs.\n\nIt rained.\n' });
    // A format of someone else's for .md, as Pandoc Markdown's priority, that merges by lines.
    const md = standardTypes.find((t) => t.id === 'pandoc-markdown') as DocumentType;
    const { merge: _merge, ...rest } = md;
    const byLines: DocumentType = { ...rest, id: 'other-markdown', version: 1 };
    // Two devices with both, registered in either order: the same type takes notes.md, so the same merge.
    const made = await Promise.all([[md, byLines], [byLines, md]].map(async (types) => {
      const reg = new TypeRegistry();
      for (const t of types) reg.register(t);
      return (await mergeCommits(repositoryAt(dir), ada, bo, { typeFor: (p, h) => reg.resolve(p, h) })).commit;
    }));
    expect(made[1]).toBe(made[0]);
    // By lines: the two changes to one line are a conflict, which by words they are not.
    expect(show(dir, `${made[0]}:notes.md`)).toContain('<<<<<<<');
    // A device without it merges notes.md by words, and its signature says so; the order types came in is no part of it.
    const types = standardTypes.filter((t): t is DocumentType => !isShownType(t));
    expect(mergeSignature([...types, byLines])).not.toBe(mergeSignature(types));
    expect(mergeSignature([byLines, ...types])).toBe(mergeSignature([...types, byLines]));
    expect(mergeSignature([...types, { ...byLines, priority: 1 }])).not.toBe(mergeSignature([...types, byLines]));
    expect(mergeSignature([...types, { ...byLines, merge: md.merge }])).not.toBe(mergeSignature([...types, byLines]));
    // A type a workspace has read more files (0888) merges those as its own too: said, in any order.
    expect(mergeSignature([md], { '.txt': 'pandoc-markdown' })).not.toBe(mergeSignature([md]));
    expect(mergeSignature([md], { '.txt': 'pandoc-markdown', '.text': 'pandoc-markdown' })).toBe(mergeSignature([md], { '.text': 'pandoc-markdown', '.txt': 'pandoc-markdown' }));
    expect(mergeSignature([md], { '.txt': 'other-markdown' })).toBe(mergeSignature([md]));
  });
});

describe('Sync', () => {
  it('keeps a conflict in the document instead of stopping, and the tree counts it', async () => {
    const dir = repo();
    const remote = mkdtempSync(join(tmpdir(), 'kuraa-remote-'));
    const work = mkdtempSync(join(tmpdir(), 'kuraa-work-'));
    dirs.push(remote, work);
    execFileSync('git', ['clone', '-q', '--bare', dir, remote]);
    git(dir, 'remote', 'add', 'origin', remote);
    execFileSync('git', ['clone', '-q', remote, work]);
    writeFileSync(join(work, 'notes.md'), readFileSync(join(work, 'notes.md'), 'utf8').replace('It rained.', 'It rained all day.'));
    git(work, '-c', 'user.name=Bo', '-c', 'user.email=bo@example.org', 'commit', '-q', '-am', 'Edit elsewhere');
    git(work, 'push', '-q');
    writeFileSync(join(dir, 'notes.md'), readFileSync(join(dir, 'notes.md'), 'utf8').replace('It rained.', 'It poured.'));
    git(dir, 'commit', '-q', '-am', 'Local edit');

    running = await startHost({ dir, port: 0, ...withBackups(await backupsWith(giveWorkspaceId(dir), 'origin', remote)) });
    const api = (p: string, init: RequestInit = {}) => fetch(running!.url + p, { ...init, headers: { authorization: `Bearer ${running!.token}` } });
    const sync = (await (await api('/api/sync', { method: 'POST' })).json()) as { ok: boolean; message: string };
    expect(sync).toEqual({ ok: true, message: 'Synced with origin/main; 1 conflict kept in notes.md, to choose between in the document', head: expect.any(String), brought: expect.any(Number), conflicts: 1 });
    expect(readFileSync(join(dir, 'notes.md'), 'utf8')).toContain(':::: {.conflict}');
    expect(git(dir, 'status', '--porcelain')).toBe('');
    // Pushed: the remote has the merge.
    expect(git(remote, 'rev-parse', 'main')).toBe(git(dir, 'rev-parse', 'HEAD'));
    const tree = (await (await api('/api/tree')).json()) as { files: { path: string; conflicts?: number }[] };
    expect(tree.files.find((f) => f.path === 'notes.md')?.conflicts).toBe(1);
    expect(tree.files.find((f) => f.path === 'gone.md')).not.toHaveProperty('conflicts');
  });

  it('syncs with a personal backup on its own clock, on none while saving data, and at once when data may be spent again (0389)', async () => {
    const dir = repo();
    const remote = mkdtempSync(join(tmpdir(), 'kuraa-remote-'));
    const work = mkdtempSync(join(tmpdir(), 'kuraa-work-'));
    dirs.push(remote, work);
    execFileSync('git', ['clone', '-q', '--bare', dir, remote]);
    git(dir, 'remote', 'add', 'origin', remote);
    execFileSync('git', ['clone', '-q', remote, work]);
    const edit = (from: string, to: string) => {
      writeFileSync(join(work, 'notes.md'), readFileSync(join(work, 'notes.md'), 'utf8').replace(from, to));
      git(work, '-c', 'user.name=Bo', '-c', 'user.email=bo@example.org', 'commit', '-q', '-am', `Edit: ${to}`);
      git(work, 'push', '-q');
    };
    const has = (text: string) => readFileSync(join(dir, 'notes.md'), 'utf8').includes(text);
    const budget = new DeviceBudget();
    budget.setChoices({ saveBattery: 'system', saveData: 'always' });
    running = await startHost({ dir, port: 0, budget, timings: { onlineSyncMs: 300 }, ...withBackups(await backupsWith(giveWorkspaceId(dir), 'origin', remote)) });
    edit('It rained.', 'It rained all day.');
    // Saving data: nothing fetched on the clock.
    await new Promise((r) => setTimeout(r, 1500));
    expect(has('It rained all day.')).toBe(false);
    // Data may be spent: synced at once, then on the clock.
    budget.setChoices({ saveBattery: 'system', saveData: 'system' });
    await expect.poll(() => has('It rained all day.'), { timeout: 10_000 }).toBe(true);
    // Merged with this host's own commit (.kuraa/format.json, 0208): the merge pushed after it is checked out here,
    // so waited for at the backup before Bo pulls, or Bo's next push is refused as any push behind would be.
    await expect.poll(() => git(remote, 'rev-parse', 'main') === git(dir, 'rev-parse', 'HEAD'), { timeout: 10_000 }).toBe(true);
    git(work, 'pull', '-q');
    edit('It rained all day.', 'It rained all week.');
    await expect.poll(() => has('It rained all week.'), { timeout: 10_000 }).toBe(true);
  });
});

describe('merges that keep what was not theirs to change (0066)', () => {
  const opts = (keeps: Map<string, string | null>) => ({
    typeFor: (p: string, h: string) => registry.resolve(p, h),
    keeps,
    refused: [{ commit: 'ab'.repeat(20), path: 'notes.md', by: 'Bo' }],
  });

  it('keep this side’s version of a file, even where the other side holds this one (a merge all the same, on record)', async () => {
    const dir = repo();
    const g = repositoryAt(dir);
    const base = git(dir, 'rev-parse', 'HEAD');
    const before = git(dir, 'rev-parse', 'HEAD:notes.md');
    writeFileSync(join(dir, 'notes.md'), '# Notes\n\nBo was here.\n');
    writeFileSync(join(dir, 'extra.md'), 'Bo’s, where anyone may.\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Bo');
    const theirs = git(dir, 'rev-parse', 'HEAD');
    const out = await mergeCommits(g, base, theirs, opts(new Map([['notes.md', before]])));
    expect(out.kind).toBe('merge');
    expect(git(dir, 'rev-parse', `${out.commit}:notes.md`)).toBe(before);
    expect(git(dir, 'show', `${out.commit}:extra.md`)).toBe('Bo’s, where anyone may.');
    const message = git(dir, 'show', '-s', '--format=%B', out.commit);
    expect(message).toContain('Kept notes.md as it was: not Bo to change');
    expect(message).toContain(`Kuraa-Refused: ${'ab'.repeat(20)} notes.md`);
    // The same merge, made again (as another device would).
    expect((await mergeCommits(g, base, theirs, opts(new Map([['notes.md', before]])))).commit).toBe(out.commit);
  });

  it('keep the kept side’s mode with its version, whichever device merges: a refused change making a file executable leaves none (1000 A16)', async () => {
    const dir = repo();
    const g = repositoryAt(dir);
    const base = make(dir, ['main'], 'Base', { 'run.sh': 'echo one\n' });
    const ada = make(dir, [base], 'Ada', { 'extra.md': 'Ada’s.\n' });
    const kept = git(dir, 'rev-parse', `${ada}:run.sh`);
    // Bo, who may not change it, changes it and makes it executable; then, again, makes it executable alone.
    for (const bo of [make(dir, [base], 'Bo', { 'run.sh': 'echo two\n' }, ['run.sh']), make(dir, [base], 'Bo', {}, ['run.sh'])]) {
      const keeps = new Map([['run.sh', kept]]);
      const out = await mergeCommits(g, bo, ada, opts(keeps));
      expect(git(dir, 'ls-tree', out.commit, '--', 'run.sh')).toBe(`100644 blob ${kept}\trun.sh`);
      expect((await mergeCommits(g, ada, bo, opts(keeps))).commit).toBe(out.commit);
    }
  });

  it('keep a file away that this side does not have', async () => {
    const dir = repo();
    const g = repositoryAt(dir);
    const base = git(dir, 'rev-parse', 'HEAD');
    writeFileSync(join(dir, 'chapter.md'), 'Not his to add.\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Bo');
    const out = await mergeCommits(g, base, git(dir, 'rev-parse', 'HEAD'), opts(new Map([['chapter.md', null]])));
    expect(git(dir, 'ls-tree', '--name-only', out.commit)).not.toContain('chapter.md');
  });

  it('say each file kept, however many, beyond what one argument to a program may hold; the commit as before (0222)', async () => {
    const dir = repo();
    const g = repositoryAt(dir);
    const base = git(dir, 'rev-parse', 'HEAD');
    // Bo adds 6,000 files with long names, none his to add: the merge says a line of each, some 1.4 MB, past one
    // argument's limit on Linux (128 KB) and a whole command line's on macOS (1 MB).
    const blob = execFileSync('git', ['hash-object', '-w', '--stdin'], { cwd: dir, input: 'Not his.\n', encoding: 'utf8' }).trim();
    const names = Array.from({ length: 6000 }, (_, i) => `${'a field note kept by the shore '.repeat(7)}${String(i).padStart(4, '0')}.md`);
    const many = execFileSync('git', ['mktree'], { cwd: dir, input: names.map((n) => `100644 blob ${blob}\t${n}\n`).join(''), encoding: 'utf8' }).trim();
    const root = execFileSync('git', ['mktree'], { cwd: dir, input: `${git(dir, 'ls-tree', base)}\n040000 tree ${many}\tmany\n`, encoding: 'utf8' }).trim();
    const theirs = git(dir, 'commit-tree', root, '-p', base, '-m', 'Bo');
    const keeps = new Map(names.map((n) => [`many/${n}`, null]));
    const out = await mergeCommits(g, base, theirs, opts(keeps));
    expect(git(dir, 'ls-tree', '--name-only', out.commit)).not.toContain('many');
    const message = execFileSync('git', ['show', '-s', '--format=%B', out.commit], { cwd: dir, encoding: 'utf8', maxBuffer: 1 << 24 });
    expect(message.length).toBeGreaterThan(1_200_000);
    expect(message).toContain(`Kept many/${names[5999]} as it was: not theirs to change`);
    // A merge with a short message is the commit `-m` made of it: devices merging alike still make the same commit.
    const small = await mergeCommits(g, base, theirs, opts(new Map([[`many/${names[0]}`, null]])));
    const at = git(dir, 'show', '-s', '--format=%ct', theirs);
    const env = { ...process.env, GIT_AUTHOR_NAME: 'Kuraa', GIT_AUTHOR_EMAIL: 'merge@kuraa.invalid', GIT_AUTHOR_DATE: `@${at} +0000`, GIT_COMMITTER_NAME: 'Kuraa', GIT_COMMITTER_EMAIL: 'merge@kuraa.invalid', GIT_COMMITTER_DATE: `@${at} +0000` };
    const [p1, p2] = git(dir, 'show', '-s', '--format=%P', small.commit).split(' ');
    const byArgument = execFileSync('git', ['commit-tree', '--no-gpg-sign', git(dir, 'rev-parse', `${small.commit}^{tree}`), '-p', p1!, '-p', p2!, '-m', git(dir, 'show', '-s', '--format=%B', small.commit)], { cwd: dir, env, encoding: 'utf8' }).trim();
    expect(byArgument).toBe(small.commit);
  });

  it('keep a change out of where the other side moved the file, as well as where it was (0222)', async () => {
    const dir = repo();
    const g = repositoryAt(dir);
    const base = git(dir, 'rev-parse', 'main');
    const moved = '# Field notes\n\nThe tide was out.\n\nWe counted crabs.\n\nIt rained.\n';
    const bos = '# Notes\n\nThe tide was out.\n\nWe counted crabs.\n\nIt rained all day.\n';
    // Ada moves notes.md, as the host records it; Bo, who may not change it, changes it where it was.
    const ada = make(dir, [base], 'Ada', { 'notes.md': null, 'field/notes.md': moved }, [], `Rename notes.md to field/notes.md\n\n${movedTrailer('notes.md', 'field/notes.md')}`);
    const bo = make(dir, [base], 'Bo', { 'notes.md': bos });
    // Kept as Ada has it, whichever device merges: not there.
    const keeps = new Map([['notes.md', null]]);
    const out = await mergeCommits(g, ada, bo, opts(keeps));
    expect((await mergeCommits(g, bo, ada, opts(keeps))).commit).toBe(out.commit);
    expect(git(dir, 'ls-tree', '-r', '--name-only', out.commit).split('\n')).toEqual(['field/notes.md', 'gone.md', 'plot.png']);
    expect(git(dir, 'show', `${out.commit}:field/notes.md`)).toBe(moved.trimEnd());
    const message = git(dir, 'show', '-s', '--format=%B', out.commit);
    expect(message).toContain('Kept field/notes.md as it was: not Bo to change');
    expect(message).toContain('Kept notes.md as it was: not Bo to change');
    // The same, where the content says the move and the host did not.
    const unsaid = make(dir, [base], 'Ada', { 'notes.md': null, 'field/notes.md': readFileSync(join(dir, 'notes.md')) });
    const plain = await mergeCommits(g, unsaid, bo, opts(keeps));
    expect(git(dir, 'show', `${plain.commit}:field/notes.md`)).not.toContain('all day');
    // Where it is the move that is kept out (Ada's, Bo's change taken), Bo's change goes where she moved it, as before.
    const taken = await mergeCommits(g, bo, ada, opts(new Map([['notes.md', git(dir, 'rev-parse', `${bo}:notes.md`)]])));
    expect(git(dir, 'show', `${taken.commit}:field/notes.md`)).toContain('It rained all day.');
    expect(git(dir, 'show', `${taken.commit}:notes.md`)).toBe(bos.trimEnd());
  });
});

describe('the git it runs (0151)', () => {
  it('says a folder gone is gone, not that git was not found (spawn’s ENOENT, either way)', async () => {
    const gone = join(repo(), 'gone');
    await expect(new Git(gone).run(['status'], { allowFail: true })).rejects.toThrow(`${gone} is gone: git cannot run there`);
  });
});
