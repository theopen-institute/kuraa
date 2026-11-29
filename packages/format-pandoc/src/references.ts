// What a Pandoc document refers to (0109): its images, links and link
// definitions, each with where its target is written in the text, for the host
// to write again when files move. Read from the same Markdown tree the parser
// starts from, so nothing in code (a fenced block, `inline code`) counts.
import { displayWidth, type Reference } from '@kuraa/kernel';
import { parseFragment, unixLines, type MdNode } from './parse.js';

/** After `](`: the target (in angle brackets, or up to a space or the closing parenthesis, balanced), a title, then `)`. */
const INLINE = /^\]\(\s*(<[^<>\n]*>|(?:[^\s()<>\\]|\\.|\((?:[^\s()\\]|\\.)*\))+)(?:\s+(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\((?:[^()\\]|\\.)*\)))?\s*\)$/s;
/** A definition: `[label]: target "title"`. */
const DEFINITION = /^\s*\[(?:[^\]\\]|\\.)+\]:\s*(<[^<>\n]*>|\S+)/s;

export function pandocReferences(source: string): Reference[] {
  let root: MdNode;
  // Read as the document is (0136): its lines ended by line feeds alone, and from after a byte order
  // mark (micromark counts from there); each place found is given as it is in the file.
  const lines = unixLines(source);
  const text = lines.text;
  try {
    const bom = text.startsWith('\uFEFF') ? 1 : 0;
    root = parseFragment(text.slice(bom), bom, true);
  } catch {
    return [];
  }
  const out: Reference[] = [];
  const visit = (node: MdNode) => {
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    if (start !== undefined && end !== undefined) {
      if (node.type === 'image' || node.type === 'link') {
        const found = inlineTarget(text, start, end);
        if (found) {
          const column = gridColumn(text, found.from, found.to);
          out.push({ kind: node.type, ...found, ...(column ? { column } : {}) });
        }
      } else if (node.type === 'definition') {
        const m = DEFINITION.exec(text.slice(start, end));
        if (m) {
          const at = start + m[0].length - m[1]!.length;
          out.push({ kind: 'definition', from: at, to: at + m[1]!.length, target: unangle(m[1]!) });
        }
      }
    }
    for (const c of node.children ?? []) visit(c);
  };
  visit(root);
  return out.sort((a, b) => a.from - b.from).map((r) => ({
    ...r,
    from: lines.at(r.from),
    to: lines.at(r.to),
    ...(r.column ? { column: r.column.map((end) => ({ ...end, at: lines.at(end.at) })) } : {}),
  }));
}

/** An inline image's or link's target: the `](…)` that ends where the node does (the last such: an image's description may hold brackets). */
function inlineTarget(text: string, start: number, end: number): Omit<Reference, 'kind'> | null {
  const slice = text.slice(start, end);
  for (let i = slice.lastIndexOf(']('); i >= 0; i = slice.lastIndexOf('](', i - 1)) {
    const m = INLINE.exec(slice.slice(i));
    if (m) {
      const at = start + i + m[0].indexOf(m[1]!, 2);
      return { from: at, to: at + m[1]!.length, target: unangle(m[1]!) };
    }
    if (i === 0) break;
  }
  return null;
}

const unangle = (t: string) => (t.startsWith('<') && t.endsWith('>') ? t.slice(1, -1) : t.replace(/\\(.)/g, '$1'));

/** A line of a grid table's cells, and one of its borders, after what a list or a quote puts before them. */
const GRID_CELLS = /^[ \t>]*\|.*\|[ \t]*$/;
const GRID_BORDER = /^[ \t>]*\+[-=:+]*\+[ \t]*$/;

/**
 * For a target within a grid table: where its column ends on each line of the table, and what fills
 * the column there (0136). A grid table's lines are all as wide as its first, so a target written
 * again longer or shorter needs its column kept so (the kernel does, with these). Undefined where
 * the target is in no grid table, or in one without an edge of the column on every line (a cell
 * across columns): its target is then written as anywhere.
 */
function gridColumn(text: string, from: number, to: number): Reference['column'] {
  const lineAt = (start: number) => {
    const end = text.indexOf('\n', start);
    return { start, text: text.slice(start, end < 0 ? text.length : end) };
  };
  const own = lineAt(text.lastIndexOf('\n', from - 1) + 1);
  if (!GRID_CELLS.test(own.text) || own.start + own.text.length < to) return undefined;
  // The table's lines: those of cells and borders around this one, a border first and last.
  const lines = [own];
  for (let start = own.start; start > 0;) {
    const line = lineAt(text.lastIndexOf('\n', start - 2) + 1);
    if (!GRID_CELLS.test(line.text) && !GRID_BORDER.test(line.text)) break;
    lines.unshift(line);
    start = line.start;
  }
  for (let next = own.start + own.text.length + 1; next < text.length;) {
    const line = lineAt(next);
    if (!GRID_CELLS.test(line.text) && !GRID_BORDER.test(line.text)) break;
    lines.push(line);
    next = line.start + line.text.length + 1;
  }
  const first = lines[0]!.text;
  if (lines.length < 3 || !GRID_BORDER.test(first) || !GRID_BORDER.test(lines[lines.length - 1]!.text)) return undefined;
  /** Where in a line the character at a column is; -1 if none starts there. */
  const indexAt = (line: string, column: number) => {
    let at = 0;
    let i = 0;
    for (const ch of line) {
      if (at >= column) break;
      at += displayWidth(ch);
      i += ch.length;
    }
    return at === column && i < line.length ? i : -1;
  };
  // The column's end: the first bar after the target that stands under a `+` of the first border.
  let column = -1;
  for (let i = own.text.indexOf('|', to - own.start); i >= 0 && column < 0; i = own.text.indexOf('|', i + 1)) {
    const at = displayWidth(own.text.slice(0, i));
    if (first[indexAt(first, at)] === '+') column = at;
  }
  if (column < 0) return undefined;
  const ends: NonNullable<Reference['column']> = [];
  for (const line of lines) {
    const i = indexAt(line.text, column);
    const edge = line.text[i];
    // On a border the column is filled before the colon that aligns it, if it ends with one.
    const colon = edge === '+' && line.text[i - 1] === ':' ? 1 : 0;
    const before = line.text[i - 1 - colon];
    const fill = edge === '|' ? ' ' : edge === '+' && (before === '-' || before === '=') ? before : null;
    if (fill === null) return undefined;
    ends.push({ at: line.start + i - colon, fill });
  }
  return ends;
}
