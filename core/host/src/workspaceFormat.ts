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
import type { ParametersSet } from '@kuraa-writer/core-routes';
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

/**
 * A kind of workspace (0878): one of the core's names (CORE_FORMAT) says a workspace is of it, and a host opened there
 * as one holds the types and the features' host halves the kind names alone, and presets the workspace's parameters
 * (`WorkspaceParameters`, which its own file may set further). A host that finds a kind's name come into a workspace it
 * opened as any other pauses saving, as for any name it does not know, until the workspace is opened again.
 */
export interface WorkspaceKind {
  /** The document types it holds, by id (no shown type). */
  types: readonly string[];
  /** The features whose host halves it keeps, by id: every other is left out, whatever the host was given. */
  features: readonly string[];
  /** The parameters it presets; the rest their defaults. */
  parameters: ParametersSet;
  /**
   * Files a type it holds reads beside its own, by the type's id: the extensions, lowercase with their dot (0888). Only
   * read so: a new file is still made with the type's own extension.
   */
  reads?: Readonly<Record<string, readonly string[]>>;
}

/** The kinds, by name. */
export const WORKSPACE_KINDS: Readonly<Record<string, WorkspaceKind>> = {
  // A notes workspace (0601 §2): Markdown alone (the owner: "literally just markdown"); of the features' host halves
  // Search alone (0877), which changes no note (its index is this device's; a saved search is a file of its own, which
  // the notes app does not read), so that nothing is written to the notes but Markdown; its notes named by their files,
  // and Search built in, as the notes app has them. A `.txt` note read as Markdown too (0888), as the notes app reads it:
  // notes kept by other notes apps before are plain text, which is Markdown.
  [NOTES]: { types: ['pandoc-markdown'], features: ['search'], parameters: { naming: 'file', search: 'built-in' }, reads: { 'pandoc-markdown': ['.txt'] } },
};

/**
 * The types a host of a kind holds (0878), each reading the files the kind says it reads beside its own (`reads`, 0888):
 * the same type, which opens, shows and merges them as its own.
 */
export function typesOfKind<T extends { id: string; match(path: string, head: string): boolean }>(types: readonly T[], kind: WorkspaceKind | undefined): T[] {
  return types.filter((t) => !kind || kind.types.includes(t.id)).map((t) => {
    const also = kind?.reads?.[t.id];
    if (!also?.length) return t;
    return { ...t, match: (path: string, head: string) => t.match(path, head) || also.some((e) => path.toLowerCase().endsWith(e)) };
  });
}

/** The core's names a host writes into a workspace it may change: every one, but a kind's where the workspace is not of it. */
export const coreWritten = (kind: string | null): string[] => Object.keys(CORE_FORMAT).filter((n) => !(n in WORKSPACE_KINDS) || n === kind);

/** Whether a host knows a core name: a kind's only in a workspace opened as one of that kind. */
export const coreKnows = (name: string, kind: string | null): boolean => name in CORE_FORMAT && (!(name in WORKSPACE_KINDS) || name === kind);

/** The kind of the workspace in `dir`, by its format file: the kind's name it requires; null for a workspace of no kind. */
export async function workspaceKindOf(dir: string): Promise<string | null> {
  return (await readFormat((p) => join(dir, p)))?.find((n) => n in WORKSPACE_KINDS) ?? null;
}

/** Whether the workspace in `dir` is a notes workspace: its format file requires NOTES. */
export async function isNotesWorkspace(dir: string): Promise<boolean> {
  return (await workspaceKindOf(dir)) === NOTES;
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
