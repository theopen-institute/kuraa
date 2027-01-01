// What a search can be narrowed by of a document's links (Search's point, 0218; 0990): `links-to`, the files it links
// to, `linked-from`, the documents that link to it, and `shows`, the pictures and files it shows (1154), each by its path. Read from the workspace's index (0196, step
// 14), which reads each document once as it changes: nothing parsed here, nothing kept.
import { WORKSPACE_INDEX_SERVICE, type IndexedDocument, type WorkspaceContext } from '@kuraa-writer/host-kit';
import { isImportPath } from '@kuraa-writer/feature-kit/workspace';
import type { PropertySource, PropertyValues } from '@kuraa-writer/search/contract';

/**
 * Each asked file's links, by path: the files a document links to (a document by the id it carries, as a link goes: the
 * workspace's own before an import, else the first by path; a file by its path), the documents that link to it, and the
 * files a document shows. Each sorted, a file's link to itself left out; the web, and an id no document carries, are no file. A file with none
 * has no value.
 */
export function linkValues(docs: readonly IndexedDocument[], paths: readonly string[], keys: readonly string[]): PropertyValues {
  const byId = new Map<string, string>();
  for (const d of [...docs].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))) {
    if (d.id === null) continue;
    const was = byId.get(d.id);
    if (was === undefined || (isImportPath(was) && !isImportPath(d.path))) byId.set(d.id, d.path);
  }
  const to = new Map<string, Set<string>>();
  const from = new Map<string, Set<string>>();
  for (const d of docs) {
    for (const l of d.links) {
      const target = l.path ?? (l.id !== null ? byId.get(l.id) : undefined);
      if (!target || target === d.path) continue;
      if (!to.has(d.path)) to.set(d.path, new Set());
      to.get(d.path)!.add(target);
      if (!from.has(target)) from.set(target, new Set());
      from.get(target)!.add(d.path);
    }
  }
  const shown = new Map(docs.map((d) => [d.path, new Set(d.shows)]));
  const sorted = (s: Set<string> | undefined) => [...(s ?? [])].sort();
  const out: PropertyValues = {};
  for (const p of paths) {
    const v: PropertyValues[string] = {};
    const t = keys.includes('links-to') ? sorted(to.get(p)) : [];
    const f = keys.includes('linked-from') ? sorted(from.get(p)) : [];
    const s = keys.includes('shows') ? sorted(shown.get(p)) : [];
    if (s.length) v.shows = s;
    if (t.length) v['links-to'] = t;
    if (f.length) v['linked-from'] = f;
    if (t.length || f.length || s.length) out[p] = v;
  }
  return out;
}

/** Links' properties for a search, read from the workspace's index; none where the core has no index (before 2.14). */
export function linkProperties(ctx: WorkspaceContext): PropertySource {
  return {
    properties: [
      { key: 'links-to', kind: 'tags', about: 'a file it links to' },
      { key: 'linked-from', kind: 'tags', about: 'a document that links to it' },
      { key: 'shows', kind: 'tags', about: 'a picture or file it shows' },
    ],
    async values(paths, keys) {
      const index = ctx.service(WORKSPACE_INDEX_SERVICE);
      return index ? linkValues(await index.documents(), paths, keys) : {};
    },
  };
}
