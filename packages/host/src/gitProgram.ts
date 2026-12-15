// The git program beside libgit2 (0248, 0346): what the host asks of it, where this computer has it and the owner has
// not turned it off (Settings › Host, **Use the git program too**, 0283). libgit2 is the host's git
// (repositoryLibgit.ts); the program does what it does better:
//
// - fetching from and pushing to remotes with the person's own credential helpers and SSH settings (`fetch`, `push`);
// - serving git itself by git's protocol (`serveHttp`, http-backend);
// - tidying the repository as git does after a fetch (`tidy`, gc --auto);
// - commits git's own settings sign (`commit.gpgSign`: `writeCommit`, GPG).
//
// The rest of a repository is libgit2's: the program as a whole repository is the tests' measure of libgit2
// (packages/host/test/programRepository.ts), not the host's.
import { devNull } from 'node:os';
import { join } from 'node:path';
import { Git, killGroup } from './git.js';
import { packsIn } from './housekeeping.js';
import type { NetworkOptions, NetworkResult, Served, Signature } from './repository.js';

/** A credential helper answering git's `get` with the sign-in in KURAA_LOGIN_USER and KURAA_LOGIN_TOKEN (network). */
const LOGIN_HELPER = '!f() { test "$1" = get && printf \'username=%s\\npassword=%s\\n\' "$KURAA_LOGIN_USER" "$KURAA_LOGIN_TOKEN"; }; f';

/**
 * A server device's backup (0382): none of this computer's own git set-up. Its global and system config unread (an address its
 * owner rewrites, a header they send, their helpers), every credential helper forgotten before Kuraa's own, no
 * askpass program, https alone and no redirect to another site. Puts what it needs in `env`; returns git's settings.
 */
function confine(env: Record<string, string>): string[] {
  Object.assign(env, { GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_NOSYSTEM: '1', GIT_ASKPASS: '', SSH_ASKPASS: '', GIT_TERMINAL_PROMPT: '0' });
  return ['-c', 'credential.helper=', '-c', 'protocol.allow=never', '-c', 'protocol.https.allow=always', '-c', 'http.followRedirects=false'];
}

export class GitProgram {
  constructor(readonly git: Git) {}

  get dir(): string {
    return this.git.dir;
  }

  /** The program in `dir`, its commits by these (GIT_AUTHOR_NAME and the like). */
  static at(dir: string, env: Record<string, string> = {}): GitProgram {
    return new GitProgram(new Git(dir, env));
  }

  /** Who its commits are by, as libgit2's repository is told (setAuthor). */
  setAuthor(who: { name: string; email: string }): void {
    this.git.setEnv({ GIT_AUTHOR_NAME: who.name, GIT_AUTHOR_EMAIL: who.email, GIT_COMMITTER_NAME: who.name, GIT_COMMITTER_EMAIL: who.email });
  }

  /** Nothing is kept running: each command is a process of its own, gone when done. */
  close(): void {}

  /** A setting as `git config` reads it (the computer's, the person's, the repository's), or null. */
  async setting(key: string): Promise<string | null> {
    const r = await this.git.run(['config', '--get', key], { allowFail: true });
    return r.code === 0 ? r.stdout.trim() : null;
  }

  /** A commit as git makes it with its own settings, signed where they say to (`commit.gpgSign`): only the program signs with GPG. */
  writeCommit(o: { tree: string; parents: string[]; message: string; author?: Signature; committer?: Signature }): Promise<string> {
    const who = (s: Signature | undefined, role: 'AUTHOR' | 'COMMITTER'): Record<string, string> => (s ? {
      [`GIT_${role}_NAME`]: s.name, [`GIT_${role}_EMAIL`]: s.email, [`GIT_${role}_DATE`]: `@${s.time} ${s.zone}`,
    } : {});
    return this.git.out(['commit-tree', o.tree, ...o.parents.flatMap((p) => ['-p', p]), '-F', '-'], {
      input: o.message,
      env: { ...who(o.author, 'AUTHOR'), ...who(o.committer, 'COMMITTER') },
    });
  }

  // —— Other computers ——

  private async network(args: string[], o: NetworkOptions): Promise<NetworkResult> {
    // A token the person gave Kuraa for the site (0285): a helper after theirs (git asks each in turn, until one
    // answers), so their own still comes first. The token goes by the environment, never on a command line.
    const login = o.login ? ['-c', `credential.helper=${LOGIN_HELPER}`] : [];
    const env = o.login ? { ...o.env, KURAA_LOGIN_USER: o.login.username, KURAA_LOGIN_TOKEN: o.login.password } : { ...o.env };
    const r = await this.git.run(['-c', `core.hooksPath=${devNull}`, ...(o.confined ? confine(env) : []), ...login, ...args], {
      allowFail: true,
      env,
      ...(o.onProgress
        ? { idleMs: o.idleMs, onStderr: (chunk: string) => { const last = chunk.split(/[\r\n]/).map((l) => l.trim()).filter(Boolean).at(-1); if (last) o.onProgress!(last); } }
        : { timeoutMs: o.timeoutMs, idleMs: o.idleMs }),
    });
    return { ok: r.code === 0, out: r.stdout, said: (r.stderr || r.stdout).trim() };
  }

  /** `autoGc: false`: git's housekeeping not started by the fetch (where this device let past versions go, 0756). */
  fetch(remote: string, refspecs: string[], o: NetworkOptions & { prune?: boolean; autoGc?: boolean } = {}): Promise<NetworkResult> {
    return this.network([
      '-c', 'fetch.recurseSubmodules=false', '-c', 'protocol.version=2', ...(o.autoGc === false ? ['-c', 'gc.auto=0', '-c', 'maintenance.auto=false'] : []),
      'fetch', ...(o.prune !== false ? ['--prune'] : []), '--no-write-fetch-head', ...(o.onProgress ? ['--progress'] : []), remote, ...refspecs,
    ], o);
  }

  push(remote: string, refspecs: string[], o: NetworkOptions = {}): Promise<NetworkResult> {
    return this.network(['push', '--porcelain', remote, ...refspecs], o);
  }

  async tidy(): Promise<boolean> {
    // As git fetch does when it is done: only where due, and in the background or not as the settings say (a
    // server's, 0099: not). Whether packs went, by those there before (one in the background may take them later).
    const objects = join(await this.git.gitDir(), 'objects');
    const before = packsIn(objects).map((p) => p.name);
    await this.git.run(['gc', '--auto', '--quiet'], { allowFail: true });
    const after = new Set(packsIn(objects).map((p) => p.name));
    return before.some((p) => !after.has(p));
  }

  serveHttp(env: Record<string, string>, o: { hooks: string }): Served {
    const child = this.git.spawn(['-c', 'http.receivepack=true', '-c', 'http.uploadpack=true', '-c', `core.hooksPath=${o.hooks}`, 'http-backend'], env);
    return Object.assign(child, { stop: () => killGroup(child) }) as unknown as Served;
  }
}
