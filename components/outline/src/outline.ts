// The document's outline: its headings, in order, for the Outline panel.
import type { Node as PMNode } from 'prosemirror-model';
import type { DocumentType } from '@kuraa-writer/feature-kit';

export interface OutlineEntry {
  level: number;
  text: string;
  /** Where the heading starts in the document. */
  pos: number;
}

/**
 * The document's headings, as its type reads them (0428 §3: `semantics.heading`), not those inside notes or quotes' own
 * structure. A type that says of none has none.
 */
export function outlineOf(doc: PMNode, type: Pick<DocumentType, 'semantics'> | undefined): OutlineEntry[] {
  const out: OutlineEntry[] = [];
  const meaning = type?.semantics;
  const heading = meaning?.heading;
  if (!heading) return out;
  doc.descendants((node, pos) => {
    const level = heading(node);
    if (level !== null) {
      out.push({ level, text: node.textContent.trim(), pos });
      return false;
    }
    // Headings are blocks: look only into blocks that hold blocks.
    return !node.isTextblock && !meaning.code?.(node);
  });
  return out;
}

/** The heading the cursor is under: the last one before it. */
export function currentHeading(entries: OutlineEntry[], pos: number): number {
  let i = -1;
  for (let k = 0; k < entries.length && entries[k]!.pos <= pos; k++) i = k;
  return i;
}
