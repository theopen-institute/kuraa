// A document's id (0182: `kuraa-document-id` in its header, what a link names it by), given by the core (1000 M6), as a
// folder's order came to be the core's: the convention is the kernel's, and imports across workspaces (0415), the
// workspace's index and every link by id depend on it, so it is not a component's to give. A document made here is
// given one as it is made, in its first version; one that comes with an id keeps it, unless another document here has
// it already (a copy, made in the app or outside it), when it is given one of its own. Which ids are taken is what the
// workspace's index (workspace-index.ts) reads of each document. A workspace whose documents are named by their files
// (0878: `naming: 'file'`, a notes workspace) gives none: its documents have no header to put one in.
import { documentIdFields, documentIdIn, newDocumentId } from '@kuraa-writer/kernel';
import type { Json } from '@kuraa-writer/host-kit';
import type { HostPorts } from './host-ports.js';

/** The fields that carry a document's id: by its name now, and before 0207 (documentIdFields writes both). */
const ID_FIELDS = new Set(Object.keys(documentIdFields('-')));

/** What giving ids needs of the host. */
export type DocumentIdsPort = Pick<HostPorts, 'features' | 'parameters' | 'typeFor' | 'belongsTo' | 'workspaceIndex' | 'log' | 'peers' | 'serial' | 'requireWritable' | 'setHeader' | 'commitPaths' | 'textAt' | 'refFor'>;

/** The id a document's text carries, as its type reads its header; null for none. */
export function idCarried(host: Pick<HostPorts, 'typeFor'>, path: string, text: string): string | null {
  try {
    return documentIdIn(host.typeFor(path)?.header?.read(text));
  } catch {
    return null;
  }
}

/** The ids of a workspace's documents, given and kept unique. */
export class DocumentIds {
  /** Copies on the disk looked at one at a time, in the order they were heard of: the second of two sees the first's. */
  private copies: Promise<void> = Promise.resolve();

  constructor(private readonly host: DocumentIdsPort) {}

  /** Whether a document at this path carries an id: one with a header, not a document's own file, not in a workspace named by its files. */
  private carries(path: string): boolean {
    if (this.host.parameters().naming === 'file') return false;
    return !!this.host.typeFor(path)?.header && this.host.belongsTo(path) === null;
  }

  /** The documents other than `path` that carry `id` now, as the workspace's index reads them. */
  private async others(id: string, path: string): Promise<string[]> {
    return (await this.host.workspaceIndex.documents()).filter((d) => d.id === id && d.path !== path).map((d) => d.path);
  }

  /**
   * The header fields giving a document made here its id, as it is made (`text`: as it is to be written): a new id, or
   * none where it comes with one of its own no other document here has (`taken`: those given the others made with it,
   * which this adds to). None for a document that carries no id (`carries`).
   */
  async fieldsFor(path: string, text: string, taken: Set<string> = new Set()): Promise<Record<string, string | null>> {
    if (!this.carries(path)) return {};
    const own = idCarried(this.host, path, text);
    if (own && !taken.has(own) && !(await this.others(own, path)).length) {
      taken.add(own);
      return {};
    }
    const id = newDocumentId();
    taken.add(id);
    return documentIdFields(id);
  }

  /**
   * The header fields a document made here is given as it is made (0182): those the features in use give
   * (`kuraa.new-document`), and its id, which is the core's alone (fieldsFor), a feature's passed over.
   */
  async newDocumentFields(path: string, text: string, taken?: Set<string>): Promise<Record<string, Json>> {
    const out: Record<string, Json> = {};
    for (const [field, value] of Object.entries(this.host.features.newDocumentFields(path, text))) if (!ID_FIELDS.has(field)) out[field] = value;
    return Object.assign(out, await this.fieldsFor(path, text, taken));
  }

  /**
   * A file changed on the disk outside the app (outside.ts): where it is a copy made on this device (Finder, an
   * editor's Save As) and carries the id of a document still here, it is given one of its own, by this device alone,
   * and committed so. Not a document that carried that id as last committed (changed, not copied: a branch checked out
   * outside the app, or what a merge brought), nor one whose original is gone (moved, not copied).
   */
  copiedOnDisk(path: string): Promise<void> {
    const look = this.copies.then(() => this.lookAtCopy(path)).catch((e: Error) => this.host.log(`${path}, an id of its own: ${e.message}`));
    this.copies = look;
    return look;
  }

  private async lookAtCopy(path: string): Promise<void> {
    if (!this.carries(path)) return;
    const index = this.host.workspaceIndex.service();
    const id = (await index.document(path))?.id ?? null;
    if (!id) return;
    const committed = await this.host.textAt(this.host.refFor(path), path).catch(() => null);
    if (committed !== null && idCarried(this.host, path, committed) === id) return;
    // Each as it is now: one the index read before it moved is not the original.
    let of: string | null = null;
    for (const other of (await this.others(id, path)).sort()) {
      if ((await index.document(other))?.id === id) {
        of = other;
        break;
      }
    }
    if (!of) return;
    if (this.host.peers && !(await this.host.peers.access(path)).canWrite) return;
    await this.host.serial(async (turn) => {
      await this.host.requireWritable();
      if (await this.host.setHeader(turn, path, documentIdFields(newDocumentId()))) await this.host.commitPaths(turn, [path], `Give ${path} an id of its own: it was a copy of ${of}`);
    });
  }
}
