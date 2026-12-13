// The command line's invite (0508): whoever joins by it changes things, among the people chosen where only they may,
// or only reads (--read-only), as the app's invite says; an admin is never one who only reads.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { peerCommand } from '../src/peers/cli.js';
import { decodeLink } from '../src/peers/invite.js';
import { Identity } from '../src/peers/identity.js';
import { repositoryAt } from '../src/repositoryAt.js';
import { changersOf } from '../src/peers/changers.js';

const made: string[] = [];
let was: string | undefined;
beforeAll(() => {
  was = process.env.KURAA_PERSON;
  const keys = mkdtempSync(join(tmpdir(), 'kuraa-cli-invite-person-'));
  made.push(keys);
  process.env.KURAA_PERSON = join(keys, 'person.json');
});
afterAll(() => {
  if (was === undefined) delete process.env.KURAA_PERSON;
  else process.env.KURAA_PERSON = was;
  for (const d of made) rmSync(d, { recursive: true, force: true });
});

/** What `kuraa-host invite …` prints, its lines. */
async function invite(dir: string, ...args: string[]): Promise<string[]> {
  const lines: string[] = [];
  const said = vi.spyOn(console, 'log').mockImplementation((m: unknown) => void lines.push(String(m)));
  try {
    await peerCommand(['invite', '--dir', dir, ...args]);
  } finally {
    said.mockRestore();
  }
  return lines;
}

describe('kuraa-host invite (0508)', () => {
  it('lets whoever joins change things, or only read with --read-only, the people chosen first', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-cli-invite-'));
    made.push(dir);
    const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' });
    git('init', '-q', '-b', 'main');
    git('config', 'user.name', 'Ada');
    git('config', 'user.email', 'ada@example.org');
    writeFileSync(join(dir, 'notes.md'), 'The tide was out.\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'Initial');
    const policy = async () => {
      const repo = repositoryAt(dir);
      return new Identity(repo, join(await repo.gitDir(), 'kuraa')).policy();
    };

    // Everyone may change it: a link among those who may all the same (0729), everyone in it put there first.
    expect(changersOf(await policy())).toEqual({ state: 'everyone' });
    const first = await invite(dir);
    expect(decodeLink(first[0]!).grant?.group).toBe('can-change');
    expect(changersOf(await policy())).toEqual({ state: 'everyone', group: 'can-change' });

    // One who only reads: the people chosen first (Ada), the link into the workspace alone; said so.
    const reading = await invite(dir, '--read-only');
    expect(decodeLink(reading[0]!).grant?.group).toBe('workspace');
    expect(reading.join('\n')).toContain('change nothing');
    const chosen = await policy();
    expect(changersOf(chosen)).toEqual({ state: 'chosen', group: 'can-change' });
    expect(chosen.people().every((p) => chosen.role(p.id, 'can-change') !== null)).toBe(true);

    // Now one who may change it is put among the chosen; an admin's link into the workspace, as admins always may.
    expect(decodeLink((await invite(dir))[0]!).grant?.group).toBe('can-change');
    expect(decodeLink((await invite(dir, '--admin'))[0]!).grant).toMatchObject({ group: 'workspace', role: 'admin' });
    await expect(invite(dir, '--admin', '--read-only')).rejects.toThrow('--admin or --read-only');
  });
});
