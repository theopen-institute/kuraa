// Text copied out of a document pastes black, whichever appearance the app is shown in.
//
// The HTML ProseMirror puts on the clipboard carries no colour, but WebKit (the desktop app on a Mac, and Safari)
// does not pass a page's HTML on as it is: it rebuilds it in a page of its own, in the system's appearance, and writes
// each block's computed colour into it. In dark mode that is `color: rgb(255, 255, 255)` (asking for
// `color-scheme: light` does not change it), and the text pastes white on the white page of a Google Doc, a mail or
// Word. So each copied block says black; a colour of the text's own, inside it, still wins.
import { DOMSerializer, type Fragment, type Schema } from 'prosemirror-model';
import { Plugin } from 'prosemirror-state';

class BlackSerializer extends DOMSerializer {
  override serializeFragment(fragment: Fragment, options: { document?: Document } = {}, target?: HTMLElement | DocumentFragment): DocumentFragment | HTMLElement {
    const out = super.serializeFragment(fragment, options, target);
    // Called again for each node's content, into the node's own element: only the outermost call's blocks are marked.
    if (target) return out;
    const doc = options.document ?? document;
    for (const child of [...out.childNodes]) {
      if (child.nodeType === 1) (child as HTMLElement).style.color = '#000';
      else if (child.nodeType === 3 && child.textContent) {
        const span = doc.createElement('span');
        span.style.color = '#000';
        child.replaceWith(span);
        span.append(child);
      }
    }
    return out;
  }
}

/** The clipboard's HTML in black: last among the plugins, so a format's own serializer comes first. */
export function blackClipboard(schema: Schema): Plugin {
  const base = DOMSerializer.fromSchema(schema);
  const serializer = new BlackSerializer(base.nodes, base.marks);
  return new Plugin({ props: { clipboardSerializer: serializer } });
}
