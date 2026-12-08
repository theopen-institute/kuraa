// Definition lists typed as Pandoc writes them (0499), for a glossary and anywhere: a term on its line, then `: ` at the
// start of the next makes the term and its meaning, as `Term` / `: Its meaning` in the file. Enter at a term's end goes
// to its meaning; Enter on an empty line at a meaning's end starts the next term; Enter on an empty term (its meaning
// empty too) leaves the list.
import { Fragment, type Schema } from 'prosemirror-model';
import { InputRule } from 'prosemirror-inputrules';
import { TextSelection, type Command } from 'prosemirror-state';

/** `: ` at the start of a paragraph after a term's paragraph (or after a definition list): that term, and its meaning. */
export function definitionRule(schema: Schema): InputRule | null {
  const n = schema.nodes;
  if (!n.definition_list || !n.dl_term || !n.dl_def || !n.paragraph) return null;
  return new InputRule(/^:\s$/, (state, _match, start, end) => {
    const $start = state.doc.resolve(start);
    const para = $start.parent;
    if (para.type !== n.paragraph || $start.parentOffset !== 0) return null;
    const depth = $start.depth;
    const index = $start.index(depth - 1);
    if (index === 0) return null;
    const container = $start.node(depth - 1);
    const term = container.child(index - 1);
    if (term.type !== n.paragraph || !term.textContent.trim()) return null;
    const rest = para.content.cut(end - start);
    const item = [n.dl_term!.create(null, term.content), n.dl_def!.create(null, n.paragraph!.create(null, rest))];
    const paraStart = $start.before(depth);
    const termStart = paraStart - term.nodeSize;
    const before = index > 1 ? container.child(index - 2) : null;
    const tr = state.tr;
    if (before && before.type === n.definition_list) {
      // Joined to the list before it.
      const listStart = termStart - before.nodeSize;
      const list = n.definition_list!.create(null, before.content.append(Fragment.fromArray(item)));
      tr.replaceWith(listStart, paraStart + para.nodeSize, list);
      return tr.setSelection(TextSelection.create(tr.doc, listStart + list.nodeSize - 3));
    }
    const list = n.definition_list!.create(null, item);
    tr.replaceWith(termStart, paraStart + para.nodeSize, list);
    return tr.setSelection(TextSelection.create(tr.doc, termStart + list.nodeSize - 3));
  });
}

/** Enter in a definition list: from a term to its meaning, from an empty last line of a meaning to a new term, out of it from an empty term. */
export const definitionEnter: Command = (state, dispatch) => {
  const n = state.schema.nodes;
  const { $from, empty } = state.selection;
  if (!empty || !n.definition_list || !n.dl_term || !n.dl_def || !n.paragraph) return false;
  const d = $from.depth;
  // In a term.
  if ($from.parent.type === n.dl_term) {
    if ($from.parentOffset !== $from.parent.content.size) return false;
    const list = $from.node(d - 1);
    const index = $from.index(d - 1);
    const def = list.maybeChild(index + 1);
    const termStart = $from.before(d);
    if (!$from.parent.content.size && def?.type === n.dl_def && !def.textContent && def.childCount === 1) {
      // An empty term and meaning, the list's last: out of the list, a paragraph after it.
      if (index + 2 !== list.childCount) return false;
      if (dispatch) {
        const listStart = $from.before(d - 1);
        const listEnd = $from.after(d - 1);
        const pairEnd = termStart + $from.parent.nodeSize + def.nodeSize;
        const tr = state.tr.insert(listEnd, n.paragraph.create());
        // The list gone where the pair was all of it; else the pair taken off its end.
        const removed = index === 0 ? listEnd - listStart : pairEnd - termStart;
        tr.delete(index === 0 ? listStart : termStart, index === 0 ? listEnd : pairEnd);
        dispatch(tr.setSelection(TextSelection.create(tr.doc, listEnd - removed + 1)).scrollIntoView());
      }
      return true;
    }
    if (dispatch) {
      const after = $from.after(d);
      if (def?.type === n.dl_def && !def.textContent) {
        dispatch(state.tr.setSelection(TextSelection.create(state.doc, after + 2)).scrollIntoView());
      } else {
        const tr = state.tr.insert(after, n.dl_def.create(null, n.paragraph.create()));
        dispatch(tr.setSelection(TextSelection.create(tr.doc, after + 2)).scrollIntoView());
      }
    }
    return true;
  }
  // On an empty line at the end of a meaning (not its only one): a new term after it, with a meaning to come.
  if ($from.parent.type === n.paragraph && !$from.parent.content.size && d >= 3 && $from.node(d - 1).type === n.dl_def) {
    const def = $from.node(d - 1);
    if ($from.index(d - 1) !== def.childCount - 1 || def.childCount < 2) return false;
    if (dispatch) {
      const paraStart = $from.before(d);
      const defEnd = $from.after(d - 1);
      const tr = state.tr.delete(paraStart, paraStart + 2);
      const at = tr.mapping.map(defEnd);
      tr.insert(at, [n.dl_term.create(), n.dl_def.create(null, n.paragraph.create())]);
      dispatch(tr.setSelection(TextSelection.create(tr.doc, at + 1)).scrollIntoView());
    }
    return true;
  }
  return false;
};
