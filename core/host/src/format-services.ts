// What the host does for shown types beyond serving their bytes (decision 0219): each format's service (0428 §6: its
// host half's, format-kit's FormatService: LibreOffice, for office documents), opened for this workspace the first time
// its routes are asked here, where the host has its type, and closed when the host stops. Its routes are under
// /api/formats/<type>/<path>; what it reads and writes is only ever files of its own type in the workspace, never
// through a link, and what it writes is committed as the host commits anything, in the file's space. What it may do is
// its component's manifest's `may`, as a workspace part's is (1000 K4): `workspace.edit` to write, `network` for its
// downloads; a service no manifest brings may do neither.
import { lstat, readFile } from 'node:fs/promises';
import type { FormatDownload, FormatResponse, FormatRoute, FormatService, FormatServiceContext, FormatServiceSession } from '@kuraa-writer/format-kit/host';
import type { FeatureSettings } from '@kuraa-writer/feature-kit';
import type { FileVersion } from '@kuraa-writer/format-kit';
import { shownTypeFor } from '@kuraa-writer/kernel';
import type { HostPorts } from './host-ports.js';
import { creditFor } from './committer.js';
import { HttpError, NotAllowed } from './base/errors.js';
import { manifestSchema } from './manifest-schema.js';
import { writeAtomic } from './base/files.js';
import { workspaceFile } from './writing.js';
import { openPart, PartClosed, waitedFor } from './part-lifetime.js';

/** What the formats' services need of the host (0792 R1: its port). */
type FormatServicesHost = Pick<HostPorts, 'commitIntoSpace' | 'commitPaths' | 'dir' | 'git' | 'log' | 'peers' | 'relPath' | 'requireWritable' | 'resolvePath' | 'serial' | 'shown' | 'spaceOf' | 'typeFor'>;

/** The media types a route's bytes may be served as (images, shown); anything else is a download. */
const SHOWN = new Set(['image/png', 'image/jpeg', 'image/webp']);

/**
 * What each format's service may do (`FormatService`: "what it may do is its manifest's `may`"), by the type it serves:
 * the `may` of the manifest that brings the format (`brings.formats`); none for a type no manifest brings.
 */
export function formatServicesMay(manifests: readonly unknown[] = []): (type: string) => readonly string[] {
  const may = new Map<string, readonly string[]>();
  for (const m of manifests) {
    const parsed = manifestSchema.safeParse(m);
    if (!parsed.success) continue;
    for (const type of parsed.data.brings?.formats ?? []) may.set(type, parsed.data.may ?? []);
  }
  return (type) => may.get(type) ?? [];
}

export class FormatServices {
  /** Each type's session, once asked for: as it opens, and how its context is closed once it has (1000 K5). */
  private readonly sessions = new Map<string, { ready: Promise<FormatServiceSession>; end(): void }>();
  private closed = false;
  /** The services whose downloads were left out, said once. */
  private readonly unsaid = new Set<string>();

  constructor(private readonly host: FormatServicesHost, private readonly services: Map<string, FormatService>, private readonly mayOf: (type: string) => readonly string[], private readonly optionsOf: (type: string) => FeatureSettings = () => ({})) {}

  /**
   * What the services fetch when first needed (LibreOffice), listed with the tools, each with the format it is for:
   * only a service's whose manifest says it may reach the network (1000 K4), the others left out, said once.
   */
  downloads(): { component: string; download: FormatDownload }[] {
    return [...this.services].flatMap(([type, s]) => {
      if (!s.downloads?.length) return [];
      if (!this.mayOf(type).includes('network')) {
        if (!this.unsaid.has(type)) this.host.log(`${s.label}: its downloads are left out: its manifest does not say it may reach the network ("may": ["network"])`);
        this.unsaid.add(type);
        return [];
      }
      return s.downloads.map((download) => ({ component: type, download }));
    });
  }

  /** Whether a type's service may change files (`workspace.edit`), as its manifest says. */
  private mayEdit(type: string): boolean {
    return this.mayOf(type).includes('workspace.edit');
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

  /** A type's session: opened as every part is (part-lifetime.ts), the first time it is asked for, once. */
  private session(type: string): Promise<FormatServiceSession> {
    if (this.closed) throw new HttpError(503, 'The host is stopping.');
    const there = this.sessions.get(type);
    if (there) return there.ready;
    const service = this.serviceFor(type);
    // Once it has closed (or was no longer waited for), what it writes is refused (1000 K5): a save that comes after the
    // host stopped waiting commits nothing into a host that is closing.
    let ended = false;
    const ctx: FormatServiceContext = {
      workspace: this.host.dir,
      isOfType: (path) => this.isOfType(type, this.host.relPath(path)),
      read: async (path) => {
        const rel = this.host.relPath(path);
        if (!this.isOfType(type, rel)) throw new Error(`${rel} is not a file of this format.`);
        const { abs } = workspaceFile(this.host, rel);
        return new Uint8Array(await readFile(abs));
      },
      readAt: async ({ commit, path }) => {
        const rel = this.host.relPath(path);
        const bytes = /^[0-9a-f]{4,40}$/.test(commit) && this.isOfType(type, rel) ? await this.host.git.fileAt(commit, rel) : null;
        if (!bytes) throw new Error(`${rel} is not in that version.`);
        return new Uint8Array(bytes);
      },
      canWrite: async (path) => this.mayEdit(type) && (!this.host.peers || (await this.host.peers.access(this.host.relPath(path))).canWrite),
      write: async (path, bytes, o) => {
        if (ended) throw new PartClosed();
        return this.write(type, path, bytes, o);
      },
      options: () => this.optionsOf(type),
      log: (m) => this.host.log(`${service.label}: ${m}`),
    };
    let made: FormatServiceSession | undefined;
    let failure: unknown;
    const opened = openPart<FormatServiceSession>(() => service.open(ctx), {
      maker: `${service.label}: its service's open()`,
      log: (m) => this.host.log(m),
      wanted: () => !this.closed,
      take: (s) => {
        made = s;
      },
      failed: (e) => {
        failure = e;
      },
    }).then(() => {
      if (made) return made;
      // Not opened: asked again next time.
      this.sessions.delete(type);
      throw failure ?? (this.closed ? new HttpError(503, 'The host is stopping.') : new Error(`${service.label}: its service gave no session`));
    });
    this.sessions.set(type, { ready: opened, end: () => void (ended = true) });
    return opened;
  }

  /**
   * A file (each under a folder; '' all) about to be used by another program (1152): every session that has it open
   * writes what was changed in it, and with `close` lets go of it.
   */
  async handOver(path: string, o: { close: boolean; why?: string }): Promise<void> {
    for (const { ready } of [...this.sessions.values()]) {
      // One that never opened has no file open.
      const session = await ready.catch(() => null);
      await session?.handOver?.(path, o);
    }
  }

  /** A file of the type written whole and committed, in its space, credited to `by`. */
  private async write(type: string, path: string, bytes: Uint8Array, o: { message: string; by?: { name: string; email: string } | null }): Promise<void> {
    const rel = this.host.relPath(path);
    if (!this.mayEdit(type)) throw new NotAllowed(`${this.services.get(type)?.label ?? type} writes ${rel} without its manifest saying it may ("may": ["workspace.edit"]).`);
    if (!this.isOfType(type, rel)) throw new Error(`${rel} is not a file of this format.`);
    await this.put(rel, bytes, o);
  }

  /**
   * A file shown as it is made what it was in a commit (1167), as a save of this person's: what a service has open of it
   * is written first, so that it is in the history too, and let go of.
   */
  async restore(path: string, version: FileVersion, by: { name: string; email: string } | null): Promise<void> {
    const rel = this.host.relPath(path);
    if (this.host.typeFor(rel)) throw new HttpError(409, `${rel} is a document: its text is restored where it is open.`);
    const bytes = await this.host.git.fileAt(version.commit, this.host.relPath(version.path));
    if (!bytes) throw new HttpError(404, 'Not found at that commit');
    const name = rel.slice(rel.lastIndexOf('/') + 1);
    await this.handOver(rel, { close: true, why: 'an earlier version was restored.' });
    await this.put(rel, new Uint8Array(bytes), { message: `Restore an earlier version of ${name}`, by });
  }

  /** A file written whole and committed, in its space, credited to `by`, where this person may change it. */
  private async put(rel: string, bytes: Uint8Array, o: { message: string; by?: { name: string; email: string } | null }): Promise<void> {
    if (this.host.peers && !(await this.host.peers.access(rel)).canWrite) throw new NotAllowed(`You may not change ${rel}.`);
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
    const s = await this.session(type);
    const r = s.routes.find((x) => x.method === method && x.path === path);
    if (!r) throw new HttpError(404, 'No such route');
    try {
      return await r.handle({ method, path, query, body, person, signal });
    } catch (e) {
      if (e instanceof HttpError) throw e;
      // What its manifest does not say it may (1000 K4).
      if (e instanceof NotAllowed) throw new HttpError(403, e.message, e);
      // A status of its own (410: that document is no longer open here), with its words.
      const status = (e as { status?: unknown }).status;
      if (typeof status === 'number' && status >= 400 && status < 600) throw new HttpError(status, (e as Error).message, e);
      // In words for people, as a service says why.
      throw new HttpError(500, (e as Error).message || 'The format service failed.', e);
    }
  }

  /** Whether bytes of this type are shown (an image) rather than downloaded. */
  static shown(type: string | undefined): boolean {
    return !!type && SHOWN.has(type);
  }

  /**
   * Close every session (each saves what it holds first, as it sees fit), each waited for no longer than the limit
   * (part-lifetime.ts, 1000 A8): one that never answers (LibreOffice, saving) holds the host's closing no longer.
   */
  async close(): Promise<void> {
    this.closed = true;
    const all = [...this.sessions.values()];
    this.sessions.clear();
    // One still opening, closed once it has (or as it comes, by openPart: no longer wanted), in the same time.
    await Promise.all(all.map(async ({ ready, end }) => {
      await waitedFor(async () => (await ready.catch(() => undefined))?.close?.(), (why) => this.host.log(`a format service did not close: ${why}`), 'still closing');
      end();
    }));
  }
}
