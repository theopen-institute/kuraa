// The person's tokens for online copies' sites (0285, online-logins.ts): kept by site, found by an address.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loginFor, onlineLogins, shownSite, siteOf, TOKEN_USER } from '../src/online-logins.js';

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

  it('are found for every address at their site, with the name they are given as', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-logins-'));
    dirs.push(dir);
    const logins = onlineLogins(join(dir, 'online'));
    expect(await loginFor('https://github.com/ada/notes.git', logins)).toBeNull();
    await logins.keep('github.com', { credential: 'tok', account: { name: TOKEN_USER } });
    expect(await loginFor('https://github.com/ada/other.git', logins)).toEqual({ username: TOKEN_USER, password: 'tok' });
    expect(await loginFor('https://gitlab.com/ada/notes.git', logins)).toBeNull();
    expect(await loginFor('git@github.com:ada/notes.git', logins)).toBeNull();
    expect(await logins.ids()).toEqual(['github.com']);
  });
});
