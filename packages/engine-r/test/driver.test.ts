// The R side of the engine (driver.ts), run by a real R: what Stop does to it
// at awkward moments. The code run is this file's own, so R runs here as it is,
// in no container. Skipped where there is no R with evaluate and jsonlite, and
// on Windows, which has no SIGINT to send.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { R_DRIVER, REPLY_PREFIX } from '../src/driver.js';

const READY = (() => {
  if (process.platform === 'win32') return false;
  try {
    execFileSync('Rscript', ['-e', 'quit(status = if (requireNamespace("evaluate", quietly = TRUE) && requireNamespace("jsonlite", quietly = TRUE)) 0 else 1)'], { stdio: 'ignore', timeout: 30_000 });
    return true;
  } catch {
    return false;
  }
})();

type Message = Record<string, unknown>;
interface Driver {
  proc: ChildProcess;
  send(message: object): void;
  /** The next line the driver says to the host; { type: 'exit' } once R has gone. */
  next(): Promise<Message>;
  run(id: string, code: string, more?: object): void;
  exited(): boolean;
}

const dirs: string[] = [];
const procs: ChildProcess[] = [];
afterEach(() => {
  for (const p of procs.splice(0)) p.kill('SIGKILL');
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function driver(env: Record<string, string> = {}): Driver {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-driver-'));
  dirs.push(dir);
  writeFileSync(join(dir, 'driver.R'), R_DRIVER);
  const proc = spawn('Rscript', ['--no-save', '--no-restore', join(dir, 'driver.R')], { cwd: dir, stdio: ['pipe', 'pipe', 'ignore'], env: { ...process.env, ...env } });
  procs.push(proc);
  const said: Message[] = [];
  const waiting: ((m: Message) => void)[] = [];
  const say = (m: Message) => {
    const w = waiting.shift();
    if (w) w(m);
    else said.push(m);
  };
  let buffer = '';
  let gone = false;
  proc.stdout!.setEncoding('utf8');
  proc.stdout!.on('data', (chunk: string) => {
    buffer += chunk;
    for (let nl = buffer.indexOf('\n'); nl >= 0; nl = buffer.indexOf('\n')) {
      const line = buffer.slice(0, nl);
      buffer = buffer.slice(nl + 1);
      const at = line.indexOf(REPLY_PREFIX);
      if (at >= 0) say(JSON.parse(line.slice(at + REPLY_PREFIX.length)) as Message);
    }
  });
  proc.once('exit', () => {
    gone = true;
    say({ type: 'exit' });
  });
  const send = (message: object) => void proc.stdin!.write(`${JSON.stringify(message)}\n`);
  return {
    proc, send, exited: () => gone,
    next: () => new Promise((resolve) => {
      const m = said.shift();
      if (m) resolve(m);
      else waiting.push(resolve);
    }),
    run: (id, code, more = {}) => send({ id, code, options: '', dir, out: dir, ...more }),
  };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe.skipIf(!READY)('the R driver', () => {
  it('keeps the state after a chunk, and goes back to it, or to a fresh session (0840)', async () => {
    const d = driver();
    expect(await d.next()).toMatchObject({ type: 'ready', keeps: true });
    const key = (n: number) => n.toString(16).padStart(16, '0');
    d.run('a', 'library(tools); x <- 1', { keep: key(1) });
    expect(await d.next()).toMatchObject({ id: 'a', kept: [key(1)] });
    d.run('b', 'x <- x + 1; x', { keep: key(2) });
    expect(await d.next()).toMatchObject({ id: 'b', outputs: [{ text: '[1] 2\n' }], kept: [key(1), key(2)] });
    // Run again on top of itself: 3. From the state kept after the first chunk: 2, its package still attached.
    d.run('c', 'x <- x + 1; x');
    expect(await d.next()).toMatchObject({ id: 'c', outputs: [{ text: '[1] 3\n' }] });
    d.run('d', 'x <- x + 1; c(x, "package:tools" %in% search())', { restore: key(1), keep: key(2) });
    expect(await d.next()).toMatchObject({ id: 'd', restored: true, outputs: [{ text: '[1] 2 1\n' }] });
    d.run('e', 'exists("x")', { restore: 'fresh' });
    expect(await d.next()).toMatchObject({ id: 'e', restored: true, outputs: [{ text: '[1] FALSE\n' }] });
    // One not kept: it runs on what there is, saying so.
    d.run('f', 'exists("x")', { restore: key(9) });
    expect(await d.next()).toMatchObject({ id: 'f', restored: false, outputs: [{ text: '[1] FALSE\n' }] });
    // Stop still reaches the worker that runs the chunk, and the session goes on.
    d.run('g', 'Sys.sleep(30)');
    await sleep(500);
    d.proc.kill('SIGINT');
    expect(await d.next()).toEqual({ type: 'result', id: 'g', interrupted: true, outputs: [], fromEnvironment: [] });
    d.run('h', 'x <- 5; x');
    expect(await d.next()).toMatchObject({ id: 'h', outputs: [{ text: '[1] 5\n' }] });
    expect(d.exited()).toBe(false);
  }, 60_000);

  it('keeps nothing larger than its budget (0840)', async () => {
    const d = driver({ KURAA_R_KEEP_MB: '64' });
    expect(await d.next()).toMatchObject({ type: 'ready', keeps: true });
    d.run('a', 'big <- numeric(2e7); 1', { keep: '0000000000000001' });
    expect(await d.next()).toMatchObject({ id: 'a', kept: [] });
  }, 30_000);

  it('interrupted while it puts a chunk’s answer together still answers, and R goes on (0136)', async () => {
    const d = driver();
    expect(await d.next()).toMatchObject({ type: 'ready' });
    // Stop pressed as the chunk finishes: the interrupt arrives once its code has run, while the
    // driver asks which packages it loaded. Made to happen here, once, by the chunk itself.
    d.run('a', [
      'loadNamespace("parallel")',
      'local({',
      '  ns <- asNamespace("utils"); real <- get("packageDescription", ns)',
      '  unlockBinding("packageDescription", ns)',
      '  assign("packageDescription", function(...) {',
      '    if (!isTRUE(.GlobalEnv$.fired)) { .GlobalEnv$.fired <- TRUE; tools::pskill(Sys.getpid(), tools::SIGINT); Sys.sleep(5) }',
      '    real(...)',
      '  }, envir = ns)',
      '  lockBinding("packageDescription", ns)',
      '})',
      'x <- 41',
    ].join('\n'));
    expect(await d.next()).toEqual({ type: 'result', id: 'a', interrupted: true, outputs: [], fromEnvironment: [] });
    // The session is still there, with what the chunk defined.
    d.run('b', 'x + 1');
    expect(await d.next()).toMatchObject({ type: 'result', id: 'b', outputs: [{ type: 'text', text: '[1] 42\n' }] });
    expect(d.exited()).toBe(false);
  }, 30_000);

  it('an interrupt that comes after a chunk has answered is not the next chunk’s (0136)', async () => {
    const d = driver();
    expect(await d.next()).toMatchObject({ type: 'ready' });
    d.run('a', 'x <- 41');
    expect(await d.next()).toMatchObject({ type: 'result', id: 'a' });
    d.proc.kill('SIGINT');
    await sleep(300);
    d.run('b', 'for (i in 1:2e6) x <- x + 0; x + 1');
    const b = await d.next();
    expect(b).toMatchObject({ type: 'result', id: 'b', outputs: [{ type: 'text', text: '[1] 42\n' }] });
    expect(b.interrupted).toBeUndefined();
    // One that comes while a chunk runs still stops it, and only it.
    d.run('c', 'Sys.sleep(30)');
    await sleep(500);
    d.proc.kill('SIGINT');
    expect(await d.next()).toEqual({ type: 'result', id: 'c', interrupted: true, outputs: [], fromEnvironment: [] });
    d.run('d', 'x');
    expect(await d.next()).toMatchObject({ type: 'result', id: 'd', outputs: [{ type: 'text', text: '[1] 41\n' }] });
  }, 30_000);

  it('install.packages() takes only the answer to its own asking (0136)', async () => {
    const d = driver();
    expect(await d.next()).toMatchObject({ type: 'ready' });
    d.run('a', 'install.packages("one")');
    const first = await d.next();
    expect(first).toMatchObject({ type: 'install', refs: ['one'] });
    d.send({ type: 'done', id: first.id, ok: true, message: 'Installed one.' });
    expect(await d.next()).toMatchObject({ type: 'result', id: 'a', outputs: [{ type: 'message', text: 'Installed one.\n' }] });
    d.run('b', 'install.packages("two"); cat("after")');
    const second = await d.next();
    expect(second).toMatchObject({ type: 'install', refs: ['two'] });
    expect(second.id).not.toBe(first.id);
    // The answer to an asking before it, come late (its chunk was interrupted, and the host went on installing).
    d.send({ type: 'done', id: first.id, ok: false, message: 'One could not be installed.' });
    d.send({ type: 'done', id: second.id, ok: true, message: 'Installed two.' });
    expect(await d.next()).toMatchObject({ type: 'result', id: 'b', outputs: [{ type: 'message', text: 'Installed two.\n' }, { type: 'text', text: 'after' }] });
  }, 30_000);
});
