// Where a search match is in a text (0089, 0136): the page's one copy, read by the core (a version shown, a file shown
// as it is) and by the editor (the live document), which kept a copy each until 0423 step 5. Plain functions over
// strings, free of the DOM.
import type { MatchTarget } from './client.js';

/**
 * Text with case set aside, each character where it was: a character whose lower case is longer (İ, a Turkish
 * capital, becomes i and a combining dot) is kept as it is, so a place found in the folded text is the same place in
 * the text itself. With toLowerCase alone, every match after such a character was a character late (0136).
 */
export function foldCase(text: string): string {
  const lower = text.toLowerCase();
  if (lower.length === text.length) return lower;
  let out = '';
  for (const c of text) {
    const l = c.toLowerCase();
    out += l.length === c.length ? l : c;
  }
  return out;
}

/** Where `query` occurs in `text`, each occurrence's start, case set aside unless `caseSensitive` (foldCase). */
export function occurrences(text: string, query: string, caseSensitive: boolean): number[] {
  const hay = caseSensitive ? text : foldCase(text);
  const needle = caseSensitive ? query : foldCase(query);
  const out: number[] = [];
  if (!needle) return out;
  for (let i = hay.indexOf(needle); i >= 0; i = hay.indexOf(needle, i + needle.length)) out.push(i);
  return out;
}

/**
 * Where a search match is in a text (found in it, by line): on its line, or the nearest line that has the phrase,
 * the occurrence nearest where it was. Null where no line has it.
 */
export function matchInText(text: string, target: MatchTarget): { line: number; column: number; inLine: number[]; offset: number } | null {
  const lines = text.split('\n');
  const has = (l: number) => l >= 0 && l < lines.length && occurrences(lines[l]!, target.query, target.caseSensitive).length > 0;
  let line = -1;
  for (let d = 0; d < lines.length && line < 0; d++) {
    if (has(target.line - 1 - d)) line = target.line - 1 - d;
    else if (has(target.line - 1 + d)) line = target.line - 1 + d;
  }
  if (line < 0) return null;
  const inLine = occurrences(lines[line]!, target.query, target.caseSensitive);
  const column = inLine.reduce((best, c) => (Math.abs(c - target.at) < Math.abs(best - target.at) ? c : best), inLine[0]!);
  const lineStart = lines.slice(0, line).reduce((n, l) => n + l.length + 1, 0);
  return { line, column, inLine, offset: lineStart + column };
}
