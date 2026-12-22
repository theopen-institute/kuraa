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

/** The forms a type gives its documents' text in (0428 §4), by name: its `interchange`, or, from before it, `toPandoc`. */
export function interchangeOf(type: Pick<DocumentType, 'interchange' | 'toPandoc'> | undefined): { readonly [form: string]: (text: string) => string } {
  return type?.interchange ?? (type?.toPandoc ? { pandoc: type.toPandoc } : {});
}

/** A document's text as what reads these forms (`Renderer.reads`) is given it: in the first of them its type gives; null where it gives none. */
export function formRead(type: Pick<DocumentType, 'interchange' | 'toPandoc'> | undefined, forms: readonly string[] | undefined): ((text: string) => string) | null {
  const gives = interchangeOf(type);
  const form = forms?.find((f) => Object.hasOwn(gives, f));
  return form === undefined ? null : gives[form]!;
}
