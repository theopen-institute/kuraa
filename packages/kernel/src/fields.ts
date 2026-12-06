// The header fields Kuraa keeps for itself (decision 0207): a document's id, who
// linked it, what outside it is linked to. They are named with `kuraa-`
// (`kuraa-document-id`), so that no other tool's field, a template's variable or
// a person's own field meets them. Before 0207 they were named without it
// (`document-id`): a field is still read by that name where a header has none by
// its name now, and the old name is taken out whenever the field is written.
//
// A component from elsewhere names its fields with a prefix of its own, never
// `kuraa-`. The fields that mean the same everywhere (`title`, `author`,
// `keywords`) and those that are the writer's (a set's columns, a status) have
// no prefix.

/** What the names of the header fields Kuraa keeps for itself begin with. @since feature-kit 5.0 */
export const KURAA_FIELD_PREFIX = 'kuraa-';

/** A field Kuraa keeps for itself, by its name before 0207 (`document-id`): its name now (`kuraa-document-id`). @since feature-kit 5.0 */
export const kuraaField = (name: string): string => `${KURAA_FIELD_PREFIX}${name}`;

/** The name a field Kuraa keeps for itself had before 0207 (`kuraa-document-id` → `document-id`); null for any other field. @since feature-kit 5.0 */
export function formerFieldName(field: string): string | null {
  return field.startsWith(KURAA_FIELD_PREFIX) && field.length > KURAA_FIELD_PREFIX.length ? field.slice(KURAA_FIELD_PREFIX.length) : null;
}

/** Each name a field has had: its name now, then its name before 0207, where it had another. @since feature-kit 5.0 */
export function fieldNames(field: string): string[] {
  const former = formerFieldName(field);
  return former ? [field, former] : [field];
}

/** A field's value in a header's fields: by its name now, else by its name before 0207; undefined where it has neither. @since feature-kit 5.0 */
export function fieldIn(fields: Record<string, unknown> | null | undefined, field: string): unknown {
  const now = fields?.[field];
  if (now !== undefined && now !== null) return now;
  const former = formerFieldName(field);
  return former ? fields?.[former] : undefined;
}

/**
 * Fields to write into a header (null takes one away), each by its name now: a field Kuraa keeps for itself has its
 * name before 0207 taken away with it, so a header holds it once, by the name now.
 * @since feature-kit 5.0
 */
export function writingFields<V>(fields: Record<string, V>): Record<string, V | null> {
  const out: Record<string, V | null> = {};
  for (const field of Object.keys(fields)) {
    const former = formerFieldName(field);
    if (former && !(former in fields)) out[former] = null;
  }
  return Object.assign(out, fields);
}

/**
 * The bibliography files a header's fields name (`bibliography:` one file, or a list), as written: one of the fields
 * that mean the same everywhere (0207), read alike whatever the format keeps them in.
 */
export function bibliographyPaths(fields: unknown): string[] {
  const b = fields && typeof fields === 'object' ? (fields as Record<string, unknown>).bibliography : undefined;
  const list = Array.isArray(b) ? b : b === undefined || b === null ? [] : [b];
  return list.filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => x.trim());
}
