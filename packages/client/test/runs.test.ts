// Chunks and their runs: the state the runner gives components to advise on (0320: whether code ran on the chunks
// above as they now read is the code component's), which run is which chunk's, and outputs from other devices.
import { describe, expect, it } from 'vitest';
import { hashText } from '@kuraa/kernel';
import type { RunRecord, RunSessionInfo, RunStep } from '@kuraa/session/model';
import { addChunkAdvisor, adviseChunk } from '../src/code.js';
import { ChunkRunner, describeRun, type Chunk } from '../src/runs.js';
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
    expect(runner.chunkState(c.pos)).toEqual({ chunk: { ...ref(c), engine: 'r' }, above: [ref(a), ref(edited)], outputAfter: [step(a), step(b)], session: [] });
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

  it('leaves chunks another engine runs out of it, and the session out where it is another engine’s', () => {
    const py = chunk(1, 'z = 1', null, 'python');
    const { runner } = setup([a, py, c]);
    expect(runner.chunkState(c.pos)?.above).toEqual([ref(a)]);
    runner.receive({ type: 'run-session', session: { ...session([step(a)]), engine: 'python' } });
    expect(runner.chunkState(c.pos)?.session).toBeNull();
  });

  it('asks the components for advice, the first to give some', () => {
    const { runner } = setup([a, b, c]);
    expect(runner.advice(c.pos)).toBeNull();
    const stops = [addChunkAdvisor(() => null), addChunkAdvisor((s) => ({ marker: { text: `${s.above.length} above`, title: '' } })), addChunkAdvisor(() => ({ marker: { text: 'later', title: '' } }))];
    expect(runner.advice(c.pos)?.marker?.text).toBe('2 above');
    for (const stop of stops) stop();
    expect(adviseChunk(runner.chunkState(c.pos)!)).toBeNull();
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

  it('says which device a run came from, and its day when not today', () => {
    const run = theirs('r', '2026-11-20T10:00:00.000Z');
    const label = describeRun(run, new Date('2026-11-22T12:00:00.000Z'));
    expect(label).toMatch(/^Bo · on bo-laptop · .*20.* · 1\.2 s$/);
    expect(describeRun({ ...run, device: undefined }, new Date(run.finishedAt!))).not.toContain(' on ');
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
