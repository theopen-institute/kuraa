// A document's tables as the editor can have them, where it is imported (0683). The editor holds a table of one
// header row and rows of cells, each cell a paragraph (format-pandoc's grid.ts, 0102); pandoc writes any other as a
// grid table the editor shows as raw text, its borders and all: a Word file laid out in tables (a CV, a form) came in
// as screens of `+---+|`. Here, in pandoc's tree before it is written: a table the editor could hold but for a header
// row is given its first row as one; any other is laid out as what its cells hold, row after row, cell after cell,
// its caption first.

type Json = unknown;
interface Node { t: string; c?: Json }
type Cell = [Json, Json, number, number, Node[]];
type Row = [Json, Cell[]];
type Body = [Json, number, Row[], Row[]];
type Table = [Json, [Json, Node[]], Json[], [Json, Row[]], Body[], [Json, Row[]]];

/** Whether a cell is one the editor holds: no span, and at most one paragraph (its lines may break). */
const holdableCell = (c: Cell) => c[2] === 1 && c[3] === 1 && c[4].length <= 1 && c[4].every((b) => b.t === 'Plain' || b.t === 'Para');

/** A table the editor holds once it has a header row: its rows, holdable cells, no footer, one body without heads of its own. */
function holdable(t: Table, needHead: boolean): boolean {
  const [, , , head, bodies, foot] = t;
  if (foot[1].length || bodies.length !== 1 || bodies[0]![2].length || bodies[0]![1] !== 0) return false;
  const rows = [...head[1], ...bodies[0]![3]];
  if (head[1].length !== (needHead ? 1 : 0) || rows.length < 2) return false;
  const width = rows[0]![1].length;
  return width > 0 && rows.every((r) => r[1].length === width && r[1].every(holdableCell));
}

/** What a table holds, laid out: its caption, then each cell's blocks (a line of a cell, a paragraph). */
function laidOut(t: Table): Node[] {
  const [, caption, , head, bodies, foot] = t;
  const rows = [...head[1], ...bodies.flatMap((b) => [...b[2], ...b[3]]), ...foot[1]];
  const out: Node[] = [...caption[1]];
  for (const row of rows) for (const cell of row[1]) for (const b of cell[4]) out.push(b.t === 'Plain' ? { t: 'Para', c: b.c } : b);
  return out;
}

/** Blocks with their tables made ones the editor holds, or laid out; within lists, quotes, divs and cells too. */
export function editorTables(blocks: Node[]): Node[] {
  const out: Node[] = [];
  for (const b of blocks) {
    if (b.t === 'Table') {
      const t = b.c as Table;
      if (holdable(t, true)) out.push(b);
      else if (holdable(t, false)) {
        // No header row: its first row made one.
        t[3][1] = [t[4][0]![3].shift()!];
        out.push(b);
      } else out.push(...editorTables(laidOut(t)));
      continue;
    }
    switch (b.t) {
      case 'BlockQuote':
        b.c = editorTables(b.c as Node[]);
        break;
      case 'Div':
      case 'Figure': {
        const c = b.c as [Json, ...Json[]];
        const at = c.length - 1;
        c[at] = editorTables(c[at] as Node[]);
        break;
      }
      case 'BulletList':
        b.c = (b.c as Node[][]).map(editorTables);
        break;
      case 'OrderedList': {
        const c = b.c as [Json, Node[][]];
        c[1] = c[1].map(editorTables);
        break;
      }
      case 'DefinitionList':
        b.c = (b.c as [Json, Node[][]][]).map(([term, defs]) => [term, defs.map(editorTables)]);
        break;
    }
    out.push(b);
  }
  return out;
}
