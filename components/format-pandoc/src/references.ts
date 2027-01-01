// What a Pandoc document refers to (0109): its images, links and link
// definitions, and the bibliographies its header names (1149), each with where
// its target is written in the text, for the host to write again when files
// move. Read from the same Markdown tree the parser starts from, so nothing in
// code (a fenced block, `inline code`) counts.
import { isScalar, isSeq, parseDocument, stringify, type Scalar } from 'yaml';
import { displayWidth, type Reference } from '@kuraa-writer/format-kit';
import { headerText } from './header.js';
import { includeOf } from './includes.js';
import { parseFragment, positionalTables, unixLines, type MdNode } from './parse.js';

/** After `](`: the target (in angle brackets, or up to a space or the closing parenthesis, balanced), a title, then `)`. */
const INLINE = /^\]\(\s*(<[^<>\n]*>|(?:[^\s()<>\\]|\\.|\((?:[^\s()\\]|\\.)*\))+)(?:\s+(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\((?:[^()\\]|\\.)*\)))?\s*\)$/s;
/** A definition: `[label]: target "title"`. */
const DEFINITION = /^\s*\[(?:[^\]\\]|\\.)+\]:\s*(<[^<>\n]*>|\S+)/s;

export function pandocReferences(source: string): Reference[] {
  return [...bibliographies(source), ...textReferences(source)];
}

/** The bibliographies a document's header names (1149): one file, or a list of them, each where its name is written. */
function bibliographies(source: string): Reference[] {
  const header = headerText(source);
  if (!header || !/^bibliography\s*:/m.test(header.yaml)) return [];
  const doc = parseDocument(header.yaml);
  if (doc.errors.length) return [];
  const value = doc.get('bibliography', true) as unknown;
  return (isSeq(value) ? value.items : [value]).flatMap((node): Reference[] => {
    // A name written over several lines (`>`, `|`) is left as it is: nobody writes a file's name so.
    if (!isScalar(node) || typeof node.value !== 'string' || !node.range || node.type?.startsWith('BLOCK')) return [];
    const from = header.at + node.range[0];
    return [{ kind: 'header', from, to: header.at + node.range[1], target: node.value.trim(), write: (path) => yamlName(path, node.type) }];
  });
}

/** A file's name as YAML writes it: in the quotes the one before it had, or in some where it needs them. */
function yamlName(path: string, was: Scalar['type']): string {
  if (was === 'QUOTE_SINGLE') return `'${path.replace(/'/g, "''")}'`;
  const plain = stringify(path, { lineWidth: 0 }).trimEnd();
  // In a list in brackets, a comma or a bracket would end a name without quotes.
  return was === 'QUOTE_DOUBLE' || /[,[\]{}]/.test(path) ? JSON.stringify(path) : plain;
}

function textReferences(source: string): Reference[] {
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
  let tables: { from: number; to: number }[] | undefined;
  const tableAt = (at: number) => (tables ??= positionalTables(text, text.startsWith('﻿') ? 1 : 0)).find((t) => t.from <= at && at <= t.to);
  const visit = (node: MdNode) => {
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    if (start !== undefined && end !== undefined) {
      if (node.type === 'image' || node.type === 'link') {
        const found = inlineTarget(text, start, end);
        if (found) {
          const table = tableAt(found.from);
          const column = table ? positionalColumn(text, table, found.from, found.to) : gridColumn(text, found.from, found.to);
          out.push({ kind: node.type, ...found, ...(column ? { column } : {}) });
        }
      } else if (node.type === 'paragraph') {
        // A document included (1157): its name written again in the quotes it has, or in some where it needs them.
        const inc = includeOf(text.slice(start, end));
        if (inc) {
          const quote = /["']/.exec(text[start + inc.from]!)?.[0];
          out.push({ kind: 'link', from: start + inc.from, to: start + inc.to, target: inc.file, included: { from: start, to: end }, write: (path) => (quote || /\s/.test(path) ? `${quote ?? '"'}${path}${quote ?? '"'}` : path) });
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
  return out.sort((a, b) => a.from - b.from).map((r) => {
    const from = lines.at(r.from);
    const angled = source[from] === '<';
    return {
      ...r,
      from,
      to: lines.at(r.to),
      ...(r.column ? { column: r.column.map((end) => ({ ...end, at: lines.at(end.at) })) } : {}),
      ...(r.included ? { included: { from: lines.at(r.included.from), to: lines.at(r.included.to) } } : {}),
      write: r.write ?? ((path: string) => markdownTarget(r.target, angled, path)),
    };
  });
}

/**
 * A target written again for a new path, as Pandoc's Markdown writes one (0428, F2: `Reference.write`): its place in
 * the file (`#…`, `?…`) kept; in angle brackets where it was, or where the path has spaces or brackets; percent-escaped
 * where it was. What the kernel's `rewriteReferences` writes for it (0428 step 2), as it wrote every type's before.
 */
export function markdownTarget(target: string, angled: boolean, path: string): string {
  const tail = /[?#].*$/.exec(target)?.[0] ?? '';
  let p = path;
  if (/%[0-9A-Fa-f]{2}/.test(target)) p = encodeURI(p);
  else if (!angled && /[\s()<>]/.test(p)) return `<${p}${tail}>`;
  return angled ? `<${p}${tail}>` : `${p}${tail}`;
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

/** Where in a line the character at a column is; -1 if none starts there. */
function indexAt(line: string, column: number): number {
  let at = 0;
  let i = 0;
  for (const ch of line) {
    if (at >= column) break;
    at += displayWidth(ch);
    i += ch.length;
  }
  return at === column && i < line.length ? i : -1;
}

const DASH_GROUPS = /^[ \t]*-+(?:[ \t]+-+)+[ \t]*$/;

/**
 * For a target within a simple or a multiline table (`table`, as the parser finds one): where, on each
 * line of the table, the column after the target's starts, and what fills the line there (0136). Pandoc
 * reads each cell from where its column's dashes start to where the next column's do, so a target
 * written again longer or shorter moved what followed it into another column, or out of its own. The
 * kernel keeps it there, as for a grid table: the room the cell has is taken first, then every line
 * is widened before the next column (with spaces, and on a rule of dashes alone with dashes), its
 * dashes and its text moving together, and each column aligned as it was (but for a target in the
 * header, which sets the alignment by whether it reaches the end of its dashes). Undefined in the last
 * column, which ends where its line does, and where a line cannot be widened at that place (a character
 * two columns wide across it, a tab). Not for a table the parser does not find (one without a header,
 * or within a list item or a quote), which it does not keep as written either.
 */
function positionalColumn(text: string, table: { from: number; to: number }, from: number, to: number): Reference['column'] {
  const lines: { start: number; text: string }[] = [];
  for (let start = table.from; start <= table.to;) {
    const end = text.indexOf('\n', start);
    const line = text.slice(start, end < 0 || end > table.to ? table.to : end);
    // A caption after the table is not the table's.
    if (/^(Table)?:[ \t]+\S/.test(line) && lines.length && !lines[lines.length - 1]!.text.trim()) break;
    if (line.includes('\t')) return undefined;
    lines.push({ start, text: line });
    if (end < 0) break;
    start = end + 1;
  }
  const rule = lines.find((l) => DASH_GROUPS.test(l.text));
  const own = lines.find((l) => l.start <= from && to <= l.start + l.text.length);
  if (!rule || !own) return undefined;
  // Where each column starts: where its dashes do.
  const starts: number[] = [];
  let width = 0;
  let previous = '';
  for (const ch of rule.text) {
    if (ch === '-' && previous !== '-') starts.push(width);
    width += displayWidth(ch);
    previous = ch;
  }
  const at = displayWidth(own.text.slice(0, from - own.start));
  const next = starts.find((s) => s > at);
  if (next === undefined || displayWidth(own.text.slice(0, to - own.start)) > next) return undefined;
  const ends: NonNullable<Reference['column']> = [];
  for (const line of lines) {
    const width = displayWidth(line.text);
    if (width <= next) {
      // Nothing of a later column on this line: nothing to keep in its place, and room for the target to grow.
      ends.push({ at: line.start + line.text.length, fill: ' ', room: next - width });
      continue;
    }
    const i = indexAt(line.text, next);
    if (i < 0) return undefined;
    ends.push({ at: line.start + i, fill: line.text[i] === '-' && line.text[i - 1] === '-' ? '-' : ' ' });
  }
  return ends;
}
