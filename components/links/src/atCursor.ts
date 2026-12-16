// The link the cursor is in, for the bubble beside it (0250; the links component's since 0316): where it goes, Open
// and Edit. Read from the document and what is drawn of it, so it serves any format's links (a mark with an address)
// and this component's own (0182: a document's link, one piece, selected whole when clicked).
import { NodeSelection } from 'prosemirror-state';
import type { Mark } from 'prosemirror-model';
import type { EditorView } from 'prosemirror-view';

export interface LinkAtCursor {
  /** Its address as written. */
  href: string;
  /** What to show of where it goes: what a component says of it (its element's title), else the address. */
  text: string;
  /** Where in the document to show it. */
  pos: number;
  /** A format's link (a mark): its address and words can be edited as ⌘K does. Not a component's piece. */
  mark: boolean;
}

/** The address of the link among `marks`, as the document's type reads a link (`semantics.link`, 0426 step 6). */
const hrefOf = (marks: readonly Mark[], link: ((mark: Mark) => string | null) | undefined): string | null => {
  for (const m of marks) {
    const h = link?.(m);
    if (h) return h;
  }
  return null;
};

/** What a component says of the link (its title, the links component's: the document's title, or why it is not found). */
function said(el: Element | null): string | null {
  const a = el?.closest('a[href]');
  if (!a) return null;
  const t = a.getAttribute('title') || a.querySelector('[title]')?.getAttribute('title') || el?.closest('[title]')?.getAttribute('title');
  return t?.trim() || null;
}

function elementAt(node: Node, offset: number): Element | null {
  const n = node.nodeType === Node.TEXT_NODE ? node : (node.childNodes[offset] ?? node);
  return n instanceof Element ? n : n.parentElement;
}

/**
 * The link the selection is in: an empty one in (or just after) a link's words, or an inline piece selected whole that
 * is drawn as a link. Null where none.
 */
export function linkAtCursor(view: EditorView, link?: (mark: Mark) => string | null): LinkAtCursor | null {
  const sel = view.state.selection;
  if (sel instanceof NodeSelection) {
    if (!sel.node.isInline) return null;
    const dom = view.nodeDOM(sel.from);
    const a = dom instanceof Element ? (dom.matches('a[href]') ? dom : dom.querySelector('a[href]')) : null;
    const href = a?.getAttribute('href');
    if (!a || !href) return null;
    return { href, text: said(a) || a.textContent?.trim() || href, pos: sel.from, mark: false };
  }
  if (!sel.empty) return null;
  const $p = sel.$from;
  if (!$p.parent.inlineContent) return null;
  // Just after a link's last letter is in it (as ⌘K takes it); else just before its first.
  for (const [node, side] of [[$p.nodeBefore, -1], [$p.nodeAfter, 1]] as const) {
    const href = node && hrefOf(node.marks, link);
    if (!href) continue;
    let el: Element | null = null;
    try {
      const { node: d, offset } = view.domAtPos(sel.from + side, side);
      el = elementAt(d, offset);
    } catch {
      // Not drawn (yet): the address alone.
    }
    return { href, text: said(el) || href, pos: sel.from, mark: true };
  }
  return null;
}
