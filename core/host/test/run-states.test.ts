// A session's state named by the chunks' keys, and kept (0842): which state the host says its session holds as runs
// come, in order or not, and how it starts a run from a state its engine keeps. With an engine that starts no process,
// whose session is the list of codes it ran, and keeps copies of it.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FRESH_STATE, type ChunkRef, type Engine, type EngineSession, type Environment, type RunRecord, type RunRequest } from '@kuraa-writer/run-kit';
import { Runner } from '../src/runner.js';

const roots: string[] = [];
const runners: Runner[] = [];

afterEach(async () => {
  for (const r of runners.splice(0)) await r.close();
  for (const d of roots.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** A key as pages make them: 16 hex digits. */
const key = (n: number) => n.toString(16).padStart(16, '0');

function setup(o: { keeps: boolean }) {
  const asked: RunRequest[] = [];
  const engine: Engine = {
    id: 'fake', label: 'Fake', handles: ['fake'],
    open() {
      let state: string[] = [];
      const kept = new Map<string, string[]>();
      let stop: () => void = () => undefined;
      const session: EngineSession = {
        ready: Promise.resolve('fake 1'),
        ended: new Promise(() => undefined),
        run: async (req) => {
          asked.push(req);
          let restored: boolean | undefined;
          if (req.restore !== undefined) {
            const back = req.restore === FRESH_STATE ? [] : kept.get(req.restore);
            restored = !!back;
            if (back) state = [...back];
          }
          if (req.code === 'fail') return { outputs: [{ type: 'error', text: 'failed' }], interrupted: false, ...(o.keeps ? { kept: [...kept.keys()] } : {}) };
          // One that runs until it is interrupted.
          if (req.code === 'wait') return new Promise((r) => (stop = () => r({ outputs: [{ type: 'text', text: 'so far' }], interrupted: true })));
          state.push(req.code);
          if (req.keep !== undefined) kept.set(req.keep, [...state]);
          return { outputs: [{ type: 'text', text: state.join(',') }], interrupted: false, ...(restored !== undefined ? { restored } : {}), ...(o.keeps ? { kept: [...kept.keys()] } : {}) };
        },
        interrupt: () => stop(),
        stop: async () => undefined,
        ...(o.keeps ? { keeps: () => true } : {}),
      };
      return session;
    },
  };
  const environment: Environment = { id: 'here', label: 'here', sandboxed: true, check: async () => ({ available: true, message: '' }), start: async () => { throw new Error('no process'); } };
  const root = mkdtempSync(join(tmpdir(), 'kuraa-run-states-'));
  roots.push(root);
  const runner = new Runner({
    root, stateDir: join(root, '.state'),
    providers: { engines: new Map([['fake', engine]]), environments: new Map([['here', environment]]), tools: new Map(), renderers: new Map(), featureOf: new Map() },
    options: { engines: ['fake'] },
    broadcast: () => undefined, broadcastAll: () => undefined, commit: async () => undefined, write: async () => undefined, log: () => undefined,
  });
  runners.push(runner);
  const by = { name: 'Ada', email: '', color: '#000' };
  /** Run chunk `n` (its code `c<n>`, its key key(n) after key(n - 1); the first after a fresh session's). */
  const run = async (n: number, more: { code?: string; partial?: boolean; from?: string } = {}): Promise<RunRecord> => {
    const chunk: ChunkRef = { label: null, index: n - 1, codeHash: `c${n}`, ...(more.partial ? { partial: true } : { key: key(n), from: more.from ?? (n === 1 ? FRESH_STATE : key(n - 1)) }) };
    const record = runner.run('doc.Rmd', { engine, code: more.code ?? `c${n}`, header: 'fake', chunk, by });
    for (let i = 0; i < 300 && (record.state === 'queued' || record.state === 'running'); i++) await new Promise((r) => setTimeout(r, 10));
    return record;
  };
  const text = (r: RunRecord) => (r.outputs[0] as { text: string }).text;
  return { runner, engine, run, asked, text, at: () => runner.session('doc.Rmd').at };
}

describe('the state a session holds (0842)', () => {
  it('is the key of the last chunk run in full on the state above it, in order', async () => {
    const t = setup({ keeps: false });
    await t.run(1);
    expect(t.at()).toBe(key(1));
    const second = await t.run(2);
    expect(second.basis!.at).toBe(key(1));
    expect(t.at()).toBe(key(2));
  });

  it('is none once a chunk ran on another, or failed, and outputs made then say what their session held', async () => {
    const t = setup({ keeps: false });
    await t.run(1);
    await t.run(2);
    // Chunk 1 again, after chunk 2: what it makes now no reading of the document makes.
    const again = await t.run(1);
    expect(again.basis!.at).toBe(key(2));
    expect(t.at()).toBeNull();
    const after = await t.run(2);
    expect(after.basis!.at).toBeNull();
    expect(t.at()).toBeNull();
    // A fresh session holds the fresh state; one that failed, none.
    await t.runner.restart('doc.Rmd');
    await t.run(1);
    expect(t.at()).toBe(key(1));
    await t.run(2, { code: 'fail' });
    expect(t.at()).toBeNull();
  });

  it('is left as it was by a line run by hand', async () => {
    const t = setup({ keeps: false });
    await t.run(1);
    await t.run(2, { partial: true });
    expect(t.at()).toBe(key(1));
  });
});

describe('a run its asker no longer wants (1000 A11)', () => {
  it('is stopped alone, waiting or running, what it made thrown away: the chunk keeps the output it had', async () => {
    const t = setup({ keeps: false });
    const by = { name: 'Bo', email: '', color: '#000' };
    const queue = (n: number, code: string, id?: string) => t.runner.run('doc.Rmd', { engine: t.engine, code, header: 'fake', chunk: { label: null, index: n - 1, codeHash: `c${n}` }, by, ...(id ? { id } : {}) });
    const told: string[] = [];
    await t.run(1);
    t.runner.onRun((r) => told.push(`${r.id} ${r.state}`));
    const running = queue(1, 'wait', 'mj1x2k-a1b2c3');
    const waiting = queue(2, 'c2', 'mj1x2k-a1b2c4');
    const mine = queue(3, 'c3');
    for (let i = 0; i < 300 && !t.asked.some((r) => r.code === 'wait'); i++) await new Promise((r) => setTimeout(r, 10));
    t.runner.dropRun('doc.Rmd', waiting.id);
    expect(waiting.state).toBe('cancelled');
    expect(running.state).toBe('running');
    t.runner.dropRun('doc.Rmd', running.id);
    // The run beside them, of someone here, goes on.
    for (let i = 0; i < 300 && mine.state !== 'done'; i++) await new Promise((r) => setTimeout(r, 10));
    expect(mine.state).toBe('done');
    expect(running).toMatchObject({ state: 'cancelled', outputs: [] });
    expect(told).toContain(`${running.id} cancelled`);
    expect(t.asked.map((r) => r.code)).toEqual(['c1', 'wait', 'c3']);
    await expect.poll(async () => (await t.runner.outputs('doc.Rmd')).map((r) => [r.chunk.index, t.text(r)])).toEqual([[0, 'c1'], [2, 'c1,c3']]);
    // Ended: nothing to stop.
    t.runner.dropRun('doc.Rmd', mine.id);
    expect(mine.state).toBe('done');
  });
});

describe('a kept state (0842)', () => {
  it('is where a chunk whose state above it is kept starts, its steps those the session had then', async () => {
    const t = setup({ keeps: true });
    await t.run(1);
    await t.run(2);
    await t.run(3);
    expect(t.runner.session('doc.Rmd')).toMatchObject({ keeps: true, kept: [key(1), key(2), key(3)], at: key(3) });
    // Chunk 2 again (edited, say): from the state after chunk 1, not on top of chunks 2 and 3.
    const again = await t.run(2);
    expect(t.asked.at(-1)).toMatchObject({ restore: key(1), keep: key(2) });
    expect(t.text(again)).toBe('c1,c2');
    expect(again.basis).toMatchObject({ at: key(1), steps: [{ index: 0, codeHash: 'c1', complete: true }] });
    expect(t.at()).toBe(key(2));
    expect(t.runner.session('doc.Rmd').steps.map((s) => s.codeHash)).toEqual(['c1', 'c2']);
  });

  it('is a fresh session for the first chunk, and nothing is asked of a run on what the session holds', async () => {
    const t = setup({ keeps: true });
    await t.run(1);
    await t.run(2);
    expect(t.asked[1]!.restore).toBeUndefined();
    const first = await t.run(1);
    expect(t.asked.at(-1)!.restore).toBe(FRESH_STATE);
    expect(t.text(first)).toBe('c1');
    expect(t.at()).toBe(key(1));
  });

  it('that is gone leaves the run on what the session holds, and says so', async () => {
    const t = setup({ keeps: true });
    await t.run(1);
    await t.run(2);
    // Run 3 as if after a key the engine does not keep: nothing to go back to, so it runs on what there is.
    const odd = await t.run(3, { from: key(7) });
    expect(t.asked.at(-1)!.restore).toBeUndefined();
    expect(odd.basis!.at).toBe(key(2));
    expect(t.at()).toBeNull();
  });
});
