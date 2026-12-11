// Spaces just typed shown where the cursor goes (0650).
//
// A document's text keeps the spaces where a line breaks hanging past its end (`white-space: pre-wrap`, 0274), so no
// line starts with one. But a space typed at a line's end hung there too, and the cursor, which browsers keep inside
// the column, stayed where it was: it looked as if the space had not been typed, and one typed more. So the spaces
// directly before the cursor are drawn as ProseMirror draws spaces (`break-spaces`), carried to the next line when the
// line is full, the cursor with them; a break allowed before them (a `<wbr>`), so the word before them stays on its
// line. At the next letter, or wherever the cursor goes, they hang again as before. Only the view's: nothing is added
// to the document.
import { Plugin, PluginKey, type EditorState } from 'prosemirror-state';
import { Decoration, DecorationSet } from 'prosemirror-view';

const key = new PluginKey<DecorationSet>('typedSpaces');

/** How far back the spaces before the cursor are looked for. */
const LOOK_BACK = 400;

function shown(state: EditorState): DecorationSet {
  const { selection } = state;
  if (!selection.empty) return DecorationSet.empty;
  const $at = selection.$from;
  const block = $at.parent;
  if (!block.isTextblock || block.type.spec.code) return DecorationSet.empty;
  const offset = $at.parentOffset;
  // An inline node that is not text (a picture, a footnote) counts as something other than a space.
  const before = block.textBetween(Math.max(0, offset - LOOK_BACK), offset, undefined, '￼');
  let spaces = 0;
  while (spaces < before.length && before[before.length - 1 - spaces] === ' ') spaces++;
  if (!spaces) return DecorationSet.empty;
  const from = $at.pos - spaces;
  const wbr = Decoration.widget(from, () => document.createElement('wbr'), { side: -1, key: 'typed-spaces-break', ignoreSelection: true });
  return DecorationSet.create(state.doc, [wbr, Decoration.inline(from, $at.pos, { class: 'editor-typed-spaces' })]);
}

export function typedSpaces(): Plugin<DecorationSet> {
  return new Plugin<DecorationSet>({
    key,
    state: {
      init: (_, state) => shown(state),
      // While a word is being composed (an input method, a held key's accents), the text being composed is left as it
      // is drawn: the spaces' marks only follow it, and are worked out again at the next change after.
      apply: (tr, old, _, state) => (tr.getMeta('composition') != null ? old.map(tr.mapping, tr.doc) : shown(state)),
    },
    props: {
      decorations: (state) => key.getState(state),
    },
  });
}
