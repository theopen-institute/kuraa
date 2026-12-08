// The formatting bar of a Pandoc document (0315): on a touch screen, above its keyboard, what the keys do a tap away.
// Each button does what its key does (the same commands, from `pandocKeys`), so the bar and the keys never differ;
// where a key has no meaning on its own (a heading's level, a list), the button turns it off again where it is on.
import type { FormatBarChoice, FormatBarItem, IconNode } from '@kuraa-writer/prosemirror-kit';
import type { MarkType, NodeType, Schema } from 'prosemirror-model';
import { lift, setBlockType, toggleMark } from 'prosemirror-commands';
import { liftListItem, sinkListItem } from 'prosemirror-schema-list';
import { Selection, type Command, type EditorState } from 'prosemirror-state';
import { Baseline, Link, List, ListIndentDecrease, ListIndentIncrease, ListOrdered, PanelTop, SeparatorHorizontal, Table, TextQuote } from 'lucide';
import { cellAt, insertTable } from './tables.js';
import { ALIGN_ICONS, alignAt, colourAt, openAlignMenu, openColourMenu } from './looks.js';
import { boxAt, boxChoices, setBox } from './blockdivs.js';

/** Whether a mark is on where the cursor is (what will be typed), or over all of what is selected. */
function markOn(state: EditorState, type: MarkType): boolean {
  const { from, to, empty, $from } = state.selection;
  if (empty) return !!type.isInSet(state.storedMarks ?? $from.marks());
  return state.doc.rangeHasMark(from, to, type);
}

/** The depth of the nearest node of `type` the cursor is in, or -1. */
function depthOf(state: EditorState, type: NodeType | undefined): number {
  if (!type) return -1;
  const { $from } = state.selection;
  for (let d = $from.depth; d > 0; d--) if ($from.node(d).type === type) return d;
  return -1;
}

/** In a list of `type` (the nearest list the cursor is in). */
function inList(state: EditorState, type: NodeType | undefined, lists: (NodeType | undefined)[]): boolean {
  const { $from } = state.selection;
  for (let d = $from.depth; d > 0; d--) {
    const t = $from.node(d).type;
    if (lists.includes(t)) return t === type;
  }
  return false;
}

/** Either: the first command that can be done here. */
const either = (...commands: Command[]): Command => (state, dispatch, view) => commands.some((c) => c(state, dispatch, view));

/** The bar's icons are Lucide's (kuraa.prosemirror 1.1). */
const icon = (node: IconNode) => ({ icon: node });

/**
 * A line across the page (`---`) after the paragraph the cursor is in (no text split), in the nearest place that may
 * hold one: after a table, not in its cell; after a list's item, in the list.
 */
const insertRule = (type: NodeType): Command => (state, dispatch) => {
  const { $to } = state.selection;
  for (let d = $to.depth - 1; d >= 0; d--) {
    const index = $to.index(d) + 1;
    if ($to.node(d).canReplaceWith(index, index, type)) {
      if (dispatch) {
        const at = $to.after(d + 1);
        const tr = state.tr.insert(at, type.create());
        // The cursor in the text after it (else before it), never on the line.
        const $after = tr.doc.resolve(at + 1);
        const next = Selection.findFrom($after, 1, true) ?? Selection.findFrom($after, -1, true);
        if (next) tr.setSelection(next);
        dispatch(tr.scrollIntoView());
      }
      return true;
    }
  }
  return false;
};

/**
 * The text's styles, chosen by name where the bar has room for a list (0396): Normal text, each heading's level, code.
 * What size text is in Markdown is what kind of text it is: a heading is larger, by its level.
 */
function styles(schema: Schema, keys: Record<string, Command>): FormatBarChoice[] {
  const n = schema.nodes;
  const out: FormatBarChoice[] = [];
  if (n.paragraph) out.push({ id: 'paragraph', label: 'Normal text', keys: 'Mod-Alt-0', run: setBlockType(n.paragraph), active: (s) => s.selection.$from.parent.type === n.paragraph });
  if (n.heading) {
    for (const level of [1, 2, 3, 4, 5, 6]) {
      out.push({
        id: `h${level}`, label: `Heading ${level}`, ...(keys[`Mod-Alt-${level}`] ? { keys: `Mod-Alt-${level}` } : {}),
        run: setBlockType(n.heading, { level }),
        active: (s) => s.selection.$from.parent.type === n.heading && Number(s.selection.$from.parent.attrs.level) === level,
      });
    }
  }
  if (n.code_block) out.push({ id: 'code', label: 'Code block', keys: 'Mod-Alt-c', run: setBlockType(n.code_block), active: (s) => s.selection.$from.parent.type === n.code_block });
  return out;
}

/** The bar's buttons, from the document's key bindings (`keys`, as `pandocKeys` makes them). */
export function pandocBar(schema: Schema, keys: Record<string, Command>): FormatBarItem[] {
  const n = schema.nodes;
  const m = schema.marks;
  const lists = [n.bullet_list, n.ordered_list];
  const items: (FormatBarItem | null)[] = [
    m.strong ? { id: 'bold', label: 'Bold', glyph: 'B', style: 'bold', keys: 'Mod-b', run: keys['Mod-b']!, active: (s) => markOn(s, m.strong!) } : null,
    m.em ? { id: 'italic', label: 'Italic', glyph: 'I', style: 'italic', keys: 'Mod-i', run: keys['Mod-i']!, active: (s) => markOn(s, m.em!) } : null,
    m.strike ? { id: 'strike', label: 'Struck through', glyph: 'S', style: 'strike', keys: 'Mod-Shift-x', run: keys['Mod-Shift-x']!, active: (s) => markOn(s, m.strike!) } : null,
    m.code ? { id: 'code', label: 'Code', glyph: '</>', style: 'mono', keys: 'Mod-e', run: keys['Mod-e']!, active: (s) => markOn(s, m.code!) } : null,
    // Raised and lowered (0396): no keys of their own, typed as ^this^ and ~this~.
    m.superscript ? { id: 'superscript', label: 'Superscript', glyph: 'x²', run: toggleMark(m.superscript), active: (s) => markOn(s, m.superscript!) } : null,
    m.subscript ? { id: 'subscript', label: 'Subscript', glyph: 'x₂', run: toggleMark(m.subscript), active: (s) => markOn(s, m.subscript!) } : null,
    m.link ? {
      id: 'link', label: 'Link', keys: 'Mod-k', run: keys['Mod-k']!, active: (s) => markOn(s, m.link!),
      glyph: icon(Link),
    } : null,
    // Colour and alignment (0439): each a small menu at the selection, as a table's.
    m.span ? {
      id: 'colour', label: 'Colour', divided: true, run: openColourMenu,
      active: (s) => colourAt(s, 'text') !== null || colourAt(s, 'background') !== null,
      glyph: icon(Baseline),
    } : null,
    n.fenced_div ? {
      id: 'align', label: 'Alignment', run: openAlignMenu, active: (s) => alignAt(s) !== null,
      glyph: icon(ALIGN_ICONS.center),
    } : null,
    // A heading, a level smaller at each tap: 1, 2, 3, then a paragraph again.
    n.heading && n.paragraph ? {
      id: 'heading', label: 'Heading (1, 2, 3, then none)', glyph: 'H', divided: true,
      active: (s) => s.selection.$from.parent.type === n.heading,
      // Where there is room for a list (0396, the bar over the text): the text's style, chosen by name.
      choices: styles(schema, keys),
      run: (state, dispatch, view) => {
        const parent = state.selection.$from.parent;
        const level = parent.type === n.heading ? Number(parent.attrs.level) : 0;
        const next = level >= 3 ? setBlockType(n.paragraph!) : setBlockType(n.heading!, { level: level + 1 });
        return next(state, dispatch, view);
      },
    } : null,
    n.bullet_list && n.list_item ? {
      id: 'bullets', label: 'Bullet list', keys: 'Mod-Shift-8', active: (s) => inList(s, n.bullet_list, lists),
      run: (state, dispatch, view) => (inList(state, n.bullet_list, lists) ? liftListItem(n.list_item!) : keys['Mod-Shift-8']!)(state, dispatch, view),
      glyph: icon(List),
    } : null,
    n.ordered_list && n.list_item ? {
      id: 'numbers', label: 'Numbered list', keys: 'Mod-Shift-7', active: (s) => inList(s, n.ordered_list, lists),
      run: (state, dispatch, view) => (inList(state, n.ordered_list, lists) ? liftListItem(n.list_item!) : keys['Mod-Shift-7']!)(state, dispatch, view),
      glyph: icon(ListOrdered),
    } : null,
    n.blockquote ? {
      id: 'quote', label: 'Block quote', keys: 'Mod-Shift-.', active: (s) => depthOf(s, n.blockquote) > 0,
      run: (state, dispatch, view) => (depthOf(state, n.blockquote) > 0 ? lift : keys['Mod-Shift-.']!)(state, dispatch, view),
      glyph: icon(TextQuote),
    } : null,
    // A box (0498): where there is room for a list, a callout, theorem, proof or epigraph chosen by name; else a note,
    // or out of the box the cursor is in.
    n.fenced_div ? {
      id: 'box', label: 'Box: a note, a theorem, a proof, an epigraph', active: (s) => !!boxAt(s),
      choices: boxChoices(),
      run: (state, dispatch, view) => setBox(boxAt(state) ? null : 'note')(state, dispatch, view),
      glyph: icon(PanelTop),
    } : null,
    n.list_item ? {
      id: 'outdent', label: 'Out a level', keys: 'Shift-Tab', run: either(liftListItem(n.list_item), keys['Mod-[']!),
      glyph: icon(ListIndentDecrease),
    } : null,
    n.list_item ? {
      id: 'indent', label: 'In a level', keys: 'Tab', run: sinkListItem(n.list_item),
      glyph: icon(ListIndentIncrease),
    } : null,
    keys['Mod-Alt-f'] ? { id: 'footnote', label: 'Footnote', glyph: '¹', divided: true, keys: 'Mod-Alt-f', run: keys['Mod-Alt-f'] } : null,
    n.horizontal_rule ? {
      id: 'rule', label: 'Line across the page', run: insertRule(n.horizontal_rule),
      glyph: icon(SeparatorHorizontal),
    } : null,
    // A table; in one, its menu (rows and columns), as Shift+F10 or a long press opens it.
    n.table ? {
      id: 'table', label: 'Table; in one, its rows and columns', keys: 'Mod-Alt-t', active: (s) => !!cellAt(s),
      // Asked whether it can be (no dispatch), the menu is not opened.
      run: (state, dispatch, view) => (cellAt(state) ? !dispatch || keys['Shift-F10']!(state, dispatch, view) : insertTable(state, dispatch, view)),
      glyph: icon(Table),
    } : null,
  ];
  return items.filter((i): i is FormatBarItem => !!i && !!i.run);
}
