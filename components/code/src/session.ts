// A document's code session as the ⋯ menu, Settings and the Packages dialog see it (0092): the chunk runner
// (runner.ts) behind the contract's CodeSession; and what draws chunks' run controls and outputs (0322): this
// component's own (chunks.ts) first, then any other's given through `code.runner` (or `kuraa.code` 1's `drawChunks`).
// The core's until 1000 M2.
import type { CodeSession } from '@kuraa-writer/page-kit';
import type { CodeChunkView } from './contract.js';
import type { ChunkRunner } from './runner.js';

type ChunkDrawer = (chunk: CodeChunkView) => () => void;

/** The components that draw chunks' run controls and outputs (0322: CodeService.drawChunks), first first. */
const drawers: ChunkDrawer[] = [];
const drawersChanged = new Set<() => void>();

/** A component's drawing of chunks, until stopped. */
export function addChunkDrawer(fn: ChunkDrawer): () => void {
  drawers.push(fn);
  for (const f of [...drawersChanged]) f();
  return () => {
    const i = drawers.indexOf(fn);
    if (i < 0) return;
    drawers.splice(i, 1);
    for (const f of [...drawersChanged]) f();
  };
}

/** Be told when the component that draws chunks may be another (one came or went). Returns how to stop. */
export function onChunkDrawers(fn: () => void): () => void {
  drawersChanged.add(fn);
  return () => void drawersChanged.delete(fn);
}

/** What draws chunks now: the first component's to say it does, or none. */
export const chunkDrawer = (): ChunkDrawer | null => drawers[0] ?? null;

const made = new WeakMap<ChunkRunner, CodeSession>();

/** The runner's session, the same object for the same runner. */
export function codeSessionOf(r: ChunkRunner): CodeSession {
  let s = made.get(r);
  if (!s) {
    s = {
      status: () => {
        const env = r.info.environment;
        return {
          engine: r.engineLabel,
          state: r.session.state,
          message: r.session.message ?? null,
          environment: env ? { label: env.label, sandboxed: env.sandboxed, available: env.available, ...(env.message ? { message: env.message } : {}) } : null,
          unavailable: r.unavailable,
          busy: r.busy,
          outOfDate: r.outOfDate,
          runnable: r.hasRunnableChunks,
          packageEngine: r.packageEngine,
          engines: r.info.engines.map((e) => ({ id: e.id, label: e.label })),
          allowInstalls: !!r.info.allowInstalls,
          packageNews: r.packageNews,
        };
      },
      onChange: (fn) => r.subscribe(fn),
      runAll: () => r.runAll(),
      runOutOfDate: () => r.runOutOfDate(),
      interrupt: () => r.interrupt(),
      restart: () => r.restart(),
      listPackages: (engine) => r.listPackages(engine),
      installPackages: (engine, refs) => r.installPackages(engine, refs),
      removePackages: (engine, names) => r.removePackages(engine, names),
    };
    made.set(r, s);
  }
  return s;
}
