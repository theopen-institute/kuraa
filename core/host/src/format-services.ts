// What the host does for shown types beyond serving their bytes (decision 0219): each format's service (0428 §6: its
// host half's, format-kit's FormatService: LibreOffice, for office documents), opened for this workspace the first time
// its routes are asked here, where the host has its type, and closed when the host stops. Its routes are under
// /api/formats/<type>/<path>; what it reads and writes is only ever files of its own type in the workspace, never
// through a link, and what it writes is committed as the host commits anything, in the file's space.
import { lstat, readFile } from 'node:fs/promises';
import type { FormatDownload, FormatResponse, FormatRoute, FormatService, FormatServiceSession } from '@kuraa-writer/format-kit/host';
import { shownTypeFor } from '@kuraa-writer/kernel';
import type { HostPorts } from './host-ports.js';
import { creditFor } from './committer.js';
import { HttpError } from './base/errors.js';
import { writeAtomic } from './base/files.js';
import { workspaceFile } from './writing.js';

/** What the formats' services need of the host (0792 R1: its port). */
type FormatServicesHost = Pick<HostPorts, 'commitIntoSpace' | 'commitPaths' | 'dir' | 'log' | 'peers' | 'relPath' | 'requireWritable' | 'resolvePath' | 'serial' | 'shown' | 'spaceOf' | 'typeFor'>;

/** The media types a route's bytes may be served as (images, shown); anything else is a download. */
const SHOWN = new Set(['image/png', 'image/jpeg', 'image/webp']);

export class FormatServices {
  private readonly sessions = new Map<string, FormatServiceSession>();
  private closed = false;

  constructor(private readonly host: FormatServicesHost, private readonly services: Map<string, FormatService>) {}

  /** What the services fetch when first needed (LibreOffice), listed with the tools, each with the format it is for. */
  downloads(): { component: string; download: FormatDownload }[] {
    return [...this.services].flatMap(([type, s]) => (s.downloads ?? []).map((download) => ({ component: type, download })));
  }

  /** The service for a type the host has, or a 404. */
  private serviceFor(type: string): FormatService {
    const service = this.services.get(type);
    if (!service || !this.host.shown.some((t) => t.id === type)) throw new HttpError(404, `Nothing here serves the format “${type}”.`);
    return service;
  }

  /** Whether a workspace path is a file of a shown type, as the file list says it: no document type claims it, and that shown type does. */
  isOfType(type: string, path: string): boolean {
    return !this.host.typeFor(path) && shownTypeFor(this.host.shown, path)?.id === type;
  }

  private session(type: string): FormatServiceSession {
    if (this.closed) throw new HttpError(503, 'The host is stopping.');
    let s = this.sessions.get(type);
    if (s) return s;
    const service = this.serviceFor(type);
    s = service.open({
      workspace: this.host.dir,
      isOfType: (path) => this.isOfType(type, this.host.relPath(path)),
      read: async (path) => {
        const rel = this.host.relPath(path);
        if (!this.isOfType(type, rel)) throw new Error(`${rel} is not a file of this format.`);
        const { abs } = workspaceFile(this.host, rel);
        return new Uint8Array(await readFile(abs));
      },
      canWrite: async (path) => !this.host.peers || (await this.host.peers.access(this.host.relPath(path))).canWrite,
      write: (path, bytes, o) => this.write(type, path, bytes, o),
      log: (m) => this.host.log(`${service.label}: ${m}`),
    });
    this.sessions.set(type, s);
    return s;
  }

  /** A file of the type written whole and committed, in its space, credited to `by`. */
  private async write(type: string, path: string, bytes: Uint8Array, o: { message: string; by?: { name: string; email: string } | null }): Promise<void> {
    const rel = this.host.relPath(path);
    if (!this.isOfType(type, rel)) throw new Error(`${rel} is not a file of this format.`);
    if (this.host.peers && !(await this.host.peers.access(rel)).canWrite) throw new Error(`You may not change ${rel}.`);
    await this.host.serial(async (turn) => {
      // Not while git is busy outside the app (a rebase, a merge).
      await this.host.requireWritable();
      // resolvePath refuses a path that is, or goes through, a link; a file there must be a plain file.
      const abs = this.host.resolvePath(rel);
      // eslint-disable-next-line kuraa/read-not-absent -- the write was asked for; writeAtomic fails on a folder
      const there = await lstat(abs).catch(() => null);
      if (there && !there.isFile()) throw new Error(`${rel} is not a plain file.`);
      // Whole or not at all, with the permissions the file had (git would commit a change of mode).
      await writeAtomic(abs, Buffer.from(bytes));
      const coAuthors = creditFor(o.by ? { name: o.by.name, email: o.by.email, color: '#888888' } : null);
      const space = this.host.spaceOf(rel) ?? (this.host.peers ? await this.host.peers.spaceForNew(rel) : null);
      if (space) await this.host.commitIntoSpace(turn, space, [rel], o.message, coAuthors);
      else await this.host.commitPaths(turn, [rel], o.message, coAuthors);
    });
  }

  /** A request to one of a type's routes. */
  async route(type: string, method: FormatRoute['method'], path: string, query: URLSearchParams, body: unknown, person: { name: string; email: string } | null, signal: AbortSignal): Promise<FormatResponse> {
    const s = this.session(type);
    const r = s.routes.find((x) => x.method === method && x.path === path);
    if (!r) throw new HttpError(404, 'No such route');
    try {
      return await r.handle({ method, path, query, body, person, signal });
    } catch (e) {
      if (e instanceof HttpError) throw e;
      // A status of its own (410: that document is no longer open here), with its words.
      const status = (e as { status?: unknown }).status;
      if (typeof status === 'number' && status >= 400 && status < 600) throw new HttpError(status, (e as Error).message);
      // In words for people, as a service says why.
      throw new HttpError(500, (e as Error).message || 'The format service failed.');
    }
  }

  /** Whether bytes of this type are shown (an image) rather than downloaded. */
  static shown(type: string | undefined): boolean {
    return !!type && SHOWN.has(type);
  }

  /** Close every session (each saves what it holds first, as it sees fit). */
  async close(): Promise<void> {
    this.closed = true;
    const all = [...this.sessions.values()];
    this.sessions.clear();
    await Promise.all(all.map(async (s) => {
      try {
        await s.close?.();
      } catch (e) {
        this.host.log(`a format service did not close: ${(e as Error).message}`);
      }
    }));
  }
}
