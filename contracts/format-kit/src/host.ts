// A shown type's service in the host (0428 §6, 0219): what the host does for its files beyond serving their bytes,
// office's LibreOffice, with routes under `/api/formats/<type>/…` that its view asks (`FormatViewContext.request`). Not
// a provider contract: one service per shown type, nothing interchangeable, so no broker; the format's own host half,
// as `merge` is what the host does for a document type's files. Given in the format's host half:
// `defineFormat({ type, service })`, made here. Host halves alone import it.
import type { Acknowledgment, FileVersion, Format } from './index.js';

/**
 * What a service fetches when it is first needed (0219: LibreOffice), kept once per computer: declared as a feature's
 * host part declares one (feature-kit's `Download`, 0427 §5, the same shape), listed with the tools (Settings ›
 * Components), fetched when asked, one download of each at a time for the whole computer.
 */
export interface FormatDownload {
  /** A short id: 'libreoffice'. The same id is one download, whoever declares it. */
  id: string;
  /** Its name, as people know it: 'LibreOffice'. */
  label: string;
  /** A sentence on what it is for (the Components panel). */
  description: string;
  version: string;
  /** Roughly how much it downloads, in bytes. */
  downloadBytes: number;
  /** Whether it is on this computer: its size there and when it came, or null. */
  present(): Promise<{ size: number; at: string } | null>;
  /** Fetch it (checked), saying how far it has come, in plain words. */
  fetch(o: { progress(message: string): void; signal?: AbortSignal }): Promise<void>;
  /** Remove what was fetched (a copy something else carries stays). */
  remove(): Promise<void>;
}

/**
 * What the host does for a shown type (0198), beyond serving its file's bytes: routes of its own, under
 * `/api/formats/<type>/<path>`, for that type's view in the page to ask (0219: office documents, edited by
 * LibreOffice in the host), and what it fetches when first needed. What it may do is its manifest's `may`:
 * `workspace.edit` to write and commit a file, `network` for its downloads.
 */
export interface FormatService {
  /** What people call it: 'LibreOffice'. */
  label: string;
  /** What it fetches when first needed, listed with the tools whether or not code runs here (as a renderer's, 0135). */
  downloads?: FormatDownload[];
  /**
   * The open-source projects it rests on, for Settings › Acknowledgments (0267): a library it brings, or a program it
   * runs where it is installed (`group: 'programs'`). Shown while it is loaded.
   */
  acknowledges?: Acknowledgment[];
  /** Opened for a workspace the first time its routes are asked there, where the host has the type; closed when the host stops. */
  open(ctx: FormatServiceContext): FormatServiceSession;
}

/** What the host gives a format service for one workspace. */
export interface FormatServiceContext {
  /** The workspace's folder, as an id for what the service keeps per workspace (never to read or write in: `read`, `write`). */
  readonly workspace: string;
  /** Whether a workspace path is a file of its type, there and on (by its name, as the file list says). */
  isOfType(path: string): boolean;
  /** A file's bytes: a plain file in the workspace, never through a link, nor in .git. Rejects, in words for people. */
  read(path: string): Promise<Uint8Array>;
  /**
   * A file's bytes as they were in a commit of its history, by its path then, for a past version shown
   * (`FormatViewContext.version`). Rejects, in words for people, where it was not there.
   * @since kuraa.format 4.24
   */
  readAt(version: FileVersion): Promise<Uint8Array>;
  /** Whether this host's person may change a file (a member who may only read it may not). */
  canWrite(path: string): Promise<boolean>;
  /**
   * Write a file of its type whole, in place of what is there (or anew), and commit it, credited to `by`, in its
   * space. Rejects, in words for people, where it is not of its type, the person may not change it, or git is busy
   * outside the app.
   * @may workspace.edit
   */
  write(path: string, bytes: Uint8Array, o: { message: string; by?: { name: string; email: string } | null }): Promise<void>;
  /**
   * Its component's options (its manifest's `options`), as the device's owner set them on its page in Settings ›
   * Components, its defaults where they set none: read as each is needed, as they may change meanwhile.
   * @since kuraa.format 4.15
   */
  options(): Readonly<Record<string, unknown>>;
  log(message: string): void;
}

/** A format service opened for one workspace. */
export interface FormatServiceSession {
  routes: FormatRoute[];
  /**
   * A file is about to be used by another program (1152: opened in another app, dragged out, shown in the Finder; every
   * file under a folder; '' the whole workspace's): what was changed in it here is written to it first, and with `close`
   * it is let go of here too, as the other program may change it, whoever has it open told. Nothing for a file it does
   * not have open. Rejects, in words for people, where what was changed could not be written: it is then still open here.
   * `why` (since 4.24): said to whoever has it open as it is let go of, where it is not another app's to use (a past
   * version restored, 1167).
   * @since kuraa.format 4.20
   */
  handOver?(path: string, o: { close: boolean; why?: string }): Promise<void>;
  close?(): void | Promise<void>;
}

/** A request to one of a format service's routes: /api/formats/<type>/<path>. */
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

/** What a format service's route answers: JSON, or bytes of a type (a tile's PNG). */
export interface FormatResponse {
  status?: number;
  json?: unknown;
  bytes?: Uint8Array;
  /** The bytes' media type: one of the image types (`image/png`, `image/jpeg`, `image/webp`), or else they are a download. */
  type?: string;
}

/** One of a format service's routes. */
export interface FormatRoute {
  method: 'GET' | 'POST';
  /** What follows /api/formats/<type>/: exact. */
  path: string;
  handle(req: FormatRequest): FormatResponse | Promise<FormatResponse>;
}

/** A format's host half, its service checked. */
export interface HostFormat extends Format {
  service?: FormatService;
}

/** A format's host half, its type and service checked: it stamps nothing (0403), the manifest says its version. */
export function defineFormat<F extends HostFormat>(format: F): F {
  return format;
}

/** Whether a format's service is one: what the host takes. */
export function isFormatService(v: unknown): v is FormatService {
  const s = v as Partial<FormatService> | null;
  return !!s && typeof s === 'object' && typeof s.label === 'string' && typeof s.open === 'function';
}
