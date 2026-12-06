// What the types of annotation draw with (docs/decisions/0299-comments-and-coding-on-one-base.md): the DOM alone, as
// a feature does not depend on the client's framework. Nothing is drawn as this is loaded: the host loads it too.

/** The open document, as much as a link needs of it: as a surface's frame has it (`frame.document`). */
export interface ViewLinkDocument {
  path(): string | null;
  onChange(fn: () => void): () => void;
}

/** Where on screen, as a range's or an element's box. */
export interface ScreenBox {
  left: number;
  top: number;
  bottom: number;
}

/** Put a box at a place on screen: below it, or above where there is no room below. */
export function place(box: HTMLElement, at: ScreenBox) {
  box.style.left = `${Math.max(8, Math.min(at.left, window.innerWidth - box.offsetWidth - 8))}px`;
  const below = at.bottom + 4;
  box.style.top = below + box.offsetHeight > window.innerHeight - 8 && at.top - box.offsetHeight - 4 > 8 ? `${at.top - box.offsetHeight - 4}px` : `${below}px`;
}

export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, o: { cls?: string; text?: string; testid?: string; title?: string } = {}, ...kids: (globalThis.Node | string | null)[]) => {
  const e = document.createElement(tag);
  if (o.cls) e.className = o.cls;
  if (o.text !== undefined) e.textContent = o.text;
  if (o.testid) e.dataset.testid = o.testid;
  if (o.title) e.title = o.title;
  for (const k of kids) if (k !== null) e.append(k);
  return e;
};

export const button = (label: string, run: () => void, testid?: string, cls?: string) => {
  const b = el('button', { text: label, testid, cls });
  b.type = 'button';
  b.onclick = run;
  return b;
};

export const when = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
};

/**
 * A link at the top of a panel to its companion: the document's Comments and
 * Recent comments (in every document), Codes and Retrieve coded passages; one
 * in place of the other, as a tab is (the ⋯ menu offers Comments and Codes). `open` opens the companion (its surface,
 * by `ctx.window.open`); given the open document (`needsDocument`: the surface's frame's), shown only while one is open.
 */
export function viewLink(text: string, testid: string, open: () => void, needsDocument?: ViewLinkDocument | null): HTMLElement {
  const b = el('button', { cls: 'annotations-view-link', text, testid });
  b.type = 'button';
  b.onclick = open;
  // To the document's comments: only while a document is open.
  if (needsDocument) {
    const show = () => (b.hidden = !needsDocument.path());
    show();
    needsDocument.onChange(show);
  }
  return b;
}
