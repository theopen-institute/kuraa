// `kuraa.code` (0011, 0092, 1000 M2): the open document's code session, and the workspace's packages through it, as the
// core's service to page parts gives them. Documents' runners, and what draws their chunks, are Running code's
// (`@kuraa-writer/code/contract`'s `code.runner`), their types in its contract since 2.0; the core knows which document is
// open, and asks Running code for its session. `kuraa.code` 1, which had the runners too, is in code-1.ts; what the host
// runs, and its routes, are `kuraa.running`'s. Apart from index.ts since 0792 R7.
import type { PackageInfo, PackageResult } from '@kuraa-writer/kernel';
import { coreServicePoint } from './services.js';

/** `kuraa.code` 2.x, a service point of the core's, always given: the open document's code session: `ctx.service(KURAA_CODE_2)`. */
export const KURAA_CODE_2 = coreServicePoint<CodeService2>('kuraa.code', 2);

/**
 * The open document's code session (0011, 0092), where its type runs code: the session on the host that runs its chunks,
 * as this client follows it. A document's session by its path, and its runner, are Running code's (`code.runner`).
 */
export interface CodeService2 {
  /** The open document's session, or null (none open, or its type runs no code). */
  session(): CodeSession | null;
  /** Be told when the open document's session is another (a document opened, closed). Returns how to stop. */
  onSession(fn: () => void): () => void;
}

/**
 * The keys that run a code chunk where a component draws it (`code.runner`), as key bindings write them:
 * the chunk, and the line or selection in it (as RStudio's). The core handles them, in the chunk's code.
 */
export const CODE_RUN_KEYS = { chunk: 'Mod-Shift-Enter', line: 'Mod-Enter' } as const;

export interface CodeSession {
  /** How it stands now (read anew when onChange says). */
  status(): CodeSessionStatus;
  /** Be told when how it stands changes. Returns how to stop. */
  onChange(fn: () => void): () => void;
  /** Run every chunk, top to bottom. */
  runAll(): Promise<void>;
  /**
   * Run the chunks whose output is not up to date (0842), from the first such to the last, each from the nearest state
   * the session holds or keeps.
   */
  runOutOfDate?(): Promise<void>;
  /** Interrupt, and drop queued runs. */
  interrupt(): Promise<unknown>;
  /** A fresh session: everything defined so far is gone. */
  restart(): Promise<unknown>;
  /** The workspace's packages for an engine (0014). */
  listPackages(engine: string): Promise<PackageInfo[]>;
  installPackages(engine: string, refs: string[]): Promise<PackageResult>;
  removePackages(engine: string, names: string[]): Promise<PackageResult>;
}

export interface CodeSessionStatus {
  /** The language, as people call it: 'R'. */
  engine: string;
  /** The session's state: 'none', 'starting', 'ready', 'busy', 'stopped', 'failed'. */
  state: string;
  /** What it says as it starts, if anything. */
  message: string | null;
  /** Where code runs (0019), if the host says. */
  environment: { label: string; sandboxed: boolean; available: boolean; message?: string } | null;
  /** Why code cannot run now (Podman missing, say), or null. */
  unavailable: string | null;
  /** Something is running or queued. */
  busy: boolean;
  /** How many chunks this host runs have an output that is not up to date, or none (0842). */
  outOfDate?: number;
  /** The document has chunks this host can run. */
  runnable: boolean;
  /** The engine whose packages the workspace keeps (null: none). */
  packageEngine: string | null;
  /** The engines, by id and label. */
  engines: { id: string; label: string }[];
  /** Whether people may install packages here (the host's choice). */
  allowInstalls: boolean;
  /** The latest the host said of packages being changed: for an engine, what it says, and when. */
  packageNews: { engine: string; message: string; at: number } | null;
}

/**
 * A package as the workspace has it (0014), and what installing or removing packages came to (`log` always there, and
 * `restart`): the kernel's, the same as run-kit's.
 */
export type { PackageInfo, PackageResult };
