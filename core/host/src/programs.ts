// Programs the host starts, through one module (0221's step 4, 0321): git (where a git program is chosen, 0288), the
// system's opener of files (0301), macOS's xattr (cloud.ts), its sysctl (the boot a lock was taken in, processLock.ts), the signer as a program (0743, signerProgram.ts). Nothing
// else of the host's starts one.
//
// Not every device starts programs: a phone's host (iOS lets an app start no other), none does. Under Bare on a computer
// they do, through Node's names filled from Bare's (host-bare's src/child-process.ts, 0366); under Bare elsewhere (iOS,
// Android, or a platform it does not say), none. There each
// is refused at once as *not on this device*, coded as Node codes a program that is not there (ENOENT), so that whoever
// asks does as it does where one is missing: git's version is "unknown" and libgit2 does the work alone, xattr's answer
// is none. Where a whole thing is a program's, it is asked first whether one starts here (`programsHere`): a hub opens
// files in their apps only where they do, and elsewhere the page downloads them.
import { execFile, execFileSync, spawn, type ChildProcess, type ChildProcessWithoutNullStreams } from 'node:child_process';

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
  return new Promise((resolve, reject) => {
    execFile(file, args, { ...opts, encoding: 'utf8' }, (err, stdout, stderr) => (err ? reject(err) : resolve({ stdout, stderr })));
  });
}

/**
 * `file` run with `args` as `runProgram` runs it, waited for: what it wrote, as text (nothing where `quiet`: its output
 * not kept). Thrown as Node's `execFileSync` throws.
 */
export function runProgramSync(file: string, args: readonly string[], opts: RunOptions & { quiet?: boolean } = {}): string {
  if (!programsHere()) throw notOnThisDevice(file);
  const { quiet, ...rest } = opts;
  if (quiet) {
    execFileSync(file, args, { ...rest, stdio: 'ignore' });
    return '';
  }
  return execFileSync(file, args, { ...rest, encoding: 'utf8' });
}

/**
 * `file` started with `args`, to keep running as its caller talks to it. Where it is not there, it says so as Node's
 * `spawn` does (an `error` event, ENOENT); on a device where no program starts, it is not started at all: thrown at once.
 */
export function startProgram(file: string, args: readonly string[], opts: { cwd?: string; env?: NodeJS.ProcessEnv; detached?: boolean } = {}): Program {
  if (!programsHere()) throw notOnThisDevice(file);
  return spawn(file, args, opts);
}

/**
 * `file` started with `args` to run beside the host, which neither waits for it nor reads what it writes (its output and
 * errors the host's own), and goes on without it as the host goes: thrown at once where no program starts.
 */
export function startBeside(file: string, args: readonly string[], opts: { env?: NodeJS.ProcessEnv } = {}): ChildProcess {
  if (!programsHere()) throw notOnThisDevice(file);
  const child = spawn(file, args, { ...opts, stdio: ['ignore', 'inherit', 'inherit'], windowsHide: true });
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
