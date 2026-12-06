// The words of a document as it is open, and a target as a header has it: the kernel's (0094), counted one way
// everywhere (Composition's count too: 0120).
import type { OpenDocument } from '@kuraa-writer/feature-kit/client';
import type { Node as PMNode } from 'prosemirror-model';
import { liveWords, proseWords } from '@kuraa-writer/feature-kit/workspace';

export { liveWords, targetOf } from '@kuraa-writer/feature-kit/workspace';

/**
 * The words in ProseMirror's document of a live view, as it is typed; null where there is no view. Its code and header
 * as its type says (0428 §3).
 */
export const viewWords = (view: { state: { doc: PMNode } } | null, type?: Parameters<typeof liveWords>[1]): number | null => (view ? liveWords(view.state.doc, type) : null);

/**
 * The words of the open document: from ProseMirror's document where its surface has one (as it is typed, without
 * writing its text out at each change), else from its text as its type reads it (another engine's surface); null
 * while it is not ready, or for a type without prose.
 */
export function wordsOf(open: OpenDocument): number | null {
  const view = open.view();
  if (view) return liveWords(view.state.doc, open.type);
  const text = open.text();
  return text === null ? null : proseWords(open.type, text);
}
