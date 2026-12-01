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
// Each kind of link is kept by its own code: the Library's notes by the Library
// (0196, step 10: its session's `outsideLinks`), a device's notebooks here
// (device-links.ts). Who linked a document is the kernel's (linked.ts), the
// documents linked found by the core's `linked-documents` service
// (linked-documents.ts). This is the one list of every link, for the banner
// above a linked document: the core's kinds and every feature's in use.
import type { OutsideLinkView, Person } from '@kuraa/feature-kit/host';
import type { Context, Route } from './http.js';
import { readChecked, send } from './http.js';
import { body, given, opaque, personOf } from './input.js';
import { HttpError } from './errors.js';
import type { Host } from './host.js';

export type { OutsideLinkView } from '@kuraa/feature-kit/host';
export { byView, LINKED_BY, LINKED_BY_ID, linkerFields, linkerOf, othersLink, UNLINKED, whose, type Linker } from '@kuraa/kernel';
export { linkedBy } from './linked-documents.js';

/** A kind of link the core keeps (a device's notebooks): how its documents stand, kept in step, and unlinked. */
export interface LinkKind {
  statuses(host: Host): Promise<OutsideLinkView[]>;
  sync(host: Host): Promise<void>;
  /** The link taken out of the document's header (and what this computer keeps of it): whether it was this kind's. */
  unlink(host: Host, path: string, by: Person | null): Promise<boolean>;
}

// ---------------------------------------------------------------------------
// Every kind, together

const kinds: LinkKind[] = [];
/** A kind of link, known to the routes below (each registers itself as it is loaded). */
export function addLinkKind(k: LinkKind): void {
  if (!kinds.includes(k)) kinds.push(k);
}

async function loadKinds(): Promise<LinkKind[]> {
  // Loaded here, not imported above: it reaches the routes, which reach the host.
  await import('./device-links.js');
  return kinds;
}

async function allStatuses(host: Host): Promise<OutsideLinkView[]> {
  const out: OutsideLinkView[] = [];
  for (const k of await loadKinds()) out.push(...(await k.statuses(host)));
  for (const l of host.features.outsideLinks()) out.push(...(await l.statuses()));
  return out;
}

const route = (method: Route['method'], path: string, handle: (c: Context) => Promise<void>): Route => ({ method, path, handle });

// ---------------------------------------------------------------------------
// Routes
//
//   GET  /api/outside-links[?path=]   the workspace's linked documents (or the one at path, else null), how each stands
//   POST /api/outside-links/sync      every link this computer keeps, kept in step now: how each stands after
//   POST /api/outside-links/unlink    { path, by }: the link taken out of its header; the document stays, its own now

export const outsideLinkRoutes: Route[] = [
  route('GET', '/api/outside-links', async ({ host, res, q }) => {
    const all = await allStatuses(host);
    const path = q.get('path');
    if (path === null) return send(res, 200, { links: all });
    const p = host.relPath(path);
    send(res, 200, { link: all.find((l) => l.path === p) ?? null });
  }),

  route('POST', '/api/outside-links/sync', async ({ host, res }) => {
    if (!host.options.managePerson) throw new HttpError(404, 'Links are kept in step by a Kuraa that has a person of its own.');
    for (const k of await loadKinds()) await k.sync(host);
    for (const l of host.features.outsideLinks()) await l.sync();
    send(res, 200, { links: await allStatuses(host) });
  }),

  route('POST', '/api/outside-links/unlink', async ({ host, req, res }) => {
    const b = await readChecked(req, body({ path: given('path'), by: opaque }));
    const path = host.relPath(b.path);
    const by = personOf(b.by);
    for (const k of await loadKinds()) if (await k.unlink(host, path, by)) return send(res, 200, { ok: true });
    for (const l of host.features.outsideLinks()) if (await l.unlink(path, by)) return send(res, 200, { ok: true });
    throw new HttpError(404, `${path} is not linked to anything outside the workspace.`);
  }),
];
