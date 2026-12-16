// The person's workspaces on this device (0629): the hub's list and the hosts it has open, said once for whatever works
// across them. In the core: moves between workspaces (0393), imports (0415, across.ts) and the other workspaces' export
// styles (0471, other-styles.ts). To person parts, as the core's `kuraa.workspaces` service: the list, events as one
// opens, closes, is renamed or taken off it, or the person leaves the device, and reading and changing an open one's
// files through its own host's checks (paths resolved within it, never through a link; what this device's person may
// change there), each as the part's manifest says it may (`workspaces.read`, `workspaces.edit`).
//
// Only a hub that is its person's own makes one (never a server's, whose workspaces are other people's; never a server device's).
import type { WorkspaceDocument, WorkspaceHere, WorkspacesChange, WorkspacesService } from '@kuraa-writer/host-kit';
import { shownTypeFor } from '@kuraa-writer/kernel';
import { readWorkspaceFile } from '@kuraa-writer/run-kit/node';
import { HttpError, NotAllowed } from './base/errors.js';
import { utf8OrNull } from './feature-disk.js';
import { editablePath, featurePath } from './feature-paths.js';
import type { HostPorts } from './host-ports.js';
import { workspaceKeys } from './imports.js';

/** A workspace open here, as the others reach it: by every port of its host (0792 R1), to read, import and move across. */
export type HereHost = HostPorts;

/** The most of a document read for its words, as the workspace's index reads it: a larger one has none (''). */
const MOST_READ = 4 * 1024 * 1024;

/** What the hub gives it: its list, the hosts it has open, which are opening, and its log. */
export interface WorkspacesHerePort {
  /** The list, in its order. */
  entries(): readonly { id: string; name: string }[];
  /** A server's workspace its owner took it out of (0121): not among them. */
  removed?(id: string): boolean;
  /** An open workspace's host. */
  host(id: string): HereHost | undefined;
  /** Still opening. */
  opening(id: string): boolean;
  log(message: string): void;
}

/** A workspace of the list, open here: its id, its host and its name. */
export interface OpenWorkspace {
  id: string;
  host: HereHost;
  name: string;
}

/** The person's workspaces on this device: the hub's. */
export class WorkspacesHere {
  private readonly told = new Set<(change: WorkspacesChange) => void | Promise<void>>();

  constructor(private readonly port: WorkspacesHerePort) {}

  private listed() {
    return this.port.entries().filter((e) => !this.port.removed?.(e.id));
  }

  /** A workspace of the list, open here; null where it is not. */
  open(id: string): OpenWorkspace | null {
    const e = this.listed().find((x) => x.id === id);
    const host = e ? this.port.host(id) : undefined;
    return e && host ? { id, host, name: e.name } : null;
  }

  /** A workspace of the list, open here; refused where it is still opening, or not on the list. */
  opened(id: string): OpenWorkspace {
    const w = this.open(id);
    if (w) return w;
    const opening = this.port.opening(id);
    throw new HttpError(opening ? 503 : 404, opening ? 'That workspace is still opening' : `No workspace ${id}`);
  }

  /** The workspaces open here but one. */
  others(id: string): OpenWorkspace[] {
    return this.listed().flatMap((e) => (e.id === id ? [] : (this.open(e.id) ?? [])));
  }

  /** The open workspace with this key (its own ID, or `root-…`: 0415), but `except`; null where none is here. */
  async withKey(key: string, o: { except?: string } = {}): Promise<OpenWorkspace | null> {
    for (const e of this.listed()) {
      const w = e.id === o.except ? null : this.open(e.id);
      if (w && (await workspaceKeys(w.host)).includes(key)) return w;
    }
    return null;
  }

  /** Every workspace of the list, as `kuraa.workspaces` lists them. */
  async list(): Promise<WorkspaceHere[]> {
    const out: WorkspaceHere[] = [];
    for (const e of this.listed()) {
      const host = this.port.host(e.id);
      out.push({ id: e.id, name: e.name, keys: host ? await workspaceKeys(host).catch(() => []) : [], open: !!host });
    }
    return out;
  }

  /** Be told of each change. Returns how to stop. */
  on(fn: (change: WorkspacesChange) => void | Promise<void>): () => void {
    this.told.add(fn);
    return () => void this.told.delete(fn);
  }

  /** Each listener told, and waited for (`waitMs` at most); one that throws is logged. */
  async tell(change: WorkspacesChange, o: { waitMs?: number } = {}): Promise<void> {
    const all = Promise.all([...this.told].map(async (fn) => {
      try {
        await fn(change);
      } catch (e) {
        this.port.log(`told of the workspaces here (${change.kind}): ${(e as Error).message}`);
      }
    }));
    if (o.waitMs === undefined) return void (await all);
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([all, new Promise<void>((r) => (timer = setTimeout(r, o.waitMs)))]);
    clearTimeout(timer);
  }

  /**
   * The `kuraa.workspaces` service as one feature's person part is given it: each member checked against what its
   * manifest says it may (`may`, which throws), its listeners stopped as the part closes (`stops`).
   */
  serviceFor(may: (entry: string, doing: string) => void, stops: (() => void)[]): WorkspacesService {
    const opened = (id: string) => this.opened(id).host;
    return {
      list: () => this.list(),
      on: (fn) => {
        const stop = this.on(fn);
        stops.push(stop);
        return stop;
      },
      documents: async (workspace) => {
        may('workspaces.read', 'reads your workspaces on this device');
        const host = opened(workspace);
        const out: WorkspaceDocument[] = [];
        for (const doc of await host.workspaceIndex.documents()) {
          const stamp = host.workspaceIndex.stampOf(doc.path);
          if (stamp !== undefined) out.push({ ...doc, stamp });
        }
        return out;
      },
      read: async (workspace, given, o) => {
        may('workspaces.read', 'reads your workspaces on this device');
        const host = opened(workspace);
        const path = featurePath(given);
        // As its own host's parts read it (WorkspaceContext.read): null for a link, a folder, bytes not in UTF-8, a
        // file shown as it is (0198).
        if (path === null || (!host.typeFor(path) && shownTypeFor(host.shown, path))) return null;
        if (o?.live) {
          const live = await host.liveTextOf(path).catch(() => undefined);
          if (live !== undefined) return o.maxBytes !== undefined && Buffer.byteLength(live) > o.maxBytes ? null : live;
        }
        try {
          return utf8OrNull(await host.readPlainPath(path, o?.maxBytes));
        } catch {
          return null;
        }
      },
      words: async (workspace, given) => {
        may('workspaces.read', 'reads your workspaces on this device');
        const host = opened(workspace);
        const path = featurePath(given);
        const type = path === null ? undefined : host.typeFor(path);
        if (path === null || !type) return null;
        let text = await host.liveTextOf(path).catch(() => undefined);
        if (text === undefined) {
          const bytes = await readWorkspaceFile(host.dir, path).catch(() => null);
          if (!bytes) return null;
          // One too large to read whole is found by its title alone, as the workspace's index lists it.
          if (bytes.length > MOST_READ) return '';
          text = bytes.toString('utf8');
        }
        try {
          const doc = type.parse(text).doc;
          return doc.textBetween(0, doc.content.size, '\n', ' ');
        } catch {
          return text;
        }
      },
      edit: async (workspace, given, change, o) => {
        may('workspaces.edit', `changes ${given} in a workspace of yours`);
        const w = this.opened(workspace);
        return w.host.editFile(editablePath(given, 'A part for you'), change, { message: o.message, by: o.by ?? null });
      },
    };
  }
}

/**
 * A hub's open hosts, by workspace id (any value kept for each), telling as one is put in (opened) or taken out
 * (closed), wherever the hub does it.
 */
export class OpenHosts<V> extends Map<string, V> {
  private told: ((change: { kind: 'opened' | 'closed'; workspace: string }) => void) | null = null;

  /** Who is told from now on. */
  telling(fn: (change: { kind: 'opened' | 'closed'; workspace: string }) => void): this {
    this.told = fn;
    return this;
  }

  override set(id: string, value: V): this {
    super.set(id, value);
    this.told?.({ kind: 'opened', workspace: id });
    return this;
  }

  override delete(id: string): boolean {
    const had = super.delete(id);
    if (had) this.told?.({ kind: 'closed', workspace: id });
    return had;
  }

  override clear(): void {
    const ids = [...this.keys()];
    super.clear();
    for (const id of ids) this.told?.({ kind: 'closed', workspace: id });
  }
}

/** A part's manifest's "may", checked as a workspace part's is (0417 §9): refused, saying which entry it needs. */
export function mayOf(feature: string, mays: readonly string[]): (entry: string, doing: string) => void {
  return (entry, doing) => {
    if (!mays.includes(entry)) throw new NotAllowed(`The feature ${feature} ${doing} without its manifest saying it may ("may": ["${entry}"]).`);
  };
}
