// The workspace's documents linked to something outside it (decision 0191): those whose header names a link, found by
// reading each header again only when its file changes. The core's `linked-documents` service (0196, step 10), for the
// features that keep links (the Library's notes), and the core's own (a device's notebooks, device-links.ts). Apart from
// the banner's routes (outside-links.ts), which the host's HTTP table holds.
import { stat } from 'node:fs/promises';
import { fieldNames, KURAA_FIELD_PREFIX } from '@kuraa/kernel';
import { readWorkspaceFile } from '@kuraa/run-kit';
import type { LinkedDocumentsService } from '@kuraa/feature-kit/host';
import type { Host } from './host.js';

const headers = new Map<string, { stamp: string; fields: Record<string, unknown> | null }>();

/**
 * The workspace's Markdown documents whose header has one of `fields`: each one's path, the field, its value, and
 * its header's fields. Each header read again only when its file changes.
 */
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

/** The service, for one host: the documents linked by any of the fields named (each by its name now or before 0207). */
export function linkedDocumentsService(host: Host): LinkedDocumentsService {
  return {
    find: (names) => {
      const all = new Set(names.flatMap((n) => fieldNames(n)));
      return linkedBy(host, (f) => all.has(f));
    },
  };
}
