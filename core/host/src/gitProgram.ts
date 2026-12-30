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
// (core/host/test/programRepository.ts), not the host's.
import { devNull } from 'node:os';
import { join } from 'node:path';
import { Git, killGroup } from './git.js';
import { packsIn } from './housekeeping.js';
import type { NetworkOptions, NetworkResult, Served, Signature, SiteLogin } from './repository.js';
import { hostsAsked } from './sites.js';

/**
 * A credential helper answering git's `get` with the sign-in in KURAA_LOGIN_USER and KURAA_LOGIN_TOKEN (network), and
 * only where git asks for the site it is for (0968): the scheme in KURAA_LOGIN_PROTOCOL, the host one of
 * KURAA_LOGIN_HOSTS. Where git asks another (an address rewritten by an `insteadOf`, a redirect), nothing.
 */
const LOGIN_HELPER = `!f() { ${[
  'test "$1" = get || return 0',
  'p=; h=',
  'while IFS= read -r l; do case "$l" in protocol=*) p=${l#protocol=};; host=*) h=$(printf %s "${l#host=}" | tr A-Z a-z);; esac; done',
  'test "$p" = "$KURAA_LOGIN_PROTOCOL" && test -n "$h" || return 0',
  'case " $KURAA_LOGIN_HOSTS " in *" $h "*) printf \'username=%s\\npassword=%s\\n\' "$KURAA_LOGIN_USER" "$KURAA_LOGIN_TOKEN";; esac',
].join('; ')}; }; f`;

/**
 * The scopes of the person's own settings (0968): the computer's and theirs, with what those include, and those this
 * process was started with (`GIT_CONFIG_PARAMETERS`, by whoever started it); not the repository's.
 */
const THEIRS = new Set(['system', 'global', 'command']);

/** git's words for true, as `--type=bool` reads them (a setting with no value is true). */
const TRUE = /^(true|yes|on|1|)$/i;

/** A text as sh reads it as one word. */
const quoted = (s: string): string => `'${s.replace(/'/g, `'\\''`)}'`;

/**
 * A server device's backup (0382): none of this computer's own git set-up. Its global and system config unread (an address its
 * owner rewrites, a header they send, their helpers), every credential helper forgotten before Kuraa's own, no
 * askpass program, https alone and no redirect to another site. Puts what it needs in `env`; returns git's settings.
 */
function confine(env: Record<string, string>): string[] {
  Object.assign(env, { GIT_CONFIG_GLOBAL: devNull, GIT_CONFIG_NOSYSTEM: '1', GIT_ASKPASS: '', SSH_ASKPASS: '', GIT_TERMINAL_PROMPT: '0' });
  return ['-c', 'credential.helper=', '-c', 'protocol.allow=never', '-c', 'protocol.https.allow=always', '-c', 'http.followRedirects=false'];
}

/** How long git may take to pack what is loose before it is taken as hanging (packLoose): far longer than any took. */
const PACK_LOOSE_MS = 30 * 60_000;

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

  /**
   * The person's own settings whose names match `pattern` (as git takes it), in git's order (0968): the computer's and
   * theirs (system, global, and what those include, an `includeIf` for this folder too; settings this process was
   * started with), never the repository's own,
   * which a folder someone else made brings with it. Names as git gives them (section and name in lower case). None where
   * git cannot say whose a setting is (before git 2.26). `env`: what the command that uses them runs with.
   */
  async personal(pattern: string, env?: Record<string, string>): Promise<[string, string][]> {
    const r = await this.git.run(['config', '--show-scope', '-z', '--get-regexp', pattern], { allowFail: true, ...(env ? { env } : {}) });
    if (r.code !== 0) return [];
    const parts = r.stdout.split('\0');
    const out: [string, string][] = [];
    for (let i = 0; i + 1 < parts.length; i += 2) {
      if (!THEIRS.has(parts[i]!)) continue;
      const entry = parts[i + 1]!;
      const nl = entry.indexOf('\n');
      out.push(nl < 0 ? [entry, ''] : [entry.slice(0, nl), entry.slice(nl + 1)]);
    }
    return out;
  }

  /** Whether the person's own settings ask for their commits to be signed (`commit.gpgSign`; 0968: never the repository's). */
  async signs(): Promise<boolean> {
    const last = (await this.personal('^commit\\.gpgsign$')).at(-1);
    return !!last && TRUE.test(last[1].trim());
  }

  /**
   * The programs that sign, as the person's own settings name them, else git's own (0968): never those a repository
   * names. Its key, where the person's settings have none, the repository's still (a key is not a program).
   */
  private async signers(): Promise<string[]> {
    const theirs = new Map((await this.personal('^gpg\\.')).map(([k, v]) => [k.toLowerCase(), v]));
    const openpgp = theirs.get('gpg.openpgp.program') ?? theirs.get('gpg.program') ?? 'gpg';
    return [
      '-c', `gpg.program=${openpgp}`, '-c', `gpg.openpgp.program=${openpgp}`,
      '-c', `gpg.x509.program=${theirs.get('gpg.x509.program') ?? 'gpgsm'}`,
      '-c', `gpg.ssh.program=${theirs.get('gpg.ssh.program') ?? 'ssh-keygen'}`,
      // Empty: none, so no key is found by a program where the person's settings name none.
      '-c', `gpg.ssh.defaultKeyCommand=${theirs.get('gpg.ssh.defaultkeycommand') ?? ''}`,
    ];
  }

  /** A commit as git makes it with its own settings, signed where they say to (`commit.gpgSign`): only the program signs with GPG. */
  async writeCommit(o: { tree: string; parents: string[]; message: string; author?: Signature; committer?: Signature }): Promise<string> {
    const who = (s: Signature | undefined, role: 'AUTHOR' | 'COMMITTER'): Record<string, string> => (s ? {
      [`GIT_${role}_NAME`]: s.name, [`GIT_${role}_EMAIL`]: s.email, [`GIT_${role}_DATE`]: `@${s.time} ${s.zone}`,
    } : {});
    return this.git.out([...(await this.signers()), 'commit-tree', o.tree, ...o.parents.flatMap((p) => ['-p', p]), '-F', '-'], {
      input: o.message,
      env: { ...who(o.author, 'AUTHOR'), ...who(o.committer, 'COMMITTER') },
    });
  }

  // —— Other computers ——

  /**
   * What talking to another computer may run, from the person's own settings alone (0968), never the repository's: its
   * credential helpers forgotten (an empty one first) and the person's own given again, each for the addresses it was
   * for, then Kuraa's for the site's token (`login`); their SSH command, else GIT_SSH's program, else ssh
   * (GIT_SSH_COMMAND, which comes before any config); their askpass program, else SSH_ASKPASS's, else none (GIT_ASKPASS,
   * likewise). What the environment already
   * says stays. Puts what it needs in `env`; returns git's settings.
   */
  private async reaching(env: Record<string, string>, login: SiteLogin | undefined): Promise<string[]> {
    const theirs = await this.personal('^(credential\\..*helper|core\\.sshcommand|core\\.askpass)$', env);
    const last = (name: string) => theirs.filter(([k]) => k === name).at(-1)?.[1];
    const given = (name: string) => env[name] ?? process.env[name];
    if (given('GIT_SSH_COMMAND') === undefined) {
      const ssh = given('GIT_SSH');
      env.GIT_SSH_COMMAND = last('core.sshcommand') ?? (ssh ? quoted(ssh) : 'ssh');
    }
    if (given('GIT_ASKPASS') === undefined) env.GIT_ASKPASS = last('core.askpass') ?? given('SSH_ASKPASS') ?? '';
    // A setting named on git's command line is cut at its first `=`: a helper for an address holding one is left out.
    const helpers = theirs.filter(([k]) => /^credential\..*helper$/.test(k) && !k.includes('='));
    if (login) {
      // The token goes by the environment, never on a command line.
      Object.assign(env, { KURAA_LOGIN_USER: login.username, KURAA_LOGIN_TOKEN: login.password, KURAA_LOGIN_PROTOCOL: login.protocol, KURAA_LOGIN_HOSTS: hostsAsked(login).join(' ') });
    }
    return ['-c', 'credential.helper=', ...helpers.flatMap(([k, v]) => ['-c', `${k}=${v}`]), ...(login ? ['-c', `credential.helper=${LOGIN_HELPER}`] : [])];
  }

  private async network(args: string[], o: NetworkOptions): Promise<NetworkResult> {
    // A token the person gave Kuraa for the site (0285): a helper after theirs (git asks each in turn, until one
    // answers), so their own still comes first.
    const env: Record<string, string> = { ...o.env };
    const confined = o.confined ? confine(env) : [];
    const r = await this.git.run([...confined, ...(await this.reaching(env, o.login)), ...args], {
      allowFail: true,
      env,
      timeoutMs: o.timeoutMs,
      idleMs: o.idleMs,
      ...(o.onProgress ? { onStderr: (chunk: string) => { const last = chunk.split(/[\r\n]/).map((l) => l.trim()).filter(Boolean).at(-1); if (last) o.onProgress!(last); } } : {}),
    });
    return { ok: r.code === 0, out: r.stdout, said: (r.stderr || r.stdout).trim() };
  }

  /** `autoGc: false`: git's housekeeping not started by the fetch (where this device let past versions go, 0756). */
  fetch(remote: string, refspecs: string[], o: NetworkOptions & { prune?: boolean; autoGc?: boolean } = {}): Promise<NetworkResult> {
    return this.network([
      '-c', 'fetch.recurseSubmodules=false', '-c', 'protocol.version=2', ...(o.autoGc === false ? ['-c', 'gc.auto=0', '-c', 'maintenance.auto=false'] : []),
      // The program run at the other end git's own, whatever the repository's settings name for the remote (0968): run
      // here, where the remote is a folder.
      'fetch', '--upload-pack=git-upload-pack', ...(o.prune !== false ? ['--prune'] : []), '--no-write-fetch-head', ...(o.onProgress ? ['--progress'] : []), remote, ...refspecs,
    ], o);
  }

  push(remote: string, refspecs: string[], o: NetworkOptions = {}): Promise<NetworkResult> {
    return this.network(['push', '--receive-pack=git-receive-pack', '--porcelain', remote, ...refspecs], o);
  }

  /** Aborted as the repository closes (stopTidying). */
  private readonly ending = new AbortController();

  /** Housekeeping under way stopped, and none begun from now on. git takes away what a pack half made left. */
  stopTidying(): void {
    this.ending.abort();
  }

  /**
   * Loose objects packed now, however few (1088: housekeeping.ts, outweighsPacks), and their files taken away; the packs
   * left as they are. Thrown where git could not, or took so long that it hangs; not where it was stopped (stopTidying).
   */
  async packLoose(): Promise<void> {
    const r = await this.git.run(['repack', '-d', '-l', '-q'], { allowFail: true, signal: this.ending.signal, timeoutMs: PACK_LOOSE_MS });
    if (r.code !== 0 && !this.ending.signal.aborted) throw new Error(r.stderr.trim() || `git repack ended with ${r.code}`);
  }

  async tidy(): Promise<boolean> {
    // As git fetch does when it is done: only where due, and in the background or not as the settings say (a
    // server's, 0099: not). Whether packs went, by those there before (one in the background may take them later).
    const objects = join(await this.git.gitDir(), 'objects');
    const before = packsIn(objects).map((p) => p.name);
    await this.git.run(['gc', '--auto', '--quiet'], { allowFail: true, signal: this.ending.signal });
    const after = new Set(packsIn(objects).map((p) => p.name));
    return before.some((p) => !after.has(p));
  }

  serveHttp(env: Record<string, string>, o: { hooks: string }): Served {
    const child = this.git.spawn(['-c', 'http.receivepack=true', '-c', 'http.uploadpack=true', '-c', `core.hooksPath=${o.hooks}`, 'http-backend'], env);
    return Object.assign(child, { stop: () => killGroup(child) }) as unknown as Served;
  }
}
