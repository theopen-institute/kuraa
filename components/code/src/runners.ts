// Documents' runners, the service Running code's page part offers (`code.runner`, 1000 M2: the core made one with every
// room until then, rooms.ts): a runner for each room the editor asks of, told what the host runs and where (0368) as it
// changes, and the runs the host's broker says in the room (its word, `kuraa.runs`). Its outputs are loaded once the room
// is ready and code runs here, or on a device that would run it for this one; the session of a document is that of the
// runner asked of last for it and not let go of.
import { KURAA_RUNNING, RUNS_WORD, type CodeSession, type PageContext, type Room, type RunningService, type RunsWord } from '@kuraa-writer/page-kit';
import type { CodeChunkDrawer, CodeRunner, CodeRunnerService } from './contract.js';
import { ChunkRunner, documentRunner } from './runner.js';
import { addChunkDrawer, codeSessionOf } from './session.js';
import { S } from './strings.js';

/** A runner made, as the service follows it. */
interface Made {
  readonly path: string;
  readonly runner: ChunkRunner;
  readonly given: CodeRunner;
  /** Its room is ready: its outputs may be shown. */
  ready: boolean;
  /** Its outputs: being asked for, here, or neither (not asked yet, or not answered: asked again, 1153). */
  outputs: 'none' | 'asked' | 'here';
  /** Said that they could not be loaded: once, until they are. */
  failed: boolean;
  closed: boolean;
  stop: () => void;
}

/** Code runs here, or another device would run it for this one (0368): the outputs kept with the document shown. */
const runsAnywhere = (r: ChunkRunner) => r.info.enabled || !!r.info.runsFor?.length;

/**
 * The service, made from the part's context (`kuraa.running`, asked as a runner is first made), and how to stop it: every
 * runner let go of, what follows the host let go of.
 */
export function codeRunners(ctx: PageContext): { service: CodeRunnerService; stop(): void } {
  const made = new Map<Room, Made>();
  /** Every runner made and not let go of, in the order made. */
  const order: Made[] = [];
  const sessionsTold = new Set<() => void>();
  const sessionChanged = () => {
    for (const fn of [...sessionsTold]) {
      try {
        fn();
      } catch (e) {
        console.error('[kuraa] what follows a document’s code session failed', e);
      }
    }
  };
  let running: RunningService | null = null;
  let stopInfo: (() => void) | null = null;
  /** The core's routes, and what the host runs followed, from the first runner made. */
  const routes = (): RunningService => {
    if (running) return running;
    const r = ctx.service(KURAA_RUNNING);
    running = r;
    stopInfo = r.onInfo(() => {
      const info = r.info();
      for (const m of order) {
        m.runner.setInfo(info);
        show(m);
      }
      sessionChanged();
    });
    return r;
  };
  /**
   * Its outputs loaded, once its room is ready and code runs somewhere for it. Not answered, they are asked for again as
   * the room connects again, or what the host runs changes (1153): asked once, they were missing until the document was
   * opened again.
   */
  const show = (m: Made) => {
    if (m.closed || !m.ready || m.outputs !== 'none' || !runsAnywhere(m.runner)) return;
    m.outputs = 'asked';
    m.runner.load().then(() => {
      m.outputs = 'here';
      m.failed = false;
    }, () => {
      m.outputs = 'none';
      if (m.closed || m.failed) return;
      m.failed = true;
      ctx.notify(S.outputsFailed, 'warn', { document: true });
    });
  };
  const letGo = (room: Room, m: Made) => {
    if (m.closed) return;
    m.closed = true;
    m.stop();
    made.delete(room);
    order.splice(order.indexOf(m), 1);
    sessionChanged();
  };

  const service: CodeRunnerService = {
    runner(room) {
      const known = made.get(room);
      if (known) return known.given;
      const r = routes();
      const runner = new ChunkRunner(r, room.path, r.info());
      const d = documentRunner(runner);
      let { connection } = room.standing();
      const stops = [
        // The run broker's word (0627): the document's runs, its session, packages.
        room.onWord(RUNS_WORD, (word) => {
          if (!m.closed) runner.receive(word as unknown as RunsWord);
        }),
        room.onStanding((now) => {
          const was = connection;
          connection = now.connection;
          if (connection === 'connected' && was !== 'connected') show(m);
        }),
      ];
      const m: Made = {
        path: room.path,
        runner,
        given: { ...d, close: () => letGo(room, m) },
        ready: false,
        outputs: 'none',
        failed: false,
        closed: false,
        stop: () => {
          for (const stop of stops) stop();
        },
      };
      made.set(room, m);
      order.push(m);
      room.ready.then(() => {
        if (m.closed) return;
        m.ready = true;
        show(m);
        sessionChanged();
      }, () => undefined);
      return m.given;
    },
    session(path): CodeSession | null {
      const m = [...order].reverse().find((x) => x.path === path);
      return m && m.ready && runsAnywhere(m.runner) ? codeSessionOf(m.runner) : null;
    },
    onSession(fn) {
      sessionsTold.add(fn);
      return () => void sessionsTold.delete(fn);
    },
    drawChunks: (draw: CodeChunkDrawer) => addChunkDrawer(draw),
  };
  return {
    service,
    stop() {
      for (const [room, m] of [...made]) letGo(room, m);
      stopInfo?.();
      sessionsTold.clear();
    },
  };
}
