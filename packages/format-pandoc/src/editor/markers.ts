// A list item's number (or bullet) takes the look of its words when the whole
// of its first line is bold or italic, as a word processor draws it: the "2."
// of "2. **And this**" bold. A word or two of it bold leaves the number as it
// is. Only drawn: Markdown has no bold number, and the file keeps the item as
// it was written.
//
// A decoration, not the item's toDOM: ProseMirror keeps an item's element while
// only the words in it change, so what toDOM said of them would go stale.
import type { Node } from 'prosemirror-model';
import { Plugin, PluginKey } from 'prosemirror-state';
import { Decoration, DecorationSet } from 'prosemirror-view';

/** The marks every word of the item's first block carries, of those a number can show: `strong`, `em`. */
export function itemLook(item: Node): { strong: boolean; em: boolean } {
  const first = item.firstChild;
  let strong = true;
  let em = true;
  let words = false;
  if (!first?.isTextblock) return { strong: false, em: false };
  first.forEach((child) => {
    // Spaces between two bold words are not bold in Pandoc's reading (`**And** **this**`); a break has no look.
    if (!child.isText || !child.text!.trim()) return;
    words = true;
    if (!child.marks.some((m) => m.type.name === 'strong')) strong = false;
    if (!child.marks.some((m) => m.type.name === 'em')) em = false;
  });
  return words ? { strong, em } : { strong: false, em: false };
}

function looks(doc: Node): DecorationSet {
  const found: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.isTextblock) return false;
    if (node.type.name === 'list_item') {
      const { strong, em } = itemLook(node);
      if (strong || em) {
        found.push(Decoration.node(pos, pos + node.nodeSize, {
          'data-marker-strong': strong ? 'true' : undefined,
          'data-marker-em': em ? 'true' : undefined,
        }));
      }
    }
    return true;
  });
  return DecorationSet.create(doc, found);
}

/** The look of each list item's number, from its words (styles.css draws it). */
export function markerPlugin(): Plugin {
  const key = new PluginKey<DecorationSet>('list-markers');
  return new Plugin<DecorationSet>({
    key,
    state: {
      init: (_c, state) => looks(state.doc),
      apply: (tr, set) => (tr.docChanged ? looks(tr.doc) : set),
    },
    props: { decorations: (state) => key.getState(state) },
  });
}
