// What the core does to documents apart from their editor: a past version put back with the header fields the
// document keeps (versions.ts), and a search match found in a file shown as it is (shownFiles.ts). The editor finds a
// match in its own document, and puts a version in its place, itself (@kuraa-writer/text-editor's docActions.ts, 0423
// step 4); how a match is found in a text is the page's one copy, feature-kit's (`matchInText`, 0423 step 5).
import { fieldIn, formerFieldName, writingFields, type DocumentType } from '@kuraa-writer/kernel';
import { matchInText, type MatchTarget } from '@kuraa-writer/feature-kit/client';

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
 * Where a search match is in a file shown as it is (0213: a PDF), as offsets in its text as its view reads it
 * (FilePlaces.text, 0202): the text search found it in.
 */
export function matchInShown(text: string, target: MatchTarget): { from: number; to: number } | null {
  const found = matchInText(text, target);
  return found ? { from: found.offset, to: found.offset + target.query.length } : null;
}
