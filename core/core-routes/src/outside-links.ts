// Outside data linked into the workspace (0831 R10e, 0191): the documents linked to something outside it and how each
// stands, kept in step now, unlinked, or kept in step from this computer instead. The host's outside-links.ts answers
// them, the page's hostApi.ts asks them.
import type { Json } from '@kuraa-writer/feature-kit';
import { coreRoute, wire } from './route.js';
import type { Asker } from './files.js';

/** How a document imported from another workspace stands against it (0415, step 2), as the hub says. */
export interface ImportStanding {
  /** The workspace it is from, by the hub's id, and where the document is in it now. */
  workspace: { id: string; name: string };
  path: string;
  commit: string;
  /** When the document last changed there. */
  changedAt: string | null;
  /** Whether it has changed there since it was imported (or last updated). */
  newer: boolean;
  /** Whether this person may change the import, to update it. */
  mayUpdate: boolean;
}

/** A document linked to something outside the workspace (0191), and how it stands: as the host's outside-links.ts. */
export interface OutsideLinkView {
  path: string;
  field: string;
  /** Its source, as people know it: Zotero, reMarkable. */
  source: string;
  /** What it is linked to, in its feature's words (0329): the banner's few, and in full on hovering. */
  label: string;
  about: string;
  /** Its name, shown beside the banner's words where it has no page of its feature's: a notebook's, where known. */
  name: string | null;
  /** Kept in step both ways; else from there only, and read only here. */
  both: boolean;
  by: { name: string; you: boolean } | null;
  /** Whether this computer keeps it in step. */
  keptHere: boolean;
  state: 'in-step' | 'not-sent' | 'conflict' | 'elsewhere' | 'gone' | 'problem' | 'waiting' | 'pinned';
  /** An import (pinned, 0415 step 2): how it stands against its source, where this device holds that; the page's own, asked of the hub. */
  standing?: ImportStanding | null;
  why?: string[];
  at?: string;
  /** Where it is, as a page of the feature that keeps it (the Library's item a note is on): the banner's link to it. */
  shownAt?: { feature: string; page: string; arg: Json; label: string };
}

/** A link's document, and who asks. */
const LINKED = wire<{ path: string; by: Asker }>();

export const OUTSIDE_LINKS = {
  /** The workspace's linked documents, how each stands; with a path, the one there (null where it is not linked). */
  status: coreRoute({ method: 'GET', path: '/api/outside-links', query: wire<{ path?: string }>(), reply: wire<{ links: OutsideLinkView[] } | { link: OutsideLinkView | null }>() }),
  /** Every link this computer keeps, kept in step now: how each stands after (404 where this Kuraa has no person of its own). */
  sync: coreRoute({ method: 'POST', path: '/api/outside-links/sync', reply: wire<{ links: OutsideLinkView[] }>() }),
  /** The link taken out of its header; the document stays, the workspace's own now. */
  unlink: coreRoute({ method: 'POST', path: '/api/outside-links/unlink', body: LINKED, reply: wire<{ ok: true }>() }),
  /** A link kept in step from another computer, kept in step here instead (409, in its feature's words, where it cannot be). */
  takeOver: coreRoute({ method: 'POST', path: '/api/outside-links/take-over', body: LINKED, reply: wire<{ ok: true }>() }),
} as const;
