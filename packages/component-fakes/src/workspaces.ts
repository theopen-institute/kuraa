// The core's `kuraa.workspaces` (0629), in memory: the person's workspaces on a device as the test gives them, each with
// its documents (their title, stamp and words), changed by the test as the hub would change them, its listeners told.
import type { Person } from '@kuraa-writer/feature-kit';
import type { WorkspaceDocument, WorkspacesChange, WorkspacesService } from '@kuraa-writer/host-kit';
import { EVERY_MAY, refusal } from './base.js';

/** A document of a fake workspace: its title, what it was read as, and its words (its text, as `read` gives it too). */
export interface FakeWorkspaceDocument {
  title: string | null;
  stamp: string;
  text: string;
}

/** A fake workspace: its id, name, keys, whether it is open, and its documents by path. */
export interface FakeWorkspace {
  id: string;
  name: string;
  keys?: string[];
  open?: boolean;
  documents?: { [path: string]: FakeWorkspaceDocument };
}

/** What a fake `kuraa.workspaces` is told. */
export interface FakeWorkspacesOptions {
  /** The feature asking, for its refusals. */
  feature?: string;
  workspaces?: FakeWorkspace[];
  /** What its manifest says it may (every entry where unsaid). */
  may?: readonly string[];
}

/** A fake `kuraa.workspaces`, and what the test reads of it and does to it. */
export interface FakeWorkspaces extends WorkspacesService {
  /** The workspaces, as the test changes them (a document added, a stamp changed, one closed). */
  readonly workspaces: FakeWorkspace[];
  /** Each edit made (`edit`), in order. */
  readonly edits: { workspace: string; path: string; text: string | null; message: string; by: Person | null }[];
  /** A change told to its listeners (as the hub tells one), each waited for. */
  tell(change: WorkspacesChange): Promise<void>;
}

/** The core's `kuraa.workspaces`, faked. Given to a fake context by name (`services: { workspaces: fakeWorkspaces() }`). */
export function fakeWorkspaces(o: FakeWorkspacesOptions = {}): FakeWorkspaces {
  const workspaces = o.workspaces ?? [];
  const may = o.may ?? EVERY_MAY;
  const feature = o.feature ?? 'test';
  const check = (entry: string, doing: string) => {
    if (!may.includes(entry)) throw refusal(feature, entry, doing);
  };
  const told = new Set<(change: WorkspacesChange) => void | Promise<void>>();
  const edits: FakeWorkspaces['edits'] = [];
  const opened = (id: string) => {
    const w = workspaces.find((x) => x.id === id);
    if (!w || w.open === false) throw new Error(w ? 'That workspace is still opening' : `No workspace ${id}`);
    w.documents ??= {};
    return w as FakeWorkspace & { documents: { [path: string]: FakeWorkspaceDocument } };
  };
  return {
    workspaces,
    edits,
    list: async () => workspaces.map((w) => ({ id: w.id, name: w.name, keys: w.open === false ? [] : [...(w.keys ?? [])], open: w.open !== false })),
    on: (fn) => (told.add(fn), () => void told.delete(fn)),
    documents: async (id) => {
      check('workspaces.read', 'reads your workspaces on this device');
      return Object.entries(opened(id).documents).map(([path, d]): WorkspaceDocument => ({ path, title: d.title, id: null, fields: {}, headings: [], links: [], stamp: d.stamp }));
    },
    read: async (id, path) => {
      check('workspaces.read', 'reads your workspaces on this device');
      return opened(id).documents[path]?.text ?? null;
    },
    words: async (id, path) => {
      check('workspaces.read', 'reads your workspaces on this device');
      return opened(id).documents[path]?.text ?? null;
    },
    edit: async (id, path, change, e) => {
      check('workspaces.edit', `changes ${path} in a workspace of yours`);
      const w = opened(id);
      const was = w.documents[path]?.text ?? null;
      const next = change(was);
      if (next === null || next === was) return false;
      w.documents[path] = { title: w.documents[path]?.title ?? null, stamp: `fake:${edits.length + 1}`, text: next };
      edits.push({ workspace: id, path, text: next, message: e.message, by: e.by ?? null });
      return true;
    },
    async tell(change) {
      for (const fn of [...told]) await fn(change);
    },
  };
}
