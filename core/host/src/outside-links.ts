// Outside data linked into the workspace (decision 0191). What an outside source
// holds (a Zotero library, a reMarkable) is its own: Kuraa shows it from there,
// and it reaches the workspace's git in two ways only, each a person's choice. A
// copy (a citation's entry, a note opened in the workspace, a notebook brought
// in, a mark kept) is the workspace's own from then on. A link is a document
// whose header names what it is linked to (`kuraa-zotero-note`,
// `kuraa-remarkable-notebook`) and who linked it (`kuraa-linked-by`,
// `kuraa-linked-by-id`; each without `kuraa-` before 0207), kept in step with
// its source by that person's Kuraa alone: both ways where the source takes changes (a
// Zotero note), from there only where it cannot (a notebook, read only here).
//
// Each kind of link is kept by the feature it is of (0196, step 10: its contribution to
// `OUTSIDE_LINKS`): the Library's notes, the Devices feature's notebooks. Who linked a document is the kernel's (linked.ts), the
// documents linked found by the core's `linked-documents` service
// (linked-documents.ts). This is the one list of every link, for the banner
// above a linked document: the core's kinds and every feature's in use.
import type { Route } from './http-core.js';
import { servedBy } from './http-core.js';
import { OUTSIDE_LINKS } from '@kuraa-writer/core-routes';
import { body, given, opaque, personOf } from './input.js';
import { HttpError } from './base/errors.js';
import type { HostPorts } from './host-ports.js';
import { personFolderOf } from './kept-files.js';
import type { ShownOutsideLink } from './features.js';

/** What outside links are read from (0792 R1: its port). */
type LinksHost = Pick<HostPorts, 'features' | 'relPath'>;

export type { OutsideLinkView } from '@kuraa-writer/host-kit';
export { byView, LINKED_BY, LINKED_BY_ID, linkerFields, linkerOf, UNLINKED, whose, type Linker } from '@kuraa-writer/kernel/linked';
export { linkedBy } from './linked-documents.js';

// ---------------------------------------------------------------------------
// Every kind, together

async function allStatuses(host: LinksHost): Promise<ShownOutsideLink[]> {
  const out: ShownOutsideLink[] = [];
  for (const l of host.features.outsideLinks()) out.push(...(await l.statuses()));
  return out;
}

/** A core route served from its definition (0831 R10e), answering through the host's ports. */
const served = servedBy<HostPorts>();

// ---------------------------------------------------------------------------
// Routes, served from their definitions (core-routes' OUTSIDE_LINKS: 0831 R10e)
//
//   GET  /api/outside-links[?path=]   the workspace's linked documents (or the one at path, else null), how each stands
//   POST /api/outside-links/sync      every link this computer keeps, kept in step now: how each stands after
//   POST /api/outside-links/unlink    { path, by }: the link taken out of its header; the document stays, its own now
//   POST /api/outside-links/take-over { path, by }: a link kept in step from another computer, kept in step here instead

/** A link's document, and who asks. */
const LinkedIn = body({ path: given('path'), by: opaque });

export const outsideLinkRoutes: Route[] = [
  served(OUTSIDE_LINKS.status, async ({ host, q }) => {
    const all = await allStatuses(host);
    const path = q.get('path');
    if (path === null) return { links: all };
    const p = host.relPath(path);
    return { link: all.find((l) => l.path === p) ?? null };
  }),

  served(OUTSIDE_LINKS.sync, async ({ host }) => {
    if (personFolderOf(host) === null) throw new HttpError(404, 'Links are kept in step by a Kuraa that has a person of its own.');
    for (const l of host.features.outsideLinks()) await l.sync();
    return { links: await allStatuses(host) };
  }),

  served(OUTSIDE_LINKS.unlink, async ({ host, body: read }) => {
    const b = await read(LinkedIn);
    const path = host.relPath(b.path);
    const by = personOf(b.by);
    for (const l of host.features.outsideLinks()) if (await l.unlink(path, by)) return { ok: true as const };
    throw new HttpError(404, `${path} is not linked to anything outside the workspace.`);
  }),

  served(OUTSIDE_LINKS.takeOver, async ({ host, body: read }) => {
    if (personFolderOf(host) === null) throw new HttpError(404, 'Links are kept in step by a Kuraa that has a person of its own.');
    const b = await read(LinkedIn);
    const path = host.relPath(b.path);
    const by = personOf(b.by);
    for (const l of host.features.outsideLinks()) {
      if (!l.takeOver) continue;
      let taken: boolean;
      try {
        taken = await l.takeOver(path, by);
      } catch (e) {
        // Why it cannot be, in the feature's words, for the banner to show.
        throw new HttpError(409, (e as Error).message, e);
      }
      if (taken) return { ok: true as const };
    }
    throw new HttpError(404, `${path} is not linked to anything kept in step here.`);
  }),
];
