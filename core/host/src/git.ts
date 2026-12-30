// Git, called as a child process: the one on the PATH (no app brings one: 0288), or another named (useGit).
import { hashing } from './base/crypto.js';
import { programPath, runProgram, runProgramSync, startProgram, type Program } from './programs.js';
import { existsSync } from 'node:fs';
import { win32 } from 'node:path';

export interface GitResult { stdout: string; stderr: string; code: number; /** stdout as bytes (a blob may not be text). */ bytes: Buffer }

export interface GitRunOptions {
  input?: string | Buffer;
  allowFail?: boolean;
  env?: Record<string, string>;
  /** Stopped after this long, whatever it is doing. */
  timeoutMs?: number;
  /** Stopped once it has said nothing for this long (a long fetch that is still going, is not). */
  idleMs?: number;
  /** Stopped as this is aborted, and never started once it is: what nothing waits for, as its repository closes. */
  signal?: AbortSignal;
  /** What it writes to stderr, as it comes (a fetch's --progress). */
  onStderr?(chunk: string): void;
}

// Git runs in its own process group, so Ctrl+C in the host's terminal (which goes
// to the whole foreground group) cannot kill a commit half-way. The host stops
// on that signal by finishing its git work first. (Not on Windows, where a
// detached child would get its own console window.)
const OWN_GROUP = process.platform !== 'win32';
/** git's word for a config file another writer holds (`.git/config.lock`): nothing was written. */
const CONFIG_LOCKED = /could not lock config file/;
/** How long a change to a locked config is tried again for. */
const CONFIG_LOCK_WAIT_MS = 2000;

/** The git to run, and what it needs in its environment. */
let program: { command: string; env: Record<string, string> } = { command: 'git', env: {} };

/**
 * Run this git instead of the one on PATH, with these environment variables
 * (GIT_EXEC_PATH and the like). The desktop app ships its own, so every device
 * runs the same git and nobody needs to install one. Set it before starting hosts.
 */
export function useGit(command: string, env: Record<string, string> = {}): void {
  program = { command, env };
}

/**
 * An environment for git: the process's, then the git's own, then `layers`.
 * On Windows variable names ignore case, so a PATH replaces a Path rather than sitting beside it.
 */
export function gitEnv(...layers: (Record<string, string> | undefined)[]): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const layer of [program.env, ...layers]) {
    for (const [k, v] of Object.entries(layer ?? {})) {
      if (process.platform === 'win32') for (const old of Object.keys(env)) if (old.toUpperCase() === k.toUpperCase()) delete env[old];
      env[k] = v;
    }
  }
  return env;
}

/**
 * Files as they are in git, whatever line endings anyone's settings ask for
 * (core.autocrlf, common on Windows): the host compares files with their blobs,
 * and rooms are seeded from blob ids that must be the same on every device.
 */
const AS_STORED = ['-c', 'core.autocrlf=false', '-c', 'core.eol=lf'];

/**
 * A file with nothing in it, for git to read settings and attributes from.
 * Git for Windows takes this name for its own null device (NUL) too.
 */
export const NOTHING = '/dev/null';

/**
 * What a repository's own settings could make git run with this person's rights, never taken from them (0968): a folder
 * opened with a `.git` someone else made (a zip, a shared drive) keeps that repository's config and hooks. Settings given
 * on the command line are read after the repository's, so these count on every command: no hook (Kuraa's own for pushes
 * to it are given after them: http-backend), no file system monitor (empty: off, in every git), no pager or editor, and
 * never git's `ext::` transport, which runs a command (an address the repository rewrites to one, `url.<x>.insteadOf`,
 * with a `protocol.ext.allow` of its own). No proxy program for git's own protocol either, by the environment, which
 * comes before any config (`GIT_PROXY_COMMAND`, empty: none, where the environment names none). The rest that names a
 * program is for fetching, pushing and signing, and there is taken from the person's own settings alone (gitProgram.ts).
 */
const NOT_THE_REPOSITORYS = ['-c', `core.hooksPath=${NOTHING}`, '-c', 'core.fsmonitor=', '-c', 'core.pager=cat', '-c', 'core.editor=:', '-c', 'sequence.editor=:', '-c', 'protocol.ext.allow=never'];

/**
 * A repository inside the workspace is never looked into (0136): its own settings name programs
 * git would run (core.fsmonitor, filters), with this person's rights. Status and diff pass
 * over every one; what is staged leaves them out (nestedRepos).
 */
export const NO_NESTED = ['-c', 'diff.ignoreSubmodules=all'];

const versions = new Map<string, string>();

/**
 * The version of the git this process runs (useGit), as `git --version` says
 * it, once. Another git may merge the same commits differently, so it is part
 * of how a device merges (merging.ts, mergeSignature).
 */
export function gitVersion(): string {
  let v = versions.get(program.command);
  if (v === undefined) {
    try {
      if (macStub(program.command)) throw new Error('no developer tools');
      v = runProgramSync(program.command, ['--version'], { env: gitEnv(), timeout: 10_000 }).trim().replace(/^git version /, '').replace(/\s+/g, '-');
    } catch {
      v = 'unknown';
    }
    versions.set(program.command, v);
  }
  return v;
}

/**
 * On a Mac, `/usr/bin/git` is a stub until the developer tools are installed: run, it asks to install them (a dialog)
 * and fails. Where the git on the PATH is that stub, and `xcode-select -p` (which never asks) finds no tools, there is
 * no git program (0288): the host takes libgit2 alone, and no dialog is shown.
 */
function macStub(command: string): boolean {
  if (process.platform !== 'darwin' || command !== 'git') return false;
  if (programPath('git') !== '/usr/bin/git') return false;
  try {
    runProgramSync('/usr/bin/xcode-select', ['-p'], { quiet: true, timeout: 5000 });
    return false;
  } catch {
    return true;
  }
}

/**
 * Why git could not be started in `dir` (spawn's ENOENT): its folder gone, or no git, which spawn
 * says alike (`spawn git ENOENT`).
 */
function notStarted(e: NodeJS.ErrnoException, dir: string | undefined): Error {
  if (e.code !== 'ENOENT') return e;
  // eslint-disable-next-line kuraa/read-not-absent -- only what the error says
  if (dir && !existsSync(dir)) return new Error(`${dir} is gone: git cannot run there`);
  return new Error(`git could not be started (${program.command}): is git installed, and on the PATH?`);
}

/** Start git with `args`, its input and output piped. */
export function spawnGit(args: string[], opts: { cwd?: string; env?: NodeJS.ProcessEnv; detached?: boolean } = {}): Program {
  return startProgram(program.command, [...AS_STORED, ...NOT_THE_REPOSITORYS, ...args], { detached: OWN_GROUP, ...opts, env: { GIT_PROXY_COMMAND: '', ...(opts.env ?? gitEnv()) } });
}

/**
 * For git talking to other computers (fetch, push): never wait for anyone to type
 * a password or accept a host key; with no credentials, fail and say so.
 */
/** A text's (or a file's bytes') git blob id, as `git hash-object` gives it. */
/**
 * The id git gives an object of this kind and these bytes (0860: a copy of a damaged commit or tree checked by it): by
 * SHA-1, or SHA-256 where `length` (the id's, in hex) is 64.
 */
export function objectId(type: string, data: Buffer, length = 40): string {
  return hashing(length === 64 ? 'sha256' : 'sha1').update(`${type} ${data.length}\0`).update(data).digest('hex');
}

export function blobId(text: string | Buffer): string {
  const bytes = typeof text === 'string' ? Buffer.from(text, 'utf8') : text;
  return hashing('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
}

export const NON_INTERACTIVE: Record<string, string> = {
  GIT_TERMINAL_PROMPT: '0',
  GCM_INTERACTIVE: 'never',
  GIT_SSH_COMMAND: process.env.GIT_SSH_COMMAND ?? 'ssh -o BatchMode=yes',
};

/** Windows' own program that stops another and all it started, by its whole path (0968); null where Windows does not say its folder. */
function taskkill(): string | null {
  const root = process.env.SystemRoot;
  return root && win32.isAbsolute(root) ? win32.join(root, 'System32', 'taskkill.exe') : null;
}

/**
 * Stop a git process and what it started: its process group, where it has one of its own. On Windows, git and every
 * program it started, by `taskkill`: git stopped alone leaves the helper that fetches going
 * (git-remote-https), which finishes the fetch, its output held open until it does.
 */
export function killGroup(child: Program): void {
  if (process.platform === 'win32') {
    const program = taskkill();
    // Ended already: its number may be another program's by now.
    if (!program || !child.pid || child.exitCode !== null || child.signalCode !== null) return void child.kill('SIGTERM');
    runProgram(program, ['/pid', String(child.pid), '/t', '/f'], { windowsHide: true, timeout: 10_000 }).catch(() => child.kill('SIGTERM'));
    return;
  }
  try {
    if (OWN_GROUP && child.pid) process.kill(-child.pid, 'SIGTERM');
    else child.kill('SIGTERM');
  } catch {
    child.kill('SIGTERM');
  }
}

export class Git {
  /** `settings`: put before every command's own arguments (`-c name=value`). */
  constructor(readonly dir: string, protected env: Record<string, string> = {}, protected readonly settings: string[] = []) {}

  setEnv(env: Record<string, string>): void {
    this.env = { ...this.env, ...env };
  }

  /**
   * Run git. A change to the repository's config that finds it locked (another
   * process, or this one, writing it at that moment) is tried again a little
   * later, for up to two seconds (by the clock, not a count of tries: on a busy
   * computer each try takes longer): git wrote nothing, and the lock is held only
   * for a moment.
   */
  async run(args: string[], opts: GitRunOptions = {}): Promise<GitResult> {
    const until = Date.now() + CONFIG_LOCK_WAIT_MS;
    for (;;) {
      const r = await this.runOnce(args, { ...opts, allowFail: true });
      if (r.code !== 0 && Date.now() < until && CONFIG_LOCKED.test(r.stderr)) {
        await new Promise((res) => setTimeout(res, 25 + Math.random() * 50));
        continue;
      }
      if (r.code !== 0 && !opts.allowFail) throw new Error(`git ${args.join(' ')} failed (${r.signal ? `killed by ${r.signal}` : r.code}): ${r.stderr || r.stdout}`);
      return { stdout: r.stdout, stderr: r.stderr, code: r.code, bytes: r.bytes };
    }
  }

  private runOnce(args: string[], opts: GitRunOptions): Promise<GitResult & { signal: NodeJS.Signals | null }> {
    if (opts.signal?.aborted) return Promise.resolve({ stdout: '', stderr: 'stopped before it began', code: 1, bytes: Buffer.alloc(0), signal: null });
    return new Promise((resolve, reject) => {
      const child = spawnGit([...NO_NESTED, ...this.settings, ...args], { cwd: this.dir, env: gitEnv(this.env, opts.env) });
      const out: Buffer[] = [];
      const err: Buffer[] = [];
      // Past its time, or quiet for too long, the whole group goes (git, and the ssh or helper it started).
      const timer = opts.timeoutMs ? setTimeout(() => killGroup(child), opts.timeoutMs) : undefined;
      let idle: NodeJS.Timeout | undefined;
      const stop = () => killGroup(child);
      opts.signal?.addEventListener('abort', stop, { once: true });
      const stillGoing = () => {
        if (!opts.idleMs) return;
        clearTimeout(idle);
        idle = setTimeout(() => killGroup(child), opts.idleMs);
      };
      stillGoing();
      child.stdout.on('data', (d: Buffer) => {
        out.push(d);
        stillGoing();
      });
      child.stderr.on('data', (d: Buffer) => {
        err.push(d);
        stillGoing();
        opts.onStderr?.(d.toString('utf8'));
      });
      child.on('error', (e) => reject(notStarted(e, this.dir)));
      child.on('close', (exit, signal) => {
        clearTimeout(timer);
        clearTimeout(idle);
        opts.signal?.removeEventListener('abort', stop);
        const bytes = Buffer.concat(out);
        const stdout = bytes.toString('utf8');
        const stderr = Buffer.concat(err).toString('utf8');
        resolve({ stdout, stderr, code: exit ?? 1, bytes, signal });
      });
      child.stdin.end(opts.input);
    });
  }

  async out(args: string[], opts: { input?: string | Buffer; env?: Record<string, string> } = {}): Promise<string> {
    return (await this.run(args, opts)).stdout.trim();
  }

  async gitDir(): Promise<string> {
    return this.out(['rev-parse', '--absolute-git-dir']);
  }

  /** Spawn a git subcommand with streaming IO (for http-backend). */
  spawn(args: string[], env: Record<string, string>) {
    return spawnGit(args, { cwd: this.dir, env: gitEnv(this.env, env) });
  }
}
