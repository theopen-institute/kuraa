// Chunks and their runs: the state the runner gives components to advise on (0320: whether code ran on the chunks
// above as they now read is the code component's), which run is which chunk's, and outputs from other devices.
import { describe, expect, it } from 'vitest';
import { hashText } from '@kuraa-writer/kernel';
import type { RunRecord, RunStep } from '@kuraa-writer/run-kit';
import type { RunSessionInfo } from '../src/api.js';
import { ChunkRunner, type Chunk } from '../src/runs.js';
import type { HostApi, RunInfo } from '../src/api.js';

const chunk = (index: number, code: string, label: string | null = null, engine = 'r'): Chunk =>
  ({ pos: index * 100, index, engine, label, header: engine, code, codeHash: hashText(code) });
const step = (c: Chunk, complete = true): RunStep => ({ label: c.label, index: c.index, codeHash: c.codeHash, complete });

describe('ChunkRunner', () => {
  const info: RunInfo = { enabled: true, engines: [{ id: 'r', label: 'R', handles: ['r'], packages: false }], allowInstalls: false, environment: null } as RunInfo;
  const user = () => ({ name: 'Ada', email: 'ada@example.org', color: '#123456' });

  function setup(chunks: Chunk[]) {
    const sent: string[] = [];
    let n = 0;
    const api = {
      run: async (req: { code: string; chunk: RunRecord['chunk'] }) => {
        sent.push(req.code);
        return record(`q${n++}`, req.chunk, 'queued');
      },
    } as unknown as HostApi;
    const runner = new ChunkRunner(api, 'doc.Rmd', info, user);
    runner.setChunks(chunks);
    return { runner, sent };
  }

  let clock = 0;
  const record = (id: string, ref: RunRecord['chunk'], state: RunRecord['state'], steps?: RunStep[]): RunRecord => ({
    id, path: 'doc.Rmd', chunk: ref, engine: 'r', state, outputs: [], by: { name: 'Ada', color: '#123456' },
    queuedAt: new Date(Date.UTC(2026, 0, 1, 0, 0, clock++)).toISOString(), finishedAt: null, ms: null,
    ...(steps ? { basis: { session: 's1', steps } } : {}),
  });
  const ref = (c: Chunk) => ({ label: c.label, index: c.index, codeHash: c.codeHash });
  const session = (steps: RunStep[]): RunSessionInfo => ({ path: 'doc.Rmd', engine: 'r', environment: 'podman', state: 'ready', message: null, id: 's1', steps });

  const a = chunk(0, 'x <- 1');
  const b = chunk(1, 'y <- x + 1');
  const c = chunk(2, 'print(y)');

  it('says what its output ran after, and the chunks above its engine runs as they now read', () => {
    const { runner } = setup([a, b, c]);
    runner.receive({ type: 'run', run: record('r1', ref(c), 'done', [step(a), step(b)]) });
    const edited = { ...b, code: 'y <- x + 2', codeHash: hashText('y <- x + 2') };
    runner.setChunks([a, edited, c]);
    expect(runner.chunkState(c.pos)).toMatchObject({ chunk: { ...ref(c), engine: 'r' }, above: [ref(a), ref(edited)], outputAfter: [step(a), step(b)], session: [] });
    // Its output has no keys (0840): nothing said from them; a session not started will start fresh.
    expect(runner.chunkState(c.pos)).toMatchObject({ output: null, state: { at: 'fresh', kept: [], keeps: false } });
    // Outputs from before outputs were tracked: nothing said of what they ran after.
    runner.receive({ type: 'run', run: record('r2', ref(edited), 'done') });
    expect(runner.chunkState(edited.pos)?.outputAfter).toBeNull();
  });

  it('says what the session will have run, runs queued counted, and runs the chunks above a component says to run first', async () => {
    const { runner, sent } = setup([a, b, c]);
    runner.receive({ type: 'run-session', session: session([step(a), step(b)]) });
    expect(runner.chunkState(c.pos)?.session).toEqual([step(a), step(b)]);
    const edited = { ...b, code: 'y <- x + 2', codeHash: hashText('y <- x + 2') };
    runner.setChunks([a, edited, c]);
    await runner.runFirst(c.pos, [1]);
    expect(sent).toEqual(['y <- x + 2']);
    // Queued runs count.
    expect(runner.chunkState(c.pos)?.session).toEqual([step(a), step(b), step(edited)]);
  });

  it('sends each whole chunk’s key and the one above it, and runs what is out of date from the state the session holds (0840)', async () => {
    const asked: RunRecord['chunk'][] = [];
    const api = { run: async (req: { code: string; chunk: RunRecord['chunk'] }) => (asked.push(req.chunk), record(`q${asked.length}`, req.chunk, 'queued')) } as unknown as HostApi;
    const runner = new ChunkRunner(api, 'doc.Rmd', info, user);
    runner.setChunks([a, b, c]);
    const keyOf = (x: Chunk) => runner.chunkState(x.pos)!.chunk.key!;
    await runner.run(a);
    await runner.run(b, 'y');
    expect(asked[0]).toMatchObject({ from: 'fresh', key: keyOf(a) });
    expect(asked[1]).toMatchObject({ partial: true });
    expect(asked[1]!.key).toBeUndefined();
    expect(runner.chunkState(c.pos)!.from).toBe(keyOf(b));
    // Chunk 1 up to date in a session that holds it: Run out of date runs chunks 2 and 3, from there.
    const done = { ...record('r1', { ...ref(a), from: 'fresh', key: keyOf(a) }, 'done'), basis: { session: 's1', steps: [step(a)], at: 'fresh' } };
    const other = new ChunkRunner(api, 'doc.Rmd', info, user);
    other.setChunks([a, b, c]);
    other.receive({ type: 'run', run: done });
    other.receive({ type: 'run-session', session: { ...session([step(a)]), at: keyOf(a), kept: [], keeps: false } });
    expect(other.outOfDate).toBe(2);
    asked.length = 0;
    await other.runOutOfDate();
    expect(asked.map((x) => x.index)).toEqual([1, 2]);
    expect(asked[0]).toMatchObject({ from: keyOf(a) });
  });

  it('leaves chunks another engine runs out of it, and the session out where it is another engine’s', () => {
    const py = chunk(1, 'z = 1', null, 'python');
    const { runner } = setup([a, py, c]);
    expect(runner.chunkState(c.pos)?.above).toMatchObject([ref(a)]);
    runner.receive({ type: 'run-session', session: { ...session([step(a)]), engine: 'python' } });
    expect(runner.chunkState(c.pos)?.session).toBeNull();
  });
});

describe('outputs from another device (0058)', () => {
  const info: RunInfo = { enabled: false, engines: [{ id: 'r', label: 'R', handles: ['r'], packages: false }], allowInstalls: false, environment: null } as RunInfo;
  const a = chunk(0, 'x <- 1', 'setup');
  const theirs = (id: string, queuedAt: string): RunRecord => ({
    id, path: 'doc.Rmd', chunk: { label: 'setup', index: 0, codeHash: a.codeHash }, engine: 'r', state: 'done', outputs: [{ type: 'text', text: '1' }],
    by: { name: 'Bo', color: '#33d' }, device: 'bo-laptop', queuedAt, finishedAt: queuedAt, ms: 1200,
  });

  it('shows the newest run of a chunk, whichever device it ran on, and drops runs cleared anywhere', () => {
    const runner = new ChunkRunner({} as HostApi, 'doc.Rmd', info, () => ({ name: 'Ada', email: '', color: '#d33' }));
    runner.setChunks([a]);
    runner.receive({ type: 'run', run: theirs('old', '2026-11-20T10:00:00.000Z') });
    runner.receive({ type: 'run', run: theirs('new', '2026-11-21T10:00:00.000Z') });
    expect(runner.state(a.pos).last?.id).toBe('new');
    runner.receive({ type: 'runs-removed', path: 'doc.Rmd', ids: ['new'] });
    expect(runner.state(a.pos).last?.id).toBe('old');
    runner.receive({ type: 'runs-removed', path: 'other.Rmd', ids: ['old'] });
    expect(runner.state(a.pos).last?.id).toBe('old');
  });

  it('shows another device’s run under way as such, but not as this device’s to stop, nor as a step of its session (0062)', () => {
    const runner = new ChunkRunner({} as HostApi, 'doc.Rmd', { ...info, enabled: true }, () => ({ name: 'Ada', email: '', color: '#d33' }));
    const next = chunk(1, 'y <- x', 'next');
    runner.setChunks([a, next]);
    const running = { ...theirs('r1', '2026-11-22T10:00:00.000Z'), state: 'running' as const, outputs: [], finishedAt: null, ms: null };
    runner.receive({ type: 'run', run: running });
    expect(runner.state(a.pos).pending).toMatchObject({ id: 'r1', device: 'bo-laptop' });
    expect(runner.busy).toBe(false);
    // Its session is another device's: this one's has still run nothing above.
    expect(runner.chunkState(next.pos)?.session).toEqual([]);
    // A run of this device's own, waiting, is the one shown as under way.
    runner.receive({ type: 'run', run: { ...running, id: 'mine', device: undefined, queuedAt: '2026-11-22T09:00:00.000Z', state: 'queued' } });
    expect(runner.state(a.pos).pending?.id).toBe('mine');
    expect(runner.busy).toBe(true);
  });
});

describe('which run is which chunk’s', () => {
  const info: RunInfo = { enabled: true, engines: [{ id: 'r', label: 'R', handles: ['r'], packages: false }], allowInstalls: false, environment: null } as RunInfo;
  const done = (id: string, c: Chunk, queuedAt: string): RunRecord => ({
    id, path: 'doc.Rmd', chunk: { label: c.label, index: c.index, codeHash: c.codeHash }, engine: 'r', state: 'done', outputs: [],
    by: { name: 'Ada', color: '#d33' }, queuedAt, finishedAt: queuedAt, ms: 1,
  });
  const runnerOf = (chunks: Chunk[]) => {
    const runner = new ChunkRunner({} as HostApi, 'doc.Rmd', info, () => ({ name: 'Ada', email: '', color: '#d33' }));
    runner.setChunks(chunks);
    return runner;
  };

  it('of two unlabelled chunks with the same code, each has its own run (0136)', () => {
    const first = chunk(0, 'summary(df)');
    const second = chunk(1, 'summary(df)');
    const runner = runnerOf([first, second]);
    runner.receive({ type: 'run', run: done('second', second, '2026-11-20T10:00:00.000Z') });
    expect(runner.state(first.pos).last).toBeNull();
    expect(runner.state(second.pos).last?.id).toBe('second');
    runner.receive({ type: 'run', run: done('first', first, '2026-11-20T11:00:00.000Z') });
    expect(runner.state(first.pos).last?.id).toBe('first');
    expect(runner.state(second.pos).last?.id).toBe('second');
  });

  it('an unlabelled chunk moved by one inserted above it keeps its output, by its code', () => {
    const moved = chunk(1, 'summary(df)');
    const runner = runnerOf([chunk(0, 'library(dplyr)'), moved]);
    runner.receive({ type: 'run', run: done('before', { ...moved, index: 0 }, '2026-11-20T10:00:00.000Z') });
    expect(runner.state(moved.pos).last?.id).toBe('before');
    expect(runner.state(0).last).toBeNull();
  });
});

describe('chunks another device runs for this one (0368)', () => {
  const user = () => ({ name: 'Bo', email: 'bo@example.org', color: '#33d' });
  const R = { id: 'r', label: 'R', handles: ['r'] };
  const podman = (available: boolean) => ({ id: 'podman', label: 'Podman', sandboxed: true, available, message: available ? '' : 'Podman is not running.' });
  const phone: RunInfo = { enabled: false, engines: [], allowInstalls: false, environment: null };
  const c = chunk(0, 'x <- 1');

  function runner(info: RunInfo, device?: string) {
    const api = {
      run: async (req: { chunk: RunRecord['chunk'] }) => ({
        id: 'q1', path: 'doc.Rmd', chunk: req.chunk, engine: 'r', state: 'queued', outputs: [], by: { name: 'Bo', color: '#33d' },
        queuedAt: new Date(0).toISOString(), finishedAt: null, ms: null, ...(device ? { device } : {}),
      }),
    } as unknown as HostApi;
    const r = new ChunkRunner(api, 'doc.Rmd', info, user);
    r.setChunks([c]);
    return r;
  }

  it('can be run on a device that runs no code, sent to the first online device that runs it', () => {
    const r = runner({ ...phone, runsFor: [{ device: 'laptop', online: false, engines: [R] }, { device: 'Mac mini', online: true, engines: [R] }] });
    expect(r.canRun('r')).toBe(true);
    expect(r.canRun('python')).toBe(false);
    expect(r.unavailable).toBeNull();
    expect(r.runsOn('r')).toEqual({ device: 'Mac mini', online: true });
    expect(r.engineLabel).toBe('R');
    expect(r.chunkState(c.pos)?.chunk.engine).toBe('r');
  });

  it('are run here where this device runs them now, else sent', () => {
    const runsFor = [{ device: 'Mac mini', online: true, engines: [R] }];
    expect(runner({ enabled: true, engines: [{ ...R, packages: true }], allowInstalls: false, environment: podman(true), runsFor }).runsOn('r')).toBeNull();
    expect(runner({ enabled: true, engines: [{ ...R, packages: true }], allowInstalls: false, environment: podman(false), runsFor }).runsOn('r')).toEqual({ device: 'Mac mini', online: true });
  });

  it('wait for a device that runs them while every one is away (step 5)', () => {
    const away = runner({ ...phone, runsFor: [{ device: 'Mac mini', online: false, engines: [R] }], elsewhere: 'Mac mini can run R; it was last online 3 hours ago.' });
    expect(away.canRun('r')).toBe(true);
    expect(away.runsOn('r')).toEqual({ device: 'Mac mini', online: false });
    expect(away.unavailable).toBeNull();
    // None at all: nothing to run, nothing to say.
    expect(runner(phone).canRun('r')).toBe(false);
    expect(runner(phone).unavailable).toBeNull();
  });

  it('cannot be run where code cannot run here and no device would run them, saying which could', () => {
    const stopped = runner({ enabled: true, engines: [{ ...R, packages: true }], allowInstalls: false, environment: podman(false), elsewhere: 'Mac mini can run R, and is online.' });
    expect(stopped.unavailable).toBe('Podman is not running. Mac mini can run R, and is online.');
    expect(stopped.runsOn('r')).toBeNull();
  });

  it('are this device’s to stop once it asked for them, though they run on another', async () => {
    const r = runner({ ...phone, runsFor: [{ device: 'Mac mini', online: true, engines: [R] }] }, 'Mac mini');
    await r.run(c);
    expect(r.busy).toBe(true);
    expect(r.askedHere('q1')).toBe(true);
    expect(r.state(c.pos).pending).toMatchObject({ id: 'q1', device: 'Mac mini' });
    // Another device's own run is not.
    const other = runner({ ...phone, runsFor: [{ device: 'Mac mini', online: true, engines: [R] }] });
    other.receive({ type: 'run', run: { id: 'o1', path: 'doc.Rmd', chunk: { label: null, index: 0, codeHash: c.codeHash }, engine: 'r', state: 'running', outputs: [], by: { name: 'Ada', color: '#d33' }, queuedAt: new Date(0).toISOString(), finishedAt: null, ms: null, device: 'Mac mini' } as RunRecord });
    expect(other.busy).toBe(false);
  });

  it('are this device’s to stop still once the page is loaded again, as its host says it asked for them', async () => {
    const queued = { id: 'q1', path: 'doc.Rmd', chunk: { label: null, index: 0, codeHash: c.codeHash }, engine: 'r', state: 'queued', outputs: [], by: { name: 'Bo', color: '#33d' }, queuedAt: new Date(0).toISOString(), finishedAt: null, ms: null, device: 'Mac mini' } as RunRecord;
    const theirs = { ...queued, id: 'o1', by: { name: 'Ada', color: '#d33' } } as RunRecord;
    const session = { path: 'doc.Rmd', engine: null, environment: null, state: 'none', message: null, id: null, steps: [] };
    const api = { runs: async () => ({ runs: [], pending: [queued, theirs], session, asked: ['q1'] }) } as unknown as HostApi;
    const r = new ChunkRunner(api, 'doc.Rmd', { ...phone, runsFor: [{ device: 'Mac mini', online: true, engines: [R] }] }, user);
    r.setChunks([c]);
    await r.load();
    expect(r.askedHere('q1')).toBe(true);
    expect(r.askedHere('o1')).toBe(false);
    expect(r.busy).toBe(true);
    expect(r.state(c.pos).pending).toMatchObject({ id: 'q1' });
  });

  it('are drawn as this device’s to stop when the run’s broadcast came before the answer to asking', async () => {
    let answer: (record: RunRecord) => void = () => undefined;
    const api = { run: () => new Promise<RunRecord>((res) => (answer = res)) } as unknown as HostApi;
    const r = new ChunkRunner(api, 'doc.Rmd', { ...phone, runsFor: [{ device: 'Mac mini', online: true, engines: [R] }] }, user);
    r.setChunks([c]);
    const queued = { id: 'q1', path: 'doc.Rmd', chunk: { label: null, index: 0, codeHash: c.codeHash }, engine: 'r', state: 'queued', outputs: [], by: { name: 'Bo', color: '#33d' }, queuedAt: new Date(0).toISOString(), finishedAt: null, ms: null, device: 'Mac mini' } as RunRecord;
    const asking = r.run(c);
    // Its broadcast first: drawn as Mac mini's own run, Run offered.
    r.receive({ type: 'run', run: queued });
    expect(r.askedHere('q1')).toBe(false);
    let drawn = 0;
    r.subscribe(() => drawn++);
    drawn = 0;
    // Then the answer: this device's, and drawn again so, with Stop.
    answer(queued);
    await asking;
    expect(r.askedHere('q1')).toBe(true);
    expect(r.busy).toBe(true);
    expect(drawn).toBeGreaterThan(0);
  });
});
