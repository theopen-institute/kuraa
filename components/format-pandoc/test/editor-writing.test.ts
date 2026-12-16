// The editor's writing commands, without a page: tables made and changed and
// written as pipe tables, citations named from the bibliography, conflicts
// visited in turn, and paths resolved against the document.
import { describe, expect, it } from 'vitest';
import { EditorState, TextSelection, type Command, type Transaction } from 'prosemirror-state';
import { CellSelection, TableMap } from 'prosemirror-tables';
import type { EditorContext } from '@kuraa-writer/prosemirror-kit';
import { pandocMarkdown as md } from '../src/index.js';
import {
  addColumn, addRow, Bibliography, cellAt, citationLabel, conflictPositions, createPandocEditor, deleteColumn, deleteRow, goToCell,
  headerCells, insertTable, nextConflict, spanAt, versionDateLabel, wordAt, workspacePath,
} from '../src/editor/index.js';
import { useWordBreaker } from '../src/editor/tables.js';

function stateAt(src: string, text: string, offset = 0): EditorState {
  const doc = md.parse(src).doc;
  let at = -1;
  doc.descendants((node, pos) => {
    if (at < 0 && node.isText && node.text!.includes(text)) at = pos + node.text!.indexOf(text) + offset;
  });
  if (at < 0) throw new Error(`no ${text}`);
  return EditorState.create({ doc, selection: TextSelection.create(doc, at) });
}

function run(state: EditorState, ...commands: Command[]): EditorState {
  for (const c of commands) {
    let next = state;
    expect(c(state, (tr) => (next = state.apply(tr)))).toBe(true);
    state = next;
  }
  return state;
}

const type = (state: EditorState, text: string) => state.apply(state.tr.insertText(text));
const out = (state: EditorState) => md.serialize(state.doc);

describe('tables', () => {
  it('inserts a table that is written as a pipe table and read back the same', () => {
    let s = run(stateAt('Before.\n', 'Before.', 7), insertTable);
    s = type(s, 'Site');
    s = run(s, goToCell(1));
    s = type(s, 'Bees');
    s = run(s, goToCell(1));
    s = type(s, 'Roof A');
    s = run(s, goToCell(1));
    s = type(s, '12 | 13');
    expect(out(s)).toBe('Before.\n\n| Site | Bees |\n|---|---|\n| Roof A | 12 \\| 13 |\n');
    expect(md.parse(out(s)).doc.eq(s.doc)).toBe(true);
  });

  it('makes a row when Tab leaves the last cell, and goes back with Shift+Tab', () => {
    let s = stateAt('| a | b |\n|---|---|\n| 1 | 2 |\n', '2', 1);
    s = run(s, goToCell(1));
    expect(cellAt(s)).toMatchObject({ row: 2, col: 0 });
    expect(s.doc.firstChild!.childCount).toBe(3);
    s = run(s, goToCell(-1));
    expect(cellAt(s)).toMatchObject({ row: 1, col: 1 });
  });

  it('adds and deletes rows and columns, keeping the header first and an alignment per column', () => {
    let s = stateAt('| a | b |\n|:--|--:|\n| 1 | 2 |\n', 'a', 1);
    s = run(s, addRow(false));
    expect(out(s)).toBe('|  |  |\n|:---|---:|\n| a | b |\n| 1 | 2 |\n');
    s = run(s, deleteRow);
    expect(out(s)).toBe('| a | b |\n|:---|---:|\n| 1 | 2 |\n');
    s = run(stateAt(out(s), 'a', 1), addColumn(true));
    expect(out(s)).toBe('| a |  | b |\n|:---|---|---:|\n| 1 |  | 2 |\n');
    s = run(stateAt(out(s), 'b'), deleteColumn);
    expect(out(s)).toBe('| a |  |\n|:---|---|\n| 1 |  |\n');
    expect(md.parse(out(s)).doc.eq(s.doc)).toBe(true);
  });

  /** A selection from `from` (its start) to `to` (its end) in the parsed source. */
  const between = (src: string, from: string, to: string) => {
    const a = stateAt(src, from);
    const b = stateAt(src, to, to.length);
    return a.apply(a.tr.setSelection(TextSelection.create(a.doc, a.selection.from, b.selection.from)));
  };
  const four = '| a | b | c |\n|:--|---|--:|\n| 1 | 2 | 3 |\n| 4 | 5 | 6 |\n| 7 | 8 | 9 |\n';

  it('deletes every row a selection spans, the cursor in the row after them', () => {
    const s = run(between(four, '2', '4'), deleteRow);
    expect(out(s)).toBe('| a | b | c |\n|:---|---|---:|\n| 7 | 8 | 9 |\n');
    expect(cellAt(s)).toMatchObject({ row: 1 });
    expect(spanAt(between(four, '2', '8'))).toMatchObject({ rows: [1, 3], cols: [1, 1] });
  });

  it('deletes the columns a selection spans in one row, their alignments and widths with them', () => {
    expect(out(run(between(four, 'a', 'b'), deleteColumn))).toBe('| c |\n|---:|\n| 3 |\n| 6 |\n| 9 |\n');
    const grid = '+---+---+---+\n| a | b | c |\n+===+===+===+\n| 1 | 2 | 3 |\n+---+---+---+\n';
    const s = run(between(grid, 'b', 'c'), deleteColumn);
    expect(s.doc.firstChild!.attrs.widths.split(' ')).toHaveLength(1);
  });

  it('deletes the table when a selection spans all its rows, or all its columns', () => {
    expect(out(run(between(four, 'a', '9'), deleteRow))).toBe('');
    expect(out(run(between(four, '4', '6'), deleteColumn))).toBe('');
  });

  /** The cells from the one holding `from` to the one holding `to`, selected as prosemirror-tables selects them. */
  const cells = (src: string, from: string, to: string) => {
    const a = stateAt(src, from);
    const b = stateAt(src, to);
    const $a = a.doc.resolve(a.selection.$from.before());
    const $b = a.doc.resolve(b.selection.$from.before());
    return a.apply(a.tr.setSelection(new CellSelection($a, $b)));
  };

  it('deletes the rows and the columns of cells selected: a rectangle of them', () => {
    const s = cells(four, '2', '6');
    expect(spanAt(s)).toMatchObject({ rows: [1, 2], cols: [1, 2] });
    expect(out(run(s, deleteRow))).toBe('| a | b | c |\n|:---|---|---:|\n| 7 | 8 | 9 |\n');
    expect(out(run(s, deleteColumn))).toBe('| a |\n|:---|\n| 1 |\n| 4 |\n| 7 |\n');
    expect(out(run(cells(four, 'a', '7'), deleteColumn))).toBe('| b | c |\n|---|---:|\n| 2 | 3 |\n| 5 | 6 |\n| 8 | 9 |\n');
  });

  it('adds a row after the cells selected, and a column to their right', () => {
    const s = cells(four, '1', '5');
    const below = run(s, addRow(true));
    expect(out(below)).toBe('| a | b | c |\n|:---|---|---:|\n| 1 | 2 | 3 |\n| 4 | 5 | 6 |\n|  |  |  |\n| 7 | 8 | 9 |\n');
    expect(cellAt(below)).toMatchObject({ row: 3, col: 0 });
    const right = run(s, addColumn(true));
    expect(out(right).split('\n').slice(0, 2)).toEqual(['| a | b |  | c |', '|:---|---|---|---:|']);
    expect(cellAt(right)).toMatchObject({ row: 1, col: 2 });
  });

  it('makes the next row the header when the header row goes, and a row added above it the header', () => {
    let s = run(stateAt(four, 'b'), deleteRow);
    expect(s.doc.firstChild!.firstChild!.firstChild!.attrs.header).toBe(true);
    expect(md.parse(out(s)).doc.eq(s.doc)).toBe(true);
    s = run(s, addRow(false));
    const rows = s.doc.firstChild!;
    expect([rows.child(0).firstChild!.attrs.header, rows.child(1).firstChild!.attrs.header]).toEqual([true, false]);
    expect(md.parse(out(s)).doc.eq(s.doc)).toBe(true);
  });

  it('changes only the rows and cells a change is to, the others the same nodes', () => {
    const s = stateAt(four, '5');
    const before = s.doc.firstChild!;
    const after = run(s, addRow(true)).doc.firstChild!;
    expect(after.child(1)).toBe(before.child(1));
    expect(after.child(4)).toBe(before.child(3));
    const wider = run(s, addColumn(false)).doc.firstChild!;
    expect(wider.child(2).child(0)).toBe(before.child(2).child(0));
  });

  it('puts the cursor after the text of the cell Tab goes to', () => {
    const s = run(stateAt(four, '1'), goToCell(1));
    expect(s.selection.empty).toBe(true);
    expect(out(type(s, '!'))).toContain('| 1 | 2! | 3 |');
    expect(run(stateAt(four, 'a'), goToCell(-1)).selection.from).toBe(stateAt(four, 'a').selection.from);
  });

  it('reads a short row of a pipe table as wide as the rest, and writes it as before', () => {
    const src = '| a | b | c |\n|---|---|---|\n| 1 |\n';
    const doc = md.parse(src).doc;
    expect(doc.firstChild!.child(1).childCount).toBe(3);
    expect(doc.firstChild!.attrs.align).toBe('---');
    expect(md.serialize(doc)).toBe('| a | b | c |\n|---|---|---|\n| 1 |  |  |\n');
  });

  it('reads a typed header line', () => {
    expect(headerCells('| Site | Bees |')).toEqual(['Site', 'Bees']);
    expect(headerCells('| a \\| b | c |')).toEqual(['a | b', 'c']);
    expect(headerCells('| |')).toBe(null);
    expect(headerCells('a | b')).toBe(null);
  });
});

describe('tables in the editor, with its plugins', () => {
  const REMOTE = 'remote';
  const ctx: EditorContext = {
    schema: md.schema,
    readOnly: false,
    history: { undo: () => false, redo: () => false },
    isRemote: (tr) => tr.getMeta(REMOTE) === true,
    ui: { askText: async () => null, askConfirm: async () => false },
    service: () => null,
  };
  const editing = (src: string) => {
    const doc = md.parse(src).doc;
    return EditorState.create({ doc, plugins: createPandocEditor().plugins!(ctx), selection: TextSelection.create(doc, 1) });
  };
  const src = '| a | b |\n|---|---|\n| 1 | 2 |\n';
  /** The second row's last cell taken away, as a collaborator's change crossing another's may leave a row. */
  const shorten = (s: EditorState) => {
    const row = s.doc.firstChild!.child(0).nodeSize + 1;
    const cell = row + 1 + s.doc.firstChild!.child(1).child(0).nodeSize;
    return s.tr.delete(cell, cell + s.doc.firstChild!.child(1).child(1).nodeSize);
  };

  it('makes a row this device shortened as wide as the rest again, and leaves one a collaborator did', () => {
    const local = editing(src);
    expect(local.apply(shorten(local)).doc.firstChild!.child(1).childCount).toBe(2);
    const remote = editing(src);
    expect(remote.apply(shorten(remote).setMeta(REMOTE, true)).doc.firstChild!.child(1).childCount).toBe(1);
  });

  it('keeps the first row the header and an alignment per column after any change of its own', () => {
    const s = editing('| a | b |\n|:--|--:|\n| 1 | 2 |\n');
    const n = md.schema.nodes;
    const row = n.table_row!.create(null, [n.table_cell!.create(), n.table_cell!.create(), n.table_cell!.create()]);
    const next = s.apply(s.tr.insert(1, row));
    const table = next.doc.firstChild!;
    expect(table.child(0).child(0).attrs.header).toBe(true);
    expect(table.child(1).child(0).attrs.header).toBe(false);
    expect(table.attrs.align).toBe('lr-');
    expect(TableMap.get(table).width).toBe(3);
  });
});

describe('math typed', () => {
  const ctx: EditorContext = {
    schema: md.schema,
    readOnly: false,
    history: { undo: () => false, redo: () => false },
    isRemote: () => false,
    ui: { askText: async () => null, askConfirm: async () => false },
    service: () => null,
  };
  /** Text typed a character at a time, as the editor takes it: each is the rules' to handle first. */
  function typed(text: string): EditorState {
    const doc = md.parse('').doc;
    let state = EditorState.create({ doc, plugins: createPandocEditor().plugins!(ctx), selection: TextSelection.create(doc, 1) });
    const view = { get state() { return state; }, composing: false, dispatch: (tr: Transaction) => { state = state.apply(tr); } };
    for (const ch of text) {
      const { from, to } = state.selection;
      const handled = state.plugins.some((p) => (p.props.handleTextInput as ((...args: unknown[]) => boolean) | undefined)?.call(p, view, from, to, ch, () => state.tr.insertText(ch, from, to)));
      if (!handled) state = state.apply(state.tr.insertText(ch, from, to));
    }
    return state;
  }
  const mathOf = (s: EditorState) => {
    const found: string[] = [];
    s.doc.descendants((node) => { if (node.type.name === 'math_inline') found.push(String(node.attrs.tex)); });
    return found;
  };

  it('between dollar signs is math', () => {
    const s = typed('where $x^2$ is small');
    expect(mathOf(s)).toEqual(['x^2']);
    expect(out(s)).toBe('where $x^2$ is small\n');
    expect(md.parse(out(s)).doc.eq(s.doc)).toBe(true);
  });

  it('a range of prices is not: a digit after the closing sign leaves the text as typed, as Pandoc reads it', () => {
    const s = typed('from $5-$10 a day');
    expect(mathOf(s)).toEqual([]);
    expect(s.doc.textContent).toBe('from $5-$10 a day');
    expect(md.parse(out(s)).doc.eq(s.doc)).toBe(true);
    // Math stays math before anything else.
    expect(mathOf(typed('so $x$, $y$. And $2x$ too'))).toEqual(['x', 'y', '2x']);
  });
});

describe('the word right-clicked in a table (for its spelling suggestions)', () => {
  const at = (src: string, text: string, offset: number) => {
    const s = stateAt(src, text, offset);
    return wordAt(s.doc, s.selection.from);
  };
  const src = '| Site | Notes |\n|---|---|\n| Kew | the bee’s **nset**-like hive |\n';

  it('is the whole word, from inside it or at either edge', () => {
    expect(at(src, 'bee’s', 2)?.word).toBe('bee’s');
    expect(at(src, 'bee’s', 0)?.word).toBe('bee’s');
    expect(at(src, 'bee’s', 5)?.word).toBe('bee’s');
  });

  it('stops at a hyphen, as the word breaker does: each part is a word of its own', () => {
    const w = at(src, 'nset', 1)!;
    expect(w.word).toBe('nset');
    expect(stateAt(src, 'nset').doc.textBetween(w.from, w.to)).toBe('nset');
  });

  it('is the whole word across its marks, a word partly bold or a link; replaced whole', () => {
    const partly = '| Site | Notes |\n|---|---|\n| Kew | the **ns**et [hi](https://x.org)ve here |\n';
    const w = at(partly, 'et', 1)!;
    expect(w.word).toBe('nset');
    const s = stateAt(partly, 'et', 1);
    expect(s.doc.textBetween(w.from, w.to)).toBe('nset');
    expect(at(partly, 'hi', 1)?.word).toBe('hive');
    const after = s.apply(s.tr.insertText('nest', w.from, w.to));
    expect(after.doc.textContent).toContain('the nest hive here');
  });

  it('finds words in scripts without spaces (Chinese, Japanese, Thai) by the word breaker', () => {
    const cell = (text: string) => `| a | b |\n|---|---|\n| ${text} | x |\n`;
    const thai = at(cell('ภาษาไทยง่ายนิดเดียว'), 'ภาษาไทยง่ายนิดเดียว', 1)!;
    expect(thai.word.length).toBeLessThan('ภาษาไทยง่ายนิดเดียว'.length);
    expect('ภาษาไทยง่ายนิดเดียว'.startsWith(thai.word)).toBe(true);
    const zh = at(cell('我们今天去公园'), '我们今天去公园', 0)!;
    expect(zh.word.length).toBeLessThan('我们今天去公园'.length);
  });

  it('is no part of an atom in the line, and none between words, or without letters', () => {
    expect(at('| a | b |\n|---|---|\n| 12 34 | x |\n', '12', 1)).toBeNull();
    expect(at(src, ' hive', 0)?.word).toBe('like');
    const cited = '| a | b |\n|---|---|\n| as [@smith2020]said | x |\n';
    expect(at(cited, 'said', 0)?.word).toBe('said');
  });

  it('without a word breaker (a Node with small ICU), by letters and apostrophes, across marks still', () => {
    useWordBreaker(false);
    try {
      expect(at(src, 'bee’s', 2)?.word).toBe('bee’s');
      expect(at(src, 'nset', 1)?.word).toBe('nset');
      expect(at('| a | b |\n|---|---|\n| the **ns**et hive |  x |\n', 'et', 1)?.word).toBe('nset');
      expect(at(src, ' hive', 0)?.word).toBe('like');
    } finally {
      useWordBreaker(null);
    }
  });
});

describe('citations in the editor', () => {
  const ctx = {} as EditorContext;
  const bib = new Bibliography(ctx);
  bib.entries.set('smith2020', { key: 'smith2020', authors: ['Smith'], year: '2020', title: 'Tides' });
  bib.entries.set('doe2019', { key: 'doe2019', authors: ['Doe', 'Roe'], year: '2019', title: 'Marsh' });

  it('names what a citation cites', () => {
    bib.loaded = true;
    expect(citationLabel('@smith2020', bib)).toEqual({ label: 'Smith 2020', unknown: [] });
    expect(citationLabel('@smith2020 [p. 3]', bib).label).toBe('Smith 2020, p. 3');
    expect(citationLabel('[see @smith2020, p. 3; -@doe2019]', bib).label).toBe('(see Smith 2020, p. 3; 2019)');
    expect(citationLabel('[@nobody]', bib)).toEqual({ label: '(@nobody)', unknown: ['nobody'] });
    bib.loaded = false;
    expect(citationLabel('[@nobody]', bib).unknown).toEqual([]);
  });

  it('finds entries by key, author or title', () => {
    expect(bib.search('smi').map((e) => e.key)).toEqual(['smith2020']);
    expect(bib.search('roe').map((e) => e.key)).toEqual(['doe2019']);
    expect(bib.search('marsh').map((e) => e.key)).toEqual(['doe2019']);
    expect(bib.search('').map((e) => e.key)).toEqual(['doe2019', 'smith2020']);
  });
});

describe('conflicts', () => {
  const src = 'Intro.\n\n:::: {.conflict}\n::: {.version by="Ada" commit="3f2c1e0"}\nOne.\n:::\n\n::: {.version by="Bo" commit="9a41d7b"}\nTwo.\n:::\n::::\n\nMiddle.\n\n:::: {.conflict}\n::: {.version by="Ada"}\nThree.\n:::\n\n::: {.version by="Bo"}\nFour.\n:::\n::::\n';

  it('goes to each conflict in turn, then back to the first', () => {
    let s = stateAt(src, 'Intro.');
    const [first, second] = conflictPositions(s.doc);
    s = run(s, nextConflict);
    expect(s.selection.$from.parent.textContent).toBe('One.');
    s = run(s, nextConflict);
    expect(s.selection.from).toBeGreaterThan(second!);
    expect(s.selection.$from.parent.textContent).toBe('Three.');
    s = run(s, nextConflict);
    expect(s.selection.from).toBeGreaterThan(first!);
    expect(s.selection.$from.parent.textContent).toBe('One.');
  });

  it('labels a version with who and when', () => {
    const now = new Date('2026-11-20T12:00:00');
    expect(versionDateLabel('Ada', '2026-11-03T14:05:00')).toMatch(/^Ada, .*3.* at /);
    expect(versionDateLabel('Ada', '2024-11-03T14:05:00', now)).toContain('2024');
    expect(versionDateLabel('Ada', 'not a date')).toBe('Ada');
  });
});

describe('paths', () => {
  it('resolves what a document writes against its folder, never outside the workspace', () => {
    expect(workspacePath('chapters/one.md', 'images/a.png')).toBe('chapters/images/a.png');
    expect(workspacePath('chapters/one.md', '../refs.bib')).toBe('refs.bib');
    expect(workspacePath('one.md', '../refs.bib')).toBe(null);
    expect(workspacePath('one.md', '/etc/passwd')).toBe(null);
    expect(workspacePath('one.md', 'https://example.org/a.png')).toBe(null);
    expect(workspacePath('one.md', 'my%20plot.png')).toBe('my plot.png');
  });
});
