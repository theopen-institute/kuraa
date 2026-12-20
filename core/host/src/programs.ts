// Programs the host starts, through one module (0221's step 4, 0321): git (where a git program is chosen, 0288), the
// system's opener of files (0301), macOS's xattr (cloud.ts), its sysctl (the boot a lock was taken in, processLock.ts), the signer as a program (0743, signerProgram.ts). Nothing
// else of the host's starts one.
//
// A program named alone (`git`, `xdg-mime`) is found here, in PATH's folders alone (0968), and started by its whole path:
// never in the folder it is started in, which on Windows is looked in first (libuv's search, as cmd.exe's) and may be a
// workspace's, where any member can put a `git.exe`.
//
// Not every device starts programs: a phone's host (iOS lets an app start no other), none does. Under Bare on a computer
// they do, through Node's names filled from Bare's (host-bare's src/child-process.ts, 0366); under Bare elsewhere (iOS,
// Android, or a platform it does not say), none. There each
// is refused at once as *not on this device*, coded as Node codes a program that is not there (ENOENT), so that whoever
// asks does as it does where one is missing: git's version is "unknown" and libgit2 does the work alone, xattr's answer
// is none. Where a whole thing is a program's, it is asked first whether one starts here (`programsHere`): a hub opens
// files in their apps only where they do, and elsewhere the page downloads them.
import { execFile, execFileSync, spawn, type ChildProcess, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { accessSync, constants, statSync } from 'node:fs';
import { posix, win32 } from 'node:path';
import { PassThrough } from 'node:stream';

/** A program started: its input, output and errors piped. */
export type Program = ChildProcessWithoutNullStreams;

/** The computers under Bare where programs start (0366): not a phone. */
const COMPUTERS = new Set(['darwin', 'linux', 'win32']);

/** Whether programs start on this device: under Node always; under Bare on a computer, not on a phone (0366). */
export function programsHere(): boolean {
  const bare = (globalThis as { Bare?: { platform?: string } }).Bare;
  return !bare || COMPUTERS.has(bare.platform ?? '');
}

/** Why `file` was not started: no program starts on this device. ENOENT, as for a program that is not there. */
export function notOnThisDevice(file: string): NodeJS.ErrnoException {
  const e: NodeJS.ErrnoException = new Error(`${file}: not on this device (no program starts here)`);
  e.code = 'ENOENT';
  e.syscall = `spawn ${file}`;
  e.path = file;
  return e;
}

/** Where a program named alone was found, by its PATH (0968): found once. */
const found = new Map<string, string>();

/** A file that may be run: on Windows any file (its kind says), elsewhere one with a right to run it. */
function runnable(file: string, platform: NodeJS.Platform): boolean {
  try {
    if (!statSync(file).isFile()) return false;
    if (platform !== 'win32') accessSync(file, constants.X_OK);
    return true;
    // eslint-disable-next-line kuraa/read-not-absent -- a program looked for: not this one
  } catch {
    return false;
  }
}

/**
 * The whole path of the program `name` (0968): a path as it is where it is whole; a name alone looked for in PATH's
 * folders, in their order, and only in those that are whole paths (an empty or relative entry is the folder a program is
 * started in); on Windows with `.com`, then `.exe`, where the name has no kind of its own, as libuv tries them. Null
 * where it is in none of them, and for a relative path (`bin/git`): read from the folder it would be started in.
 * `env`: the environment it is started with (its PATH); `platform` for the tests.
 */
export function programPath(name: string, o: { env?: NodeJS.ProcessEnv; platform?: NodeJS.Platform; runs?: (file: string) => boolean } = {}): string | null {
  const platform = o.platform ?? process.platform;
  const path = platform === 'win32' ? win32 : posix;
  if (path.isAbsolute(name)) return name;
  if (!name || (platform === 'win32' ? /[\\/]/ : /\//).test(name)) return null;
  const env = o.env ?? process.env;
  // On Windows a variable's name is in any case (Path, PATH); a copy of the environment keeps the case it had.
  const key = platform === 'win32' ? Object.keys(env).find((k) => k.toUpperCase() === 'PATH') : 'PATH';
  const dirs = (key ? env[key] ?? '' : '').split(path.delimiter).map((d) => (platform === 'win32' ? d.trim().replace(/^"(.*)"$/, '$1') : d)).filter((d) => d && path.isAbsolute(d));
  const cacheKey = `${platform}\0${name}\0${dirs.join('\0')}`;
  const known = o.runs ? undefined : found.get(cacheKey);
  if (known) return known;
  const names = platform === 'win32' && !path.extname(name) ? [`${name}.com`, `${name}.exe`] : [name];
  const runs = o.runs ?? ((f: string) => runnable(f, platform));
  for (const dir of dirs) {
    for (const n of names) {
      const file = path.join(dir, n);
      if (!runs(file)) continue;
      if (!o.runs) found.set(cacheKey, file);
      return file;
    }
  }
  return null;
}

/** Why `file` did not start: not found where programs are looked for. ENOENT, as Node says it. */
function notFound(file: string, args: readonly string[]): NodeJS.ErrnoException {
  const e: NodeJS.ErrnoException = new Error(`spawn ${file} ENOENT`);
  Object.assign(e, { code: 'ENOENT', errno: -2, syscall: `spawn ${file}`, path: file, spawnargs: args });
  return e;
}

/**
 * The environment a program is started with: on Windows, with `NoDefaultCurrentDirectoryInExePath`, so that what it
 * starts in turn by name (cmd.exe, and the programs that look as it does) is not looked for in its folder first either.
 */
function startedWith(env: NodeJS.ProcessEnv | undefined): NodeJS.ProcessEnv | undefined {
  if (process.platform !== 'win32') return env;
  return { ...(env ?? process.env), NoDefaultCurrentDirectoryInExePath: '1' };
}

/** `file` as it is started: its whole path (programPath), or the error Node gives for one that is not there. */
function located(file: string, args: readonly string[], env: NodeJS.ProcessEnv | undefined): string | NodeJS.ErrnoException {
  return programPath(file, env ? { env } : {}) ?? notFound(file, args);
}

export interface RunOptions {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  /** Stopped after this many milliseconds. */
  timeout?: number;
  /** No console window shown for it (Windows). */
  windowsHide?: boolean;
}

/**
 * `file` run with `args`, no shell between, to its end: what it wrote, as text. Rejected as Node's `execFile` rejects:
 * the error's `code` its exit status, or why it did not start (ENOENT: not there, or not on this device).
 */
export function runProgram(file: string, args: readonly string[], opts: RunOptions = {}): Promise<{ stdout: string; stderr: string }> {
  if (!programsHere()) return Promise.reject(notOnThisDevice(file));
  const at = located(file, args, opts.env);
  if (typeof at !== 'string') return Promise.reject(at);
  return new Promise((resolve, reject) => {
    execFile(at, args, { ...opts, env: startedWith(opts.env), encoding: 'utf8' }, (err, stdout, stderr) => (err ? reject(err) : resolve({ stdout, stderr })));
  });
}

/**
 * `file` run with `args` as `runProgram` runs it, waited for: what it wrote, as text (nothing where `quiet`: its output
 * not kept). Thrown as Node's `execFileSync` throws.
 */
export function runProgramSync(file: string, args: readonly string[], opts: RunOptions & { quiet?: boolean } = {}): string {
  if (!programsHere()) throw notOnThisDevice(file);
  const at = located(file, args, opts.env);
  if (typeof at !== 'string') throw at;
  const { quiet, ...rest } = opts;
  const env = startedWith(rest.env);
  if (quiet) {
    execFileSync(at, args, { ...rest, env, stdio: 'ignore' });
    return '';
  }
  return execFileSync(at, args, { ...rest, env, encoding: 'utf8' });
}

/**
 * `file` started with `args`, to keep running as its caller talks to it. Where it is not there, it says so as Node's
 * `spawn` does (an `error` event, ENOENT); on a device where no program starts, it is not started at all: thrown at once.
 */
export function startProgram(file: string, args: readonly string[], opts: { cwd?: string; env?: NodeJS.ProcessEnv; detached?: boolean } = {}): Program {
  if (!programsHere()) throw notOnThisDevice(file);
  const at = located(file, args, opts.env);
  if (typeof at !== 'string') return notStarted(at);
  return spawn(at, args, { ...opts, env: startedWith(opts.env) });
}

/** A program that did not start, as Node's spawn gives one: its streams, empty; `error`, then `close`. */
function notStarted(e: NodeJS.ErrnoException): Program {
  const child = new EventEmitter();
  const [stdin, stdout, stderr] = [new PassThrough(), new PassThrough(), new PassThrough()];
  stdin.resume();
  stdout.end();
  stderr.end();
  Object.assign(child, { pid: undefined, stdin, stdout, stderr, stdio: [stdin, stdout, stderr], kill: () => false, exitCode: null, signalCode: null });
  setTimeout(() => {
    child.emit('error', e);
    child.emit('close', -2, null);
  }, 0);
  return child as unknown as Program;
}

/**
 * `file` started with `args` to run beside the host, which neither waits for it nor reads what it writes (its output and
 * errors the host's own), and goes on without it as the host goes: thrown at once where no program starts.
 */
export function startBeside(file: string, args: readonly string[], opts: { env?: NodeJS.ProcessEnv } = {}): ChildProcess {
  if (!programsHere()) throw notOnThisDevice(file);
  const at = located(file, args, opts.env);
  if (typeof at !== 'string') throw at;
  const child = spawn(at, args, { ...opts, env: startedWith(opts.env), stdio: ['ignore', 'inherit', 'inherit'], windowsHide: true });
  child.unref();
  return child;
}

/**
 * The process groups of this process's children that lead one of their own (git's and Podman's are started so, that a
 * terminal's Ctrl+C reaches them only through the host), ended (SIGTERM): what is left of them as the process goes
 * (0613 L9: a desktop hub that goes once its shell has, its work cut short, left them running). Not on Windows, where
 * none is started apart; nothing where no program starts. How many were ended.
 */
export function endChildGroups(): number {
  if (process.platform === 'win32' || !programsHere()) return 0;
  let rows: string;
  try {
    rows = runProgramSync('ps', ['-A', '-o', 'pid=,ppid=,pgid='], { timeout: 5000 });
  } catch {
    return 0;
  }
  let ended = 0;
  for (const row of rows.split('\n')) {
    const [pid, ppid, pgid] = row.trim().split(/\s+/).map(Number);
    if (!pid || ppid !== process.pid || pgid !== pid) continue;
    try {
      process.kill(-pid, 'SIGTERM');
      ended++;
    } catch {
      // Gone meanwhile.
    }
  }
  return ended;
}
