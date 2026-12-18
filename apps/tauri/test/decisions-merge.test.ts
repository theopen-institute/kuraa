// node dev/scripts/decisions.mjs --merge <base> <ours> <theirs> (decision 0889), the decision records' merge driver,
// beside the repository's other tooling: git's own merge of a record, then two shapes of conflict resolved (a header's
// list or the made line both sides named more records in; lines both sides only added to the end of), any other left
// with its markers for whoever merges. Run on its own, and as git runs it, merge=decisions in a small repository.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { execPath } from 'node:process';
import { describe, expect, it } from 'vitest';

const SCRIPT = resolve(import.meta.dirname, '../../../dev/scripts/decisions.mjs');
const ENV: NodeJS.ProcessEnv = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 'Mer Ge', GIT_AUTHOR_EMAIL: 'merge@example.org', GIT_COMMITTER_NAME: 'Mer Ge', GIT_COMMITTER_EMAIL: 'merge@example.org' };
for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR']) delete ENV[k];
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', env: ENV, stdio: 'pipe' }).trim();

const MADE = '<!-- made by scripts/decisions.mjs: the later records that replaced or changed this one -->';
const record = (o: { changes?: string; made?: string; steps?: string[] }) =>
  [
    '---',
    'status: in progress',
    'area: sync',
    ...(o.changes ? [`changes: [${o.changes}]`] : []),
    '---',
    '# 0100 · A record',
    '',
    MADE,
    o.made ?? '> Changed by [0200](0200-two.md).',
    '<!-- /made -->',
    '',
    'Why it was decided.',
    '',
    ...(o.steps ?? ['1. The first step.', '2. The second step.', '3. The third step.']),
    '',
    'What came of it.',
    '',
  ].join('\n');

/** The driver run on three versions of a record: what it leaves in ours, and its exit status. */
function drive(base: string, ours: string, theirs: string) {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-decisions-merge-'));
  const [b, o, t] = ['base', 'ours', 'theirs'].map((n) => join(dir, n));
  writeFileSync(b, base);
  writeFileSync(o, ours);
  writeFileSync(t, theirs);
  const r = spawnSync(execPath, [SCRIPT, '--merge', b, o, t, '7'], { encoding: 'utf8', env: ENV });
  return { text: readFileSync(o, 'utf8'), status: r.status };
}

describe('the decision records’ merge driver', () => {
  it('takes the records both sides add to a header’s list, and to the made line', () => {
    const r = drive(
      record({ changes: '0028', made: '> Changed by [0200](0200-two.md).' }),
      record({ changes: '0028, 0035', made: '> Changed by [0200](0200-two.md) and [0300](0300-three.md).' }),
      record({ changes: '0011, 0028', made: '> Replaced by [0400](0400-four.md). Changed by [0200](0200-two.md).' }),
    );
    expect(r.status).toBe(0);
    expect(r.text).toBe(
      record({ changes: '0011, 0028, 0035', made: '> Replaced by [0400](0400-four.md). Changed by [0200](0200-two.md) and [0300](0300-three.md).' }),
    );
  });

  it('keeps what both sides added to the end of one line, and of lines side by side', () => {
    const one = drive(
      record({}),
      record({ steps: ['1. The first step.', '2. The second step. *Built (a).*', '3. The third step.'] }),
      record({ steps: ['1. The first step.', '2. The second step. *Built (b).*', '3. The third step.'] }),
    );
    expect(one.status).toBe(0);
    expect(one.text).toBe(record({ steps: ['1. The first step.', '2. The second step. *Built (a).* *Built (b).*', '3. The third step.'] }));
    const lines = drive(
      record({}),
      record({ steps: ['1. The first step. *Built (a).*', '2. The second step.', '3. The third step. *Built (a).*'] }),
      record({ steps: ['1. The first step.', '2. The second step. *Built (b).*', '3. The third step. *Built (b).*'] }),
    );
    expect(lines.status).toBe(0);
    expect(lines.text).toBe(record({ steps: ['1. The first step. *Built (a).*', '2. The second step. *Built (b).*', '3. The third step. *Built (a).* *Built (b).*'] }));
  });

  it('leaves any other conflict as git does, markers and all', () => {
    const r = drive(
      record({}),
      record({ steps: ['1. The first step.', '2. A second step, said again.', '3. The third step.'] }),
      record({ steps: ['1. The first step.', '2. The second step, put otherwise.', '3. The third step.'] }),
    );
    expect(r.status).toBe(1);
    expect(r.text).toContain('<<<<<<< ours\n2. A second step, said again.\n||||||| base\n2. The second step.\n=======\n2. The second step, put otherwise.\n>>>>>>> theirs\n');
  });

  it('is what git merges a record with, by merge=decisions', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-decisions-merge-git-'));
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'merge.decisions.driver', `"${execPath}" "${SCRIPT}" --merge %O %A %B %L`);
    mkdirSync(join(dir, 'docs/decisions'), { recursive: true });
    writeFileSync(join(dir, '.gitattributes'), 'docs/decisions/[0-9]*.md merge=decisions\n');
    const file = join(dir, 'docs/decisions/0100-a-record.md');
    writeFileSync(file, record({}));
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Base');
    git(dir, 'checkout', '-q', '-b', 'branch');
    writeFileSync(file, record({ steps: ['1. The first step.', '2. The second step. *Built (branch).*', '3. The third step.'] }));
    git(dir, 'commit', '-q', '-am', 'Branch');
    git(dir, 'checkout', '-q', 'main');
    writeFileSync(file, record({ steps: ['1. The first step.', '2. The second step. *Built (main).*', '3. The third step.'] }));
    git(dir, 'commit', '-q', '-am', 'Main');
    git(dir, 'merge', '-q', '--no-edit', 'branch');
    expect(readFileSync(file, 'utf8')).toBe(record({ steps: ['1. The first step.', '2. The second step. *Built (main).* *Built (branch).*', '3. The third step.'] }));
  });
});
