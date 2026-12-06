// What the core does to documents apart from their editor: a past version put back with the header fields the
// document keeps (versions.ts), and a search match found in a file shown as it is (shownFiles.ts). The editor finds a
// match in its own document, and puts a version in its place, itself (@kuraa-writer/text-editor's docActions.ts, 0423
// step 4), with its own copy of how a match is found in a text.
import { fieldIn, formerFieldName, writingFields, type DocumentType } from '@kuraa-writer/kernel';
import type { MatchTarget } from '@kuraa-writer/feature-kit/client';

export type { MatchTarget };

/**
 * A past version's text with some header fields as the document has them now
 * (0182: its `kuraa-document-id`, which links to it name it by): what restoring it
 * puts in place. Only a field the document has now, and the version had
 * otherwise or not at all; the version's text as it is where either header
 * cannot be read as fields, or the field cannot be written into it.
 */
export function keepingFields(type: DocumentType, past: string, now: string, fields: readonly string[]): string {
  const header = type.header;
  if (!header || !fields.length) return past;
  const has = header.read(now);
  const had = header.read(past);
  if (!has || !had) return past;
  const kept: Record<string, unknown> = {};
  // A field of Kuraa's is read by its name now or its name before 0207 (`fieldIn`), so the two are one field here.
  const former = new Set(fields.map(formerFieldName));
  for (const f of fields) {
    if (former.has(f) && fields.some((g) => formerFieldName(g) === f)) continue;
    const value = fieldIn(has, f);
    if (value === null || value === undefined) continue;
    if (JSON.stringify(value) !== JSON.stringify(fieldIn(had, f))) kept[f] = value;
  }
  if (!Object.keys(kept).length) return past;
  try {
    // A field of Kuraa's kept by its name now, where the version had it by its name before 0207: by the name now alone.
    return header.write(past, writingFields(kept));
  } catch {
    return past;
  }
}

/**
 * Text with case set aside, each character where it was: a character whose lower case is longer
 * (İ, a Turkish capital, becomes i and a combining dot) is kept as it is, so a place found in the
 * folded text is the same place in the text itself. With toLowerCase alone, every match after
 * such a character was a character late (0136).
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

/** Where `query` occurs in `text`. */
function occurrences(text: string, query: string, caseSensitive: boolean): number[] {
  // Case set aside with every character where it was (foldCase, 0136).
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

/**
 * Where a search match is in a file shown as it is (0213: a PDF), as offsets in its text as its view reads it
 * (FilePlaces.text, 0202): the text search found it in.
 */
export function matchInShown(text: string, target: MatchTarget): { from: number; to: number } | null {
  const found = matchInText(text, target);
  return found ? { from: found.offset, to: found.offset + target.query.length } : null;
}
