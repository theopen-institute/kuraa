// `kuraa.code` 1 as the core serves it since 1000 M2 (codeOne.ts): Running code's runners and sessions asked. A runner
// asked of before Running code is in use (the editor opens a document as the page starts, before the host has said how
// features stand) runs and draws nothing, and becomes Running code's as it comes, given the chunks it was told; what
// draws chunks asked of here goes to Running code as it comes; the open document's session is Running code's for it.
import { describe, expect, it } from 'vitest';
import { definePage, KURAA_CODE, KURAA_CODE_2, type CodeChunkDrawer, type CodeChunkFound, type CodeService, type CodeService2, type CodeSession, type DocumentRunner, type PageContext, type Room } from '@kuraa-writer/page-kit';
import { codeOne, type CodeRunnerLike } from '../src/codeOne.js';
import { pageAsServed, unservedOnPage } from '../src/pointsServed.js';

const chunk: CodeChunkFound = { pos: 4, index: 0, engine: 'r', label: null, header: 'r', code: '1 + 1' };

/** Running code's service, in memory: a runner for each room, chunks set recorded. */
function runnerService() {
  const set: (readonly CodeChunkFound[])[] = [];
  const drawers: CodeChunkDrawer[] = [];
  const sessionTold = new Set<() => void>();
  const changed = new Set<() => void>();
  const runners = new Map<Room, DocumentRunner>();
  const session = { status: () => ({ engine: 'R' }) } as unknown as CodeSession;
  const service: CodeRunnerLike = {
    runner: (room) => {
      let r = runners.get(room);
      if (!r) {
        r = {
          setChunks: (c) => void set.push(c),
          indexAt: () => 0,
          canRun: (e) => e === 'r',
          unavailable: () => null,
          stands: () => null,
          run: async () => undefined,
          runFirst: async () => undefined,
          interrupt: async () => undefined,
          clear: async () => undefined,
          onChange: (fn) => (changed.add(fn), () => void changed.delete(fn)),
          drawer: () => drawers[0] ?? null,
          onDrawer: () => () => undefined,
        };
        runners.set(room, r);
      }
      return r;
    },
    session: (path) => (path === 'a.Rmd' ? session : null),
    onSession: (fn) => (sessionTold.add(fn), () => void sessionTold.delete(fn)),
    drawChunks: (draw) => (drawers.push(draw), () => void drawers.splice(drawers.indexOf(draw), 1)),
  };
  return { service, set, drawers, session, changed, sessionTold };
}

describe('kuraa.code 1, served by asking Running code (1000 M2)', () => {
  it('gives a runner before Running code is in use, which becomes Running code’s as it comes, told the chunks', () => {
    let service: CodeRunnerLike | null = null;
    const one = codeOne({ service: () => service, documentPath: () => 'a.Rmd', runsCode: (p) => p.endsWith('.Rmd') });
    const room = { path: 'a.Rmd' } as Room;
    const runner = one.code.runner(room)!;
    expect(one.code.runner(room)).toBe(runner);
    expect(one.code.runner({ path: 'a.md' } as Room)).toBeNull();
    // Nothing runs, nothing draws, yet.
    runner.setChunks([chunk]);
    expect([runner.canRun('r'), runner.drawer(), runner.stands(4), one.code.session()]).toEqual([false, null, null, null]);
    let told = 0;
    let drawerTold = 0;
    runner.onChange(() => void told++);
    runner.onDrawer(() => void drawerTold++);
    const draw: CodeChunkDrawer = () => () => undefined;
    one.code.drawChunks(draw);
    // Running code starts.
    const r = runnerService();
    service = r.service;
    one.serviceChanged();
    expect(r.set).toEqual([[chunk]]);
    expect(runner.canRun('r')).toBe(true);
    expect(runner.drawer()).toBe(draw);
    expect([told, drawerTold]).toEqual([1, 1]);
    // Its own changes reach whoever listens here.
    for (const fn of r.changed) fn();
    expect(told).toBe(2);
    expect(one.code.session()).toBe(r.session);
    // Gone again: nothing runs, the drawer given to it taken back.
    service = null;
    one.serviceChanged();
    expect([runner.canRun('r'), runner.drawer(), r.drawers.length]).toEqual([false, null, 0]);
  });

  it('is served in both majors: a part naming 1 has its runners and drawers still, one naming 2 the open document’s session', () => {
    const r = runnerService();
    const one = codeOne({ service: () => r.service, documentPath: () => 'a.Rmd', runsCode: () => true });
    one.serviceChanged();
    const newest = { service: () => one.code } as unknown as PageContext;
    let was: CodeService | undefined;
    const older = { uses: { 'kuraa.code': '1.1' } };
    pageAsServed(definePage('acme.older', (ctx) => ((was = ctx.service(KURAA_CODE)), {})), older).page(newest);
    const draw: CodeChunkDrawer = () => () => undefined;
    was!.drawChunks(draw);
    const runner = was!.runner({ path: 'a.Rmd' } as Room)!;
    expect([runner.canRun('r'), runner.drawer(), was!.session()]).toEqual([true, draw, r.session]);
    let now: CodeService2 | undefined;
    pageAsServed(definePage('acme.newer', (ctx) => ((now = ctx.service(KURAA_CODE_2)), {})), { uses: { 'kuraa.code': '2.0' } }).page(newest);
    expect(now!.session()).toBe(r.session);
    expect(unservedOnPage({ 'kuraa.code': '1.2' })).toEqual([]);
    expect(unservedOnPage({ 'kuraa.code': '3.0' })).toEqual([['kuraa.code', '3.0']]);
  });

  it('says the open document’s session may be another as it is, and as Running code says so', () => {
    const r = runnerService();
    let path: string | null = 'b.Rmd';
    const one = codeOne({ service: () => r.service, documentPath: () => path, runsCode: () => true });
    one.serviceChanged();
    let told = 0;
    one.code.onSession(() => void told++);
    expect(one.code.session()).toBeNull();
    path = 'a.Rmd';
    one.documentChanged();
    expect(one.code.session()).toBe(r.session);
    for (const fn of r.sessionTold) fn();
    expect(told).toBe(2);
  });
});
