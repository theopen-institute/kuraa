// `kuraa.code` (0092, 0322, 0423 §4), served by asking Running code (1000 M2): 2, the open document's session, and on the
// same object what 1 had too (`runner`, `drawChunks`), which its translation gives a part naming 1 (page-kit's
// translate/kuraa-code-1.ts): the documents' runners and their
// sessions are the Code component's since then (`code.runner`, its page part's service), and the core's code service
// gives what it gives. The open document's session (`session`) is the core's to say, as it knows which document is
// open: Running code's session for that document. A runner asked of before Running code is in use (the editor opens a
// document as the page starts, before the host has said how features stand) is one that runs nothing and draws
// nothing, and becomes Running code's as it comes; what draws chunks asked of here is given to Running code as it comes.
import type { CodeChunkDrawer, CodeChunkFound, CodeService, CodeSession, DocumentRunner, Room } from '@kuraa-writer/page-kit';

/** Running code's service of documents' runners (`code.runner` 1.0, its contract's), as this asks it, in `kuraa.code` 1's types. */
export interface CodeRunnerLike {
  runner(room: Room): DocumentRunner;
  session(path: string): CodeSession | null;
  onSession(fn: () => void): () => void;
  drawChunks(draw: CodeChunkDrawer): () => void;
}

/** Its service's name: its page part's, as other parts ask it. */
export const CODE_RUNNER = 'code.runner';

const tell = (fns: Set<() => void>) => {
  for (const fn of [...fns]) {
    try {
      fn();
    } catch (e) {
      console.error('[kuraa] what follows code chunks failed', e);
    }
  }
};

/** A runner that is Running code's runner where it is in use (`get`), and one that runs and draws nothing until then. */
export function lateRunner(get: () => DocumentRunner | null): DocumentRunner & { refresh(): void } {
  let current = get();
  let chunks: readonly CodeChunkFound[] | null = null;
  const changed = new Set<() => void>();
  const drawers = new Set<() => void>();
  let stops: (() => void)[] = [];
  const follow = () => {
    for (const stop of stops) stop();
    stops = current ? [current.onChange(() => tell(changed)), current.onDrawer(() => tell(drawers))] : [];
  };
  follow();
  return {
    refresh() {
      const now = get();
      if (now === current) return;
      current = now;
      // Told the chunks before it is followed: those listening here told once, below.
      if (now && chunks) now.setChunks(chunks);
      follow();
      tell(changed);
      tell(drawers);
    },
    setChunks: (found) => {
      chunks = found;
      current?.setChunks(found);
    },
    indexAt: (pos) => current?.indexAt(pos),
    canRun: (engine) => current?.canRun(engine) ?? false,
    unavailable: () => current?.unavailable() ?? null,
    stands: (pos, found) => current?.stands(pos, found) ?? null,
    run: async (chunk, part) => current?.run(chunk, part),
    runFirst: async (pos, list) => current?.runFirst(pos, list),
    interrupt: async () => current?.interrupt(),
    clear: async (pos) => current?.clear(pos),
    onChange: (fn) => {
      changed.add(fn);
      return () => void changed.delete(fn);
    },
    drawer: () => current?.drawer() ?? null,
    onDrawer: (fn) => {
      drawers.add(fn);
      return () => void drawers.delete(fn);
    },
  };
}

/**
 * `kuraa.code` as the core serves it, 2 with 1's members on it: `service`, Running code's service of runners while it is in use (asked again
 * as `serviceChanged` says it may be another); `documentPath`, the open document (`documentChanged` as it is another);
 * `runsCode`, whether a document's type runs code (a runner for none other, as the core made one with the room).
 */
export function codeOne(o: { service(): CodeRunnerLike | null; documentPath(): string | null; runsCode(path: string): boolean }) {
  const sessionTold = new Set<() => void>();
  const sessionChanged = () => tell(sessionTold);
  /** What draws chunks asked of here, each given to Running code's service while it is in use. */
  const asked: { draw: CodeChunkDrawer; stop: (() => void) | null }[] = [];
  /** The runners given, each told as Running code's service may be another: let go of as their parts let go of them. */
  const given = new WeakMap<Room, DocumentRunner & { refresh(): void }>();
  const late = new Set<WeakRef<{ refresh(): void }>>();
  let current: CodeRunnerLike | null = null;
  let stopSession = () => {};

  function serviceChanged(): void {
    const now = o.service();
    if (now === current) return;
    stopSession();
    for (const a of asked) {
      a.stop?.();
      a.stop = null;
    }
    current = now;
    stopSession = now ? now.onSession(sessionChanged) : () => {};
    if (now) for (const a of asked) a.stop = now.drawChunks(a.draw);
    for (const ref of [...late]) {
      const r = ref.deref();
      if (r) r.refresh();
      else late.delete(ref);
    }
    sessionChanged();
  }

  const code: CodeService = {
    session: () => {
      const path = o.documentPath();
      return path && current ? current.session(path) : null;
    },
    onSession: (fn) => {
      sessionTold.add(fn);
      return () => void sessionTold.delete(fn);
    },
    drawChunks: (draw) => {
      const a = { draw, stop: current?.drawChunks(draw) ?? null };
      asked.push(a);
      return () => {
        const i = asked.indexOf(a);
        if (i < 0) return;
        asked.splice(i, 1);
        a.stop?.();
      };
    },
    runner: (room) => {
      if (!o.runsCode(room.path)) return null;
      let r = given.get(room);
      if (!r) {
        r = lateRunner(() => current?.runner(room) ?? null);
        given.set(room, r);
        late.add(new WeakRef(r));
      }
      return r;
    },
  };
  return { code, serviceChanged, documentChanged: sessionChanged };
}
