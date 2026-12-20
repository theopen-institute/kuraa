// A server device's backup kept from its server's own git set-up (0382, NetworkOptions.confined): the git program reads none of
// the computer's own config (an address its owner rewrites), takes nothing but https, and libgit2 alike takes https
// alone and offers no SSH key of the computer's. Asked here of folders, which a server device may never reach, and of an
// address the computer's config rewrites to one.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { libgit } from '@kuraa-writer/git-native';
import { giveWorkspaceId, withBackups } from './backupStore.js';
import { startHost } from './kuraa-host.js';
import { GitProgram } from '../src/gitProgram.js';
import { NON_INTERACTIVE } from '../src/git.js';
import { credentialFor, LibgitRepository } from '../src/repositoryLibgit.js';
import { serverDeviceAddressRefused } from '../src/syncGit.js';

const dirs: string[] = [];
const temp = (prefix: string) => {
  const d = mkdtempSync(join(tmpdir(), prefix));
  dirs.push(d);
  return d;
};
const git = (dir: string, ...args: string[]) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' }).trim();

/** A repository with one commit, a bare one to fetch from that has it, and a git config of the computer's own. */
function setUp() {
  const src = temp('kuraa-confined-src-');
  git(src, 'init', '-q', '-b', 'main');
  writeFileSync(join(src, 'notes.md'), '# Notes\n');
  git(src, 'add', '-A');
  git(src, '-c', 'user.name=A', '-c', 'user.email=a@example.org', 'commit', '-q', '-m', 'Notes');
  const bare = join(temp('kuraa-confined-bare-'), 'notes.git');
  execFileSync('git', ['clone', '-q', '--bare', src, bare]);
  const here = temp('kuraa-confined-here-');
  git(here, 'init', '-q', '-b', 'main');
  // The computer's owner sends an address of a site to a folder of theirs.
  const global = join(temp('kuraa-confined-home-'), 'gitconfig');
  writeFileSync(global, `[url "${bare}"]\n\tinsteadOf = https://example.invalid/notes.git\n`);
  return { bare, here, global };
}

afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('a server device’s backup, kept from its server’s own git set-up (0382)', () => {
  it('the git program: none of the computer’s own config read, and nothing but https', async () => {
    const { bare, here, global } = setUp();
    git(here, 'remote', 'add', 'site', 'https://example.invalid/notes.git');
    git(here, 'remote', 'add', 'folder', bare);
    const program = GitProgram.at(here);
    const env = { ...NON_INTERACTIVE, GIT_CONFIG_GLOBAL: global };
    const spec = (r: string) => [`+refs/heads/*:refs/remotes/${r}/*`];
    // As the owner's own: their rewrite followed, and a folder fetched from.
    expect((await program.fetch('site', spec('site'), { env })).ok).toBe(true);
    expect((await program.fetch('folder', spec('folder'), { env })).ok).toBe(true);
    // As a server device's: neither.
    const site = await program.fetch('site', spec('site'), { env, confined: true });
    expect(site.ok).toBe(false);
    expect(site.said).not.toContain(bare);
    const folder = await program.fetch('folder', spec('folder'), { env, confined: true });
    expect(folder.ok).toBe(false);
    expect(folder.said).toMatch(/not allowed/i);
    expect((await program.push('folder', ['refs/remotes/folder/main:refs/heads/other'], { env, confined: true })).ok).toBe(false);
  });

  it.skipIf(!libgit())('libgit2: https alone, and no SSH key of the computer’s', async () => {
    const { bare, here } = setUp();
    git(here, 'remote', 'add', 'folder', bare);
    const repo = new LibgitRepository(libgit()!, here, {}, null);
    try {
      const spec = ['+refs/heads/*:refs/remotes/folder/*'];
      const refused = await repo.fetch('folder', spec, { confined: true });
      expect(refused).toMatchObject({ ok: false, said: 'Only an https address is synced with here.' });
      expect((await repo.push('folder', ['refs/heads/main:refs/heads/main'], { confined: true })).ok).toBe(false);
      expect((await repo.fetch('folder', spec)).ok).toBe(true);
    } finally {
      repo.close();
    }
    const was = process.env.SSH_AUTH_SOCK;
    process.env.SSH_AUTH_SOCK = '/tmp/agent.sock';
    try {
      expect(credentialFor('git@github.com:ada/notes.git')).toMatchObject({ type: 'SSHKeyFromAgent' });
      expect(credentialFor('git@github.com:ada/notes.git', undefined, true)).toBeUndefined();
      expect(credentialFor('https://github.com/ada/notes.git', { username: 'oauth2', password: 't', protocol: 'https', host: 'github.com' }, true)).toEqual({ type: 'Plain', username: 'oauth2', password: 't' });
    } finally {
      if (was === undefined) delete process.env.SSH_AUTH_SOCK;
      else process.env.SSH_AUTH_SOCK = was;
    }
  });

  it('a server device’s host: backups added by its person, to https addresses alone, with tokens kept in the server device’s folder', async () => {
    const dir = temp('kuraa-server-device-ws-');
    git(dir, 'init', '-q', '-b', 'main');
    writeFileSync(join(dir, 'notes.md'), '# Notes\n');
    git(dir, 'add', '-A');
    git(dir, '-c', 'user.name=A', '-c', 'user.email=a@example.org', 'commit', '-q', '-m', 'Notes');
    const credentials = join(temp('kuraa-server-device-'), 'credentials');
    // The server's own person's folder, which a server device's tokens never reach.
    const was = process.env.KURAA_PERSON;
    const computers = temp('kuraa-server-device-person-');
    process.env.KURAA_PERSON = join(computers, 'person.json');
    // As a server device's hub starts each workspace's host (hub.ts): no person managed, its backups its person's.
    giveWorkspaceId(dir);
    const h = await startHost({ dir, ...withBackups(), deviceBackups: { credentials } });
    try {
      const api = (path: string, body?: unknown, method = body === undefined ? 'GET' : 'POST') =>
        fetch(h.url + path, { method, headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
      expect(((await (await api('/api/backups')).json()) as { canManage: boolean }).canManage).toBe(true);
      for (const target of [temp('kuraa-server-device-folder-'), 'git@github.com:ada/notes.git', 'https://127.0.0.1/notes.git']) {
        const r = await api('/api/backups', { target });
        expect(r.status, target).toBe(400);
        expect(((await r.json()) as { error: string }).error).toContain('A backup from here needs an https address');
      }
      // A site that never answers (.invalid): added, and synced with, in vain.
      const url = 'https://example.invalid/ada/notes.git';
      expect((await api('/api/backups', { target: url })).status).toBe(201);
      const listed = (await (await api(`/api/credentials?url=${encodeURIComponent(url)}`)).json()) as { canConnect: boolean; credentials: { name: string; sharing: unknown }[]; forUrl: string[] };
      expect(listed.canConnect).toBe(true);
      expect(listed.forUrl).toEqual(['online/example.invalid']);
      // A server device's credentials are its backups' tokens alone, shared with none of its person's computers from here.
      expect(listed.credentials.map((c) => c.name)).toEqual(['online/example.invalid']);
      expect(listed.credentials[0]!.sharing).toBeNull();
      const kept = await api('/api/credentials', { name: 'online/example.invalid', secret: 'a-token' });
      expect(kept.status).toBe(200);
      expect(((await kept.json()) as { account: { name: string } }).account.name).toBe('oauth2');
      expect(execFileSync('ls', ['-R', credentials], { encoding: 'utf8' })).toContain('example.invalid');
      expect(execFileSync('ls', ['-A', computers], { encoding: 'utf8' }).trim()).toBe('');
      expect((await api('/api/credentials/share', { name: 'online/example.invalid', on: true })).status).toBe(404);
      expect((await api('/api/credentials', { name: 'references/zotero', secret: 'k' })).status).toBe(404);
      expect((await api('/api/credentials?name=online%2Fexample.invalid', undefined, 'DELETE')).status).toBe(200);
    } finally {
      await h.close();
      if (was === undefined) delete process.env.KURAA_PERSON;
      else process.env.KURAA_PERSON = was;
    }
  });

  it('takes from a server device an https address on the internet alone', () => {
    expect(serverDeviceAddressRefused('https://github.com/ada/notes.git')).toBeNull();
    expect(serverDeviceAddressRefused('https://gitlab.example.org:8443/ada/notes.git')).toBeNull();
    expect(serverDeviceAddressRefused('https://github.com./ada/notes.git')).toBeNull();
    for (const no of [
      'git@github.com:ada/notes.git', 'ssh://git@github.com/ada/notes.git', '/srv/kuraa/server-devices/other/workspaces/notes', 'file:///etc', 'origin',
      'http://github.com/ada/notes.git', 'https://localhost/x.git', 'https://127.0.0.1/x.git', 'https://2130706433/x.git', 'https://0x7f.1/x.git',
      'https://10.1.2.3/x.git', 'https://172.20.0.1/x.git', 'https://192.168.1.10/x.git', 'https://169.254.169.254/latest', 'https://[::1]/x.git',
      'https://[fd00::1]/x.git', 'https://[::ffff:127.0.0.1]/x.git', 'https://git.local/x.git', 'https://metadata.google.internal/x',
      // A name with its root's dot (security audit of 2026-12-20).
      'https://localhost./x.git', 'https://git.localhost./x.git', 'https://metadata.google.internal./x', 'https://git.local./x.git',
    ]) expect(serverDeviceAddressRefused(no), no).not.toBeNull();
  });
});
