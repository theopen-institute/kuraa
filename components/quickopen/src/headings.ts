// The open document's headings (`#` typed, 0157): read from its editor by what its type says of its blocks (0428 §3:
// `semantics.heading`), as the Outline lists them, and one of them gone to.
import { TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import type { DocumentType } from '@kuraa-writer/feature-kit';
import type { Heading } from './match.js';

/** The headings, in order; those with no words left out, as there is nothing to find them by. */
export function headingsOf(view: EditorView, type: Pick<DocumentType, 'semantics'> | undefined): Heading[] {
  const out: Heading[] = [];
  const meaning = type?.semantics;
  view.state.doc.descendants((node, pos) => {
    const level = meaning?.heading?.(node) ?? null;
    if (level === null) return !node.isTextblock && !meaning?.code?.(node);
    const text = node.textContent.trim();
    if (text) out.push({ level, text, pos });
    return false;
  });
  return out;
}

/** The heading gone to: the cursor at its end, the heading at the top of the page. */
export function goTo(view: EditorView, heading: Heading): void {
  if (view.isDestroyed) return;
  const { doc, tr } = view.state;
  const node = doc.nodeAt(heading.pos);
  if (!node) return;
  view.dispatch(tr.setSelection(TextSelection.near(doc.resolve(heading.pos + node.nodeSize - 1), -1)));
  view.focus();
  (view.nodeDOM(heading.pos) as HTMLElement | null)?.scrollIntoView?.({ block: 'start' });
}
