// The workspace's documents linked to something outside it (decision 0191): those whose header names a link, found by
// reading each header again only when its file changes. The core's `linked-documents` service (0196, step 10), for the
// features that keep links (the Library's notes), and the core's own (a device's notebooks, device-links.ts). Apart from
// the banner's routes (outside-links.ts), which the host's HTTP table holds.
// Of the host it takes its files alone (workspace-files.ts, 0632).
import { fieldNames, KURAA_FIELD_PREFIX } from '@kuraa-writer/kernel';
import type { LinkedDocumentsService } from '@kuraa-writer/host-kit';
import type { WorkspaceFiles } from './workspace-files.js';

/**
 * Each host's headers read, by path, each with its file's stamp (0613 2H): the host's own, gone with it (and when it
 * closes: forgetLinkedDocuments), each kept only while its file is listed.
 */
const headers = new WeakMap<WorkspaceFiles, Map<string, { stamp: string; fields: Record<string, unknown> | null }>>();

/**
 * How long the workspace's file list is used again while no change to its files is said (filesChanged): for those
 * nothing says, on a host that does not watch its files (a server) or whose watching gave up.
 */
export const FILE_LIST_KEPT_MS = 30_000;
const lists = new WeakMap<WorkspaceFiles, { count: number; at: number; files: Promise<string[]> }>();

/**
 * The workspace's files, listed once for every call made until its files are said to change: a page asks for a
 * document's link every ten seconds, each asking every kind of link, and a round of keeping links in step asks again
 * and again. Each a git status of the whole workspace (file-list.ts), listed now by the first call to need it.
 */
function listed(files: WorkspaceFiles): Promise<string[]> {
  const have = lists.get(files);
  if (have && have.count === files.changes && Date.now() - have.at < FILE_LIST_KEPT_MS) return have.files;
  // The count as the listing begins: a change said while it lists has the next call list again.
  const kept = { count: files.changes, at: Date.now(), files: files.list() };
  lists.set(files, kept);
  kept.files.catch(() => {
    if (lists.get(files) === kept) lists.delete(files);
  });
  return kept.files;
}

/**
 * The workspace's documents whose header has one of `fields`, of any type whose documents have headers (its
 * `header`, read as it reads them): each one's path, the field, its value, and its header's fields. Each header read
 * again only when its file changes.
 */
export async function linkedBy(files: WorkspaceFiles, fields: (name: string) => boolean): Promise<{ path: string; field: string; value: string; fields: Record<string, unknown> }[]> {
  const out: { path: string; field: string; value: string; fields: Record<string, unknown> }[] = [];
  const paths = await listed(files);
  let kept = headers.get(files);
  if (!kept) headers.set(files, (kept = new Map()));
  // A file no longer listed: its header forgotten.
  if (kept.size) {
    const now = new Set(paths);
    for (const p of kept.keys()) if (!now.has(p)) kept.delete(p);
  }
  for (const path of paths) {
    if (/^(\.kuraa|\.git)\//.test(path)) continue;
    const header = files.typeFor(path)?.header;
    if (!header) continue;
    const st = await files.stat(path);
    if (!st) continue;
    const stamp = `${st.size}:${st.mtimeMs}`;
    let have = kept.get(path);
    if (have?.stamp !== stamp) {
      const text = await files.read(path).then((b) => b.toString('utf8')).catch(() => null);
      const fieldsRead = text === null ? null : header.read(text);
      kept.set(path, (have = { stamp, fields: fieldsRead }));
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

/** A host closing: what was kept of its files forgotten. */
export function forgetLinkedDocuments(files: WorkspaceFiles): void {
  headers.delete(files);
  lists.delete(files);
}

/** How many headers are kept for a host's files (for its tests). */
export function headersKept(files: WorkspaceFiles): number {
  return headers.get(files)?.size ?? 0;
}

/** The service, for one host: the documents linked by any of the fields named (each by its name now or before 0207). */
export function linkedDocumentsService(files: WorkspaceFiles): LinkedDocumentsService {
  return {
    find: (names) => {
      const all = new Set(names.flatMap((n) => fieldNames(n)));
      return linkedBy(files, (f) => all.has(f));
    },
  };
}
