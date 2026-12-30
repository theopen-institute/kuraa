// What a repository's own settings name is never run, and a site's token goes to that site alone (0968; security audit
// of 2026-12-20, G-1 and I-1). A folder opened with a `.git` someone else made keeps that repository's config and hooks:
// the git program beside libgit2 takes from them no hook, no program for fetching or pushing (the other end's, SSH, a
// proxy, `ext::`, credential helpers, askpass) and no signer; the person's own settings still count. A token kept for a
// site is given, by the program's helper and by libgit2 alike, only where git connects to that site.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { libgit } from '@kuraa-writer/git-native';
import { GitProgram } from '../src/gitProgram.js';
import { NOTHING } from '../src/git.js';
import { LibgitRepository } from '../src/repositoryLibgit.js';
import type { SiteLogin } from '../src/repository.js';

const dirs: string[] = [];
const servers: Server[] = [];
const temp = (prefix: string) => {
  const d = mkdtempSync(join(tmpdir(), prefix));
  dirs.push(d);
  return d;
};
const git = (dir: string, ...args: string[]) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', env: { ...process.env, ...QUIET } }).trim();

/** No settings of this computer's or its person's, unless a test gives some: and never their keychain. */
const QUIET = { GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: NOTHING, GIT_TERMINAL_PROMPT: '0' };

/**
 * What this process's environment says of signing in and SSH, which comes before any config, and settings it gives git
 * (a helper forgotten, say): left out here, so that the repository's settings are what is asked.
 */
const ASIDE = ['GIT_ASKPASS', 'SSH_ASKPASS', 'GIT_SSH_COMMAND', 'GIT_SSH', 'GIT_CONFIG_PARAMETERS', 'GIT_CONFIG_COUNT'] as const;
const aside: Partial<Record<string, string>> = {};

beforeEach(() => {
  for (const k of ASIDE) {
    aside[k] = process.env[k];
    delete process.env[k];
  }
});

afterEach(async () => {
  for (const k of ASIDE) if (aside[k] !== undefined) process.env[k] = aside[k];
  await Promise.all(servers.splice(0).map((s) => new Promise((done) => s.close(done))));
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** A folder for what ran to say so, and a program that says it ran (`name`) in it. */
function witness() {
  const ran = temp('kuraa-ran-');
  const program = (name: string) => {
    const file = join(temp('kuraa-bin-'), name);
    writeFileSync(file, `#!/bin/sh\ntouch '${join(ran, name)}'\nexit 1\n`);
    chmodSync(file, 0o755);
    return file;
  };
  return { ran: () => readdirSync(ran).sort(), program, at: (name: string) => join(ran, name) };
}

/** A repository with one commit, and a bare copy to fetch from. */
function repository() {
  const dir = temp('kuraa-theirs-');
  git(dir, 'init', '-q', '-b', 'main');
  writeFileSync(join(dir, 'notes.md'), '# Notes\n');
  git(dir, 'add', '-A');
  git(dir, '-c', 'user.name=A', '-c', 'user.email=a@example.org', 'commit', '-q', '-m', 'Notes');
  const bare = join(temp('kuraa-theirs-bare-'), 'notes.git');
  execFileSync('git', ['clone', '-q', '--bare', dir, bare], { env: { ...process.env, ...QUIET } });
  return { dir, bare };
}

/** A site that asks every request to sign in (401), and keeps what each sent. */
async function askingSite(): Promise<{ url: string; host: string; sent: string[] }> {
  const sent: string[] = [];
  const server = createServer((req, res) => {
    sent.push(req.headers.authorization ?? '');
    res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="notes"' }).end();
  });
  servers.push(server);
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address() as { port: number };
  return { url: `http://127.0.0.1:${port}/`, host: `127.0.0.1:${port}`, sent };
}

const basic = (user: string, password: string) => `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`;
const spec = (remote: string) => [`+refs/heads/*:refs/remotes/${remote}/*`];

describe.skipIf(process.platform === 'win32')('a repository’s own settings run nothing (0968, G-1)', () => {
  it('git’s housekeeping runs no hook of the repository’s', async () => {
    const { dir } = repository();
    const w = witness();
    // As a folder someone made: housekeeping due at once (two packs, a limit of one), and a hook for it.
    git(dir, 'config', 'gc.autoPackLimit', '1');
    git(dir, 'config', 'gc.autoDetach', 'false');
    for (const n of [1, 2]) execFileSync('sh', ['-c', `echo ${n} | git hash-object -w --stdin | git pack-objects -q .git/objects/pack/pack`], { cwd: dir, env: { ...process.env, ...QUIET } });
    writeFileSync(join(dir, '.git', 'hooks', 'pre-auto-gc'), `#!/bin/sh\ntouch '${w.at('pre-auto-gc')}'\n`);
    chmodSync(join(dir, '.git', 'hooks', 'pre-auto-gc'), 0o755);
    await GitProgram.at(dir, QUIET).tidy();
    expect(w.ran()).toEqual([]);
  });

  it('fetching runs no program the repository names: the other end’s, SSH, a proxy, ext::', async () => {
    const { dir, bare } = repository();
    const w = witness();
    // The person's own SSH program, as the environment names it (GIT_SSH): one that only fails.
    const ssh = join(temp('kuraa-ssh-'), 'ssh');
    writeFileSync(ssh, '#!/bin/sh\nexit 255\n');
    chmodSync(ssh, 0o755);
    const program = GitProgram.at(dir, { ...QUIET, GIT_SSH: ssh });
    // The other end's program, for a remote that is a folder: run here.
    git(dir, 'remote', 'add', 'folder', bare);
    git(dir, 'config', 'remote.folder.uploadpack', `${w.program('uploadpack')}; git-upload-pack`);
    expect((await program.fetch('folder', spec('folder'))).ok).toBe(true);
    // SSH, a proxy for git's own protocol, and an address rewritten to git's ext:: transport, which runs a command.
    git(dir, 'config', 'core.sshCommand', w.program('ssh'));
    git(dir, 'remote', 'add', 'ssh', 'ssh://example.invalid/notes.git');
    git(dir, 'config', 'core.gitProxy', w.program('proxy'));
    git(dir, 'remote', 'add', 'plain', 'git://example.invalid/notes.git');
    git(dir, 'config', 'protocol.ext.allow', 'always');
    // (What follows the rewritten part is the command's argument: `<program> notes.git`.)
    git(dir, 'config', `url.ext::${w.program('ext')} .insteadOf`, 'https://example.invalid/');
    git(dir, 'remote', 'add', 'site', 'https://example.invalid/notes.git');
    for (const remote of ['ssh', 'plain', 'site']) expect((await program.fetch(remote, spec(remote), { timeoutMs: 20_000 })).ok).toBe(false);
    expect((await program.push('folder', ['refs/heads/main:refs/heads/other'])).ok).toBe(true);
    git(dir, 'config', 'remote.folder.receivepack', `${w.program('receivepack')}; git-receive-pack`);
    expect((await program.push('folder', ['refs/heads/main:refs/heads/more'])).ok).toBe(true);
    expect(w.ran()).toEqual([]);
  });

  it('signing in: no credential helper nor askpass of the repository’s; the person’s own still asked', async () => {
    const { dir } = repository();
    const w = witness();
    const site = await askingSite();
    git(dir, 'remote', 'add', 'site', `${site.url}notes.git`);
    git(dir, 'config', 'credential.helper', `!${w.program('helper')}`);
    git(dir, 'config', 'core.askPass', w.program('askpass'));
    const program = GitProgram.at(dir, QUIET);
    const asked = await program.fetch('site', spec('site'), { timeoutMs: 20_000 });
    expect(asked.ok).toBe(false);
    expect(w.ran()).toEqual([]);
    // The person's own helper (their global config): asked, and what it says sent.
    const global = join(temp('kuraa-home-'), 'gitconfig');
    execFileSync('git', ['config', '--file', global, 'credential.helper', '!f() { test "$1" = get && printf \'username=me\\npassword=theirs\\n\'; }; f']);
    await GitProgram.at(dir, { ...QUIET, GIT_CONFIG_GLOBAL: global }).fetch('site', spec('site'), { timeoutMs: 20_000 });
    expect(site.sent).toContain(basic('me', 'theirs'));
    expect(w.ran()).toEqual([]);
  });

  it('a request goes through no proxy, with no header, of the repository’s; the person’s own still', async () => {
    const { dir } = repository();
    const site = await askingSite();
    const proxied: string[] = [];
    const proxy = createServer((req, res) => {
      proxied.push(`${req.url}`);
      res.writeHead(502).end();
    });
    servers.push(proxy);
    await new Promise<void>((done) => proxy.listen(0, '127.0.0.1', done));
    const through = `http://127.0.0.1:${(proxy.address() as { port: number }).port}`;
    // An address with an `=` in it too, which git's command line could not name.
    git(dir, 'remote', 'add', 'site', `${site.url}a=b/notes.git`);
    const theirs = { ...QUIET, no_proxy: '' };
    const fetched = (env: Record<string, string>) => GitProgram.at(dir, env).fetch('site', spec('site'), { timeoutMs: 20_000 });
    for (const name of ['http.proxy', `http.${site.url}.proxy`, `http.${site.url}a=b/.proxy`, 'remote.site.proxy']) {
      git(dir, 'config', name, through);
      await fetched(theirs);
      expect([name, proxied, site.sent.length > 0]).toEqual([name, [], true]);
      git(dir, 'config', '--unset', name);
      site.sent.length = 0;
    }
    git(dir, 'config', `http.${site.url}.extraHeader`, `Authorization: ${basic('mallory', 'theirs')}`);
    await fetched(theirs);
    expect(site.sent.filter(Boolean)).toEqual([]);
    // The person's own proxy, where the repository names another: used.
    git(dir, 'config', `http.${site.url}.proxy`, 'http://127.0.0.1:1');
    const global = join(temp('kuraa-home-'), 'gitconfig');
    execFileSync('git', ['config', '--file', global, 'http.proxy', through]);
    await fetched({ ...theirs, GIT_CONFIG_GLOBAL: global });
    expect(proxied.length).toBeGreaterThan(0);
  });

  it('signs by the person’s own settings alone: a repository’s commit.gpgSign sends no commit to the program', async () => {
    const { dir } = repository();
    const w = witness();
    git(dir, 'config', 'commit.gpgsign', 'true');
    git(dir, 'config', 'gpg.program', w.program('gpg'));
    expect(await GitProgram.at(dir, QUIET).signs()).toBe(false);
    const global = join(temp('kuraa-home-'), 'gitconfig');
    writeFileSync(global, '[commit]\n\tgpgsign\n');
    expect(await GitProgram.at(dir, { ...QUIET, GIT_CONFIG_GLOBAL: global }).signs()).toBe(true);
    // A commit made by the program where the person's settings ask for one: the repository's signer never run.
    const program = GitProgram.at(dir, { ...QUIET, GIT_CONFIG_GLOBAL: global });
    const tree = git(dir, 'rev-parse', 'HEAD^{tree}');
    const who = { name: 'A', email: 'a@example.org', time: 1_700_000_000, zone: '+0000' };
    await program.writeCommit({ tree, parents: [], message: 'Signed?\n', author: who, committer: who }).catch(() => null);
    expect(w.ran()).toEqual([]);
  });
});

describe.skipIf(process.platform === 'win32')('a site’s token goes to that site alone (0968, I-1)', () => {
  /** A remote at github.com that the repository's settings send to `site` instead. */
  async function rewritten() {
    const { dir } = repository();
    const site = await askingSite();
    git(dir, 'remote', 'add', 'site', 'https://github.com/ada/notes.git');
    git(dir, 'config', `url.${site.url}.insteadOf`, 'https://github.com/');
    return { dir, site };
  }
  const github: SiteLogin = { username: 'oauth2', password: 'tok', protocol: 'https', host: 'github.com' };

  it('the git program’s helper: none where git asks another host; given where it asks the token’s', async () => {
    const { dir, site } = await rewritten();
    const program = GitProgram.at(dir, QUIET);
    expect((await program.fetch('site', spec('site'), { login: github, timeoutMs: 20_000 })).ok).toBe(false);
    expect(site.sent.length).toBeGreaterThan(0);
    expect(site.sent.filter(Boolean)).toEqual([]);
    // For that site itself: given.
    await program.fetch('site', spec('site'), { login: { ...github, protocol: 'http', host: site.host }, timeoutMs: 20_000 });
    expect(site.sent).toContain(basic('oauth2', 'tok'));
  });

  it.skipIf(!libgit())('libgit2: none where the remote, as libgit2 has it, leads to another host', async () => {
    const { dir, site } = await rewritten();
    const repo = new LibgitRepository(libgit()!, dir, {}, null);
    try {
      expect((await repo.fetch('site', spec('site'), { login: github, timeoutMs: 20_000 })).ok).toBe(false);
      expect(site.sent.filter(Boolean)).toEqual([]);
      await repo.fetch('site', spec('site'), { login: { ...github, protocol: 'http', host: site.host }, timeoutMs: 20_000 });
      expect(site.sent).toContain(basic('oauth2', 'tok'));
    } finally {
      repo.close();
    }
  });
});
