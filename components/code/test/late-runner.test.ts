// The runner an editor holds while Running code may not be in use yet (`lateRunner`, its contract's, 1000 M2): the
// editor opens a document as the page starts, before the host has said how features stand, and draws its chunks; Running
// code's runner comes after, is told the chunks, and those listening are told. The risk the review named.
import { describe, expect, it } from 'vitest';
import { fakePageContext, fakeRooms, fakeRunning } from '@kuraa-writer/component-fakes';
import type { RunInfo } from '@kuraa-writer/page-kit';
import { lateRunner, type CodeChunkFound, type CodeRunnerService } from '../src/contract.js';
import { codeRunners } from '../src/runners.js';
import { addChunkDrawer } from '../src/session.js';

const R = { id: 'r', label: 'R', handles: ['r'], packages: true };
const ON: RunInfo = { enabled: true, engines: [R], allowInstalls: true, environment: null };
const chunk: CodeChunkFound = { pos: 4, index: 0, engine: 'r', label: null, header: 'r', code: '1 + 1' };
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('a runner held before Running code is in use (1000 M2)', () => {
  it('runs and draws nothing, then is Running code’s as it comes: told the chunks, those listening told; let go of with the room', async () => {
    const rooms = fakeRooms();
    const room = rooms.open('a.Rmd');
    // The editor's: no service yet.
    let service: CodeRunnerService | null = null;
    const runner = lateRunner(() => service?.runner(room) ?? null);
    runner.setChunks([chunk]);
    expect([runner.canRun('r'), runner.drawer(), runner.stands(4), runner.indexAt(4)]).toEqual([false, null, null, undefined]);
    await runner.run(chunk);
    let changed = 0;
    let drawers = 0;
    runner.onChange(() => void changed++);
    runner.onDrawer(() => void drawers++);
    // Running code starts, drawing chunks; the components in use changed, so the editor asks again.
    const running = fakeRunning({ info: ON });
    const made = codeRunners(fakePageContext({ services: { 'kuraa.running': running }, rooms }));
    const stopDrawing = addChunkDrawer(() => () => undefined);
    service = made.service;
    runner.refresh();
    expect([changed, drawers]).toEqual([1, 1]);
    expect(runner.canRun('r')).toBe(true);
    expect(runner.indexAt(4)).toBe(0);
    expect(runner.drawer()).not.toBeNull();
    await flush();
    expect(runner.stands(4)?.chunk.chunk.engine).toBe('r');
    // Its outputs loaded, its room ready: told, as its own changes are.
    const loaded = changed;
    expect(loaded).toBeGreaterThan(1);
    // Asked again with nothing changed: nothing told.
    runner.refresh();
    expect(changed).toBe(loaded);
    rooms.say('a.Rmd', 'kuraa.runs', { type: 'packages', engine: 'r', message: 'Installed' });
    expect(changed).toBe(loaded + 1);
    // The room closed: Running code's runner let go of, its session with it; nothing asked again after.
    expect(made.service.session('a.Rmd')).not.toBeNull();
    runner.close();
    expect(made.service.session('a.Rmd')).toBeNull();
    runner.refresh();
    expect(runner.canRun('r')).toBe(false);
    // Nothing was run before Running code came: only what was asked of it.
    expect(running.asked).toEqual([]);
    stopDrawing();
    made.stop();
  });
});
