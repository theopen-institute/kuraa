// What a document refers to (0109): the workspace files its images, links and
// definitions name, as paths relative to the document; and those paths written
// again when files move, so a rename or move breaks no reference.
//
// A format finds its references (DocumentType.references: where each target is
// in the text); everything else here is the same for every format, and runs on
// the host (rewriting) and in the page (resolving), without a DOM or Node.

import { displayWidth } from './width.js';

/** A reference in a document's text: where its target is written (`from`–`to`, the characters to replace), and what it says. */
export interface Reference {
  /** `header`: a file the document's header names, as its bibliography (1149). @since kuraa.format 4.19 */
  kind: 'image' | 'link' | 'definition' | 'header';
  /** The target's text in the source, from its first character to after its last (angle brackets included, if written). */
  from: number;
  to: number;
  /** The target as written, without angle brackets. */
  target: string;
  /**
   * Where the target is in a column of set width (a cell of a table drawn in text, each line of
   * which must stay as wide as the others): where the column ends on each line of the table, in
   * order (the place at which it is made wider), and what fills the column there (a space on a
   * line of cells, a dash on a border). A target written again longer or shorter is made up for
   * at these places (0136). `room`, where a line ends before the place (a row of a simple or a
   * multiline table whose later cells are empty): how many columns are free there, and the line,
   * which has nothing after to keep in place, is left as it is.
   */
  column?: { at: number; fill: string; room?: number }[];
  /**
   * The target written again for a new path (relative to the document, `/` between folders), as the format writes it:
   * what goes in `from`–`to`, its place in the file (`#…`) kept (0428, F2: Markdown's angle brackets and percent
   * escapes are its format's, not the kernel's). Absent: written as Markdown writes it. @since 3.4 (the format contract)
   */
  write?(path: string): string;
  /**
   * The target's own text goes here as the document is rendered (Quarto's `{{< include … >}}`): in place of these
   * characters, a block of its own (`withIncludes`). @since kuraa.format 4.23
   */
  included?: { from: number; to: number };
}

/** The folder of a document's own files (0109): `report.md` → `report.md.files`, beside it. */
export const FILES_SUFFIX = '.files';

/** The folder of a document's own files, beside it (0109): `report.md` → `report.md.files`. @since feature-kit 5.0 */
export function filesFolderOf(doc: string): string {
  return `${doc}${FILES_SUFFIX}`;
}

/**
 * Where a file keeps its fields when its format has no place for them (0766: a PDF, an image, a text file): YAML, in
 * its own files' folder, `report.pdf` → `report.pdf.files/fields.yml`, so that they move, are copied, deleted and
 * shared with it as its other own files are (0109).
 */
export function fieldsFileOf(path: string): string {
  return `${filesFolderOf(path)}/fields.yml`;
}

/**
 * Whether a name a component gives one of a document's own files (a device's drawing, a note's image) keeps it in
 * that folder: a relative path of names, none empty, `.` or `..`, and no backslash or NUL. A name that would reach
 * another file of the workspace is refused, not written there.
 * @since feature-kit 5.0
 */
export function isOwnFileName(name: string): boolean {
  return !!name && !/[\\\0]/.test(name) && name.split('/').every((p) => p !== '' && p !== '.' && p !== '..');
}

/** A person's own file's name: `@`, their identity ID, and an extension (`@7f3a…e1.jsonld`). The policy keeps it theirs. */
export const OWN_NAME = /^@([0-9a-f]{64})(\.[A-Za-z0-9][A-Za-z0-9._-]{0,60})?$/;

/** Whose own file a path is (its name is `@<identity ID>…`), or null: the core's rule, which the policy keeps (0601). */
export function ownerOf(path: string): string | null {
  return OWN_NAME.exec(path.slice(path.lastIndexOf('/') + 1))?.[1] ?? null;
}

/**
 * The document whose own files a path is among (`a/report.md.files/x.png` →
 * `a/report.md`), or null. Known by name alone: a folder named as a file with
 * an extension, then `.files`. The outermost such folder counts.
 */
export function documentOfFiles(path: string): string | null {
  const parts = path.split('/');
  for (let i = 0; i < parts.length - 1; i++) {
    const m = /^(.+\.[A-Za-z0-9]{1,12})\.files$/.exec(parts[i]!);
    if (m) return [...parts.slice(0, i), m[1]!].join('/');
  }
  return null;
}

/**
 * The workspace's own bibliography (0195): where entries cited from a reference library go, read with every
 * document besides the files its header names (given to Pandoc first, so a header's own file wins a key both
 * hold). Named in no header; kept with the workspace's records, out of the documents' way.
 */
export const WORKSPACE_BIBLIOGRAPHY = '.kuraa/references.json';

/**
 * Whether a file's text is what `.kuraa/references.json` held before it was the workspace's bibliography: the
 * library the workspace cited from, `{ source, library, name, file }` (0177's first step, given up when libraries
 * became each person's own). A workspace that chose one then has it there still. It is read as no bibliography
 * yet, and the first write there (a citation, or 0195's move) puts the bibliography in its place. The core's renders
 * and publications and the Library's citing read it alike (0426: a workspace's convention).
 * @since feature-kit 5.0
 */
export function isFormerLibraryChoice(text: string | null): boolean {
  if (!text) return false;
  try {
    const v = JSON.parse(text) as unknown;
    return !!v && typeof v === 'object' && !Array.isArray(v) && typeof (v as { source?: unknown }).source === 'string' && typeof (v as { file?: unknown }).file === 'string';
  } catch {
    return false;
  }
}

/**
 * A path written in the document at `docPath`, as a workspace path; null if it
 * is an address (https:, data:), absolute, only a place in the document
 * (`#intro`), or leads outside the workspace.
 * @since feature-kit 5.0
 */
export function workspacePath(docPath: string, written: string): string | null {
  let p = written.trim();
  if (!p || /^[a-z][a-z0-9+.-]*:/i.test(p) || p.startsWith('/') || p.startsWith('\\') || p.startsWith('~') || p.startsWith('#') || p.startsWith('?')) return null;
  try {
    p = decodeURI(p);
  } catch { /* as written */ }
  p = p.split(/[?#]/)[0]!;
  const parts = docPath.split('/').slice(0, -1);
  for (const part of p.split(/[\\/]+/)) {
    if (part === '' || part === '.') continue;
    if (part === '..') {
      if (!parts.length) return null;
      parts.pop();
    } else parts.push(part);
  }
  return parts.length ? parts.join('/') : null;
}

/**
 * On a link copied from a file of the workspace (1160: a PDF's page), as HTML: the file's path in the workspace and the
 * place in it (`sources/smith.pdf#page=12`), which a document it is pasted in writes from where it is.
 * @since feature-kit 7.5
 */
export const COPIED_LINK = 'data-kuraa-link';

/** How the document at `docPath` writes the workspace path `path`: relative to the document's folder, with `/`. @since feature-kit 5.0 */
export function relativeTarget(docPath: string, path: string): string {
  const from = docPath.split('/').slice(0, -1);
  const to = path.split('/');
  let same = 0;
  while (same < from.length && same < to.length - 1 && from[same] === to[same]) same++;
  return [...from.slice(same).map(() => '..'), ...to.slice(same)].join('/');
}

/**
 * A target written again for a new path: its place in the file (`#…`, `?…`) kept, spaces and the like made safe as
 * Markdown writes them. For a reference whose format does not write it (`Reference.write`, optional: 0428 F2).
 */
function writeTarget(old: Reference, text: string, path: string): string {
  const tail = /[?#].*$/.exec(old.target)?.[0] ?? '';
  const angled = text[old.from] === '<';
  const encoded = /%[0-9A-Fa-f]{2}/.test(old.target);
  let p = path;
  if (encoded) p = encodeURI(p);
  else if (!angled && /[\s()<>]/.test(p)) return `<${p}${tail}>`;
  return angled ? `<${p}${tail}>` : `${p}${tail}`;
}

/**
 * The text of a document with its references written for files that moved:
 * the document itself (from `oldDoc` to `newDoc`: its relative references are
 * written from its new place), and any file or folder it names (`moved` gives
 * a workspace path's new path, or null if it stayed). Null if nothing changes.
 * @since feature-kit 7.2
 */
export function rewriteReferences(text: string, refs: Reference[], oldDoc: string, newDoc: string, moved: (path: string) => string | null): string | null {
  const edits: { from: number; to: number; text: string }[] = [];
  // Each column of set width that holds a target written again (by where it ends on its first line),
  // and by how much each of its lines grows (by where the column ends on that line).
  const columns = new Map<number, { ends: NonNullable<Reference['column']>; grown: Map<number, number> }>();
  for (const r of refs) {
    const was = workspacePath(oldDoc, r.target);
    if (!was) continue;
    const now = moved(was) ?? was;
    // Unchanged where it still names the same file from where the document now is.
    if (workspacePath(newDoc, r.target) === now) continue;
    // As its format writes it (0428, F2: `Reference.write`); Markdown's way where it does not say.
    const written = r.write ? r.write(relativeTarget(newDoc, now)) : writeTarget(r, text, relativeTarget(newDoc, now));
    edits.push({ from: r.from, to: r.to, text: written });
    const own = r.column?.find((end) => end.at >= r.to);
    if (!r.column || !own) continue;
    const column = columns.get(r.column[0]!.at) ?? { ends: r.column, grown: new Map<number, number>() };
    columns.set(r.column[0]!.at, column);
    column.grown.set(own.at, (column.grown.get(own.at) ?? 0) + displayWidth(written) - displayWidth(text.slice(r.from, r.to)));
  }
  if (!edits.length) return null;
  // A table drawn in text (a grid table) is one only while its lines are as wide as each other: with a
  // target longer or shorter its line was not, and the table was no table when next read (0136). A line
  // that grows takes the spaces its cell has to spare (all but one); the column is widened on every line by
  // what the longest still lacks, and a line that grew less is filled to that.
  for (const { ends, grown } of columns.values()) {
    const room = new Map(ends.map((end) => [end.at, end.room]));
    const spare = (at: number) => {
      let spaces = 0;
      while (text[at - 1 - spaces] === ' ') spaces++;
      return room.get(at) ?? Math.max(0, spaces - 1);
    };
    const wider = Math.max(0, ...[...grown].map(([at, by]) => by - spare(at)));
    for (const end of ends) {
      if (end.room !== undefined) continue;
      const by = wider - (grown.get(end.at) ?? 0);
      if (by > 0) edits.push({ from: end.at, to: end.at, text: end.fill.repeat(by) });
      else if (by < 0) edits.push({ from: end.at + by, to: end.at, text: '' });
    }
  }
  edits.sort((a, b) => b.from - a.from);
  let out = text;
  for (const e of edits) out = out.slice(0, e.from) + e.text + out.slice(e.to);
  return out;
}

/** What moved, as a function of a workspace path: a file's new path, or a path in a moved folder at its new place; null if it stayed. */
export function movedBy(moves: readonly (readonly [from: string, to: string])[]): (path: string) => string | null {
  return (path) => {
    for (const [from, to] of moves) {
      if (path === from) return to;
      if (path.startsWith(`${from}/`)) return to + path.slice(from.length);
    }
    return null;
  };
}
