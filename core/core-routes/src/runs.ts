// Running code (0831 R10e): a document's runs and its session, a chunk run (here, or on a device that runs code for
// this one, 0368), stopped, started again or its outputs cleared, and an engine's packages. The host's http.ts answers
// them (its runRoutes), the page's hostApi.ts asks them.
import type { ChunkRef, DocumentRuns, PackageInfo, PackageResult, RunRecord, RunRequest } from '@kuraa-writer/kernel';
import { BYTES, coreRoute, wire } from './route.js';
import type { Asker } from './files.js';

// A document's runs, its session and a run asked: the kernel's, the page's service too (`kuraa.running`, 1000 M2).
export type { DocumentRuns, PackageInfo, PackageResult, RunRequest, RunSessionInfo, RunSessionState } from '@kuraa-writer/kernel';

/** A document's session acted on: stopped, started again, or outputs cleared (a chunk's; none, every chunk's). */
const sessionAct = <const P extends string>(path: P) => coreRoute({ method: 'POST', path, body: wire<{ path: string; chunk?: ChunkRef | undefined }>(), reply: wire<{ ok: boolean }>() });

export const RUNS = {
  /** An engine's packages, the workspace's and the environment's. */
  packages: coreRoute({ method: 'GET', path: '/api/packages', query: wire<{ engine: string }>(), reply: wire<{ packages: PackageInfo[] }>() }),
  /** Packages installed (422 where it did not go through, said as the reply). */
  install: coreRoute({ method: 'POST', path: '/api/packages/install', body: wire<{ engine: string; refs: string[]; by: Asker }>(), reply: wire<PackageResult>() }),
  /** Packages removed (422 where it did not go through, said as the reply). */
  remove: coreRoute({ method: 'POST', path: '/api/packages/remove', body: wire<{ engine: string; names: string[]; by: Asker }>(), reply: wire<PackageResult>() }),
  /** A document's runs and its session. */
  list: coreRoute({ method: 'GET', path: '/api/runs', query: wire<{ path: string }>(), reply: wire<DocumentRuns>() }),
  /** The files a run's output was made from, put together as they were (0081, 1155), as a zip. */
  madeFrom: coreRoute({ method: 'GET', path: '/api/runs/made-from', query: wire<{ path: string; id: string }>(), reply: BYTES }),
  /** A chunk run (202): here, or by a device that runs code for this one (0368). */
  run: coreRoute({ method: 'POST', path: '/api/runs', body: wire<RunRequest>(), reply: wire<RunRecord>() }),
  /** What runs for a document stopped, here and on the devices asked to run it. */
  interrupt: sessionAct('/api/runs/interrupt'),
  /** A document's session started again. */
  restart: sessionAct('/api/runs/restart'),
  /** A document's outputs cleared: a chunk's, or (none said) every chunk's. */
  clear: sessionAct('/api/runs/clear'),
} as const;
