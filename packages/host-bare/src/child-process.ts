// Node's child_process as Kuraa's programs use it (the host's programs.ts, a run component's engine: env-podman), made of
// Bare's (bare-subprocess), which has spawn and spawnSync alone, for a host under Bare on a computer (0366). Put in for
// Node's names by the build (build.mjs), with util.promisify that keeps Node's custom form (execFile's {stdout, stderr}).
//
// Where they differ from Node's:
// - spawn: a program that is not there (or not allowed) is said as Node says it, an `error` event, not thrown at once
//   as Bare's spawn throws it; its streams there, empty.
// - execFileSync: no `timeout`. Bare's spawnSync waits for the end, nothing running beside it to stop it.
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';

type Env = Record<string, string | undefined>;
interface Options {
  env?: Env;
  [option: string]: unknown;
}
interface Child extends EventEmitter {
  pid?: number;
  stdin: NodeJS.WritableStream | null;
  stdout: (NodeJS.ReadableStream & EventEmitter) | null;
  stderr: (NodeJS.ReadableStream & EventEmitter) | null;
  kill(signal?: string | number): boolean;
}
type Spawn = (file: string, args: readonly string[], opts: Options) => Child;
interface SyncResult {
  status: number | null;
  signal: string | null;
  output: (Buffer | null)[] | null;
  pid: number;
  stdout?: Buffer | null;
  stderr?: Buffer | null;
  error?: NodeJS.ErrnoException;
}
type SpawnSync = (file: string, args: readonly string[], opts: Options) => SyncResult;
/** What execFile fails with: Node's fields on it (code, killed, signal, cmd; stdout and stderr where promised). */
type ExecError = Error & { code?: string | number | null; [field: string]: unknown };
type Callback = (err: ExecError | null, stdout: string | Buffer, stderr: string | Buffer) => void;

const CUSTOM = Symbol.for('nodejs.util.promisify.custom');

/** (args, opts, callback) as Node's take them, any of the first two left out. */
function given(rest: unknown[]): { args: string[]; opts: Options; cb?: Callback } {
  const args = (rest.find(Array.isArray) as unknown[] | undefined)?.map(String) ?? [];
  const opts = (rest.find((r) => r && typeof r === 'object' && !Array.isArray(r)) as Options | undefined) ?? {};
  const cb = rest.find((r) => typeof r === 'function') as Callback | undefined;
  return { args, opts, cb };
}

/** The options as Bare's take them: an environment's unset names left out (Bare's would pass "undefined"). */
function bareOptions(opts: Options): Options {
  if (!opts.env) return opts;
  return { ...opts, env: Object.fromEntries(Object.entries(opts.env).filter(([, v]) => v !== undefined)) as Env };
}

/** Bare's error for a program not started, as Node words it. */
function notStarted(e: NodeJS.ErrnoException, file: string, args: readonly string[]): NodeJS.ErrnoException {
  e.message = `spawn ${file} ${e.code}`;
  e.syscall = `spawn ${file}`;
  e.path = file;
  (e as { spawnargs?: readonly string[] }).spawnargs = args;
  return e;
}

const isSystemError = (e: unknown): e is NodeJS.ErrnoException => typeof (e as { code?: unknown })?.code === 'string' && /^E[A-Z]+$/.test((e as { code: string }).code);

/** A program that did not start, as Node's spawn gives it: its streams, empty; `error`, then `close`. */
function failed(e: NodeJS.ErrnoException): Child {
  const child = new EventEmitter() as Child;
  const stdin = new PassThrough();
  stdin.resume();
  const stdout = new PassThrough();
  const stderr = new PassThrough();
  stdout.end();
  stderr.end();
  Object.assign(child, { pid: undefined, stdin, stdout, stderr, stdio: [stdin, stdout, stderr], kill: () => false });
  setTimeout(() => {
    child.emit('error', e);
    child.emit('close', null, null);
  }, 0);
  return child;
}

/** spawn, as Node's: a program that is not there an `error` event. */
export function spawnLikeNode(spawn: Spawn): (file: string, ...rest: unknown[]) => Child {
  return (file, ...rest) => {
    const { args, opts } = given(rest);
    try {
      return spawn(file, args, bareOptions(opts));
    } catch (e) {
      if (!isSystemError(e)) throw e;
      return failed(notStarted(e, file, args));
    }
  };
}

const text = (chunks: Buffer[], encoding: unknown): string | Buffer => {
  const all = Buffer.concat(chunks);
  return encoding === 'buffer' || encoding === null ? all : all.toString((encoding as BufferEncoding | undefined) ?? 'utf8');
};

/**
 * execFile, as Node's: `file` run to its end, its output kept (text in `encoding`, utf8 if not said; `'buffer'` as
 * bytes), told to `cb` as (err, stdout, stderr). The error's `code` its exit status, or why it did not start; `killed`
 * and `signal` where it was stopped: at `timeout` ms (with `killSignal`), or for writing more than `maxBuffer`. Its
 * promised form (util.promisify) {stdout, stderr}, as Node's.
 */
export function execFileLikeNode(spawn: ReturnType<typeof spawnLikeNode>): (file: string, ...rest: unknown[]) => Child {
  const execFile = (file: string, ...rest: unknown[]): Child => {
    const { args, opts, cb } = given(rest);
    const { encoding = 'utf8', timeout = 0, maxBuffer = 1024 * 1024, killSignal = 'SIGTERM', ...others } = opts;
    const child = spawn(file, args, { ...others, stdio: 'pipe' });
    const cmd = [file, ...args].join(' ');
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    let size = 0;
    let killed = false;
    let ex: ExecError | null = null;
    let done = false;
    const stop = () => {
      killed = true;
      try {
        child.kill(killSignal as string);
      } catch { /* gone already */ }
    };
    const timer = (timeout as number) > 0 ? setTimeout(stop, timeout as number) : undefined;
    const keep = (into: Buffer[], name: string) => (d: Buffer | string) => {
      const b = typeof d === 'string' ? Buffer.from(d) : d;
      size += b.length;
      into.push(b);
      if (size > (maxBuffer as number) && !ex) {
        ex = Object.assign(new RangeError(`${name} maxBuffer length exceeded`), { code: 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER' }) as ExecError;
        stop();
      }
    };
    child.stdout?.on('data', keep(out, 'stdout'));
    child.stderr?.on('data', keep(err, 'stderr'));
    const finish = (code: number | null, signal: string | null) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      const stdout = text(out, encoding);
      const stderr = text(err, encoding);
      if (!ex && code === 0 && signal === null) return cb?.(null, stdout, stderr);
      const failure: ExecError = ex ?? Object.assign(new Error(`Command failed: ${cmd}\n${String(stderr)}`) as ExecError, { code, killed, signal });
      failure.cmd = cmd;
      cb?.(failure, stdout, stderr);
    };
    child.on('error', (e: ExecError) => {
      ex ??= e;
      finish(null, null);
    });
    child.on('close', (code: number | null, signal: string | null) => finish(code, signal));
    return child;
  };
  Object.defineProperty(execFile, CUSTOM, {
    value: (file: string, ...rest: unknown[]) => {
      let child: Child | undefined;
      const promise = new Promise((resolve, reject) => {
        const { args, opts } = given(rest);
        child = execFile(file, args, opts, (e: ExecError | null, stdout: string | Buffer, stderr: string | Buffer) => (e ? reject(Object.assign(e, { stdout, stderr })) : resolve({ stdout, stderr })));
      });
      return Object.assign(promise, { child });
    },
  });
  return execFile;
}

/**
 * execFileSync, as Node's: `file` run and waited for, what it wrote returned (bytes, or text in `encoding`); thrown
 * where it did not start, or ended other than with 0 (its `status`, `signal`, `stdout`, `stderr` on the error). Its
 * errors shown as the process's own unless `stdio` is said, as Node does. No `timeout` (above).
 */
export function execFileSyncLikeNode(spawnSync: SpawnSync): (file: string, ...rest: unknown[]) => string | Buffer | null {
  return (file, ...rest) => {
    const { args, opts } = given(rest);
    const { encoding = 'buffer', timeout: _waitsForTheEnd, killSignal: _neither, input, ...others } = opts;
    const r = spawnSync(file, args, bareOptions({ ...others, ...(input === undefined ? {} : { input: typeof input === 'string' ? Buffer.from(input) : input }) }));
    if (r.error) throw notStarted(r.error, file, args);
    const as = (b: Buffer | null | undefined) => (b ? text([b], encoding) : null);
    const stdout = as(r.stdout);
    const stderr = as(r.stderr);
    if (!opts.stdio && r.stderr?.length) process.stderr.write(r.stderr);
    if (r.status !== 0 || r.signal) {
      const cmd = [file, ...args].join(' ');
      throw Object.assign(new Error(`Command failed: ${cmd}${stderr?.length ? `\n${String(stderr)}` : ''}`), { status: r.status, signal: r.signal, output: r.output, pid: r.pid, stdout, stderr });
    }
    return stdout;
  };
}

/** util.promisify, as Node's: a function's own promised form (Node's custom symbol) where it has one, else Bare's. */
export function promisifyLikeNode(promisify: (fn: (...args: unknown[]) => unknown) => unknown): ((fn: (...args: unknown[]) => unknown) => unknown) & { custom: symbol } {
  const filled = (fn: (...args: unknown[]) => unknown) => {
    const own = (fn as unknown as Record<symbol, unknown>)[CUSTOM];
    return typeof own === 'function' ? own : promisify(fn);
  };
  return Object.assign(filled, { custom: CUSTOM });
}
