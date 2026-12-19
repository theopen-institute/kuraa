// The person's tokens for online copies' sites (0285), as credentials kept by site (0298, credentialed.ts): the site of
// an address, and a token checked by the sync's declaration and kept by its site.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gitBackup, TOKEN_USER } from '@kuraa-writer/sync-git';
import { plainKeeper } from '../src/credentials.js';
import { shownSite, siteOf } from '../src/credentialed.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('tokens for online copies', () => {
  it('are kept by the site of an https address, and none for any other', () => {
    expect(siteOf('https://github.com/ada/notes.git')).toBe('github.com');
    expect(siteOf('https://ada:tok@GitHub.com/ada/notes.git')).toBe('github.com');
    expect(siteOf('http://git.example.org:8443/notes')).toBe('git.example.org_8443');
    expect(shownSite('git.example.org_8443')).toBe('git.example.org:8443');
    expect(siteOf('git@github.com:ada/notes.git')).toBeNull();
    expect(siteOf('ssh://ada@example.org/notes.git')).toBeNull();
    expect(siteOf('/srv/git/notes.git')).toBeNull();
    expect(siteOf('https://../etc/passwd')).toBeNull();
  });

  it('are checked by the backup’s kind, kept by site, and found for every address there', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-logins-'));
    dirs.push(dir);
    const declared = gitBackup.contribution.credential!;
    expect(declared.perSite).toBe(true);
    const ctx = { cacheDir: dir, log: () => {} };
    await expect(declared.check({ secret: 'two words', site: 'github.com' }, ctx)).rejects.toThrow(/no spaces/);
    const keeper = plainKeeper(join(dir, 'online'));
    expect(await keeper.read(siteOf('https://github.com/ada/notes.git')!)).toBeNull();
    await keeper.keep('github.com', await declared.check({ secret: ' tok ', site: 'github.com' }, ctx));
    expect(await keeper.read(siteOf('https://github.com/ada/other.git')!)).toMatchObject({ credential: 'tok', account: { name: TOKEN_USER } });
    expect(await keeper.read(siteOf('https://gitlab.com/ada/notes.git')!)).toBeNull();
    expect(await keeper.ids()).toEqual(['github.com']);
    expect((await declared.check({ secret: 'tok', user: 'ada', site: 'github.com' }, ctx)).account.name).toBe('ada');
  });
});
