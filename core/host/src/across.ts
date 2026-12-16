// What the core does across the person's workspaces on this device (0629), on the hub's list of them (WorkspacesHere):
// a file or folder moved to another (0393, move-across.ts), and documents imported from another (0415, imports.ts):
// imported, how an import stands against its source, updated by hand, and the person's comments on imports sent back.
// Out of the hub, kept apart within the core: imports need what a part is not given (a document's blobs and its log at
// a commit, its open room committed first, files made byte for byte in the core's own folder, each companion's
// component asked to send a comment back), so they stay the core's.
import type { PresenceUser } from '@kuraa-writer/session/server';
import { HttpError } from './base/errors.js';
import { importDocument, importsIn, importStanding, isSourceOf, readImport, sendComments, updateImport, type ImportedHere, type ImportStanding } from './imports.js';
import { moveAcross, moveAllAcross, type MovedAcross, type MovedAllAcross } from './move-across.js';
import type { OpenWorkspace, WorkspacesHere } from './workspaces-here.js';

/** Your comments on a workspace's imports sent back this long after a commit there: once for a burst of them. */
const SEND_BACK_MS = 2_000;
/** And this long after it opens. */
const SEND_BACK_FIRST_MS = 10_000;
/** And again this long after, where the document was open where they go. */
const SEND_BACK_LATER_MS = 30_000;

export class Across {
  /** What was last sent back of your own files beside each workspace's imports (0415, step 3), by workspace. */
  private readonly sentBack = new Map<string, Map<string, string | null>>();
  private readonly sendTimers = new Map<string, ReturnType<typeof setTimeout>>();
  /** Sending back from a workspace: one run at a time, and one more after it where it was asked for meanwhile. */
  private readonly sending = new Map<string, { again: boolean }>();
  private closed = false;

  constructor(private readonly here: WorkspacesHere, private readonly log: (m: string) => void) {
    here.on((change) => {
      if (change.kind === 'opened') {
        const w = here.open(change.workspace);
        if (!w) return;
        // Your comments on its imports sent back to where they are from (0415, step 3): after each commit, and as it opens.
        w.host.onRefsChanged(() => this.sendBackSoon(w.id));
        this.sendBackSoon(w.id, SEND_BACK_FIRST_MS);
      }
      // What was sent back from its imports goes with it (0613 L22).
      if (change.kind === 'removed') this.sentBack.delete(change.workspace);
    });
  }

  /** Nothing more sent back: the hub is closing. */
  close(): void {
    this.closed = true;
    for (const t of this.sendTimers.values()) clearTimeout(t);
    this.sendTimers.clear();
  }

  /** A file or folder moved into a folder ('' the top) of another of the hub's (0393): where it went, and what it left. */
  async moveAcross(fromId: string, path: string, toId: string, folder: string): Promise<MovedAcross> {
    const { a, b } = this.movingBetween(fromId, toId);
    return moveAcross(a.host, path, b.host, folder, { from: a.name, to: b.name });
  }

  /** Several files and folders chosen together (0150) moved into a folder ('' the top) of another of the hub's (0393). */
  async moveAllAcross(fromId: string, paths: string[], toId: string, folder: string): Promise<MovedAllAcross> {
    const { a, b } = this.movingBetween(fromId, toId);
    return moveAllAcross(a.host, paths, b.host, folder, { from: a.name, to: b.name });
  }

  /** The two workspaces a move goes between, open, and not one. */
  private movingBetween(fromId: string, toId: string) {
    if (fromId === toId) throw new HttpError(400, 'That is the workspace it is in: move it within it');
    return { a: this.here.opened(fromId), b: this.here.opened(toId) };
  }

  /** A document of one workspace imported into another of the hub's (0415): the import's path there, and the id a link names it by. */
  async importAcross(fromId: string, path: string, toId: string, by: PresenceUser | null): Promise<ImportedHere> {
    if (fromId === toId) throw new HttpError(400, 'That is a document of this workspace: link to it as it is');
    const a = this.here.opened(fromId);
    const b = this.here.opened(toId);
    return importDocument(a.host, path, b.host, { names: { from: a.name, to: b.name }, by, me: b.host.features.person() });
  }

  /** The hub's open workspace an import in `toId` is from, if this device holds it. */
  private async sourceOfImport(toId: string, path: string): Promise<OpenWorkspace | null> {
    const to = this.here.opened(toId);
    const here = await readImport(to.host, path);
    if (!here) throw new HttpError(404, `${path} is not a document imported from another workspace`);
    for (const w of this.here.others(toId)) if (await isSourceOf(w.host, here.imported)) return w;
    return null;
  }

  /** How an import in `toId` stands against its source (0415, step 2): null where this device does not hold it, or it is not there now. */
  async importStandingOf(toId: string, path: string): Promise<(ImportStanding & { workspace: { id: string; name: string } }) | null> {
    const source = await this.sourceOfImport(toId, path);
    if (!source) return null;
    const standing = await importStanding(source.host, this.here.opened(toId).host, path);
    return standing ? { ...standing, workspace: { id: source.id, name: source.name } } : null;
  }

  /** An import in `toId` taken again from its source, as it is committed there now (0415, step 2). */
  async updateImportOf(toId: string, path: string, by: PresenceUser | null): Promise<{ commit: string; changed: boolean }> {
    const source = await this.sourceOfImport(toId, path);
    if (!source) throw new HttpError(404, 'The workspace it was imported from is not on this device: update it from a device that holds both');
    const to = this.here.opened(toId);
    return updateImport(source.host, to.host, path, { names: { from: source.name, to: to.name }, by, me: to.host.features.person() });
  }

  /** Your comments on a workspace's imports sent back in a moment (0415, step 3): once for a burst of commits. */
  private sendBackSoon(id: string, ms = SEND_BACK_MS): void {
    if (this.closed) return;
    clearTimeout(this.sendTimers.get(id));
    const t = setTimeout(() => {
      this.sendTimers.delete(id);
      void this.sendBackFrom(id);
    }, ms);
    t.unref?.();
    this.sendTimers.set(id, t);
  }

  /**
   * This device's person's comments on the imports in workspace `toId`, sent back to the documents they are from, in
   * the workspaces this device holds (0415, step 3). Where one of those is open there now, asked again in a while.
   */
  async sendBackFrom(toId: string): Promise<void> {
    const running = this.sending.get(toId);
    if (running) {
      running.again = true;
      return;
    }
    const run = { again: false };
    this.sending.set(toId, run);
    let later = false;
    try {
      const w = this.here.open(toId);
      if (!w) return;
      const sent = this.sentBack.get(toId) ?? new Map<string, string | null>();
      this.sentBack.set(toId, sent);
      for (const path of await importsIn(w.host)) {
        try {
          const source = await this.sourceOfImport(toId, path);
          if (source && !(await sendComments(source.host, w.host, path, { names: { to: w.name }, sent }))) later = true;
        } catch (err) {
          this.log(`[${toId}] your comments on ${path} could not be sent back: ${(err as Error).message}`);
        }
      }
    } finally {
      this.sending.delete(toId);
      if (run.again) this.sendBackSoon(toId);
      else if (later) this.sendBackSoon(toId, SEND_BACK_LATER_MS);
    }
  }
}
