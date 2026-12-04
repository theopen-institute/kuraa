// Format services (run.formats, 0326): what the host does for shown types beyond serving their bytes (decision 0219).
// Its version is `RUN_KINDS.formats`: what is added here is marked `@since run.formats 1.n`.
import type { RendererDownload } from './code.js';

// ---------------------------------------------------------------------------
// Format services (decision 0219)

/**
 * What the host does for a shown type (0198), beyond serving its file's bytes: routes of its own, under
 * `/api/formats/<type>/<path>`, for that type's view in the page to ask (0219: office documents, edited by
 * LibreOffice in the host), and what it fetches when first needed. @since 1.2
 */
export interface FormatService {
  /** The id of the shown type it serves ('office'): its routes' paths are under it. */
  type: string;
  /** What people call it: 'LibreOffice'. */
  label: string;
  /** What it fetches when first needed, listed with the tools whether or not code runs here (as a renderer's, 0135). */
  downloads?: RendererDownload[];
  /** Opened for a workspace the first time its routes are asked there, where the host has the type; closed when the host stops. */
  open(ctx: FormatServiceContext): FormatServiceSession;
}

/** What the host gives a format service for one workspace. @since 1.2 */
export interface FormatServiceContext {
  /** The workspace's folder, as an id for what the service keeps per workspace (never to read or write in: `read`, `write`). */
  readonly workspace: string;
  /** Whether a workspace path is a file of its type, there and on (by its name, as the file list says). */
  isOfType(path: string): boolean;
  /** A file's bytes: a plain file in the workspace, never through a link, nor in .git. Rejects, in words for people. */
  read(path: string): Promise<Uint8Array>;
  /** Whether this host's person may change a file (a member who may only read it may not). */
  canWrite(path: string): Promise<boolean>;
  /**
   * Write a file of its type whole, in place of what is there (or anew), and commit it, credited to `by`, in its
   * space. Rejects, in words for people, where it is not of its type, the person may not change it, or git is busy
   * outside the app.
   */
  write(path: string, bytes: Uint8Array, o: { message: string; by?: { name: string; email: string } | null }): Promise<void>;
  log(message: string): void;
}

/** A format service opened for one workspace. @since 1.2 */
export interface FormatServiceSession {
  routes: FormatRoute[];
  close?(): void | Promise<void>;
}

/** A request to one of a format service's routes: /api/formats/<type>/<path>. @since 1.2 */
export interface FormatRequest {
  method: FormatRoute['method'];
  /** What follows /api/formats/<type>/. */
  path: string;
  query: URLSearchParams;
  /** The JSON body, if any. */
  body: unknown;
  /** Who asked, as the page says (absent if it says nothing). */
  person: { name: string; email: string } | null;
  /** Aborted when the request is (the page went away): a long poll stops waiting. */
  signal: AbortSignal;
}

/** What a format service's route answers: JSON, or bytes of a type (a tile's PNG). @since 1.2 */
export interface FormatResponse {
  status?: number;
  json?: unknown;
  bytes?: Uint8Array;
  /** The bytes' media type: one of the image types (`image/png`, `image/jpeg`, `image/webp`), or else they are a download. */
  type?: string;
}

/** @since 1.2 */
export interface FormatRoute {
  method: 'GET' | 'POST';
  /** What follows /api/formats/<type>/: exact. */
  path: string;
  handle(req: FormatRequest): FormatResponse | Promise<FormatResponse>;
}
