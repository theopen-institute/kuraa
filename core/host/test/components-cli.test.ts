// `kuraa components` (components-cli.ts, 1147): a host's components from its command line, with no page open on it: added
// from a repository, a folder and a zip file; a newer version found and taken; taken out; and wrong usage said.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strToU8, zipSync } from 'fflate';
import { componentsCommand } from '../src/components-cli.js';
import { hostTopics } from '../src/cli-topics.js';

const SEPIA = join(import.meta.dirname, 'fixtures', 'acme-sepia');
let base: string;
beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'kuraa-components-cli-'));
  mkdirSync(join(base, 'app'));
});
afterEach(() => rmSync(base, { recursive: true, force: true }));

/** Run the command as typed: the lines it says. */
async function run(...argv: string[]): Promise<string[]> {
  const said: string[] = [];
  await componentsCommand(argv, { program: 'kuraa', topics: hostTopics('kuraa'), settingsFile: join(base, 'app', 'settings.json'), hosts: {}, person: join(base, 'app', 'person.json'), say: (m) => said.push(m) });
  return said;
}

/** Git in a folder, without what a hook or a bisect leaves in the environment, which would aim it elsewhere. */
function git(cwd: string, ...args: string[]): void {
  const env = { ...process.env };
  for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']) delete env[k];
  execFileSync('git', ['-c', 'user.name=Author', '-c', 'user.email=a@example.org', ...args], { cwd, env });
}
/** The sepia theme's manifest at a version. */
const manifest = (version: string) => JSON.stringify({ ...(JSON.parse(readFileSync(join(SEPIA, 'package.json'), 'utf8')) as object), version });

describe('kuraa components', () => {
  it('adds one from a repository, finds and takes a newer version, and takes it out', async () => {
    expect(await run()).toEqual([`No components added in ${join(base, 'app', 'components')}`]);
    const repo = join(base, 'repo');
    cpSync(SEPIA, repo, { recursive: true });
    git(repo, 'init', '-q', '-b', 'main');
    git(repo, 'add', '.');
    git(repo, 'commit', '-q', '-m', 'Sepia 1.0.0');
    const url = `file://${repo}`;
    expect(await run('add', url)).toEqual([expect.stringMatching(/^Added .+ \(acme\.sepia\) 1\.0\.0$/), 'In use when the host next starts.']);
    expect(await run()).toEqual([expect.stringMatching(new RegExp(`^acme\\.sepia  1\\.0\\.0  .+, from ${url} \\(main\\)$`))]);
    expect(await run('update')).toEqual(['Nothing newer.']);

    writeFileSync(join(repo, 'package.json'), manifest('1.1.0'));
    git(repo, 'commit', '-q', '-am', 'Sepia 1.1.0');
    expect(await run('check')).toContain('  version 1.1.0 is available: kuraa components update acme.sepia');
    expect(await run('update')).toEqual(['Updated acme.sepia', 'In use when the host next starts.']);
    expect((await run()).join('\n')).toContain('1.1.0');

    expect((await run('remove', 'acme.sepia'))[0]).toBe('Removed acme.sepia');
    expect(existsSync(join(base, 'app', 'components', 'acme.sepia'))).toBe(false);
  });

  it('adds one from a folder, and from a zip file, which another updates', async () => {
    await run('add', SEPIA);
    expect((await run())[0]).toMatch(/^acme\.sepia {2}1\.0\.0/);
    await run('remove', 'acme.sepia');

    const zip = (version: string) => {
      const file = join(base, `sepia-${version}.zip`);
      writeFileSync(file, zipSync({ 'package.json': strToU8(manifest(version)), 'theme.json': new Uint8Array(readFileSync(join(SEPIA, 'theme.json'))) }));
      return file;
    };
    await run('add', zip('1.0.0'));
    expect((await run())[0]).toMatch(/, from sepia-1\.0\.0\.zip$/);
    expect(await run('update', 'acme.sepia', zip('1.2.0'))).toEqual(['Updated acme.sepia', 'In use when the host next starts.']);
    expect((await run()).join('\n')).toContain('1.2.0');
  });

  it('says how it is used, and refuses what it cannot do', async () => {
    await expect(run('frobnicate')).rejects.toThrow(/^Usage: kuraa components/);
    await expect(run('add')).rejects.toThrow(/^Usage:/);
    await expect(run('add', SEPIA, '--branch', 'main')).rejects.toThrow('--branch and --folder are for a git repository');
    await expect(run('remove', 'acme.none')).rejects.toThrow();
  });
});
