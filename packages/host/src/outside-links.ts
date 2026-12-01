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
// Each kind of link is kept by its own code (reference-links.ts, device-links.ts).
// This is what they share: who linked a document, and one list of every link,
// for the banner above a linked document.
import { stat } from 'node:fs/promises';
import { fieldIn, KURAA_FIELD_PREFIX, writingFields } from '@kuraa/kernel';
import { readWorkspaceFile } from '@kuraa/run-kit';
import type { Context, Route } from './http.js';
import { readChecked, send } from './http.js';
import { body, given, opaque, personOf } from './input.js';
import { HttpError } from './errors.js';
import type { Host } from './host.js';

/** The header fields naming who linked a document: their name, and their identity's ID where they have one (0207: Kuraa's own). */
export const LINKED_BY = 'kuraa-linked-by';
export const LINKED_BY_ID = 'kuraa-linked-by-id';

/** Who linked a document, as its header says. */
export interface Linker {
  name: string;
  id: string | null;
}

/** A link, and how it stands, as the banner above its document shows it. */
export interface OutsideLinkView {
  path: string;
  /** The header field naming what it is linked to. */
  field: string;
  /** Its source, as people know it: Zotero, reMarkable. */
  source: string;
  /** What it is there. */
  what: 'note' | 'notebook';
  /** Where it is there (a library), or what it is called (a notebook), where known. */
  name: string | null;
  /** Kept in step both ways (a note), or from there only (a notebook: read only here). */
  both: boolean;
  /** Who linked it, and whether it is the person this host serves. */
  by: { name: string; you: boolean } | null;
  /** Whether this computer keeps it in step. */
  keptHere: boolean;
  /**
   * in-step: the same both sides; not-sent: the document holds what the source cannot (why), or may not write;
   * conflict: both changed the same part, to be resolved in the document; elsewhere: kept in step by another computer
   * (the linker's, or another of theirs); gone: not in the source as it is reached here; problem: the last try failed
   * (why); waiting: not yet tried.
   */
  state: 'in-step' | 'not-sent' | 'conflict' | 'elsewhere' | 'gone' | 'problem' | 'waiting';
  why?: string[];
  at?: string;
}

/** A kind of link: how its documents stand, kept in step, and unlinked. */
export interface LinkKind {
  statuses(host: Host): Promise<OutsideLinkView[]>;
  sync(host: Host): Promise<void>;
  /** The link taken out of the document's header (and what this computer keeps of it): whether it was this kind's. */
  unlink(host: Host, path: string, by: ReturnType<typeof personOf>): Promise<boolean>;
}

/** Who a header says linked its document, if it says. */
export function linkerOf(fields: Record<string, unknown> | null): Linker | null {
  const name = fieldIn(fields, LINKED_BY);
  if (typeof name !== 'string' || !name.trim()) return null;
  const id = fieldIn(fields, LINKED_BY_ID);
  return { name: name.trim(), id: typeof id === 'string' && id.trim() ? id.trim() : null };
}

/** The header fields saying this person links a document now: their name, and this host's person's identity (`me`), where it has one. */
export function linkerFields(me: string | null, by: { name: string } | null | undefined): Record<string, string> {
  const id = me;
  const name = by?.name?.trim();
  return { ...(name ? { [LINKED_BY]: name } : {}), ...(id ? { [LINKED_BY_ID]: id } : {}) };
}

/** The fields taken away with a link (by their names now and before 0207). */
export const UNLINKED = writingFields({ [LINKED_BY]: null, [LINKED_BY_ID]: null });

/**
 * Whose a link is, to this host: `you` where its header names this host's person (`me`), `other` where it names someone else
 * (only their Kuraa keeps it in step), `unknown` where it names no identity (a link from before 0191, or made with
 * none): kept in step, as then, by the computer that keeps it.
 */
export function whose(me: string | null, by: Linker | null): 'you' | 'other' | 'unknown' {
  if (!by?.id) return 'unknown';
  return by.id === me ? 'you' : 'other';
}

/** The banner's words for who links it: the person this host serves where it names them, or names no one and is kept here. */
export const byView = (me: string | null, by: Linker | null, keptHere: boolean) =>
  (by ? { name: by.name, you: whose(me, by) === 'you' || (whose(me, by) === 'unknown' && keptHere) } : null);

/** Why another person's link is not kept in step here. */
export const othersLink = (by: Linker, source: string) => [`Kept in step by ${by.name}’s Kuraa: changes made here reach ${source} when theirs next does.`];

/**
 * The workspace's Markdown documents whose header has one of `fields`: each one's path, the field, its value, and who
 * linked it. Each header read again only when its file changes.
 */
const headers = new Map<string, { stamp: string; fields: Record<string, unknown> | null }>();
export async function linkedBy(host: Host, fields: (name: string) => boolean): Promise<{ path: string; field: string; value: string; fields: Record<string, unknown> }[]> {
  const out: { path: string; field: string; value: string; fields: Record<string, unknown> }[] = [];
  for (const path of await host.listFiles()) {
    if (!/\.(md|markdown)$/i.test(path) || /^(\.kuraa|\.git)\//.test(path)) continue;
    let st;
    try {
      st = await stat(host.resolvePath(path));
    } catch {
      continue;
    }
    const key = `${host.dir}\0${path}`;
    const stamp = `${st.size}:${st.mtimeMs}`;
    let have = headers.get(key);
    if (have?.stamp !== stamp) {
      const text = await readWorkspaceFile(host.dir, path).then((b) => b.toString('utf8')).catch(() => null);
      // Only a header that names something can: most documents are passed over on their first lines.
      const fieldsRead = text && text.startsWith('---') ? host.typeFor(path)?.header?.read(text) ?? null : null;
      headers.set(key, (have = { stamp, fields: fieldsRead }));
    }
    if (!have.fields) continue;
    // A field by its name now before one by its name before 0207.
    const entries = Object.entries(have.fields).sort(([a], [b]) => Number(b.startsWith(KURAA_FIELD_PREFIX)) - Number(a.startsWith(KURAA_FIELD_PREFIX)));
    for (const [field, value] of entries) {
      if (!fields(field) || typeof value !== 'string' || !value.trim()) continue;
      out.push({ path, field, value: value.trim(), fields: have.fields });
      break;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Every kind, together

const kinds: LinkKind[] = [];
/** A kind of link, known to the routes below (each registers itself as it is loaded). */
export function addLinkKind(k: LinkKind): void {
  if (!kinds.includes(k)) kinds.push(k);
}

async function loadKinds(): Promise<LinkKind[]> {
  // Loaded here, not imported above: they reach the routes, which reach the host.
  await import('./reference-links.js');
  await import('./device-links.js');
  return kinds;
}

async function allStatuses(host: Host): Promise<OutsideLinkView[]> {
  const out: OutsideLinkView[] = [];
  for (const k of await loadKinds()) out.push(...(await k.statuses(host)));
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
    send(res, 200, { links: await allStatuses(host) });
  }),

  route('POST', '/api/outside-links/unlink', async ({ host, req, res }) => {
    const b = await readChecked(req, body({ path: given('path'), by: opaque }));
    const path = host.relPath(b.path);
    for (const k of await loadKinds()) if (await k.unlink(host, path, personOf(b.by))) return send(res, 200, { ok: true });
    throw new HttpError(404, `${path} is not linked to anything outside the workspace.`);
  }),
];
