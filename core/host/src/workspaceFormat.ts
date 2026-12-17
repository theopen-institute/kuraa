// What a Kuraa must know to change a workspace (decision 0208): `.kuraa/format.json`,
// committed, names each thing written into the workspace that an older Kuraa would
// misread (`{ "requires": ["kuraa-fields"] }`). A Kuraa that finds a name it does not
// know pauses saving, as it does while git is in the middle of an operation: edits
// are kept, and saved once it is updated. One that knows them all works as ever.
//
// Names, not a number: what one version adds is not what another needs. The core's
// names are below; a component's are in its definition (`workspaceFormat`), known to
// a host that has the component, on or off, and written while it is on.
//
// A host writes the names it may write as it opens a workspace it may change, and
// when saving starts again there: before anything it writes needs them, so an older
// Kuraa is never left misreading what came after. The file only gains names, merged
// as their union (`mergeFormatFile`), the same bytes on every device.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { MergeResult } from '@kuraa-writer/kernel';
import { stable } from './featureFiles.js';

/** The file, in the workspace. */
export const FORMAT_FILE = '.kuraa/format.json';

/** A name in it: lowercase words joined by `-`, a component's begun with its id and `:` (`sets:typed-columns`, `acme.cards:decks`). */
export const FORMAT_NAME = /^(?:[a-z][a-z0-9.-]*:)?[a-z][a-z0-9-]*$/;

/** What the core writes that a Kuraa from before it would misread, each by its name: the decision that added it. */
export const CORE_FORMAT: Readonly<Record<string, string>> = {
  // Kuraa's own header fields named `kuraa-…`: a Kuraa from before reads no id, and gives a document a second one.
  'kuraa-fields': '0207',
  // A notes workspace (NOTES): Markdown alone, so that every host there reads its files by the same types, and merges
  // them alike. A Kuraa from before would read them by all of its own.
  'kuraa-notes': '0601',
};

/**
 * The name a notes workspace says it is one by (0601 §2): written only there, by whoever makes it (the notes app), and
 * known only to a host started there as one, which has the types it holds (NOTES_TYPES) and no component on. A host
 * that finds it come into a workspace it opened as any other pauses saving, as for any name it does not know, until
 * the workspace is opened again.
 */
export const NOTES = 'kuraa-notes';

/** The document types a notes workspace holds, by id: Markdown alone (0601 §2, the owner: "literally just markdown"). */
export const NOTES_TYPES: readonly string[] = ['pandoc-markdown'];

/**
 * The features whose host halves a notes workspace keeps (0876), by id: Search alone, which changes no note (its index
 * is this device's; a saved search is a file of its own, which the notes app does not read). Every other host half is
 * left out there, as 0601 §2 has it, so that nothing is written to the notes but Markdown.
 */
export const NOTES_FEATURES: readonly string[] = ['search'];

/** The core's names a host writes into a workspace it may change: every one, but the notes kind where it is not one. */
export const coreWritten = (notes: boolean): string[] => Object.keys(CORE_FORMAT).filter((n) => n !== NOTES || notes);

/** Whether a host knows a core name: the notes kind only in a notes workspace, opened as one. */
export const coreKnows = (name: string, notes: boolean): boolean => name in CORE_FORMAT && (name !== NOTES || notes);

/** Whether the workspace in `dir` is a notes workspace: its format file requires NOTES. */
export async function isNotesWorkspace(dir: string): Promise<boolean> {
  return (await readFormat((p) => join(dir, p)))?.includes(NOTES) ?? false;
}

/** The names a file's text requires: null where it cannot be read as such (not JSON, or `requires` not a list of names). */
export function requiredBy(text: string): string[] | null {
  if (!text.trim()) return [];
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return null;
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const r = (v as { requires?: unknown }).requires;
  if (r === undefined) return [];
  if (!Array.isArray(r) || !r.every((n) => typeof n === 'string')) return null;
  return [...new Set(r as string[])].sort();
}

/** What the workspace's file requires: [] where there is none, null where it cannot be read (as text, or as JSON: 0832). */
export async function readFormat(resolve: (path: string) => string): Promise<string[] | null> {
  let text: string;
  try {
    text = await readFile(resolve(FORMAT_FILE), 'utf8');
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    return code === 'ENOENT' || code === 'ENOTDIR' ? [] : null;
  }
  return requiredBy(text);
}

/** The file's text requiring these names, and whatever else its text had (kept as written), the same bytes on every device. */
export function formatText(names: Iterable<string>, was = ''): string {
  let rest: Record<string, unknown> = {};
  try {
    const v = JSON.parse(was || '{}') as unknown;
    if (v && typeof v === 'object' && !Array.isArray(v)) rest = v as Record<string, unknown>;
  } catch {
    // Nothing else to keep.
  }
  return stable({ ...rest, requires: [...new Set(names)].sort() });
}

/**
 * Why saving is paused for what the file requires, or null: names this Kuraa does not know (`known`), or a file it
 * cannot read, which may say anything.
 */
export function formatPause(required: string[] | null, known: (name: string) => boolean): string | null {
  if (required === null) {
    return `Saving is paused: ${FORMAT_FILE}, which says what a Kuraa must know to change this workspace, cannot be read. Your edits are kept, and saved once it is mended.`;
  }
  const unknown = required.filter((n) => !known(n));
  if (!unknown.length) return null;
  return `Saving is paused: this workspace has been changed by a newer Kuraa, in ways this one does not know (${unknown.join(', ')}). Your edits are kept, and saved once Kuraa is updated.`;
}

/**
 * .kuraa/format.json merged: every name either side requires (a name is only ever added). Null where a side cannot be
 * read: merged as lines, and a conflict there pauses saving until it is mended.
 */
export function mergeFormatFile(_base: string, a: string, b: string): MergeResult | null {
  const [x, y] = [requiredBy(a), requiredBy(b)];
  if (x === null || y === null) return null;
  let rest: Record<string, unknown> = {};
  for (const t of [b, a]) {
    try {
      const v = JSON.parse(t || '{}') as unknown;
      if (v && typeof v === 'object' && !Array.isArray(v)) rest = { ...rest, ...(v as Record<string, unknown>) };
    } catch {
      // Read above: JSON.
    }
  }
  return { text: stable({ ...rest, requires: [...new Set([...x, ...y])].sort() }), conflicts: 0 };
}
