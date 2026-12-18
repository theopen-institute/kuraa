// The example feature's contract (docs/decisions/0146-components-own-extension-points.md):
// what other components may use of it. Types, point tokens and pure functions,
// no framework and no state, as @kuraa-writer/feature-kit is. A component imports
// another only through its /contract.
import { contributionPoint } from '@kuraa-writer/feature-kit';

/** A mark, as the marks feature tells those who add notes to it. */
export interface NotedMark {
  /** The document it is in. */
  path: string;
  /** The words marked. */
  quote: string;
  /** Who marked them, by name. */
  by: string;
}

/** What a component brings to `marks.notes`: a note on a mark, or null for none. */
export interface MarkNotes {
  note(mark: NotedMark): string | null | Promise<string | null>;
}

/**
 * `marks.notes` 1.x, a contribution point: notes on marks (host side): each mark that `GET all` lists carries the notes
 * the components on contribute (`notes`, where any is). An example of a point
 * a component offers for others to build on.
 */
export const MARK_NOTES = contributionPoint<MarkNotes>('marks.notes', 1);
