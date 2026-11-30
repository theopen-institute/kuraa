// Which documents link to one (0182): its `doc:` links (by the id it carries) and relative links to its path, as each
// document's parsed text has them, so what only looks like one (in code, say) does not count. Worked out when asked,
// from the documents this device holds, never kept.
import { documentIdOf } from '@kuraa/format-pandoc';
import { workspacePath } from '@kuraa/kernel';
import type { Node as PMNode } from 'prosemirror-model';

/** Whether a document (`from`, its parsed `doc`) links to `target` (its path, and the id it carries, if any). */
export function linksTo(doc: PMNode, from: string, target: string, id: string | null): boolean {
  let found = false;
  doc.descendants((node) => {
    if (found) return false;
    if (node.type.name === 'doc_link' && id !== null && node.attrs.id === id) found = true;
    for (const mark of node.marks) {
      if (mark.type.name !== 'link') continue;
      const href = String(mark.attrs.href ?? '');
      const named = documentIdOf(href);
      if (named !== null ? named === id : workspacePath(from, href) === target) found = true;
    }
    return !found;
  });
  return found;
}
