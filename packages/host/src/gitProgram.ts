// The git program beside libgit2 (0248, 0346): what the host asks of it, where this computer has it and the owner has
// not turned it off (Settings › Host, **Use the git program too**, 0283). libgit2 is the host's git
// (repositoryLibgit.ts); the program does what it does better:
//
// - fetching from and pushing to remotes with the person's own credential helpers and SSH settings (`fetch`, `push`);
// - serving other devices and git itself by git's protocol (`serveFetch`, upload-pack; `serveHttp`, http-backend);
// - tidying the repository as git does after a fetch (`tidy`, gc --auto);
// - commits git's own settings sign (`commit.gpgSign`: `writeCommit`, GPG).
//
// The rest of a repository is libgit2's: the program as a whole repository is the tests' measure of libgit2
// (packages/host/test/programRepository.ts), not the host's.
import { devNull } from 'node:os';
import { join } from 'node:path';
import type { Duplex } from 'node:stream';
import { Git, gitEnv, killGroup, spawnGit } from './git.js';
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

/**
 * Every object a fetch from a device brings is checked as git checks what it is handed where asked to (0136; off
 * unless asked): a tree with an entry named `.git`, or `..`, a `.gitmodules` that names a command, an object that
 * is not what it says; none of the fetch is kept if one is so. But for what old histories made by other programs
 * hold and hosting sites take (a file mode written with zeros before it, a time zone or a date written oddly): a
 * workspace made of such a repository syncs as before.
 */
export const CHECK_OBJECTS = [
  '-c', 'fetch.fsckObjects=true', '-c', 'transfer.fsckObjects=true',
  ...['zeroPaddedFilemode', 'badTimezone', 'missingSpaceBeforeDate'].flatMap((id) => ['-c', `fetch.fsck.${id}=ignore`]),
];

/**
 * What `git upload-pack` serving a device runs with (0071): the refs it may not
 * fetch hidden, and fetching by id refused however git is configured here. It
 * runs without GIT_PROTOCOL (uploadPackEnv), so it speaks protocol v0 whatever
 * the device asks for: in v2, upload-pack takes a want for any object it holds,
 * shown or not, so a device that learned a hidden commit's id could fetch it;
 * in v0 it takes wants only for what it showed. Left as it is: git answers a
 * device's `have` for any object held here (ACK), shown or not, so a device in
 * can learn whether a commit whose id it already knows is here, though not
 * fetch it. Closing that needs serving each device from objects of its own.
 */
export function uploadPackArgs(hidden: string[]): string[] {
  return [
    ...hidden.flatMap((h) => ['-c', `transfer.hideRefs=${h}`]),
    '-c', 'uploadpack.allowAnySHA1InWant=false',
    '-c', 'uploadpack.allowReachableSHA1InWant=false',
    '-c', 'uploadpack.allowTipSHA1InWant=false',
  ];
}

/** The environment `git upload-pack` serving a device runs in: never with a GIT_PROTOCOL, the device's or this process's (uploadPackArgs). */
export function uploadPackEnv(): NodeJS.ProcessEnv {
  const env = gitEnv({});
  for (const k of Object.keys(env)) if (k.toUpperCase() === 'GIT_PROTOCOL') delete env[k];
  return env;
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

  fetch(remote: string, refspecs: string[], o: NetworkOptions & { prune?: boolean; checkObjects?: boolean } = {}): Promise<NetworkResult> {
    return this.network([
      '-c', 'fetch.recurseSubmodules=false', '-c', 'protocol.version=2', ...(o.checkObjects ? CHECK_OBJECTS : []),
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

  async serveFetch(stream: Duplex, o: { hidden: string[] }): Promise<void> {
    // Its git folder as git says it: beside the folder where its history is kept there (0700), which --strict needs.
    const gitDir = await this.git.gitDir();
    const child = spawnGit([...uploadPackArgs(o.hidden), 'upload-pack', '--strict', '--timeout=600', gitDir], { env: uploadPackEnv(), detached: false });
    child.stderr.resume();
    // Git gone (done, killed, or its time up) while the device still sends: what it writes then fails (EPIPE), and is
    // no error of the host's. Unhandled, it would end the host.
    child.stdin.on('error', () => undefined);
    child.stdout.on('error', () => undefined);
    stream.pipe(child.stdin);
    child.stdout.pipe(stream);
    stream.on('error', () => child.kill());
    stream.on('close', () => child.kill());
    return new Promise((done) => {
      child.on('close', () => done());
      child.on('error', () => {
        stream.destroy();
        done();
      });
    });
  }

  serveHttp(env: Record<string, string>, o: { hooks: string }): Served {
    const child = this.git.spawn(['-c', 'http.receivepack=true', '-c', 'http.uploadpack=true', '-c', `core.hooksPath=${o.hooks}`, 'http-backend'], env);
    return Object.assign(child, { stop: () => killGroup(child) }) as unknown as Served;
  }
}
