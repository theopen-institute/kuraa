// The open document's code session as components see it (0092): the chunk
// runner (runs.ts) behind the contract's CodeSession. Running a chunk from the
// document stays the core's; running all, stopping, restarting and the
// workspace's packages are a component's (@kuraa/code), through this.
import type { ChunkAdvice, CodeChunkState, CodeSession } from '@kuraa/feature-kit/client';
import type { ChunkRunner } from './runs.js';

type ChunkAdvisor = (chunk: CodeChunkState) => ChunkAdvice | null;

/** What components say is shown with each chunk (0320: CodeService.adviseChunks), first first. */
const advisors: ChunkAdvisor[] = [];
const advisorsChanged = new Set<() => void>();

/** A component's advice on chunks, until stopped. */
export function addChunkAdvisor(fn: ChunkAdvisor): () => void {
  advisors.push(fn);
  for (const f of [...advisorsChanged]) f();
  return () => {
    const i = advisors.indexOf(fn);
    if (i < 0) return;
    advisors.splice(i, 1);
    for (const f of [...advisorsChanged]) f();
  };
}

/** Be told when components' advice may say otherwise (one came or went). Returns how to stop. */
export function onChunkAdvisors(fn: () => void): () => void {
  advisorsChanged.add(fn);
  return () => void advisorsChanged.delete(fn);
}

/** What is shown with a chunk: the first component's to say; one that fails says nothing. */
export function adviseChunk(state: CodeChunkState): ChunkAdvice | null {
  for (const fn of advisors) {
    try {
      const advice = fn(state);
      if (advice) return advice;
    } catch (e) {
      console.error('[kuraa] a component could not say what is shown with a code chunk', e);
    }
  }
  return null;
}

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
          runnable: r.hasRunnableChunks,
          packageEngine: r.packageEngine,
          engines: r.info.engines.map((e) => ({ id: e.id, label: e.label })),
          allowInstalls: !!r.info.allowInstalls,
          packageNews: r.packageNews,
        };
      },
      onChange: (fn) => r.subscribe(fn),
      runAll: () => r.runAll(),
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
