// Running code on the host, as the review of 0136 found it: what a session may
// see, how many there are, what code leaves behind, and which output is which
// chunk's. With an engine and an environment that start no process.
import { afterEach, describe, expect, it } from 'vitest';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { MadeFrom, RunRecord } from '@kuraa-writer/run-kit';
import { runsSaid, type RunsMessage, type RunSessionInfo } from '../src/run-messages.js';
import type { Engine, EngineContext, EngineSession, Environment, SandboxProcess } from '@kuraa-writer/run-kit';
import { PassThrough } from 'node:stream';
import { Runner } from '../src/runner.js';
import { hiddenOnDisk, type RunOptions } from '../src/run-environment.js';

interface Opened { ctx: EngineContext; stopped: boolean; ran: string[] }

const roots: string[] = [];
const runners: Runner[] = [];

afterEach(async () => {
  for (const r of runners.splice(0)) await r.close();
  for (const d of roots.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** A runner with one engine, whose sessions answer with the code they were given. */
function setup(o: {
  hidden?: (path: string) => Promise<string[]>;
  options?: Partial<RunOptions>;
  reply?: (code: string) => Promise<void | 'interrupted'>;
  /** Told when a session is asked to interrupt what it runs. */
  interrupt?: () => void;
  /** How each session starts: its `ready` (rejected, as a process that could not start: the session ends with why). */
  ready?: () => Promise<string>;
  /** Told of each run as it reaches its session, with a way to end that session as a process that dies would. */
  running?: (code: string, end: (why: string) => void) => void;
  madeFrom?: (path: string) => Promise<MadeFrom>;
  settleMs?: number;
  overrunGraceMs?: number;
  /**
   * Each session starts a process through the environment (one that never ends), shown the workspace afresh before
   * each run by this (SandboxProcess.refresh), or not at all where it is null.
   */
  process?: { refresh: (() => Promise<boolean>) | null };
  /** The environment's namesKeptMs. */
  namesKeptMs?: number;
  changedSince?: (since: number, except: string) => boolean;
} = {}) {
  const opened: Opened[] = [];
  const engine: Engine = {
    id: 'fake', label: 'Fake', handles: ['fake'],
    open(ctx) {
      const s: Opened = { ctx, stopped: false, ran: [] };
      opened.push(s);
      let end!: (why: string) => void;
      const ended = new Promise<string>((r) => (end = r));
      const started = o.process ? ctx.environment.start({ name: 'fake', workspace: ctx.workspace, scratch: ctx.workspace, files: ctx.files, policy: ctx.policy, command: () => ({ argv: ['fake'], cwd: '/' }), log: () => undefined, status: () => undefined }, undefined) : null;
      const ready = (o.ready ? o.ready() : Promise.resolve('fake 1')).then(async (v) => (await started, v));
      ready.catch((e: Error) => end(e.message));
      const session: EngineSession = {
        ready,
        ended,
        run: async (req) => {
          s.ran.push(req.code);
          o.running?.(req.code, end);
          const said = await o.reply?.(req.code);
          return { outputs: [{ type: 'text', text: req.code }], interrupted: said === 'interrupted' };
        },
        interrupt: () => o.interrupt?.(),
        stop: async () => void (s.stopped = true),
      };
      return session;
    },
  };
  const process = (): SandboxProcess => ({
    stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough(), view: null!, interrupt: () => undefined, kill: () => undefined,
    exited: new Promise(() => undefined), ...(o.process?.refresh ? { refresh: o.process.refresh } : {}),
  });
  const environment: Environment = { id: 'here', label: 'here', sandboxed: true, ...(o.namesKeptMs ? { namesKeptMs: o.namesKeptMs } : {}), check: async () => ({ available: true, message: '' }), start: async () => process() };
  const root = mkdtempSync(join(tmpdir(), 'kuraa-running-'));
  roots.push(root);
  const messages: RunsMessage[] = [];
  const runner = new Runner({
    root, stateDir: join(root, '.state'),
    providers: { engines: new Map([['fake', engine]]), environments: new Map([['here', environment]]), tools: new Map(), renderers: new Map(), featureOf: new Map() },
    options: { engines: ['fake'], ...o.options },
    broadcast: (_path, m) => messages.push(...runsSaid([m])), broadcastAll: () => undefined, commit: async () => undefined, write: async () => undefined, log: () => undefined,
    hidden: o.hidden, madeFrom: o.madeFrom, settleMs: o.settleMs, overrunGraceMs: o.overrunGraceMs, changedSince: o.changedSince,
  });
  runners.push(runner);
  const by = { name: 'Ada', email: '', color: '#000' };
  const run = (code: string, c: { path?: string; index?: number; label?: string | null } = {}) =>
    runner.run(c.path ?? 'doc.Rmd', { engine, code, header: 'fake', chunk: { label: c.label ?? null, index: c.index ?? 0, codeHash: code }, by });
  const finished = async (record: RunRecord) => {
    for (let i = 0; i < 300 && (record.state === 'queued' || record.state === 'running'); i++) await new Promise((r) => setTimeout(r, 10));
    return record;
  };
  return { runner, run, finished, opened, messages, root, engine };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(cond: () => boolean | Promise<boolean>, ms = 3000): Promise<void> {
  for (const end = Date.now() + ms; Date.now() < end;) {
    if (await cond()) return;
    await sleep(10);
  }
  throw new Error('Timed out waiting');
}

describe('scratch', () => {
  // Windows has no such modes, and root reads everything.
  it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)('that code left closed to everyone is still emptied for the next session (0136)', async () => {
    const t = setup();
    expect((await t.finished(t.run('a'))).state).toBe('done');
    const scratch = t.opened[0]!.ctx.scratch;
    // dir.create("/scratch/a/b"); Sys.chmod("/scratch/a", "000")
    mkdirSync(join(scratch, 'a', 'b'), { recursive: true });
    chmodSync(join(scratch, 'a'), 0o000);
    await t.runner.restart('doc.Rmd');
    const again = await t.finished(t.run('b'));
    // For the test's own clearing up, had it stayed.
    if (existsSync(join(scratch, 'a'))) chmodSync(join(scratch, 'a'), 0o700);
    expect(again).toMatchObject({ state: 'done', outputs: [{ type: 'text', text: 'b' }] });
    expect(readdirSync(t.opened[1]!.ctx.scratch)).toEqual([]);
  });
});

describe('the latest run of each chunk', () => {
  it('is kept for each of two chunks with the same code (0136)', async () => {
    const t = setup();
    await t.finished(t.run('summary(df)', { index: 0 }));
    await t.finished(t.run('summary(df)', { index: 1 }));
    await t.finished(t.run('summary(df)', { index: 2, label: 'named' }));
    await t.finished(t.run('summary(df)', { index: 3, label: 'other' }));
    const kept = async () => (await t.runner.outputs('doc.Rmd')).map((r) => [r.chunk.label, r.chunk.index]);
    await until(async () => (await kept()).some(([label]) => label === 'other'));
    expect(await kept()).toEqual([[null, 0], [null, 1], ['named', 2], ['other', 3]]);
    // Run again, a chunk's run replaces its own: by label wherever it now is, by place without one.
    await t.finished(t.run('summary(df)', { index: 1 }));
    await t.finished(t.run('summary(df)', { index: 5, label: 'named' }));
    await until(async () => (await kept()).some(([, index]) => index === 5));
    expect(await kept()).toEqual([[null, 0], ['other', 3], [null, 1], ['named', 5]]);
  });

  it('replaces by its code the run of a chunk that has since been given a label, or lost it', async () => {
    const t = setup();
    await t.finished(t.run('x <- 1', { index: 0 }));
    await t.finished(t.run('x <- 1', { index: 0, label: 'setup' }));
    const kept = async () => (await t.runner.outputs('doc.Rmd')).map((r) => r.chunk.label);
    await until(async () => (await kept()).includes('setup'));
    expect(await kept()).toEqual(['setup']);
  });
});

describe('a session', () => {
  it('dropped while what it may not see is asked never opens (0136)', async () => {
    let asked!: () => void;
    const asking = new Promise<void>((r) => (asked = r));
    let answer!: (hide: string[]) => void;
    const t = setup({ hidden: () => { asked(); return new Promise((r) => (answer = r)); } });
    const record = t.run('a');
    await asking;
    await t.runner.restart('doc.Rmd');
    answer([]);
    await sleep(30);
    expect((await t.finished(record)).state).toBe('cancelled');
    expect(t.opened).toHaveLength(0);
  });

  it('takes the id the device that asked gave it, where it is a run id and new here (0368)', async () => {
    const t = setup({ reply: () => new Promise(() => undefined) });
    const by = { name: 'Bo', email: '', color: '#33d' };
    const ask = (id: string) => t.runner.run('doc.Rmd', { engine: t.engine, code: 'x', header: 'fake', chunk: { label: null, index: 0, codeHash: 'x' }, by, id }).id;
    expect(ask('m1-abcdef')).toBe('m1-abcdef');
    // Taken already, or not an id: one of its own.
    expect(ask('m1-abcdef')).not.toBe('m1-abcdef');
    expect(ask('../../etc')).toMatch(/^[0-9a-z]+-[0-9a-f]{6}$/);
  });

  it('is started afresh when what it may not see has changed since it opened, the run saying so (0136)', async () => {
    let hidden = ['private/pay.csv'];
    const t = setup({ hidden: async () => hidden });
    mkdirSync(join(t.root, 'private'));
    writeFileSync(join(t.root, 'private', 'pay.csv'), '1');
    writeFileSync(join(t.root, 'open.csv'), '1');
    writeFileSync(join(t.root, 'review.csv'), '1');
    const hide = (i: number) => t.opened[i]!.ctx.policy.hide;
    expect((await t.finished(t.run('a'))).outputs).toEqual([{ type: 'text', text: 'a' }]);
    expect(hide(0)).toEqual(['.git', 'private']);
    // Nothing changed: the same session.
    await t.finished(t.run('b', { index: 1 }));
    expect(t.opened).toHaveLength(1);
    // A file moved to a space fewer people read (or a reader added to the document, to the same end).
    hidden = ['private/pay.csv', 'review.csv'];
    const after = await t.finished(t.run('c', { index: 2 }));
    expect(t.opened).toHaveLength(2);
    expect(t.opened[0]!.stopped).toBe(true);
    expect(hide(1)).toEqual(['.git', 'private', 'review.csv']);
    expect(after.state).toBe('done');
    expect(after.outputs).toEqual([{ type: 'note', text: 'Started afresh for this run: which files this document’s code may read has changed. Nothing run before it is defined now.' }, { type: 'text', text: 'c' }]);
    expect(after.basis!.steps).toEqual([]);
    // A hidden file that reaches this device's disk only now is hidden from then on.
    hidden = ['private/pay.csv', 'review.csv', 'later.csv'];
    await t.finished(t.run('d', { index: 3 }));
    expect(t.opened).toHaveLength(2);
    writeFileSync(join(t.root, 'later.csv'), '1');
    await t.finished(t.run('e', { index: 4 }));
    expect(t.opened).toHaveLength(3);
    expect(hide(2)).toEqual(['.git', 'later.csv', 'private', 'review.csv']);
  });

  /** A hidden file saved as the app saves: a new file renamed over it. */
  const save = (root: string, name: string) => {
    writeFileSync(join(root, `${name}.tmp`), '2');
    renameSync(join(root, `${name}.tmp`), join(root, name));
  };

  it('is started afresh when a file it may not see is saved, where nothing shows it the workspace afresh (0137)', async () => {
    const t = setup({ hidden: async () => ['pay.csv'], process: { refresh: null } });
    writeFileSync(join(t.root, 'pay.csv'), '1');
    writeFileSync(join(t.root, 'open.csv'), '1');
    await t.finished(t.run('a'));
    await t.finished(t.run('b', { index: 1 }));
    expect(t.opened).toHaveLength(1);
    save(t.root, 'pay.csv');
    const after = await t.finished(t.run('c', { index: 2 }));
    expect(t.opened).toHaveLength(2);
    expect(after.outputs[0]).toEqual({ type: 'note', text: 'Started afresh for this run: a file this document’s code may not read was saved. Nothing run before it is defined now.' });
  });

  it('is shown the workspace afresh before each run where its environment can, and started afresh where it cannot (0137)', async () => {
    let refreshes = 0;
    let can = true;
    const t = setup({ hidden: async () => ['pay.csv'], process: { refresh: async () => (refreshes++, can) } });
    writeFileSync(join(t.root, 'pay.csv'), '1');
    writeFileSync(join(t.root, 'open.csv'), '1');
    await t.finished(t.run('a'));
    await t.finished(t.run('b', { index: 1 }));
    expect(refreshes).toBe(1);
    // A hidden file saved: not in what the session is shown, then or now, so the same session.
    save(t.root, 'pay.csv');
    const kept = await t.finished(t.run('c', { index: 2 }));
    expect(t.opened).toHaveLength(1);
    expect(kept.outputs).toEqual([{ type: 'text', text: 'c' }]);
    expect(refreshes).toBe(2);
    // A folder added beside it: only a new process can show it.
    can = false;
    const after = await t.finished(t.run('d', { index: 3 }));
    expect(t.opened).toHaveLength(2);
    expect(t.opened[0]!.stopped).toBe(true);
    expect(after.outputs[0]).toEqual({ type: 'note', text: 'Started afresh for this run: a folder was added or taken away beside a file this document’s code may not read. Nothing run before it is defined now.' });
  });
});

describe('a file saved just after a run', () => {
  // Podman's machine on a Mac keeps a name its code looked up 5 s; a file replaced on the disk meanwhile is "not
  // found" there until then (namesKeptMs).
  const KEPT = 1500;

  /** When each run reached its session, after the first had ended. */
  async function twoRuns(o: { namesKeptMs?: number; changed: boolean; pause?: number }) {
    const asked: [number, string][] = [];
    const reached: number[] = [];
    const t = setup({
      ...(o.namesKeptMs ? { namesKeptMs: o.namesKeptMs } : {}),
      changedSince: (since, except) => (asked.push([since, except]), o.changed),
      running: () => void reached.push(Date.now()),
    });
    await t.finished(t.run('a'));
    const ended = Date.now();
    if (o.pause) await sleep(o.pause);
    const b = await t.finished(t.run('b', { index: 1 }));
    expect(b.state).toBe('done');
    return { asked, ended, waited: reached[1]! - ended };
  }

  it('waits for the names its session keeps, where a file other than its document was heard after the last run', async () => {
    const r = await twoRuns({ namesKeptMs: KEPT, changed: true });
    expect(r.waited).toBeGreaterThanOrEqual(KEPT - 200);
    // Asked of what was heard from a little after the run ended (not what its own code wrote), but its document.
    expect(r.asked).toHaveLength(1);
    expect(r.asked[0]![0]).toBeGreaterThan(r.ended - 100);
    expect(r.asked[0]![1]).toBe('doc.Rmd');
  });

  it('does not wait where nothing was heard, past the names kept, or where its environment keeps none', async () => {
    expect((await twoRuns({ namesKeptMs: KEPT, changed: false })).waited).toBeLessThan(KEPT - 500);
    const later = await twoRuns({ namesKeptMs: 300, changed: true, pause: 400 });
    expect(later.asked).toEqual([]);
    const none = await twoRuns({ changed: true });
    expect(none.asked).toEqual([]);
    expect(none.waited).toBeLessThan(KEPT - 500);
  });
});

describe('packages used from the environment', () => {
  it('are passed on to be recorded once each, however many a process names (0136)', async () => {
    const recorded: string[] = [];
    const t = setup();
    t.engine.packages = {
      list: async () => [], install: async () => ({ ok: true, message: '', log: '', restart: false }),
      remove: async () => ({ ok: true, message: '', log: '', restart: false }), restore: async () => null,
      recordUsed: async (_ctx, packages) => void recorded.push(...packages.map((p) => p.name)),
    };
    await t.finished(t.run('a'));
    const say = (names: string[]) => t.opened[0]!.ctx.usedFromEnvironment(names.map((name) => ({ name, version: '1.0' })));
    say(['ggplot2', 'dplyr']);
    say(['ggplot2']);
    await until(() => recorded.length === 2);
    // A process naming packages without end: what is remembered of them has an end, and the first are asked again.
    for (let i = 0; i < 12; i++) say(Array.from({ length: 1000 }, (_, j) => `p${i}x${j}`));
    await until(() => recorded.length === 12_002);
    say(['ggplot2', 'p11x999']);
    await until(() => recorded.length === 12_003);
    expect(recorded.at(-1)).toBe('ggplot2');
  });
});

describe('sessions at once', () => {
  it('are at most so many: the one longest unused makes room, and when all are busy the run says so (0136)', async () => {
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    const t = setup({ options: { maxSessions: 2 }, reply: (code) => (code === 'hold' ? held : Promise.resolve()) });
    await t.finished(t.run('1', { path: 'a.Rmd' }));
    await t.finished(t.run('1', { path: 'b.Rmd' }));
    await t.finished(t.run('2', { path: 'a.Rmd' }));
    // A third document: b's session, the one longest unused, is stopped for it.
    expect((await t.finished(t.run('1', { path: 'c.Rmd' }))).state).toBe('done');
    expect(t.opened.map((s) => s.stopped)).toEqual([false, true, false]);
    expect(t.messages.filter((m) => m.type === 'run-session' && m.session.state === 'stopped').map((m) => (m as { session: RunSessionInfo }).session)).toEqual([
      expect.objectContaining({ path: 'b.Rmd', message: 'Stopped to make room for another document. The next run starts afresh.', steps: [] }),
    ]);
    expect(t.runner.session('b.Rmd').state).toBe('none');
    expect(t.runner.session('a.Rmd').state).toBe('ready');
    // Both busy: a run for another document is refused, and they go on.
    const a = t.run('hold', { path: 'a.Rmd' });
    const c = t.run('hold', { path: 'c.Rmd' });
    await sleep(30);
    const refused = await t.finished(t.run('1', { path: 'd.Rmd' }));
    expect(refused).toMatchObject({ state: 'failed', outputs: [{ type: 'error', text: 'This host is running code for 2 documents, its limit. Try again when one finishes.' }] });
    expect(t.opened).toHaveLength(3);
    // It ran nothing: it is not kept as the chunk's output.
    await sleep(30);
    expect(await t.runner.outputs('d.Rmd')).toEqual([]);
    release();
    expect((await t.finished(a)).state).toBe('done');
    expect((await t.finished(c)).state).toBe('done');
    // A document that has a session runs in it, however many there are.
    expect((await t.finished(t.run('3', { path: 'a.Rmd' }))).state).toBe('done');
    expect(t.opened).toHaveLength(3);
  });
});

describe('what is hidden from code', () => {
  it('is only what is on this disk, and a folder whole where everything in it is hidden (0136)', async () => {
    const root = mkdtempSync(join(tmpdir(), 'kuraa-hidden-'));
    roots.push(root);
    for (const d of ['private/deep', 'mixed/inner', 'empty']) mkdirSync(join(root, d), { recursive: true });
    for (const f of ['private/a.csv', 'private/deep/b.csv', 'mixed/c.csv', 'mixed/open.csv', 'mixed/inner/d.csv', 'top.csv']) writeFileSync(join(root, f), '1');
    expect(await hiddenOnDisk(root, ['private/a.csv', 'private/deep/b.csv', 'mixed/c.csv', 'mixed/inner/d.csv', 'top.csv', 'gone/x.csv', 'private/gone.csv']))
      .toEqual(['mixed/c.csv', 'mixed/inner', 'private', 'top.csv']);
    // A link in a folder is something not hidden: the folder is not hidden whole.
    symlinkSync(join(root, 'top.csv'), join(root, 'mixed', 'inner', 'link'));
    expect(await hiddenOnDisk(root, ['mixed/inner/d.csv'])).toEqual(['mixed/inner/d.csv']);
    expect(await hiddenOnDisk(root, [])).toEqual([]);
  });

  it('starts a session afresh where a file it hides was replaced on disk, as a save does (0137)', async () => {
    const t = setup({ hidden: async () => ['pay.csv'] });
    writeFileSync(join(t.root, 'pay.csv'), 'a');
    expect((await t.finished(t.run('first'))).state).toBe('done');
    // Written where it is (the same file): what hides it still covers it, so the session goes on.
    writeFileSync(join(t.root, 'pay.csv'), 'b');
    expect((await t.finished(t.run('second'))).outputs).toEqual([{ type: 'text', text: 'second' }]);
    expect(t.opened).toHaveLength(1);
    // Saved as the app saves: a new file renamed over it. What hid the old one no longer covers it: a fresh session.
    writeFileSync(join(t.root, 'pay.csv.new'), 'c');
    renameSync(join(t.root, 'pay.csv.new'), join(t.root, 'pay.csv'));
    const third = await t.finished(t.run('third'));
    expect(t.opened).toHaveLength(2);
    expect(t.opened[0]!.stopped).toBe(true);
    expect(third.outputs[0]).toMatchObject({ type: 'note', text: expect.stringContaining('Started afresh') });
  });
});

describe('what an engine is given to start with', () => {
  it('says whether people may install here, and when the host closes (0136)', async () => {
    const off = setup();
    await off.finished(off.run('a'));
    expect(off.opened[0]!.ctx.allowInstalls).toBe(false);
    const on = setup({ options: { allowInstalls: true } });
    await on.finished(on.run('a'));
    const { ctx } = on.opened[0]!;
    expect(ctx.allowInstalls).toBe(true);
    // What an environment is still starting for it (an image being built) is told as the host closes.
    expect(ctx.signal?.aborted).toBe(false);
    await on.runner.close();
    expect(ctx.signal?.aborted).toBe(true);
  });
});

describe('a session that cannot start', () => {
  it('fails the runs queued for it with why, starting it no more, and leaves each chunk its last output (0136)', async () => {
    let failing = false;
    const t = setup({ ready: () => (failing ? Promise.reject(new Error('The image could not be built.')) : Promise.resolve('fake 1')) });
    for (const index of [0, 1, 2]) await t.finished(t.run(`ok ${index}`, { index }));
    await t.runner.restart('doc.Rmd');
    failing = true;
    // Run all: the first finds the session cannot start, and the rest are failed with it.
    const runs = [0, 1, 2].map((index) => t.run(`again ${index}`, { index }));
    for (const r of runs) await t.finished(r);
    expect(runs.map((r) => [r.state, r.outputs])).toEqual([0, 1, 2].map(() => ['failed', [{ type: 'error', text: 'The image could not be built.' }]]));
    expect(t.opened).toHaveLength(2);
    // What each chunk last made stays its output, and so what other devices are given: each kept by now, and a moment
    // left for a failed run to write over one, were it to.
    await until(async () => (await t.runner.outputs('doc.Rmd')).length === 3);
    await sleep(30);
    expect((await t.runner.outputs('doc.Rmd')).map((r) => r.outputs)).toEqual([0, 1, 2].map((i) => [{ type: 'text', text: `ok ${i}` }]));
    // Asked again, it is tried again.
    failing = false;
    expect((await t.finished(t.run('later'))).state).toBe('done');
  });
});

describe('an interrupt', () => {
  it('as a run starts, while what it reads is asked, is not lost: the run never reaches its session (0136)', async () => {
    let asked!: () => void;
    const asking = new Promise<void>((r) => (asked = r));
    let answer!: (made: MadeFrom) => void;
    const t = setup({ madeFrom: () => { asked(); return new Promise((r) => (answer = r)); } });
    const record = t.run('a');
    await asking;
    t.runner.interrupt('doc.Rmd');
    answer({} as MadeFrom);
    expect((await t.finished(record)).state).toBe('cancelled');
    expect(t.opened[0]!.ran).toEqual([]);
  });
});

describe('a run its engine never finishes', () => {
  const hang = (code: string) => (code === 'hang' ? new Promise<void>(() => undefined) : Promise.resolve());
  const gaveUp = { state: 'failed', outputs: [{ type: 'error', text: 'Its session stopped, and the engine never said how this run ended.' }] };

  it('is given up a while after its session is stopped, and the document runs again (0136)', async () => {
    const t = setup({ settleMs: 50, reply: hang });
    const hung = t.run('hang');
    await until(() => !!t.opened[0]?.ran.includes('hang'));
    await t.runner.restart('doc.Rmd');
    expect(await t.finished(hung)).toMatchObject(gaveUp);
    expect((await t.finished(t.run('next'))).state).toBe('done');
  });

  it('is given up a while after its session has ended by itself (0136)', async () => {
    const t = setup({ settleMs: 50, reply: hang, running: (code, end) => void (code === 'hang' && setTimeout(() => end('It crashed.'), 10)) });
    expect(await t.finished(t.run('hang'))).toMatchObject(gaveUp);
    expect((await t.finished(t.run('next'))).state).toBe('done');
    expect(t.opened).toHaveLength(2);
  });
});

describe('the longest a run may take (0137, 0368)', () => {
  /** A run that listens: it ends, interrupted, when its session is asked to interrupt it. */
  const listening = () => {
    let stop!: () => void;
    const interrupted = new Promise<'interrupted'>((r) => (stop = () => r('interrupted')));
    return { reply: () => interrupted, interrupt: () => stop() };
  };

  it('ends a run past it, saying so, and keeps a session that listened', async () => {
    const l = listening();
    const t = setup({ options: { maxRunMs: 150 }, reply: l.reply, interrupt: l.interrupt });
    const r = await t.finished(t.run('forever'));
    expect(r.state).toBe('failed');
    expect(r.outputs.at(-1)).toEqual({ type: 'error', text: 'Stopped after a second, the longest a run may take here.' });
    expect(t.opened[0]!.stopped).toBe(false);
  });

  it('stops the session of a run that does not listen, and the next starts afresh', async () => {
    let first = true;
    const t = setup({ options: { maxRunMs: 150 }, overrunGraceMs: 100, settleMs: 100, reply: async () => (first ? ((first = false), await new Promise<void>(() => undefined)) : undefined) });
    const r = await t.finished(t.run('deaf'));
    expect(r.state).toBe('failed');
    expect(r.outputs.some((o) => o.type === 'error' && o.text.startsWith('Stopped after'))).toBe(true);
    expect(t.opened[0]!.stopped).toBe(true);
    expect((await t.finished(t.run('next'))).state).toBe('done');
    expect(t.opened).toHaveLength(2);
  });

  it('is the host’s, a workspace asking for less, and for more only where the host allows it', async () => {
    const slow = () => new Promise<void>((r) => setTimeout(r, 400));
    const ask = (root: string, minutes: number) => {
      mkdirSync(join(root, '.kuraa'), { recursive: true });
      writeFileSync(join(root, '.kuraa', 'run.json'), JSON.stringify({ longestRun: minutes }));
    };
    // Less: taken.
    const less = setup({ options: { maxRunMs: 60_000 }, reply: slow });
    ask(less.root, 0.002);
    expect((await less.finished(less.run('a'))).state).toBe('failed');
    // More, where the host does not allow it: the host's.
    const more = setup({ options: { maxRunMs: 150 }, reply: slow });
    ask(more.root, 10);
    expect((await more.finished(more.run('b'))).state).toBe('failed');
    // More, where it does.
    const allowed = setup({ options: { maxRunMs: 150, allowLongerRuns: true }, reply: slow });
    ask(allowed.root, 10);
    expect((await allowed.finished(allowed.run('c'))).state).toBe('done');
    // None at all (0): as long as it takes.
    const none = setup({ options: { maxRunMs: 0 }, reply: slow });
    expect((await none.finished(none.run('d'))).state).toBe('done');
    expect(none.runner.allows.longestRun).toBeNull();
    expect(less.runner.allows.longestRun).toBe(60_000);
  });
});
