// A program run in one of the sim's namespaces (decision 0921), its output kept in a log of its own and looked through
// as it comes. Each is a process group of its own, so stopping it stops what it started (tsx starts a second Node).
import { spawn, type ChildProcess } from 'node:child_process';
import { createWriteStream, type WriteStream } from 'node:fs';

export interface Run {
  readonly label: string;
  /** The program itself: what starts it (`ip netns exec`, `unshare`) becomes it. */
  pid: number | undefined;
  readonly lines: string[];
  /** Its exit code once it has exited (null: by a signal), else undefined. */
  readonly code: number | null | undefined;
  /** The first line matching `re`, within `ms`; null if it exited or the time ran out first. */
  waitFor(re: RegExp, ms: number): Promise<string | null>;
  /** Its exit, within `ms`; undefined if it is still running then. */
  exited(ms: number): Promise<number | null | undefined>;
  /** Stop it: SIGTERM to its group (a host writes and commits first), SIGKILL after `graceMs`. */
  stop(graceMs?: number): Promise<void>;
  /** A signal to its group: SIGKILL (gone with no warning), SIGSTOP and SIGCONT (a lid shut, and opened). */
  signal(sig: NodeJS.Signals): void;
}

const started = new Set<Run>();

/** Every program still running, stopped (at the end, or on Ctrl+C). */
export async function stopAll(): Promise<void> {
  await Promise.all([...started].map((r) => r.stop(5_000)));
}

export function runIn(ns: string, label: string, cmd: string, args: string[], o: { env?: Record<string, string>; log: string; cwd?: string }): Run {
  const child: ChildProcess = spawn('ip', ['netns', 'exec', ns, cmd, ...args], {
    cwd: o.cwd,
    env: { ...process.env, ...o.env },
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const out: WriteStream = createWriteStream(o.log);
  const lines: string[] = [];
  const watchers = new Set<() => void>();
  let code: number | null | undefined;
  let rest = '';
  const take = (chunk: Buffer) => {
    out.write(chunk);
    const parts = (rest + chunk.toString()).split('\n');
    rest = parts.pop() ?? '';
    lines.push(...parts);
    for (const w of [...watchers]) w();
  };
  child.stdout!.on('data', take);
  child.stderr!.on('data', take);
  const exit = new Promise<number | null>((resolve) => child.once('exit', (c, signal) => {
    if (rest) lines.push(rest);
    code = signal ? null : c;
    out.end();
    started.delete(run);
    for (const w of [...watchers]) w();
    resolve(code);
  }));

  const run: Run = {
    label,
    pid: child.pid,
    lines,
    get code() {
      return code;
    },
    waitFor(re, ms) {
      return new Promise((resolve) => {
        let seen = 0;
        const check = () => {
          for (; seen < lines.length; seen++) if (re.test(lines[seen]!)) return done(lines[seen]!);
          if (code !== undefined) done(null);
        };
        const timer = setTimeout(() => done(null), ms);
        const done = (v: string | null) => {
          clearTimeout(timer);
          watchers.delete(check);
          resolve(v);
        };
        watchers.add(check);
        check();
      });
    },
    async exited(ms) {
      if (code !== undefined) return code;
      return Promise.race([exit, new Promise<undefined>((r) => setTimeout(() => r(undefined), ms))]);
    },
    signal(sig) {
      if (code !== undefined) return;
      try {
        process.kill(-child.pid!, sig);
      } catch {
        // Gone.
      }
    },
    async stop(graceMs = 15_000) {
      if (code !== undefined) return;
      run.signal('SIGTERM');
      if ((await run.exited(graceMs)) === undefined) {
        run.signal('SIGKILL');
        await exit;
      }
    },
  };
  started.add(run);
  return run;
}
