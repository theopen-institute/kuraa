// The core's service points to page halves (0468): a token each, so that `ctx.service(KURAA_RENDERS)` gives the
// service's type, as a contribution point's token gives its contributions'. The page always gives these (a page half
// whose manifest names one has it, never null), which `always` says to `ctx.service`'s types. Their versions are in
// POINTS; the rooms', the formats', the blocks' and the sync state's tokens are beside their types (rooms.ts,
// formats.ts, sync.ts).
//
// Plain data: no Node, no DOM.
import { servicePoint, type ServicePoint } from '@kuraa-writer/feature-kit';
import type { BackupService, CodeService, DocumentService, PublicationService, RenderService, ToolService } from './index.js';

/** A service point of the core's that the page always gives. @since kuraa.page 6.0 */
export type CoreServicePoint<T extends object> = ServicePoint<T> & { readonly always: true };

/** A core service point's token (page-kit's own). */
export const coreServicePoint = <T extends object>(id: string, version: number): CoreServicePoint<T> => Object.freeze({ ...servicePoint<T>(id, version), always: true as const });

/** `kuraa.documents` 1.x, a service point of the core's, always given: documents, whether open or not (0096). @since kuraa.documents 1.0 */
export const KURAA_DOCUMENTS = coreServicePoint<DocumentService>('kuraa.documents', 1);
/** `kuraa.renders` 1.x, a service point of the core's, always given: a document's renders (0089); 1.1 your name in them (0484). @since kuraa.renders 1.0 */
export const KURAA_RENDERS = coreServicePoint<RenderService>('kuraa.renders', 1);
/** `kuraa.tools` 1.x, a service point of the core's, always given: the tools a render needs (0045). @since kuraa.tools 1.0 */
export const KURAA_TOOLS = coreServicePoint<ToolService>('kuraa.tools', 1);
/** `kuraa.code` 1.x, a service point of the core's, always given: a document's code (0092). @since kuraa.code 1.0 */
export const KURAA_CODE = coreServicePoint<CodeService>('kuraa.code', 1);
/** `kuraa.publications` 1.x, a service point of the core's, always given: a document's pages published (0268, 0328). @since kuraa.publications 1.0 */
export const KURAA_PUBLICATIONS = coreServicePoint<PublicationService>('kuraa.publications', 1);
/** `kuraa.backups` 1.x, a service point of the core's, always given: your personal backups of the open workspace (0422). @since kuraa.backups 1.0 */
export const KURAA_BACKUPS = coreServicePoint<BackupService>('kuraa.backups', 1);
