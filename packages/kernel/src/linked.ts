// Who linked a document to something outside the workspace (decision 0191): a document whose header names what it is
// linked to (a note in a reference library, a notebook on a device) also names who linked it (`kuraa-linked-by`,
// `kuraa-linked-by-id`; each without `kuraa-` before 0207), and is kept in step by that person's Kuraa alone. What the
// kinds of link share (the Library's notes, the Devices' notebooks, and the core's banner above a linked document).
import { fieldIn, writingFields } from './fields.js';

/** The header fields naming who linked a document: their name, and their identity's ID where they have one (0207: Kuraa's own). */
export const LINKED_BY = 'kuraa-linked-by';
export const LINKED_BY_ID = 'kuraa-linked-by-id';

/** Who linked a document, as its header says. @since feature-kit 5.0 */
export interface Linker {
  name: string;
  id: string | null;
}

/** Who a header says linked its document, if it says. @since feature-kit 5.0 */
export function linkerOf(fields: Record<string, unknown> | null): Linker | null {
  const name = fieldIn(fields, LINKED_BY);
  if (typeof name !== 'string' || !name.trim()) return null;
  const id = fieldIn(fields, LINKED_BY_ID);
  return { name: name.trim(), id: typeof id === 'string' && id.trim() ? id.trim() : null };
}

/** The header fields saying this person links a document now: their name, and this host's person's identity (`me`), where it has one. @since feature-kit 5.0 */
export function linkerFields(me: string | null, by: { name: string } | null | undefined): Record<string, string> {
  const name = by?.name?.trim();
  return { ...(name ? { [LINKED_BY]: name } : {}), ...(me ? { [LINKED_BY_ID]: me } : {}) };
}

/** The fields taken away with a link (by their names now and before 0207). @since feature-kit 5.0 */
export const UNLINKED = writingFields({ [LINKED_BY]: null, [LINKED_BY_ID]: null });

/**
 * Whose a link is, to this host: `you` where its header names this host's person (`me`), `other` where it names
 * someone else (only their Kuraa keeps it in step), `unknown` where it names no identity (a link from before 0191, or
 * made with none): kept in step, as then, by the computer that keeps it.
 * @since feature-kit 5.0
 */
export function whose(me: string | null, by: Linker | null): 'you' | 'other' | 'unknown' {
  if (!by?.id) return 'unknown';
  return by.id === me ? 'you' : 'other';
}

/** The banner's words for who links it: the person this host serves where it names them, or names no one and is kept here. @since feature-kit 5.0 */
export const byView = (me: string | null, by: Linker | null, keptHere: boolean) =>
  (by ? { name: by.name, you: whose(me, by) === 'you' || (whose(me, by) === 'unknown' && keptHere) } : null);

/** Why another person's link is not kept in step here. */
export const othersLink = (by: Linker, source: string) => [`Kept in step by ${by.name}’s Kuraa: changes made here reach ${source} when theirs next does.`];
