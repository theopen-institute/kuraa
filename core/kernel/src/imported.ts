// A document imported from another workspace (decision 0415): a copy of it as it was at one commit there, kept in
// `.kuraa/imports/<workspace key>/<document id>.<extension>`, whose header says where it is from. What the host that
// imports it and the links component, which shows its banner, share.

/** Where a workspace keeps what it imported from others. */
export const IMPORTS_FOLDER = '.kuraa/imports';

/** The header fields an import carries, beside the document's own: the workspace it is from first. @since feature-kit 5.0 */
export const IMPORTED_FROM = 'kuraa-imported-from';
export const IMPORTED_WORKSPACE = 'kuraa-imported-workspace';
export const IMPORTED_PATH = 'kuraa-imported-path';
export const IMPORTED_COMMIT = 'kuraa-imported-commit';
export const IMPORTED_AT = 'kuraa-imported-at';
export const IMPORTED_BY = 'kuraa-imported-by';
export const IMPORTED_BY_ID = 'kuraa-imported-by-id';

/** What an import's header says of it. @since feature-kit 5.0 */
export interface Imported {
  /** The other workspace's key (its own ID, or `root-` and its first commit's start). */
  from: string;
  /** Its name when it was imported. */
  workspace: string | null;
  /** Where the document was in it. */
  path: string | null;
  /** The commit it was taken at, and that commit's time. */
  commit: string;
  at: string | null;
  /** Who imported it: their name, and their identity's ID where they had one. */
  by: { name: string; id: string | null } | null;
}

/** Whether a path is in the imports folder. @since feature-kit 5.0 */
export const isImportPath = (path: string): boolean => path.startsWith(`${IMPORTS_FOLDER}/`);

/** A field's value as words: a time read from YAML as a date given back as it was written. */
const str = (v: unknown): string | null => {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString().replace('.000Z', 'Z');
  return typeof v === 'string' && v.trim() ? v.trim() : null;
};

/** What a header says of an import; null where it names none (no workspace, or no commit). @since feature-kit 5.0 */
export function importOf(fields: Record<string, unknown> | null | undefined): Imported | null {
  const from = str(fields?.[IMPORTED_FROM]);
  const commit = str(fields?.[IMPORTED_COMMIT]);
  if (!from || !commit) return null;
  const name = str(fields?.[IMPORTED_BY]);
  return {
    from,
    workspace: str(fields?.[IMPORTED_WORKSPACE]),
    path: str(fields?.[IMPORTED_PATH]),
    commit,
    at: str(fields?.[IMPORTED_AT]),
    by: name ? { name, id: str(fields?.[IMPORTED_BY_ID]) } : null,
  };
}

/** The header fields saying where an import is from. */
export function importFields(i: Imported): Record<string, string> {
  return {
    [IMPORTED_FROM]: i.from,
    ...(i.workspace ? { [IMPORTED_WORKSPACE]: i.workspace } : {}),
    ...(i.path ? { [IMPORTED_PATH]: i.path } : {}),
    [IMPORTED_COMMIT]: i.commit,
    ...(i.at ? { [IMPORTED_AT]: i.at } : {}),
    ...(i.by ? { [IMPORTED_BY]: i.by.name } : {}),
    ...(i.by?.id ? { [IMPORTED_BY_ID]: i.by.id } : {}),
  };
}
