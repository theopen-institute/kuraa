// Documents' runners as Running code's page part offers them (`code.runner`, 1000 M2, runners.ts; the core made one with
// every room until then): a runner for each room asked of, the run broker's word heard in its room, its outputs loaded
// once the room is ready and code runs somewhere, a document's session the runner's asked of last and not let go of; and
// across a rename (1000 M2's risk: the rooms' carry crosses a point now), the room of the file where it went has a runner
// of its own, the old one let go of.
import { describe, expect, it } from 'vitest';
import { fakePageContext, fakeRooms, fakeRunning } from '@kuraa-writer/component-fakes';
import type { CodeService, RunInfo, RunRecord } from '@kuraa-writer/page-kit';
import { codeRunners } from '../src/runners.js';

const R = { id: 'r', label: 'R', handles: ['r'], packages: true };
const ON: RunInfo = { enabled: true, engines: [R], allowInstalls: true, environment: { id: 'podman', label: 'Podman', sandboxed: true, available: true, message: '' } };
const chunk = { pos: 4, index: 0, engine: 'r', label: null, header: 'r', code: '1 + 1' };
const done = (path: string, id: string): RunRecord => ({
  id, path, chunk: { label: null, index: 0, codeHash: 'h' }, engine: 'r', state: 'done', outputs: [{ type: 'text', text: '2' }],
  by: { name: 'Ada', color: '#d33' }, queuedAt: new Date(0).toISOString(), finishedAt: new Date(1).toISOString(), ms: 1,
});
const flush = () => new Promise((r) => setTimeout(r, 0));

function setup(info: RunInfo = ON, runs: { [path: string]: RunRecord[] } = {}) {
  const running = fakeRunning({ info, runs: Object.fromEntries(Object.entries(runs).map(([p, list]) => [p, { runs: list }])) });
  const rooms = fakeRooms();
  const ctx = fakePageContext({ services: { 'kuraa.running': running }, rooms });
  const made = codeRunners(ctx);
  // `kuraa.code` 1, served by asking this service (page-kit's own copies of its types): what it gives fits 1's still.
  const one: Pick<CodeService, 'runner' | 'drawChunks' | 'onSession'> = made.service;
  void one;
  return { running, rooms, ctx, made, service: made.service };
}

describe('documents’ runners, Running code’s (1000 M2)', () => {
  it('gives one runner for each room, the run broker’s word heard in it, the room’s outputs loaded once it is ready', async () => {
    const t = setup(ON, { 'a.Rmd': [done('a.Rmd', 'r1')] });
    const room = t.rooms.open('a.Rmd');
    const runner = t.service.runner(room);
    expect(t.service.runner(room)).toBe(runner);
    runner.setChunks([chunk]);
    expect(runner.canRun('r')).toBe(true);
    await flush();
    // Loaded: the host's runs matched to the chunk.
    expect(runner.stands(4)?.last?.id).toBe('r1');
    // What the broker says in the room, as it says it.
    let told = 0;
    runner.onChange(() => void told++);
    t.rooms.say('a.Rmd', 'kuraa.runs', { type: 'runs-removed', path: 'a.Rmd', ids: ['r1'] });
    expect(told).toBe(1);
    expect(runner.stands(4)?.last).toBeNull();
    // Run: asked of the core's routes, as it is now.
    await runner.run(chunk);
    expect(t.running.asked.map((a) => [a.call, a.path])).toEqual([['run', 'a.Rmd']]);
  });

  it('loads nothing, and gives no session, while code runs nowhere for it; once it does, both', async () => {
    const off: RunInfo = { enabled: false, engines: [], allowInstalls: false, environment: null };
    const t = setup(off, { 'a.Rmd': [done('a.Rmd', 'r1')] });
    let sessions = 0;
    t.service.onSession(() => void sessions++);
    const runner = t.service.runner(t.rooms.open('a.Rmd'));
    runner.setChunks([chunk]);
    await flush();
    expect(runner.stands(4)).toBeNull();
    expect(t.service.session('a.Rmd')).toBeNull();
    t.running.setInfo(ON);
    await flush();
    expect(runner.stands(4)?.last?.id).toBe('r1');
    expect(t.service.session('a.Rmd')?.status().engine).toBe('R');
    expect(sessions).toBeGreaterThanOrEqual(2);
  });

  it('gives a document’s session from the runner asked of last for it and not let go of', async () => {
    const t = setup();
    const first = t.service.runner(t.rooms.open('a.Rmd'));
    const second = t.service.runner(t.rooms.open('a.Rmd'));
    await flush();
    const s = t.service.session('a.Rmd');
    expect(s).not.toBeNull();
    second.close();
    // The first's now: still open in its pane.
    expect(t.service.session('a.Rmd')).not.toBeNull();
    expect(t.service.session('a.Rmd')).not.toBe(s);
    first.close();
    expect(t.service.session('a.Rmd')).toBeNull();
    expect(t.service.session('b.Rmd')).toBeNull();
  });

  it('across a rename, gives the room of the file where it went a runner of its own, its outputs its own; the old one hears no more', async () => {
    const t = setup(ON, { 'a.Rmd': [done('a.Rmd', 'old')], 'b.Rmd': [done('b.Rmd', 'moved')] });
    const before = t.rooms.open('a.Rmd');
    const old = t.service.runner(before);
    old.setChunks([chunk]);
    await flush();
    // The file renamed: its room is told, and closed by the editor, which opens the one where it went.
    t.rooms.gone('a.Rmd', 'b.Rmd');
    old.close();
    before.close();
    const after = t.rooms.open('b.Rmd');
    const runner = t.service.runner(after);
    expect(runner).not.toBe(old);
    runner.setChunks([chunk]);
    await flush();
    expect(runner.stands(4)?.last?.id).toBe('moved');
    // Said in the old room after it was let go of: passed over.
    let told = 0;
    old.onChange(() => void told++);
    t.rooms.say('a.Rmd', 'kuraa.runs', { type: 'runs-removed', path: 'a.Rmd', ids: ['old'] });
    expect(told).toBe(0);
    expect(t.service.session('a.Rmd')).toBeNull();
    expect(t.service.session('b.Rmd')).not.toBeNull();
  });

  it('says where the outputs could not be loaded, as a note about the document', async () => {
    const t = setup();
    t.running.runs = async () => {
      throw new Error('offline');
    };
    t.service.runner(t.rooms.open('a.Rmd'));
    await flush();
    expect(t.ctx.notified).toEqual([{ text: 'Could not load the outputs of the code chunks.', kind: 'warn', document: true }]);
  });

  it('asks for outputs not loaded again as the room connects again, and says it once (1153)', async () => {
    const t = setup(ON, { 'a.Rmd': [done('a.Rmd', 'r1')] });
    const { runs } = t.running;
    let asked = 0;
    let away = true;
    t.running.runs = async (path) => {
      asked++;
      if (away) throw new Error('offline');
      return runs(path);
    };
    const runner = t.service.runner(t.rooms.open('a.Rmd'));
    runner.setChunks([chunk]);
    await flush();
    const again = async () => {
      t.rooms.setStanding('a.Rmd', { connection: 'disconnected' });
      t.rooms.setStanding('a.Rmd', { connection: 'connected' });
      await flush();
    };
    await again();
    expect([asked, t.ctx.notified.length]).toEqual([2, 1]);
    away = false;
    await again();
    expect(runner.stands(4)?.last?.id).toBe('r1');
    // Here now: not asked for again.
    await again();
    expect([asked, t.ctx.notified.length]).toEqual([3, 1]);
  });

  it('lets every runner go as the part stops', async () => {
    const t = setup();
    const runner = t.service.runner(t.rooms.open('a.Rmd'));
    await flush();
    t.made.stop();
    expect(t.service.session('a.Rmd')).toBeNull();
    let told = 0;
    runner.onChange(() => void told++);
    t.rooms.say('a.Rmd', 'kuraa.runs', { type: 'packages', engine: 'r', message: 'Installed' });
    expect(told).toBe(0);
  });
});
