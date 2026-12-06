// What the core reads of a type's meaning beyond its members (0428 §3).
import type { DocumentType } from './index.js';

const runs = new WeakMap<DocumentType, boolean>();

/**
 * Whether a type's documents may hold code that runs (0428 §3): a block of its schema its `semantics.code` says runs
 * (an R Markdown chunk). Such a document gets a runner where it opens, and renders where code runs, not through Pandoc's
 * Markdown alone (0107). Asked of each node its schema can make, once per type.
 */
export function runsCode(type: Pick<DocumentType, 'schema' | 'semantics'>): boolean {
  const key = type as DocumentType;
  let known = runs.get(key);
  if (known === undefined) {
    const code = type.semantics?.code;
    known = !!code && Object.values(type.schema.nodes).some((node) => {
      try {
        const made = node.createAndFill();
        return !!made && !!code(made)?.run;
      } catch {
        return false;
      }
    });
    runs.set(key, known);
  }
  return known;
}
