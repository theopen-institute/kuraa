// Tables in the editor: a header row and then rows of cells, written as pipe
// tables, or as grid tables where a cell has lines (Shift+Enter breaks one) or
// the table was read from one (0102).
//
// `| a | b |` then Enter makes a table with those headings and an empty row to
// type in; Insert table (in the menu) makes an empty one. In a table, Tab and
// Shift+Tab move between cells (Tab in the last makes a row), Enter moves down
// (making a row at the bottom), and ⌘Enter leaves the table. Right-click a cell
// (or Shift+F10) for rows and columns: add above, below, left or right, or delete;
// with cells selected (dragged, Shift+click, Shift+arrows) the menu keeps them
// and deletes their rows ("Delete 3 rows") or their columns;
// right-clicking a misspelled word, its spelling suggestions first, where the
// page can ask the spell checker (the desktop app), as the menu it takes the
// place of would have had them. ⌥⌘T (or Insert table) makes an empty table.
//
// The editing is prosemirror-tables' (0159): selecting cells, the arrows between
// them, clearing selected cells, pasting cells, and adding and deleting rows and
// columns as steps on the rows and cells they touch, so a collaborator typing in
// another cell keeps what they type. What is Pandoc's is ours: the first row is
// always the header, the alignment keeps one letter per column, and a grid
// table's widths one per column.
import { displayWidth, type Spelling } from '@kuraa-writer/format-kit';
import { placeBy } from '@kuraa-writer/feature-ui';
import type { EditorContext } from '@kuraa-writer/prosemirror-kit';
import type { Fragment, Node as PMNode, NodeType, Schema } from 'prosemirror-model';
import { Plugin, Selection, TextSelection, type Command, type EditorState, type Transaction } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import {
  CellSelection, TableMap, addRowAfter, addRowBefore, addColumnAfter, addColumnBefore, cellAround, deleteColumn as removeColumns,
  deleteRow as removeRows, deleteTable as removeTable, goToNextCell, selectedRect, tableEditing,
} from 'prosemirror-tables';

interface CellAt {
  table: PMNode;
  /** Where the table starts. */
  pos: number;
  row: number;
  col: number;
}

/** The table cell the selection starts in (the cell a cell selection was begun from), if any. */
export function cellAt(state: EditorState): CellAt | null {
  const sel = state.selection;
  const $cell = sel instanceof CellSelection ? sel.$anchorCell : cellAround(sel.$from);
  if (!$cell) return null;
  // No cell spans rows or columns, so a cell's place in the rows is its place in the table.
  return { table: $cell.node(-1), pos: $cell.before(-1), row: $cell.index(-1), col: $cell.index() };
}

/** The cell the cursor is in, with the rows and the columns the selection spans (first and last of each). */
export interface Span extends CellAt {
  rows: [number, number];
  cols: [number, number];
}

/**
 * A text selection from one cell into another of the same table, as the cells
 * between them; any other selection as it is. (In the editor prosemirror-tables
 * makes such a selection a cell selection as it is made.)
 */
function asCells(state: EditorState): EditorState {
  const sel = state.selection;
  if (sel instanceof CellSelection) return state;
  const $a = cellAround(sel.$anchor);
  const $h = cellAround(sel.$head);
  if (!$a || !$h || $a.pos === $h.pos || $a.before(-1) !== $h.before(-1)) return state;
  return state.apply(state.tr.setSelection(new CellSelection($a, $h)));
}

/**
 * The rows and columns of the cells the selection spans in its table: a
 * rectangle of them. Null unless it starts in a table.
 */
export function spanAt(state: EditorState): Span | null {
  const at = cellAt(state);
  if (!at) return null;
  const cells = asCells(state);
  if (!(cells.selection instanceof CellSelection)) return { ...at, rows: [at.row, at.row], cols: [at.col, at.col] };
  const r = selectedRect(cells);
  return { ...at, rows: [r.top, r.bottom - 1], cols: [r.left, r.right - 1] };
}

const count = ([a, b]: [number, number]) => b - a + 1;

/** Rows of cell contents; null for an empty cell. */
type Cells = (Fragment | PMNode | null)[][];

/** A table from rows of cell contents: the first row the header, every row as wide as the widest. */
export function buildTable(schema: Schema, grid: Cells, attrs: Record<string, unknown> = {}): PMNode {
  const n = schema.nodes;
  const cols = Math.max(1, ...grid.map((r) => r.length));
  const rows = grid.map((cells, r) =>
    n.table_row!.create(null, Array.from({ length: cols }, (_, c) => n.table_cell!.create({ header: r === 0 }, cells[c] ?? null))),
  );
  const align = String(attrs.align ?? '');
  return n.table!.create({ ...attrs, align: Array.from({ length: cols }, (_, c) => align[c] || '-').join('') }, rows);
}

/** The cursor in a cell of the table at `tablePos` (at the end of its text, or its start). */
function cursorIn(doc: PMNode, tablePos: number, row: number, col: number, end = true): Selection {
  const table = doc.nodeAt(tablePos)!;
  const map = TableMap.get(table);
  const r = Math.max(0, Math.min(row, map.height - 1));
  const c = Math.max(0, Math.min(col, map.width - 1));
  const inTable = map.positionAt(r, c, table);
  return TextSelection.create(doc, tablePos + 1 + inTable + 1 + (end ? table.nodeAt(inTable)!.content.size : 0));
}

/**
 * Pandoc's rules for the table at `pos`, after a change: the first row is the
 * header (its cells `header`), the alignment has a letter per column and a grid
 * table's widths a width per column (a column added at the end '-' and 3 wide).
 */
function tidyTable(tr: Transaction, pos: number): Transaction {
  const table = tr.doc.nodeAt(pos);
  if (!table || table.type.spec.tableRole !== 'table') return tr;
  const width = TableMap.get(table).width;
  let rowPos = pos + 1;
  table.forEach((row, _o, r) => {
    let cellPos = rowPos + 1;
    row.forEach((cell) => {
      if (cell.attrs.header !== (r === 0)) tr.setNodeMarkup(cellPos, null, { ...cell.attrs, header: r === 0 });
      cellPos += cell.nodeSize;
    });
    rowPos += row.nodeSize;
  });
  const align = String(table.attrs.align ?? '');
  const widths = String(table.attrs.widths ?? '').split(' ').filter(Boolean);
  const fit = (list: string[], add: string) => [...list.slice(0, width), ...Array<string>(Math.max(0, width - list.length)).fill(add)];
  const attrs = { ...table.attrs, align: fit([...align], '-').join(''), widths: widths.length ? fit(widths, '3').join(' ') : '' };
  if (attrs.align !== align || attrs.widths !== table.attrs.widths) tr.setNodeMarkup(pos, null, attrs);
  return tr;
}

/** Commands on the table the selection is in: `fn` given the state (a text selection over cells made a cell selection), the cell it starts in and the cells it spans. */
const withTable = (fn: (state: EditorState, at: Span) => Transaction | null): Command => (state, dispatch) => {
  const at = spanAt(state);
  if (!at) return false;
  const tr = fn(asCells(state), at);
  if (!tr) return false;
  dispatch?.(tr.scrollIntoView());
  return true;
};

/** A prosemirror-tables command's transaction on `state`; null if it does nothing. */
function step(command: Command, state: EditorState): Transaction | null {
  let tr: Transaction | null = null;
  command(state, (t) => (tr = t));
  return tr;
}

/** A grid table's columns' widths (0102) with a column put in at `add` (its width to be found from its text), or columns `from`–`to` taken out; '' kept. */
function widthsWith(t: PMNode, change: { add: number } | { from: number; to: number }): string {
  const widths = String(t.attrs.widths ?? '').split(' ').filter(Boolean);
  if (!widths.length) return '';
  if ('add' in change) widths.splice(change.add, 0, '3');
  else widths.splice(change.from, change.to - change.from + 1);
  return widths.join(' ');
}

/** The table's alignment with a letter put in at `add` ('-': none), or the letters of columns `from`–`to` taken out. */
function alignWith(t: PMNode, change: { add: number } | { from: number; to: number }): string {
  const align = [...String(t.attrs.align ?? '').padEnd(TableMap.get(t).width, '-')];
  if ('add' in change) align.splice(change.add, 0, '-');
  else align.splice(change.from, change.to - change.from + 1);
  return align.join('');
}

/** A row above the cells selected or below them, the cursor in it (in the column it was in, or `col`). */
const addRowAt = (below: boolean, col?: number): Command => withTable((state, at) => {
  const tr = step(below ? addRowAfter : addRowBefore, state);
  if (!tr) return null;
  const row = below ? at.rows[1] + 1 : at.rows[0];
  tidyTable(tr, at.pos);
  return tr.setSelection(cursorIn(tr.doc, at.pos, row, col ?? at.col));
});

export const addRow = (below: boolean): Command => addRowAt(below);

/** A column to the left of the cells selected or to their right, its alignment none and its width found from its text. */
export const addColumn = (right: boolean): Command => withTable((state, at) => {
  const tr = step(right ? addColumnAfter : addColumnBefore, state);
  if (!tr) return null;
  const c = right ? at.cols[1] + 1 : at.cols[0];
  tr.setNodeMarkup(at.pos, null, { ...at.table.attrs, align: alignWith(at.table, { add: c }), widths: widthsWith(at.table, { add: c }) });
  tidyTable(tr, at.pos);
  return tr.setSelection(cursorIn(tr.doc, at.pos, at.row, c));
});

/**
 * The dashes a column needs (0858): its widest line as the editor has it (a cell's line break ending one), padding
 * included; the grid table written never has it narrower (grid.ts).
 */
function needed(table: PMNode, col: number): number {
  let most = 0;
  table.forEach((row) => {
    const cell = row.maybeChild(col);
    if (!cell) return;
    const text = cell.textBetween(0, cell.content.size, '\n', (leaf) => (leaf.type.name === 'hard_break' ? '\n' : ' '));
    for (const line of text.split('\n')) most = Math.max(most, displayWidth(line));
  });
  return Math.max(3, most + 2);
}

/** The dashes each column needs. */
export const neededWidths = (table: PMNode): number[] => Array.from({ length: TableMap.get(table).width }, (_, c) => needed(table, c));

/** Each column's width as the table would be written: as kept (a grid table's dashes), and never under what it needs. */
export function widthsNow(table: PMNode): number[] {
  const kept = String(table.attrs.widths ?? '').split(' ').filter(Boolean).map(Number);
  return neededWidths(table).map((w, c) => Math.max(w, kept[c] || 0));
}

/**
 * The columns of the cells selected made wider, or narrower (0858), by a quarter of their width: their dashes, which
 * Pandoc makes the columns' relative widths, so the table is written a grid table, its widths kept (0102). Narrower, never
 * under what its words need. Null where nothing would change.
 */
function widthsChanged(table: PMNode, cols: [number, number], wider: boolean): string | null {
  const widths = widthsNow(table);
  const was = widths.join(' ');
  for (let c = cols[0]; c <= cols[1]; c++) {
    const w = widths[c]!;
    const by = Math.max(2, Math.round(w / 4));
    widths[c] = wider ? w + by : Math.max(needed(table, c), w - by);
  }
  const now = widths.join(' ');
  return now === was ? null : now;
}

export const widenColumn = (wider: boolean): Command => withTable((state, at) => {
  const widths = widthsChanged(at.table, at.cols, wider);
  if (widths === null) return null;
  return state.tr.setNodeMarkup(at.pos, null, { ...at.table.attrs, widths });
});

export const deleteTable: Command = (state, dispatch) => {
  const at = cellAt(state);
  const tr = at && step(removeTable, state);
  if (!at || !tr) return false;
  dispatch?.(tr.setSelection(Selection.near(tr.doc.resolve(Math.min(at.pos, tr.doc.content.size)))).scrollIntoView());
  return true;
};

/** The row the cursor is in, or every row of the cells selected; all of them, the table. The cursor goes to the row after them. */
export const deleteRow: Command = (state, dispatch, view) => {
  const at = spanAt(state);
  if (!at) return false;
  if (count(at.rows) >= at.table.childCount) return deleteTable(state, dispatch, view);
  return withTable((cells) => {
    const tr = step(removeRows, cells);
    if (!tr) return null;
    tidyTable(tr, at.pos);
    return tr.setSelection(cursorIn(tr.doc, at.pos, at.rows[0], at.col));
  })(state, dispatch, view);
};

/** The column the cursor is in, or every column of the cells selected, their alignments and widths with them; all of them, the table. */
export const deleteColumn: Command = (state, dispatch, view) => {
  const at = spanAt(state);
  if (!at) return false;
  const [first, last] = at.cols;
  if (count(at.cols) >= TableMap.get(at.table).width) return deleteTable(state, dispatch, view);
  return withTable((cells) => {
    const tr = step(removeColumns, cells);
    if (!tr) return null;
    const gone = { from: first, to: last };
    tr.setNodeMarkup(at.pos, null, { ...at.table.attrs, align: alignWith(at.table, gone), widths: widthsWith(at.table, gone) });
    tidyTable(tr, at.pos);
    return tr.setSelection(cursorIn(tr.doc, at.pos, at.row, first));
  })(state, dispatch, view);
};

/** Tab: the next cell, or a new row after the last; Shift+Tab: the previous cell. The cursor at the end of its text. */
export const goToCell = (dir: 1 | -1): Command => (state, dispatch, view) => {
  if (!cellAt(state)) return false;
  // prosemirror-tables selects the cell's text: here the cursor goes after it, as typing goes on from there.
  const moved = goToNextCell(dir)(state, dispatch && ((tr) => dispatch(tr.setSelection(TextSelection.create(tr.doc, tr.selection.to)))));
  if (moved || dir < 0) return true; // the first cell: stay
  return addRowAt(true, 0)(state, dispatch, view);
};

/** Enter: the cell below, making a row at the bottom. */
const cellBelow: Command = (state, dispatch, view) => {
  const at = cellAt(state);
  if (!at) return false;
  if (at.row + 1 >= at.table.childCount) return addRow(true)(state, dispatch, view);
  dispatch?.(state.tr.setSelection(cursorIn(state.doc, at.pos, at.row + 1, at.col)).scrollIntoView());
  return true;
};

/** ⌘Enter: out of the table, into a paragraph after it. */
const leaveTable: Command = (state, dispatch) => {
  const at = cellAt(state);
  if (!at) return false;
  const after = at.pos + at.table.nodeSize;
  const next = state.doc.resolve(after).nodeAfter;
  if (dispatch) {
    if (next?.isTextblock && !next.type.spec.code) dispatch(state.tr.setSelection(TextSelection.create(state.doc, after + 1)).scrollIntoView());
    else {
      const tr = state.tr.insert(after, state.schema.nodes.paragraph!.create());
      dispatch(tr.setSelection(TextSelection.create(tr.doc, after + 1)).scrollIntoView());
    }
  }
  return true;
};

/**
 * The arrows out of a table, from its last row down (its first up; its last cell right, its first left), where the
 * block beyond is not text (another table, a code block, a rule) or there is none: the cursor beside the table, where
 * typing or Enter starts a paragraph. Where text is next, prosemirror-tables' arrows go into it.
 */
const outOfTable = (axis: 'vert' | 'horiz', dir: 1 | -1): Command => (state, dispatch, view) => {
  const at = cellAt(state);
  if (!at || !view || !state.selection.empty) return false;
  const rows = at.table.childCount;
  const cols = at.table.child(at.row).childCount;
  const edge = axis === 'vert' ? at.row === (dir > 0 ? rows - 1 : 0) : at.row === (dir > 0 ? rows - 1 : 0) && at.col === (dir > 0 ? cols - 1 : 0);
  if (!edge || !view.endOfTextblock(axis === 'vert' ? (dir > 0 ? 'down' : 'up') : (dir > 0 ? 'right' : 'left'))) return false;
  const $pos = state.doc.resolve(dir > 0 ? at.pos + at.table.nodeSize : at.pos);
  const next = dir > 0 ? $pos.nodeAfter : $pos.nodeBefore;
  if (next && !(next.isAtom || next.type.spec.isolating || next.type.spec.createGapCursor)) return false;
  if (!$pos.parent.contentMatchAt($pos.index()).defaultType?.isTextblock) return false;
  // The editor's gap cursor, by its name: its library is the editor's, and a second copy of it in this component would
  // name a second kind of selection `gapcursor`, which ProseMirror refuses. None where the editor has none.
  let gap: Selection;
  try {
    gap = Selection.fromJSON(state.doc, { type: 'gapcursor', pos: $pos.pos });
  } catch {
    return false;
  }
  if (dispatch) dispatch(state.tr.setSelection(gap).scrollIntoView());
  return true;
};

/** The cells of a typed header line, `| a | b |`; null if it is not one. */
export function headerCells(line: string): string[] | null {
  const m = /^\s*\|(.*)\|\s*$/.exec(line);
  if (!m) return null;
  const cells: string[] = [];
  let cur = '';
  const inner = m[1]!;
  for (let i = 0; i < inner.length; i++) {
    if (inner[i] === '\\' && inner[i + 1] === '|') {
      cur += '|';
      i++;
    } else if (inner[i] === '|') {
      cells.push(cur.trim());
      cur = '';
    } else cur += inner[i];
  }
  cells.push(cur.trim());
  return cells.length >= 1 && cells.some((c) => c !== '') ? cells : null;
}

/**
 * A table with `headings` (empty ones if not given) and one empty row, in place
 * of the block the cursor is in if `replace`, else after it (in place of an
 * empty paragraph). The cursor goes to the first cell to type in.
 */
function placeTable(headings: string[] | undefined, replace: boolean): Command {
  return (state, dispatch) => {
    const n = state.schema.nodes;
    if (!n.table || !n.table_row || !n.table_cell || cellAt(state)) return false;
    const { $from } = state.selection;
    // The innermost block whose parent may hold a table: the page, a list item, a quote.
    let d = $from.depth;
    while (d > 0 && !$from.node(d - 1).type.contentMatch.matchType(n.table) && !canHold($from.node(d - 1).type, n.table)) d--;
    if (d === 0) return false;
    const cols = headings?.length ?? 2;
    const head = Array.from({ length: cols }, (_, i) => (headings?.[i] ? state.schema.text(headings[i]!) : null));
    const table = buildTable(state.schema, [head, []]);
    if (!dispatch) return true;
    const block = $from.node(d);
    const inPlace = replace || (block.isTextblock && block.content.size === 0);
    const from = inPlace ? $from.before(d) : $from.after(d);
    const tr = state.tr.replaceWith(from, inPlace ? $from.after(d) : from, table);
    dispatch(tr.setSelection(cursorIn(tr.doc, from, headings ? 1 : 0, 0, false)).scrollIntoView());
    return true;
  };
}

/** Whether a block of this type may hold a table among its blocks. */
function canHold(parent: NodeType, table: NodeType): boolean {
  return parent.spec.content?.includes('block') === true && table.isInGroup('block');
}

/** Insert table: an empty one, after the block the cursor is in. */
export const insertTable: Command = placeTable(undefined, false);

/** `| a | b |` then Enter: a table with those headings. */
const tableOnEnter: Command = (state, dispatch, view) => {
  const { $from, empty } = state.selection;
  if (!empty || $from.parent.type.name !== 'paragraph' || $from.parentOffset !== $from.parent.content.size) return false;
  let plain = true;
  $from.parent.forEach((c) => {
    if (!c.isText) plain = false;
  });
  const cells = plain ? headerCells($from.parent.textContent) : null;
  return cells ? placeTable(cells, true)(state, dispatch, view) : false;
};

/** A question asked of the person, as the editor's window asks it (a table's caption). */
type Ask = EditorContext['ui']['askText'];

/**
 * The table's caption, asked for and written as Pandoc reads one (`: The harbour, 1890–1910`), the way it was written
 * before kept (`Table:`); its label at its end numbers it, as Quarto does (0501: `{#tbl-harbour}`, `@tbl-harbour`).
 */
function captionItem(view: EditorView, ask: Ask): MenuItem {
  return {
    label: 'Caption…',
    testid: 'table:caption',
    run: () => {
      const at = cellAt(view.state);
      if (!at) return;
      const raw = String(at.table.attrs.caption ?? '');
      const lead = /^Table:/.test(raw) ? 'Table: ' : ': ';
      void ask('Caption. End it with {#tbl-name} to number it.', raw.replace(/^(Table)?:[ \t]+/, ''), 'Save').then((value) => {
        const now = view.isDestroyed ? null : view.state.doc.nodeAt(at.pos);
        if (value === null || now?.type.name !== 'table') return;
        const text = value.replace(/\s+/g, ' ').trim();
        view.dispatch(view.state.tr.setNodeMarkup(at.pos, undefined, { ...now.attrs, caption: text ? `${lead}${text}` : '' }));
      });
    },
  };
}

export function tableKeys(ask?: Ask, textMenu?: TextMenu): Record<string, Command> {
  return {
    Tab: goToCell(1),
    'Shift-Tab': goToCell(-1),
    'Mod-Enter': leaveTable,
    ArrowDown: outOfTable('vert', 1),
    ArrowUp: outOfTable('vert', -1),
    ArrowRight: outOfTable('horiz', 1),
    ArrowLeft: outOfTable('horiz', -1),
    'Shift-F10': (state, _dispatch, view) => {
      if (!view || !cellAt(state)) return false;
      const at = view.coordsAtPos(state.selection.from);
      tableMenu(view, at.left, at.bottom, ask, textMenu);
      return true;
    },
  };
}

/** Commands for Enter: a typed header line makes a table; in a table, the cell below. */
export const tableEnter: Command[] = [tableOnEnter, cellBelow];

// ---------------------------------------------------------------------------
// The right-click menu

const plural = (n: number, one: string, many: string) => (n === 1 ? one : `${n} ${many}`);

const MENU: { label: string | ((span: Span) => string); testid: string; run: Command; danger?: boolean; can?: Command }[] = [
  { label: 'Add a row above', testid: 'table:row-above', run: addRow(false) },
  { label: 'Add a row below', testid: 'table:row-below', run: addRow(true) },
  { label: 'Add a column to the left', testid: 'table:column-left', run: addColumn(false) },
  { label: 'Add a column to the right', testid: 'table:column-right', run: addColumn(true) },
  { label: (s) => (count(s.cols) > 1 ? 'Make the columns wider' : 'Make the column wider'), testid: 'table:wider', run: widenColumn(true) },
  { label: (s) => (count(s.cols) > 1 ? 'Make the columns narrower' : 'Make the column narrower'), testid: 'table:narrower', run: widenColumn(false), can: widenColumn(false) },
  { label: (s) => `Delete ${plural(count(s.rows), 'the row', 'rows')}`, testid: 'table:delete-row', run: deleteRow, danger: true },
  { label: (s) => `Delete ${plural(count(s.cols), 'the column', 'columns')}`, testid: 'table:delete-column', run: deleteColumn, danger: true },
  { label: 'Delete the table', testid: 'table:delete', run: deleteTable, danger: true },
];

interface MenuItem { label: string; testid: string; run?: () => void; danger?: boolean; divided?: boolean }

/**
 * Whether the platform's word breaker can be used: a page's always can. A Node built with ICU's English data alone
 * (`small-icu`, 0135) crashes outright on making one (signal 11, which no `try` catches: see search's analyze.ts), so
 * it is not even tried there; a word is found by its letters instead (FALLBACK_WORD).
 */
const hasWordBreaker = (): boolean =>
  !(globalThis as { process?: { config?: { variables?: { icu_small?: unknown } } } }).process?.config?.variables?.icu_small && typeof Intl.Segmenter === 'function';
let wordBreaker = hasWordBreaker();
/** For tests: as where there is no word breaker (false), or as it is here (null). */
export function useWordBreaker(on: boolean | null): void {
  wordBreaker = on ?? hasWordBreaker();
}
let segmenter: Intl.Segmenter | null = null;

/** A word where there is no word breaker: letters, marks and digits, with apostrophes inside it (as ICU's: `bee’s`, not `-like`). */
const FALLBACK_WORD = /[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}\p{N}]+)*/gu;

/** The words of a text and where each is: by the platform's word breaker, or FALLBACK_WORD where there is none or it fails. */
function wordsOf(text: string): { index: number; segment: string }[] {
  if (wordBreaker) {
    try {
      segmenter ??= new Intl.Segmenter(undefined, { granularity: 'word' });
      return [...segmenter.segment(text)].filter((w) => w.isWordLike);
    } catch {
      wordBreaker = false;
    }
  }
  return [...text.matchAll(FALLBACK_WORD)].map((m) => ({ index: m.index, segment: m[0] }));
}

/**
 * The word at a place in the text, and where it is; null if none (between words, or no letters in it). The word as the
 * platform's word breaker finds it (Intl.Segmenter: words in Chinese, Japanese and Thai too, which have no spaces
 * between them), in the textblock's whole text, so a word partly in bold or a link is the whole word. Anything else in
 * the line (an image, a citation) is no part of a word. A place at a word's edge is in it: its start first, then its end.
 */
export function wordAt(doc: PMNode, pos: number): { word: string; from: number; to: number } | null {
  const $pos = doc.resolve(pos);
  const parent = $pos.parent;
  if (!parent.isTextblock) return null;
  // One character for each place in the line: its text, and U+FFFC for each place of anything else.
  let text = '';
  parent.forEach((child) => {
    text += child.isText ? child.text! : '￼'.repeat(child.nodeSize);
  });
  const start = $pos.start();
  const at = pos - start;
  const words = wordsOf(text);
  const w = words.find((w) => w.index <= at && at < w.index + w.segment.length) ?? words.find((w) => w.index + w.segment.length === at);
  if (!w || !/\p{L}/u.test(w.segment)) return null;
  return { word: w.segment, from: start + w.index, to: start + w.index + w.segment.length };
}

/** A misspelled word's lines for the menu: its suggestions (each replacing it), then Add to Dictionary. None if it is spelled right, or the spell checker cannot be asked. */
async function spellingItems(view: EditorView, spelling: Spelling | undefined, at: number): Promise<MenuItem[]> {
  const found = spelling ? wordAt(view.state.doc, at) : null;
  const suggestions = found ? await Promise.resolve(spelling!.suggest(found.word)).catch(() => null) : null;
  if (!found || !suggestions) return [];
  const { word, from, to } = found;
  const replace = (by: string) => () => {
    // Only if the word is still there (someone else may have changed the cell meanwhile).
    if (view.state.doc.textBetween(from, to) !== word) return;
    view.dispatch(view.state.tr.insertText(by, from, to).scrollIntoView());
  };
  return [
    ...suggestions.map((s, i) => ({ label: s, testid: `spelling:${i}`, run: replace(s) })),
    ...(suggestions.length ? [] : [{ label: 'No suggestions', testid: 'spelling:none' }]),
    { label: 'Add to Dictionary', testid: 'spelling:learn', run: () => spelling!.learn(word) },
  ];
}

/** The editor's text menu (0791), where it has one: `EditorUi.textMenu`. */
type TextMenu = EditorContext['ui']['textMenu'];

/** The table's own items for the cell or cells selected: its rows and columns, its caption. */
function tableItems(view: EditorView, ask?: Ask): MenuItem[] {
  const span = spanAt(view.state);
  if (!span) return [];
  return [
    // An item that would do nothing here left out (a column already as narrow as its words).
    ...MENU.filter((item) => !item.can || item.can(view.state)).map(({ can: _can, ...item }) => ({
      ...item,
      label: typeof item.label === 'string' ? item.label : item.label(span),
      run: () => item.run(view.state, view.dispatch, view),
    })),
    ...(ask ? [{ ...captionItem(view, ask), divided: true }] : []),
  ];
}

/**
 * The menu for the cell or cells selected: the editor's text menu with the table's items after its own (0791: the
 * spelling, Cut, Copy and Paste, what components do with the selection), where the editor has one; else the table's
 * own, with `before` (the spelling) first.
 */
function tableMenu(view: EditorView, x: number, y: number, ask?: Ask, textMenu?: TextMenu, before: MenuItem[] = []): void {
  if (textMenu) textMenu({ x, y }, tableItems(view, ask));
  else openTableMenu(view, x, y, before, ask);
}

function openTableMenu(view: EditorView, x: number, y: number, before: MenuItem[] = [], ask?: Ask): void {
  document.querySelector('.format-pandoc-table-menu')?.remove();
  const menu = document.createElement('div');
  menu.className = 'format-pandoc-table-menu';
  menu.setAttribute('role', 'menu');
  menu.dataset.testid = 'table-menu';
  const close = () => {
    menu.remove();
    window.removeEventListener('mousedown', outside, true);
    window.removeEventListener('scroll', close, true);
    window.removeEventListener('blur', close);
  };
  const outside = (e: Event) => {
    if (!menu.contains(e.target as Node)) close();
  };
  const own = tableItems(view, ask);
  const items: MenuItem[] = [...before, ...own.map((item, i) => (i === 0 && before.length > 0 ? { ...item, divided: true } : item))];
  for (const item of items) {
    if (item.divided) {
      const line = document.createElement('div');
      line.className = 'format-pandoc-table-menu-divider';
      line.setAttribute('role', 'separator');
      menu.append(line);
    }
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'menuitem');
    b.textContent = item.label;
    b.dataset.testid = item.testid;
    if (item.danger) b.className = 'format-pandoc-table-menu-danger';
    if (!item.run) b.disabled = true;
    b.addEventListener('click', () => {
      close();
      view.focus();
      item.run?.();
    });
    menu.append(b);
  }
  menu.addEventListener('keydown', (e) => {
    const buttons = [...menu.querySelectorAll('button')].filter((b) => !b.disabled);
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      view.focus();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      buttons[(i + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length]?.focus();
    }
  });
  document.body.append(menu);
  // At the point, kept on the screen (0497); closed, not followed, as the page scrolls.
  placeBy(menu, { x, y }, { gap: 0, margin: 4, follow: false });
  menu.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
  window.addEventListener('mousedown', outside, true);
  window.addEventListener('scroll', close, true);
  window.addEventListener('blur', close);
}

/**
 * Text selected that holds `pos` in one textblock (a cell's line): the page's selection (the system's, as a right-click
 * left it: a word selected on a Mac, which ProseMirror reads a moment later), else the editor's. Null where none does.
 */
function selectedAt(view: EditorView, pos: number): TextSelection | null {
  const holds = (anchor: number, head: number) => {
    const from = Math.min(anchor, head);
    const to = Math.max(anchor, head);
    if (from === to || pos < from || pos > to) return null;
    const doc = view.state.doc;
    const $from = doc.resolve(from);
    return $from.sameParent(doc.resolve(to)) ? TextSelection.create(doc, anchor, head) : null;
  };
  const s = (view.root as Document).getSelection?.();
  if (s?.anchorNode && s.focusNode && view.dom.contains(s.anchorNode) && view.dom.contains(s.focusNode)) {
    try {
      const found = holds(view.posAtDOM(s.anchorNode, s.anchorOffset), view.posAtDOM(s.focusNode, s.focusOffset));
      if (found) return found;
    } catch {
      // A place the editor cannot map: the editor's selection, below.
    }
  }
  const now = view.state.selection;
  return now instanceof TextSelection ? holds(now.anchor, now.head) : null;
}

/** Whether the selection is of several cells (or a text selection from one cell into another), `pos` in one of them. */
function inSelectedCells(state: EditorState, pos: number): boolean {
  const sel = asCells(state).selection;
  return sel instanceof CellSelection && sel.ranges.length > 1 && sel.ranges.some((r) => r.$from.pos - 1 <= pos && pos <= r.$to.pos + 1);
}

/**
 * The tables of `doc` not in `old` as they were (new, or changed), by where
 * they start: the children that are not the same nodes looked into, as
 * prosemirror-tables' `fixTables` does.
 */
function changedTables(old: PMNode, doc: PMNode, f: (pos: number) => void, offset = 0): void {
  const visit = (node: PMNode, pos: number) => {
    if (node.type.spec.tableRole === 'table') f(pos);
    return node.type.spec.tableRole !== 'table' && !node.isTextblock;
  };
  let j = 0;
  outer: for (let i = 0; i < doc.childCount; i++) {
    const child = doc.child(i);
    for (let scan = j, e = Math.min(old.childCount, i + 3); scan < e; scan++) {
      if (old.child(scan) === child) {
        j = scan + 1;
        offset += child.nodeSize;
        continue outer;
      }
    }
    if (visit(child, offset)) {
      if (j < old.childCount && old.child(j).sameMarkup(child)) changedTables(old.child(j), child, f, offset + 1);
      else child.nodesBetween(0, child.content.size, visit, offset + 1);
    }
    offset += child.nodeSize;
  }
}

/**
 * prosemirror-tables' editing, its own tidying (a row made as wide as the
 * others, the selection made whole cells) after this device's changes alone:
 * two devices each widening the same row, for one change of a collaborator's,
 * would make it too wide for the rest, and they again, and so on.
 */
function cellEditing(isRemote: (tr: Transaction) => boolean): Plugin {
  const base = tableEditing();
  const append = base.spec.appendTransaction!;
  return new Plugin({
    ...base.spec,
    appendTransaction: (trs, old, state) => (trs.some(isRemote) ? null : append.call(base, trs, old, state)),
  });
}

/**
 * Tables in the editor: prosemirror-tables' editing; after each change of this
 * device's, the tables it changed kept to Pandoc's rules (`tidyTable`); and
 * right-click in a table: put the cursor there and offer its rows and columns
 * (a misspelled word's suggestions first); right-clicked inside cells
 * selected, the selection kept, the menu for their rows and columns.
 */
export function tablePlugins(ctx?: EditorContext): Plugin[] {
  const isRemote = (tr: Transaction) => ctx?.isRemote(tr) ?? false;
  return [
    cellEditing(isRemote),
    new Plugin({
      appendTransaction(trs, old, state) {
        if (!trs.some((t) => t.docChanged && !isRemote(t))) return null;
        const tr = state.tr;
        changedTables(old.doc, state.doc, (pos) => tidyTable(tr, pos));
        return tr.docChanged ? tr : null;
      },
      props: {
        handleDOMEvents: {
          // A right-click inside cells selected keeps them: the browser would otherwise put the caret where it landed.
          mousedown(view, e) {
            if (e.button !== 2 || !view.editable) return false;
            const hit = view.posAtCoords({ left: e.clientX, top: e.clientY });
            if (!hit || !inSelectedCells(view.state, hit.pos)) return false;
            e.preventDefault();
            return true;
          },
          contextmenu(view, e) {
            if (!view.editable || !(e.target as HTMLElement).closest?.('td, th')) return false;
            const hit = view.posAtCoords({ left: e.clientX, top: e.clientY });
            if (!hit) return false;
            const textMenu = ctx?.ui.textMenu;
            if (inSelectedCells(view.state, hit.pos)) {
              e.preventDefault();
              tableMenu(view, e.clientX, e.clientY, ctx?.ui.askText, textMenu);
              return true;
            }
            // Text selected where it was right-clicked kept (the system's: a word selected on a Mac, which the editor
            // reads a moment later), for what components do with it; else the cursor where it was.
            const sel = (textMenu ? selectedAt(view, hit.pos) : null) ?? TextSelection.near(view.state.doc.resolve(hit.pos));
            const state = view.state.apply(view.state.tr.setSelection(sel));
            if (!cellAt(state)) return false;
            e.preventDefault();
            if (!view.state.selection.eq(sel)) view.dispatch(view.state.tr.setSelection(sel));
            if (textMenu) {
              tableMenu(view, e.clientX, e.clientY, ctx?.ui.askText, textMenu);
              return true;
            }
            // Once the spell checker has answered: at once in the Electron app, a moment later in the Tauri app.
            const { clientX, clientY } = e;
            void spellingItems(view, ctx?.ui.spelling, hit.pos).then((before) => openTableMenu(view, clientX, clientY, before, ctx?.ui.askText));
            return true;
          },
        },
      },
    }),
  ];
}
