// Which documents link to one (0182): its `doc:` links (by the id it carries) and relative links to its path, as each
// document's parsed text has them, so what only looks like one (in code, say) does not count. Worked out when asked,
// from the documents this device holds, each document's own links kept while its text is the same; never kept in the
// workspace.
import { documentIdOf } from '@kuraa/format-pandoc';
import { workspacePath } from '@kuraa/kernel';
import type { Node as PMNode } from 'prosemirror-model';

/** What a document links to: documents by their ids, and workspace files by their paths. */
export interface LinksOut {
  ids: string[];
  paths: string[];
}

/** What a document (`from`, its parsed `doc`) links to. */
export function linksOut(doc: PMNode, from: string): LinksOut {
  const ids = new Set<string>();
  const paths = new Set<string>();
  doc.descendants((node) => {
    if (node.type.name === 'doc_link' && node.attrs.id) ids.add(String(node.attrs.id));
    for (const mark of node.marks) {
      if (mark.type.name !== 'link') continue;
      const href = String(mark.attrs.href ?? '');
      const id = documentIdOf(href);
      if (id !== null) ids.add(id);
      else {
        const path = workspacePath(from, href);
        if (path !== null) paths.add(path);
      }
    }
    return true;
  });
  return { ids: [...ids], paths: [...paths] };
}

/** Whether what a document links to takes in `target` (its path, and the id it carries, if any). */
export const linksTo = (out: LinksOut, target: string, id: string | null): boolean =>
  (id !== null && out.ids.includes(id)) || out.paths.includes(target);

/** Each document's links, kept while its text is the same (by a digest of it): parsed once, not each time it is asked. */
export class LinksCache {
  private readonly kept = new Map<string, { digest: string; out: LinksOut }>();

  constructor(private readonly digest: (text: string) => string) {}

  /** What a document links to, its text as it is now; `parse` only where it changed. */
  of(path: string, text: string, parse: () => PMNode): LinksOut {
    const digest = this.digest(text);
    const was = this.kept.get(path);
    if (was?.digest === digest) return was.out;
    const out = linksOut(parse(), path);
    this.kept.set(path, { digest, out });
    return out;
  }

  /** Forget documents no longer here. */
  keepOnly(paths: Iterable<string>): void {
    const here = new Set(paths);
    for (const p of [...this.kept.keys()]) if (!here.has(p)) this.kept.delete(p);
  }
}
