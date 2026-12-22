// The core's service points to page halves (0468): a token each, so that `ctx.service(KURAA_RENDERS)` gives the
// service's type, as a contribution point's token gives its contributions'. The page always gives these (a page half
// whose manifest names one has it, never null), which `always` says to `ctx.service`'s types. Their versions are in
// POINTS; each token is beside its types (documents.ts, renders.ts, tools.ts, code.ts, publications.ts, backups.ts,
// running.ts, rooms.ts, formats.ts, sync.ts; 0792 R7), made here. And the host's services as one object (`CoreHost`).
//
// Plain data: no Node, no DOM.
import { servicePoint, type ServicePoint } from '@kuraa-writer/feature-kit';
import type { BackupService } from './backups.js';
import type { CodeService2 } from './code.js';
import type { DocumentService } from './documents.js';
import type { PublicationService } from './publications.js';
import type { RenderService } from './renders.js';
import type { RunningService } from './running.js';
import type { ToolService } from './tools.js';

/** A service point of the core's that the page always gives. @since kuraa.page 6.0 */
export type CoreServicePoint<T extends object> = ServicePoint<T> & { readonly always: true };

/** A core service point's token (page-kit's own). */
export const coreServicePoint = <T extends object>(id: string, version: number): CoreServicePoint<T> => Object.freeze({ ...servicePoint<T>(id, version), always: true as const });

/**
 * The host's own services offered to components (0089, 0091), each a group of
 * the core's calls: what a component may ask of the host besides its own
 * routes. A feature's manifest names which it uses (`kuraa.renders`, 0403);
 * one it does not name is not given it (using it throws, saying so). Each call
 * rejects as the client's own calls do.
 */
export interface CoreHost {
  renders: RenderService;
  tools: ToolService;
  code: CodeService2;
  /** What the open workspace's host runs, and its routes for running code (1000 M2). @since kuraa.running 1.0 */
  running: RunningService;
  documents: DocumentService;
  /** A document's pages published (0268, 0328). */
  publications: PublicationService;
  /** Your personal backups of the open workspace (0422). */
  backups: BackupService;
}

/** A service of the host's (CoreHost), by name. */
export type CoreService = keyof CoreHost;
