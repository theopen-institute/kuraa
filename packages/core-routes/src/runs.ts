// Running code (0831 R10e): a document's runs and its session, a chunk run (here, or on a device that runs code for
// this one, 0368), stopped, started again or its outputs cleared, and an engine's packages. The host's http.ts answers
// them (its runRoutes), the page's hostApi.ts asks them.
import type { PackageInfo, PackageResult } from '@kuraa-writer/kernel';
import type { ChunkRef, RunRecord, RunStep } from '@kuraa-writer/run-kit';
import { coreRoute, wire } from './route.js';
import type { Asker } from './files.js';

export type { PackageInfo, PackageResult };

export type RunSessionState = 'none' | 'starting' | 'ready' | 'busy' | 'stopped' | 'failed';

/** A document's session with an engine (R, say), in an environment (a container, say): the host's run-messages.ts's. */
export interface RunSessionInfo {
  path: string;
  engine: string | null;
  environment: string | null;
  state: RunSessionState;
  /** Progress while starting, why it failed or stopped, or a description once ready (the R version). */
  message: string | null;
  /** The live session, if there is one. */
  id: string | null;
  /** What the live session has run, in order: none without one. */
  steps: RunStep[];
  /**
   * The state it holds (0842): `fresh`, a chunk's key, or null where it holds what no reading of the document makes (or
   * there is none). Absent from older hosts.
   */
  at?: string | null;
  /** The states its engine keeps, by key (0842), and whether it keeps any at all (`keeps`). Absent from older hosts. */
  kept?: string[];
  keeps?: boolean;
}

/** A chunk to run: its document, its engine and code, its header's language, where it is, and who asks. */
export interface RunRequest {
  path: string;
  engine: string;
  code: string;
  header: string;
  chunk: ChunkRef;
  by: { name: string; email: string; color: string };
}

/** A document's runs as the page loads them. */
export interface DocumentRuns {
  runs: RunRecord[];
  /** Runs waiting their turn. */
  pending: RunRecord[];
  session: RunSessionInfo;
  /** The runs this host asked other devices for (0368): the page's to stop, though it was loaded since. */
  asked?: string[];
}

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
  /** A chunk run (202): here, or by a device that runs code for this one (0368). */
  run: coreRoute({ method: 'POST', path: '/api/runs', body: wire<RunRequest>(), reply: wire<RunRecord>() }),
  /** What runs for a document stopped, here and on the devices asked to run it. */
  interrupt: sessionAct('/api/runs/interrupt'),
  /** A document's session started again. */
  restart: sessionAct('/api/runs/restart'),
  /** A document's outputs cleared: a chunk's, or (none said) every chunk's. */
  clear: sessionAct('/api/runs/clear'),
} as const;
